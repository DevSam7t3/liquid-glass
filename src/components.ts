import { EventEmitter } from './emitter.js';
import { createLiquidGlass, resolveEl } from './core.js';
import { Spring } from './spring.js';
import { createAnimator, type Animator } from './animate.js';
import { ControlHandle, createFormProxy, markDisabled, onFormReset, setAttrs } from './control.js';
import { nextFilterId } from './filter.js';
import type {
  LiquidButtonHandle,
  LiquidButtonEventMap,
  LiquidButtonOptions,
  LiquidSwitchHandle,
  LiquidSwitchEventMap,
  LiquidSwitchOptions,
  LiquidSliderHandle,
  LiquidSliderEventMap,
  LiquidSliderOptions,
  LiquidCursorHandle,
  LiquidCursorEventMap,
  LiquidCursorOptions,
  LiquidInputHandle,
  LiquidInputEventMap,
  LiquidInputOptions,
  LiquidTextareaHandle,
  LiquidTextareaEventMap,
  LiquidTextareaOptions,
  LiquidSelectHandle,
  LiquidSelectEventMap,
  LiquidSelectOptions,
  LiquidSelectOption,
  LiquidCheckboxHandle,
  LiquidCheckboxEventMap,
  LiquidCheckboxOptions,
  LiquidRadioHandle,
  LiquidRadioEventMap,
  LiquidRadioOptions,
  LiquidRadioOption,
  LiquidFileUploadHandle,
  LiquidFileUploadEventMap,
  LiquidFileUploadOptions,
  LiquidDatePickerHandle,
  LiquidDatePickerEventMap,
  LiquidDatePickerOptions,
  LiquidDialHandle,
  LiquidDialEventMap,
  LiquidDialOptions,
  LiquidTooltipHandle,
  LiquidTooltipEventMap,
  LiquidTooltipOptions,
  LiquidProgressHandle,
  LiquidProgressEventMap,
  LiquidProgressOptions,
  LiquidGlassHandle,
} from './types.js';

/** @internal — internal glass methods not on the public LiquidGlassHandle interface */
interface GlassInternals {
  _setScale(s: number): void;
  _getMaxDisp(): number;
}
type InternalGlass = LiquidGlassHandle & GlassInternals;

// ─── Native field helpers ────────────────────────────────────────────────────

/**
 * Name a wrapped native field. A label on the host element moves to the field, because
 * the field is what gets focus.
 */
function labelField(
  host: Element,
  field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  opts: { id?: string; name?: string; required: boolean; ariaLabel?: string; placeholder: string },
): () => void {
  if (opts.id) field.id = opts.id;
  if (opts.name) field.name = opts.name;
  field.required = opts.required;
  const labelledBy = host.getAttribute('aria-labelledby');
  const hostLabel = host.getAttribute('aria-label');
  const label = opts.ariaLabel ?? hostLabel;
  if (label) field.setAttribute('aria-label', label);
  else if (labelledBy) field.setAttribute('aria-labelledby', labelledBy);
  // With an id, a <label for> names the field, and aria-label would override it.
  else if (!opts.id && opts.placeholder) field.setAttribute('aria-label', opts.placeholder);
  host.removeAttribute('aria-label');
  host.removeAttribute('aria-labelledby');
  return () => {
    if (hostLabel !== null) host.setAttribute('aria-label', hostLabel);
    if (labelledBy !== null) host.setAttribute('aria-labelledby', labelledBy);
  };
}

/** Set the text without moving the caret while the user is typing in the field. */
function setFieldValue(field: HTMLInputElement | HTMLTextAreaElement, v: string): void {
  if (field.value === v) return;
  // Null for types without a text selection, such as email and number.
  const caret = document.activeElement === field ? field.selectionStart : null;
  const wasAtEnd = caret === field.value.length;
  field.value = v;
  if (caret !== null && !wasAtEnd) field.setSelectionRange(caret, caret);
}

/** Same rules as `<input accept>`, which browsers do not apply to dropped files. */
function matchesAccept(file: File, accept: string): boolean {
  const rules = accept
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const type = file.type.toLowerCase();
  return rules.some((r) => {
    if (r.startsWith('.')) return file.name.toLowerCase().endsWith(r);
    return r.endsWith('/*') ? type.startsWith(r.slice(0, -1)) : type === r;
  });
}

// ─── DOM event-listener tracker (auto-cleanup) ───────────────────────────────

/** @internal */
export function makeCleanupTracker() {
  const teardowns: Array<() => void> = [];
  function add(
    target: EventTarget,
    event: string,
    fn: EventListenerOrEventListenerObject,
    opts?: AddEventListenerOptions,
  ) {
    target.addEventListener(event, fn, opts);
    teardowns.push(() => target.removeEventListener(event, fn, opts));
  }
  return { add, runAll: () => teardowns.forEach((fn) => fn()) };
}

/** Number of decimal places in a number, including exponent notation (1e-7 → 7). */
function decimalsOf(n: number): number {
  const [mantissa, exponent] = String(n).toLowerCase().split('e');
  const fraction = mantissa.split('.')[1]?.length ?? 0;
  return Math.max(0, fraction - Number(exponent ?? 0));
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Button
// ─────────────────────────────────────────────────────────────────────────────

class LiquidButtonHandleImpl
  extends ControlHandle<LiquidButtonEventMap>
  implements LiquidButtonHandle
{
  readonly element: Element;
  private readonly _labelSpan: HTMLSpanElement;
  private readonly _cleanup: () => void;

  constructor(element: Element, labelSpan: HTMLSpanElement, cleanup: () => void) {
    super();
    this.element = element;
    this._labelSpan = labelSpan;
    this._cleanup = cleanup;
  }

  setLabel(text: string): this {
    this._labelSpan.textContent = text;
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

export function createLiquidButton(
  target: string | Element,
  options: LiquidButtonOptions = {},
): LiquidButtonHandle {
  const el = resolveEl(target);
  const { label, disabled = false, ariaLabel, ...glassOpts } = options;

  el.classList.add('lg-button');
  if (!el.hasAttribute('type') && el.tagName === 'BUTTON') el.setAttribute('type', 'button');

  // Anything that is not natively a button needs the role, focus and keys added.
  const native = /^(BUTTON|A|INPUT|SUMMARY)$/.test(el.tagName);
  const restoreAttrs = setAttrs(el, {
    'aria-label': ariaLabel,
    role: native ? null : 'button',
    tabindex: native ? null : (el.getAttribute('tabindex') ?? '0'),
  });

  let labelSpan = el.querySelector<HTMLSpanElement>('.lg-button-text');
  const ownsLabel = !labelSpan;
  if (!labelSpan) {
    labelSpan = document.createElement('span');
    labelSpan.className = 'lg-button-text';
    el.appendChild(labelSpan);
  }
  if (label != null) labelSpan.textContent = label;

  const glass = createLiquidGlass(el, {
    bezelWidth: 26,
    glassThickness: 120,
    refractiveIndex: 2.0,
    blur: 0.8,
    saturation: 1.2,
    specularSlope: 0.8,
    ...glassOpts,
  }) as InternalGlass;

  const sp = {
    sc: new Spring(1, 400, 20),
    sd: new Spring(8, 400, 20),
    rs: new Spring(0.8, 300, 20),
  };
  let hover = false,
    pressed = false;

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sc.setTarget(pressed ? 0.9 : hover ? 1.05 : 1);
    sp.sd.setTarget(pressed ? 2 : hover ? 16 : 8);
    sp.rs.setTarget(pressed ? 1.5 : hover ? 1.2 : 0.8);

    const sc = sp.sc.update(dt),
      sd = sp.sd.update(dt),
      rs = sp.rs.update(dt);
    (el as HTMLElement).style.transform = `scale(${sc})`;
    glass._setScale(glass._getMaxDisp() * rs);

    const inner = el.querySelector<HTMLElement>('.lg-inner');
    if (inner)
      inner.style.boxShadow =
        `0 ${sd}px ${sd * 3}px rgba(0,0,0,.4),` +
        `inset 0 2px 4px rgba(255,255,255,.2),` +
        `inset 0 -2px 6px rgba(0,0,0,.4),` +
        `inset 0 0 12px rgba(255,255,255,.1),` +
        `inset 0 0 0 1px var(--lg-border)`;
  });
  const kick = anim.kick;

  const ev = makeCleanupTracker();

  const handle = new LiquidButtonHandleImpl(el, labelSpan, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    if (ownsLabel) labelSpan?.remove();
    el.classList.remove('lg-button', 'lg-disabled');
    restoreAttrs();
    (el as HTMLElement).style.transform = '';
  });

  ev.add(el, 'click', (e) => {
    if (handle.disabled) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    handle._emit('click', e as MouseEvent);
  });
  if (!native) {
    ev.add(el, 'keydown', (e) => {
      const { key } = e as KeyboardEvent;
      if (key !== 'Enter' && key !== ' ') return;
      e.preventDefault();
      (el as HTMLElement).click();
    });
  }
  ev.add(el, 'mouseenter', (e) => {
    hover = true;
    handle._emit('mouseenter', e as MouseEvent);
    kick();
  });
  ev.add(el, 'mouseleave', (e) => {
    hover = false;
    pressed = false;
    handle._emit('mouseleave', e as MouseEvent);
    kick();
  });
  ev.add(el, 'mousedown', (e) => {
    pressed = true;
    handle._emit('mousedown', e as MouseEvent);
    kick();
  });
  ev.add(el, 'mouseup', (e) => {
    pressed = false;
    handle._emit('mouseup', e as MouseEvent);
    kick();
  });
  ev.add(
    el,
    'touchstart',
    () => {
      pressed = true;
      kick();
    },
    { passive: true },
  );
  const releaseTouch = () => {
    pressed = false;
    kick();
  };
  ev.add(el, 'touchend', releaseTouch);
  ev.add(el, 'touchcancel', releaseTouch);

  handle._bindDisabled(
    (v) => {
      if ('disabled' in el) (el as HTMLButtonElement).disabled = v;
      markDisabled(el, native ? null : el, v);
      hover = pressed = false;
      kick();
    },
    disabled || !!(el as HTMLButtonElement).disabled,
  );

  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Switch
// ─────────────────────────────────────────────────────────────────────────────

class LiquidSwitchHandleImpl
  extends ControlHandle<LiquidSwitchEventMap>
  implements LiquidSwitchHandle
{
  readonly element: Element;
  private _state: { chk: boolean };
  private readonly _setChecked: (v: boolean, emit: boolean) => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    state: { chk: boolean },
    setChecked: (v: boolean, emit: boolean) => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._state = state;
    this._setChecked = setChecked;
    this._cleanup = cleanup;
  }

  get checked(): boolean {
    return this._state.chk;
  }
  set checked(v: boolean) {
    this._setChecked(!!v, false);
  }

  toggle(): this {
    this._setChecked(!this._state.chk, true);
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

export function createLiquidSwitch(
  target: string | Element,
  options: LiquidSwitchOptions = {},
): LiquidSwitchHandle {
  const el = resolveEl(target);
  const {
    checked: initialChecked = false,
    name,
    value: formValue = 'on',
    required,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-switch');
  const restoreAttrs = setAttrs(el, {
    role: 'switch',
    tabindex: '0',
    'aria-checked': String(!!initialChecked),
    'aria-label': ariaLabel,
  });

  const TW = 160,
    TH = 67,
    W = 146,
    H = 92,
    R = 46,
    BW = 19;
  const SR = 0.65,
    SA = 0.9;
  const ro = ((1 - SR) * W) / 2;
  const tr = TW - TH - (W - H) * SR;

  const track = document.createElement('div');
  track.className = 'lg-switch-track';
  const thumb = document.createElement('div');
  thumb.className = 'lg-switch-thumb';
  track.appendChild(thumb);
  el.appendChild(track);

  const glass = createLiquidGlass(thumb, {
    width: W,
    height: H,
    radius: R,
    bezelWidth: BW,
    glassThickness: 47,
    refractiveIndex: 1.5,
    blur: 0.2,
    saturation: 6,
    specularSlope: 0.5,
    filterMode: 'composite',
    ...glassOpts,
    backdrop: null, // The thumb sits on the track, which a backdrop would hide.
  }) as InternalGlass;

  const state = { chk: !!initialChecked, pd: false, ix: 0, xr: initialChecked ? 1 : 0 };
  const sp = {
    xr: new Spring(state.chk ? 1 : 0, 1000, 80),
    sc: new Spring(SR, 2000, 80),
    bo: new Spring(1, 2000, 80),
    tc: new Spring(state.chk ? 1 : 0, 1000, 80),
    sr: new Spring(0.4, 100, 10),
  };

  const anim = createAnimator(Object.values(sp), (dt) => {
    if (!state.pd) sp.xr.setTarget(state.chk ? 1 : 0);
    sp.sc.setTarget(state.pd ? SA : SR);
    sp.bo.setTarget(state.pd ? 0.1 : 1);
    sp.sr.setTarget(state.pd ? 0.9 : 0.4);
    sp.tc.setTarget(state.pd ? (state.xr > 0.5 ? 1 : 0) : state.chk ? 1 : 0);

    const xr = sp.xr.update(dt),
      sc = sp.sc.update(dt),
      bo = sp.bo.update(dt),
      tc = sp.tc.update(dt);

    (thumb as HTMLElement).style.left = -ro + (TH - H * SR) / 2 + xr * tr + 'px';
    (thumb as HTMLElement).style.transform = `translateY(-50%) scale(${sc})`;
    (thumb as HTMLElement).style.backgroundColor = `rgba(255,255,255,${bo})`;
    (thumb as HTMLElement).style.boxShadow = state.pd
      ? '0 4px 22px rgba(0,0,0,.1),inset 2px 7px 24px rgba(0,0,0,.09)'
      : '0 10px 30px rgba(0,0,0,.5)';

    const r2 = Math.round(255 + (139 - 255) * tc);
    const g2 = Math.round(255 + (92 - 255) * tc);
    const b2 = Math.round(255 + (246 - 255) * tc);
    track.style.backgroundColor = `rgba(${r2},${g2},${b2},${0.05 + 0.45 * tc})`;

    glass._setScale(glass._getMaxDisp() * sp.sr.update(dt));
  });
  const kick = anim.kick;

  function setChecked(v: boolean, emit: boolean) {
    state.chk = v;
    el.setAttribute('aria-checked', String(v));
    proxy?.sync(formValue, v);
    if (emit) handle._emit('change', { checked: state.chk, element: el });
    kick();
  }

  const proxy = createFormProxy({
    host: el,
    type: 'checkbox',
    name,
    required,
    focus: () => (el as HTMLElement).focus(),
    onReset: () => setChecked(!!initialChecked, false),
  });
  proxy?.sync(formValue, state.chk);

  const ev = makeCleanupTracker();

  const handle = new LiquidSwitchHandleImpl(el, state, setChecked, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    track.remove();
    proxy?.destroy();
    el.classList.remove('lg-switch', 'lg-disabled');
    restoreAttrs();
  });

  ev.add(thumb, 'mousedown', (e: Event) => {
    state.pd = true;
    state.ix = (e as MouseEvent).clientX;
    state.xr = state.chk ? 1 : 0;
    kick();
  });
  ev.add(
    thumb,
    'touchstart',
    (e: Event) => {
      e.preventDefault();
      state.pd = true;
      state.ix = (e as TouchEvent).touches[0].clientX;
      state.xr = state.chk ? 1 : 0;
      kick();
    },
    { passive: false },
  );
  ev.add(window, 'mousemove', (e: Event) => {
    if (!state.pd) return;
    const cx = (e as MouseEvent).clientX;
    const rv = (state.chk ? 1 : 0) + (cx - state.ix) / tr;
    state.xr =
      Math.min(1, Math.max(0, rv)) +
      ((rv < 0 ? 1 : -1) * (rv < 0 ? -rv : rv > 1 ? rv - 1 : 0)) / 22;
    sp.xr.setTarget(state.xr);
    kick();
  });
  ev.add(
    window,
    'touchmove',
    (e: Event) => {
      if (!state.pd) return;
      e.preventDefault();
      const cx = (e as TouchEvent).touches[0].clientX;
      const rv = (state.chk ? 1 : 0) + (cx - state.ix) / tr;
      state.xr =
        Math.min(1, Math.max(0, rv)) +
        ((rv < 0 ? 1 : -1) * (rv < 0 ? -rv : rv > 1 ? rv - 1 : 0)) / 22;
      sp.xr.setTarget(state.xr);
      kick();
    },
    { passive: false },
  );
  ev.add(window, 'mouseup', (e: Event) => {
    if (!state.pd) return;
    state.pd = false;
    const cx = (e as MouseEvent).clientX;
    const next = Math.abs(cx - state.ix) < 4 ? !state.chk : state.xr > 0.5;
    if (next !== state.chk) setChecked(next, true);
    else kick();
  });
  ev.add(window, 'touchend', (e: Event) => {
    if (!state.pd) return;
    state.pd = false;
    const cx = (e as TouchEvent).changedTouches[0].clientX;
    const next = Math.abs(cx - state.ix) < 4 ? !state.chk : state.xr > 0.5;
    if (next !== state.chk) setChecked(next, true);
    else kick();
  });
  ev.add(track, 'click', (e: Event) => {
    if (e.target === track) setChecked(!state.chk, true);
  });

  ev.add(el, 'keydown', (e: Event) => {
    const { key } = e as KeyboardEvent;
    if (handle.disabled || (key !== ' ' && key !== 'Enter')) return;
    e.preventDefault();
    setChecked(!state.chk, true);
  });

  handle._bindDisabled((v) => {
    markDisabled(el, el, v);
    proxy?.setDisabled(v);
    state.pd = false;
    kick();
  }, disabled);

  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Slider
// ─────────────────────────────────────────────────────────────────────────────

class LiquidSliderHandleImpl
  extends ControlHandle<LiquidSliderEventMap>
  implements LiquidSliderHandle
{
  readonly element: Element;
  private _current: number;
  private readonly _setVal: (v: number) => void;
  private readonly _cleanup: () => void;

  constructor(element: Element, initial: number, setVal: (v: number) => void, cleanup: () => void) {
    super();
    this.element = element;
    this._current = initial;
    this._setVal = setVal;
    this._cleanup = cleanup;
  }

  get value(): number {
    return this._current;
  }
  set value(v: number) {
    this._setVal(v);
  }
  /** @internal */ _updateCurrent(v: number) {
    this._current = v;
  }

  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

export function createLiquidSlider(
  target: string | Element,
  options: LiquidSliderOptions = {},
): LiquidSliderHandle {
  const el = resolveEl(target);
  const {
    min = 0,
    max = 100,
    value: initial = 50,
    step = 1,
    name,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  const TW = 330,
    W = 90,
    H = 60,
    R = 30,
    BW = 16;
  const SR = 0.6;

  el.classList.add('lg-slider');

  const track = document.createElement('div');
  track.className = 'lg-slider-track';
  const fill = document.createElement('div');
  fill.className = 'lg-slider-fill';
  track.appendChild(fill);
  const thumb = document.createElement('div');
  thumb.className = 'lg-slider-thumb';
  el.appendChild(track);
  el.appendChild(thumb);

  const glass = createLiquidGlass(thumb, {
    width: W,
    height: H,
    radius: R,
    bezelWidth: BW,
    glassThickness: 80,
    refractiveIndex: 1.45,
    blur: 0,
    saturation: 7,
    specularSlope: 0.4,
    filterMode: 'composite',
    ...glassOpts,
    backdrop: null, // The thumb sits on the track, which a backdrop would hide.
  }) as InternalGlass;

  // Rounding to the precision of step/min removes float noise (0.1 * 3 → 0.3, not 0.30000000000000004).
  const precision = Math.min(100, Math.max(decimalsOf(step), decimalsOf(min)));
  function clampStep(v: number): number {
    const stepped = Number((Math.round((v - min) / step) * step + min).toFixed(precision));
    return Math.min(max, Math.max(min, stepped));
  }

  let current = clampStep(initial);
  let dragging = false;
  const sp = {
    sc: new Spring(SR, 2000, 80),
    bo: new Spring(1, 2000, 80),
    sr: new Spring(0.4, 100, 10),
  };

  function layout() {
    const pct = max > min ? (current - min) / (max - min) : 0;
    el.setAttribute('aria-valuenow', String(current));
    proxy?.sync(String(current));
    fill.style.width = pct * 100 + '%';
    (thumb as HTMLElement).style.left = (W * SR) / 2 + pct * (TW - W * SR) - W / 2 + 'px';
  }

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sc.setTarget(dragging ? 1.0 : SR);
    sp.bo.setTarget(dragging ? 0.1 : 1);
    sp.sr.setTarget(dragging ? 0.9 : 0.4);

    const sc = sp.sc.update(dt),
      bo = sp.bo.update(dt);
    (thumb as HTMLElement).style.transform = `scale(${sc})`;
    (thumb as HTMLElement).style.backgroundColor = `rgba(255,255,255,${bo})`;
    glass._setScale(glass._getMaxDisp() * sp.sr.update(dt));
  });
  const kick = anim.kick;

  function fromClientX(clientX: number) {
    const rect = track.getBoundingClientRect();
    const halfW = (W * SR) / 2;
    const pct = Math.min(1, Math.max(0, (clientX - rect.left - halfW) / (TW - W * SR)));
    moveTo(min + pct * (max - min));
  }

  /** User-driven change. Returns whether the value moved. */
  function moveTo(v: number): boolean {
    const next = clampStep(v);
    if (next === current) return false;
    current = next;
    handle._updateCurrent(current);
    layout();
    handle._emit('input', { value: current, element: el });
    return true;
  }

  const restoreAttrs = setAttrs(el, {
    role: 'slider',
    tabindex: '0',
    'aria-valuemin': String(min),
    'aria-valuemax': String(max),
    'aria-valuenow': String(current),
    'aria-label': ariaLabel,
  });
  const proxy = createFormProxy({
    host: el,
    type: 'text',
    name,
    focus: () => (el as HTMLElement).focus(),
    onReset: () => {
      handle.value = initial;
    },
  });

  const ev = makeCleanupTracker();

  const handle = new LiquidSliderHandleImpl(
    el,
    current,
    (v) => {
      current = clampStep(v);
      (handle as LiquidSliderHandleImpl)._updateCurrent(current);
      layout();
    },
    () => {
      anim.stop();
      glass.destroy();
      ev.runAll();
      track.remove();
      thumb.remove();
      proxy?.destroy();
      el.classList.remove('lg-slider', 'lg-disabled');
      restoreAttrs();
    },
  );

  ev.add(thumb, 'pointerdown', (e: Event) => {
    e.preventDefault();
    (el as HTMLElement).focus({ preventScroll: true });
    dragging = true;
    (thumb as HTMLElement).setPointerCapture((e as PointerEvent).pointerId);
    kick();
  });
  ev.add(track, 'pointerdown', (e: Event) => {
    const pe = e as PointerEvent;
    if (pe.button !== 0) return;
    pe.preventDefault();
    (el as HTMLElement).focus({ preventScroll: true });
    dragging = true;
    fromClientX(pe.clientX);
    kick();
  });
  ev.add(window, 'pointermove', (e: Event) => {
    if (dragging) fromClientX((e as PointerEvent).clientX);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    handle._emit('change', { value: current, element: el });
    kick();
  };
  ev.add(window, 'pointerup', endDrag);
  ev.add(window, 'pointercancel', endDrag);

  ev.add(el, 'keydown', (e: Event) => {
    if (handle.disabled) return;
    const page = Math.max(step, (max - min) / 10);
    const targets: Record<string, number> = {
      ArrowRight: current + step,
      ArrowUp: current + step,
      ArrowLeft: current - step,
      ArrowDown: current - step,
      PageUp: current + page,
      PageDown: current - page,
      Home: min,
      End: max,
    };
    const target = targets[(e as KeyboardEvent).key];
    if (target === undefined) return;
    e.preventDefault();
    if (moveTo(target)) handle._emit('change', { value: current, element: el });
  });

  handle._bindDisabled((v) => {
    markDisabled(el, el, v);
    proxy?.setDisabled(v);
    dragging = false;
    kick();
  }, disabled);

  layout();
  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Cursor
// ─────────────────────────────────────────────────────────────────────────────

class LiquidCursorHandleImpl
  extends EventEmitter<LiquidCursorEventMap>
  implements LiquidCursorHandle
{
  readonly element: Element;
  private readonly _cleanup: () => void;
  constructor(element: Element, cleanup: () => void) {
    super();
    this.element = element;
    this._cleanup = cleanup;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/** Elements the cursor orb grows over. */
const CURSOR_HOVER_SELECTOR =
  'a[href],button,input,select,textarea,label,summary,[role="button"],[tabindex]:not([tabindex="-1"])';

/**
 * Glass orb that follows the mouse inside a container.
 * @param container  Element to track mouse events on.
 */
export function createLiquidCursor(
  container: string | Element,
  options: LiquidCursorOptions = {},
): LiquidCursorHandle {
  const cont = resolveEl(container);
  const { size = 90, ...glassOpts } = options;

  if (getComputedStyle(cont).position === 'static')
    (cont as HTMLElement).style.position = 'relative';
  (cont as HTMLElement).style.cursor = 'none';

  const cursor = document.createElement('div');
  cursor.className = 'lg-cursor';
  (cursor as HTMLElement).style.width = size + 'px';
  (cursor as HTMLElement).style.height = size + 'px';
  cont.appendChild(cursor);

  const glass = createLiquidGlass(cursor, {
    width: size,
    height: size,
    radius: size / 2,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.45,
    blur: 0.5,
    saturation: 1.4,
    specularSlope: 0.8,
    ...glassOpts,
  }) as InternalGlass;

  const sp = {
    x: new Spring(0, 400, 25),
    y: new Spring(0, 400, 25),
    sc: new Spring(1, 350, 20),
  };
  let mx = 0,
    my = 0,
    inside = false,
    pressed = false,
    hovering = false;

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.x.setTarget(mx);
    sp.y.setTarget(my);
    sp.sc.setTarget(pressed ? 0.7 : hovering ? 1.6 : 1.0);
    const cx = sp.x.update(dt),
      cy = sp.y.update(dt),
      cs = sp.sc.update(dt);
    const ox = cx - size / 2,
      oy = cy - size / 2;
    (cursor as HTMLElement).style.transform = `translate(${ox}px,${oy}px) scale(${cs})`;
    glass._setScale(glass._getMaxDisp() * cs);
  });
  const kick = anim.kick;

  const ev = makeCleanupTracker();
  ev.add(cont, 'mousemove', (e: Event) => {
    const r = cont.getBoundingClientRect();
    // The orb is positioned from the padding box, so leave out the container's border.
    mx = (e as MouseEvent).clientX - r.left - cont.clientLeft;
    my = (e as MouseEvent).clientY - r.top - cont.clientTop;
    if (!inside) {
      inside = true;
      cursor.classList.add('lg-cursor-visible');
      sp.x.value = mx;
      sp.y.value = my;
    }
    kick();
  });
  ev.add(cont, 'mouseleave', () => {
    inside = false;
    hovering = false;
    pressed = false;
    cursor.classList.remove('lg-cursor-visible');
  });
  ev.add(cont, 'mousedown', () => {
    pressed = true;
    kick();
  });
  ev.add(cont, 'mouseup', () => {
    pressed = false;
    kick();
  });
  ev.add(cont, 'mouseover', (e: Event) => {
    const hit = (e.target as Element).closest(CURSOR_HOVER_SELECTOR);
    // Ignore matches at or above the container, otherwise the orb would never shrink back.
    hovering = !!hit && hit !== cont && cont.contains(hit);
    kick();
  });

  return new LiquidCursorHandleImpl(cursor, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    cursor.remove();
    (cont as HTMLElement).style.cursor = '';
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Input
// ─────────────────────────────────────────────────────────────────────────────

class LiquidInputHandleImpl
  extends ControlHandle<LiquidInputEventMap>
  implements LiquidInputHandle
{
  readonly element: Element;
  private readonly _input: HTMLInputElement;
  private readonly _cleanup: () => void;
  constructor(element: Element, input: HTMLInputElement, cleanup: () => void) {
    super();
    this.element = element;
    this._input = input;
    this._cleanup = cleanup;
  }
  get value(): string {
    return this._input.value;
  }
  set value(v: string) {
    setFieldValue(this._input, v);
  }
  focus(): this {
    this._input.focus();
    return this;
  }
  blur(): this {
    this._input.blur();
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped text input with micro-vibration on typing.
 */
export function createLiquidInput(
  target: string | Element,
  options: LiquidInputOptions = {},
): LiquidInputHandle {
  const el = resolveEl(target);
  const {
    placeholder = '',
    value: initVal = '',
    type = 'text',
    autocomplete,
    id,
    name,
    required = false,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-input-wrapper');

  const glass = createLiquidGlass(el, {
    width: 340,
    height: 60,
    radius: 30,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.5,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.7,
    ...glassOpts,
  }) as InternalGlass;

  const input = document.createElement('input');
  input.type = type;
  input.className = 'lg-input-field';
  input.placeholder = placeholder;
  input.defaultValue = initVal;
  if (autocomplete) input.autocomplete = autocomplete as AutoFill;
  const restoreAttrs = labelField(el, input, { id, name, required, ariaLabel, placeholder });
  el.appendChild(input);

  const sp = { sc: new Spring(1, 400, 20), sx: new Spring(1, 400, 25), sy: new Spring(1, 400, 25) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sx.setTarget(1);
    sp.sy.setTarget(1);
    const s = sp.sc.update(dt),
      sx = sp.sx.update(dt),
      sy = sp.sy.update(dt);
    (el as HTMLElement).style.transform = `scale(${s * sx}, ${s * sy})`;
    glass._setScale(glass._getMaxDisp() * s);
  });
  const kick = anim.kick;

  const handle = new LiquidInputHandleImpl(el, input, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    input.remove();
    el.classList.remove('lg-input-wrapper', 'lg-disabled');
    restoreAttrs();
    (el as HTMLElement).style.transform = '';
  });

  const ev = makeCleanupTracker();
  ev.add(input, 'focus', (e) => {
    sp.sc.setTarget(1.05);
    kick();
    handle._emit('focus', e as FocusEvent);
  });
  ev.add(input, 'blur', (e) => {
    sp.sc.setTarget(1.0);
    kick();
    handle._emit('blur', e as FocusEvent);
  });
  ev.add(input, 'input', () => {
    sp.sx.velocity += 1.5;
    sp.sy.velocity -= 0.8;
    kick();
    handle._emit('input', { value: input.value, element: el });
  });

  handle._bindDisabled((v) => {
    input.disabled = v;
    el.classList.toggle('lg-disabled', v);
  }, disabled);

  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Dial
// ─────────────────────────────────────────────────────────────────────────────

class LiquidDialHandleImpl extends ControlHandle<LiquidDialEventMap> implements LiquidDialHandle {
  readonly element: Element;
  private _angle: number;
  private readonly _setAngle: (v: number) => void;
  private readonly _cleanup: () => void;
  constructor(
    element: Element,
    initial: number,
    setAngle: (v: number) => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._angle = initial;
    this._setAngle = setAngle;
    this._cleanup = cleanup;
  }
  get angle(): number {
    return this._angle;
  }
  set angle(v: number) {
    this._setAngle(v);
  }
  /** @internal */ _syncAngle(v: number) {
    this._angle = v;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Rotary knob — drag to spin, fires 'change' with the new angle.
 */
export function createLiquidDial(
  target: string | Element,
  options: LiquidDialOptions = {},
): LiquidDialHandle {
  const el = resolveEl(target);
  const { value: initAngle = 0, name, disabled = false, ariaLabel, ...glassOpts } = options;

  el.classList.add('lg-dial');

  const knob = document.createElement('div');
  knob.className = 'lg-dial-knob';
  // Only the rotor turns. Rotating the knob would rotate the glass layer too, and
  // Chromium stops rendering SVG backdrop filters on rotated elements.
  const rotor = document.createElement('div');
  rotor.className = 'lg-dial-rotor';
  const indicator = document.createElement('div');
  indicator.className = 'lg-dial-indicator';
  rotor.appendChild(indicator);
  knob.appendChild(rotor);
  el.appendChild(knob);

  const glass = createLiquidGlass(knob, {
    width: 140,
    height: 140,
    radius: 70,
    bezelWidth: 20,
    glassThickness: 80,
    refractiveIndex: 1.8,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.9,
    ...glassOpts,
  }) as InternalGlass;

  let currentAngle = initAngle,
    lastRaw = 0,
    dragging = false;
  const sp = { angle: new Spring(initAngle, 400, 30), scale: new Spring(1, 400, 20) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.scale.setTarget(dragging ? 1.05 : 1);
    const a = sp.angle.update(dt),
      sc = sp.scale.update(dt);
    knob.style.transform = `scale(${sc})`;
    rotor.style.transform = `rotate(${a}deg)`;
    glass._setScale(glass._getMaxDisp() * sc);
  });
  const kick = anim.kick;

  const restoreAttrs = setAttrs(el, {
    role: 'slider',
    tabindex: '0',
    'aria-valuemin': '0',
    'aria-valuemax': '360',
    'aria-valuenow': '0',
    'aria-valuetext': '',
    'aria-label': ariaLabel,
  });
  const proxy = createFormProxy({
    host: el,
    type: 'text',
    name,
    focus: () => (el as HTMLElement).focus(),
    onReset: () => {
      handle.angle = initAngle;
    },
  });

  function setAngle(v: number, emit: boolean) {
    currentAngle = v;
    sp.angle.setTarget(v);
    handle._syncAngle(v);
    announce();
    if (emit) handle._emit('change', { angle: v, element: el });
    kick();
  }

  /** The angle is unbounded (it counts turns), so assistive tech gets it within one turn. */
  function announce() {
    const shown = Math.round(((currentAngle % 360) + 360) % 360);
    el.setAttribute('aria-valuenow', String(shown));
    el.setAttribute('aria-valuetext', `${shown}°`);
    proxy?.sync(String(currentAngle));
  }

  function angleFrom(e: PointerEvent) {
    const r = el.getBoundingClientRect();
    return (
      Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) *
      (180 / Math.PI)
    );
  }

  const handle = new LiquidDialHandleImpl(
    el,
    initAngle,
    (v) => setAngle(v, false),
    () => {
      anim.stop();
      glass.destroy();
      ev.runAll();
      knob.remove();
      proxy?.destroy();
      el.classList.remove('lg-dial', 'lg-disabled');
      restoreAttrs();
    },
  );

  const ev = makeCleanupTracker();
  ev.add(knob, 'pointerdown', (e: Event) => {
    dragging = true;
    (knob as HTMLElement).setPointerCapture((e as PointerEvent).pointerId);
    lastRaw = angleFrom(e as PointerEvent);
    kick();
  });
  ev.add(knob, 'pointermove', (e: Event) => {
    if (!dragging) return;
    const raw = angleFrom(e as PointerEvent);
    let delta = raw - lastRaw;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastRaw = raw;
    setAngle(currentAngle + delta, true);
  });
  const endDrag = () => {
    dragging = false;
    kick();
  };
  ev.add(knob, 'pointerup', endDrag);
  ev.add(knob, 'pointercancel', endDrag);

  ev.add(el, 'keydown', (e: Event) => {
    if (handle.disabled) return;
    const steps: Record<string, number> = {
      ArrowRight: 5,
      ArrowUp: 5,
      ArrowLeft: -5,
      ArrowDown: -5,
      PageUp: 45,
      PageDown: -45,
    };
    const { key } = e as KeyboardEvent;
    if (key !== 'Home' && !(key in steps)) return;
    e.preventDefault();
    setAngle(key === 'Home' ? 0 : currentAngle + steps[key], true);
  });

  handle._bindDisabled((v) => {
    markDisabled(el, el, v);
    proxy?.setDisabled(v);
    dragging = false;
    kick();
  }, disabled);

  announce();
  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Tooltip
// ─────────────────────────────────────────────────────────────────────────────

class LiquidTooltipHandleImpl
  extends EventEmitter<LiquidTooltipEventMap>
  implements LiquidTooltipHandle
{
  readonly element: Element;
  private readonly _textEl: HTMLElement;
  private readonly _cleanup: () => void;
  private readonly _show: () => void;
  private readonly _hide: () => void;
  constructor(
    element: Element,
    textEl: HTMLElement,
    show: () => void,
    hide: () => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._textEl = textEl;
    this._show = show;
    this._hide = hide;
    this._cleanup = cleanup;
  }
  show(): this {
    this._show();
    return this;
  }
  hide(): this {
    this._hide();
    return this;
  }
  toggle(): this {
    return this;
  } // state tracked in closure
  setText(text: string): this {
    this._textEl.textContent = text;
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass pill that springs into view above a trigger element on hover.
 */
export function createLiquidTooltip(
  target: string | Element,
  options: LiquidTooltipOptions,
): LiquidTooltipHandle {
  const el = resolveEl(target);
  const trigger = resolveEl(options.trigger);
  const { text = '', ...glassOpts } = options;

  const id = el.id || nextFilterId('lg-tooltip');
  const restoreAttrs = setAttrs(el, { id, role: 'tooltip' });
  const describedBy = trigger.getAttribute('aria-describedby');
  const restoreTrigger = setAttrs(trigger, {
    'aria-describedby': describedBy ? `${describedBy} ${id}` : id,
  });

  el.classList.add('lg-tooltip');
  const style = (el as HTMLElement).style;
  const originalStyle = {
    position: style.position,
    bottom: style.bottom,
    left: style.left,
    transformOrigin: style.transformOrigin,
    transform: style.transform,
    opacity: style.opacity,
  };
  const ownsText = !el.querySelector('.lg-tooltip-text');
  (el as HTMLElement).style.cssText +=
    ';position:absolute;bottom:calc(100% + 14px);left:50%;transform-origin:bottom center;';

  const textEl =
    el.querySelector<HTMLElement>('.lg-tooltip-text') ||
    (() => {
      const t = document.createElement('span');
      t.className = 'lg-tooltip-text';
      el.appendChild(t);
      return t;
    })();
  textEl.textContent = text;

  const glass = createLiquidGlass(el, {
    width: 140,
    height: 46,
    radius: 23,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.6,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.8,
    ...glassOpts,
  }) as InternalGlass;

  let visible = false;
  const sp = { sc: new Spring(0.5, 400, 25), y: new Spring(20, 400, 25) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    const sc = sp.sc.update(dt),
      y = sp.y.update(dt);
    (el as HTMLElement).style.transform = `translateX(-50%) translateY(${y}px) scale(${sc})`;
    (el as HTMLElement).style.opacity = String(Math.max(0, (sc - 0.5) * 2));
    glass._setScale(glass._getMaxDisp() * sc);
  });
  const kick = anim.kick;

  function doShow() {
    sp.sc.setTarget(1);
    sp.y.setTarget(0);
    visible = true;
    kick();
    handle._emit('show');
  }
  function doHide() {
    sp.sc.setTarget(0.5);
    sp.y.setTarget(20);
    visible = false;
    kick();
    handle._emit('hide');
  }

  const handle = new LiquidTooltipHandleImpl(el, textEl, doShow, doHide, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    if (ownsText) textEl.remove();
    el.classList.remove('lg-tooltip');
    restoreAttrs();
    restoreTrigger();
    Object.assign(style, originalStyle);
  });
  (handle as LiquidTooltipHandleImpl).toggle = function () {
    if (visible) {
      doHide();
    } else {
      doShow();
    }
    return this;
  };

  const ev = makeCleanupTracker();
  ev.add(trigger, 'mouseenter', doShow as EventListener);
  ev.add(trigger, 'mouseleave', doHide as EventListener);
  ev.add(trigger, 'focus', doShow as EventListener);
  ev.add(trigger, 'blur', doHide as EventListener);
  ev.add(document, 'keydown', (e: Event) => {
    if (visible && (e as KeyboardEvent).key === 'Escape') doHide();
  });

  // Start hidden
  (el as HTMLElement).style.opacity = '0';
  (el as HTMLElement).style.transform = 'translateX(-50%) translateY(20px) scale(0.5)';

  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Textarea
// ─────────────────────────────────────────────────────────────────────────────

class LiquidTextareaHandleImpl
  extends ControlHandle<LiquidTextareaEventMap>
  implements LiquidTextareaHandle
{
  readonly element: Element;
  private readonly _ta: HTMLTextAreaElement;
  private readonly _autoResize: () => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    ta: HTMLTextAreaElement,
    autoResize: () => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._ta = ta;
    this._autoResize = autoResize;
    this._cleanup = cleanup;
  }

  get value(): string {
    return this._ta.value;
  }
  set value(v: string) {
    setFieldValue(this._ta, v);
    this._autoResize();
  }
  focus(): this {
    this._ta.focus();
    return this;
  }
  blur(): this {
    this._ta.blur();
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped multi-line textarea with auto-resize and micro-vibration on typing.
 *
 * Uses the CSS grid replication trick: a hidden ::after ghost mirrors the textarea
 * content via data-replicated-value, driving the wrapper's height purely through CSS.
 * No scrollHeight measurement — works in all browsers regardless of positioning context.
 */
export function createLiquidTextarea(
  target: string | Element,
  options: LiquidTextareaOptions = {},
): LiquidTextareaHandle {
  const el = resolveEl(target);
  const {
    placeholder = '',
    value: initVal = '',
    rows = 4,
    id,
    name,
    required = false,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-textarea-wrapper');

  const minH = rows * 24 + 32;
  // min-height ensures the wrapper is never smaller than the requested row count,
  // even when the ghost ::after has less content.
  (el as HTMLElement).style.minHeight = minH + 'px';

  // Sync initial value to the ghost before appending the textarea so glass reads
  // the correct el.clientHeight on first measurement.
  (el as HTMLElement).dataset.replicatedValue = initVal;

  const ta = document.createElement('textarea');
  ta.className = 'lg-textarea-field';
  ta.placeholder = placeholder;
  ta.defaultValue = initVal;
  const restoreAttrs = labelField(el, ta, { id, name, required, ariaLabel, placeholder });
  ta.rows = rows;
  el.appendChild(ta);

  // No explicit height — glass auto-detects from el.clientHeight (driven by CSS grid).
  const glass = createLiquidGlass(el, {
    width: 340,
    radius: 16,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.5,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.7,
    ...glassOpts,
  }) as InternalGlass;

  const sp = { sc: new Spring(1, 400, 20), sx: new Spring(1, 400, 25), sy: new Spring(1, 400, 25) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sx.setTarget(1);
    sp.sy.setTarget(1);
    const s = sp.sc.update(dt),
      sx = sp.sx.update(dt),
      sy = sp.sy.update(dt);
    (el as HTMLElement).style.transform = `scale(${s * sx}, ${s * sy})`;
    glass._setScale(glass._getMaxDisp() * s);
  });
  const kick = anim.kick;

  function autoResize() {
    // Reset ta to intrinsic height so scrollHeight measures true content, not
    // a previously-set value (scrollHeight >= clientHeight, so stale heights
    // would prevent the textarea from ever shrinking back down).
    ta.style.height = 'auto';
    // Reading scrollHeight forces a synchronous reflow with height:auto applied,
    // giving us the true content height even when content exceeds the rows attribute.
    const newH = Math.max(minH, ta.scrollHeight);
    // Grow the textarea so the user can see all typed content without scrolling.
    ta.style.height = newH + 'px';
    // Give el an explicit definite height so the absolutely-positioned glass layers
    // (.lg-inner, .lg-clone with inset:0) know how tall the containing block is.
    (el as HTMLElement).style.height = newH + 'px';
    // Keep ghost in sync (drives CSS grid as a fallback measurement aid).
    (el as HTMLElement).dataset.replicatedValue = ta.value;
  }

  const handle = new LiquidTextareaHandleImpl(el, ta, autoResize, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    offReset();
    ta.remove();
    el.classList.remove('lg-textarea-wrapper', 'lg-disabled');
    restoreAttrs();
    (el as HTMLElement).style.transform = '';
    (el as HTMLElement).style.minHeight = '';
    (el as HTMLElement).style.height = '';
    delete (el as HTMLElement).dataset.replicatedValue;
  });

  const offReset = onFormReset(ta, autoResize);
  const ev = makeCleanupTracker();
  // Commit the initial height so glass layers have a definite containing-block height.
  autoResize();

  ev.add(ta, 'focus', (e) => {
    sp.sc.setTarget(1.02);
    kick();
    handle._emit('focus', e as FocusEvent);
  });
  ev.add(ta, 'blur', (e) => {
    sp.sc.setTarget(1.0);
    kick();
    handle._emit('blur', e as FocusEvent);
    handle._emit('change', { value: ta.value, element: el });
  });
  ev.add(ta, 'input', () => {
    sp.sx.velocity += 1.0;
    sp.sy.velocity -= 0.5;
    kick();
    autoResize();
    handle._emit('input', { value: ta.value, element: el });
  });

  handle._bindDisabled((v) => {
    ta.disabled = v;
    el.classList.toggle('lg-disabled', v);
  }, disabled);

  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Select
// ─────────────────────────────────────────────────────────────────────────────

class LiquidSelectHandleImpl
  extends ControlHandle<LiquidSelectEventMap>
  implements LiquidSelectHandle
{
  readonly element: Element;
  private _value: string;
  private readonly _native: HTMLSelectElement;
  private readonly _labelEl: HTMLElement;
  private readonly _placeholder: string;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    native: HTMLSelectElement,
    labelEl: HTMLElement,
    placeholder: string,
    initial: string,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._native = native;
    this._labelEl = labelEl;
    this._placeholder = placeholder;
    this._value = initial;
    this._cleanup = cleanup;
  }

  get value(): string {
    return this._value;
  }
  set value(v: string) {
    this._value = v;
    this._native.value = v;
    this._syncLabel();
  }

  private _syncLabel() {
    const opt = Array.from(this._native.options).find((o) => o.value === this._value);
    if (opt && this._value !== '') {
      this._labelEl.textContent = opt.text;
      this._labelEl.classList.remove('lg-select-placeholder');
    } else {
      this._labelEl.textContent = this._placeholder;
      this._labelEl.classList.add('lg-select-placeholder');
    }
  }

  setOptions(opts: LiquidSelectOption[]): this {
    while (this._native.options.length > 0) this._native.remove(0);
    const ph = document.createElement('option');
    ph.value = '';
    ph.text = this._placeholder;
    ph.disabled = true;
    ph.selected = !this._value;
    this._native.add(ph);
    opts.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.text = o.label;
      if (o.value === this._value) opt.selected = true;
      this._native.add(opt);
    });
    this._syncLabel();
    return this;
  }

  /** @internal */ _syncValue(v: string) {
    this._value = v;
  }

  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped native select with animated chevron and custom label display.
 */
export function createLiquidSelect(
  target: string | Element,
  options: LiquidSelectOptions = {},
): LiquidSelectHandle {
  const el = resolveEl(target);
  const {
    options: items = [],
    value: initVal = '',
    placeholder = 'Select…',
    id,
    name,
    required = false,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-select-wrapper');

  const glass = createLiquidGlass(el, {
    width: 340,
    height: 60,
    radius: 30,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.5,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.7,
    ...glassOpts,
  }) as InternalGlass;

  const display = document.createElement('div');
  display.className = 'lg-select-display';

  const labelEl = document.createElement('span');
  labelEl.className = 'lg-select-label lg-select-placeholder';
  labelEl.textContent = placeholder;

  const chevron = document.createElement('span');
  chevron.className = 'lg-select-chevron';
  chevron.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
    'stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

  display.appendChild(labelEl);
  display.appendChild(chevron);
  el.appendChild(display);

  const native = document.createElement('select');
  native.className = 'lg-select-native';

  const phOpt = document.createElement('option');
  phOpt.value = '';
  phOpt.text = placeholder;
  phOpt.disabled = true;
  phOpt.selected = phOpt.defaultSelected = !initVal;
  native.add(phOpt);

  items.forEach((o) => {
    const opt = document.createElement('option');
    opt.value = o.value;
    opt.text = o.label;
    if (o.value === initVal) opt.selected = opt.defaultSelected = true;
    native.add(opt);
  });

  const restoreAttrs = labelField(el, native, { id, name, required, ariaLabel, placeholder });
  el.appendChild(native);

  if (initVal) {
    const found = items.find((o) => o.value === initVal);
    if (found) {
      labelEl.textContent = found.label;
      labelEl.classList.remove('lg-select-placeholder');
    }
  }

  const sp = { sc: new Spring(1, 400, 20), cv: new Spring(0, 300, 20) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    const s = sp.sc.update(dt),
      cv = sp.cv.update(dt);
    (el as HTMLElement).style.transform = `scale(${s})`;
    glass._setScale(glass._getMaxDisp() * s);
    (chevron as HTMLElement).style.transform = `rotate(${cv * 180}deg)`;
  });
  const kick = anim.kick;

  const handle = new LiquidSelectHandleImpl(el, native, labelEl, placeholder, initVal, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    display.remove();
    offReset();
    native.remove();
    el.classList.remove('lg-select-wrapper', 'lg-disabled');
    restoreAttrs();
    (el as HTMLElement).style.transform = '';
  });

  const offReset = onFormReset(native, () => {
    handle.value = native.value;
  });
  const ev = makeCleanupTracker();
  ev.add(native, 'focus', (e) => {
    sp.sc.setTarget(1.03);
    sp.cv.setTarget(1);
    kick();
    handle._emit('focus', e as FocusEvent);
  });
  ev.add(native, 'blur', (e) => {
    sp.sc.setTarget(1.0);
    sp.cv.setTarget(0);
    kick();
    handle._emit('blur', e as FocusEvent);
  });
  ev.add(native, 'change', () => {
    handle._syncValue(native.value);
    const opt = native.options[native.selectedIndex];
    if (opt && native.value !== '') {
      labelEl.textContent = opt.text;
      labelEl.classList.remove('lg-select-placeholder');
    } else {
      labelEl.textContent = placeholder;
      labelEl.classList.add('lg-select-placeholder');
    }
    sp.sc.velocity += 0.5;
    kick();
    handle._emit('change', { value: native.value, label: opt?.text ?? '', element: el });
  });

  handle._bindDisabled((v) => {
    native.disabled = v;
    el.classList.toggle('lg-disabled', v);
  }, disabled);

  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Checkbox
// ─────────────────────────────────────────────────────────────────────────────

class LiquidCheckboxHandleImpl
  extends ControlHandle<LiquidCheckboxEventMap>
  implements LiquidCheckboxHandle
{
  readonly element: Element;
  private _state: { chk: boolean };
  private readonly _setChecked: (v: boolean, emit: boolean) => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    state: { chk: boolean },
    setChecked: (v: boolean, emit: boolean) => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._state = state;
    this._setChecked = setChecked;
    this._cleanup = cleanup;
  }

  get checked(): boolean {
    return this._state.chk;
  }
  set checked(v: boolean) {
    this._setChecked(!!v, false);
  }

  toggle(): this {
    this._setChecked(!this._state.chk, true);
    return this;
  }

  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped checkbox with spring-animated checkmark.
 */
export function createLiquidCheckbox(
  target: string | Element,
  options: LiquidCheckboxOptions = {},
): LiquidCheckboxHandle {
  const el = resolveEl(target);
  const {
    checked: initChecked = false,
    label = '',
    name,
    value: formValue = 'on',
    required,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-checkbox');
  const restoreAttrs = setAttrs(el, {
    role: 'checkbox',
    tabindex: '0',
    'aria-checked': String(!!initChecked),
    'aria-required': required ? 'true' : null,
    'aria-label': ariaLabel,
  });

  const box = document.createElement('div');
  box.className = 'lg-checkbox-box';

  const checkEl = document.createElement('div');
  checkEl.className = 'lg-checkbox-check';
  checkEl.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
    'stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  box.appendChild(checkEl);

  el.appendChild(box);

  let labelEl: HTMLSpanElement | null = null;
  if (label) {
    labelEl = document.createElement('span');
    labelEl.className = 'lg-checkbox-label-text';
    labelEl.textContent = label;
    el.appendChild(labelEl);
  }

  const glass = createLiquidGlass(box, {
    width: 36,
    height: 36,
    radius: 10,
    bezelWidth: 8,
    glassThickness: 40,
    refractiveIndex: 1.6,
    blur: 0.3,
    saturation: 1.3,
    specularSlope: 0.8,
    ...glassOpts,
  }) as InternalGlass;

  const state = { chk: !!initChecked };
  const sp = {
    sc: new Spring(initChecked ? 1 : 0, 600, 30),
    box: new Spring(1, 400, 20),
  };

  // Set initial visual state without waiting for the first frame
  (checkEl as HTMLElement).style.transform = `scale(${initChecked ? 1 : 0})`;
  (checkEl as HTMLElement).style.opacity = String(initChecked ? 1 : 0);

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sc.setTarget(state.chk ? 1 : 0);
    sp.box.setTarget(1);
    const sc = sp.sc.update(dt),
      bs = sp.box.update(dt);
    (checkEl as HTMLElement).style.transform = `scale(${sc})`;
    (checkEl as HTMLElement).style.opacity = String(Math.max(0, sc));
    (box as HTMLElement).style.transform = `scale(${bs})`;
    glass._setScale(glass._getMaxDisp() * bs);
  });
  const kick = anim.kick;

  function setChecked(v: boolean, emit: boolean) {
    state.chk = v;
    el.setAttribute('aria-checked', String(v));
    proxy?.sync(formValue, v);
    sp.box.velocity += 1.5;
    kick();
    if (emit) handle._emit('change', { checked: state.chk, element: el });
  }

  const proxy = createFormProxy({
    host: el,
    type: 'checkbox',
    name,
    required,
    focus: () => (el as HTMLElement).focus(),
    onReset: () => setChecked(!!initChecked, false),
  });
  proxy?.sync(formValue, state.chk);

  const handle = new LiquidCheckboxHandleImpl(el, state, setChecked, () => {
    anim.stop();
    glass.destroy();
    ev.runAll();
    box.remove();
    labelEl?.remove();
    proxy?.destroy();
    el.classList.remove('lg-checkbox', 'lg-disabled');
    restoreAttrs();
  });

  const ev = makeCleanupTracker();
  ev.add(el, 'click', () => {
    if (!handle.disabled) setChecked(!state.chk, true);
  });
  ev.add(el, 'keydown', (e: Event) => {
    const key = (e as KeyboardEvent).key;
    if (!handle.disabled && (key === ' ' || key === 'Enter')) {
      e.preventDefault();
      setChecked(!state.chk, true);
    }
  });

  handle._bindDisabled((v) => {
    markDisabled(el, el, v);
    proxy?.setDisabled(v);
  }, disabled);

  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Progress
// ─────────────────────────────────────────────────────────────────────────────

class LiquidProgressHandleImpl
  extends EventEmitter<LiquidProgressEventMap>
  implements LiquidProgressHandle
{
  readonly element: Element;
  private _val: number;
  private readonly _set: (v: number) => void;
  private readonly _cleanup: () => void;
  constructor(element: Element, initial: number, set: (v: number) => void, cleanup: () => void) {
    super();
    this.element = element;
    this._val = initial;
    this._set = set;
    this._cleanup = cleanup;
  }
  get value(): number {
    return this._val;
  }
  set value(v: number) {
    this._set(v);
  }
  /** @internal */ _syncVal(v: number) {
    this._val = v;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-overlaid progress bar that squishes on value change.
 */
export function createLiquidProgress(
  target: string | Element,
  options: LiquidProgressOptions = {},
): LiquidProgressHandle {
  const el = resolveEl(target);
  const { value: initVal = 0, ariaLabel, ...glassOpts } = options;

  el.classList.add('lg-progress');

  const fill = document.createElement('div');
  fill.className = 'lg-progress-fill';
  el.appendChild(fill);

  const glass = createLiquidGlass(el, {
    bezelWidth: 12,
    glassThickness: 50,
    refractiveIndex: 1.5,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.7,
    ...glassOpts,
    backdrop: null, // This glass bends the fill, which a backdrop would hide.
  }) as InternalGlass;

  let current = Math.min(100, Math.max(0, initVal));
  const restoreAttrs = setAttrs(el, {
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': String(current),
    'aria-label': ariaLabel,
  });
  const sp = { progress: new Spring(current, 200, 25), sy: new Spring(1, 400, 20) };

  const anim = createAnimator(Object.values(sp), (dt) => {
    sp.sy.setTarget(1);
    const prog = sp.progress.update(dt),
      sy = sp.sy.update(dt);
    fill.style.width = `${Math.max(0, Math.min(100, prog))}%`;
    (el as HTMLElement).style.transform = `scaleY(${sy})`;
    glass._setScale(glass._getMaxDisp() * sy);
  });
  const kick = anim.kick;

  const handle = new LiquidProgressHandleImpl(
    el,
    current,
    (v) => {
      current = Math.min(100, Math.max(0, v));
      sp.progress.setTarget(current);
      el.setAttribute('aria-valuenow', String(current));
      sp.sy.velocity += 1.2;
      (handle as LiquidProgressHandleImpl)._syncVal(current);
      handle._emit('change', { value: current, element: el });
      kick();
    },
    () => {
      anim.stop();
      glass.destroy();
      fill.remove();
      el.classList.remove('lg-progress');
      restoreAttrs();
      (el as HTMLElement).style.transform = '';
    },
  );

  kick();
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Radio
// ─────────────────────────────────────────────────────────────────────────────

class LiquidRadioHandleImpl
  extends ControlHandle<LiquidRadioEventMap>
  implements LiquidRadioHandle
{
  readonly element: Element;
  private _value: string;
  private readonly _setValue: (v: string) => void;
  private readonly _setOptions: (opts: LiquidRadioOption[]) => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    value: string,
    setValue: (v: string) => void,
    setOptions: (opts: LiquidRadioOption[]) => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._value = value;
    this._setValue = setValue;
    this._setOptions = setOptions;
    this._cleanup = cleanup;
  }

  get value(): string {
    return this._value;
  }
  set value(v: string) {
    this._setValue(v);
  }
  /** @internal */ _syncValue(v: string) {
    this._value = v;
  }
  setOptions(opts: LiquidRadioOption[]): this {
    this._setOptions(opts);
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

interface RadioItem {
  optEl: HTMLElement;
  glass: LiquidGlassHandle;
  anim: Animator;
  ev: ReturnType<typeof makeCleanupTracker>;
  optValue: string;
}

/**
 * Glass radio-button group with spring-animated selection dot.
 */
export function createLiquidRadio(
  target: string | Element,
  options: LiquidRadioOptions = {},
): LiquidRadioHandle {
  const el = resolveEl(target);
  const {
    options: initOpts = [],
    value: initVal = '',
    name,
    required,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-radio-group');
  const restoreAttrs = setAttrs(el, {
    role: 'radiogroup',
    'aria-required': required ? 'true' : null,
    'aria-label': ariaLabel,
  });

  let currentValue = initVal;
  let items: RadioItem[] = [];

  function destroyItems() {
    items.forEach(({ glass, ev: iev, anim }) => {
      anim.stop();
      glass.destroy();
      iev.runAll();
    });
    items = [];
    el.querySelectorAll('.lg-radio-item').forEach((e) => e.remove());
  }

  /** Roving tabindex: Tab reaches the selected option, or the first when none is. */
  function updateTabStop() {
    const selected = items.findIndex((item) => item.optValue === currentValue);
    items.forEach((item, i) => {
      const isStop = !handle.disabled && i === Math.max(0, selected);
      item.optEl.setAttribute('tabindex', isStop ? '0' : '-1');
    });
  }

  function focusStop() {
    items.find((item) => item.optEl.getAttribute('tabindex') === '0')?.optEl.focus();
  }

  /** Arrow keys move focus and selection together, as native radio buttons do. */
  function moveBy(from: number, delta: number) {
    const next = items[(from + delta + items.length) % items.length];
    if (next.optValue !== currentValue) selectValue(next.optValue);
    next.optEl.focus();
  }

  function selectValue(v: string, emit = true) {
    currentValue = v;
    handle._syncValue(v);
    items.forEach((item) => {
      item.optEl.setAttribute('aria-checked', item.optValue === v ? 'true' : 'false');
      item.anim.kick();
    });
    updateTabStop();
    proxy?.sync(v);
    if (emit) handle._emit('change', { value: v, element: el });
  }

  function buildItems(opts: LiquidRadioOption[]) {
    destroyItems();
    opts.forEach((opt, i) => {
      const optEl = document.createElement('div');
      optEl.className = 'lg-radio-item';
      optEl.setAttribute('role', 'radio');
      optEl.setAttribute('aria-checked', opt.value === currentValue ? 'true' : 'false');
      optEl.dataset.value = opt.value;

      const circle = document.createElement('div');
      circle.className = 'lg-radio-circle';

      const dot = document.createElement('div');
      dot.className = 'lg-radio-dot';
      const dotInner = document.createElement('div');
      dotInner.className = 'lg-radio-dot-inner';
      dot.appendChild(dotInner);
      circle.appendChild(dot);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'lg-radio-label-text';
      labelSpan.textContent = opt.label;

      optEl.appendChild(circle);
      optEl.appendChild(labelSpan);
      el.appendChild(optEl);

      const glass = createLiquidGlass(circle, {
        width: 28,
        height: 28,
        radius: 14,
        bezelWidth: 7,
        glassThickness: 40,
        refractiveIndex: 1.4,
        blur: 0.3,
        saturation: 1.1,
        specularSlope: 0.5,
        ...glassOpts,
      });

      const isSelected = opt.value === currentValue;
      const sp = new Spring(isSelected ? 1 : 0, 500, 22);

      dot.style.transform = `scale(${isSelected ? 1 : 0})`;
      dot.style.opacity = isSelected ? '1' : '0';

      const anim = createAnimator([sp], (dt) => {
        sp.setTarget(opt.value === currentValue ? 1 : 0);
        const v = sp.update(dt);
        dot.style.transform = `scale(${v})`;
        dot.style.opacity = String(Math.max(0, Math.min(1, v)));
      });

      const itemEv = makeCleanupTracker();
      itemEv.add(optEl, 'click', () => {
        if (!handle.disabled && currentValue !== opt.value) selectValue(opt.value);
      });
      itemEv.add(optEl, 'keydown', (e: Event) => {
        const ke = e as KeyboardEvent;
        if (handle.disabled) return;
        if (ke.key === ' ' || ke.key === 'Enter') {
          ke.preventDefault();
          if (currentValue !== opt.value) selectValue(opt.value);
        }
        if (ke.key === 'ArrowDown' || ke.key === 'ArrowRight') {
          ke.preventDefault();
          moveBy(i, 1);
        }
        if (ke.key === 'ArrowUp' || ke.key === 'ArrowLeft') {
          ke.preventDefault();
          moveBy(i, -1);
        }
      });

      items.push({ optEl, glass, anim, ev: itemEv, optValue: opt.value });
    });
    updateTabStop();
  }

  const proxy = createFormProxy({
    host: el,
    type: 'text',
    name,
    required,
    focus: focusStop,
    onReset: () => selectValue(initVal, false),
  });
  proxy?.sync(currentValue);

  const handle = new LiquidRadioHandleImpl(
    el,
    currentValue,
    (v) => selectValue(v, false),
    buildItems,
    () => {
      destroyItems();
      proxy?.destroy();
      el.classList.remove('lg-radio-group', 'lg-disabled');
      restoreAttrs();
    },
  );

  buildItems(initOpts);
  handle._bindDisabled((v) => {
    markDisabled(el, null, v);
    proxy?.setDisabled(v);
    updateTabStop();
  }, disabled);
  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid File Upload
// ─────────────────────────────────────────────────────────────────────────────

class LiquidFileUploadHandleImpl
  extends ControlHandle<LiquidFileUploadEventMap>
  implements LiquidFileUploadHandle
{
  readonly element: Element;
  private readonly _getFiles: () => FileList | null;
  private readonly _clearFn: () => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    getFiles: () => FileList | null,
    clearFn: () => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._getFiles = getFiles;
    this._clearFn = clearFn;
    this._cleanup = cleanup;
  }

  get files(): FileList | null {
    return this._getFiles();
  }
  clear(): this {
    this._clearFn();
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped file-upload dropzone with drag-and-drop support.
 */
export function createLiquidFileUpload(
  target: string | Element,
  options: LiquidFileUploadOptions = {},
): LiquidFileUploadHandle {
  const el = resolveEl(target);
  const {
    accept = '',
    multiple = false,
    placeholder = 'Drop files here or click to browse',
    id,
    name,
    required = false,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  el.classList.add('lg-file-upload');

  const content = document.createElement('div');
  content.className = 'lg-file-upload-content';

  const iconEl = document.createElement('div');
  iconEl.className = 'lg-file-upload-icon';
  iconEl.innerHTML =
    '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>' +
    '<path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/></svg>';

  const textEl = document.createElement('div');
  textEl.className = 'lg-file-upload-text';
  textEl.textContent = placeholder;

  const filenameEl = document.createElement('div');
  filenameEl.className = 'lg-file-upload-filename';
  filenameEl.style.display = 'none';

  content.appendChild(iconEl);
  content.appendChild(textEl);
  content.appendChild(filenameEl);
  el.appendChild(content);

  const input = document.createElement('input');
  input.type = 'file';
  input.className = 'lg-file-upload-input';
  if (accept) input.accept = accept;
  if (multiple) input.multiple = true;
  const restoreAttrs = labelField(el, input, { id, name, required, ariaLabel, placeholder });
  el.appendChild(input);

  const glass = createLiquidGlass(el, {
    width: 340,
    height: 160,
    radius: 16,
    bezelWidth: 18,
    glassThickness: 60,
    refractiveIndex: 1.4,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.6,
    ...glassOpts,
  }) as InternalGlass;

  const sp = new Spring(1, 400, 20);

  const anim = createAnimator([sp], (dt) => {
    const s = sp.update(dt);
    (el as HTMLElement).style.transform = `scale(${s})`;
    glass._setScale(glass._getMaxDisp() * s);
  });
  const kick = anim.kick;

  let currentFiles: FileList | null = null;

  function showFiles(files: FileList | null) {
    currentFiles = files;
    if (files && files.length > 0) {
      filenameEl.textContent = Array.from(files)
        .map((f) => f.name)
        .join(', ');
      filenameEl.style.display = 'block';
    } else {
      filenameEl.textContent = '';
      filenameEl.style.display = 'none';
    }
  }

  const handle = new LiquidFileUploadHandleImpl(
    el,
    () => currentFiles,
    () => {
      showFiles(null);
      input.value = '';
    },
    () => {
      anim.stop();
      glass.destroy();
      ev.runAll();
      content.remove();
      offReset();
      input.remove();
      el.classList.remove('lg-file-upload', 'lg-file-upload-drag', 'lg-disabled');
      restoreAttrs();
      (el as HTMLElement).style.transform = '';
    },
  );

  const offReset = onFormReset(input, () => showFiles(null));
  const ev = makeCleanupTracker();
  ev.add(input, 'change', () => {
    showFiles(input.files);
    if (input.files && input.files.length > 0)
      handle._emit('change', { files: input.files, element: el });
  });

  let dragDepth = 0;
  ev.add(el, 'dragenter', (e: Event) => {
    e.preventDefault();
    if (++dragDepth === 1) {
      el.classList.add('lg-file-upload-drag');
      sp.setTarget(1.04);
      kick();
    }
  });
  ev.add(el, 'dragleave', () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      el.classList.remove('lg-file-upload-drag');
      sp.setTarget(1);
      kick();
    }
  });
  ev.add(el, 'dragover', (e: Event) => e.preventDefault());
  ev.add(el, 'drop', (e: Event) => {
    e.preventDefault();
    dragDepth = 0;
    el.classList.remove('lg-file-upload-drag');
    sp.setTarget(1);
    kick();
    const dropped = Array.from((e as DragEvent).dataTransfer?.files ?? []);
    const allowed = dropped.filter((f) => matchesAccept(f, accept));
    if (handle.disabled || allowed.length === 0) return;
    // Hand the files to the native input too, so they are submitted with the form.
    const transfer = new DataTransfer();
    (multiple ? allowed : allowed.slice(0, 1)).forEach((f) => transfer.items.add(f));
    input.files = transfer.files;
    showFiles(transfer.files);
    handle._emit('change', { files: transfer.files, element: el });
  });

  handle._bindDisabled((v) => {
    input.disabled = v;
    el.classList.toggle('lg-disabled', v);
  }, disabled);

  return handle;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liquid Date Picker
// ─────────────────────────────────────────────────────────────────────────────

const DP_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DP_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function dpParseISO(s: string): Date | null {
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

function dpFormatISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dpFormatDisplay(d: Date): string {
  return `${DP_MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}

class LiquidDatePickerHandleImpl
  extends ControlHandle<LiquidDatePickerEventMap>
  implements LiquidDatePickerHandle
{
  readonly element: Element;
  private _date: Date | null;
  private readonly _setDate: (d: Date | null) => void;
  private readonly _open: () => void;
  private readonly _close: () => void;
  private readonly _cleanup: () => void;

  constructor(
    element: Element,
    date: Date | null,
    setDate: (d: Date | null) => void,
    openFn: () => void,
    closeFn: () => void,
    cleanup: () => void,
  ) {
    super();
    this.element = element;
    this._date = date;
    this._setDate = setDate;
    this._open = openFn;
    this._close = closeFn;
    this._cleanup = cleanup;
  }

  get value(): string {
    return this._date ? dpFormatISO(this._date) : '';
  }
  set value(s: string) {
    this._setDate(dpParseISO(s));
  }
  get date(): Date | null {
    return this._date;
  }
  set date(d: Date | null) {
    this._setDate(d);
  }
  /** @internal */ _syncDate(d: Date | null) {
    this._date = d;
  }
  open(): this {
    this._open();
    return this;
  }
  close(): this {
    this._close();
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass-wrapped date picker with animated calendar popup.
 */
export function createLiquidDatePicker(
  target: string | Element,
  options: LiquidDatePickerOptions = {},
): LiquidDatePickerHandle {
  const el = resolveEl(target);
  const {
    value: initVal = '',
    placeholder = 'Select date',
    min: minStr = '',
    max: maxStr = '',
    name,
    required,
    disabled = false,
    ariaLabel,
    ...glassOpts
  } = options;

  const minDate = dpParseISO(minStr);
  const maxDate = dpParseISO(maxStr);
  let selectedDate: Date | null = dpParseISO(initVal);

  el.classList.add('lg-datepicker-wrapper');

  const display = document.createElement('div');
  display.className = 'lg-datepicker-display';
  display.setAttribute('role', 'button');
  display.setAttribute('tabindex', '0');
  display.setAttribute('aria-haspopup', 'dialog');
  display.setAttribute('aria-expanded', 'false');

  const valueSpan = document.createElement('span');
  valueSpan.className = selectedDate
    ? 'lg-datepicker-value'
    : 'lg-datepicker-value lg-datepicker-placeholder';
  valueSpan.textContent = selectedDate ? dpFormatDisplay(selectedDate) : placeholder;

  const calIcon = document.createElement('span');
  calIcon.className = 'lg-datepicker-icon';
  calIcon.setAttribute('aria-hidden', 'true');
  calIcon.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="3" y="4" width="18" height="18" rx="2"/>' +
    '<line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>' +
    '<line x1="3" y1="10" x2="21" y2="10"/></svg>';

  display.appendChild(valueSpan);
  display.appendChild(calIcon);
  el.appendChild(display);

  // The host's own label describes the field, so it moves to the focusable part.
  const hostLabel = ariaLabel ?? el.getAttribute('aria-label') ?? '';
  const labelledBy = el.getAttribute('aria-labelledby');
  const describe = () => {
    if (labelledBy && !ariaLabel) display.setAttribute('aria-labelledby', labelledBy);
    else if (hostLabel)
      display.setAttribute(
        'aria-label',
        selectedDate ? `${hostLabel}, ${dpFormatDisplay(selectedDate)}` : hostLabel,
      );
  };
  describe();

  const popup = document.createElement('div');
  popup.className = 'lg-datepicker-popup';
  popup.style.display = 'none';
  popup.style.opacity = '0';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', hostLabel || 'Date picker');

  const dpHeader = document.createElement('div');
  dpHeader.className = 'lg-datepicker-header';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'lg-datepicker-nav';
  prevBtn.setAttribute('aria-label', 'Previous month');
  prevBtn.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="15 18 9 12 15 6"/></svg>';

  const monthBtn = document.createElement('button');
  monthBtn.type = 'button';
  monthBtn.className = 'lg-datepicker-month-btn';
  monthBtn.tabIndex = -1;
  monthBtn.setAttribute('aria-live', 'polite');

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'lg-datepicker-nav';
  nextBtn.setAttribute('aria-label', 'Next month');
  nextBtn.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="9 18 15 12 9 6"/></svg>';

  dpHeader.appendChild(prevBtn);
  dpHeader.appendChild(monthBtn);
  dpHeader.appendChild(nextBtn);
  popup.appendChild(dpHeader);

  const weekdaysRow = document.createElement('div');
  weekdaysRow.className = 'lg-datepicker-weekdays';
  DP_DAYS.forEach((d) => {
    const s = document.createElement('span');
    s.textContent = d;
    weekdaysRow.appendChild(s);
  });
  popup.appendChild(weekdaysRow);

  const daysGrid = document.createElement('div');
  daysGrid.className = 'lg-datepicker-days';
  popup.appendChild(daysGrid);

  el.appendChild(popup);

  const glass = createLiquidGlass(el, {
    width: 340,
    height: 60,
    radius: 16,
    bezelWidth: 15,
    glassThickness: 60,
    refractiveIndex: 1.5,
    blur: 0.5,
    saturation: 1.2,
    specularSlope: 0.7,
    ...glassOpts,
  }) as InternalGlass;

  const sp = new Spring(1, 400, 20);
  const popupSp = new Spring(0, 500, 25);
  let isOpen = false;

  const anim = createAnimator([sp], (dt) => {
    const s = sp.update(dt);
    (el as HTMLElement).style.transform = `scale(${s})`;
    glass._setScale(glass._getMaxDisp() * s);
  });
  const kick = anim.kick;

  const popupAnim = createAnimator([popupSp], (dt) => {
    popupSp.setTarget(isOpen ? 1 : 0);
    const v = popupSp.update(dt);
    popup.style.opacity = String(Math.max(0, v));
    popup.style.transform = `translateY(${(1 - v) * -6}px) scale(${0.97 + 0.03 * v})`;
    if (v < 0.005 && !isOpen) popup.style.display = 'none';
  });
  const kickPopup = popupAnim.kick;

  const viewDate = new Date();
  if (selectedDate) viewDate.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  else viewDate.setDate(1);

  let cellEv = makeCleanupTracker();
  /** Day of the shown month that Tab and the arrow keys start from. */
  let focusDay = (selectedDate ?? new Date()).getDate();

  const isOutOfRange = (d: Date) => !!((minDate && d < minDate) || (maxDate && d > maxDate));

  function setSelected(d: Date | null) {
    selectedDate = d;
    handle._syncDate(d);
    valueSpan.textContent = d ? dpFormatDisplay(d) : placeholder;
    valueSpan.className = d
      ? 'lg-datepicker-value'
      : 'lg-datepicker-value lg-datepicker-placeholder';
    if (d) showMonthOf(d);
    describe();
    proxy?.sync(d ? dpFormatISO(d) : '');
  }

  function showMonthOf(d: Date) {
    viewDate.setFullYear(d.getFullYear(), d.getMonth(), 1);
    focusDay = d.getDate();
  }

  function focusCell() {
    daysGrid.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }

  /** Move keyboard focus to another date, changing month when needed. */
  function moveFocus(target: Date) {
    let d = target;
    if (minDate && d < minDate) d = minDate;
    if (maxDate && d > maxDate) d = maxDate;
    showMonthOf(d);
    renderCalendar();
    focusCell();
  }

  function renderCalendar() {
    cellEv.runAll();
    cellEv = makeCleanupTracker();
    daysGrid.innerHTML = '';

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    monthBtn.textContent = `${DP_MONTHS[month]} ${year}`;

    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const today = new Date();
    focusDay = Math.min(focusDay, daysInMonth);
    const enabledDays: number[] = [];
    for (let d = 1; d <= daysInMonth; d++)
      if (!isOutOfRange(new Date(year, month, d))) enabledDays.push(d);
    const tabStop = enabledDays.includes(focusDay) ? focusDay : enabledDays[0];

    for (let i = 0; i < firstWeekday; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'lg-datepicker-day lg-datepicker-day-other';
      cell.textContent = String(daysInPrev - firstWeekday + i + 1);
      cell.disabled = true;
      daysGrid.appendChild(cell);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'lg-datepicker-day';
      cell.textContent = String(d);
      const cellDate = new Date(year, month, d);
      cell.tabIndex = d === tabStop ? 0 : -1;
      cell.setAttribute('aria-label', dpFormatDisplay(cellDate));
      cell.setAttribute('aria-pressed', 'false');
      if (cellDate.toDateString() === today.toDateString()) {
        cell.classList.add('lg-datepicker-day-today');
        cell.setAttribute('aria-current', 'date');
      }
      if (selectedDate && cellDate.toDateString() === selectedDate.toDateString()) {
        cell.classList.add('lg-datepicker-day-selected');
        cell.setAttribute('aria-pressed', 'true');
      }
      if (isOutOfRange(cellDate)) {
        cell.disabled = true;
        cell.classList.add('lg-datepicker-day-disabled');
      }
      cellEv.add(cell, 'click', () => {
        const picked = new Date(year, month, d);
        setSelected(picked);
        renderCalendar();
        closePopup();
        display.focus();
        handle._emit('change', { date: picked, value: dpFormatISO(picked), element: el });
      });
      daysGrid.appendChild(cell);
    }

    const total = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
    for (let d = 1; d <= total - firstWeekday - daysInMonth; d++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'lg-datepicker-day lg-datepicker-day-other';
      cell.textContent = String(d);
      cell.disabled = true;
      daysGrid.appendChild(cell);
    }
  }

  function openPopup() {
    if (isOpen || handle.disabled) return;
    isOpen = true;
    if (selectedDate) showMonthOf(selectedDate);
    popup.style.display = 'block';
    renderCalendar();
    display.setAttribute('aria-expanded', 'true');
    sp.setTarget(1.02);
    kick();
    kickPopup();
    handle._emit('open', undefined);
  }

  function closePopup() {
    if (!isOpen) return;
    isOpen = false;
    display.setAttribute('aria-expanded', 'false');
    sp.setTarget(1);
    kick();
    kickPopup();
    handle._emit('close', undefined);
  }

  const onDocClick = (e: Event) => {
    if (!el.contains(e.target as Node)) closePopup();
  };
  document.addEventListener('click', onDocClick);

  const proxy = createFormProxy({
    host: el,
    type: 'text',
    name,
    required,
    focus: () => display.focus(),
    onReset: () => {
      handle.value = initVal;
    },
  });
  proxy?.sync(selectedDate ? dpFormatISO(selectedDate) : '');

  const handle = new LiquidDatePickerHandleImpl(
    el,
    selectedDate,
    (d) => {
      setSelected(d);
      if (isOpen) renderCalendar();
    },
    openPopup,
    closePopup,
    () => {
      anim.stop();
      popupAnim.stop();
      document.removeEventListener('click', onDocClick);
      glass.destroy();
      cellEv.runAll();
      ev.runAll();
      display.remove();
      popup.remove();
      proxy?.destroy();
      el.classList.remove('lg-datepicker-wrapper', 'lg-disabled');
      (el as HTMLElement).style.transform = '';
    },
  );

  const ev = makeCleanupTracker();
  ev.add(el, 'click', (e: Event) => {
    if (popup.contains(e.target as Node)) return;
    if (!handle.disabled) display.focus();
    if (isOpen) {
      closePopup();
    } else {
      openPopup();
    }
  });
  ev.add(prevBtn, 'click', (e: Event) => {
    e.stopPropagation();
    viewDate.setMonth(viewDate.getMonth() - 1);
    renderCalendar();
  });
  ev.add(nextBtn, 'click', (e: Event) => {
    e.stopPropagation();
    viewDate.setMonth(viewDate.getMonth() + 1);
    renderCalendar();
  });
  ev.add(monthBtn, 'click', (e: Event) => e.stopPropagation());
  ev.add(popup, 'click', (e: Event) => e.stopPropagation());

  ev.add(display, 'keydown', (e: Event) => {
    const { key } = e as KeyboardEvent;
    if (key !== 'Enter' && key !== ' ' && key !== 'ArrowDown') return;
    e.preventDefault();
    openPopup();
    if (isOpen) focusCell();
  });
  ev.add(el, 'keydown', (e: Event) => {
    if (!isOpen || (e as KeyboardEvent).key !== 'Escape') return;
    e.stopPropagation();
    closePopup();
    display.focus();
  });
  ev.add(daysGrid, 'keydown', (e: Event) => {
    const y = viewDate.getFullYear();
    const m = viewDate.getMonth();
    const d = Number((document.activeElement as HTMLElement | null)?.textContent) || focusDay;
    const lastOf = (month: number) => new Date(y, month + 1, 0).getDate();
    const targets: Record<string, () => Date> = {
      ArrowLeft: () => new Date(y, m, d - 1),
      ArrowRight: () => new Date(y, m, d + 1),
      ArrowUp: () => new Date(y, m, d - 7),
      ArrowDown: () => new Date(y, m, d + 7),
      Home: () => new Date(y, m, 1),
      End: () => new Date(y, m + 1, 0),
      PageUp: () => new Date(y, m - 1, Math.min(d, lastOf(m - 1))),
      PageDown: () => new Date(y, m + 1, Math.min(d, lastOf(m + 1))),
    };
    const target = targets[(e as KeyboardEvent).key];
    if (!target) return;
    e.preventDefault();
    moveFocus(target());
  });
  // Close when Tab leaves the picker. A null target means the page lost focus, not the picker.
  ev.add(el, 'focusout', (e: Event) => {
    const next = (e as FocusEvent).relatedTarget as Node | null;
    if (next && !el.contains(next)) closePopup();
  });

  handle._bindDisabled((v) => {
    if (v) closePopup();
    markDisabled(el, display, v);
    proxy?.setDisabled(v);
  }, disabled);

  return handle;
}
