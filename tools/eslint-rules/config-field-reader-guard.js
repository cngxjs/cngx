'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Custom ESLint rule - flags declared-but-never-read config / i18n
 * fields. Guards against the "polished JSDoc, spec-asserted default,
 * zero wiring" failure class: a field on a `Cngx*Config` / `Cngx*I18n`
 * / `Cngx*Labels` / `Cngx*Templates` interface that nothing ever reads
 * is dead API surface, not configuration.
 *
 * A field counts as read when either
 *
 * - another non-spec `.ts` / `.html` file under the configured source
 *   roots that reaches the config contains a member access
 *   (`cfg.field`, `cfg?.field`, `cfg['field']`) - inline templates are
 *   template strings and external `templateUrl` templates are in the
 *   `.html` corpus, so template reads count; or
 * - the declaring file itself reads the field OUTSIDE of config
 *   plumbing. Member accesses inside `with*` / `provide*` / `define*`
 *   functions do not count: builders copy fields into the next config
 *   object without consuming them.
 *
 * A file reaches the config when it mentions an anchor: the interface
 * name, any export of the declaring file, or any export (corpus-wide)
 * whose export header names an anchor (two passes, so a token typed
 * with the interface and an `inject*` function returning that token
 * both anchor). The header runs across line breaks up to the first `{`
 * or `;`, past any `=`, because the anchor of
 * `export const CNGX_X = new InjectionToken<CngxXConfig>(...)` sits in
 * the initializer. An `.html` file reaches the config when its sibling
 * `.ts` does.
 *
 * A property whose type is not callable (no `=>`, `Signal` or
 * `Function` in its annotation) is not read by a call shape:
 * `cfg.field(`, `cfg.field?.(` and `cfg['field'](` are reads of some
 * other member of the same name.
 *
 * Object-literal keys (`field: value`) are writes, not reads. Comments
 * are stripped before matching, so a `{@link Config.field}` JSDoc
 * reference does not count as a reader. Members whose JSDoc carries
 * `@deprecated` are skipped entirely - a deprecated field kept for a
 * release is intentionally unread.
 *
 * Limits, all on the false-negative side (it never flags a field that
 * is actually read via member access in a file that reaches the
 * config):
 *
 * - a generic name read on an unrelated receiver inside a file that
 *   also reaches the config still counts;
 * - a callable type alias without `=>`, `Signal` or `Function` in the
 *   property type is treated as non-callable, so its call reads do not
 *   count (a false positive; give such a field an ignore row);
 * - `with*` plumbing in a separate `*-features.ts` file counts as a
 *   reader: the plumbing exclusion covers the declaring file only.
 *
 * Options:
 *
 *   'local/config-field-reader-guard': ['error', {
 *     srcRoots: ['projects'],                                // resolved against cwd
 *     interfacePattern: '^Cngx.*(Config|I18n|Labels|Templates)$',
 *     ignore: ['CngxFooConfig.bar', 'CngxBazConfig.*'],      // documented exceptions
 *   }]
 */

const DEFAULT_INTERFACE_PATTERN = '^Cngx.*(Config|I18n|Labels|Templates)$';
const DEFAULT_SRC_ROOTS = ['projects'];
const PLUMBING_FN_PATTERN = /^(with|provide|define)[A-Z]/;

const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git', '.angular', 'out-tsc']);

/** Corpus cache, keyed by absolute source-root path. Lives for one lint process. */
const corpusCache = new Map();

/**
 * Strip `//` and block comments while leaving string and template
 * literals intact. String-aware so `https://` inside a string never
 * starts a comment, and `.field` inside an inline template survives.
 */
function stripTsComments(source) {
  let out = '';
  let i = 0;
  let mode = 'code';
  const n = source.length;
  while (i < n) {
    const c = source[i];
    const next = source[i + 1];
    if (mode === 'code') {
      if (c === '/' && next === '/') {
        mode = 'line';
        i += 2;
        continue;
      }
      if (c === '/' && next === '*') {
        mode = 'block';
        i += 2;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') {
        mode = c;
      }
      out += c;
      i++;
      continue;
    }
    if (mode === 'line') {
      if (c === '\n') {
        mode = 'code';
        out += c;
      }
      i++;
      continue;
    }
    if (mode === 'block') {
      if (c === '*' && next === '/') {
        mode = 'code';
        i += 2;
        continue;
      }
      if (c === '\n') {
        out += c;
      }
      i++;
      continue;
    }
    // Inside a string / template literal.
    if (c === '\\') {
      out += c + (next ?? '');
      i += 2;
      continue;
    }
    if (c === mode) {
      mode = 'code';
    }
    out += c;
    i++;
  }
  return out;
}

function stripHtmlComments(source) {
  return source.replace(/<!--[\s\S]*?-->/g, '');
}

function walkCorpusFiles(dir, sink) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) {
        walkCorpusFiles(path.join(dir, entry.name), sink);
      }
      continue;
    }
    const isTs = entry.name.endsWith('.ts');
    const isHtml = entry.name.endsWith('.html');
    if (!isTs && !isHtml) {
      continue;
    }
    if (entry.name.endsWith('.spec.ts') || entry.name.endsWith('.d.ts')) {
      continue;
    }
    sink.push(path.join(dir, entry.name));
  }
}

function loadCorpus(rootAbs) {
  const cached = corpusCache.get(rootAbs);
  if (cached) {
    return cached;
  }
  const files = [];
  walkCorpusFiles(rootAbs, files);
  const corpus = files.map((file) => {
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      // unreadable file: treat as empty, never as a reader
    }
    return { file, text: file.endsWith('.html') ? stripHtmlComments(text) : stripTsComments(text) };
  });
  corpusCache.set(rootAbs, corpus);
  return corpus;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Export headers and file texts per cached root corpus. */
const corpusIndexCache = new WeakMap();

const EXPORT_HEADER =
  /\bexport\s+(?:declare\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)([^{;]*)/g;

function indexOf(rootCorpus) {
  const cached = corpusIndexCache.get(rootCorpus);
  if (cached) {
    return cached;
  }
  const headers = [];
  const textByFile = new Map();
  for (const { file, text } of rootCorpus) {
    textByFile.set(file, text);
    if (!file.endsWith('.ts')) {
      continue;
    }
    for (const match of text.matchAll(EXPORT_HEADER)) {
      headers.push({ name: match[1], header: match[2] });
    }
  }
  const index = { headers, textByFile };
  corpusIndexCache.set(rootCorpus, index);
  return index;
}

function anchorPattern(anchors) {
  return new RegExp(`\\b(?:${[...anchors].map(escapeRegExp).join('|')})\\b`);
}

/**
 * The interface name, the declaring file's exports, and every export
 * whose header names one of those, in two passes.
 */
function anchorsOf(headers, ifaceName, declaringExports) {
  const anchors = new Set([ifaceName, ...declaringExports]);
  for (let pass = 0; pass < 2; pass++) {
    const pattern = anchorPattern(anchors);
    for (const { name, header } of headers) {
      if (!anchors.has(name) && pattern.test(header)) {
        anchors.add(name);
      }
    }
  }
  return anchors;
}

/** Corpus files that reach the config; an `.html` file through its sibling `.ts`. */
function anchoredFiles(rootCorpora, anchors) {
  const pattern = anchorPattern(anchors);
  return rootCorpora.flatMap((rootCorpus) => {
    const { textByFile } = indexOf(rootCorpus);
    return rootCorpus.filter(({ file, text }) => {
      if (file.endsWith('.html')) {
        const sibling = textByFile.get(`${file.slice(0, -'.html'.length)}.ts`);
        return sibling !== undefined && pattern.test(sibling);
      }
      return pattern.test(text);
    });
  });
}

function buildReaderPattern(fieldName, callable) {
  const name = escapeRegExp(fieldName);
  // A call on a non-callable field reads some other member of that name.
  const notCalled = callable ? '' : '(?!\\s*(?:\\?\\.\\s*)?\\()';
  // `.field` covers plain and optional chaining (`?.field` contains
  // `.field`); the bracket alternative covers `cfg['field']`.
  return new RegExp(`\\.${name}\\b${notCalled}|\\[\\s*['"]${name}['"]\\s*\\]${notCalled}`);
}

function hasCorpusReader(files, declaringFileAbs, fieldName, callable) {
  const pattern = buildReaderPattern(fieldName, callable);
  for (const { file, text } of files) {
    if (file === declaringFileAbs) {
      continue;
    }
    if (pattern.test(text)) {
      return true;
    }
  }
  return false;
}

function isCallableMember(sourceCode, member) {
  if (member.type === 'TSMethodSignature') {
    return true;
  }
  if (!member.typeAnnotation) {
    return false;
  }
  return /=>|Signal|Function/.test(sourceCode.getText(member.typeAnnotation));
}

function exportedNamesOf(node) {
  const names = [];
  const declaration = node.declaration;
  if (declaration?.type === 'VariableDeclaration') {
    for (const declarator of declaration.declarations) {
      if (declarator.id?.type === 'Identifier') {
        names.push(declarator.id.name);
      }
    }
  } else if (declaration?.id?.type === 'Identifier') {
    names.push(declaration.id.name);
  }
  for (const specifier of node.specifiers ?? []) {
    if (specifier.exported?.type === 'Identifier') {
      names.push(specifier.exported.name);
    }
  }
  return names;
}

function isDeprecated(sourceCode, member) {
  return sourceCode
    .getCommentsBefore(member)
    .some((comment) => comment.type === 'Block' && comment.value.includes('@deprecated'));
}

function fieldNameOf(member) {
  const key = member.key;
  if (!key) {
    return null;
  }
  if (key.type === 'Identifier') {
    return key.name;
  }
  if (key.type === 'Literal' && typeof key.value === 'string') {
    return key.value;
  }
  return null;
}

function accessedPropertyName(node) {
  if (node.computed) {
    const prop = node.property;
    if (prop?.type === 'Literal' && typeof prop.value === 'string') {
      return prop.value;
    }
    return null;
  }
  return node.property?.type === 'Identifier' ? node.property.name : null;
}

function enclosingFunctionName(ancestors) {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const node = ancestors[i];
    if (node.type === 'FunctionDeclaration' && node.id?.name) {
      return node.id.name;
    }
    if (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') {
      const parent = ancestors[i - 1];
      if (parent?.type === 'VariableDeclarator' && parent.id?.type === 'Identifier') {
        return parent.id.name;
      }
    }
  }
  return null;
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require every field of an exported config / i18n / labels / templates ' +
        'interface to have at least one reader outside config plumbing. ' +
        'A field nobody reads is dead API surface.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          srcRoots: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
          },
          interfacePattern: { type: 'string' },
          ignore: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      deadField:
        "'{{iface}}.{{field}}' is declared but never read (searched {{roots}}, " +
        'excluding config plumbing). Wire a consumer or remove the field. A field ' +
        "that only consumers read belongs on this rule's ignore list with a reason.",
    },
  },

  create(context) {
    const options = context.options[0] ?? {};
    const srcRoots = options.srcRoots ?? DEFAULT_SRC_ROOTS;
    const interfacePattern = new RegExp(options.interfacePattern ?? DEFAULT_INTERFACE_PATTERN);
    const ignore = new Set(options.ignore ?? []);
    const cwd = context.cwd ?? process.cwd();
    const declaringFileAbs = path.resolve(context.filename ?? context.getFilename());
    const rootLabels = srcRoots.join(', ');
    const sourceCode = context.sourceCode ?? context.getSourceCode();

    /** Property names read in this file outside plumbing (with-/provide-/define-) bodies. */
    const localReads = new Set();
    /** Matching interfaces collected during the traversal. */
    const interfaces = [];
    /** Names this file exports: anchors for every interface it declares. */
    const declaringExports = new Set();

    function isIgnored(ifaceName, fieldName) {
      return ignore.has(`${ifaceName}.${fieldName}`) || ignore.has(`${ifaceName}.*`);
    }

    return {
      MemberExpression(node) {
        const name = accessedPropertyName(node);
        if (!name || localReads.has(name)) {
          return;
        }
        const fnName = enclosingFunctionName(sourceCode.getAncestors(node));
        if (fnName && PLUMBING_FN_PATTERN.test(fnName)) {
          return;
        }
        localReads.add(name);
      },

      ExportNamedDeclaration(node) {
        for (const name of exportedNamesOf(node)) {
          declaringExports.add(name);
        }
      },

      TSInterfaceDeclaration(node) {
        const ifaceName = node.id?.name;
        if (!ifaceName || !interfacePattern.test(ifaceName)) {
          return;
        }
        if (node.parent?.type !== 'ExportNamedDeclaration') {
          return;
        }
        interfaces.push(node);
      },

      'Program:exit'() {
        if (interfaces.length === 0) {
          return;
        }
        const rootCorpora = srcRoots.map((root) => loadCorpus(path.resolve(cwd, root)));
        const headers = rootCorpora.flatMap((rootCorpus) => indexOf(rootCorpus).headers);
        for (const iface of interfaces) {
          const ifaceName = iface.id.name;
          let readers = null;
          for (const member of iface.body?.body ?? []) {
            if (member.type !== 'TSPropertySignature' && member.type !== 'TSMethodSignature') {
              continue;
            }
            const fieldName = fieldNameOf(member);
            if (!fieldName || isIgnored(ifaceName, fieldName)) {
              continue;
            }
            if (isDeprecated(sourceCode, member)) {
              continue;
            }
            if (localReads.has(fieldName)) {
              continue;
            }
            readers ??= anchoredFiles(rootCorpora, anchorsOf(headers, ifaceName, declaringExports));
            if (hasCorpusReader(readers, declaringFileAbs, fieldName, isCallableMember(sourceCode, member))) {
              continue;
            }
            context.report({
              node: member,
              messageId: 'deadField',
              data: { iface: ifaceName, field: fieldName, roots: rootLabels },
            });
          }
        }
      },
    };
  },
};
