#!/usr/bin/env node
// Runs git-cliff with the given arguments, then repairs what a hard-wrapped
// commit body breaks (table rows, paragraph lines) and collapses the
// blank-line runs of the template.
// A breaking-change footer is copied verbatim from the squash-merge body,
// which wraps at ~72 columns, so a migration table arrives with rows split
// over several lines and renders as broken text. The template (cliff.toml)
// cannot rejoin them: Tera has no line loop and the regex preprocessors have
// no lookahead.
//
// Usage: node scripts/changelog.mjs <git-cliff args>
// The file it repairs is the one named by -o / --output / --prepend.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DELIMITER_ROW = /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/;
const isRowStart = (line) => line.trimStart().startsWith('|');
const isRowEnd = (line) => line.trimEnd().endsWith('|');
const isBlank = (line) => line.trim() === '';

// The row that starts at `start`, with its wrapped tail joined, and the index
// of its last line. A blank line or the end of the text stops the join.
function readRow(lines, start) {
  let row = lines[start];
  let end = start;
  while (!isRowEnd(row) && end + 1 < lines.length && !isBlank(lines[end + 1])) {
    end++;
    row = `${row.trimEnd()} ${lines[end].trim()}`;
  }
  return { row, end };
}

// A header row: a row whose next line is the `|-|-|` delimiter.
function isHeaderAt(lines, start) {
  if (!isRowStart(lines[start])) {
    return false;
  }
  const next = lines[readRow(lines, start).end + 1];
  return next !== undefined && DELIMITER_ROW.test(next);
}

/**
 * Repairs the tables a hard-wrapped commit body breaks. A table starts at a
 * header row followed by the `|-|-|` delimiter; inside it every row that runs
 * over several lines is joined into one, and blank lines between two rows are
 * dropped. A blank line before a new header row still separates two tables,
 * and a prose line that only starts with `|` (a wrapped `T | U` type) is left
 * alone.
 */
export function joinWrappedTableRows(text) {
  const lines = text.split('\n');
  const out = [];
  let inTable = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inTable && isBlank(line)) {
      let next = i;
      while (next < lines.length && isBlank(lines[next])) {
        next++;
      }
      const rowFollows = next < lines.length && isRowStart(lines[next]) && !isHeaderAt(lines, next);
      if (rowFollows) {
        i = next - 1;
        continue;
      }
    }
    if (isRowStart(line) && (inTable || isHeaderAt(lines, i))) {
      const { row, end } = readRow(lines, i);
      out.push(row);
      i = end;
      inTable = true;
      continue;
    }
    inTable = false;
    out.push(line);
  }
  return out.join('\n');
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/;
const FENCE = /^\s*(?:```|~~~)/;

// A line that opens its own block: a list item, heading, quote or fence.
const opensBlock = (line) =>
  LIST_ITEM.test(line) || /^\s*#/.test(line) || /^\s*>/.test(line) || FENCE.test(line);

/**
 * Joins the hard-wrapped lines of every paragraph and list item into one line.
 * A commit body wraps at ~72 columns, and viewers that render a single line
 * break as a break (editor previews, some GitHub views) show the breaking
 * changes as a ragged column. Run after {@link joinWrappedTableRows}: a table
 * row (a line after a header or another row) stays on its own line, and so do
 * list items, headings, quotes, fenced code and blank lines. A prose line that
 * only starts with `|` (a wrapped `T | U` type) joins its paragraph.
 */
export function unwrapParagraphs(text) {
  const lines = text.split('\n');
  const out = [];
  let inFence = false;
  let joinable = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (FENCE.test(line)) {
      inFence = !inFence;
      joinable = false;
      out.push(line);
      continue;
    }
    if (inFence || isBlank(line)) {
      joinable = false;
      out.push(line);
      continue;
    }
    const tableRow = isRowStart(line) && (isHeaderAt(lines, i) || isRowStart(lines[i - 1] ?? ''));
    if (tableRow) {
      joinable = false;
      out.push(line);
      continue;
    }
    if (joinable && !opensBlock(line)) {
      out[out.length - 1] = `${out[out.length - 1].trimEnd()} ${line.trim()}`;
      continue;
    }
    out.push(line);
    joinable = !/^\s*#/.test(line) && !/^\s*>/.test(line);
  }
  return out.join('\n');
}

/** Collapses every run of blank lines into one, as the template leaves gaps of two or three. */
export function collapseBlankLines(text) {
  return text.replace(/\n(?:[ \t]*\n){2,}/g, '\n\n');
}

/** Every repair the changelog gets after git-cliff rendered it. */
export function tidyChangelog(text) {
  return collapseBlankLines(unwrapParagraphs(joinWrappedTableRows(text)));
}

/** The changelog file a git-cliff argument list writes. */
export function changelogTarget(args) {
  const flag = args.findIndex((arg) => arg === '-o' || arg === '--output' || arg === '--prepend');
  if (flag < 0 || flag + 1 >= args.length) {
    return null;
  }
  return args[flag + 1];
}

function main() {
  const args = process.argv.slice(2);
  execFileSync('git-cliff', args, { stdio: 'inherit' });
  const target = changelogTarget(args);
  if (!target) {
    return;
  }
  writeFileSync(target, tidyChangelog(readFileSync(target, 'utf8')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
