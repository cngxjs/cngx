import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CNGX_STATEFUL } from '@cngx/core/utils';
import { EMPTY, of, Subject, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { CngxChipInput } from './chip-input.directive';

@Component({
  template: `
    <input
      cngxChipInput
      [existingTokens]="tokens()"
      [allowDuplicates]="allowDup()"
      [trimWhitespace]="trim()"
      [validateToken]="validator() ?? undefined"
      [errorMessageId]="errorId()"
      (tokenCreated)="onCreated($event)"
      (tokenRemoved)="removed.set(removed() + 1)"
      (validationError)="errors.set([...errors(), $event])"
    />
  `,
  imports: [CngxChipInput],
})
class Host {
  tokens = signal<readonly string[]>([]);
  allowDup = signal(false);
  trim = signal(true);
  validator = signal<((v: string) => Promise<string> | Observable<string>) | null>(null);
  errorId = signal<string | null>(null);
  removed = signal(0);
  errors = signal<unknown[]>([]);
  created = signal<string[]>([]);

  onCreated(value: string): void {
    this.created.set([...this.created(), value]);
    this.tokens.set([...this.tokens(), value]);
  }
}

function makePasteEvent(text: string): Event {
  // jsdom implements neither ClipboardEvent nor DataTransfer; build a
  // generic Event with `type: 'paste'` and attach a minimal
  // clipboardData shim with the only method the directive reads.
  const event = new Event('paste', { cancelable: true, bubbles: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: (_type: string) => text },
  });
  return event;
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const de = fixture.debugElement.query(By.directive(CngxChipInput));
  return {
    fixture,
    host: fixture.componentInstance,
    dir: de.injector.get(CngxChipInput),
    el: de.nativeElement as HTMLInputElement,
    de,
  };
}

describe('CngxChipInput', () => {
  it('emits tokenCreated on Enter and clears the input', () => {
    const { fixture, host, el } = setup();
    el.value = 'red';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();
    expect(host.created()).toEqual(['red']);
    expect(el.value).toBe('');
  });

  it('emits tokenCreated on comma separator', () => {
    const { fixture, host, el } = setup();
    el.value = 'green';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ',', cancelable: true }));
    fixture.detectChanges();
    expect(host.created()).toEqual(['green']);
  });

  it('trims whitespace by default', () => {
    const { fixture, host, el } = setup();
    el.value = '  blue  ';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(host.created()).toEqual(['blue']);
  });

  it('rejects duplicates from existingTokens when allowDuplicates is false', () => {
    const { fixture, host, el } = setup();
    host.tokens.set(['red']);
    fixture.detectChanges();
    el.value = 'red';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(host.created()).toEqual([]);
  });

  it('accepts duplicates when allowDuplicates is true', () => {
    const { fixture, host, el } = setup();
    host.tokens.set(['red']);
    host.allowDup.set(true);
    fixture.detectChanges();
    el.value = 'red';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(host.created()).toEqual(['red']);
  });

  it('emits tokenRemoved on Backspace at empty input', () => {
    const { fixture, host, el } = setup();
    el.value = '';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    fixture.detectChanges();
    expect(host.removed()).toBe(1);
  });

  it('does NOT emit tokenRemoved on Backspace when input has content', () => {
    const { fixture, host, el } = setup();
    el.value = 'partial';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    fixture.detectChanges();
    expect(host.removed()).toBe(0);
  });

  it('ignores Enter while an IME composition is active (isComposing)', () => {
    const { fixture, host, el } = setup();
    el.value = 'kan';
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.created()).toEqual([]);
    expect(el.value).toBe('kan');
  });

  it('ignores Enter with the Safari composition keyCode 229', () => {
    const { fixture, host, el } = setup();
    el.value = 'kan';
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host.created()).toEqual([]);
    expect(el.value).toBe('kan');
  });

  it('ignores Enter and Backspace on a readonly host', () => {
    const { fixture, host, el } = setup();
    el.readOnly = true;
    el.value = 'red';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    el.value = '';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    el.dispatchEvent(makePasteEvent('a, b'));
    fixture.detectChanges();
    expect(host.created()).toEqual([]);
    expect(host.removed()).toBe(0);
  });

  it('ignores Enter and Backspace on a disabled host', () => {
    const { fixture, host, el } = setup();
    el.disabled = true;
    el.value = 'red';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    el.value = '';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    el.dispatchEvent(makePasteEvent('a, b'));
    fixture.detectChanges();
    expect(host.created()).toEqual([]);
    expect(host.removed()).toBe(0);
  });

  it('a held Backspace (repeat) on an empty input removes nothing', () => {
    const { fixture, host, el } = setup();
    el.value = '';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', repeat: true }));
    fixture.detectChanges();
    expect(host.removed()).toBe(0);
  });

  it('Enter on an empty input is not prevented so a surrounding form can submit', () => {
    const { el } = setup();
    el.value = '';
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    el.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);

    const comma = new KeyboardEvent('keydown', { key: ',', cancelable: true });
    el.dispatchEvent(comma);
    expect(comma.defaultPrevented).toBe(true);
  });

  it('Enter on whitespace with trimWhitespace=false is prevented and emits the whitespace token', () => {
    const { fixture, host, el } = setup();
    host.trim.set(false);
    fixture.detectChanges();
    el.value = '  ';
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    el.dispatchEvent(enter);
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBe(true);
    expect(host.created()).toEqual(['  ']);
  });

  it('paste with multiple comma-separated tokens emits one tokenCreated per fragment', () => {
    const { fixture, host, el } = setup();
    el.dispatchEvent(makePasteEvent('red, green, blue'));
    fixture.detectChanges();
    expect(host.created()).toEqual(['red', 'green', 'blue']);
  });

  it('escapeForCharClass handles dash separator inside paste-split character class', () => {
    @Component({
      template: `<input
        cngxChipInput
        [separators]="seps"
        (tokenCreated)="created.set([...created(), $event])"
      />`,
      imports: [CngxChipInput],
    })
    class DashHost {
      seps: readonly string[] = ['-', 'Enter'];
      created = signal<string[]>([]);
    }
    const fix2 = TestBed.createComponent(DashHost);
    fix2.detectChanges();
    const el2 = fix2.debugElement.query(By.directive(CngxChipInput))
      .nativeElement as HTMLInputElement;
    el2.dispatchEvent(makePasteEvent('red-green-blue'));
    fix2.detectChanges();
    expect(fix2.componentInstance.created()).toEqual(['red', 'green', 'blue']);
  });

  it('paste with trimWhitespace=false keeps the whitespace of each fragment', () => {
    const { fixture, host, el } = setup();
    host.trim.set(false);
    fixture.detectChanges();
    el.dispatchEvent(makePasteEvent(' red, green '));
    fixture.detectChanges();
    expect(host.created()).toEqual([' red', ' green ']);
  });

  describe('custom separators', () => {
    @Component({
      template: `<input
        cngxChipInput
        [separators]="seps()"
        (tokenCreated)="created.set([...created(), $event])"
      />`,
      imports: [CngxChipInput],
    })
    class SeparatorHost {
      seps = signal<readonly string[]>([',', 'Enter']);
      created = signal<string[]>([]);
    }

    function setupSeparators(seps: readonly string[]) {
      const fix = TestBed.createComponent(SeparatorHost);
      fix.componentInstance.seps.set(seps);
      fix.detectChanges();
      const input = fix.debugElement.query(By.directive(CngxChipInput))
        .nativeElement as HTMLInputElement;
      return { fix, input };
    }

    function press(input: HTMLInputElement, value: string, key: string): KeyboardEvent {
      input.value = value;
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      input.dispatchEvent(event);
      return event;
    }

    it('";" and "Tab" create and are prevented, "," and "Enter" neither', () => {
      const { fix, input } = setupSeparators([';', 'Tab']);

      const semicolon = press(input, 'red', ';');
      const tab = press(input, 'green', 'Tab');
      expect(semicolon.defaultPrevented).toBe(true);
      expect(tab.defaultPrevented).toBe(true);
      expect(fix.componentInstance.created()).toEqual(['red', 'green']);

      const comma = press(input, 'blue', ',');
      const enter = press(input, 'blue', 'Enter');
      fix.detectChanges();
      expect(comma.defaultPrevented).toBe(false);
      expect(enter.defaultPrevented).toBe(false);
      expect(fix.componentInstance.created()).toEqual(['red', 'green']);
    });

    it.each([
      { seps: ['^', ','], text: 'a^b,c', tokens: ['a', 'b', 'c'] },
      { seps: [']'], text: 'a]b', tokens: ['a', 'b'] },
      { seps: ['\\'], text: 'a\\b', tokens: ['a', 'b'] },
    ])('paste splits on the escaped separators $seps', ({ seps, text, tokens }) => {
      const { fix, input } = setupSeparators(seps);
      input.dispatchEvent(makePasteEvent(text));
      fix.detectChanges();
      expect(fix.componentInstance.created()).toEqual(tokens);
    });
  });

  it('provides CNGX_STATEFUL via useExisting (validation slot is auto-discoverable)', () => {
    const { dir, de } = setup();
    expect(de.injector.get(CNGX_STATEFUL)).toBe(dir);
  });

  it('aria-busy and aria-invalid reflect state.status() reactively', () => {
    const { fixture, host, el, dir } = setup();
    expect(el.getAttribute('aria-busy')).toBeNull();
    expect(el.getAttribute('aria-invalid')).toBeNull();

    host.validator.set(() => new Promise<string>(() => undefined /* never resolves */));
    fixture.detectChanges();

    el.value = 'in-flight';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(el.getAttribute('aria-busy')).toBe('true');
    expect(dir.state.status()).toBe('pending');
  });

  it('validation success path: state goes pending -> success and tokenCreated emits the accepted value', async () => {
    const { fixture, host, el, dir } = setup();
    host.validator.set(async (v) => v.toUpperCase());
    fixture.detectChanges();
    el.value = 'green';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dir.state.status()).toBe('success');
    expect(host.created()).toEqual(['GREEN']);
  });

  it('validation error path: state goes pending -> error and validationError emits', async () => {
    const { fixture, host, el, dir } = setup();
    const failure = new Error('rejected');
    host.validator.set(() => Promise.reject(failure));
    fixture.detectChanges();
    el.value = 'bad';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dir.state.status()).toBe('error');
    expect(host.errors()).toEqual([failure]);
    expect(host.created()).toEqual([]);
  });

  it('Observable validator: emits the first value and unsubscribes', async () => {
    const subj = new Subject<string>();
    const { fixture, host, el, dir } = setup();
    host.validator.set(() => subj);
    fixture.detectChanges();
    el.value = 'obs';
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(dir.state.status()).toBe('pending');
    subj.next('OBSERVED');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.created()).toEqual(['OBSERVED']);
    expect(subj.observed).toBe(false);
  });

  describe('batch validation (text kept until settle)', () => {
    function deferred(): {
      validate: (v: string) => Promise<string>;
      calls: string[];
      resolve: (index: number, value: string) => void;
      reject: (index: number, err: unknown) => void;
    } {
      const calls: string[] = [];
      const handles: { resolve: (v: string) => void; reject: (e: unknown) => void }[] = [];
      return {
        calls,
        validate: (v: string) => {
          calls.push(v);
          return new Promise<string>((resolve, reject) => handles.push({ resolve, reject }));
        },
        resolve: (index, value) => handles[index].resolve(value),
        reject: (index, err) => handles[index].reject(err),
      };
    }

    async function flush(fixture: { detectChanges(): void }): Promise<void> {
      await Promise.resolve();
      await Promise.resolve();
      fixture.detectChanges();
    }

    function enter(el: HTMLInputElement, value?: string): KeyboardEvent {
      if (value !== undefined) {
        el.value = value;
      }
      const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      el.dispatchEvent(event);
      return event;
    }

    function type(el: HTMLInputElement, value: string): void {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    it('keeps the text while pending; Enter while pending is prevented and starts no second validation', () => {
      const { fixture, host, el } = setup();
      const v = deferred();
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'abc');
      fixture.detectChanges();
      expect(el.value).toBe('abc');

      const second = enter(el);
      fixture.detectChanges();
      expect(second.defaultPrevented).toBe(true);
      expect(v.calls).toEqual(['abc']);
      expect(host.created()).toEqual([]);
    });

    it('success clears the input and emits', async () => {
      const { fixture, host, el, dir } = setup();
      const v = deferred();
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'abc');
      v.resolve(0, 'abc');
      await flush(fixture);
      expect(el.value).toBe('');
      expect(host.created()).toEqual(['abc']);
      expect(dir.state.status()).toBe('success');
    });

    it('rejection keeps the text and sets aria-invalid; the next input event resets to idle', async () => {
      const { fixture, host, el, dir } = setup();
      const v = deferred();
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'ab');
      v.reject(0, new Error('too short'));
      await flush(fixture);
      expect(el.value).toBe('ab');
      expect(el.getAttribute('aria-invalid')).toBe('true');

      type(el, 'abc');
      fixture.detectChanges();
      expect(el.getAttribute('aria-invalid')).toBeNull();
      expect(dir.state.status()).toBe('idle');
      expect(dir.state.error()).toBeUndefined();
    });

    it('retrying Enter after a rejection without typing clears the stale error', async () => {
      const { fixture, host, el, dir } = setup();
      const v = deferred();
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'ab');
      v.reject(0, new Error('flaky'));
      await flush(fixture);
      expect(dir.state.error()).toBeInstanceOf(Error);

      enter(el);
      fixture.detectChanges();
      expect(dir.state.status()).toBe('pending');
      expect(dir.state.error()).toBeUndefined();
      v.resolve(1, 'ab');
      await flush(fixture);
      expect(dir.state.status()).toBe('success');
      expect(dir.state.error()).toBeUndefined();
      expect(host.created()).toEqual(['ab']);
    });

    it('typing while pending cancels the batch: a late resolve emits nothing', async () => {
      const { fixture, host, el, dir } = setup();
      const v = deferred();
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'abc');
      type(el, 'abcd');
      expect(dir.state.status()).toBe('idle');
      v.resolve(0, 'abc');
      await flush(fixture);
      expect(host.created()).toEqual([]);
      expect(dir.state.status()).toBe('idle');
      expect(el.value).toBe('abcd');
    });

    it('paste "red, red" without a validator emits once, twice with allowDuplicates', () => {
      const { fixture, host, el } = setup();
      el.dispatchEvent(makePasteEvent('red, red'));
      fixture.detectChanges();
      expect(host.created()).toEqual(['red']);

      host.tokens.set([]);
      host.created.set([]);
      host.allowDup.set(true);
      fixture.detectChanges();
      el.dispatchEvent(makePasteEvent('red, red'));
      fixture.detectChanges();
      expect(host.created()).toEqual(['red', 'red']);
    });

    it('submitting an existing duplicate with a validator clears the input and never enters pending', () => {
      const { fixture, host, el, dir } = setup();
      const v = deferred();
      host.tokens.set(['red']);
      host.validator.set(v.validate);
      fixture.detectChanges();
      enter(el, 'red');
      fixture.detectChanges();
      expect(el.value).toBe('');
      expect(dir.state.status()).toBe('idle');
      expect(v.calls).toEqual([]);
    });

    it('paste with a min-3 validator emits the valid fragments and writes the rejected one back', async () => {
      const { fixture, host, el, dir } = setup();
      host.validator.set((v) =>
        v.length < 3 ? Promise.reject(new Error('too short')) : Promise.resolve(v),
      );
      fixture.detectChanges();
      el.dispatchEvent(makePasteEvent('ab, typescript, xyz'));
      await flush(fixture);
      expect(host.created()).toEqual(['typescript', 'xyz']);
      expect(el.value).toBe('ab');
      expect(dir.state.status()).toBe('error');
      expect(host.errors()).toHaveLength(1);
    });

    it('a validated value already in existingTokens emits nothing and settles to idle', async () => {
      const { fixture, host, el, dir } = setup();
      host.tokens.set(['typescript']);
      host.validator.set((v) => Promise.resolve(v.toLowerCase()));
      fixture.detectChanges();
      enter(el, 'TypeScript');
      await flush(fixture);
      expect(host.created()).toEqual([]);
      expect(dir.state.status()).toBe('idle');
      expect(el.value).toBe('');
    });

    it('two fragments resolving to the same value emit once', async () => {
      const { fixture, host, el } = setup();
      host.validator.set((v) => Promise.resolve(v.toLowerCase()));
      fixture.detectChanges();
      el.dispatchEvent(makePasteEvent('Red, RED'));
      await flush(fixture);
      expect(host.created()).toEqual(['red']);
    });

    it('paste "red," emits red', () => {
      const { fixture, host, el } = setup();
      el.dispatchEvent(makePasteEvent('red,'));
      fixture.detectChanges();
      expect(host.created()).toEqual(['red']);
      expect(el.value).toBe('');
    });

    it('Enter on "red," emits red', () => {
      const { fixture, host, el } = setup();
      enter(el, 'red,');
      fixture.detectChanges();
      expect(host.created()).toEqual(['red']);
    });

    it('[separators]="[\'Enter\']" commits without throwing', () => {
      @Component({
        template: `<input
          cngxChipInput
          [separators]="['Enter']"
          (tokenCreated)="created.set([...created(), $event])"
        />`,
        imports: [CngxChipInput],
      })
      class EnterOnlyHost {
        created = signal<string[]>([]);
      }
      const fix2 = TestBed.createComponent(EnterOnlyHost);
      fix2.detectChanges();
      const el2 = fix2.debugElement.query(By.directive(CngxChipInput))
        .nativeElement as HTMLInputElement;
      expect(() => enter(el2, 'a,b')).not.toThrow();
      expect(fix2.componentInstance.created()).toEqual(['a,b']);
    });

    it('paste with a separator splices at the caret and keeps the typed prefix', () => {
      const { fixture, host, el } = setup();
      el.value = 'pre';
      el.setSelectionRange(3, 3);
      el.dispatchEvent(makePasteEvent('fix, next'));
      fixture.detectChanges();
      expect(host.created()).toEqual(['prefix', 'next']);
    });

    it('a validator switched to undefined while pending drops the result (resolve and reject)', async () => {
      for (const outcome of ['resolve', 'reject'] as const) {
        TestBed.resetTestingModule();
        const { fixture, host, el, dir } = setup();
        const v = deferred();
        host.validator.set(v.validate);
        fixture.detectChanges();
        enter(el, 'abc');
        host.validator.set(null);
        fixture.detectChanges();
        if (outcome === 'resolve') {
          v.resolve(0, 'abc');
        } else {
          v.reject(0, new Error('late'));
        }
        await flush(fixture);
        expect(host.created()).toEqual([]);
        expect(host.errors()).toEqual([]);
        expect(dir.state.status()).toBe('idle');
        expect(dir.state.error()).toBeUndefined();
        expect(el.value).toBe('abc');
      }
    });

    it('destroy while pending: no emission, no NG0953, Observable unsubscribed', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const subj = new Subject<string>();
      const { fixture, host, el } = setup();
      host.validator.set(() => subj);
      fixture.detectChanges();
      enter(el, 'abc');
      expect(subj.observed).toBe(true);
      fixture.destroy();
      expect(subj.observed).toBe(false);
      subj.next('abc');
      await Promise.resolve();
      expect(host.created()).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it('a separator paste that leaves no fragment clears a stale error', async () => {
      const { fixture, host, el, dir } = setup();
      host.validator.set(() => Promise.reject(new Error('too short')));
      fixture.detectChanges();
      enter(el, 'ab');
      await flush(fixture);
      expect(dir.state.status()).toBe('error');

      el.setSelectionRange(0, el.value.length);
      el.dispatchEvent(makePasteEvent(' , '));
      fixture.detectChanges();
      expect(el.value).toBe('');
      expect(dir.state.status()).toBe('idle');
      expect(dir.state.error()).toBeUndefined();
      expect(el.getAttribute('aria-invalid')).toBeNull();
    });

    it('a synchronous commit after the validator is removed clears a stale error', async () => {
      const { fixture, host, el, dir } = setup();
      host.validator.set(() => Promise.reject(new Error('too short')));
      fixture.detectChanges();
      enter(el, 'ab');
      await flush(fixture);
      expect(dir.state.status()).toBe('error');

      host.validator.set(null);
      fixture.detectChanges();
      enter(el);
      fixture.detectChanges();
      expect(host.created()).toEqual(['ab']);
      expect(dir.state.status()).toBe('idle');
      expect(dir.state.error()).toBeUndefined();
      expect(el.getAttribute('aria-invalid')).toBeNull();
    });

    it('a validator that throws synchronously ends in error', () => {
      const { fixture, host, el, dir } = setup();
      const failure = new Error('sync');
      host.validator.set(() => {
        throw failure;
      });
      fixture.detectChanges();
      enter(el, 'abc');
      fixture.detectChanges();
      expect(dir.state.status()).toBe('error');
      expect(host.errors()).toEqual([failure]);
      expect(el.value).toBe('abc');
    });

    it('an empty Observable rejects with EmptyError', () => {
      const { fixture, host, el, dir } = setup();
      host.validator.set(() => EMPTY);
      fixture.detectChanges();
      enter(el, 'abc');
      fixture.detectChanges();
      expect(dir.state.status()).toBe('error');
      expect(host.errors()).toHaveLength(1);
    });

    it('a tokenCreated handler sees the settled status and the cleared input', () => {
      const { fixture, host, el, dir } = setup();
      host.validator.set((v) => of(v));
      fixture.detectChanges();
      const seen: { status: string; value: string }[] = [];
      const sub = dir.tokenCreated.subscribe(() =>
        seen.push({ status: dir.state.status(), value: el.value }),
      );
      enter(el, 'abc');
      sub.unsubscribe();
      expect(seen).toEqual([{ status: 'success', value: '' }]);
    });
  });

  describe('aria-errormessage', () => {
    function enter(el: HTMLInputElement, value: string): void {
      el.value = value;
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    }

    it('references the message only while the status is error', async () => {
      const { fixture, host, el } = setup();
      let settle!: { resolve: (v: string) => void; reject: (e: unknown) => void };
      host.errorId.set('tag-error');
      host.validator.set(
        () => new Promise<string>((resolve, reject) => (settle = { resolve, reject })),
      );
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBeNull();

      enter(el, 'abc');
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBeNull();
      settle.resolve('abc');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBeNull();

      enter(el, 'ab');
      settle.reject(new Error('too short'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBe('tag-error');

      el.value = 'abc';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBeNull();
    });

    it('stays absent after a rejection when no id or an empty id is bound', async () => {
      const { fixture, host, el } = setup();
      host.validator.set(() => Promise.reject(new Error('no')));
      fixture.detectChanges();
      enter(el, 'ab');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.getAttribute('aria-invalid')).toBe('true');
      expect(el.getAttribute('aria-errormessage')).toBeNull();

      host.errorId.set('');
      fixture.detectChanges();
      expect(el.getAttribute('aria-errormessage')).toBeNull();
    });
  });
});
