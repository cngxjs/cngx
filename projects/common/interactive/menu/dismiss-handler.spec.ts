import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createMenuDismissHandler,
  createMenuTriggerDismissBinding,
  type CngxMenuDismissHandlerOptions,
  type CngxMenuDismissPopoverRef,
  type CngxMenuDismissSource,
} from './dismiss-handler';
import { DEFAULT_MENU_CONFIG, type CngxMenuConfig } from './menu-config';

type FakePopover = CngxMenuDismissPopoverRef & {
  hide: ReturnType<typeof vi.fn>;
  setVisible: (v: boolean) => void;
};

function makePopover(): { popover: FakePopover; element: HTMLElement } {
  const element = document.createElement('div');
  element.className = 'cngx-fake-popover';
  document.body.appendChild(element);
  let visible = true;
  const popover: FakePopover = {
    isVisible: () => visible,
    hide: vi.fn(() => {
      visible = false;
    }),
    elementRef: { nativeElement: element },
    setVisible: (v: boolean) => {
      visible = v;
    },
  };
  return { popover, element };
}

function makeHost(): HTMLElement {
  const host = document.createElement('button');
  host.type = 'button';
  host.className = 'cngx-fake-trigger';
  document.body.appendChild(host);
  return host;
}

function dispatchPointerDownOn(target: Element): void {
  target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
}

describe('createMenuDismissHandler', () => {
  let popoverFake: ReturnType<typeof makePopover>;
  let hostEl: HTMLElement;
  let outside: HTMLElement;

  beforeEach(() => {
    popoverFake = makePopover();
    hostEl = makeHost();
    outside = document.createElement('div');
    outside.className = 'cngx-fake-outside';
    document.body.appendChild(outside);
  });

  afterEach(() => {
    popoverFake.element.remove();
    hostEl.remove();
    outside.remove();
  });

  function build(overrides: Partial<CngxMenuDismissHandlerOptions> = {}): {
    onDismiss: ReturnType<typeof vi.fn<(source: CngxMenuDismissSource) => void>>;
    teardown: () => void;
  } {
    const onDismiss = vi.fn<(source: CngxMenuDismissSource) => void>();
    const handler = createMenuDismissHandler({
      popover: popoverFake.popover,
      hostElement: hostEl,
      dismissOnOutsideClick: false,
      dismissOnScroll: false,
      dismissOnBlur: false,
      dismissOnFocusOut: false,
      onDismiss,
      ...overrides,
    });
    return { onDismiss, teardown: handler.attach() };
  }

  describe('outside-click', () => {
    it('does NOT dismiss when target is inside the popover', () => {
      const { onDismiss, teardown } = build({ dismissOnOutsideClick: true });
      const inner = document.createElement('span');
      popoverFake.element.appendChild(inner);
      try {
        dispatchPointerDownOn(inner);
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss when target is inside the trigger host', () => {
      const { onDismiss, teardown } = build({ dismissOnOutsideClick: true });
      const inner = document.createElement('span');
      hostEl.appendChild(inner);
      try {
        dispatchPointerDownOn(inner);
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss when the target lies in the open menu chain outside the popover', () => {
      const sibling = document.createElement('div');
      document.body.appendChild(sibling);
      const { onDismiss, teardown } = build({
        dismissOnOutsideClick: true,
        menuChainContains: (node) => sibling.contains(node),
      });
      try {
        dispatchPointerDownOn(sibling);
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
        dispatchPointerDownOn(outside);
        expect(onDismiss).toHaveBeenCalledWith('outside-click');
      } finally {
        teardown();
        sibling.remove();
      }
    });

    it('dismisses on left-button pointerdown outside both popover and host', () => {
      const { onDismiss, teardown } = build({ dismissOnOutsideClick: true });
      try {
        outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('outside-click');
      } finally {
        teardown();
      }
    });

    it('dismisses on right-button pointerdown outside both popover and host', () => {
      const { onDismiss, teardown } = build({ dismissOnOutsideClick: true });
      try {
        outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2 }));
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('outside-click');
      } finally {
        teardown();
      }
    });

    it('is a no-op when the popover reports closed at fire time', () => {
      const { onDismiss, teardown } = build({ dismissOnOutsideClick: true });
      popoverFake.popover.setVisible(false);
      try {
        dispatchPointerDownOn(outside);
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });

  describe('scroll', () => {
    it('dismisses on window scroll', () => {
      const { onDismiss, teardown } = build({ dismissOnScroll: true });
      try {
        window.dispatchEvent(new Event('scroll'));
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('scroll');
      } finally {
        teardown();
      }
    });

    it('is a no-op when the popover reports closed', () => {
      const { onDismiss, teardown } = build({ dismissOnScroll: true });
      popoverFake.popover.setVisible(false);
      try {
        window.dispatchEvent(new Event('scroll'));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });

  describe('blur + pointercancel (bundled)', () => {
    it('dismisses on window blur', () => {
      const { onDismiss, teardown } = build({ dismissOnBlur: true });
      try {
        window.dispatchEvent(new Event('blur'));
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('blur');
      } finally {
        teardown();
      }
    });

    it('dismisses on document pointercancel originating outside the popover', () => {
      const { onDismiss, teardown } = build({ dismissOnBlur: true });
      try {
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('pointer-cancel');
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss on pointercancel inside the popover', () => {
      const { onDismiss, teardown } = build({ dismissOnBlur: true });
      const inner = document.createElement('span');
      popoverFake.element.appendChild(inner);
      try {
        inner.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss on pointercancel inside the trigger host', () => {
      const { onDismiss, teardown } = build({ dismissOnBlur: true });
      const inner = document.createElement('span');
      hostEl.appendChild(inner);
      try {
        inner.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss on pointercancel in the open menu chain outside the popover', () => {
      const sibling = document.createElement('div');
      document.body.appendChild(sibling);
      const { onDismiss, teardown } = build({
        dismissOnBlur: true,
        menuChainContains: (node) => sibling.contains(node),
      });
      try {
        sibling.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(onDismiss).toHaveBeenCalledWith('pointer-cancel');
      } finally {
        teardown();
        sibling.remove();
      }
    });

    it('disabling dismissOnBlur removes BOTH blur and pointercancel listeners', () => {
      const { onDismiss, teardown } = build({ dismissOnBlur: false });
      try {
        window.dispatchEvent(new Event('blur'));
        document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });

  describe('escape (factory-owned, always on)', () => {
    it('records escape as the dismissal source on Escape keydown', () => {
      const { onDismiss, teardown } = build();
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(onDismiss).toHaveBeenCalledWith('escape');
      } finally {
        teardown();
      }
    });

    it('does NOT call popover.hide() for escape (popover owns closeOnEscape)', () => {
      const { teardown } = build();
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('ignores non-Escape keys', () => {
      const { onDismiss, teardown } = build();
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('is a no-op when the popover is closed', () => {
      const { onDismiss, teardown } = build();
      popoverFake.popover.setVisible(false);
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('fires from any target, not just the trigger host', () => {
      const { onDismiss, teardown } = build();
      try {
        outside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(onDismiss).toHaveBeenCalledWith('escape');
      } finally {
        teardown();
      }
    });
  });

  describe('skipSources (granular per-source opt-out)', () => {
    it('skipping pointer-cancel keeps blur installed', () => {
      const { onDismiss, teardown } = build({
        dismissOnBlur: true,
        skipSources: new Set(['pointer-cancel']),
      });
      try {
        window.dispatchEvent(new Event('blur'));
        expect(onDismiss).toHaveBeenCalledWith('blur');
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(onDismiss).toHaveBeenCalledTimes(1);
      } finally {
        teardown();
      }
    });

    it('skipping blur keeps pointer-cancel installed', () => {
      const { onDismiss, teardown } = build({
        dismissOnBlur: true,
        skipSources: new Set(['blur']),
      });
      try {
        window.dispatchEvent(new Event('blur'));
        expect(onDismiss).not.toHaveBeenCalled();
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(onDismiss).toHaveBeenCalledWith('pointer-cancel');
      } finally {
        teardown();
      }
    });

    it('skipping escape stops the keydown listener from recording', () => {
      const { onDismiss, teardown } = build({
        skipSources: new Set(['escape']),
      });
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(onDismiss).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('skipping outside-click stops the pointerdown listener', () => {
      const { onDismiss, teardown } = build({
        dismissOnOutsideClick: true,
        skipSources: new Set(['outside-click']),
      });
      try {
        dispatchPointerDownOn(outside);
        expect(onDismiss).not.toHaveBeenCalled();
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });

  describe('focus-out', () => {
    function focusable(parent: HTMLElement): HTMLButtonElement {
      const el = document.createElement('button');
      el.type = 'button';
      parent.appendChild(el);
      return el;
    }

    it('dismisses when focus lands outside host, popover and menu chain', () => {
      const target = focusable(outside);
      const { onDismiss, teardown } = build({ dismissOnFocusOut: true });
      try {
        target.focus();
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('focus-out');
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss when focus moves inside the popover or onto the host', () => {
      const inside = focusable(popoverFake.element);
      const { teardown } = build({ dismissOnFocusOut: true });
      try {
        inside.focus();
        hostEl.focus();
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('does NOT dismiss when focus moves into a sibling submenu popover of the chain', () => {
      const sibling = document.createElement('div');
      document.body.appendChild(sibling);
      const inSubmenu = focusable(sibling);
      const { teardown } = build({
        dismissOnFocusOut: true,
        menuChainContains: (node) => sibling.contains(node),
      });
      try {
        inSubmenu.focus();
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
        sibling.remove();
      }
    });

    it('does NOT dismiss when focus moves to a tabindex=-1 <html>; Escape then records escape', () => {
      const root = document.documentElement;
      root.setAttribute('tabindex', '-1');
      const { onDismiss, teardown } = build({ dismissOnFocusOut: true });
      try {
        root.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(onDismiss).toHaveBeenCalledExactlyOnceWith('escape');
      } finally {
        teardown();
        root.removeAttribute('tabindex');
      }
    });

    it('a Tab arm does not survive a focus move to <html>', () => {
      const inside = focusable(popoverFake.element);
      inside.focus();
      const { teardown } = build({ dismissOnFocusOut: true });
      try {
        inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        document.documentElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        hostEl.focus();
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('a Tab inside the menu closes even when focus lands on the host (Shift+Tab)', () => {
      const inside = focusable(popoverFake.element);
      inside.focus();
      const { onDismiss, teardown } = build({ dismissOnFocusOut: true });
      try {
        const tab = new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        });
        inside.dispatchEvent(tab);
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        expect(tab.defaultPrevented).toBe(false);
        hostEl.focus();
        expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith('focus-out');
      } finally {
        teardown();
      }
    });

    it.each([
      ['a window blur', (): void => void window.dispatchEvent(new Event('blur'))],
      [
        'a pointerdown',
        (host: HTMLElement): void =>
          void host.dispatchEvent(new Event('pointerdown', { bubbles: true })),
      ],
    ] as const)(
      'drops the Tab arm after %s, so a later pointer focus on the host does not close',
      (_, disarm) => {
        const inside = focusable(popoverFake.element);
        inside.focus();
        const { teardown } = build({ dismissOnFocusOut: true });
        try {
          inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
          disarm(hostEl);
          hostEl.focus();
          expect(popoverFake.popover.hide).not.toHaveBeenCalled();
        } finally {
          teardown();
        }
      },
    );

    it('requires the focus-out toggle like every other source toggle', () => {
      const options: CngxMenuDismissHandlerOptions = {
        popover: popoverFake.popover,
        hostElement: hostEl,
        dismissOnOutsideClick: false,
        dismissOnScroll: false,
        dismissOnBlur: false,
        dismissOnFocusOut: false,
      };
      // @ts-expect-error dismissOnFocusOut is required
      const missing: CngxMenuDismissHandlerOptions = {
        popover: popoverFake.popover,
        hostElement: hostEl,
        dismissOnOutsideClick: false,
        dismissOnScroll: false,
        dismissOnBlur: false,
      };
      expect(options.dismissOnFocusOut).toBe(false);
      expect(missing).toBeDefined();
    });

    it('stays off when dismissOnFocusOut is false', () => {
      const target = focusable(outside);
      const { teardown } = build({ dismissOnFocusOut: false });
      try {
        target.focus();
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });

  describe('teardown', () => {
    it('removes every installed listener', () => {
      const { onDismiss, teardown } = build({
        dismissOnOutsideClick: true,
        dismissOnScroll: true,
        dismissOnBlur: true,
      });
      teardown();

      dispatchPointerDownOn(outside);
      window.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('blur'));
      outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  describe('per-flag independence', () => {
    it('outside-click only: scroll and blur do nothing', () => {
      const { teardown } = build({ dismissOnOutsideClick: true });
      try {
        window.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('blur'));
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('scroll only: outside-click and blur do nothing', () => {
      const { teardown } = build({ dismissOnScroll: true });
      try {
        dispatchPointerDownOn(outside);
        window.dispatchEvent(new Event('blur'));
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('blur only: outside-click and scroll do nothing', () => {
      const { teardown } = build({ dismissOnBlur: true });
      try {
        dispatchPointerDownOn(outside);
        window.dispatchEvent(new Event('scroll'));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });

    it('all three off: nothing fires', () => {
      const { teardown } = build();
      try {
        dispatchPointerDownOn(outside);
        window.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('blur'));
        outside.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
        expect(popoverFake.popover.hide).not.toHaveBeenCalled();
      } finally {
        teardown();
      }
    });
  });
});

describe('createMenuTriggerDismissBinding', () => {
  let popoverFake: ReturnType<typeof makePopover>;
  let hostEl: HTMLElement;
  let outside: HTMLElement;

  beforeEach(() => {
    popoverFake = makePopover();
    hostEl = makeHost();
    outside = document.createElement('div');
    document.body.appendChild(outside);
  });

  afterEach(() => {
    popoverFake.element.remove();
    hostEl.remove();
    outside.remove();
  });

  function build(
    configOverrides: Partial<CngxMenuConfig> = {},
    extra: Partial<Parameters<typeof createMenuTriggerDismissBinding>[0]> = {},
  ) {
    return createMenuTriggerDismissBinding({
      popover: () => popoverFake.popover,
      hostElement: hostEl,
      menuConfig: { ...DEFAULT_MENU_CONFIG, ...configOverrides },
      factory: createMenuDismissHandler,
      ...extra,
    });
  }

  function escape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  it('drops an Escape that does not close the menu: no lastSource, no closedBy, no onDismiss', () => {
    const onDismiss = vi.fn();
    const binding = build({}, { escapeClosesMenu: () => false, onDismiss });
    binding.attach();
    try {
      escape();
      expect(binding.lastSource()).toBeNull();
      expect(binding.closedBy()).toBeNull();
      expect(onDismiss).not.toHaveBeenCalled();
    } finally {
      binding.detach();
    }
  });

  it('commits an Escape that closes the menu', () => {
    const onDismiss = vi.fn();
    const binding = build({}, { escapeClosesMenu: () => true, onDismiss });
    binding.attach();
    try {
      escape();
      expect(binding.lastSource()).toBe('escape');
      expect(binding.closedBy()).toBe('escape');
      expect(onDismiss).toHaveBeenCalledExactlyOnceWith('escape');
    } finally {
      binding.detach();
    }
  });

  it('commits one dismiss per open cycle while the popover still reports visible (closing transition)', () => {
    popoverFake.popover.hide.mockImplementation(() => {});
    const onDismiss = vi.fn();
    const binding = build({ dismissOnOutsideClick: true }, { onDismiss });
    binding.attach();
    try {
      dispatchPointerDownOn(outside);
      outside.tabIndex = 0;
      outside.focus();
      escape();
      expect(onDismiss).toHaveBeenCalledExactlyOnceWith('outside-click');
      expect(binding.lastSource()).toBe('outside-click');
      expect(binding.closedBy()).toBe('outside-click');
    } finally {
      binding.detach();
    }

    binding.attach();
    try {
      escape();
      expect(binding.closedBy()).toBe('escape');
      expect(onDismiss).toHaveBeenLastCalledWith('escape');
    } finally {
      binding.detach();
    }
  });

  it('starts with lastSource = null', () => {
    const binding = build();
    expect(binding.lastSource()).toBeNull();
  });

  it('attach() installs listeners; outside-click writes lastSource', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    try {
      dispatchPointerDownOn(outside);
      expect(binding.lastSource()).toBe('outside-click');
      expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
    } finally {
      binding.detach();
    }
  });

  it('attach() is idempotent within a single open cycle', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    binding.attach();
    binding.attach();
    try {
      dispatchPointerDownOn(outside);
      expect(popoverFake.popover.hide).toHaveBeenCalledTimes(1);
    } finally {
      binding.detach();
    }
  });

  it('detach() is idempotent', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    binding.detach();
    binding.detach();
    dispatchPointerDownOn(outside);
    expect(popoverFake.popover.hide).not.toHaveBeenCalled();
  });

  it('records escape via the factory listener while attached', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(binding.lastSource()).toBe('escape');
    } finally {
      binding.detach();
    }
  });

  it('closedBy() reports the source of the current open cycle and resets on attach()', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    dispatchPointerDownOn(outside);
    expect(binding.closedBy()).toBe('outside-click');
    binding.detach();
    popoverFake.popover.setVisible(true);
    binding.attach();
    try {
      expect(binding.closedBy()).toBeNull();
      expect(binding.lastSource()).toBe('outside-click');
    } finally {
      binding.detach();
    }
  });

  it('passes dismissOnFocusOut from the config (default true)', () => {
    const target = document.createElement('button');
    outside.appendChild(target);
    const binding = build();
    binding.attach();
    try {
      target.focus();
      expect(binding.lastSource()).toBe('focus-out');
      expect(binding.closedBy()).toBe('focus-out');
    } finally {
      binding.detach();
    }
  });

  it('reattaches across open cycles and keeps lastSource sticky between cycles', () => {
    const binding = build({ dismissOnOutsideClick: true });
    binding.attach();
    dispatchPointerDownOn(outside);
    expect(binding.lastSource()).toBe('outside-click');
    binding.detach();
    // lastSource sticks between opens - consumer telemetry reads the
    // most recent close even when the menu is closed.
    expect(binding.lastSource()).toBe('outside-click');
    popoverFake.popover.setVisible(true);
    binding.attach();
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(binding.lastSource()).toBe('escape');
    } finally {
      binding.detach();
    }
  });
});
