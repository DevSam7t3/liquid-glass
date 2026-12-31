/**
 * All public-facing types, interfaces, and event maps for @avenra/liquid-glass.
 * Import from the main package entry point — these are re-exported there.
 */

// ─── Surface profiles ────────────────────────────────────────────────────────

export type ProfileFn = (x: number) => number;
export type ProfileName = 'convexSquircle' | 'convexCircle' | 'concave';
export type Profile = ProfileName | ProfileFn;

// ─── Filter ──────────────────────────────────────────────────────────────────

export type FilterMode = 'screen' | 'composite';
export type Renderer = 'auto' | 'svg' | 'webgl' | 'blur';

export interface FilterRefs {
  dispImgEl: SVGFEImageElement;
  specImgEl: SVGFEImageElement;
  dispMapEl: SVGFEDisplacementMapElement;
  blurEl: SVGFEGaussianBlurElement;
  satEl: SVGFEColorMatrixElement;
  /** Present when `dispersion` is on. */
  dispersed?: {
    red: SVGFEDisplacementMapElement;
    blue: SVGFEDisplacementMapElement;
    amount: number;
  };
}

export interface FilterSVGConfig {
  filterId: string;
  width: number;
  height: number;
  blur?: number;
  scale?: number;
  saturation?: number;
  specularSlope?: number;
  filterMode?: FilterMode;
  dispersion?: number;
}

export interface FilterSVGResult {
  svg: SVGSVGElement;
  refs: FilterRefs;
}

// ─── Displacement map / physics ───────────────────────────────────────────────

export interface BuildMapsConfig {
  width: number;
  height: number;
  radius: number;
  bezelWidth: number;
  glassThickness: number;
  refractiveIndex: number;
  profile?: Profile;
}

export interface BuildMapsResult {
  dispUrl: string;
  specUrl: string;
  maxDisplacement: number;
}

// ─── Glass options ────────────────────────────────────────────────────────────

/** Options shared by every liquid-glass factory function. */
export interface GlassOptions {
  /** Override element width in px (auto-detected if omitted). */
  width?: number;
  /** Override element height in px (auto-detected if omitted). */
  height?: number;
  /** Corner radius in px. `null` = auto-read from CSS `border-radius`. */
  radius?: number | null;
  /** Width of the refractive bezel rim in px. Default: 20. */
  bezelWidth?: number;
  /** Virtual glass depth (affects lateral ray drift). Default: 80. */
  glassThickness?: number;
  /** Index of refraction n₂ (air = 1.0, glass ≈ 1.5). Default: 1.5. */
  refractiveIndex?: number;
  /** Surface height profile of the bezel. Default: `'convexSquircle'`. */
  profile?: Profile;
  /** Pre-displacement Gaussian blur stdDeviation. Default: 0.5. */
  blur?: number;
  /** Post-displacement colour saturation multiplier. Default: 1.3. */
  saturation?: number;
  /** Specular highlight intensity (0–1). Default: 0.8. */
  specularSlope?: number;
  /** SVG filter blend mode. Default: `'screen'`. */
  filterMode?: FilterMode;
  /** Colour fringing at the rim, 0 (none) to 1. Try 0.15. Default: 0. */
  dispersion?: number;
  /**
   * What the glass sits on: an `<img>`, `<video>` or `<canvas>`, or a selector for one.
   * Safari and Firefox need it to refract, because they cannot bend the live page. Media
   * from another origin must be served with CORS headers. Switch, slider and progress
   * ignore it.
   */
  backdrop?: string | Element | null;
  /**
   * `'auto'` uses the live page in Chromium, WebGL elsewhere when there is a `backdrop`,
   * and a frosted blur otherwise. Default: `'auto'`.
   */
  renderer?: Renderer;
}

export type LiquidGlassOptions = GlassOptions;

/** Options shared by every interactive component. */
export interface ControlOptions extends GlassOptions {
  /** Start disabled. Change it later with `handle.disabled`. */
  disabled?: boolean;
  /** Accessible name. Falls back to `aria-label` / `aria-labelledby` on the host element. */
  ariaLabel?: string;
}

/** Options shared by the components that carry a form value. */
export interface FieldOptions extends ControlOptions {
  /** Submit the value under this name with the surrounding form. */
  name?: string;
  /** Block form submission until there is a value. */
  required?: boolean;
}

/** Options shared by the components that wrap a native field. */
export interface NativeFieldOptions extends FieldOptions {
  /** `id` of the inner native field, for use with `<label for>`. */
  id?: string;
}

export interface LiquidButtonOptions extends ControlOptions {
  /** Text to display inside the button. */
  label?: string;
}

export interface LiquidSwitchOptions extends FieldOptions {
  /** Initial checked state. Default: `false`. */
  checked?: boolean;
  /** Form value submitted while checked. Default: `'on'`. */
  value?: string;
}

export interface LiquidSliderOptions extends Omit<FieldOptions, 'required'> {
  min?: number;
  max?: number;
  value?: number;
  step?: number;
}

export interface InitOptions {
  /** Limit the scan to a specific DOM subtree. Default: `document`. */
  root?: Element | Document;
}

// ─── Event maps ───────────────────────────────────────────────────────────────

export interface LiquidGlassEventMap {
  /** Fired when the element is resized. */
  resize: { width: number; height: number };
  /** Fired when `destroy()` is called. */
  destroy: undefined;
}

export interface LiquidButtonEventMap {
  click: MouseEvent;
  mouseenter: MouseEvent;
  mouseleave: MouseEvent;
  mousedown: MouseEvent;
  mouseup: MouseEvent;
  destroy: undefined;
}

export interface LiquidSwitchEventMap {
  /** Fires when the checked state changes. */
  change: { checked: boolean; element: Element };
  destroy: undefined;
}

export interface LiquidSliderEventMap {
  /** Fires continuously while dragging. */
  input: { value: number; element: Element };
  /** Fires once on pointer-up (equivalent to `<input type="range">` change). */
  change: { value: number; element: Element };
  destroy: undefined;
}

// ─── Handle interfaces ────────────────────────────────────────────────────────

/** Returned by `createLiquidGlass()`. */
export interface LiquidGlassHandle {
  readonly element: Element;
  on<K extends keyof LiquidGlassEventMap>(
    event: K,
    fn: (payload: LiquidGlassEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidGlassEventMap>(
    event: K,
    fn?: (payload: LiquidGlassEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidGlassEventMap>(
    event: K,
    fn: (payload: LiquidGlassEventMap[K]) => void,
  ): this;
  /** Rebuild displacement maps (called automatically on resize). */
  refresh(): this;
  destroy(): void;
}

/** Returned by `createLiquidButton()`. */
export interface LiquidButtonHandle {
  readonly element: Element;
  on<K extends keyof LiquidButtonEventMap>(
    event: K,
    fn: (payload: LiquidButtonEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidButtonEventMap>(
    event: K,
    fn?: (payload: LiquidButtonEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidButtonEventMap>(
    event: K,
    fn: (payload: LiquidButtonEventMap[K]) => void,
  ): this;
  setLabel(text: string): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

/** Returned by `createLiquidSwitch()`. */
export interface LiquidSwitchHandle {
  readonly element: Element;
  on<K extends keyof LiquidSwitchEventMap>(
    event: K,
    fn: (payload: LiquidSwitchEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidSwitchEventMap>(
    event: K,
    fn?: (payload: LiquidSwitchEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidSwitchEventMap>(
    event: K,
    fn: (payload: LiquidSwitchEventMap[K]) => void,
  ): this;
  checked: boolean;
  toggle(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

/** Returned by `createLiquidSlider()`. */
export interface LiquidSliderHandle {
  readonly element: Element;
  on<K extends keyof LiquidSliderEventMap>(
    event: K,
    fn: (payload: LiquidSliderEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidSliderEventMap>(
    event: K,
    fn?: (payload: LiquidSliderEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidSliderEventMap>(
    event: K,
    fn: (payload: LiquidSliderEventMap[K]) => void,
  ): this;
  value: number;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Cursor ───────────────────────────────────────────────────────────────────

export interface LiquidCursorEventMap {
  destroy: undefined;
}

export interface LiquidCursorOptions extends GlassOptions {
  /** Diameter of the cursor orb in px. Default: 90. */
  size?: number;
}

/** Returned by `createLiquidCursor()`. */
export interface LiquidCursorHandle {
  readonly element: Element;
  on<K extends keyof LiquidCursorEventMap>(
    event: K,
    fn: (payload: LiquidCursorEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidCursorEventMap>(
    event: K,
    fn?: (payload: LiquidCursorEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidCursorEventMap>(
    event: K,
    fn: (payload: LiquidCursorEventMap[K]) => void,
  ): this;
  destroy(): void;
}

// ─── Input ────────────────────────────────────────────────────────────────────

export interface LiquidInputEventMap {
  focus: FocusEvent;
  blur: FocusEvent;
  input: { value: string; element: Element };
  destroy: undefined;
}

export interface LiquidInputOptions extends NativeFieldOptions {
  placeholder?: string;
  value?: string;
  type?: string;
  /** Native `autocomplete` value, e.g. `'email'`. */
  autocomplete?: string;
}

/** Returned by `createLiquidInput()`. */
export interface LiquidInputHandle {
  readonly element: Element;
  on<K extends keyof LiquidInputEventMap>(
    event: K,
    fn: (payload: LiquidInputEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidInputEventMap>(
    event: K,
    fn?: (payload: LiquidInputEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidInputEventMap>(
    event: K,
    fn: (payload: LiquidInputEventMap[K]) => void,
  ): this;
  value: string;
  focus(): this;
  blur(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Textarea ─────────────────────────────────────────────────────────────────

export interface LiquidTextareaEventMap {
  focus: FocusEvent;
  blur: FocusEvent;
  input: { value: string; element: Element };
  change: { value: string; element: Element };
  destroy: undefined;
}

export interface LiquidTextareaOptions extends NativeFieldOptions {
  placeholder?: string;
  value?: string;
  /** Initial visible row count. Default: 4. */
  rows?: number;
}

/** Returned by `createLiquidTextarea()`. */
export interface LiquidTextareaHandle {
  readonly element: Element;
  on<K extends keyof LiquidTextareaEventMap>(
    event: K,
    fn: (payload: LiquidTextareaEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidTextareaEventMap>(
    event: K,
    fn?: (payload: LiquidTextareaEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidTextareaEventMap>(
    event: K,
    fn: (payload: LiquidTextareaEventMap[K]) => void,
  ): this;
  value: string;
  focus(): this;
  blur(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Select ───────────────────────────────────────────────────────────────────

export interface LiquidSelectOption {
  value: string;
  label: string;
}

export interface LiquidSelectEventMap {
  change: { value: string; label: string; element: Element };
  focus: FocusEvent;
  blur: FocusEvent;
  destroy: undefined;
}

export interface LiquidSelectOptions extends NativeFieldOptions {
  /** Option list. */
  options?: LiquidSelectOption[];
  /** Initially selected value. */
  value?: string;
  /** Placeholder text shown when no option is selected. Default: `'Select…'`. */
  placeholder?: string;
}

/** Returned by `createLiquidSelect()`. */
export interface LiquidSelectHandle {
  readonly element: Element;
  on<K extends keyof LiquidSelectEventMap>(
    event: K,
    fn: (payload: LiquidSelectEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidSelectEventMap>(
    event: K,
    fn?: (payload: LiquidSelectEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidSelectEventMap>(
    event: K,
    fn: (payload: LiquidSelectEventMap[K]) => void,
  ): this;
  value: string;
  setOptions(opts: LiquidSelectOption[]): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Checkbox ─────────────────────────────────────────────────────────────────

export interface LiquidCheckboxEventMap {
  change: { checked: boolean; element: Element };
  destroy: undefined;
}

export interface LiquidCheckboxOptions extends FieldOptions {
  /** Initial checked state. Default: `false`. */
  checked?: boolean;
  /** Form value submitted while checked. Default: `'on'`. */
  value?: string;
  /** Optional text label rendered beside the box. */
  label?: string;
}

/** Returned by `createLiquidCheckbox()`. */
export interface LiquidCheckboxHandle {
  readonly element: Element;
  on<K extends keyof LiquidCheckboxEventMap>(
    event: K,
    fn: (payload: LiquidCheckboxEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidCheckboxEventMap>(
    event: K,
    fn?: (payload: LiquidCheckboxEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidCheckboxEventMap>(
    event: K,
    fn: (payload: LiquidCheckboxEventMap[K]) => void,
  ): this;
  checked: boolean;
  toggle(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Dial ─────────────────────────────────────────────────────────────────────

export interface LiquidDialEventMap {
  change: { angle: number; element: Element };
  destroy: undefined;
}

export interface LiquidDialOptions extends Omit<FieldOptions, 'required'> {
  /** Initial rotation angle in degrees. Default: 0. */
  value?: number;
}

/** Returned by `createLiquidDial()`. */
export interface LiquidDialHandle {
  readonly element: Element;
  on<K extends keyof LiquidDialEventMap>(
    event: K,
    fn: (payload: LiquidDialEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidDialEventMap>(
    event: K,
    fn?: (payload: LiquidDialEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidDialEventMap>(
    event: K,
    fn: (payload: LiquidDialEventMap[K]) => void,
  ): this;
  /** Current angle in degrees. */
  angle: number;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────

export interface LiquidTooltipEventMap {
  show: undefined;
  hide: undefined;
  destroy: undefined;
}

export interface LiquidTooltipOptions extends GlassOptions {
  /** Element that triggers show/hide on hover (required). */
  trigger: string | Element;
  /** Tooltip label text. */
  text?: string;
}

/** Returned by `createLiquidTooltip()`. */
export interface LiquidTooltipHandle {
  readonly element: Element;
  on<K extends keyof LiquidTooltipEventMap>(
    event: K,
    fn: (payload: LiquidTooltipEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidTooltipEventMap>(
    event: K,
    fn?: (payload: LiquidTooltipEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidTooltipEventMap>(
    event: K,
    fn: (payload: LiquidTooltipEventMap[K]) => void,
  ): this;
  show(): this;
  hide(): this;
  toggle(): this;
  setText(text: string): this;
  destroy(): void;
}

// ─── Progress ─────────────────────────────────────────────────────────────────

export interface LiquidProgressEventMap {
  change: { value: number; element: Element };
  destroy: undefined;
}

export interface LiquidProgressOptions extends GlassOptions {
  /** Initial progress 0–100. Default: 0. */
  value?: number;
  /** Accessible name. */
  ariaLabel?: string;
}

/** Returned by `createLiquidProgress()`. */
export interface LiquidProgressHandle {
  readonly element: Element;
  on<K extends keyof LiquidProgressEventMap>(
    event: K,
    fn: (payload: LiquidProgressEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidProgressEventMap>(
    event: K,
    fn?: (payload: LiquidProgressEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidProgressEventMap>(
    event: K,
    fn: (payload: LiquidProgressEventMap[K]) => void,
  ): this;
  /** Progress value 0–100. */
  value: number;
  destroy(): void;
}

// ─── Radio ────────────────────────────────────────────────────────────────────

export interface LiquidRadioOption {
  value: string;
  label: string;
}

export interface LiquidRadioEventMap {
  change: { value: string; element: Element };
  destroy: undefined;
}

export interface LiquidRadioOptions extends FieldOptions {
  options?: LiquidRadioOption[];
  value?: string;
}

/** Returned by `createLiquidRadio()`. */
export interface LiquidRadioHandle {
  readonly element: Element;
  on<K extends keyof LiquidRadioEventMap>(
    event: K,
    fn: (payload: LiquidRadioEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidRadioEventMap>(
    event: K,
    fn?: (payload: LiquidRadioEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidRadioEventMap>(
    event: K,
    fn: (payload: LiquidRadioEventMap[K]) => void,
  ): this;
  value: string;
  setOptions(opts: LiquidRadioOption[]): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── File Upload ──────────────────────────────────────────────────────────────

export interface LiquidFileUploadEventMap {
  change: { files: FileList; element: Element };
  destroy: undefined;
}

export interface LiquidFileUploadOptions extends NativeFieldOptions {
  accept?: string;
  multiple?: boolean;
  placeholder?: string;
}

/** Returned by `createLiquidFileUpload()`. */
export interface LiquidFileUploadHandle {
  readonly element: Element;
  on<K extends keyof LiquidFileUploadEventMap>(
    event: K,
    fn: (payload: LiquidFileUploadEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidFileUploadEventMap>(
    event: K,
    fn?: (payload: LiquidFileUploadEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidFileUploadEventMap>(
    event: K,
    fn: (payload: LiquidFileUploadEventMap[K]) => void,
  ): this;
  readonly files: FileList | null;
  clear(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Date Picker ──────────────────────────────────────────────────────────────

export interface LiquidDatePickerEventMap {
  change: { date: Date | null; value: string; element: Element };
  open: undefined;
  close: undefined;
  destroy: undefined;
}

export interface LiquidDatePickerOptions extends FieldOptions {
  /** Initial selected date as an ISO string `YYYY-MM-DD`. */
  value?: string;
  placeholder?: string;
  /** Minimum selectable date as `YYYY-MM-DD`. */
  min?: string;
  /** Maximum selectable date as `YYYY-MM-DD`. */
  max?: string;
}

/** Returned by `createLiquidDatePicker()`. */
export interface LiquidDatePickerHandle {
  readonly element: Element;
  on<K extends keyof LiquidDatePickerEventMap>(
    event: K,
    fn: (payload: LiquidDatePickerEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidDatePickerEventMap>(
    event: K,
    fn?: (payload: LiquidDatePickerEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidDatePickerEventMap>(
    event: K,
    fn: (payload: LiquidDatePickerEventMap[K]) => void,
  ): this;
  /** ISO date string `YYYY-MM-DD`, or `''` when nothing is selected. */
  value: string;
  /** The selected `Date` object, or `null` when nothing is selected. */
  date: Date | null;
  open(): this;
  close(): this;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export type LiquidCardOptions = GlassOptions;

// ─── Dialog ───────────────────────────────────────────────────────────────────

export interface LiquidDialogEventMap {
  open: undefined;
  /** Fires however the dialog closes: `close()`, Escape, backdrop click or a dialog form. */
  close: { returnValue: string };
  destroy: undefined;
}

export interface LiquidDialogOptions extends GlassOptions {
  /** Close when the area outside is clicked. Default: `true`. */
  closeOnBackdrop?: boolean;
  /** Accessible name. Prefer `aria-labelledby` pointing at the dialog's heading. */
  ariaLabel?: string;
}

/** Returned by `createLiquidDialog()`. */
export interface LiquidDialogHandle {
  readonly element: HTMLDialogElement;
  on<K extends keyof LiquidDialogEventMap>(
    event: K,
    fn: (payload: LiquidDialogEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidDialogEventMap>(
    event: K,
    fn?: (payload: LiquidDialogEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidDialogEventMap>(
    event: K,
    fn: (payload: LiquidDialogEventMap[K]) => void,
  ): this;
  readonly isOpen: boolean;
  open(): this;
  close(returnValue?: string): this;
  destroy(): void;
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────

export interface LiquidTabItem {
  value: string;
  label: string;
  /** Element shown while this tab is active. Leave out for a plain segmented control. */
  panel?: string | Element;
}

export interface LiquidTabsEventMap {
  change: { value: string; element: Element };
  destroy: undefined;
}

export interface LiquidTabsOptions extends ControlOptions {
  items: LiquidTabItem[];
  /** Active tab. Default: the first. */
  value?: string;
}

/** Returned by `createLiquidTabs()`. */
export interface LiquidTabsHandle {
  readonly element: Element;
  on<K extends keyof LiquidTabsEventMap>(
    event: K,
    fn: (payload: LiquidTabsEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidTabsEventMap>(
    event: K,
    fn?: (payload: LiquidTabsEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidTabsEventMap>(
    event: K,
    fn: (payload: LiquidTabsEventMap[K]) => void,
  ): this;
  value: string;
  /** Whether the component ignores user input. */
  disabled: boolean;
  destroy(): void;
}

// ─── Navbar ───────────────────────────────────────────────────────────────────

export interface LiquidNavbarEventMap {
  /** A link was clicked. Call `event.preventDefault()` to route it yourself. */
  navigate: { link: HTMLElement; event: MouseEvent };
  destroy: undefined;
}

export interface LiquidNavbarOptions extends GlassOptions {
  /** Selector for the items the pill follows. Default: `'a, button'`. */
  links?: string;
  /** Stick to the top of the page while scrolling. Default: `false`. */
  sticky?: boolean;
  /** Accessible name, needed when the page has more than one navigation. */
  ariaLabel?: string;
}

/** Returned by `createLiquidNavbar()`. */
export interface LiquidNavbarHandle {
  readonly element: Element;
  on<K extends keyof LiquidNavbarEventMap>(
    event: K,
    fn: (payload: LiquidNavbarEventMap[K]) => void,
  ): this;
  off<K extends keyof LiquidNavbarEventMap>(
    event: K,
    fn?: (payload: LiquidNavbarEventMap[K]) => void,
  ): this;
  once<K extends keyof LiquidNavbarEventMap>(
    event: K,
    fn: (payload: LiquidNavbarEventMap[K]) => void,
  ): this;
  /** Mark a link as the current page. */
  setActive(link: string | Element | null): this;
  destroy(): void;
}

// ─── Union ────────────────────────────────────────────────────────────────────

/** Union of all handle types — returned by `init()`. */
export type AnyHandle =
  | LiquidGlassHandle
  | LiquidButtonHandle
  | LiquidSwitchHandle
  | LiquidSliderHandle
  | LiquidCursorHandle
  | LiquidInputHandle
  | LiquidTextareaHandle
  | LiquidSelectHandle
  | LiquidCheckboxHandle
  | LiquidRadioHandle
  | LiquidFileUploadHandle
  | LiquidDatePickerHandle
  | LiquidDialHandle
  | LiquidTooltipHandle
  | LiquidProgressHandle
  | LiquidDialogHandle
  | LiquidTabsHandle
  | LiquidNavbarHandle;
