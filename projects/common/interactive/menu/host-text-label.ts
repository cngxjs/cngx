import {
  afterNextRender,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  type Signal,
  untracked,
} from '@angular/core';

// Mirrors the live label of `CngxOption` (`listbox/option.directive.ts`),
// keyed on a selector instead of the option chrome attribute, until the
// option adopts this helper (`menu-accepted-debt.md` §24).

/**
 * Plain-text projection of `el` minus every subtree matching `skipSelector`
 * (icon, kbd and suffix slots must not become part of the name).
 *
 * @internal
 */
export function readHostText(el: HTMLElement, skipSelector: string): string {
  if (!el.querySelector(skipSelector)) {
    return (el.textContent ?? '').trim();
  }
  const collect = (node: Node): string => {
    let text = '';
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === child.TEXT_NODE) {
        text += child.textContent ?? '';
      } else if (
        child.nodeType === child.ELEMENT_NODE &&
        !(child as Element).matches(skipSelector)
      ) {
        text += collect(child);
      }
    }
    return text;
  };
  return collect(el).trim();
}

/**
 * Options for {@link injectHostTextLabel}.
 *
 * @internal
 */
export interface CngxHostTextLabelOptions {
  /** Explicit label; wins over the host text while set. */
  readonly labelInput: Signal<string | undefined>;
  /** Subtrees of the host that are not part of the label. */
  readonly skipSelector: string;
}

/**
 * Live label of the injecting host: the explicit input when set, else the
 * host's text minus the `skipSelector` subtrees. While the text is the label
 * source a MutationObserver on the host bumps a version signal after every
 * change (an interpolation, a language flip), so the label follows the
 * current text; with an explicit label bound the observer is disconnected.
 * Call from an injection context.
 *
 * @internal
 */
export function injectHostTextLabel(options: CngxHostTextLabelOptions): Signal<string> {
  const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  // `textContent` is not a signal: the label tracks this version instead of a
  // written text copy.
  const textVersion = signal(0);
  const rendered = signal(false);

  const label = computed(() => {
    const explicit = options.labelInput();
    if (explicit) {
      return explicit;
    }
    textVersion();
    return readHostText(el, options.skipSelector);
  });

  const bumpText = (): void => textVersion.update((v) => v + 1);
  let observer: MutationObserver | null = null;
  const disconnect = (): void => {
    observer?.disconnect();
    observer = null;
  };

  // Observe only while the text is the label source; `rendered` keeps the
  // observer browser-only and after the first render. Text changed while a
  // label was bound needs no catch-up: clearing it re-runs `label`, which
  // reads the DOM fresh.
  effect(() => {
    const textIsLabel = rendered() && !options.labelInput();
    untracked(() => {
      if (!textIsLabel) {
        disconnect();
        return;
      }
      if (observer || typeof MutationObserver === 'undefined') {
        return;
      }
      observer = new MutationObserver(bumpText);
      observer.observe(el, { characterData: true, childList: true, subtree: true });
    });
  });
  inject(DestroyRef).onDestroy(disconnect);

  afterNextRender(() => {
    bumpText();
    rendered.set(true);
  });

  return label;
}
