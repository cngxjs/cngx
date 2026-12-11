# Menu

WAI-ARIA `role="menu"` primitive with action items, checkable items, radio groups, separators, submenus, dropdown trigger, context-menu trigger, typeahead, and a polite live-region announcer. The family is built from small directives that compose: `CngxMenu` is the container, the items carry their own role, and the triggers wrap menus in popovers. No `ControlValueAccessor`, no inheritance, no monolithic options object - everything wires through inputs and DI.

## Import

```ts
import {
  CngxMenu,
  CngxMenuItem,
  CngxMenuItemCheckbox,
  CngxMenuItemRadio,
  CngxMenuItemSubmenu,
  CngxMenuGroup,
  CngxMenuSeparator,
  CngxMenuTrigger,
  CngxContextMenuTrigger,
  CngxMenuItemIcon,
  CngxMenuItemLabel,
  CngxMenuItemKbd,
  CngxMenuItemSuffix,
} from '@cngx/common/interactive';
import { CngxPopover, CngxPopoverTrigger } from '@cngx/common/popover';
```

## Quick start

### Action menu

A `cngxMenu` with `cngxMenuItem` children. The menu fires `itemActivated` on Enter/Space/click; the consumer owns the side effect. A submenu parent does not fire it: its activation opens the submenu.

```html
<ul cngxMenu [label]="'File actions'" tabindex="0"
    (itemActivated)="run($any($event))">
  <li cngxMenuItem value="new">New</li>
  <li cngxMenuItem value="open">Open</li>
  <li cngxMenuSeparator></li>
  <li cngxMenuItem value="save">Save</li>
  <li cngxMenuItem value="save-as" [disabled]="true">Save as</li>
</ul>
```

### Dropdown menu (button + popover)

`CngxMenuTrigger` wires a focusable element to the menu and the popover. Co-host `[cngxPopoverTrigger]`: it writes `aria-haspopup`, `aria-expanded` and `aria-controls` (a trigger without it warns [`CNGX1074`](../../../../core-concepts/error-codes/cngx1074.md) in development). `CngxMenuTrigger` itself writes none of the three; it hands `menu` and the menu's id to the popover trigger. Activation routes through one decision (WAI-ARIA APG Menu): a plain item closes the whole menu chain, a submenu parent opens its submenu, and a checkbox or radio item stays open on click and `Space` and closes on `Enter`.

```html
<button type="button"
        [cngxMenuTrigger]="menu"
        [cngxPopoverTrigger]="pop"
        [popover]="pop"
        (click)="pop.toggle()">
  Actions
</button>

<div cngxPopover #pop="cngxPopover">
  <ul cngxMenu [label]="'Actions'" tabindex="0" #menu="cngxMenu"
      (itemActivated)="run($any($event))">
    <li cngxMenuItem value="new">New</li>
    <li cngxMenuItem value="open">Open</li>
  </ul>
</div>
```

### Submenu

`CngxMenuItemSubmenu` sits on the same element as the parent `cngxMenuItem`. A submenu popover placed inside the outer popover needs no `[exclusive]` binding: a nested popover never evicts its ancestor, so the outer popover stays open. Eviction ancestry is DOM containment, so a submenu popover placed as a sibling of the outer one (the layout below) needs `[exclusive]="false"`, otherwise opening it closes the outer menu. ArrowRight opens, ArrowLeft / Escape closes.

```html
<li cngxMenuItem
    [cngxMenuItemSubmenu]="recentPop"
    [submenuMenu]="recentMenu"
    value="recent">
  Open recent
</li>

<div cngxPopover #recentPop="cngxPopover" placement="right-start"
     [exclusive]="false"
     [positionTryFallbacks]="submenuFallbacks">
  <ul cngxMenu [label]="'Recent files'" tabindex="0" #recentMenu="cngxMenu">
    <li cngxMenuItem value="plan.md">plan.md</li>
    <li cngxMenuItem value="notes.txt">notes.txt</li>
  </ul>
</div>
```

#### Submenu collision recovery

When the preferred edge clips the viewport, CSS Anchor Positioning's `position-try-fallbacks` flips the submenu to a fitting edge. The library ships `CNGX_SUBMENU_TRY_FALLBACKS` (`['flip-inline', 'flip-block', 'flip-block flip-inline']`) as the recommended chain. It covers right-edge, bottom-edge, and diagonal clipping, and it is inline-first on purpose: a submenu opens beside its parent item and clips at the inline edge first. The `@cngx/forms/select` panel chain is block-first, because a panel opens below its trigger.

```ts
import { CNGX_SUBMENU_TRY_FALLBACKS } from '@cngx/common/interactive';

// A template cannot read a module constant; expose it as a field.
protected readonly submenuFallbacks = CNGX_SUBMENU_TRY_FALLBACKS;
```

`CngxMenuItemSubmenu` emits a one-shot dev-mode warning when a submenu popover ships without `positionTryFallbacks` so the wiring stays explicit.

### Checkable items and radio groups

`CngxMenuItemCheckbox` owns its `checked` model. `CngxMenuItemRadio` reads / writes the selected value through the enclosing `CngxMenuGroup`. Both render the correct `aria-checked`. Click, `Enter` and `Space` toggle a checkbox item and select a radio item; inside a trigger, click and `Space` keep the menu open and `Enter` closes it.

While checked, each item inserts a leading `aria-hidden` indicator as its first child: a check glyph (`CNGX_ICON_CHECK`) on checkbox items, a dot (`CNGX_ICON_DOT`) on radio items. `aria-checked` carries the state; the indicator never joins the name. The base skin hides it while the item projects a `cngxMenuItemIcon`. A component that applies either item through `hostDirectives` and renders its own checked cue provides `CNGX_MENU_ITEM_OWN_INDICATOR` (`true`) on the item element to skip it.

`<div>` hosts keep the group valid HTML: a `<ul>` takes only `<li>` children.

```html
<div cngxMenu [label]="'Text formatting'" tabindex="0">
  <div cngxMenuItemCheckbox value="bold" [(checked)]="bold">Bold</div>
  <div cngxMenuItemCheckbox value="italic" [(checked)]="italic">Italic</div>
  <div cngxMenuSeparator></div>
  <div cngxMenuGroup [label]="'Alignment'" [(selectedValue)]="align">
    <div cngxMenuItemRadio value="left">Left</div>
    <div cngxMenuItemRadio value="center">Center</div>
    <div cngxMenuItemRadio value="right">Right</div>
  </div>
</div>
```

### Context menu

`CngxContextMenuTrigger` opens the menu at the pointer location on `contextmenu` (right-click) or `Shift+F10` when the host is focused. Activation routes like the dropdown trigger: a plain item closes the menu, so the handler only runs the action.

```html
<div tabindex="0" [cngxContextMenuTrigger]="ctx" [popover]="pop">
  Right-click here
</div>
<div cngxPopover #pop="cngxPopover">
  <ul cngxMenu [label]="'Context actions'" tabindex="0" #ctx="cngxMenu"
      (itemActivated)="run($any($event))">
    <li cngxMenuItem value="cut">Cut</li>
    <li cngxMenuItem value="copy">Copy</li>
    <li cngxMenuItem value="paste">Paste</li>
  </ul>
</div>
```

The trigger writes only the ARIA its host role allows. This role-less `<div>` gets no `aria-haspopup`, `aria-expanded` or `aria-controls`; a host with a static role that takes them (`button`, `link`, `treeitem`, ...) or a native `<button>` gets them (see [Accessibility](#accessibility)).

## Family map

| Symbol | Purpose |
|-|-|
| `CngxMenu` (`[cngxMenu]`) | Container with `role="menu"`. Hosts `CngxActiveDescendant`, collects submenu items, emits `itemActivated` (not for a submenu parent). |
| `CngxMenuItem` (`[cngxMenuItem]`) | Action item (`role="menuitem"`). Click and keyboard activation; no selection state. |
| `CngxMenuItemCheckbox` (`[cngxMenuItemCheckbox]`) | Checkable item (`role="menuitemcheckbox"`). Two-way `checked` model. |
| `CngxMenuItemRadio` (`[cngxMenuItemRadio]`) | Radio item (`role="menuitemradio"`). Mutually exclusive within the enclosing `CngxMenuGroup`. |
| `CngxMenuItemSubmenu` (`[cngxMenuItemSubmenu]`) | Companion on a `cngxMenuItem` that opens a nested menu. Adds `aria-haspopup="menu"` and reactive `aria-expanded`. |
| `CngxMenuGroup` (`[cngxMenuGroup]`) | Logical grouping with `role="group"`. Owns the radio group's `selectedValue`. |
| `CngxMenuSeparator` (`[cngxMenuSeparator]`) | `role="separator"`. Skipped by arrow-key navigation and typeahead. |
| `CngxMenuTrigger` (`[cngxMenuTrigger]`) | Pairs a focusable element with a `CngxMenu` and a popover. Drives the focus stack for nested submenus. |
| `CngxContextMenuTrigger` (`[cngxContextMenuTrigger]`) | Opens a menu at pointer coordinates on `contextmenu` / `Shift+F10`. |

## Slot markers

Marker directives applied to children of a `cngxMenuItem` (or any of its checkable variants). They add a single BEM class for styling; no inputs, no behaviour. Order is consumer-controlled.

| Marker | Host class |
|-|-|
| `CngxMenuItemIcon` (`[cngxMenuItemIcon]`) | `cngx-menu-item__icon` |
| `CngxMenuItemLabel` (`[cngxMenuItemLabel]`) | `cngx-menu-item__label` |
| `CngxMenuItemSuffix` (`[cngxMenuItemSuffix]`) | `cngx-menu-item__suffix` |
| `CngxMenuItemKbd` (`[cngxMenuItemKbd]`) | `cngx-menu-item__kbd` |

```html
<li cngxMenuItem value="new">
  <span cngxMenuItemIcon>📄</span>
  <span cngxMenuItemLabel>New</span>
  <kbd cngxMenuItemKbd>⌘N</kbd>
</li>
```

## Configuration

Every menu directive in the family reads `CNGX_MENU_CONFIG`. The defaults are English and library-conservative; override at app root or per component scope.

```ts
bootstrapApplication(AppComponent, {
  providers: [
    provideCngxMenu(
      withAriaLabels({
        itemActivated: 'Done',
        menuDismissed: 'Actions closed',
      }),
    ),
  ],
});
```

The five announced strings are `submenuOpened`, `submenuClosed`, `itemActivated`, `itemDisabled` and `menuDismissed`. Their defaults come from the `menu` section of the active language pack, so a German app gets them from `CNGX_LANGUAGE_DE` (`@cngx/core/i18n/de`) without `withAriaLabels`; the feature is for wording of your own.

`provideCngxMenu(...)` is the aggregator. It dispatches features to the matching surface; today every feature targets `CNGX_MENU_CONFIG`, but the discriminator scaffold is in place so future surfaces (e.g. announcer overrides) compose through the same call.

For a component-scoped override use `provideMenuConfigAt(...)` in `viewProviders`. It inherits the parent config and applies the features on top.

| Feature | Default | Purpose |
|-|-|-|
| `withAriaLabels(partial)` | Language pack | Partial override of the five announced strings. Unset keys keep their default. |
| `withSubmenuOpenDelay(ms)` | `0` | Hover dwell before a hovered submenu parent opens its submenu (the `enterDelay` of the `CngxHoverIntent` the submenu composes). Keyboard and click opens are unaffected. |
| `withSubmenuCloseDelay(ms)` | `150` | Grace period before a hover-out closes the submenu. |
| `withTryFallbacks(chain)` | `CNGX_MENU_TRY_FALLBACKS` | `position-try-fallbacks` chain the menu trigger and the context-menu triggers claim on their popover, so a clipped menu flips. `[]` opts out; a `[positionTryFallbacks]` binding on the popover still wins. |

`provideMenuConfig(...)` and `provideMenuConfigAt(...)` are the lower-level entry points if a consumer wants to bypass the aggregator. `injectMenuConfig()` resolves the merged config from the current injection scope.

## DI override tokens

Substitutable seams. Override via `providers` / `viewProviders` to swap behaviour without forking the family.

| Token | Default | Override to |
|-|-|-|
| `CNGX_MENU_CONFIG` | `DEFAULT_MENU_CONFIG` | App- or component-scoped config (use `provideCngxMenu` / `provideMenuConfigAt`). |
| `CNGX_MENU_HOST` | `CngxMenu` (via `useExisting`) | Substitute a custom menu host that satisfies `CngxMenuHost`. |
| `CNGX_MENU_NAV_STRATEGY` | `createW3CMenuStrategy()` | Plug a non-W3C ArrowLeft / ArrowRight policy. Strategy steps are pure decisions. |
| `CNGX_MENU_ANNOUNCER_FACTORY` | `createMenuAnnouncer` (root singleton) | Telemetry-wrapping, locale-aware, or test-doubled announcer. |
| `CNGX_MENU_RADIO_GROUP` | `CngxMenuGroup` (via `useExisting`) | Hand-built menu host that needs to provide a radio-group contract. |
| `CNGX_MENU_SUBMENU_ITEM` | `CngxMenuItemSubmenu` (via `useExisting`) | DI-resolvable `CngxMenuSubmenuLike` contract for a submenu companion. The menu discovers submenus via `registerSubmenuItem`, not this token. |
| `CNGX_MENU_FOCUS_STACK_FACTORY` | `createMenuFocusStack` | Swap the submenu focus-stack model (non-W3C keyboard routing, telemetry-wrapping, test-doubled stack). Shared by `CngxMenuTrigger` and the context-menu trigger core. A replacement must move DOM focus into each submenu it opens from the keyboard and back to the parent when that level closes: the focused menu's own active descendant handles every key except `ArrowRight`, `ArrowLeft` and a submenu `Escape`. |
| `CNGX_MENU_DISMISS_HANDLER_FACTORY` | `createMenuDismissHandler` | Telemetry-wrapped or test-doubled dismissal, or one of the bundled sources without the other (see Dismissal paths). |
| `CNGX_MENU_ITEM_OWN_INDICATOR` | (none) | `true` on a checkbox or radio item's element skips the built-in checked indicator, for a component that renders its own. |
| `CNGX_MENU_SUBMENU_WIRING` | (none) | Provide from a component shell to wire `CngxMenuItemSubmenu`'s popover + inner menu from DI instead of `[cngxMenuItemSubmenu]` / `[submenuMenu]` inputs. |

`createMenuRadioController({ selectedValue, name })` is the pure factory for the radio-group contract when there is no `CngxMenuGroup` directive in play.

## Accessibility

Keyboard model lives in `CngxActiveDescendant` (hosted by `CngxMenu`) plus `CngxMenuTrigger`'s focus-stack model.

Closed trigger:

- `ArrowDown` / `Enter` / `Space` opens the menu and highlights the first item.
- `ArrowUp` opens the menu and highlights the last item.
- On a blocked trigger (native `disabled`, `aria-disabled="true"`, or a co-hosted cngx button reporting `disabled`) no key opens the menu; a cngx button that becomes disabled while the menu is open closes it. A `(click)` toggle on a plain button is yours to guard; a `cngxButton` host swallows that click itself.

Open menu:

- `ArrowDown` / `ArrowUp` moves the highlight one item, looping at the ends. Separators and disabled items are skipped.
- `Home` / `End` jumps to the first / last item.
- `Enter` / `Space` activates the highlighted item: a plain item closes the menu chain, a checkbox item toggles and a radio item is selected, and the menu stays open on `Space` and closes on `Enter`. On a submenu parent it opens the submenu and transfers focus to its first item instead.
- `Escape` closes the focused submenu and any level above it, otherwise the whole menu. On the root with hover-opened submenus, it closes those first.
- `ArrowRight` on a submenu parent opens the submenu (W3C strategy). Other keys are noop per the default strategy.
- `ArrowLeft` closes the focused submenu and returns focus to its parent; on the root it closes hover-opened submenus.
- Printable characters drive typeahead: the buffer accumulates within the `[typeaheadDebounce]` input on `cngxMenu` (default `300` ms) and jumps to the next item whose label starts with the buffer.

After open, focus moves into the `role="menu"` element, which owns `aria-activedescendant` (WAI-ARIA APG Menu Button). A submenu opened by keyboard or click takes DOM focus on its own `role="menu"`, and `ArrowLeft` / `Escape` hand it back to the parent menu; a hover open leaves focus on the parent. Focus is captured at open time and restored to that element after the menu closes (via `queueMicrotask` so the DOM has settled), with two exceptions: after a focus-out close (`Tab` / `Shift+Tab` out of the menu) focus stays where it went, and after an outside click focus stays on the control the click focused; a click that moved focus to no other control restores it.

### Dismissal paths

`CngxMenuTrigger` and `CngxContextMenuTrigger` close the menu on five sources by default. `Escape` is owned by `CngxPopover` (global document listener). The other four install through `CNGX_MENU_DISMISS_HANDLER_FACTORY` (default factory: `createMenuDismissHandler`) and only attach while the menu is open.

| Source | Default | Override |
|-|-|-|
| `Escape` | always on | `[closeOnEscape]="false"` on the popover |
| `pointerdown` outside the host and the open menu chain (root popover plus every open submenu panel) | on | `withDismissOnOutsideClick(false)` |
| `scroll` (window) | off | `withDismissOnScroll(true)` |
| `blur` + `pointercancel` (bundled) | on | `withDismissOnBlur(false)` |
| focus leaving trigger and open menu chain (`'focus-out'`) | on | `withDismissOnFocusOut(false)` |

Toggle at app root:

```ts
bootstrapApplication(AppComponent, {
  providers: [
    provideCngxMenu(
      withDismissOnOutsideClick(false),
      withDismissOnScroll(true),
    ),
  ],
});
```

Or component-scope, when only one menu surface needs different policy:

```ts
@Component({
  viewProviders: [provideMenuConfigAt(withDismissOnScroll(true))],
})
```

Touch users get backdrop dismissal through the same `pointerdown` listener - no `Escape` key required. The source that closed the menu is exposed as `lastDismissSource` on both trigger directives (`exportAs: 'cngxMenuTrigger'` and `exportAs: 'cngxContextMenuTrigger'`). It holds the first source of each open cycle: an outside click on a focusable control reports `'outside-click'`, and the `'focus-out'` that follows is dropped. Swap the whole handler via `CNGX_MENU_DISMISS_HANDLER_FACTORY` when telemetry or test doubles are needed.

`lastDismissSource()` reports `'escape'` when the Escape closes the root menu: no submenu is open and the popover's Escape close is on. One known gap: a non-menu popover opened above the menu takes the Escape, and the source still reads `'escape'` while the menu stays open. An Escape in an open submenu closes that submenu and leaves the source unchanged, and an Escape on a popover with `[closeOnEscape]="false"` closes nothing and reports nothing. The close itself belongs to `CngxPopover`, which owns `closeOnEscape`; the dismiss handler only reports the keystroke and the trigger commits it when the root closes.

Roles and ARIA:

- `CngxMenu` -> `role="menu"`, `aria-label="<label>"`.
- `CngxMenuItem` -> `role="menuitem"`, `aria-disabled` when disabled.
- `CngxMenuItemCheckbox` -> `role="menuitemcheckbox"`, `aria-checked` reactive.
- `CngxMenuItemRadio` -> `role="menuitemradio"`, `aria-checked` reactive to the group.
- `CngxMenuSeparator` -> `role="separator"`, `aria-orientation="horizontal"`.
- `CngxMenuGroup` -> `role="group"`, `aria-label="<label>"`.
- `CngxMenuItemSubmenu` -> adds `aria-haspopup="menu"` and `aria-expanded` to its host.
- `CngxMenuTrigger` -> writes no ARIA itself. It hands `menu` and the menu's id to the co-hosted `CngxPopoverTrigger`, which writes `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`.
- `CngxContextMenuTrigger` -> writes on the target only what its role allows: `aria-haspopup="menu"` and, while open, `aria-controls` on a role that takes `aria-haspopup` (`button`, `link`, `treeitem`, `textbox`, ...), `aria-expanded` only on a role that also takes `aria-haspopup` and does not own `aria-expanded` (`button`, `link`, `gridcell`, `menuitem`, ...; not on `treeitem`, `combobox`, `row`, `checkbox`, `switch` or `listbox`). A role-less zone (a plain `<div>`) gets none of them, and neither does a combobox target (`role="combobox"`, a text or search `<input list>`): its own `aria-haspopup` names its popup.

Every item carries `tabindex="-1"`; the active-descendant model means the menu container is the single focusable element, and `aria-activedescendant` points at the highlighted item. Highlight is communicated visually through the `cngx-menu-item--highlighted` class.

State transitions (submenu open / close, item activated, disabled-item press, menu dismissed) are announced via a polite live region maintained by `CngxMenuAnnouncer`. The strings come from `CngxMenuConfig.ariaLabels`. Swap the implementation through `CNGX_MENU_ANNOUNCER_FACTORY` for telemetry or test doubles.

## Surface

The menu container paints its own floating surface from four tokens:

| Token | Default |
|-|-|
| `--cngx-menu-bg` | `--cngx-color-surface` |
| `--cngx-menu-border` | `1px solid --cngx-color-border` |
| `--cngx-menu-radius` | `--cngx-radius-md` |
| `--cngx-menu-shadow` | `--cngx-shadow-md` |

Nothing strips that surface when the menu sits inside another one. A `[cngxMenu]` placed in a `CngxPopoverPanel` (or any host that paints its own background, border and shadow) draws a second border and shadow inside the first. Set the tokens on the menu in that case:

```css
.my-panel [cngxMenu] {
  --cngx-menu-bg: transparent;
  --cngx-menu-border: 0;
  --cngx-menu-radius: 0;
  --cngx-menu-shadow: none;
}
```

The Material bridge sets the same tokens for its themed menu surface, so keep this rule unlayered (or in a layer after the theme) to win over it. The breadcrumb overflow menu does this in `projects/ui/breadcrumb/breadcrumb-overflow.component.css`. A plain menu trigger with a bare `cngxPopover` needs nothing: the bare popover paints no chrome, so the menu's surface is the only one.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/menu/) for inputs, outputs, and full token signatures.
- Which trigger? [Choosing a Trigger](../../../../core-concepts/choosing-a-trigger.md) separates a menu from a select, a disclosure and a toggle group.
- Stories:
  - `examples/stories/common/interactive/menu/`
  - `examples/stories/common/interactive/context-menu/`
