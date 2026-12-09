# @cngx/common/popover

Signal-driven popover, tooltip, and popover panel components built on the native **Popover API** and **CSS Anchor Positioning**. No CDK Overlay, no z-index management, no JavaScript positioning by default.

## Features

- Native Popover API (`popover="manual"` / `popover="auto"`) with Top Layer
- CSS Anchor Positioning (Chrome 125+, Firefox 131+, Safari 18.4+)
- Optional Floating UI fallback for older browsers
- Signal-driven state machine (`closed` -> `opening` -> `open` -> `closing` -> `closed`)
- Transition-aware lifecycle with CSS class hooks
- WCAG 1.4.13 compliant tooltips (dismissable, hoverable, persistent)
- Material theme SCSS with M3 tokens
- Exclusive mode (one popover at a time by default)
- Dismissal defaults: `mode` is `'manual'` (you control open/close; `'auto'` enables native light-dismiss), `[closeOnEscape]` is `true` (it also takes a `Signal<boolean>`, read at keydown time, for a gate that flips inside an event handler), and `[closeOnOutsideClick]` (outside-pointer dismiss) is `false` - opt in when you want click-away to close

## Quick Start

```typescript
import {
  CngxPopover,
  CngxPopoverTrigger,
  CngxTooltip,
} from '@cngx/common/popover';
```

### Tooltip

```html
<button cngxTooltip="Save (Ctrl+S)">Save</button>

<button cngxTooltip="Delete item" tooltipPlacement="bottom" [tooltipDelay]="500">
  Delete
</button>
```

### Click Popover

```html
<button [cngxPopoverTrigger]="pop" (click)="pop.toggle()">Menu</button>
<div cngxPopover #pop="cngxPopover" placement="bottom-start">
  <menu>
    <li><button (click)="pop.hide()">Edit</button></li>
    <li><button (click)="pop.hide()">Delete</button></li>
  </menu>
</div>
```

### Anchoring to another element

When the focusable trigger is not the visible box the panel should hang under (an input inside a bordered field row), put `[cngxPopoverAnchor]` on the box. The trigger keeps `aria-expanded`, `aria-controls` and `aria-haspopup` but yields its `anchor-name`; CSS Anchor Positioning and the Floating UI fallback both measure the anchor.

```html
<div class="field" [cngxPopoverAnchor]="pop">
  <input [cngxPopoverTrigger]="pop" (focus)="pop.show()" aria-label="City" />
</div>
<div cngxPopover #pop="cngxPopover" placement="bottom-start">...</div>
```

The explicit anchor wins over the trigger. When the anchor unmounts, the trigger becomes the anchor again. Pointerdowns on the trigger still count as inside for `[closeOnOutsideClick]`.

### Controlled Popover

```html
<div cngxPopover [cngxPopoverOpen]="showErrors()" role="alert">
  {{ errorSummary() }}
</div>
```

### Focus return

On close, `CngxPopoverTrigger` can return focus to the element that was focused before the popover opened. It only does so when focus would otherwise be lost (on `body`, on `<html>` or inside the panel); a close that moved focus to another control leaves it there. The decision resolves in this order:

1. `[restoreFocus]` on the trigger, when bound.
2. The composer claim on the popover (`restoreFocusHint()`). `CngxPopoverPanel` claims `true`, so a panel returns focus to its trigger by default. A menu trigger claims `false`, because the menu focus stack restores.
3. `false`. A bare `[cngxPopover]` stays opt-in.

Bind `[restoreFocus]="false"` on a panel's trigger to keep focus where the browser leaves it. In a sheet or fullscreen presentation the claim is ignored and `CngxPopoverSheet` restores.

Composers hint the trigger through owner-keyed claims on `CngxPopover`: `claimHaspopup(owner, value)`, `claimControls(owner, idSignal)` and `claimRestoreFocus(owner, value)`, each with a `release*(owner)` partner called on destroy. With several composers on one popover (a panel around a menu), the last live claim wins and a release removes only that owner's claim.

The popover itself reads one more claim: `claimPositionTryFallbacks(owner, chain)` / `releasePositionTryFallbacks(owner)` supplies the `position-try-fallbacks` chain when no `[positionTryFallbacks]` is bound. The menu and context-menu triggers claim `CngxMenuConfig.tryFallbacks` this way, so a clipped menu flips. A bound `[positionTryFallbacks]="[]"` still opts the popover out.

## Popover Panel

Rich popover molecule with header/body/footer slots, variant styling, arrow, close button, and async action buttons.

```typescript
import {
  CngxPopoverPanel,
  CngxPopoverTrigger,
  CngxPopoverHeader,
  CngxPopoverBody,
  CngxPopoverFooter,
  CngxPopoverAction,
  CngxPopoverDismiss,
  providePopoverPanel,
  withCloseButton,
  withArrow,
  withAutoDismiss,
} from '@cngx/common/popover';
import { CngxPending, CngxSucceeded, CngxFailed } from '@cngx/common/interactive';
```

```html
<button [cngxPopoverTrigger]="panel.popover" (click)="panel.popover.toggle()">
  Delete
</button>
<cngx-popover-panel 
  #panel variant="danger" 
  [showClose]="true" 
  [showArrow]="true"
  [hasFooter]="true" 
  placement="bottom">
  
  <span cngxPopoverHeader>Delete Item?</span>
  <p cngxPopoverBody>This action cannot be undone.</p>
  
  <div cngxPopoverFooter>
    <button cngxPopoverDismiss>Cancel</button>
    <button cngxPopoverAction="solid" tone="danger" [action]="deleteItem" [showDelay]="120">
      Delete
      <ng-template cngxPending>Deleting...</ng-template>
      <ng-template cngxSucceeded>Deleted!</ng-template>
      <ng-template cngxFailed let-err>{{ err }}</ng-template>
    </button>
  </div>
</cngx-popover-panel>
```

Both footer hosts are button-family hosts on the native `<button>`: `cngx-button.css` from `@cngx/themes/cngx.css` paints them, the size is pinned to `sm` (a bound `size` wins), the default variant is `outline` and the tone comes from `tone`, not from the panel variant. `button[cngxPopoverDismiss]` closes the panel; `button[cngxPopoverAction]` requires `[action]`. Focus returns to the trigger through the panel's restore claim.

`button[cngxPopoverAction]` is skin over four host directives: `CngxButtonBrain`, `CngxAsyncClick` (the run and its live region), `CngxActionStatusBrain` from `@cngx/common/interactive` (`succeededAnnouncement`, `failedAnnouncement`, `announce`, `pendingLabel`, `succeededLabel`, `failedLabel`, `externalState`, `(outcome)`; the label cells and the settle announcement, read through `CNGX_ACTION_STATUS`) and `CngxPopoverCloseOnSuccess` (`closeOnSuccessDelay`). The close directive closes the composing `CngxPopover` after each success outcome of the status brain, own run or external edge (`withCloseOnSuccess()` or the per-instance delay, `null` turns it off), cancels the close when a follow-up run starts, and speaks a closing success through `CngxLiveAnnouncer` outside the panel; it covers that outcome through `CNGX_ANNOUNCEMENT_COVER`, so the region inside the panel stays empty and the success is heard once.

#### Migration

| Old markup | New markup |
|-|-|
| `<cngx-popover-action role="dismiss">` | `<button cngxPopoverDismiss>` |
| `<cngx-popover-action role="confirm" [action]="a">` | `<button cngxPopoverAction [action]="a">` |
| `variant="primary"` | `cngxPopoverAction="solid" tone="primary"` |
| `variant="danger"` | `cngxPopoverAction="solid" tone="danger"` |
| `variant="ghost"` | `cngxPopoverAction="ghost"` |
| `variant="secondary"` | default (`outline`) |
| `--cngx-popover-action-*` tokens | `--cngx-button-*` tokens |

The confirm action times its busy visual through the loading gate. The `cngxPending` template shows only after `showDelay` (unbound, `CNGX_LOADING_CONFIG.showDelay`), so a run that settles before the delay never flashes "Deleting..."; once shown it is held for `minDwell` past the run, and for that whole window the action is painted busy (not disabled) and refuses a second click. Bind `[showDelay]` / `[minDwell]` to override per instance, or leave them unbound to inherit the config.

### Content States

```html
<cngx-popover-panel [loading]="isLoading()" [error]="loadError()">
  <p cngxPopoverBody>Loaded content here</p>
  <ng-template cngxPopoverLoading>Loading...</ng-template>
  <ng-template cngxPopoverError let-err>Failed: {{ err }}</ng-template>
  <ng-template cngxPopoverEmpty>No data found</ng-template>
</cngx-popover-panel>
```

**State copy.** Without a slot template, the loading, error and empty views still say something. The text resolves in this order: the projected `*cngxPopoverLoading` / `*cngxPopoverError` / `*cngxPopoverEmpty` template (it replaces the whole node), then `[loadingText]` / `[errorText]` / `[emptyText]`, then `providePopoverPanel(withPopoverPanelLabels({ loading, error, empty }))`, then the `popover` section of the language pack ("Loading", "Could not load", "Nothing to show"). The header row and its close button stay in every view. In the error and empty views `aria-describedby` points at that surface; loading speaks through `aria-busy` and the visible text. A slot template still gets the resolved copy: `let-text` on `*cngxPopoverLoading` / `*cngxPopoverEmpty`, and `let-text="text"` next to the raw error (`let-err`) on `*cngxPopoverError`, so a template that only restyles a state can print the default text.

### Custom Close Button

```html
<cngx-popover-panel [showClose]="true">
  <ng-template cngxPopoverClose>
    <button mat-icon-button (click)="panel.popover.hide()">
      <mat-icon>close</mat-icon>
    </button>
  </ng-template>
  ...
</cngx-popover-panel>
```

## Mobile sheet

Add `cngxPopoverSheet` to a `[cngxPopover]` and the popover opens as a modal bottom sheet on coarse, narrow screens (`(pointer: coarse) and (max-width: 48rem)`, written once in `cngx-popover-sheet.css`) and stays anchored everywhere else.

```html
<button type="button" [cngxPopoverTrigger]="pop" (click)="pop.show()">Choose city</button>
<div cngxPopover #pop="cngxPopover" cngxPopoverSheet #sheet="cngxPopoverSheet">
  <header cngxPopoverSheetHeader cngxSwipeDismiss="down">
    <span cngxPopoverSheetHandle></span>
    <h2 cngxPopoverSheetTitle>City</h2>
    <button cngxCloseButton aria-label="Close" (click)="sheet.requestClose('close')"></button>
  </header>
  <ul>...</ul>
</div>
```

| Input / output | Purpose |
|-|-|
| `[cngxPopoverSheet]` | `'auto'` (default) follows the breakpoint; `'anchored'`, `'sheet'`, `'fullscreen'` force a presentation |
| `[autoPresentation]` | What `'auto'` resolves to on a phone: `'sheet'` (content-sized, default) or `'fullscreen'` (for panels led by a text input) |
| `[labelledBy]` | Id that names the dialog; wins over `cngxPopoverSheetTitle` |
| `[closeOnRequest]` | `false` turns close requests into notifications only |
| `[restoreFocus]` / `[restoreTarget]` | Focus return on close (default: the element focused before open) |
| `(closeRequested)` | `'swipe'`, `'backdrop'`, `'back'` or `'close'` |
| `(closing)` | Synchronous, inside `hide()`, with the page already live; move focus here when you restore it yourself |

**Parts.** `cngxPopoverSheetHeader` stays fixed while the rest of the panel scrolls; with `cngxSwipeDismiss="down"` a downward swipe requests a close. `cngxPopoverSheetTitle` names the dialog (put it on the heading, not on the header that also holds buttons). `cngxPopoverSheetHandle` is decorative and always `aria-hidden`; screen-reader users close through the close control because their swipes drive navigation. `cngxPopoverSheetInitialFocus` marks the element that receives focus on open; with several marks the first enabled one in document order wins, and `[cngxPopoverSheetInitialFocus]="false"` takes a mark out of the next open.

**Modality.** Sheet and fullscreen are both modal: `role="dialog"` + `aria-modal="true"`, a focus trap, `inert` on every page sibling (live regions stay live), and a pinned scroll lock (`createPinnedScrollLock`). VoiceOver and TalkBack both read content behind a top-layer popover by touch exploration, so `aria-modal` alone does not contain them; `inert` does.

**Focus.** Focus moves into the panel inside `show()`, in the same call stack as the tap that opened it, so a tap-opened fullscreen search keeps the iOS keyboard. A programmatic `open()` outside a user gesture moves focus but cannot raise the iOS keyboard. On close, the page is live again and focus is back on the opener before the close transition starts.

**Close vectors.** A swipe on the header, a tap outside the panel and the Android back gesture (through `CloseWatcher`) arrive as `closeRequested`. Escape closes through `[closeOnEscape]` on `CngxPopover`. The tap outside does not reach the element underneath it. If your own code also closes the popover on outside clicks, disable that path while the sheet is not anchored, so one tap has one close path. Under VoiceOver a double tap activates the element under the VoiceOver cursor, which stays inside the sheet, so a double tap on the dimmed area does not close it: give every sheet a close control.

**Announcements.** While the sheet is modal, announce through `sheet.announce(message, politeness)`. The message is spoken from a live region inside the panel; VoiceOver ignores body-level regions under `aria-modal` and reads them late, after the sheet closes. A message still pending when the sheet closes is handed to `CngxLiveAnnouncer`.

**Platform limits.** iOS Safari has no `CloseWatcher`: the edge back-swipe navigates back with the sheet open. For edge-to-edge landscape on notched iPhones, the app opts into `viewport-fit=cover` in its viewport meta tag; the sheet pads with the safe-area insets either way.

**Styling.** Tokens are `--cngx-popover-sheet-*` (block size, radius, padding, header gap, handle, surface, colour, shadow, backdrop, duration, easing), documented in `cngx-popover-sheet.css`; the Material bridge is `@cngx/themes/material/popover-sheet-theme`. The sheet rules live in the `cngx.components` layer, so unlayered app CSS on the popover host (padding, border, radius) wins over them; scope such rules to `:not([data-cngx-presentation='sheet'])`.

## Configuration

### Global Defaults

```typescript
providers: [
  providePopoverPanel(
    withCloseButton(),                              // showClose=true globally
    withArrow(),                                     // showArrow=true globally
    withAutoDismiss({ info: 5000, success: 3000 }), // auto-close per variant
    withCloseOnSuccess(300),                         // close after async action success
    withDefaultVariant('default'),                   // default variant
  ),
]
```

### Variants

The `variant` input is a free-form string mapped to CSS class `cngx-popover-panel--{variant}`. Five are pre-themed: `default`, `info`, `success`, `warning`, `danger`. Add custom variants via CSS:

```css
.cngx-popover-panel--beta {
  --cngx-pp-accent: purple;
  --cngx-pp-accent-text: white;
}
```

## Browser Support

### Native Support (zero polyfills needed)

<!-- compodocx: inline -->

- Chrome 125+
- Firefox 131+
- Safari 18.4+

### Older Browsers

**Popover API polyfill** (required for browsers without `showPopover()`):

```bash
npm install @oddbird/popover-polyfill
```

```typescript
// polyfills.ts
import '@oddbird/popover-polyfill';
```

A DevMode warning is logged automatically when the Popover API is missing.

**CSS Anchor Positioning fallback** (optional, for positioning in older browsers):

```bash
npm install @floating-ui/dom
```

```typescript
import { computePosition, flip, shift } from '@floating-ui/dom';
import { provideFloatingFallback } from '@cngx/common/popover';

providers: [
  provideFloatingFallback(computePosition, [flip(), shift()]),
]
```

Leave `offset()` out: the popover prepends its own offset middleware from its `offset` input, so a second one doubles the gap.

The library never imports `@floating-ui/dom` directly. When not provided, positioning falls back to browser defaults. Zero bundle impact for modern browsers.

