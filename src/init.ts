import { createLiquidGlass } from './core.js';
import {
  createLiquidButton,
  createLiquidSwitch,
  createLiquidSlider,
  createLiquidCursor,
  createLiquidInput,
  createLiquidTextarea,
  createLiquidSelect,
  createLiquidCheckbox,
  createLiquidRadio,
  createLiquidFileUpload,
  createLiquidDatePicker,
  createLiquidDial,
  createLiquidProgress,
} from './components.js';
import { createLiquidCard, createLiquidDialog, createLiquidNavbar } from './layout.js';
import type {
  LiquidDialogOptions,
  LiquidNavbarOptions,
  AnyHandle,
  InitOptions,
  LiquidGlassHandle,
  LiquidGlassOptions,
  LiquidButtonOptions,
  LiquidSwitchOptions,
  LiquidSliderOptions,
  LiquidCursorOptions,
  LiquidInputOptions,
  LiquidTextareaOptions,
  LiquidSelectOptions,
  LiquidCheckboxOptions,
  LiquidRadioOptions,
  LiquidFileUploadOptions,
  LiquidDatePickerOptions,
  LiquidDialOptions,
  LiquidProgressOptions,
} from './types.js';

const DONE = '_lgInit';

/**
 * @param numericRange  true for components whose value/min/max are numbers (slider, dial,
 *                      progress). Everywhere else they are kept verbatim, so text such as
 *                      "2025 Main St" and ISO dates survive.
 */
function parseDataset(ds: DOMStringMap, numericRange: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const str = (k: string) => {
    if (ds[k] != null) out[k] = ds[k];
  };
  const num = (k: string) => {
    const n = parseFloat(ds[k] ?? '');
    if (!Number.isNaN(n)) out[k] = n;
  };
  const bool = (k: string) => {
    if (ds[k] != null) out[k] = ds[k] !== 'false';
  };

  str('label');
  str('placeholder');
  str('type');
  str('profile');
  str('filterMode');
  str('accept');
  str('backdrop');
  str('renderer');
  num('dispersion');
  str('name');
  str('id');
  str('ariaLabel');
  str('autocomplete');
  const range = numericRange ? num : str;
  range('min');
  range('max');
  range('value');
  bool('checked');
  bool('multiple');
  bool('disabled');
  bool('required');
  bool('sticky');
  bool('closeOnBackdrop');
  num('step');
  num('rows');
  num('size');
  num('bezelWidth');
  num('glassThickness');
  num('refractiveIndex');
  num('blur');
  num('saturation');
  num('specularSlope');

  return out;
}

/**
 * Scan the document (or a sub-tree) for `data-liquid-*` attributes and apply
 * the appropriate factory to each matched element.
 *
 * @example
 * ```html
 * <button data-liquid-button  data-label="Subscribe"></button>
 * <div    data-liquid-switch  data-checked="true"></div>
 * <div    data-liquid-slider  data-min="0" data-max="100" data-value="50"></div>
 * <div    data-liquid-glass   data-bezel-width="24"></div>
 * <div    data-liquid-cursor></div>
 * <div    data-liquid-input   data-placeholder="Search…"></div>
 * <div    data-liquid-datepicker data-placeholder="Pick a date" data-min="2025-01-01"></div>
 * <div    data-liquid-radio></div>
 * <div    data-liquid-file-upload data-accept="image/*" data-multiple="true"></div>
 * <div    data-liquid-dial    data-value="0"></div>
 * <div    data-liquid-progress data-value="40"></div>
 * ```
 * ```ts
 * import { init } from '@avenra/liquid-glass';
 * const handles = init();
 * ```
 */
export function init(options: InitOptions = {}): AnyHandle[] {
  const root = options.root ?? document;
  const handles: AnyHandle[] = [];

  function apply<T extends HTMLElement>(
    selector: string,
    factory: (el: T, opts: Record<string, unknown>) => AnyHandle,
    numericRange = false,
  ) {
    root.querySelectorAll<T>(selector).forEach((el) => {
      if ((el as unknown as Record<string, unknown>)[DONE]) return;
      (el as unknown as Record<string, unknown>)[DONE] = true;
      try {
        const opts = parseDataset(el.dataset, numericRange);
        const handle = factory(el, opts);
        (el as unknown as Record<string, unknown>)._liquidGlassHandle = handle;
        handles.push(handle);
        // Let a later init() pick the element up again once it has been destroyed.
        (handle as LiquidGlassHandle).on('destroy', () => {
          delete (el as unknown as Record<string, unknown>)[DONE];
          delete (el as unknown as Record<string, unknown>)._liquidGlassHandle;
        });
      } catch (e) {
        console.warn('[liquid-glass] init failed on element:', el, e);
      }
    });
  }

  apply('[data-liquid-button]', (el, opts) => createLiquidButton(el, opts as LiquidButtonOptions));
  apply('[data-liquid-switch]', (el, opts) => createLiquidSwitch(el, opts as LiquidSwitchOptions));
  apply(
    '[data-liquid-slider]',
    (el, opts) => createLiquidSlider(el, opts as LiquidSliderOptions),
    true,
  );
  apply('[data-liquid-cursor]', (el, opts) => createLiquidCursor(el, opts as LiquidCursorOptions));
  apply('[data-liquid-input]', (el, opts) => createLiquidInput(el, opts as LiquidInputOptions));
  apply('[data-liquid-textarea]', (el, opts) =>
    createLiquidTextarea(el, opts as LiquidTextareaOptions),
  );
  apply('[data-liquid-select]', (el, opts) => createLiquidSelect(el, opts as LiquidSelectOptions));
  apply('[data-liquid-checkbox]', (el, opts) =>
    createLiquidCheckbox(el, opts as LiquidCheckboxOptions),
  );
  apply('[data-liquid-radio]', (el, opts) => createLiquidRadio(el, opts as LiquidRadioOptions));
  apply('[data-liquid-file-upload]', (el, opts) =>
    createLiquidFileUpload(el, opts as LiquidFileUploadOptions),
  );
  apply('[data-liquid-datepicker]', (el, opts) =>
    createLiquidDatePicker(el, opts as LiquidDatePickerOptions),
  );
  apply('[data-liquid-dial]', (el, opts) => createLiquidDial(el, opts as LiquidDialOptions), true);
  apply(
    '[data-liquid-progress]',
    (el, opts) => createLiquidProgress(el, opts as LiquidProgressOptions),
    true,
  );
  apply('[data-liquid-card]', (el, opts) => createLiquidCard(el, opts as LiquidGlassOptions));
  apply('[data-liquid-dialog]', (el, opts) => createLiquidDialog(el, opts as LiquidDialogOptions));
  apply('[data-liquid-navbar]', (el, opts) => createLiquidNavbar(el, opts as LiquidNavbarOptions));
  apply('[data-liquid-glass]', (el, opts) => createLiquidGlass(el, opts as LiquidGlassOptions));

  return handles;
}
