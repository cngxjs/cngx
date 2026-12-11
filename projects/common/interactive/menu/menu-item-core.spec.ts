import { ElementRef, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CngxActiveDescendant } from '@cngx/common/a11y';

import {
  CNGX_HOVER_INTENT_ENTER_OWNER,
  CngxHoverIntent,
} from '../hover-intent/hover-intent.directive';
import { CNGX_MENU_ANNOUNCER_FACTORY } from './menu-announcer';
import { injectMenuItemCore, type CngxMenuItemCoreOptions } from './menu-item-core';

function makeAd(calls: string[]) {
  return {
    activeId: signal<string | null>(null),
    resolvedItems: signal<Array<{ id: string }>>([]),
    highlightByIndex: vi.fn(() => calls.push('highlight')),
    activateCurrent: vi.fn(() => calls.push('activate')),
  };
}

/** Registers the core's id with the mock AD after `n` other items. */
function register(ad: ReturnType<typeof makeAd>, id: string, before = 1): void {
  ad.resolvedItems.set([
    ...Array.from({ length: before }, (_, i) => ({ id: `other-${i}` })),
    { id },
  ]);
}

function setupCore(opts?: {
  ad?: ReturnType<typeof makeAd> | null;
  options?: Partial<CngxMenuItemCoreOptions<string>>;
  text?: string;
  providers?: Provider[];
}) {
  const announce = vi.fn();
  const host = document.createElement('button');
  host.textContent = opts?.text ?? '  Save file  ';
  TestBed.resetTestingModule();
  const providers: Provider[] = [
    { provide: ElementRef, useValue: new ElementRef(host) },
    { provide: CNGX_MENU_ANNOUNCER_FACTORY, useValue: () => ({ announce }) },
    ...(opts?.providers ?? []),
  ];
  if (opts?.ad) {
    providers.push({ provide: CngxActiveDescendant, useValue: opts.ad });
  }
  TestBed.configureTestingModule({ providers });
  const core = TestBed.runInInjectionContext(() =>
    injectMenuItemCore<string>({
      value: signal<string | undefined>('save'),
      disabled: signal(false),
      labelInput: signal<string | undefined>(undefined),
      ...opts?.options,
    }),
  );
  return { core, announce, host };
}

describe('injectMenuItemCore', () => {
  it('prefixes the item id and reflects the AD highlight', () => {
    const ad = makeAd([]);
    const { core } = setupCore({ ad });
    expect(core.id).toMatch(/^cngx-menu-item/);
    expect(core.isHighlighted()).toBe(false);
    ad.activeId.set(core.id);
    expect(core.isHighlighted()).toBe(true);
  });

  it('a disabled click announces itemDisabled and does not touch the AD or the activation hook', () => {
    const ad = makeAd([]);
    const onActivate = vi.fn();
    const { core, announce } = setupCore({
      ad,
      options: { disabled: signal(true), onActivate },
    });
    core.handleClick();
    expect(announce).toHaveBeenCalledWith('Item disabled');
    expect(ad.highlightByIndex).not.toHaveBeenCalled();
    expect(ad.activateCurrent).not.toHaveBeenCalled();
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('a click without a surrounding active-descendant is a complete no-op', () => {
    const onActivate = vi.fn();
    const { core, announce } = setupCore({ options: { onActivate } });
    core.handleClick();
    expect(onActivate).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  it("the AD click path highlights, then calls activateCurrent; the hook is the AD's job", () => {
    const calls: string[] = [];
    const ad = makeAd(calls);
    const { core } = setupCore({
      ad,
      options: { onActivate: () => calls.push('variant') },
    });
    register(ad, core.id);
    core.handleClick();
    expect(calls).toEqual(['highlight', 'activate']);
    expect(ad.highlightByIndex).toHaveBeenCalledWith(1);
  });

  it('a click on an item the AD has not registered activates nothing', () => {
    const calls: string[] = [];
    const ad = makeAd(calls);
    const { core } = setupCore({ ad });
    core.handleClick();
    expect(calls).toEqual([]);
  });

  it('onActivate runs the variant step while enabled and stays inert while disabled', () => {
    const onActivate = vi.fn();
    const disabled = signal(false);
    const { core } = setupCore({ ad: makeAd([]), options: { disabled, onActivate } });
    core.onActivate();
    expect(onActivate).toHaveBeenCalledTimes(1);
    disabled.set(true);
    core.onActivate();
    expect(onActivate).toHaveBeenCalledTimes(1);
  });

  it('pointerenter highlights while enabled and stays inert while disabled', () => {
    const ad = makeAd([]);
    const { core } = setupCore({ ad, options: { disabled: signal(true) } });
    register(ad, core.id);
    core.handlePointerEnter();
    expect(ad.highlightByIndex).not.toHaveBeenCalled();

    const enabledAd = makeAd([]);
    const { core: enabledCore } = setupCore({ ad: enabledAd });
    register(enabledAd, enabledCore.id, 2);
    // Arm the shared pointer gate: an earlier spec's keydown may have disarmed it.
    document.dispatchEvent(new PointerEvent('pointermove'));
    enabledCore.handlePointerEnter();
    expect(enabledAd.highlightByIndex).toHaveBeenCalledWith(2);
  });

  it('pointerenter after a key press waits for the pointer to move inside the item', () => {
    const ad = makeAd([]);
    const { core, host } = setupCore({ ad });
    document.body.appendChild(host);
    try {
      register(ad, core.id, 2);
      document.dispatchEvent(new PointerEvent('pointermove'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      core.handlePointerEnter();
      expect(ad.highlightByIndex).not.toHaveBeenCalled();

      host.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
      expect(ad.highlightByIndex).toHaveBeenCalledWith(2);
    } finally {
      host.remove();
    }
  });

  it('an item that mounts under a resting pointer waits for a move, with no key pressed', () => {
    // The move happens before the item mounts, so nothing has disarmed the gate yet.
    document.dispatchEvent(new PointerEvent('pointermove'));
    const ad = makeAd([]);
    const { core, host } = setupCore({ ad });
    document.body.appendChild(host);
    try {
      register(ad, core.id, 2);
      core.handlePointerEnter();
      expect(ad.highlightByIndex).not.toHaveBeenCalled();

      host.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
      expect(ad.highlightByIndex).toHaveBeenCalledWith(2);
    } finally {
      host.remove();
    }
  });

  it('the first move after a key press highlights the item under the pointer without a pointerenter', () => {
    const ad = makeAd([]);
    const { core, host } = setupCore({ ad });
    document.body.appendChild(host);
    try {
      register(ad, core.id, 2);
      document.dispatchEvent(new PointerEvent('pointermove'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));

      host.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
      expect(ad.highlightByIndex).toHaveBeenCalledWith(2);
    } finally {
      host.remove();
    }
  });

  it('feeds a same-element hover intent only when the item owns the enter', () => {
    const notifyEnter = vi.fn();
    const intent = { provide: CngxHoverIntent, useValue: { notifyEnter } };

    const plainAd = makeAd([]);
    const { core: plain } = setupCore({ ad: plainAd, providers: [intent] });
    register(plainAd, plain.id, 2);
    document.dispatchEvent(new PointerEvent('pointermove'));
    plain.handlePointerEnter();
    expect(plainAd.highlightByIndex).toHaveBeenCalledWith(2);
    expect(notifyEnter).not.toHaveBeenCalled();

    const ownerAd = makeAd([]);
    const { core: owner } = setupCore({
      ad: ownerAd,
      providers: [intent, { provide: CNGX_HOVER_INTENT_ENTER_OWNER, useValue: true }],
    });
    register(ownerAd, owner.id, 2);
    document.dispatchEvent(new PointerEvent('pointermove'));
    owner.handlePointerEnter();
    expect(ownerAd.highlightByIndex).toHaveBeenCalledWith(2);
    expect(notifyEnter).toHaveBeenCalledTimes(1);
  });

  it('label prefers the explicit input over the trimmed host text content', () => {
    const { core } = setupCore({ options: { labelInput: signal<string | undefined>('Save') } });
    expect(core.label()).toBe('Save');

    const { core: fallbackCore } = setupCore({ text: '  Export as PDF  ' });
    expect(fallbackCore.label()).toBe('Export as PDF');
  });

  it('label leaves out the icon, kbd, suffix and indicator text', () => {
    const { core } = setupCore({ text: '' });
    const host = TestBed.inject(ElementRef).nativeElement as HTMLElement;
    host.innerHTML =
      '<span class="cngx-menu-item__indicator">x</span>' +
      '<span class="cngx-menu-item__icon">✎</span>' +
      '<span class="cngx-menu-item__label"> Rename </span>' +
      '<span class="cngx-menu-item__kbd">F2</span>' +
      '<span class="cngx-menu-item__suffix">›</span>' +
      '<span class="cngx-menu-item__check">✓</span>';
    TestBed.tick();
    expect(core.label()).toBe('Rename');
  });

  it('label follows a text change of the host while no explicit label is bound', async () => {
    const { core } = setupCore({ text: 'Save' });
    TestBed.tick();
    expect(core.label()).toBe('Save');

    const host = TestBed.inject(ElementRef).nativeElement as HTMLElement;
    host.textContent = 'Speichern';
    await Promise.resolve();
    TestBed.tick();
    expect(core.label()).toBe('Speichern');
  });

  it('an explicit label wins over a later text change', async () => {
    const labelInput = signal<string | undefined>('Save');
    const { core } = setupCore({ options: { labelInput } });
    TestBed.tick();
    const host = TestBed.inject(ElementRef).nativeElement as HTMLElement;
    host.textContent = 'Speichern';
    await Promise.resolve();
    TestBed.tick();
    expect(core.label()).toBe('Save');

    labelInput.set(undefined);
    expect(core.label()).toBe('Speichern');
  });
});

describe('injectMenuItemCore outside a menu (CNGX1058)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function unhostedWarnings(ad: ReturnType<typeof makeAd> | null): string[] {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    warnSpy.mockClear();
    setupCore({ ad });
    return warnSpy.mock.calls
      .map((call: unknown[]) => String(call[0]))
      .filter((message: string) => message.startsWith('CNGX1058: '));
  }

  it('warns once when no active-descendant host surrounds the item', () => {
    const warnings = unhostedWarnings(null);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(
      /^CNGX1058: injectMenuItemCore\(\): the menu item has no surrounding \[cngxMenu\]/,
    );
  });

  it('stays silent inside a menu', () => {
    expect(unhostedWarnings(makeAd([]))).toHaveLength(0);
  });
});
