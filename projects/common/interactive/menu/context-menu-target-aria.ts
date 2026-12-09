/** Roles that allow `aria-haspopup` (ARIA 1.2, used in plus inherited into). */
const HASPOPUP_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
  'combobox',
  'gridcell',
  'link',
  'menuitem',
  'slider',
  'tab',
  'textbox',
  'treeitem',
  'columnheader',
  'menuitemcheckbox',
  'menuitemradio',
  'rowheader',
  'searchbox',
]);

/** Roles that allow `aria-expanded` (ARIA 1.2, used in plus inherited into). */
const EXPANDED_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
  'checkbox',
  'combobox',
  'gridcell',
  'link',
  'listbox',
  'menuitem',
  'row',
  'rowheader',
  'tab',
  'treeitem',
  'columnheader',
  'menuitemcheckbox',
  'menuitemradio',
  'switch',
]);

const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set(['text', 'email', 'tel', 'url']);
const BUTTON_INPUT_TYPES: ReadonlySet<string> = new Set(['button', 'submit', 'reset', 'image']);

/**
 * Role of a context-menu target: the first token of the given `role`, else the
 * implicit role of a native host (HTML-AAM), else `null`.
 */
function contextMenuHostRole(element: HTMLElement, role: string | null): string | null {
  const explicit = role?.trim().split(/\s+/)[0]?.toLowerCase();
  if (explicit) {
    return explicit;
  }
  const tag = element.tagName.toLowerCase();
  if (tag === 'button') {
    return 'button';
  }
  if (tag === 'a') {
    return element.hasAttribute('href') ? 'link' : null;
  }
  if (tag === 'textarea') {
    return 'textbox';
  }
  if (tag !== 'input') {
    return null;
  }
  const type = (element.getAttribute('type') ?? 'text').toLowerCase();
  const hasList = element.hasAttribute('list');
  if (TEXT_INPUT_TYPES.has(type)) {
    return hasList ? 'combobox' : 'textbox';
  }
  if (type === 'search') {
    return hasList ? 'combobox' : 'searchbox';
  }
  if (BUTTON_INPUT_TYPES.has(type)) {
    return 'button';
  }
  if (type === 'range') {
    return 'slider';
  }
  if (type === 'checkbox') {
    return 'checkbox';
  }
  return null;
}

/**
 * Which context-menu ARIA a target's role allows, as resolved by
 * {@link resolveContextMenuTargetAria}.
 *
 * @internal
 */
export interface CngxContextMenuTargetAria {
  /** The role allows `aria-haspopup`, and so `aria-controls` while the menu is open. */
  readonly haspopup: boolean;
  /** The role allows `aria-expanded`. */
  readonly expanded: boolean;
}

/**
 * Resolves which target ARIA a context-menu trigger may write on its host.
 *
 * ARIA 1.2 allows `aria-haspopup` and `aria-expanded` only on certain roles
 * (used in plus inherited into), so a trigger on a role-less zone must write
 * neither. The role is the first token of the given `role` attribute (case
 * folded), else the HTML-AAM implicit role of a native `<button>`, `<a href>`,
 * `<textarea>` or `<input>` (by `type`, `list` turns a text or search input
 * into a combobox), else none. No other implicit role is derived: a `<tr>`
 * (HTML-AAM `row`) or `<li>` (`listitem`) without a `role` attribute is
 * treated as role-less.
 *
 * Pure and DI-free: the caller passes the host's `role` attribute, the
 * template-written one (`HostAttributeToken`) until the first render and the
 * one read from the element after it, so a role set by another directive's
 * host metadata or bindings counts. Shared by `CngxContextMenuTrigger` and
 * `CngxContextMenuFor` (`@cngx/ui/context-menu`).
 *
 * @param element The trigger host.
 * @param role The host's `role` attribute, `null` when absent.
 * @returns Whether the role allows `aria-haspopup` and `aria-expanded`.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/context-menu-target-aria.ts
 * @internal
 */
export function resolveContextMenuTargetAria(
  element: HTMLElement,
  role: string | null,
): CngxContextMenuTargetAria {
  const hostRole = contextMenuHostRole(element, role);
  if (hostRole === null) {
    return { haspopup: false, expanded: false };
  }
  return { haspopup: HASPOPUP_ROLES.has(hostRole), expanded: EXPANDED_ROLES.has(hostRole) };
}
