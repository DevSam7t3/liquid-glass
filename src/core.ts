import { EventEmitter } from './emitter.js';
import { buildMapImages, imageDataToURL } from './math.js';
import { addLens, type BackdropMedia, type Lens } from './webgl.js';
import {
  nextFilterId,
  createFilterSVG,
  injectImages,
  setScale,
  supportsBackdropFilter,
} from './filter.js';
import type {
  FilterRefs,
  LiquidGlassHandle,
  LiquidGlassEventMap,
  LiquidGlassOptions,
} from './types.js';

// ─── Defaults ────────────────────────────────────────────────────────────────

const DEFAULTS: Required<LiquidGlassOptions> = {
  width: 0, // 0 = auto-detect from element
  height: 0,
  radius: null as unknown as number,
  bezelWidth: 20,
  glassThickness: 80,
  refractiveIndex: 1.5,
  profile: 'convexSquircle',
  blur: 0.5,
  saturation: 1.3,
  specularSlope: 0.8,
  filterMode: 'screen',
  dispersion: 0,
  backdrop: null,
  renderer: 'auto',
};

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Resolve a selector or element, throwing if not found. Always returns Element. */
export function resolveEl(target: string | Element): Element {
  if (typeof target === 'string') {
    const found = document.querySelector(target);
    if (!found) throw new Error(`Liquid Glass: element not found — "${target}"`);
    return found;
  }
  if (target instanceof Element) return target;
  throw new Error(`Liquid Glass: invalid target — expected a CSS selector or Element`);
}

function readRadius(
  el: Element,
  override: number | null | undefined,
  w: number,
  h: number,
): number {
  if (override != null) return override;
  const css = getComputedStyle(el).borderTopLeftRadius;
  const r = parseFloat(css);
  if (!Number.isFinite(r)) return 0;
  // Computed percentages stay percentages, e.g. `border-radius: 50%`.
  return css.trim().split(/\s+/)[0].endsWith('%') ? (r / 100) * Math.min(w, h) : r;
}

// ─── Handle implementation ────────────────────────────────────────────────────

class LiquidGlassHandleImpl extends EventEmitter<LiquidGlassEventMap> implements LiquidGlassHandle {
  readonly element: Element;
  /** @internal */ _setScale: (s: number) => void;
  /** @internal */ _getMaxDisp: () => number;
  private readonly _cleanup: () => void;
  private readonly _rebuild: () => void;

  constructor(
    element: Element,
    setScaleFn: (s: number) => void,
    getMaxDispFn: () => number,
    cleanupFn: () => void,
    rebuildFn: () => void,
  ) {
    super();
    this.element = element;
    this._setScale = setScaleFn;
    this._getMaxDisp = getMaxDispFn;
    this._cleanup = cleanupFn;
    this._rebuild = rebuildFn;
  }

  refresh(): this {
    this._rebuild();
    return this;
  }

  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

// ─── DOM injection ────────────────────────────────────────────────────────────

function resolveBackdrop(target: string | Element): BackdropMedia {
  const el = resolveEl(target);
  if (
    el instanceof HTMLImageElement ||
    el instanceof HTMLVideoElement ||
    el instanceof HTMLCanvasElement
  )
    return el;
  throw new Error('Liquid Glass: backdrop must be an <img>, <video> or <canvas>');
}

function inject(el: Element, backdropFilter: string): HTMLElement {
  if (getComputedStyle(el).position === 'static') {
    (el as HTMLElement).style.position = 'relative';
  }
  const inner = document.createElement('div');
  inner.className = 'lg-inner';
  inner.style.setProperty('-webkit-backdrop-filter', backdropFilter);
  inner.style.setProperty('backdrop-filter', backdropFilter);
  el.insertBefore(inner, el.firstChild);
  return inner;
}

/** Frosted glass for browsers that cannot refract here. */
const BLUR_FILTER = 'blur(8px) saturate(1.4) brightness(1.05)';

// ─── Public factory ───────────────────────────────────────────────────────────

export function createLiquidGlass(
  target: string | Element,
  options: LiquidGlassOptions = {},
): LiquidGlassHandle {
  const el = resolveEl(target); // throws if not found

  const opts = { ...DEFAULTS, ...options };
  const media = opts.backdrop ? resolveBackdrop(opts.backdrop) : null;
  const canUseSvg = supportsBackdropFilter();
  const wanted = opts.renderer === 'auto' ? (canUseSvg ? 'svg' : 'webgl') : opts.renderer;
  const useSvg = wanted === 'svg' && canUseSvg;
  const useWebgl = wanted === 'webgl' && media !== null;
  const filterId = nextFilterId();

  // Own stacking context: keeps the z-index: -1 glass layer above the element's
  // background instead of letting it fall behind the element.
  const style = (el as HTMLElement).style;
  const originalIsolation = style.isolation;
  style.isolation = 'isolate';

  const getSize = () => {
    const w = opts.width || el.clientWidth || 100;
    const h = opts.height || el.clientHeight || 100;
    return { w, h, r: readRadius(el, opts.radius, w, h) };
  };

  const buildFor = ({ w, h, r }: ReturnType<typeof getSize>) =>
    buildMapImages({
      width: w,
      height: h,
      radius: r,
      bezelWidth: opts.bezelWidth,
      glassThickness: opts.glassThickness,
      refractiveIndex: opts.refractiveIndex,
      profile: opts.profile,
    });

  const size = getSize();
  const initial = useSvg || useWebgl ? buildFor(size) : null;
  let currentMaxDisp = initial?.maxDisplacement ?? 0;

  // SVG filter for Chromium, which can bend the live page.
  let svg: SVGSVGElement | null = null;
  let refs: FilterRefs | null = null;
  if (useSvg && initial) {
    ({ svg, refs } = createFilterSVG({
      filterId,
      width: size.w,
      height: size.h,
      blur: opts.blur,
      scale: initial.maxDisplacement,
      saturation: opts.saturation,
      specularSlope: opts.specularSlope,
      filterMode: opts.filterMode,
      dispersion: opts.dispersion,
    }));
    injectImages(refs, imageDataToURL(initial.disp), imageDataToURL(initial.spec));
    el.appendChild(svg);
  }

  const inner = inject(el, useSvg ? `url("#${filterId}")` : BLUR_FILTER);

  // WebGL everywhere else, on top of the blur, which shows wherever the backdrop does not reach.
  let lens: Lens | null = null;
  if (useWebgl && initial) {
    const canvas = document.createElement('canvas');
    canvas.className = 'lg-canvas';
    const surface = document.createElement('div');
    surface.className = 'lg-surface';
    inner.style.overflow = 'hidden';
    inner.append(canvas, surface);
    lens = addLens({
      element: el as HTMLElement,
      canvas,
      media: media as BackdropMedia,
      blur: opts.blur,
      saturation: opts.saturation,
      specularSlope: opts.specularSlope,
      filterMode: opts.filterMode,
      dispersion: opts.dispersion,
      onFail: (reason) => {
        lens = null;
        canvas.remove();
        surface.remove();
        console.warn(`[liquid-glass] falling back to blur: ${reason}`);
      },
    });
    lens.setMaps(initial);
    lens.setScale(currentMaxDisp);
  }

  function applyScale(scale: number): void {
    if (refs) setScale(refs, scale);
    lens?.setScale(scale);
  }

  function rebuild(): void {
    const next = getSize();
    if (refs || lens) {
      const maps = buildFor(next);
      if (refs) {
        // Update feImage dimensions so the displacement/specular maps cover the full element.
        for (const img of [refs.dispImgEl, refs.specImgEl]) {
          img.setAttribute('width', String(next.w));
          img.setAttribute('height', String(next.h));
        }
        injectImages(refs, imageDataToURL(maps.disp), imageDataToURL(maps.spec));
      }
      lens?.setMaps(maps);
      currentMaxDisp = maps.maxDisplacement;
      applyScale(currentMaxDisp);
    }
    handle._emit('resize', { width: next.w, height: next.h });
  }

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(rebuild);
    ro.observe(el);
  }

  const handle = new LiquidGlassHandleImpl(
    el,
    applyScale,
    () => currentMaxDisp,
    () => {
      if (ro) ro.disconnect();
      svg?.remove();
      lens?.destroy();
      inner.remove();
      style.isolation = originalIsolation;
    },
    rebuild,
  );

  return handle;
}
