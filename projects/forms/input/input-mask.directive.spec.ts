import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LOCALE_ID } from '@angular/core';
import { CNGX_FORM_FIELD_HOST, type CngxFormFieldHostContract } from '@cngx/core/tokens';
import { CNGX_VALUE_TRANSFORMER, type CngxValueTransformer } from '@cngx/forms/field';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CngxFieldSkinHost, provideFormField, withFieldSkin } from '@cngx/forms/field';
import { CNGX_LOCALE } from '@cngx/core/utils';
import { CngxInput } from './input.directive';
import { CngxInputMask, type MaskTokenMap } from './input-mask.directive';
import {
  provideInputConfig,
  withDateFormats,
  withDateShortFormats,
  withPhonePatterns,
} from './input-config';
import { loadAllMaskPresets } from './mask-presets/registry';

// ── Test host ───────────────────────────────────────────────────────

@Component({
  template: `<input cngxInputMask="00:00" [(value)]="time" />`,
  imports: [CngxInputMask],
})
class DisplayValueHost {
  readonly time = signal('14:30');
}

@Component({
  template: `<input
    [cngxInputMask]="mask()"
    [placeholder]="ph()"
    [guide]="guide()"
    [prefix]="prefix()"
    [suffix]="suffix()"
    [transform]="transform()"
    [customTokens]="customTokens()"
    [forceAlternate]="forceAlternate()"
  />`,
  imports: [CngxInputMask],
})
class Host {
  readonly mask = signal('(000) 000-0000');
  readonly ph = signal('_');
  readonly guide = signal(true);
  readonly prefix = signal('');
  readonly suffix = signal('');
  readonly transform = signal<((ch: string) => string) | undefined>(undefined);
  readonly customTokens = signal<MaskTokenMap | undefined>(undefined);
  readonly forceAlternate = signal<number | null>(null);
  readonly directive = viewChild.required(CngxInputMask);
}

function setup(
  overrides: {
    mask?: string;
    ph?: string;
    guide?: boolean;
    prefix?: string;
    suffix?: string;
    transform?: (ch: string) => string;
    customTokens?: MaskTokenMap;
    forceAlternate?: number | null;
    locale?: string;
    host?: CngxFormFieldHostContract;
  } = {},
) {
  const providers: { provide: unknown; useValue: unknown }[] = [];
  if (overrides.locale) {
    providers.push({ provide: LOCALE_ID, useValue: overrides.locale });
  }
  if (overrides.host) {
    providers.push({ provide: CNGX_FORM_FIELD_HOST, useValue: overrides.host });
  }

  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(Host);
  const host = fixture.componentInstance;
  if (overrides.mask != null) host.mask.set(overrides.mask);
  if (overrides.ph != null) host.ph.set(overrides.ph);
  if (overrides.guide != null) host.guide.set(overrides.guide);
  if (overrides.prefix != null) host.prefix.set(overrides.prefix);
  if (overrides.suffix != null) host.suffix.set(overrides.suffix);
  if (overrides.transform != null) host.transform.set(overrides.transform);
  if (overrides.customTokens != null) host.customTokens.set(overrides.customTokens);
  if (overrides.forceAlternate !== undefined) host.forceAlternate.set(overrides.forceAlternate);
  fixture.detectChanges();
  TestBed.flushEffects();

  const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const directive = host.directive();
  return { fixture, input, directive };
}

function typeSequence(
  input: HTMLInputElement,
  chars: string,
  directive: CngxInputMask,
  fixture: ReturnType<typeof TestBed.createComponent>,
  ph = '_',
): void {
  for (const ch of chars) {
    const masked = directive.maskedValue();
    let pos = masked.indexOf(ph);
    if (pos === -1) pos = masked.length;
    input.setSelectionRange(pos, pos);
    input.dispatchEvent(
      new InputEvent('beforeinput', { inputType: 'insertText', data: ch, cancelable: true }),
    );
    fixture.detectChanges();
    TestBed.flushEffects();
  }
}

function deleteBackward(input: HTMLInputElement, cursorPos: number): void {
  input.setSelectionRange(cursorPos, cursorPos);
  input.dispatchEvent(
    new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true }),
  );
}

function deleteForward(input: HTMLInputElement, cursorPos: number): void {
  input.setSelectionRange(cursorPos, cursorPos);
  input.dispatchEvent(
    new InputEvent('beforeinput', { inputType: 'deleteContentForward', cancelable: true }),
  );
}

function pasteText(input: HTMLInputElement, text: string, cursorPos: number): void {
  input.setSelectionRange(cursorPos, cursorPos);
  const event = new Event('paste', { cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: () => text },
  });
  input.dispatchEvent(event);
}

function flush(fixture: ReturnType<typeof TestBed.createComponent>): void {
  fixture.detectChanges();
  TestBed.flushEffects();
}

// ── Tests ───────────────────────────────────────────────────────────

describe('CngxInputMask', () => {
  // Preset tables load lazily via dynamic import; prime them so preset
  // assertions resolve synchronously.
  beforeAll(async () => {
    await loadAllMaskPresets();
  });

  // ── Basic mask behavior ─────────────────────────────────────────────

  describe('initial state', () => {
    it('should show guide placeholder on init', () => {
      const { input } = setup();
      expect(input.value).toBe('(___) ___-____');
    });

    it('should report isComplete as false when empty', () => {
      const { directive } = setup();
      expect(directive.isComplete()).toBe(false);
    });

    it('should report rawValue as empty string', () => {
      const { directive } = setup();
      expect(directive.rawValue()).toBe('');
    });
  });

  describe('typing character by character', () => {
    it('should insert digits and auto-insert literals', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '1', directive, fixture);
      expect(directive.rawValue()).toBe('1');
      expect(input.value).toBe('(1__) ___-____');
    });

    it('should reject invalid characters for digit-only mask', () => {
      const { input, directive, fixture } = setup();
      input.setSelectionRange(1, 1);
      input.dispatchEvent(
        new InputEvent('beforeinput', { inputType: 'insertText', data: 'a', cancelable: true }),
      );
      flush(fixture);
      expect(directive.rawValue()).toBe('');
    });

    it('should complete the mask when all positions filled', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '1234567890', directive, fixture);
      expect(directive.rawValue()).toBe('1234567890');
      expect(directive.isComplete()).toBe(true);
      expect(input.value).toBe('(123) 456-7890');
    });

    it('should ignore chars beyond mask capacity', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '12345678901', directive, fixture);
      expect(directive.rawValue()).toBe('1234567890');
    });
  });

  describe('letter mask', () => {
    it('should accept letters for A token and digits for 0 token', () => {
      const { input, directive, fixture } = setup({ mask: 'AA-0000' });
      typeSequence(input, 'CH1234', directive, fixture);
      expect(directive.rawValue()).toBe('CH1234');
      expect(input.value).toBe('CH-1234');
      expect(directive.isComplete()).toBe(true);
    });

    it('should reject digits for A token', () => {
      const { input, directive, fixture } = setup({ mask: 'AA-0000' });
      input.setSelectionRange(0, 0);
      input.dispatchEvent(
        new InputEvent('beforeinput', { inputType: 'insertText', data: '1', cancelable: true }),
      );
      flush(fixture);
      expect(directive.rawValue()).toBe('');
    });
  });

  describe('mixed alphanumeric mask', () => {
    it('should handle * token', () => {
      const { input, directive, fixture } = setup({ mask: '***-***' });
      typeSequence(input, 'A1B2C3', directive, fixture);
      expect(directive.rawValue()).toBe('A1B2C3');
      expect(input.value).toBe('A1B-2C3');
      expect(directive.isComplete()).toBe(true);
    });
  });

  // ── Paste ───────────────────────────────────────────────────────────

  describe('paste', () => {
    it('should distribute valid chars across mask positions', () => {
      const { input, directive, fixture } = setup();
      pasteText(input, '1234567890', 0);
      flush(fixture);
      expect(directive.rawValue()).toBe('1234567890');
      expect(directive.isComplete()).toBe(true);
      expect(input.value).toBe('(123) 456-7890');
    });

    it('should skip invalid chars in pasted text', () => {
      const { input, directive, fixture } = setup();
      pasteText(input, '12abc34', 0);
      flush(fixture);
      expect(directive.rawValue()).toBe('1234');
    });

    it('should handle pasting more chars than slots', () => {
      const { input, directive, fixture } = setup({ mask: '000' });
      pasteText(input, '12345', 0);
      flush(fixture);
      expect(directive.rawValue()).toBe('123');
    });
  });

  // ── IME composition ─────────────────────────────────────────────────

  describe('IME composition', () => {
    function composeText(
      input: HTMLInputElement,
      interim: string,
      committed: string,
      cursorPos: number,
    ): void {
      input.setSelectionRange(cursorPos, cursorPos);
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      // The IME writes interim text straight into the field and fires a
      // native (non-cancelable) input event that co-located listeners see.
      input.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertCompositionText',
          data: interim,
          cancelable: true,
        }),
      );
      input.value = interim;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { data: committed }));
    }

    it('does not cancel insertCompositionText mid-composition', () => {
      const { input } = setup({ mask: '0000' });
      input.setSelectionRange(0, 0);
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      const event = new InputEvent('beforeinput', {
        inputType: 'insertCompositionText',
        data: '1',
        cancelable: true,
      });
      input.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });

    it('reconciles the committed text through the mask on compositionend', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      composeText(input, '１２３', '123', 0);
      flush(fixture);
      expect(directive.value()).toBe('123');
      expect(input.value).toBe('123_');
    });

    it('drops committed chars the mask rejects', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      composeText(input, 'かな', 'かな', 0);
      flush(fixture);
      expect(directive.value()).toBe('');
      expect(input.value).toBe('____');
    });

    it('restores the masked render when composition is canceled', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      typeSequence(input, '12', directive, fixture);
      composeText(input, 'x', '', 2);
      flush(fixture);
      expect(directive.value()).toBe('12');
      expect(input.value).toBe('12__');
    });

    it('inserts the committed text at the composition start position', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      typeSequence(input, '34', directive, fixture);
      composeText(input, '１２', '12', 0);
      flush(fixture);
      expect(directive.value()).toBe('1234');
      expect(input.value).toBe('1234');
    });

    it('re-synchronizes co-located input listeners after a canceled composition', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      typeSequence(input, '12', directive, fixture);
      const seen: string[] = [];
      input.addEventListener('input', () => seen.push(input.value));
      composeText(input, 'x', '', 2);
      flush(fixture);
      expect(seen.at(-1)).toBe('12__');
    });

    it('re-synchronizes co-located input listeners when every committed char is rejected', () => {
      const { input, fixture } = setup({ mask: '0000' });
      const seen: string[] = [];
      input.addEventListener('input', () => seen.push(input.value));
      composeText(input, 'かな', 'かな', 0);
      flush(fixture);
      expect(seen.at(-1)).toBe('____');
    });

    it('notifies co-located input listeners with the final value after a commit', () => {
      const { input, fixture } = setup({ mask: '0000' });
      const seen: string[] = [];
      input.addEventListener('input', () => seen.push(input.value));
      composeText(input, '１２３', '123', 0);
      flush(fixture);
      expect(seen.at(-1)).toBe('123_');
    });

    it('single-inserts when WebKit fires insertFromComposition before compositionend', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      input.setSelectionRange(0, 0);
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertCompositionText',
          data: '１２３',
          cancelable: true,
        }),
      );
      input.value = '１２３';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const commit = new InputEvent('beforeinput', {
        inputType: 'insertFromComposition',
        data: '123',
        cancelable: true,
      });
      input.dispatchEvent(commit);
      expect(commit.defaultPrevented).toBe(true);
      input.dispatchEvent(new CompositionEvent('compositionend', { data: '123' }));
      flush(fixture);
      expect(directive.value()).toBe('123');
      expect(input.value).toBe('123_');
    });

    it('single-inserts when insertFromComposition trails compositionend', () => {
      const { input, directive, fixture } = setup({ mask: '0000' });
      input.setSelectionRange(0, 0);
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.dispatchEvent(
        new InputEvent('beforeinput', {
          inputType: 'insertCompositionText',
          data: '１２３',
          cancelable: true,
        }),
      );
      input.value = '１２３';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { data: '123' }));
      const trailing = new InputEvent('beforeinput', {
        inputType: 'insertFromComposition',
        data: '123',
        cancelable: true,
      });
      input.dispatchEvent(trailing);
      expect(trailing.defaultPrevented).toBe(true);
      flush(fixture);
      expect(directive.value()).toBe('123');
      expect(input.value).toBe('123_');
    });
  });

  // ── Delete ──────────────────────────────────────────────────────────

  describe('delete backward', () => {
    it('should delete the last entered character', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '123', directive, fixture);
      expect(directive.rawValue()).toBe('123');
      deleteBackward(input, 4);
      flush(fixture);
      expect(directive.rawValue()).toBe('12');
    });

    it('should skip over literals when deleting backward', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '1234', directive, fixture);
      deleteBackward(input, 5);
      flush(fixture);
      expect(directive.rawValue()).toBe('124');
    });
  });

  describe('delete forward', () => {
    it('should delete the character at cursor', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '123', directive, fixture);
      deleteForward(input, 1);
      flush(fixture);
      expect(directive.rawValue()).toBe('23');
    });
  });

  // ── Mask change at runtime ──────────────────────────────────────────

  describe('mask change at runtime', () => {
    it('should reset rawValue when mask changes', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '123', directive, fixture);
      expect(directive.rawValue()).toBe('123');

      fixture.componentInstance.mask.set('00-00');
      flush(fixture);
      expect(directive.rawValue()).toBe('');
      expect(input.value).toBe('__-__');
    });
  });

  describe('value model output', () => {
    it('should emit raw value on each change', () => {
      const { input, directive, fixture } = setup();
      const emitted: string[] = [];
      directive.value.subscribe((v: string) => emitted.push(v));
      typeSequence(input, '12', directive, fixture);
      expect(emitted).toEqual(['1', '12']);
    });

    it('keeps rawValue as a deprecated alias of value', () => {
      const { directive } = setup();
      directive.value.set('555');
      expect(directive.rawValue()).toBe('555');
    });
  });

  describe('CNGX_VALUE_TRANSFORMER provider', () => {
    it('provides a string-typed transformer via useFactory', () => {
      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      const transformer = fixture.debugElement
        .query((d) => d.nativeElement.tagName === 'INPUT')
        .injector.get(CNGX_VALUE_TRANSFORMER) as CngxValueTransformer<string>;
      expect(transformer).toBeTruthy();
      const masked = transformer.format('5551234567');
      expect(masked).toBe('(555) 123-4567');
      expect(transformer.parse('(555) 123-4567')).toBe('5551234567');
    });
  });

  describe('CNGX_FORM_FIELD_HOST integration', () => {
    it('calls host.markAsTouched() on blur', () => {
      const hostMock: CngxFormFieldHostContract = {
        showError: signal(false),
        markAsTouched: vi.fn(),
      };
      const { input } = setup({ host: hostMock });
      input.dispatchEvent(new FocusEvent('blur'));
      expect(hostMock.markAsTouched).toHaveBeenCalledTimes(1);
    });
  });

  describe('mask-effect single-emit (no re-entry, no double-format)', () => {
    it('writes el.value once per external value.set and emits one input event', () => {
      const { input, directive, fixture } = setup();
      let inputEvents = 0;
      input.addEventListener('input', () => inputEvents++);

      directive.value.set('5551234567');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(input.value).toBe('(555) 123-4567');
      expect(inputEvents).toBe(1);

      // Second set with the same value: Object.is dedupes → no re-emit.
      directive.value.set('5551234567');
      fixture.detectChanges();
      TestBed.flushEffects();
      expect(inputEvents).toBe(1);
    });
  });

  // ── ARIA ────────────────────────────────────────────────────────────

  describe('aria', () => {
    it('should set aria-placeholder from mask pattern', () => {
      const { input } = setup();
      expect(input.getAttribute('aria-placeholder')).toBe('(___) ___-____');
    });

    it('should include prefix/suffix in aria-placeholder', () => {
      const { input } = setup({ mask: '000', prefix: 'CPF: ', suffix: ' BR' });
      expect(input.getAttribute('aria-placeholder')).toBe('CPF: ___ BR');
    });
  });

  // ── Prefix / Suffix ────────────────────────────────────────────────

  describe('prefix and suffix', () => {
    it('should prepend prefix and append suffix to display value', () => {
      const { input, directive, fixture } = setup({ mask: '000.000-00', prefix: 'CPF: ' });
      typeSequence(input, '12345678', directive, fixture);
      expect(input.value).toBe('CPF: 123.456-78');
      expect(directive.rawValue()).toBe('12345678');
    });

    it('should handle suffix', () => {
      const { input, directive, fixture } = setup({ mask: '000', suffix: ' kg' });
      typeSequence(input, '123', directive, fixture);
      expect(input.value).toBe('123 kg');
    });
  });

  // ── Transform ───────────────────────────────────────────────────────

  describe('transform', () => {
    it('should apply global transform to each character', () => {
      const { input, directive, fixture } = setup({
        mask: 'AAAA',
        transform: (c: string) => c.toUpperCase(),
      });
      typeSequence(input, 'abcd', directive, fixture);
      expect(directive.rawValue()).toBe('ABCD');
      expect(input.value).toBe('ABCD');
    });
  });

  // ── Custom tokens ──────────────────────────────────────────────────

  describe('custom tokens', () => {
    it('should accept custom token definitions', () => {
      const { input, directive, fixture } = setup({
        mask: '\\#HHHHHH',
        customTokens: { H: { pattern: /[0-9a-fA-F]/, transform: (c) => c.toUpperCase() } },
      });
      typeSequence(input, 'ff00aa', directive, fixture);
      expect(directive.rawValue()).toBe('FF00AA');
      expect(input.value).toBe('#FF00AA');
    });
  });

  // ── Presets ─────────────────────────────────────────────────────────

  describe('presets', () => {
    it('should resolve "date" preset for en locale', () => {
      const { input } = setup({ mask: 'date', locale: 'en-US' });
      expect(input.value).toBe('__/__/____');
    });

    it('should resolve "date" preset for de locale (dots)', () => {
      const { input } = setup({ mask: 'date', locale: 'de-DE' });
      expect(input.value).toBe('__.__.____');
    });

    it('resolves locale-specific separators (fr-CH dots, sv-SE ISO)', () => {
      expect(setup({ mask: 'date', locale: 'fr-CH' }).input.value).toBe('__.__.____');
    });

    it('falls back by language when the region is unknown', () => {
      // de-LI has no exact key; resolves to a de-* mask (dots).
      expect(setup({ mask: 'date', locale: 'de-LI' }).input.value).toBe('__.__.____');
    });

    it('resolves "date:short" to the 2-digit-year pattern', () => {
      expect(setup({ mask: 'date:short', locale: 'en-US' }).input.value).toBe('__/__/__');
      TestBed.resetTestingModule();
      expect(setup({ mask: 'date:short', locale: 'de-DE' }).input.value).toBe('__.__.__');
      TestBed.resetTestingModule();
      expect(setup({ mask: 'date', locale: 'en-US' }).input.value).toBe('__/__/____');
    });

    it('lets withDateShortFormats set "date:short" over the withDateFormats derivation', () => {
      TestBed.configureTestingModule({
        providers: [
          provideInputConfig(
            withDateFormats({ 'de-DE': '0000-00-00' }),
            withDateShortFormats({ 'de-DE': '00.00' }),
          ),
        ],
      });
      expect(setup({ mask: 'date:short', locale: 'de-DE' }).input.value).toBe('__.__');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideInputConfig(withDateFormats({ 'de-DE': '0000-00-00' }))],
      });
      expect(setup({ mask: 'date:short', locale: 'de-DE' }).input.value).toBe('__-__-__');
    });

    it('should resolve "date" preset for ja locale (YYYY/MM/DD)', () => {
      const { input } = setup({ mask: 'date', locale: 'ja-JP' });
      expect(input.value).toBe('____/__/__');
    });

    describe('CNGX_LOCALE flip', () => {
      function setupWithLocale() {
        const localeSignal = signal('en-US');
        TestBed.configureTestingModule({
          providers: [{ provide: CNGX_LOCALE, useValue: localeSignal }],
        });
        const fixture = TestBed.createComponent(Host);
        fixture.componentInstance.mask.set('date');
        flush(fixture);
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        return { fixture, input, directive: fixture.componentInstance.directive(), localeSignal };
      }

      it('re-resolves the preset and keeps the raw digits (no auto-clear)', () => {
        const { fixture, input, directive, localeSignal } = setupWithLocale();
        typeSequence(input, '12312024', directive, fixture);
        expect(input.value).toBe('12/31/2024');
        expect(directive.value()).toBe('12312024');

        localeSignal.set('de-DE');
        flush(fixture);
        expect(directive.value()).toBe('12312024');
        expect(input.value).toBe('12.31.2024');
      });

      it('keeps the caret on the same raw index on a focused flip', () => {
        const { fixture, input, directive, localeSignal } = setupWithLocale();
        document.body.appendChild(fixture.nativeElement);
        input.focus();
        typeSequence(input, '1231', directive, fixture);
        expect(input.selectionStart).toBe(6);

        localeSignal.set('de-DE');
        flush(fixture);
        expect(input.value).toBe('12.31.____');
        expect(input.selectionStart).toBe(6);
        fixture.nativeElement.remove();
      });
    });

    it('should resolve "phone:CH" preset', () => {
      const { input } = setup({ mask: 'phone:CH' });
      expect(input.value).toBe('+__ __ ___ __ __');
    });

    it('should resolve "phone:US" preset', () => {
      const { input } = setup({ mask: 'phone:US' });
      expect(input.value).toBe('+_ ___ ___ ____');
    });

    it('should resolve "phone" from locale (DE landline alternate at rest)', () => {
      const { input } = setup({ mask: 'phone', locale: 'de-DE' });
      // DE now ships landline|mobile alternates; the shorter landline pattern
      // is active while the field is empty.
      expect(input.value).toBe('+__ __ ________');
    });

    it('should resolve "creditcard" preset (16-digit pattern)', () => {
      const { input, directive, fixture } = setup({ mask: 'creditcard' });
      typeSequence(input, '4111111111111111', directive, fixture);
      expect(directive.isComplete()).toBe(true);
      expect(input.value).toBe('4111 1111 1111 1111');
    });

    it('should resolve "ip" preset', () => {
      const { input } = setup({ mask: 'ip' });
      // IP mask uses optional digits (9) so guide shows placeholders
      expect(input.value).toContain('.');
    });

    it('should resolve "time:24" preset', () => {
      const { input, directive, fixture } = setup({ mask: 'time:24' });
      typeSequence(input, '1430', directive, fixture);
      expect(input.value).toBe('14:30');
      expect(directive.isComplete()).toBe(true);
    });

    it('resolves "time" to the 24-hour mask for an h23 locale (de)', () => {
      const { input, directive, fixture } = setup({ mask: 'time', locale: 'de' });
      expect(directive.currentPattern()).toBe('00:00');
      typeSequence(input, '1430', directive, fixture);
      expect(input.value).toBe('14:30');
      expect(directive.isComplete()).toBe(true);
    });

    it('resolves "time" to the 12-hour mask for an h12 locale (en-US)', () => {
      const { directive } = setup({ mask: 'time', locale: 'en-US' });
      expect(directive.currentPattern()).toBe('00:00 PM');
    });

    it('resolves the time part of "datetime" by the locale hour cycle', () => {
      expect(setup({ mask: 'datetime', locale: 'en-US' }).directive.currentPattern()).toBe(
        '00/00/0000 00:00 PM',
      );
      TestBed.resetTestingModule();
      expect(setup({ mask: 'datetime', locale: 'de' }).directive.currentPattern()).toBe(
        '00.00.0000 00:00',
      );
    });

    it('keeps "time:12" and "time:24" fixed whatever the locale', () => {
      expect(setup({ mask: 'time:12', locale: 'de' }).directive.currentPattern()).toBe('00:00 PM');
      TestBed.resetTestingModule();
      expect(setup({ mask: 'time:24', locale: 'en-US' }).directive.currentPattern()).toBe('00:00');
    });

    describe('12-hour meridiem slots', () => {
      it('accepts "10:30 PM"', () => {
        const { input, directive, fixture } = setup({ mask: 'time:12' });
        typeSequence(input, '1030PM', directive, fixture);
        expect(directive.value()).toBe('1030PM');
        expect(input.value).toBe('10:30 PM');
        expect(directive.isComplete()).toBe(true);
      });

      it('rejects letters other than A/P then M', () => {
        const { input, directive, fixture } = setup({ mask: 'time:12' });
        typeSequence(input, '1030XY', directive, fixture);
        expect(directive.value()).toBe('1030');
        expect(input.value).toBe('10:30 __');
        expect(directive.isComplete()).toBe(false);

        typeSequence(input, 'AX', directive, fixture);
        expect(directive.value()).toBe('1030A');
        expect(input.value).toBe('10:30 A_');
      });

      it('normalises a lowercase "pm" to "PM"', () => {
        const { input, directive, fixture } = setup({ mask: 'time:12' });
        typeSequence(input, '0915pm', directive, fixture);
        expect(directive.value()).toBe('0915PM');
        expect(input.value).toBe('09:15 PM');
      });

      it('applies to bare "time" and "datetime" under an h12 locale', () => {
        const time = setup({ mask: 'time', locale: 'en-US' });
        typeSequence(time.input, '1030xa', time.directive, time.fixture);
        expect(time.directive.value()).toBe('1030A');
        TestBed.resetTestingModule();

        const dt = setup({ mask: 'datetime', locale: 'en-US' });
        typeSequence(dt.input, '123120241030pm', dt.directive, dt.fixture);
        expect(dt.input.value).toBe('12/31/2024 10:30 PM');
      });

      it('leaves "time:24" and "mac" unaffected', () => {
        const time24 = setup({ mask: 'time:24' });
        typeSequence(time24.input, '2359', time24.directive, time24.fixture);
        expect(time24.input.value).toBe('23:59');
        expect(time24.directive.isComplete()).toBe(true);
        TestBed.resetTestingModule();

        const mac = setup({ mask: 'mac' });
        typeSequence(mac.input, 'XYzzQQ', mac.directive, mac.fixture);
        expect(mac.directive.value()).toBe('XYzzQQ');
        expect(mac.directive.currentPattern()).toBe('AA:AA:AA:AA:AA:AA');
      });
    });

    it('should resolve "iban:CH" preset and accept letters + digits', () => {
      const { input, directive, fixture } = setup({ mask: 'iban:CH' });
      typeSequence(input, 'CH93', directive, fixture);
      expect(directive.rawValue()).toBe('CH93');
    });
  });

  // ── Phone length-alternation ────────────────────────────────────────

  describe('phone length-alternation', () => {
    it('picks the DE landline alternate for a landline-length number', () => {
      const { directive, fixture } = setup({ mask: 'phone:DE' });
      directive.setValue('491234567890'); // 12 digits
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 00000000');
    });

    it('picks the DE mobile alternate for a mobile-length number', () => {
      const { directive, fixture } = setup({ mask: 'phone:DE' });
      directive.setValue('4915112345678'); // 13 digits
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 000 00000000');
    });

    it('forces the mobile alternate with phone:DE:mobile (no length threshold)', () => {
      const { directive } = setup({ mask: 'phone:DE:mobile' });
      expect(directive.currentPattern()).toBe('+00 000 00000000');
    });

    it('forces the landline alternate with phone:DE:landline', () => {
      const { directive } = setup({ mask: 'phone:DE:landline' });
      expect(directive.currentPattern()).toBe('+00 00 00000000');
    });

    it('alternates IT by length too', () => {
      const { directive, fixture } = setup({ mask: 'phone:IT' });
      directive.setValue('39061234567'); // 11 digits -> landline
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 0000000');
      directive.setValue('393331234567'); // 12 digits -> mobile
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 000 0000000');
    });

    it('alternates BR landline vs mobile by length', () => {
      const { directive, fixture } = setup({ mask: 'phone:BR' });
      directive.setValue('551133334444'); // 12 digits -> landline
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 0000 0000');
      directive.setValue('5511999998888'); // 13 digits -> mobile
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 0 0000 0000');
    });

    it('lets withPhonePatterns pin a single pattern and win over the alternates', () => {
      TestBed.configureTestingModule({
        providers: [provideInputConfig(withPhonePatterns({ DE: '+00 000 00000000' }))],
      });
      const { directive, fixture } = setup({ mask: 'phone:DE' });
      directive.setValue('491234567890'); // 12 digits
      flush(fixture);
      // Override replaces the alternates, so even a short number keeps the pinned pattern.
      expect(directive.currentPattern()).toBe('+00 000 00000000');
    });

    it('keeps uniform-length regions on a single pattern', () => {
      const { directive, fixture } = setup({ mask: 'phone:US' });
      directive.setValue('11234567890');
      flush(fixture);
      expect(directive.currentPattern()).toBe('+0 000 000 0000');
    });

    it('ships a Slovenia pattern', () => {
      expect(setup({ mask: 'phone:SI' }).input.value).toBe('+___ _ ___ __ __');
    });

    it('ships a Poland pattern', () => {
      expect(setup({ mask: 'phone:PL' }).input.value).toBe('+__ ___ ___ ___');
    });

    it('ships a Croatia pattern that alternates by length (landline at rest)', () => {
      expect(setup({ mask: 'phone:HR' }).input.value).toBe('+___ _ ____ ___');
    });

    it('keeps UK as a back-compat alias of GB', () => {
      expect(setup({ mask: 'phone:UK' }).input.value).toBe('+__ ____ ______');
    });
  });

  // ── Forced alternate ────────────────────────────────────────────────

  describe('forceAlternate', () => {
    it('forces the Nth alternate and regroups the same raw value', () => {
      const { directive, fixture } = setup({ mask: 'phone:DE', forceAlternate: 1 });
      directive.setValue('491234567890'); // landline-length, but mobile is forced
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 000 00000000'); // mobile alternate
      expect(directive.value()).toBe('491234567890'); // digits preserved
    });

    it('does not clear value when forceAlternate changes (only mask() clears)', () => {
      const { directive, fixture } = setup({ mask: 'phone:DE' });
      directive.setValue('491234567890');
      flush(fixture);
      expect(directive.value()).toBe('491234567890');

      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);
      // The auto-clear watches mask(); a forceAlternate flip rides the
      // no-clear selectPattern path, so the typed number survives.
      expect(directive.value()).toBe('491234567890');
      expect(directive.currentPattern()).toBe('+00 000 00000000');
    });

    it('clamps an out-of-range index to the last alternate', () => {
      const { directive } = setup({ mask: 'phone:DE', forceAlternate: 99 });
      expect(directive.currentPattern()).toBe('+00 000 00000000'); // last (mobile)
    });

    it('keeps the caret on the typed digits when a regroup rewrites the field', () => {
      const { input, directive, fixture } = setup({ mask: 'phone:DE' });
      // Caret restoration only runs for the focused, mid-edit element.
      document.body.appendChild(fixture.nativeElement);
      input.focus();
      typeSequence(input, '4915', directive, fixture); // 4 digits -> landline grouping

      // Flip to the mobile alternate while focused, as the metadata strategy
      // does mid-number; this regroups and rewrites el.value.
      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);

      expect(directive.currentPattern()).toBe('+00 000 00000000');
      // The cursor tracks the entered digits (first empty slot), not the end.
      expect(input.selectionStart).toBe(input.value.indexOf('_'));
      expect(input.selectionStart).toBeLessThan(input.value.length);
      fixture.nativeElement.remove();
    });

    it('keeps the caret after the entered digits when a regroup follows focus without an edit', () => {
      const { input, directive, fixture } = setup({ mask: 'phone:DE' });
      document.body.appendChild(fixture.nativeElement);
      directive.setValue('4915');
      flush(fixture);
      input.focus();
      const firstEmpty = input.value.indexOf('_');
      input.setSelectionRange(firstEmpty, firstEmpty);

      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);

      expect(directive.currentPattern()).toBe('+00 000 00000000');
      expect(input.selectionStart).toBe(input.value.indexOf('_'));
      fixture.nativeElement.remove();
    });

    it('keeps a caret the user moved when a regroup rewrites the field', () => {
      const { input, directive, fixture } = setup({ mask: 'phone:DE' });
      document.body.appendChild(fixture.nativeElement);
      input.focus();
      typeSequence(input, '49151', directive, fixture);
      expect(input.value.startsWith('+49 15 1')).toBe(true);
      // Before the last digit: offset 7 in the landline grouping.
      input.setSelectionRange(7, 7);

      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);

      // Same digit, offset 6 in the mobile grouping.
      expect(input.value.startsWith('+49 151 ')).toBe(true);
      expect(input.selectionStart).toBe(6);
      fixture.nativeElement.remove();
    });

    it('keeps the caret on its digit when the prefix changes length while focused', () => {
      const { input, directive, fixture } = setup({ mask: 'phone:DE', prefix: 'Tel ' });
      document.body.appendChild(fixture.nativeElement);
      directive.setValue('4915');
      flush(fixture);
      input.focus();
      const firstEmpty = input.value.indexOf('_');
      input.setSelectionRange(firstEmpty, firstEmpty);

      fixture.componentInstance.prefix.set('T: ');
      flush(fixture);

      expect(input.value.startsWith('T: +49 15 ')).toBe(true);
      expect(input.selectionStart).toBe(input.value.indexOf('_'));
      fixture.nativeElement.remove();
    });

    it('places the focus caret on the regrouped mask when a regroup lands before the focus frame', async () => {
      const { input, directive, fixture } = setup({ mask: 'phone:DE' });
      document.body.appendChild(fixture.nativeElement);
      directive.setValue('4915');
      flush(fixture);
      input.focus();
      // The handler must run even when the test page is not the focused window.
      input.dispatchEvent(new FocusEvent('focus'));

      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);
      await new Promise((resolve) => requestAnimationFrame(resolve));

      expect(directive.currentPattern()).toBe('+00 000 00000000');
      expect(input.selectionStart).toBe(input.value.indexOf('_'));
      fixture.nativeElement.remove();
    });

    it('restores length-based selection when reset to null', () => {
      const { directive, fixture } = setup({ mask: 'phone:DE' });
      directive.setValue('491234567890'); // 12 digits -> length-based landline
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 00000000');

      fixture.componentInstance.forceAlternate.set(1);
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 000 00000000'); // forced mobile

      fixture.componentInstance.forceAlternate.set(null);
      flush(fixture);
      expect(directive.currentPattern()).toBe('+00 00 00000000'); // back to length-based
    });
  });

  // ── IBAN / ZIP presets ──────────────────────────────────────────────

  describe('iban and zip presets', () => {
    it('resolves the corrected 27-char FR IBAN', () => {
      const { directive } = setup({ mask: 'iban:FR' });
      expect(directive.currentPattern()).toBe('AA00 0000 0000 0000 0000 0000 000');
    });

    it('resolves a Dutch postal code', () => {
      expect(setup({ mask: 'zip:NL' }).input.value).toBe('____ __');
    });

    it('ships GB postal-code length alternates', () => {
      // Shortest alternate is active while empty.
      expect(setup({ mask: 'zip:GB' }).directive.currentPattern()).toBe('A0 0AA');
    });

    it('keeps zip:UK as a back-compat alias of zip:GB', () => {
      expect(setup({ mask: 'zip:UK' }).directive.currentPattern()).toBe('A0 0AA');
    });
  });

  // ── Multi-pattern ───────────────────────────────────────────────────

  describe('multi-pattern', () => {
    it('should select pattern based on input length', () => {
      const { input, directive, fixture } = setup({ mask: '(00) 0000-0000|(00) 00000-0000' });
      // Type 10 digits - should use first pattern (10 slots)
      typeSequence(input, '1198765432', directive, fixture);
      expect(input.value).toBe('(11) 9876-5432');
      expect(directive.isComplete()).toBe(true);
    });
  });

  // ── Public methods ──────────────────────────────────────────────────

  describe('setValue()', () => {
    it('should programmatically set the raw value', () => {
      const { directive, fixture, input } = setup();
      directive.setValue('1234567890');
      flush(fixture);
      expect(directive.rawValue()).toBe('1234567890');
      expect(input.value).toBe('(123) 456-7890');
    });

    it('should filter out invalid characters', () => {
      const { directive, fixture } = setup();
      directive.setValue('12abc34');
      flush(fixture);
      expect(directive.rawValue()).toBe('1234');
    });
  });

  describe('clear()', () => {
    it('should clear the mask value', () => {
      const { input, directive, fixture } = setup();
      typeSequence(input, '123', directive, fixture);
      expect(directive.rawValue()).toBe('123');
      directive.clear();
      flush(fixture);
      expect(directive.rawValue()).toBe('');
      expect(input.value).toBe('(___) ___-____');
    });
  });
});

@Component({
  template: `<input cngxInput [cngxInputMask]="'000'" />`,
  imports: [CngxInput, CngxInputMask],
})
class ComposedCngxInputMaskHost {}

describe('CngxInputMask composed with cngxInput', () => {
  it('creates under a skin config and writes the config skin once', () => {
    TestBed.configureTestingModule({ providers: [provideFormField(withFieldSkin('fill'))] });
    const fixture = TestBed.createComponent(ComposedCngxInputMaskHost);
    expect(() => fixture.detectChanges()).not.toThrow();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('data-skin')).toBe('fill');
    expect(
      fixture.debugElement.query((d) => d.nativeElement === input).injector.get(CngxFieldSkinHost),
    ).toBeTruthy();
  });

  // CngxInput already hosts CngxFieldSkinHost; a second host on the same
  // element throws NG0309, so the value directive must never grow its own.
  it('does not host CngxFieldSkinHost itself', () => {
    const hostsOf = (type: unknown): unknown[] => {
      const def = (type as { ɵdir: { hostDirectives?: unknown[] | null } }).ɵdir;
      return (def.hostDirectives ?? []).map((entry) =>
        typeof entry === 'function' ? entry : (entry as { directive: unknown }).directive,
      );
    };
    expect(hostsOf(CngxInput)).toContain(CngxFieldSkinHost);
    expect(hostsOf(CngxInputMask)).not.toContain(CngxFieldSkinHost);
  });
});

describe('CngxInputMask display-shaped [(value)] write', () => {
  it('warns CNGX2022 once when [(value)] carries the display string', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const fixture = TestBed.createComponent(DisplayValueHost);
      fixture.detectChanges();
      TestBed.flushEffects();
      fixture.componentInstance.time.set('09:15');
      fixture.detectChanges();
      TestBed.flushEffects();

      const hits = warn.mock.calls.filter(([msg]) => /^CNGX2022: /.test(String(msg)));
      expect(hits).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});
