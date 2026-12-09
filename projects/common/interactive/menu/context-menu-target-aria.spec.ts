import { describe, expect, it } from 'vitest';

import { resolveContextMenuTargetAria } from './context-menu-target-aria';

function el(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.firstElementChild as HTMLElement;
}

function resolve(html: string) {
  const target = el(html);
  return resolveContextMenuTargetAria(target, target.getAttribute('role'));
}

describe('resolveContextMenuTargetAria', () => {
  it.each([
    ['role="button"', '<div role="button"></div>'],
    ['role="treeitem"', '<div role="treeitem"></div>'],
    ['native button', '<button type="button"></button>'],
    ['input[type=search][list]', '<input type="search" list="l">'],
    ['input[type=text][list]', '<input type="text" list="l">'],
    ['a[href]', '<a href="#x"></a>'],
  ])('%s allows aria-haspopup and aria-expanded', (_, html) => {
    expect(resolve(html)).toEqual({ haspopup: true, expanded: true });
  });

  it.each([
    ['role="slider"', '<div role="slider"></div>'],
    ['role="textbox"', '<div role="textbox"></div>'],
    ['textarea', '<textarea></textarea>'],
    ['input[type=search]', '<input type="search">'],
    ['input without type', '<input>'],
  ])('%s allows aria-haspopup only', (_, html) => {
    expect(resolve(html)).toEqual({ haspopup: true, expanded: false });
  });

  it.each([
    ['role="checkbox"', '<div role="checkbox"></div>'],
    ['role="switch"', '<div role="switch"></div>'],
    ['role="row"', '<div role="row"></div>'],
    ['input[type=checkbox]', '<input type="checkbox">'],
  ])('%s allows aria-expanded only', (_, html) => {
    expect(resolve(html)).toEqual({ haspopup: false, expanded: true });
  });

  it.each([
    ['input[type=radio]', '<input type="radio">'],
    ['input[type=hidden]', '<input type="hidden">'],
    ['role-less div', '<div></div>'],
    ['a without href', '<a></a>'],
    ['role="presentation"', '<div role="presentation"></div>'],
  ])('%s allows neither', (_, html) => {
    expect(resolve(html)).toEqual({ haspopup: false, expanded: false });
  });

  it('reads only the first token of the role and folds its case', () => {
    expect(resolve('<div role="BUTTON menuitem"></div>')).toEqual({
      haspopup: true,
      expanded: true,
    });
    expect(resolve('<div role="  Checkbox button"></div>')).toEqual({
      haspopup: false,
      expanded: true,
    });
  });

  it('prefers an explicit role over the native implicit role', () => {
    const button = el('<button type="button"></button>');
    expect(resolveContextMenuTargetAria(button, 'checkbox')).toEqual({
      haspopup: false,
      expanded: true,
    });
  });

  it('falls back to the implicit role when the role attribute is blank', () => {
    const button = el('<button type="button"></button>');
    expect(resolveContextMenuTargetAria(button, '   ')).toEqual({
      haspopup: true,
      expanded: true,
    });
  });

  it('treats a table row without a role attribute as role-less', () => {
    const table = document.createElement('table');
    table.innerHTML = '<tbody><tr><td>x</td></tr></tbody>';
    const row = table.querySelector('tr') as HTMLElement;
    expect(resolveContextMenuTargetAria(row, null)).toEqual({ haspopup: false, expanded: false });
  });
});
