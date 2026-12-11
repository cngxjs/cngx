import {
  afterNextRender,
  computed,
  ElementRef,
  HostAttributeToken,
  inject,
  signal,
  type Signal,
} from '@angular/core';

/**
 * Roles that allow `aria-haspopup` (ARIA 1.2, used in plus inherited into),
 * minus `combobox`: its `aria-haspopup` names its own popup (`listbox` by
 * default), so a context menu leaves it to the combobox.
 */
const HASPOPUP_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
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

/**
 * Roles on which `aria-expanded` states the menu-button popup (APG Menu Button):
 * a subset of `HASPOPUP_ROLES` that allows `aria-expanded` (ARIA 1.2) and does
 * not use it for its own expansion (`treeitem` excluded).
 */
const MENU_EXPANDED_ROLES: ReadonlySet<string> = new Set([
  'application',
  'button',
  'columnheader',
  'gridcell',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'rowheader',
  'tab',
]);

/** HTML-AAM implicit role of an `<input>` by `type`. */
const INPUT_ROLES: ReadonlyMap<string, string> = new Map([
  ['text', 'textbox'],
  ['email', 'textbox'],
  ['tel', 'textbox'],
  ['url', 'textbox'],
  ['search', 'searchbox'],
  ['button', 'button'],
  ['submit', 'button'],
  ['reset', 'button'],
  ['image', 'button'],
  ['range', 'slider'],
  ['checkbox', 'checkbox'],
]);

/** HTML-AAM implicit role of an `<input list>` by `type`, where `list` changes it. */
const LIST_INPUT_ROLES: ReadonlyMap<string, string> = new Map([
  ['text', 'combobox'],
  ['email', 'combobox'],
  ['tel', 'combobox'],
  ['url', 'combobox'],
  ['search', 'combobox'],
]);

function inputRole(element: HTMLElement): string | null {
  const type = (element.getAttribute('type') ?? 'text').toLowerCase();
  const listRole = element.hasAttribute('list') ? LIST_INPUT_ROLES.get(type) : undefined;
  return listRole ?? INPUT_ROLES.get(type) ?? null;
}

/** HTML-AAM implicit role of a native host by tag name. */
const NATIVE_ROLES: ReadonlyMap<string, (element: HTMLElement) => string | null> = new Map([
  ['button', () => 'button'],
  ['a', (element: HTMLElement) => (element.hasAttribute('href') ? 'link' : null)],
  ['textarea', () => 'textbox'],
  ['input', inputRole],
]);

/**
 * Role of a context-menu target: the first token of the given `role`, else the
 * implicit role of a native host (HTML-AAM), else `null`.
 */
function contextMenuHostRole(element: HTMLElement, role: string | null): string | null {
  const explicit = role?.trim().split(/\s+/)[0]?.toLowerCase();
  if (explicit) {
    return explicit;
  }
  return NATIVE_ROLES.get(element.tagName.toLowerCase())?.(element) ?? null;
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
  /** The role takes `aria-expanded` as the menu-button state; implies `haspopup`. */
  readonly expanded: boolean;
}

/**
 * Resolves which target ARIA a context-menu trigger may write on its host.
 *
 * ARIA 1.2 allows `aria-haspopup` only on certain roles (used in plus
 * inherited into), so a trigger on a role-less zone must write neither
 * attribute. `aria-expanded` follows the APG Menu Button pattern: it is written
 * only on a role that also takes `aria-haspopup`, and never on a role that owns
 * `aria-expanded` for its own expansion (`treeitem`, `row`). A combobox target
 * (`role="combobox"`, a text or search `<input list>`) gets neither: its
 * `aria-haspopup` names its own popup, so the popup type stays the combobox's. The
 * role is the first token of the given `role` attribute (case folded), else the
 * HTML-AAM implicit role of a native `<button>`, `<a href>`, `<textarea>` or
 * `<input>` (by `type`, `list` turns a text or search input into a combobox),
 * else none. A `<tr>` or `<li>` without a `role` attribute is treated as
 * role-less: implicit roles other than the four native hosts are not derived.
 *
 * Pure and DI-free: the caller passes the host's `role` attribute.
 * {@link injectContextMenuTargetAria} wraps it for a directive host.
 *
 * @param element The trigger host.
 * @param role The host's `role` attribute, `null` when absent.
 * @returns Whether the role takes `aria-haspopup` and the menu-button `aria-expanded`.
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
  return { haspopup: HASPOPUP_ROLES.has(hostRole), expanded: MENU_EXPANDED_ROLES.has(hostRole) };
}

/**
 * Context-menu target ARIA gate for the current directive host, as resolved by
 * {@link resolveContextMenuTargetAria}.
 *
 * The role is the template-written one (`HostAttributeToken`) until the first
 * render, then the one read from the element, so a role another directive sets
 * through its host metadata or bindings counts too. Read once, a later role
 * change is not tracked. Shared by `CngxContextMenuTrigger` and
 * `CngxContextMenuFor` (`@cngx/ui/context-menu`).
 *
 * Call in an injection context (a field initializer or the constructor).
 *
 * @returns Whether the host role takes `aria-haspopup` and the menu-button `aria-expanded`.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/menu/context-menu-target-aria.ts
 * @internal
 */
export function injectContextMenuTargetAria(): Signal<CngxContextMenuTargetAria> {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const role = signal<string | null>(inject(new HostAttributeToken('role'), { optional: true }));
  afterNextRender(() => role.set(element.getAttribute('role')));
  return computed(() => resolveContextMenuTargetAria(element, role()));
}
