import { Component, LOCALE_ID, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CngxFormField, CngxHint } from '@cngx/forms/field';
import { createMockField } from '@cngx/forms/field/testing';
import { CngxInputMask } from '../input-mask.directive';
import { provideInputConfig, withInputAriaLabels, withPhoneDefaultRegion } from '../input-config';
import { providePhoneMetadata, type CngxPhoneMetadata } from '../phone-metadata';
import { loadAllMaskPresets, resetMaskPresetsForTesting } from '../mask-presets/registry';
import { CngxPhoneInput } from './phone-input.component';
import { CngxSelect } from '@cngx/forms/select';
import { provideLocale } from '@cngx/core/utils';
import { createPhoneCountries, type Country } from './countries';
import { provideCngxI18n, withDocumentLanguage, withPartialPack } from '@cngx/core/i18n';
import { stripBidiIsolates } from '@cngx/testing';

const CNGX_PHONE_COUNTRIES = createPhoneCountries('en-US');
const FULL_ICU = new Intl.DisplayNames('de', { type: 'region' }).of('AT') === 'Österreich';

const mobileAdapter: CngxPhoneMetadata = {
  lineType: (_region, national) => (/^1[567]/.test(national) ? 'mobile' : 'unknown'),
};

@Component({
  template: `<cngx-phone-input [(value)]="value" [(country)]="country" [disabled]="disabled" />`,
  imports: [CngxPhoneInput],
})
class Host {
  readonly phone = viewChild.required(CngxPhoneInput);
  value = '';
  country = CNGX_PHONE_COUNTRIES[0];
  disabled = false;
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  TestBed.flushEffects();
  const phone = fixture.componentInstance.phone();
  const mask = fixture.debugElement.query(By.directive(CngxInputMask)).injector.get(CngxInputMask);
  return { fixture, phone, mask };
}

const germany = CNGX_PHONE_COUNTRIES.find((c) => c.region === 'DE')!;
const usa = CNGX_PHONE_COUNTRIES.find((c) => c.region === 'US')!;

afterEach(() => {
  document.body.replaceChildren();
});

describe('CngxPhoneInput on a cold preset registry', () => {
  beforeEach(() => {
    resetMaskPresetsForTesting();
  });

  // Later files rely on tables an earlier file loaded (isolate: false).
  afterAll(async () => {
    await loadAllMaskPresets();
  });

  it('renders the region pattern on first render, not the generic fallback', () => {
    const { fixture } = setup();
    const input: HTMLInputElement = fixture.debugElement.query(
      By.directive(CngxInputMask),
    ).nativeElement;

    expect(input.value).toBe('+1 ___ ___ ____');
  });
});

describe('CngxPhoneInput', () => {
  // The date, iban and zip tables load lazily via dynamic import; prime them
  // so no test in this file depends on which file ran before it.
  beforeAll(async () => {
    await loadAllMaskPresets();
  });

  describe('dial code', () => {
    async function settle(fixture: ComponentFixture<Host>): Promise<void> {
      fixture.detectChanges();
      TestBed.flushEffects();
      await Promise.resolve();
      fixture.detectChanges();
      TestBed.flushEffects();
    }

    function numberInput(fixture: ComponentFixture<Host>): HTMLInputElement {
      return fixture.debugElement.query(By.directive(CngxInputMask)).nativeElement;
    }

    function typeDigits(fixture: ComponentFixture<Host>, chars: string): void {
      const input = numberInput(fixture);
      for (const ch of chars) {
        const pos = input.value.indexOf('_');
        const at = pos === -1 ? input.value.length : pos;
        input.setSelectionRange(at, at);
        input.dispatchEvent(
          new InputEvent('beforeinput', { inputType: 'insertText', data: ch, cancelable: true }),
        );
        fixture.detectChanges();
        TestBed.flushEffects();
      }
    }

    it('shows the dial code while the value stays empty', async () => {
      const { fixture, phone, mask } = setup(); // initial country US (+1)
      await settle(fixture);

      expect(mask.value()).toBe('1');
      expect(phone.value()).toBe('');
      expect(phone.empty()).toBe(true);
    });

    it('shows the new dial code after a country switch from an untouched field', async () => {
      const { fixture, phone, mask } = setup();
      await settle(fixture);

      phone.country.set(germany); // +49
      await settle(fixture);

      expect(mask.value()).toBe('49');
      expect(phone.value()).toBe('');
    });

    it('clears typed digits on a country switch and shows the new dial code', async () => {
      const { fixture, phone, mask } = setup();
      await settle(fixture);
      typeDigits(fixture, '2025550123');
      expect(phone.value()).toBe('12025550123');

      phone.country.set(germany);
      await settle(fixture);

      expect(mask.value()).toBe('49');
      expect(phone.value()).toBe('');
    });

    it('keeps a deleted dial code deleted, and a later digit lands in the country-code slot', async () => {
      const { fixture, phone, mask } = setup();
      await settle(fixture);
      const input = numberInput(fixture);

      const caret = input.value.indexOf('1') + 1;
      input.setSelectionRange(caret, caret);
      input.dispatchEvent(
        new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true }),
      );
      await settle(fixture);

      expect(mask.value()).toBe('');
      expect(phone.value()).toBe('');
      expect(input.value.replace(/\D/g, '')).toBe('');

      typeDigits(fixture, '7');

      expect(mask.value()).toBe('7');
      expect(phone.value()).toBe('7');
    });

    it('shows the dial code again when the value is cleared after typing', async () => {
      const { fixture, phone, mask } = setup();
      await settle(fixture);
      typeDigits(fixture, '2025550123');

      phone.value.set('');
      await settle(fixture);

      expect(mask.value()).toBe('1');
      expect(phone.value()).toBe('');
    });
  });

  it('forces the mask alternate via lineType without clearing the number', () => {
    const { fixture, phone, mask } = setup();
    // Settle the country switch first; that region change is the one legitimate
    // mask()-string change that clears. The lineType flips below must not.
    phone.country.set(germany);
    fixture.detectChanges();
    TestBed.flushEffects();
    phone.value.set('49301234567');
    fixture.detectChanges();

    phone.lineType.set('mobile');
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:DE'); // mask string stays constant
    expect(mask.forceAlternate()).toBe(1); // mobile alternate
    expect(mask.currentPattern()).toBe('+00 000 00000000');
    expect(phone.value()).toBe('49301234567'); // not cleared

    phone.lineType.set('landline');
    fixture.detectChanges();
    expect(mask.forceAlternate()).toBe(0); // landline alternate
    expect(mask.currentPattern()).toBe('+00 00 00000000');
    expect(phone.value()).toBe('49301234567'); // still not cleared
  });

  it('switches to the mobile alternate from the prefix via the strategy, digits preserved', () => {
    TestBed.configureTestingModule({ providers: [providePhoneMetadata(mobileAdapter)] });
    const { fixture, phone, mask } = setup();
    phone.country.set(germany); // +49
    fixture.detectChanges();
    TestBed.flushEffects();
    phone.value.set('49151'); // national 151 -> mobile, no length threshold
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:DE'); // string unchanged - no auto-clear
    expect(mask.forceAlternate()).toBe(1); // strategy forced the mobile alternate
    expect(mask.currentPattern()).toBe('+00 000 00000000');
    expect(phone.value()).toBe('49151'); // typed digits preserved
  });

  it('keeps the length-based pick under the default metadata strategy', () => {
    const { fixture, phone, mask } = setup();
    phone.country.set(germany);
    fixture.detectChanges();
    TestBed.flushEffects();
    phone.value.set('49151');
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:DE');
    expect(mask.forceAlternate()).toBeNull(); // 'unknown' -> no force -> length-based
  });

  it('lets an explicit lineType override the metadata strategy', () => {
    TestBed.configureTestingModule({ providers: [providePhoneMetadata(mobileAdapter)] });
    const { fixture, phone, mask } = setup();
    phone.country.set(germany);
    fixture.detectChanges();
    TestBed.flushEffects();
    phone.value.set('49151'); // the strategy would resolve mobile
    phone.lineType.set('landline'); // explicit wins
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:DE');
    expect(mask.forceAlternate()).toBe(0); // landline, overriding the strategy
    expect(mask.currentPattern()).toBe('+00 00 00000000');
  });

  it('passes national subscriber digits (dial code stripped) to the strategy', () => {
    const calls: Array<[string, string]> = [];
    const spyAdapter: CngxPhoneMetadata = {
      lineType: (region, national) => {
        calls.push([region, national]);
        return 'unknown';
      },
    };
    TestBed.configureTestingModule({ providers: [providePhoneMetadata(spyAdapter)] });
    const { fixture, phone } = setup();
    phone.country.set(germany); // +49
    phone.value.set('4915123');
    fixture.detectChanges();
    expect(calls).toContainEqual(['DE', '15123']);
  });

  it('re-targets the mask region when the country changes', () => {
    const { fixture, phone, mask } = setup();
    phone.country.set(germany);
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:DE');

    phone.country.set(usa);
    fixture.detectChanges();
    expect(mask.mask()).toBe('phone:US');
  });

  it('exposes the form-field control contract', () => {
    const { phone } = setup();
    expect(phone.empty()).toBe(true);
    phone.value.set('49123456789');
    expect(phone.empty()).toBe(false);
    expect(phone.errorState()).toBe(false);
    expect(typeof phone.id()).toBe('string');
  });

  it('syncs value bidirectionally inside cngx-form-field', () => {
    const { accessor, ref } = createMockField<string>({ name: 'phone', value: '' });

    @Component({
      template: `
        <cngx-form-field [field]="field">
          <cngx-phone-input [(value)]="value" />
        </cngx-form-field>
      `,
      imports: [CngxFormField, CngxPhoneInput],
    })
    class FieldHost {
      readonly phone = viewChild.required(CngxPhoneInput);
      readonly field = accessor;
      value = '';
    }

    const fixture = TestBed.createComponent(FieldHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.flushEffects();

    ref.value.set('49170123456');
    TestBed.flushEffects();
    expect(fixture.componentInstance.phone().value()).toBe('49170123456');

    fixture.componentInstance.phone().value.set('4915112345');
    TestBed.flushEffects();
    expect(ref.value()).toBe('4915112345');
  });

  it('is the single labelled control - the masked input carries the field id', () => {
    const { accessor } = createMockField<string>({ name: 'phone', value: '' });

    @Component({
      template: `
        <cngx-form-field [field]="field">
          <cngx-phone-input />
        </cngx-form-field>
      `,
      imports: [CngxFormField, CngxPhoneInput],
    })
    class FieldHost {
      readonly field = accessor;
    }

    const fixture = TestBed.createComponent(FieldHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.flushEffects();

    const input = fixture.nativeElement.querySelector(
      '.cngx-phone-input__number',
    ) as HTMLInputElement;
    expect(input.id).toBe('cngx-phone-input');
  });

  it('derives disabled from a disabled form field', () => {
    const { accessor } = createMockField<string>({ name: 'phone', value: '', disabled: true });

    @Component({
      template: `
        <cngx-form-field [field]="field">
          <cngx-phone-input />
        </cngx-form-field>
      `,
      imports: [CngxFormField, CngxPhoneInput],
    })
    class FieldHost {
      readonly phone = viewChild.required(CngxPhoneInput);
      readonly field = accessor;
    }

    const fixture = TestBed.createComponent(FieldHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(fixture.componentInstance.phone().disabled()).toBe(true);
  });

  it('marks aria-disabled and exposes a disabled reason', () => {
    @Component({
      template: `<cngx-phone-input [disabled]="true" disabledReason="Locked until sign-in" />`,
      imports: [CngxPhoneInput],
    })
    class DisabledHost {}

    const fixture = TestBed.createComponent(DisabledHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const group = fixture.nativeElement.querySelector('cngx-phone-input') as HTMLElement;
    expect(group.getAttribute('aria-disabled')).toBe('true');

    const reason = fixture.nativeElement.querySelector(
      '.cngx-phone-input__disabled-reason',
    ) as HTMLElement;
    const input = fixture.nativeElement.querySelector('.cngx-phone-input__number') as HTMLElement;
    expect(input.getAttribute('aria-describedby')).toContain(reason.id);
    expect(reason.textContent).toContain('Locked until sign-in');
    expect(reason.getAttribute('aria-hidden')).toBeNull();
  });

  it('omits the reason id from aria-describedby until a reason is set', () => {
    const { fixture } = setup(); // bare host: no field, no reason, not disabled
    const input = fixture.nativeElement.querySelector(
      '.cngx-phone-input__number',
    ) as HTMLInputElement;
    const reasonSpan = fixture.nativeElement.querySelector(
      '.cngx-phone-input__disabled-reason',
    ) as HTMLElement;
    // Nothing to describe -> no dangling reference at all.
    expect(input.getAttribute('aria-describedby')).toBeNull();
    // The span itself stays in the DOM; only the reference is gated.
    expect(reasonSpan).toBeTruthy();
  });

  it('does not reference the reason while enabled even when a reason is set', () => {
    @Component({
      template: `<cngx-phone-input [disabled]="false" disabledReason="Locked until sign-in" />`,
      imports: [CngxPhoneInput],
    })
    class EnabledReasonHost {}

    const fixture = TestBed.createComponent(EnabledReasonHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      '.cngx-phone-input__number',
    ) as HTMLInputElement;
    // accname 1.2 §2A reads a directly-referenced hidden span, so the id must
    // be gated on the disabled state - not merely on the reason being present.
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });

  it('keeps the field ids and omits the reason id inside a form field with no reason', () => {
    const { accessor } = createMockField<string>({ name: 'phone', value: '' });

    @Component({
      template: `
        <cngx-form-field [field]="field">
          <cngx-phone-input />
          <span cngxHint>Mobile preferred</span>
        </cngx-form-field>
      `,
      imports: [CngxFormField, CngxPhoneInput, CngxHint],
    })
    class FieldHost {
      readonly field = accessor;
    }

    const fixture = TestBed.createComponent(FieldHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.flushEffects();

    const input = fixture.nativeElement.querySelector(
      '.cngx-phone-input__number',
    ) as HTMLInputElement;
    const reasonSpan = fixture.nativeElement.querySelector(
      '.cngx-phone-input__disabled-reason',
    ) as HTMLElement;
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(describedBy.length).toBeGreaterThan(0); // the rendered field hint
    expect(describedBy).not.toContain(reasonSpan.id); // reason id gated out
  });

  it('routes the country label through the config cascade', () => {
    TestBed.configureTestingModule({
      providers: [provideInputConfig(withInputAriaLabels({ phoneCountry: 'Land' }))],
    });
    const { fixture } = setup();
    const trigger = fixture.nativeElement.querySelector(
      'cngx-select [role="combobox"]',
    ) as HTMLElement;
    expect(trigger.getAttribute('aria-label')).toBe('Land');
  });

  it('applies the configured default region when no country is bound', () => {
    TestBed.configureTestingModule({
      providers: [provideInputConfig(withPhoneDefaultRegion('DE'))],
    });

    @Component({ template: `<cngx-phone-input />`, imports: [CngxPhoneInput] })
    class BareHost {
      readonly phone = viewChild.required(CngxPhoneInput);
    }

    const fixture = TestBed.createComponent(BareHost);
    fixture.detectChanges();
    const mask = fixture.debugElement
      .query(By.directive(CngxInputMask))
      .injector.get(CngxInputMask);
    expect(mask.mask()).toBe('phone:DE');
    expect(fixture.componentInstance.phone().country().region).toBe('DE');
  });

  it('keeps the first row selectable under a configured default region', () => {
    TestBed.configureTestingModule({
      providers: [provideInputConfig(withPhoneDefaultRegion('DE'))],
    });

    @Component({ template: `<cngx-phone-input />`, imports: [CngxPhoneInput] })
    class BareHost {
      readonly phone = viewChild.required(CngxPhoneInput);
    }

    const fixture = TestBed.createComponent(BareHost);
    fixture.detectChanges();
    const select = fixture.debugElement.query(By.directive(CngxSelect))
      .componentInstance as CngxSelect<Country>;
    const phone = fixture.componentInstance.phone();
    expect(phone.country().region).toBe('DE');

    select.value.set(CNGX_PHONE_COUNTRIES[0]);
    fixture.detectChanges();
    expect(phone.country()).toBe(CNGX_PHONE_COUNTRIES[0]);
    expect(select.value()).toBe(CNGX_PHONE_COUNTRIES[0]);
    const mask = fixture.debugElement
      .query(By.directive(CngxInputMask))
      .injector.get(CngxInputMask);
    expect(mask.mask()).toBe('phone:US');
  });

  it('lets a bound country win over the configured default region', () => {
    TestBed.configureTestingModule({
      providers: [provideInputConfig(withPhoneDefaultRegion('DE'))],
    });
    const bound: Country = { region: 'US', dialCode: '+1', label: 'USA' };

    @Component({
      template: `<cngx-phone-input [(country)]="country" />`,
      imports: [CngxPhoneInput],
    })
    class BoundUsHost {
      readonly phone = viewChild.required(CngxPhoneInput);
      country = bound;
    }

    const fixture = TestBed.createComponent(BoundUsHost);
    fixture.detectChanges();
    expect(fixture.componentInstance.phone().country()).toBe(bound);
    expect(fixture.componentInstance.country).toBe(bound);
  });

  it('falls back to the first row for a bound country the list lacks', () => {
    const localized: readonly Country[] = [
      { region: 'DE', dialCode: '+49', label: 'Deutschland' },
      { region: 'AT', dialCode: '+43', label: 'Österreich' },
    ];

    @Component({
      template: `<cngx-phone-input [countries]="countries" [country]="country" />`,
      imports: [CngxPhoneInput],
    })
    class MissingHost {
      readonly countries = localized;
      readonly country: Country = { region: 'JP', dialCode: '+81', label: 'Japan' };
    }

    const fixture = TestBed.createComponent(MissingHost);
    fixture.detectChanges();
    const select = fixture.debugElement.query(By.directive(CngxSelect))
      .componentInstance as CngxSelect<Country>;
    expect(select.value()).toBe(localized[0]);
  });

  it('resolves the default region against a localized [countries] list', () => {
    TestBed.configureTestingModule({
      providers: [provideInputConfig(withPhoneDefaultRegion('AT'))],
    });

    const localized: readonly Country[] = [
      { region: 'DE', dialCode: '+49', label: 'Deutschland' },
      { region: 'AT', dialCode: '+43', label: 'Österreich' },
    ];

    @Component({
      template: `<cngx-phone-input [countries]="countries" />`,
      imports: [CngxPhoneInput],
    })
    class LocalizedHost {
      readonly countries = localized;
    }

    const fixture = TestBed.createComponent(LocalizedHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();

    const select = fixture.debugElement.query(By.directive(CngxSelect))
      .componentInstance as CngxSelect<Country>;
    expect(select.value()).toBe(localized[1]);
    const mask = fixture.debugElement
      .query(By.directive(CngxInputMask))
      .injector.get(CngxInputMask);
    expect(mask.mask()).toBe('phone:AT');
  });

  it('keeps a bound country that matches a localized row by region', () => {
    const localized: readonly Country[] = [
      { region: 'DE', dialCode: '+49', label: 'Deutschland' },
      { region: 'AT', dialCode: '+43', label: 'Österreich' },
    ];

    @Component({
      template: `<cngx-phone-input [countries]="countries" [(country)]="country" />`,
      imports: [CngxPhoneInput],
    })
    class BoundHost {
      readonly countries = localized;
      country: Country = { region: 'AT', dialCode: '+43', label: 'Austria' };
    }

    const fixture = TestBed.createComponent(BoundHost);
    fixture.detectChanges();
    const select = fixture.debugElement.query(By.directive(CngxSelect))
      .componentInstance as CngxSelect<Country>;
    expect(select.value()).toBe(localized[1]);
  });

  describe('locale-derived country names', () => {
    @Component({ template: `<cngx-phone-input />`, imports: [CngxPhoneInput] })
    class BareHost {
      readonly phone = viewChild.required(CngxPhoneInput);
    }

    function labelFor(region: string): string | undefined {
      const fixture = TestBed.createComponent(BareHost);
      fixture.detectChanges();
      const select = fixture.debugElement.query(By.directive(CngxSelect))
        .componentInstance as CngxSelect<Country>;
      const option = (select.options() ?? []).find(
        (o) => 'value' in o && (o.value as Country).region === region,
      );
      return option && 'label' in option ? stripBidiIsolates(option.label) : undefined;
    }

    it('keeps the EN labels byte-identical', () => {
      expect(CNGX_PHONE_COUNTRIES.map((c) => c.label)).toEqual([
        'United States',
        'United Kingdom',
        'Germany',
        'Austria',
        'Switzerland',
        'France',
        'Italy',
        'Spain',
        'Slovenia',
        'Croatia',
        'Poland',
        'Japan',
        'Brazil',
      ]);
      expect(CNGX_PHONE_COUNTRIES.map((c) => c.region)).toContain('UK');
      expect(labelFor('AT')).toBe('+43 Austria');
    });

    it('orders the dial code and the country name by the input section', () => {
      TestBed.configureTestingModule({
        providers: [
          provideCngxI18n(
            withPartialPack({
              locale: 'en-US',
              input: { phoneCountryOption: '{country} ({dialCode})' },
            }),
            withDocumentLanguage('off'),
          ),
        ],
      });
      expect(labelFor('AT')).toBe('Austria (+43)');
    });

    it('lets withInputAriaLabels place the dial code', () => {
      TestBed.configureTestingModule({
        providers: [
          provideInputConfig(
            withInputAriaLabels({ phoneCountryOption: (dial, country) => `${country} ${dial}` }),
          ),
        ],
      });
      expect(labelFor('AT')).toBe('Austria +43');
    });

    it('shares one list per locale', () => {
      expect(createPhoneCountries('en-US')).toBe(CNGX_PHONE_COUNTRIES);
    });

    it.runIf(FULL_ICU)('names the countries in LOCALE_ID when no CNGX_LOCALE is provided', () => {
      TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de' }] });
      expect(labelFor('AT')).toBe('+43 Österreich');
    });

    it.runIf(FULL_ICU)('names the countries in CNGX_LOCALE', () => {
      TestBed.configureTestingModule({ providers: [provideLocale('de')] });
      expect(labelFor('AT')).toBe('+43 Österreich');
    });

    it.runIf(FULL_ICU)(
      'relabels the unbound list on a locale flip and keeps the country region',
      () => {
        const locale = signal('en-US');
        TestBed.configureTestingModule({ providers: [provideLocale(locale)] });
        const fixture = TestBed.createComponent(BareHost);
        fixture.detectChanges();
        const select = fixture.debugElement.query(By.directive(CngxSelect))
          .componentInstance as CngxSelect<Country>;
        const phone = fixture.componentInstance.phone();
        const before = phone.country();
        const labelOf = (region: string) => {
          const option = (select.options() ?? []).find(
            (o) => 'value' in o && (o.value as Country).region === region,
          );
          return option && 'label' in option ? stripBidiIsolates(option.label) : undefined;
        };
        expect(labelOf('AT')).toBe('+43 Austria');

        locale.set('de');
        fixture.detectChanges();
        expect(labelOf('AT')).toBe('+43 Österreich');
        expect(phone.country()).toBe(before);
        expect(select.value()?.region).toBe(before.region);
        expect(select.value()).toBe(
          createPhoneCountries('de').find((c) => c.region === before.region),
        );
      },
    );

    it('keeps a bound [countries] list on a locale flip', () => {
      const locale = signal('en-US');
      TestBed.configureTestingModule({ providers: [provideLocale(locale)] });
      const localized: readonly Country[] = [
        { region: 'AT', dialCode: '+43', label: 'Österreich' },
      ];

      @Component({
        template: `<cngx-phone-input [countries]="countries" />`,
        imports: [CngxPhoneInput],
      })
      class ListHost {
        readonly countries = localized;
      }

      const fixture = TestBed.createComponent(ListHost);
      fixture.detectChanges();
      locale.set('de');
      fixture.detectChanges();
      const select = fixture.debugElement.query(By.directive(CngxSelect))
        .componentInstance as CngxSelect<Country>;
      expect(select.value()).toBe(localized[0]);
    });
  });
});
