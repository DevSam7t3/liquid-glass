/**
 * @avenra/liquid-glass/react — React components for every liquid-glass factory.
 *
 * `ref` gives the host DOM element and `handleRef` the imperative handle. Remaining DOM
 * props (className, style, id, data-*, onClick…) go to the host element.
 */
import {
  cloneElement,
  createElement,
  forwardRef,
  Fragment,
  isValidElement,
  useCallback,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ForwardedRef,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  createLiquidButton,
  createLiquidCard,
  createLiquidCheckbox,
  createLiquidCursor,
  createLiquidDatePicker,
  createLiquidDial,
  createLiquidDialog,
  createLiquidFileUpload,
  createLiquidGlass,
  createLiquidInput,
  createLiquidNavbar,
  createLiquidProgress,
  createLiquidRadio,
  createLiquidSelect,
  createLiquidSlider,
  createLiquidSwitch,
  createLiquidTabs,
  createLiquidTextarea,
  createLiquidTooltip,
} from '../index.js';
import type {
  GlassOptions,
  LiquidButtonHandle,
  LiquidButtonOptions,
  LiquidCheckboxHandle,
  LiquidCheckboxOptions,
  LiquidCursorHandle,
  LiquidCursorOptions,
  LiquidDatePickerHandle,
  LiquidDatePickerOptions,
  LiquidDialHandle,
  LiquidDialogHandle,
  LiquidDialogOptions,
  LiquidNavbarHandle,
  LiquidNavbarOptions,
  LiquidTabsHandle,
  LiquidTabsOptions,
  LiquidDialOptions,
  LiquidFileUploadHandle,
  LiquidFileUploadOptions,
  LiquidGlassHandle,
  LiquidInputHandle,
  LiquidInputOptions,
  LiquidProgressHandle,
  LiquidProgressOptions,
  LiquidRadioHandle,
  LiquidRadioOptions,
  LiquidSelectHandle,
  LiquidSelectOptions,
  LiquidSliderHandle,
  LiquidSliderOptions,
  LiquidSwitchHandle,
  LiquidSwitchOptions,
  LiquidTextareaHandle,
  LiquidTextareaOptions,
  LiquidTooltipHandle,
  LiquidTooltipOptions,
} from '../types.js';
import { useLiquid } from './useLiquid.js';

// ─── Shared prop types ───────────────────────────────────────────────────────

type HandleRef<H> = RefObject<H | null> | ((handle: H | null) => void);

/** DOM props for the host, minus the names that component options and events use. */
type HostProps<Taken> = Omit<
  HTMLAttributes<HTMLElement>,
  keyof Taken | 'children' | 'defaultValue' | 'defaultChecked' | 'onChange' | 'onInput'
>;

interface Valued<V> {
  /** Controlled value. Pair it with the change callback. */
  value?: V;
  /** Starting value when uncontrolled. */
  defaultValue?: V;
}

interface Checkable {
  /** Controlled state. Pair it with `onCheckedChange`. */
  checked?: boolean;
  /** Starting state when uncontrolled. */
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

/** Component options without the ones React handles itself. */
type Opts<O> = Omit<O, 'value' | 'checked' | 'ariaLabel'>;

/** In React, `backdrop` may also be a ref to the media element. */
type WithRef<Own> = 'backdrop' extends keyof Own
  ? Omit<Own, 'backdrop'> & { backdrop?: string | Element | RefObject<Element | null> | null }
  : Own;

type Props<Own> = WithRef<Own> & HostProps<Own>;

// ─── Prop splitting ──────────────────────────────────────────────────────────

const GLASS_KEYS = [
  'width',
  'height',
  'radius',
  'bezelWidth',
  'glassThickness',
  'refractiveIndex',
  'profile',
  'blur',
  'saturation',
  'specularSlope',
  'filterMode',
  'dispersion',
  'backdrop',
  'renderer',
] as const satisfies readonly (keyof GlassOptions)[];

/** Separate component options from DOM props, dropping undefined options. */
function split<O>(
  props: object,
  keys: readonly string[],
): { options: O; rest: Record<string, unknown> } {
  const options: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  const wanted = new Set<string>([...GLASS_KEYS, ...keys]);
  for (const [k, v] of Object.entries(props)) {
    if (!wanted.has(k)) rest[k] = v;
    else if (v !== undefined) options[k] = v;
  }
  return { options: options as O, rest };
}

/** Field components pass their label on, because the inner field is what gets focus. */
function moveLabel(options: { ariaLabel?: string }, rest: Record<string, unknown>): void {
  if (typeof rest['aria-label'] === 'string') options.ariaLabel = rest['aria-label'];
  delete rest['aria-label'];
}

function useMergedRef(
  inner: RefObject<HTMLElement | null>,
  outer: ForwardedRef<HTMLElement>,
): (el: HTMLElement | null) => void {
  return useCallback(
    (el) => {
      (inner as { current: HTMLElement | null }).current = el;
      if (typeof outer === 'function') outer(el);
      else if (outer) outer.current = el;
    },
    [inner, outer],
  );
}

/**
 * The factories add these classes themselves, but React owns `className` and would wipe
 * them on the next change, so they are rendered as well.
 */
const cx = (base: string, extra: unknown, disabled?: boolean) =>
  [base, disabled && 'lg-disabled', extra].filter(Boolean).join(' ');

// ─── Surface components ──────────────────────────────────────────────────────

export type LiquidGlassProps = Props<
  GlassOptions & {
    children?: ReactNode;
    /** Fires when the element, and with it the glass, changes size. */
    onResize?: (size: { width: number; height: number }) => void;
    handleRef?: HandleRef<LiquidGlassHandle>;
  }
>;

/** Glass surface around any content. */
export const LiquidGlass = forwardRef<HTMLElement, LiquidGlassProps>(function LiquidGlass(
  { children, onResize, handleRef, ...props },
  ref,
) {
  const { options, rest } = split<GlassOptions>(props, []);
  const resize = useLatest(onResize);
  const host = useLiquid<LiquidGlassHandle, GlassOptions>({
    create: createLiquidGlass,
    options,
    bind: (h) => h.on('resize', (e) => resize.current?.(e)),
    handleRef,
  });
  return createElement('div', { ...rest, ref: useMergedRef(host, ref) }, children);
});

export type LiquidButtonProps = WithRef<Omit<Opts<LiquidButtonOptions>, 'label'>> &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof GlassOptions> & {
    handleRef?: HandleRef<LiquidButtonHandle>;
  };

/** Button. Its children are the label. */
export const LiquidButton = forwardRef<HTMLButtonElement, LiquidButtonProps>(function LiquidButton(
  { children, handleRef, disabled, className, type = 'button', ...props },
  ref,
) {
  const { options, rest } = split<LiquidButtonOptions>(props, []);
  const host = useLiquid<LiquidButtonHandle, LiquidButtonOptions>({
    create: createLiquidButton,
    options,
    disabled,
    handleRef,
  });
  return createElement(
    'button',
    {
      ...rest,
      type,
      disabled,
      className: cx('lg-button', className, disabled),
      ref: useMergedRef(host, ref as ForwardedRef<HTMLElement>),
    },
    createElement('span', { className: 'lg-button-text' }, children),
  );
});

export type LiquidCursorProps = Props<
  LiquidCursorOptions & { children?: ReactNode; handleRef?: HandleRef<LiquidCursorHandle> }
>;

/** Area in which a glass orb replaces the mouse cursor. */
export const LiquidCursor = forwardRef<HTMLElement, LiquidCursorProps>(function LiquidCursor(
  { children, handleRef, ...props },
  ref,
) {
  const { options, rest } = split<LiquidCursorOptions>(props, ['size']);
  const host = useLiquid<LiquidCursorHandle, LiquidCursorOptions>({
    create: createLiquidCursor,
    options,
    handleRef,
  });
  return createElement('div', { ...rest, ref: useMergedRef(host, ref) }, children);
});

export type LiquidTooltipProps = Props<
  Omit<LiquidTooltipOptions, 'trigger' | 'text'> & {
    /** Tooltip text. */
    text: string;
    /** The single element that shows the tooltip on hover and focus. */
    children: ReactElement;
    onOpenChange?: (open: boolean) => void;
    handleRef?: HandleRef<LiquidTooltipHandle>;
  }
>;

/** Wraps one trigger element and shows a glass tooltip above it. */
export const LiquidTooltip = forwardRef<HTMLElement, LiquidTooltipProps>(function LiquidTooltip(
  { children, text, onOpenChange, handleRef, style, ...props },
  ref,
) {
  const { options, rest } = split<GlassOptions>(props, []);
  const wrapper = useRef<HTMLElement | null>(null);
  const change = useLatest(onOpenChange);
  const host = useLiquid<LiquidTooltipHandle, GlassOptions>({
    create: (el, o) =>
      createLiquidTooltip(el, { ...o, text, trigger: wrapper.current!.firstElementChild! }),
    options,
    bind: (h) =>
      h.on('show', () => change.current?.(true)).on('hide', () => change.current?.(false)),
    handleRef,
  });
  return createElement(
    'span',
    {
      ...rest,
      style: { position: 'relative', display: 'inline-block', ...(style as object) },
      ref: useMergedRef(wrapper, ref),
    },
    isValidElement(children) ? cloneElement(children) : children,
    createElement(
      'span',
      { ref: host, className: 'lg-tooltip', style: { width: 140, height: 46, borderRadius: 23 } },
      createElement('span', { className: 'lg-tooltip-text' }, text),
    ),
  );
});

export type LiquidProgressProps = Props<
  Opts<LiquidProgressOptions> & {
    /** Progress from 0 to 100. */
    value: number;
    handleRef?: HandleRef<LiquidProgressHandle>;
  }
>;

/** Progress bar. */
export const LiquidProgress = forwardRef<HTMLElement, LiquidProgressProps>(function LiquidProgress(
  { value, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidProgressOptions>(props, []);
  const host = useLiquid<LiquidProgressHandle, LiquidProgressOptions, number>({
    create: createLiquidProgress,
    options,
    value: {
      controlled: Math.min(100, Math.max(0, value)),
      initial: 0,
      get: (h) => h.value,
      set: (h, v) => (h.value = v),
      option: (v) => ({ value: v }),
    },
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-progress', className),
    ref: useMergedRef(host, ref),
  });
});

// ─── Checkable controls ──────────────────────────────────────────────────────

/** `value` here is the form value sent while checked, as on a native checkbox. */
const CHECK_KEYS = ['name', 'required', 'value', 'label'];

const checkedValue = (checked: boolean | undefined, initial: boolean) => ({
  controlled: checked,
  initial,
  get: (h: { checked: boolean }) => h.checked,
  set: (h: { checked: boolean }, v: boolean) => {
    h.checked = v;
  },
  option: (v: boolean) => ({ checked: v }),
});

export type LiquidSwitchProps = Props<
  Omit<LiquidSwitchOptions, 'checked' | 'ariaLabel'> &
    Checkable & { handleRef?: HandleRef<LiquidSwitchHandle> }
>;

export const LiquidSwitch = forwardRef<HTMLElement, LiquidSwitchProps>(function LiquidSwitch(
  { checked, defaultChecked = false, onCheckedChange, disabled, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidSwitchOptions>(props, CHECK_KEYS);
  const change = useLatest(onCheckedChange);
  const host = useLiquid<LiquidSwitchHandle, LiquidSwitchOptions, boolean>({
    create: createLiquidSwitch,
    options,
    value: checkedValue(checked, defaultChecked),
    disabled,
    bind: (h, notify) =>
      h.on('change', (e) => {
        change.current?.(e.checked);
        notify();
      }),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-switch', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidCheckboxProps = Props<
  Omit<LiquidCheckboxOptions, 'checked' | 'ariaLabel'> &
    Checkable & { handleRef?: HandleRef<LiquidCheckboxHandle> }
>;

export const LiquidCheckbox = forwardRef<HTMLElement, LiquidCheckboxProps>(function LiquidCheckbox(
  { checked, defaultChecked = false, onCheckedChange, disabled, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidCheckboxOptions>(props, CHECK_KEYS);
  const change = useLatest(onCheckedChange);
  const host = useLiquid<LiquidCheckboxHandle, LiquidCheckboxOptions, boolean>({
    create: createLiquidCheckbox,
    options,
    value: checkedValue(checked, defaultChecked),
    disabled,
    bind: (h, notify) =>
      h.on('change', (e) => {
        change.current?.(e.checked);
        notify();
      }),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-checkbox', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

// ─── Value controls ──────────────────────────────────────────────────────────

function valueOf<V>(controlled: V | undefined, initial: V) {
  return {
    controlled,
    initial,
    get: (h: { value: V }) => h.value,
    set: (h: { value: V }, v: V) => {
      h.value = v;
    },
    option: (v: V) => ({ value: v }),
  };
}

export type LiquidSliderProps = Props<
  Opts<LiquidSliderOptions> &
    Valued<number> & {
      /** Fires continuously while the value changes. */
      onValueChange?: (value: number) => void;
      /** Fires once when the user lets go. */
      onValueCommit?: (value: number) => void;
      handleRef?: HandleRef<LiquidSliderHandle>;
    }
>;

export const LiquidSlider = forwardRef<HTMLElement, LiquidSliderProps>(function LiquidSlider(
  {
    value,
    defaultValue = 50,
    onValueChange,
    onValueCommit,
    disabled,
    handleRef,
    className,
    ...props
  },
  ref,
) {
  const { options, rest } = split<LiquidSliderOptions>(props, ['min', 'max', 'step', 'name']);
  const change = useLatest(onValueChange);
  const commit = useLatest(onValueCommit);
  const host = useLiquid<LiquidSliderHandle, LiquidSliderOptions, number>({
    create: createLiquidSlider,
    options,
    value: valueOf(value, defaultValue),
    disabled,
    bind: (h, notify) =>
      h
        .on('input', (e) => {
          change.current?.(e.value);
          notify();
        })
        .on('change', (e) => commit.current?.(e.value)),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-slider', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidDialProps = Props<
  Opts<LiquidDialOptions> &
    Valued<number> & {
      /** Receives the angle in degrees. It keeps counting past 360. */
      onValueChange?: (angle: number) => void;
      handleRef?: HandleRef<LiquidDialHandle>;
    }
>;

export const LiquidDial = forwardRef<HTMLElement, LiquidDialProps>(function LiquidDial(
  { value, defaultValue = 0, onValueChange, disabled, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidDialOptions>(props, ['name']);
  const change = useLatest(onValueChange);
  const host = useLiquid<LiquidDialHandle, LiquidDialOptions, number>({
    create: createLiquidDial,
    options,
    value: {
      ...valueOf(value, defaultValue),
      get: (h) => h.angle,
      set: (h, v) => (h.angle = v),
    },
    disabled,
    bind: (h, notify) =>
      h.on('change', (e) => {
        change.current?.(e.angle);
        notify();
      }),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-dial', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

const FIELD_KEYS = ['name', 'required', 'placeholder', 'type', 'autocomplete', 'rows'];

interface FieldCallbacks {
  onValueChange?: (value: string) => void;
  onFocus?: (e: FocusEvent) => void;
  onBlur?: (e: FocusEvent) => void;
  /** `id` of the inner field, for `<label htmlFor>`. */
  inputId?: string;
}

export type LiquidInputProps = Props<
  Omit<Opts<LiquidInputOptions>, 'id'> &
    Valued<string> &
    FieldCallbacks & { handleRef?: HandleRef<LiquidInputHandle> }
>;

export const LiquidInput = forwardRef<HTMLElement, LiquidInputProps>(function LiquidInput(
  {
    value,
    defaultValue = '',
    onValueChange,
    onFocus,
    onBlur,
    inputId,
    disabled,
    handleRef,
    className,
    ...props
  },
  ref,
) {
  const { options, rest } = split<LiquidInputOptions>(props, FIELD_KEYS);
  if (inputId) options.id = inputId;
  moveLabel(options, rest);
  const cb = useLatest({ onValueChange, onFocus, onBlur });
  const host = useLiquid<LiquidInputHandle, LiquidInputOptions, string>({
    create: createLiquidInput,
    options,
    value: valueOf(value, defaultValue),
    disabled,
    bind: (h, notify) =>
      h
        .on('input', (e) => {
          cb.current.onValueChange?.(e.value);
          notify();
        })
        .on('focus', (e) => cb.current.onFocus?.(e))
        .on('blur', (e) => cb.current.onBlur?.(e)),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-input-wrapper', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidTextareaProps = Props<
  Omit<Opts<LiquidTextareaOptions>, 'id'> &
    Valued<string> &
    FieldCallbacks & { handleRef?: HandleRef<LiquidTextareaHandle> }
>;

export const LiquidTextarea = forwardRef<HTMLElement, LiquidTextareaProps>(function LiquidTextarea(
  {
    value,
    defaultValue = '',
    onValueChange,
    onFocus,
    onBlur,
    inputId,
    disabled,
    handleRef,
    className,
    ...props
  },
  ref,
) {
  const { options, rest } = split<LiquidTextareaOptions>(props, FIELD_KEYS);
  if (inputId) options.id = inputId;
  moveLabel(options, rest);
  const cb = useLatest({ onValueChange, onFocus, onBlur });
  const host = useLiquid<LiquidTextareaHandle, LiquidTextareaOptions, string>({
    create: createLiquidTextarea,
    options,
    value: valueOf(value, defaultValue),
    disabled,
    bind: (h, notify) =>
      h
        .on('input', (e) => {
          cb.current.onValueChange?.(e.value);
          notify();
        })
        .on('focus', (e) => cb.current.onFocus?.(e))
        .on('blur', (e) => cb.current.onBlur?.(e)),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-textarea-wrapper', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidSelectProps = Props<
  Omit<Opts<LiquidSelectOptions>, 'id'> &
    Valued<string> &
    FieldCallbacks & { handleRef?: HandleRef<LiquidSelectHandle> }
>;

export const LiquidSelect = forwardRef<HTMLElement, LiquidSelectProps>(function LiquidSelect(
  {
    value,
    defaultValue = '',
    onValueChange,
    onFocus,
    onBlur,
    inputId,
    disabled,
    handleRef,
    className,
    ...props
  },
  ref,
) {
  const { options, rest } = split<LiquidSelectOptions>(props, [...FIELD_KEYS, 'options']);
  if (inputId) options.id = inputId;
  moveLabel(options, rest);
  const cb = useLatest({ onValueChange, onFocus, onBlur });
  const host = useLiquid<LiquidSelectHandle, LiquidSelectOptions, string>({
    create: createLiquidSelect,
    options,
    value: valueOf(value, defaultValue),
    disabled,
    bind: (h, notify) =>
      h
        .on('change', (e) => {
          cb.current.onValueChange?.(e.value);
          notify();
        })
        .on('focus', (e) => cb.current.onFocus?.(e))
        .on('blur', (e) => cb.current.onBlur?.(e)),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-select-wrapper', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidRadioProps = Props<
  Opts<LiquidRadioOptions> &
    Valued<string> & {
      onValueChange?: (value: string) => void;
      handleRef?: HandleRef<LiquidRadioHandle>;
    }
>;

/** Radio group. */
export const LiquidRadio = forwardRef<HTMLElement, LiquidRadioProps>(function LiquidRadio(
  { value, defaultValue = '', onValueChange, disabled, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidRadioOptions>(props, ['options', 'name', 'required']);
  const change = useLatest(onValueChange);
  const host = useLiquid<LiquidRadioHandle, LiquidRadioOptions, string>({
    create: createLiquidRadio,
    options,
    value: valueOf(value, defaultValue),
    disabled,
    bind: (h, notify) =>
      h.on('change', (e) => {
        change.current?.(e.value);
        notify();
      }),
    handleRef,
  });
  return createElement('div', {
    ...rest,
    className: cx('lg-radio-group', className, disabled),
    ref: useMergedRef(host, ref),
  });
});

export type LiquidDatePickerProps = Props<
  Opts<LiquidDatePickerOptions> &
    Valued<string> & {
      /** Receives the date as `YYYY-MM-DD`. */
      onValueChange?: (value: string, date: Date | null) => void;
      onOpenChange?: (open: boolean) => void;
      handleRef?: HandleRef<LiquidDatePickerHandle>;
    }
>;

export const LiquidDatePicker = forwardRef<HTMLElement, LiquidDatePickerProps>(
  function LiquidDatePicker(
    {
      value,
      defaultValue = '',
      onValueChange,
      onOpenChange,
      disabled,
      handleRef,
      className,
      ...props
    },
    ref,
  ) {
    const { options, rest } = split<LiquidDatePickerOptions>(props, [
      'placeholder',
      'min',
      'max',
      'name',
      'required',
    ]);
    moveLabel(options, rest);
    const cb = useLatest({ onValueChange, onOpenChange });
    const host = useLiquid<LiquidDatePickerHandle, LiquidDatePickerOptions, string>({
      create: createLiquidDatePicker,
      options,
      value: valueOf(value, defaultValue),
      disabled,
      bind: (h, notify) =>
        h
          .on('change', (e) => {
            cb.current.onValueChange?.(e.value, e.date);
            notify();
          })
          .on('open', () => cb.current.onOpenChange?.(true))
          .on('close', () => cb.current.onOpenChange?.(false)),
      handleRef,
    });
    return createElement('div', {
      ...rest,
      className: cx('lg-datepicker-wrapper', className, disabled),
      ref: useMergedRef(host, ref),
    });
  },
);

export type LiquidFileUploadProps = Props<
  Omit<LiquidFileUploadOptions, 'id' | 'ariaLabel'> & {
    onFilesChange?: (files: FileList) => void;
    /** `id` of the inner file input, for `<label htmlFor>`. */
    inputId?: string;
    handleRef?: HandleRef<LiquidFileUploadHandle>;
  }
>;

export const LiquidFileUpload = forwardRef<HTMLElement, LiquidFileUploadProps>(
  function LiquidFileUpload(
    { onFilesChange, inputId, disabled, handleRef, className, ...props },
    ref,
  ) {
    const { options, rest } = split<LiquidFileUploadOptions>(props, [
      'accept',
      'multiple',
      'placeholder',
      'name',
      'required',
    ]);
    if (inputId) options.id = inputId;
    moveLabel(options, rest);
    const change = useLatest(onFilesChange);
    const host = useLiquid<LiquidFileUploadHandle, LiquidFileUploadOptions>({
      create: createLiquidFileUpload,
      options,
      disabled,
      bind: (h) => h.on('change', (e) => change.current?.(e.files)),
      handleRef,
    });
    return createElement('div', {
      ...rest,
      className: cx('lg-file-upload', className, disabled),
      ref: useMergedRef(host, ref),
    });
  },
);

// ─── Layout ──────────────────────────────────────────────────────────────────

export type LiquidCardProps = Props<
  GlassOptions & { children?: ReactNode; handleRef?: HandleRef<LiquidGlassHandle> }
>;

/** Padded, rounded glass panel. */
export const LiquidCard = forwardRef<HTMLElement, LiquidCardProps>(function LiquidCard(
  { children, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<GlassOptions>(props, []);
  const host = useLiquid<LiquidGlassHandle, GlassOptions>({
    create: createLiquidCard,
    options,
    handleRef,
  });
  return createElement(
    'div',
    { ...rest, className: cx('lg-card', className), ref: useMergedRef(host, ref) },
    children,
  );
});

export type LiquidDialogProps = Props<
  Omit<LiquidDialogOptions, 'ariaLabel'> & {
    /** Whether the dialog is showing. */
    open: boolean;
    /** Called with `false` when the user closes the dialog. */
    onOpenChange?: (open: boolean) => void;
    children?: ReactNode;
    handleRef?: HandleRef<LiquidDialogHandle>;
  }
>;

/** Modal dialog on a native `<dialog>`. */
export const LiquidDialog = forwardRef<HTMLElement, LiquidDialogProps>(function LiquidDialog(
  { open, onOpenChange, children, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidDialogOptions>(props, ['closeOnBackdrop']);
  const latest = useLatest({ open, onOpenChange });
  const host = useLiquid<LiquidDialogHandle, LiquidDialogOptions, boolean>({
    create: createLiquidDialog,
    options,
    value: {
      controlled: open,
      initial: false,
      get: (h) => h.isOpen,
      set: (h, v) => void (v ? h.open() : h.close()),
      option: () => ({}),
    },
    bind: (h, notify) =>
      h.on('close', () => {
        // Closing because the parent said so is not news to the parent.
        if (!latest.current.open) return;
        latest.current.onOpenChange?.(false);
        notify();
      }),
    handleRef,
  });
  return createElement(
    'dialog',
    { ...rest, className: cx('lg-dialog', className), ref: useMergedRef(host, ref) },
    children,
  );
});

export interface LiquidTabsItem {
  value: string;
  label: string;
  /** Panel shown while the tab is active. Leave out for a plain segmented control. */
  content?: ReactNode;
}

export type LiquidTabsProps = Props<
  Omit<Opts<LiquidTabsOptions>, 'items'> &
    Valued<string> & {
      items: LiquidTabsItem[];
      onValueChange?: (value: string) => void;
      handleRef?: HandleRef<LiquidTabsHandle>;
    }
>;

/** Tabs with panels, or a segmented control when no item has `content`. */
export const LiquidTabs = forwardRef<HTMLElement, LiquidTabsProps>(function LiquidTabs(
  { items, value, defaultValue, onValueChange, disabled, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<Partial<LiquidTabsOptions>>(props, []);
  const [picked, setPicked] = useState(defaultValue ?? items[0]?.value ?? '');
  const active = value ?? picked;
  const panels = useRef(new Map<string, HTMLElement>());
  const change = useLatest(onValueChange);
  const host = useLiquid<LiquidTabsHandle, LiquidTabsOptions, string>({
    create: (el, o) =>
      createLiquidTabs(el, {
        ...o,
        items: o.items.map((item) => ({ ...item, panel: panels.current.get(item.value) })),
      }),
    options: { ...options, items: items.map(({ value: v, label }) => ({ value: v, label })) },
    value: valueOf(value, picked),
    disabled,
    bind: (h, notify) =>
      h.on('change', (e) => {
        setPicked(e.value);
        change.current?.(e.value);
        notify();
      }),
    handleRef,
  });
  return createElement(
    Fragment,
    null,
    createElement('div', {
      ...rest,
      className: cx('lg-tabs', className, disabled),
      ref: useMergedRef(host, ref),
    }),
    items
      .filter((item) => item.content !== undefined)
      .map((item) =>
        createElement(
          'div',
          {
            key: item.value,
            hidden: item.value !== active,
            ref: (el: HTMLElement | null) => {
              if (el) panels.current.set(item.value, el);
              else panels.current.delete(item.value);
            },
          },
          item.content,
        ),
      ),
  );
});

export type LiquidNavbarProps = Props<
  Omit<LiquidNavbarOptions, 'ariaLabel'> & {
    /** Links. Mark the current one with `aria-current="page"`. */
    children?: ReactNode;
    handleRef?: HandleRef<LiquidNavbarHandle>;
  }
>;

/** Glass navigation bar. The pill follows `aria-current`, the pointer and focus. */
export const LiquidNavbar = forwardRef<HTMLElement, LiquidNavbarProps>(function LiquidNavbar(
  { children, handleRef, className, ...props },
  ref,
) {
  const { options, rest } = split<LiquidNavbarOptions>(props, ['links', 'sticky']);
  const host = useLiquid<LiquidNavbarHandle, LiquidNavbarOptions>({
    create: createLiquidNavbar,
    options,
    handleRef,
  });
  return createElement(
    'nav',
    {
      ...rest,
      className: cx(options.sticky ? 'lg-navbar lg-navbar-sticky' : 'lg-navbar', className),
      ref: useMergedRef(host, ref),
    },
    children,
  );
});

/** Always-current callbacks, so inline functions do not rebuild the component. */
function useLatest<T>(value: T): { current: T } {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
