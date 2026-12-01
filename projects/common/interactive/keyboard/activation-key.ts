/**
 * Creates the Enter / Space handler of a host that activates on click.
 *
 * A native `<button>` already turns Enter and Space into a `click`, so a
 * handler that activates on the key too would activate twice, and one that
 * cancels the key would starve consumer `(click)` listeners. On a native
 * button host the returned handler does nothing. On any other host
 * (`<div role="button">`, a `<th>`, a link-styled span) it cancels the key's
 * default (Space would scroll) and calls `activate`, once per press: an
 * auto-repeat while the key is held only cancels the default. A key from a
 * focused descendant (a button inside a sort header) belongs to that
 * control and is left alone.
 *
 * Bind the handler to both keys next to the host's `(click)`:
 *
 * ```ts
 * host: {
 *   '(click)': 'toggle()',
 *   '(keydown.enter)': 'handleActivationKey($event)',
 *   '(keydown.space)': 'handleActivationKey($event)',
 * }
 * protected readonly handleActivationKey = createActivationKeyHandler(
 *   inject(ElementRef).nativeElement,
 *   () => this.toggle(),
 * );
 * ```
 *
 * @param host - The element the keys are bound on.
 * @param activate - Runs for Enter / Space on a non-button host.
 * @returns The key handler.
 *
 * @github https://github.com/cngxjs/cngx/blob/main/projects/common/interactive/keyboard/activation-key.ts
 * @since 0.3.0
 * @relatedTo CngxDisclosure, CngxPanelTrigger, CngxCheckbox, CngxToggle, CngxRadio
 */
export function createActivationKeyHandler(
  host: HTMLElement,
  activate: (event: Event) => void,
): (event: Event) => void {
  return (event) => {
    if (host.tagName === 'BUTTON') {
      return;
    }
    // A focused descendant (a filter button in a sort header) is its own
    // control: its Enter / Space are not the host's.
    const target = event.target;
    if (target !== null && target !== host) {
      return;
    }
    event.preventDefault();
    if (event instanceof KeyboardEvent && event.repeat) {
      return;
    }
    activate(event);
  };
}
