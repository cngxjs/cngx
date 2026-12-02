<!-- @aiGenerated Claude -->

# Choosing a Trigger

<aside class="cc-tldr">

"Dropdown" is not one widget. Running a command, opening a command menu, selecting a value, and disclosing content are distinct ARIA patterns announced differently by screen readers. Pick by user intent, not closed-state visuals.

</aside>

## Nine trigger patterns

|Intent|Pattern|Screen reader hears|cngx piece|Demo|
|-|-|-|-|-|
|Run one command|Action button|`button`|`cngxButton`, `cngxAsyncClick`, `cngxActionButton`|[Variants](https://cngxjs.github.io/cngx/examples/#/common/button/button/variants)|
|Run command (icon only)|Icon button|`button` (`aria-label`)|`cngxIconButton`|[Icon button](https://cngxjs.github.io/cngx/examples/#/common/button/icon-button/basic)|
|Pick one of several commands|Menu button|`button`, menu popup -> `menuitem`s|`cngxMenuButton` + `cngxMenu` + `cngxPopover`|[Menu button](https://cngxjs.github.io/cngx/examples/#/common/menu-button/menu-button/basic)|
|Command menu (icon only)|Icon menu button|`button`, menu popup (`aria-label`)|`cngxIconMenuButton`|[Kebab](https://cngxjs.github.io/cngx/examples/#/common/menu-button/icon-menu-button/kebab)|
|Default command + variants|Split button|Group: button + menu button|`cngxSplitButton` (`cngxButton` + `cngxIconMenuButton`)|[Split button](https://cngxjs.github.io/cngx/examples/#/common/menu-button/split-button/basic)|
|Choose a persistent value|Select|`combobox` + `listbox` popup|`<cngx-select>` family|[Select](https://cngxjs.github.io/cngx/examples/#/forms/select/single-select/clearable)|
|Show/hide content in flow|Inline disclosure|`button`, collapsed / expanded|`cngxDisclosure`|[Disclosure](https://cngxjs.github.io/cngx/examples/#/common/interactive/disclosure/basic-uncontrolled)|
|Show/hide floating content|Popover disclosure|`button`, collapsed / expanded|`cngxButton` + `cngxPopoverTrigger` (`haspopup="none"`)|[Link list](https://cngxjs.github.io/cngx/examples/#/common/popover/disclosure/link-list)|
|Switch 2 - 5 visible options|Toggle group|`radiogroup` or pressed buttons|`<cngx-button-toggle-group>`, `<cngx-button-multi-toggle-group>`|[View switcher](https://cngxjs.github.io/cngx/examples/#/common/interactive/button-toggle/group/basic-view-switcher)|

## Decision order

Stop at the first "yes":

1. **Does the trigger label display the chosen option afterwards** ("Sort: Newest", "Country: Austria")? Use a **select** (menus are stateless once closed).
2. **Are there 2 - 5 options that fit inline on screen?** Use a **toggle group** (zero-popover single-click switch).
3. **Does picking an entry execute an immediate command** (Export PDF, Duplicate, Archive)? Use a **menu button**, or a **split button** when one primary action dominates.
4. **Does the panel hold links, help text, or a mini-form?** Use a **disclosure** (`cngxDisclosure` in-flow, or `cngxPopoverTrigger` with `haspopup="none"` floating) so Tab navigation and link roles stay intact.
5. **Single action?** Use `cngxButton`, `cngxActionButton`, or `cngxIconButton`.

## Key rules

- **Split button vs. menu button:** Use `cngxSplitButton` only when one command is the default and the menu holds variants of it ("Save" + "Save as draft"). While the primary action is pending, the caret blocks and any open menu closes automatically.
- **Accessible icon names:** Icon-only triggers require `aria-label` naming the action ("Delete row"), never the glyph ("Trash"). Tooltips (`cngxTooltip`) provide descriptions, not accessible names. Missing labels warn [`CNGX1071`](../error-codes/cngx1071.html) in dev mode (`cngxSplitButton` supplies a default "More options" label on its caret).

## Anti-patterns

|Avoid|Why|Use instead|
|-|-|-|
|Navigation links inside `role="menu"`|Menu overrides Tab navigation and announces links as commands.|Popover disclosure (`haspopup="none"`) with `<ul>` links.|
|Select options that fire side-effect commands|Users expect `combobox` choices to set state, not navigate or delete.|`cngxMenuButton`.|
|Menu button whose label mutates to the last click|Menus hold no selected state for assistive technology.|`<cngx-select>` or fixed-verb `cngxSplitButton`.|
|Disclosure with `aria-haspopup="menu"`|Promises arrow-key `menu` semantics that do not exist.|`haspopup="none"` on `cngxPopoverTrigger`.|
|Split button grouping unrelated actions|Users read the caret as variants of the primary verb.|Separate `cngxMenuButton`.|

## Further reading

- [WAI-ARIA APG: Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/), [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/), and [Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [Forms & Inputs](../forms-&-inputs.html) and [The Three Pillars](../the-three-pillars.html)
