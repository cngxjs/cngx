# Slider

Single-thumb and two-thumb (range) sliders with the APG slider pattern: `role="slider"`, full keyboard, pointer drag with capture and the whole `aria-value*` surface derived from `value`, `min`, `max` and `step`. `<cngx-slider>` and `<cngx-range-slider>` render the skin for you; the headless `[cngxSliderTrack]`, `[cngxRangeSliderTrack]` and `[cngxSliderThumb]` directives give you the same brain on your own markup. The value is a `model()`, so it binds two-way and works with Signal Forms without a forms import in this package.

## Import

```ts
import { CngxSlider, CngxRangeSlider } from '@cngx/common/interactive';
// headless
import { CngxSliderTrack, CngxRangeSliderTrack, CngxSliderThumb } from '@cngx/common/interactive';
```

## Quick start

```html
<label id="vol">Volume</label>
<cngx-slider aria-labelledby="vol" [(value)]="volume" [min]="0" [max]="100" [step]="5" showValue />
```

`<cngx-range-slider>` binds a `[number, number]` tuple. It paints the fill band between the thumbs and clamps each thumb to the other, so they never cross:

```html
<cngx-range-slider aria-label="Price" [(value)]="price" [min]="0" [max]="1000" [step]="10" showValue />
```

## Forms

Signal Forms binds the `value` model directly through `[formField]`. Inside a `<cngx-form-field>`, add the bridge from `@cngx/forms/field` so the field presenter discovers the slider and projects label, description and error ARIA onto it:

```html
<cngx-form-field [field]="form.volume">
  <label cngxLabel>Volume</label>
  <cngx-slider cngxSliderFieldBridge [min]="0" [max]="100" [step]="5" showValue />
  <cngx-field-errors />
</cngx-form-field>
```

`CngxRangeSliderFieldBridge` (`[cngxRangeSliderFieldBridge]`) does the same for `<cngx-range-slider>`. Reactive Forms: import `CngxFormBridge` from `@cngx/forms/controls` and bind `[formControl]` or `formControlName` on `cngx-slider`, `[cngxSliderTrack]`, `cngx-range-slider` or `[cngxRangeSliderTrack]`. A disabled field disables the slider; a readonly field locks the value and sets `aria-readonly` (see Accessibility).

## `CngxSlider` and `CngxSliderTrack` API

`<cngx-slider>` (`exportAs: 'cngxSlider'`) composes `CngxSliderTrack` as a host directive and forwards every track input below. `[cngxSliderTrack]` (`exportAs: 'cngxSliderTrack'`) is the headless brain.

| Input | Type | Default | Notes |
|-|-|-|-|
| `value` | `number` | `0` | `model()`, two-way bindable. The only state keyboard and pointer write. |
| `min` | `number` | `0` | `aria-valuemin`. |
| `max` | `number` | `100` | `aria-valuemax`. `min` above `max` warns with [`CNGX1086`](../../../../core-concepts/error-codes/cngx1086.md) in dev mode. |
| `step` | `number` | `1` | Step granularity; `<= 0` makes the slider continuous. |
| `largeStep` | `number \| undefined` | `undefined` | Page-key jump (absolute). Unset: the larger of one step and a tenth of the range. |
| `disabled` | `boolean` | `false` | `model()`. ORed with a disabled field; blocks keyboard and pointer, `tabindex="-1"`. |
| `disabledReason` | `string` | `''` | SR-only text, referenced by `aria-describedby` only while disabled and non-empty. |
| `cngxDescribedBy` (`describedBy`) | `string \| null` | `null` | Extra description id, listed after the field ids and the active disabled reason. |
| `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | `aria-orientation` and the pointer axis. |
| `valueText` | `((value: number) => string) \| undefined` | `undefined` | `aria-valuetext` formatter (currency, dates, named stops). |

`CngxSlider` adds skin-only inputs:

| Input | Type | Default | Notes |
|-|-|-|-|
| `showValue` | `boolean` | `false` | Formatted value floats above the thumb (visual only, `aria-hidden`). |
| `showValueBubble` | `boolean` | `false` | Value as a bubble only while focused or dragged; wins over `showValue`. |
| `showTicks` | `boolean` | `false` | Tick mark every `step`. |
| `showTickLabels` | `boolean` | `false` | Numeric label at every step stop, formatted through `valueText`. |
| `thumbGlyph` | `TemplateRef<void> \| null` | `null` | Content projected into the thumb. |

## `CngxRangeSlider`, `CngxRangeSliderTrack` and `CngxSliderThumb` API

`<cngx-range-slider>` (`exportAs: 'cngxRangeSlider'`) composes `CngxRangeSliderTrack` and forwards the same track inputs as the single slider, with `value` typed `[number, number]` (default `[0, 100]`) and `largeStep`, `step`, `orientation` and `valueText` shared by both thumbs. Its own inputs:

| Input | Type | Default | Notes |
|-|-|-|-|
| `startLabel` | `string \| undefined` | `undefined` | Accessible name of the start thumb. Unbound or empty: `CNGX_INTERACTIVE_I18N.rangeMinimum`. |
| `endLabel` | `string \| undefined` | `undefined` | Accessible name of the end thumb. Unbound or empty: `CNGX_INTERACTIVE_I18N.rangeMaximum`. |
| `showValue` | `boolean` | `false` | One `start - end` label centred between the thumbs (visual only). |
| `showValueBubble` | `boolean` | `false` | The same label as a bubble only while focused or dragged. |
| `showTicks` | `boolean` | `false` | Tick mark every `step`. |
| `showTickLabels` | `boolean` | `false` | Numeric label at every step stop. |
| `thumbGlyph` | `TemplateRef<void> \| null` | `null` | Content projected into both thumbs. |

`[cngxSliderThumb]` (`exportAs: 'cngxSliderThumb'`) takes one input, `cngxSliderThumb` (`position`): `'start' | 'end'`. It must sit inside a `[cngxRangeSliderTrack]`, otherwise it throws [`CNGX1062`](../../../../core-concepts/error-codes/cngx1062.md).

## Keyboard

| Key | Effect |
|-|-|
| `ArrowUp` / `ArrowDown` | One step up / down. |
| `ArrowRight` / `ArrowLeft` | One step up / down; flipped under `rtl`. |
| `PageUp` / `PageDown` | `largeStep` up / down. |
| `Home` / `End` | Jump to the minimum / maximum (for a range thumb: the bound the other thumb leaves it). |

Shift+Arrow is a plain step. Alt, Ctrl and Meta chords, and keys an upstream handler already took, are left to the browser and assistive technology. A disabled slider ignores keys and pointer; a readonly one takes its navigation keys (so they do not scroll the page) but does not move. Under `:dir(rtl)` the horizontal track runs from the right edge, for pointer and skin alike.

## Accessibility

- The single track host carries `role="slider"` with `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` and `aria-orientation`. Name it with `aria-label` or `aria-labelledby`.
- The range host is `role="group"` (name it with `aria-label`); each thumb is its own `role="slider"`, bounded by the other thumb through its `aria-valuemin` / `aria-valuemax`. `<cngx-range-slider>` names the thumbs through `startLabel` / `endLabel` and their i18n fallback.
- Disabled sets `aria-disabled` on the slider (or group and both thumbs) and `tabindex="-1"`. `disabledReason` renders into an SR-only span; `aria-describedby` points at it only while disabled and non-empty.
- Readonly (from a readonly field) sets `aria-readonly` on the single track and on both range thumbs, never on the range `group`, whose role takes no `aria-readonly`. The slider stays focusable.
- `showValue`, the bubble and tick labels are `aria-hidden`; the value reaches AT through `aria-valuetext`.
- Dev diagnostics: [`CNGX1062`](../../../../core-concepts/error-codes/cngx1062.md) (thumb outside a range track, thrown), [`CNGX1086`](../../../../core-concepts/error-codes/cngx1086.md) (`min` greater than `max`, warning).

## Headless skin and low-level API

The track directives leave positioning to the skin. `[cngxSliderTrack]` publishes `--cngx-slider-fraction` (`0..1`); `[cngxRangeSliderTrack]` publishes `--cngx-slider-start-fraction` and `--cngx-slider-end-fraction`. The default look for the BEM skin ships as Track-B CSS in `@cngx/themes/cngx.css`.

```html
<div cngxSliderTrack class="cngx-slider" aria-label="Level" [(value)]="level" [min]="0" [max]="100">
  <span class="cngx-slider__track"><span class="cngx-slider__fill"></span></span>
  <span class="cngx-slider__thumb"></span>
</div>

<div cngxRangeSliderTrack role="group" aria-label="Price range" [(value)]="price" [min]="0" [max]="1000">
  <span class="cngx-slider__track"></span>
  <span cngxSliderThumb="start" aria-label="Minimum"></span>
  <span cngxSliderThumb="end" aria-label="Maximum"></span>
</div>
```

The range track provides `CNGX_SLIDER_RANGE` (a `CngxSliderRangeHost`): shared `min`, `max`, `step`, `largeStep`, `orientation`, `valueText`, `isDisabled`, `isReadonly`, the raw `value`, the ordered and clamped `currentValue`, `startRaised` (the start thumb paints on top while both thumbs meet in the upper half), `boundsFor(position)` and `commit(position, value)`. A custom thumb implements against this contract.

`createSliderCore()` is the pure factory under all of them: hand it the value, min, max and step signals and it returns the clamped value, track fraction, `aria-valuetext` and the step, fraction and min / max write helpers.

## See also

- [API on compodocx](https://cngxjs.github.io/cngx/main/common/interactive/slider/) for the full input/output reference.
- Stories: `examples/stories/common/interactive/slider/` and `examples/stories/forms/field/slider-forms/`.
