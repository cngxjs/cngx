import { describe, expect, it } from 'vitest';

import {
  changelogTarget,
  collapseBlankLines,
  joinWrappedTableRows,
  tidyChangelog,
} from '../changelog.mjs';

const lines = (...rows) => rows.join('\n');

describe('joinWrappedTableRows', () => {
  it('joins a row that a commit body wrapped over several lines', () => {
    const text = lines(
      '  |Before|After|',
      '  |-|-|',
      '  |`mode="mini"`|`mode="side"` + `[(collapsed)]`, peek via',
      '  `expandOnHover`|',
      '  |`a`|`b`|',
    );
    expect(joinWrappedTableRows(text)).toBe(
      lines(
        '  |Before|After|',
        '  |-|-|',
        '  |`mode="mini"`|`mode="side"` + `[(collapsed)]`, peek via `expandOnHover`|',
        '  |`a`|`b`|',
      ),
    );
  });

  it('joins a wrapped header row', () => {
    const text = lines('|Token set', 'on|Before|', '|-|-|', '|a|b|');
    expect(joinWrappedTableRows(text)).toBe(lines('|Token set on|Before|', '|-|-|', '|a|b|'));
  });

  it('drops blank lines between two rows of one table', () => {
    const text = lines('|Before|After|', '|-|-|', '|a|b|', '', '|c|d|', '', '|e', 'f|');
    expect(joinWrappedTableRows(text)).toBe(
      lines('|Before|After|', '|-|-|', '|a|b|', '|c|d|', '|e f|'),
    );
  });

  it('keeps the blank line that ends a table before prose', () => {
    const text = lines('|Before|After|', '|-|-|', '|a|b|', '', 'Prose after.');
    expect(joinWrappedTableRows(text)).toBe(text);
  });

  it('keeps two tables apart when a new header follows the blank line', () => {
    const text = lines('|A|B|', '|-|-|', '|a|b|', '', '|C|D|', '|-|-|', '|c|d|');
    expect(joinWrappedTableRows(text)).toBe(text);
  });

  it('leaves a prose line that only starts with a pipe alone', () => {
    const text = lines(
      '  `CngxFilterBuilderConfig.i18n` is typed `T',
      '  | Signal<T>` and holds a Signal once its',
      '  feature ran.',
    );
    expect(joinWrappedTableRows(text)).toBe(text);
  });

  it('stops a join at a blank line when the row never closes', () => {
    const text = lines('|A|B|', '|-|-|', '|a|open', 'tail', '', 'Prose.');
    expect(joinWrappedTableRows(text)).toBe(lines('|A|B|', '|-|-|', '|a|open tail', '', 'Prose.'));
  });
});

describe('collapseBlankLines', () => {
  it('collapses runs of blank lines into one', () => {
    expect(collapseBlankLines('## 0.4.0\n\n\n\n### Features\n  \n\n- a')).toBe(
      '## 0.4.0\n\n### Features\n\n- a',
    );
  });
});

describe('tidyChangelog', () => {
  it('repairs the tables and the gaps in one pass', () => {
    expect(tidyChangelog(lines('|A|B|', '|-|-|', '|a', 'b|', '', '', '', 'Prose.'))).toBe(
      lines('|A|B|', '|-|-|', '|a b|', '', 'Prose.'),
    );
  });
});

describe('changelogTarget', () => {
  it.each([
    [['-o', 'CHANGELOG.md', '--tag', 'v0.4.0'], 'CHANGELOG.md'],
    [['--output', 'OUT.md'], 'OUT.md'],
    [['--unreleased', '--prepend', 'CHANGELOG.md'], 'CHANGELOG.md'],
    [['--unreleased'], null],
    [['-o'], null],
  ])('reads the file git-cliff writes from %j', (args, target) => {
    expect(changelogTarget(args)).toBe(target);
  });
});
