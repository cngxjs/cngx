import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatRadioModule } from '@angular/material/radio';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSliderModule } from '@angular/material/slider';

import {
  CngxButtonMultiToggleGroup,
  CngxButtonToggle,
  CngxCheckbox,
  CngxRadio,
  CngxRadioGroup,
  CngxSlider,
  CngxToggle,
} from '@cngx/common/interactive';

import { injectLabSheet } from '../inject-lab-sheet';
import { LabPages } from '../lab-pages';

/**
 * Selection-control pairs of the Material bridge fidelity harness, enabled
 * and disabled: checkbox, radio, toggle vs `mat-slide-toggle`, slider and
 * button-toggle segments. Material top (`probe-mat`), cngx bottom
 * (`probe-cngx`), both under the `material-lab-controls-theme` bundle. Each
 * probe carries `data-state` (`off`, `on`, `disabled-off`, `disabled-on`) so
 * the twin spec pairs the same state on both sides. The checkbox, radio and
 * toggle rows end with an attribute host (`<label cngxCheckbox>`, a radio
 * group of `<label cngxRadio>`, `<label cngxToggle>`), marked
 * `class="probe-attr" data-host="attr"`, which the spec pins equal to the
 * element host of the same state.
 *
 * Route: `/#/material-lab/controls`.
 */
@Component({
  selector: 'app-lab-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    LabPages,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatRadioModule,
    MatSlideToggleModule,
    MatSliderModule,
    CngxButtonMultiToggleGroup,
    CngxButtonToggle,
    CngxCheckbox,
    CngxRadio,
    CngxRadioGroup,
    CngxSlider,
    CngxToggle,
  ],
  template: `
    <div class="lab mat-app-background mat-typography">
      <nav appLabPages></nav>

      <section class="lab-wide" data-pair="checkbox">
        <h3>checkbox (Material top, cngx bottom)</h3>
        <div class="lab-pair">
          <mat-checkbox class="probe-mat" data-state="off">Off</mat-checkbox>
          <mat-checkbox class="probe-mat" data-state="on" [checked]="true">On</mat-checkbox>
          <mat-checkbox class="probe-mat" data-state="disabled-off" [disabled]="true"
            >Disabled off</mat-checkbox
          >
          <mat-checkbox
            class="probe-mat"
            data-state="disabled-on"
            [checked]="true"
            [disabled]="true"
          >
            Disabled on
          </mat-checkbox>
        </div>
        <div class="lab-pair">
          <cngx-checkbox class="probe-cngx" data-state="off" [(value)]="checkboxOff"
            >Off</cngx-checkbox
          >
          <cngx-checkbox class="probe-cngx" data-state="on" [(value)]="checkboxOn"
            >On</cngx-checkbox
          >
          <cngx-checkbox class="probe-cngx" data-state="disabled-off" [disabled]="true"
            >Disabled off</cngx-checkbox
          >
          <cngx-checkbox
            class="probe-cngx"
            data-state="disabled-on"
            [value]="true"
            [disabled]="true"
          >
            Disabled on
          </cngx-checkbox>
          <label
            cngxCheckbox
            class="probe-attr"
            data-host="attr"
            data-state="off"
            [(value)]="checkboxOffAttr"
            >Off</label
          >
        </div>
      </section>

      <section class="lab-wide" data-pair="radio">
        <h3>radio (Material top, cngx bottom; enabled, then disabled with Beta selected)</h3>
        <div class="lab-pair">
          <mat-radio-group
            class="probe-mat"
            data-state="on"
            aria-label="Material enabled"
            value="b"
          >
            <mat-radio-button value="a">Alpha</mat-radio-button>
            <mat-radio-button value="b">Beta</mat-radio-button>
          </mat-radio-group>
          <mat-radio-group
            class="probe-mat"
            data-state="disabled-on"
            aria-label="Material disabled"
            value="b"
            [disabled]="true"
          >
            <mat-radio-button value="a">Alpha</mat-radio-button>
            <mat-radio-button value="b">Beta</mat-radio-button>
          </mat-radio-group>
        </div>
        <div class="lab-pair">
          <cngx-radio-group
            class="probe-cngx"
            data-state="on"
            label="cngx enabled"
            orientation="horizontal"
            [(value)]="radioValue"
          >
            <cngx-radio value="a">Alpha</cngx-radio>
            <cngx-radio value="b">Beta</cngx-radio>
          </cngx-radio-group>
          <cngx-radio-group
            class="probe-cngx"
            data-state="disabled-on"
            label="cngx disabled"
            orientation="horizontal"
            [value]="'b'"
            [disabled]="true"
          >
            <cngx-radio value="a">Alpha</cngx-radio>
            <cngx-radio value="b">Beta</cngx-radio>
          </cngx-radio-group>
          <cngx-radio-group
            class="probe-attr"
            data-host="attr"
            data-state="on"
            label="cngx attribute hosts"
            orientation="horizontal"
            [(value)]="radioValueAttr"
          >
            <label cngxRadio value="a">Alpha</label>
            <label cngxRadio value="b">Beta</label>
          </cngx-radio-group>
        </div>
      </section>

      <section class="lab-wide" data-pair="toggle">
        <h3>toggle vs mat-slide-toggle hideIcon (Material top, cngx bottom)</h3>
        <div class="lab-pair">
          <mat-slide-toggle hideIcon class="probe-mat" data-state="off">Off</mat-slide-toggle>
          <mat-slide-toggle hideIcon class="probe-mat" data-state="on" [checked]="true">On</mat-slide-toggle>
          <mat-slide-toggle hideIcon class="probe-mat" data-state="disabled-off" [disabled]="true">
            Disabled off
          </mat-slide-toggle>
          <mat-slide-toggle
            hideIcon
            class="probe-mat"
            data-state="disabled-on"
            [checked]="true"
            [disabled]="true"
          >
            Disabled on
          </mat-slide-toggle>
        </div>
        <div class="lab-pair">
          <cngx-toggle class="probe-cngx" data-state="off" [(value)]="toggleOff">Off</cngx-toggle>
          <cngx-toggle class="probe-cngx" data-state="on" [(value)]="toggleOn">On</cngx-toggle>
          <cngx-toggle class="probe-cngx" data-state="disabled-off" [disabled]="true"
            >Disabled off</cngx-toggle
          >
          <cngx-toggle class="probe-cngx" data-state="disabled-on" [value]="true" [disabled]="true">
            Disabled on
          </cngx-toggle>
          <label
            cngxToggle
            class="probe-attr"
            data-host="attr"
            data-state="off"
            [(value)]="toggleOffAttr"
            >Off</label
          >
        </div>
      </section>

      <section class="lab-wide" data-pair="slider">
        <h3>slider, disabled (Material top, cngx bottom)</h3>
        <mat-slider
          class="probe-mat lab-slider"
          data-state="disabled-on"
          min="0"
          max="100"
          [disabled]="true"
        >
          <input matSliderThumb value="40" aria-label="Material volume" />
        </mat-slider>
        <cngx-slider
          class="probe-cngx lab-slider"
          data-state="disabled-on"
          aria-label="cngx volume"
          [value]="40"
          [min]="0"
          [max]="100"
          [disabled]="true"
        />
      </section>

      <section class="lab-wide" data-pair="button-toggle">
        <h3>
          button-toggle (Material top, cngx bottom; Grid checked, List disabled checked, Table
          disabled unchecked)
        </h3>
        <div class="lab-pair">
          <mat-button-toggle-group
            class="probe-mat"
            aria-label="Material views"
            multiple
            [value]="matViews"
          >
            <mat-button-toggle data-state="on" value="grid">Grid</mat-button-toggle>
            <mat-button-toggle data-state="disabled-on" value="list" [disabled]="true"
              >List</mat-button-toggle
            >
            <mat-button-toggle data-state="disabled-off" value="table" [disabled]="true"
              >Table</mat-button-toggle
            >
          </mat-button-toggle-group>
        </div>
        <div class="lab-pair">
          <cngx-button-multi-toggle-group
            class="probe-cngx"
            label="cngx views"
            [(selectedValues)]="cngxViews"
          >
            <button type="button" cngxButtonToggle data-state="on" value="grid">Grid</button>
            <button
              type="button"
              cngxButtonToggle
              data-state="disabled-on"
              value="list"
              [disabled]="true"
            >
              List
            </button>
            <button
              type="button"
              cngxButtonToggle
              data-state="disabled-off"
              value="table"
              [disabled]="true"
            >
              Table
            </button>
          </cngx-button-multi-toggle-group>
        </div>
      </section>
    </div>
  `,
})
export class LabControls {
  protected readonly checkboxOff = signal(false);
  protected readonly checkboxOn = signal(true);
  protected readonly radioValue = signal<string | undefined>('b');
  protected readonly toggleOff = signal(false);
  protected readonly toggleOn = signal(true);
  protected readonly checkboxOffAttr = signal(false);
  protected readonly radioValueAttr = signal<string | undefined>('b');
  protected readonly toggleOffAttr = signal(false);
  protected readonly matViews = ['grid', 'list'];
  protected readonly cngxViews = signal<string[]>(['grid', 'list']);

  constructor() {
    injectLabSheet('material-lab-controls-theme');
  }
}
