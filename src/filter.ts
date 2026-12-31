import type { FilterRefs, FilterSVGConfig, FilterSVGResult, FilterMode } from './types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
let _uid = 0;

export function nextFilterId(prefix = 'lg'): string {
  return `${prefix}-${++_uid}`;
}

// ─── Feature detection ───────────────────────────────────────────────────────

let _supported: boolean | null = null;

export function supportsBackdropFilter(): boolean {
  if (_supported !== null) return _supported;
  const t = document.createElement('div');
  t.style.backdropFilter = 'url(#test)';
  _supported =
    !!(window as Window & { chrome?: unknown }).chrome && t.style.backdropFilter.includes('url');
  return _supported;
}

// ─── SVG helpers ─────────────────────────────────────────────────────────────

function svgEl<T extends SVGElement>(tag: string, attrs: Record<string, string | number> = {}): T {
  const node = document.createElementNS(SVG_NS, tag) as T;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function feImg(id: string, w: number, h: number, result: string): SVGFEImageElement {
  const node = svgEl<SVGFEImageElement>('feImage', {
    id,
    x: 0,
    y: 0,
    width: w,
    height: h,
    result,
    preserveAspectRatio: 'none',
  });
  node.setAttribute('href', '');
  return node;
}

function setHref(node: SVGFEImageElement, url: string): void {
  node.setAttributeNS(XLINK_NS, 'xlink:href', url);
  node.setAttribute('href', url);
}

// ─── Filter builder ───────────────────────────────────────────────────────────

export function createFilterSVG(cfg: FilterSVGConfig): FilterSVGResult {
  const {
    filterId,
    width,
    height,
    blur = 0.5,
    scale = 25,
    saturation = 1.3,
    specularSlope = 0.8,
    filterMode = 'screen' as FilterMode,
    dispersion = 0,
  } = cfg;

  const svg = document.createElementNS(SVG_NS, 'svg') as SVGSVGElement;
  svg.style.cssText = 'width:0;height:0;position:absolute;overflow:hidden;';
  svg.setAttribute('aria-hidden', 'true');

  const defs = document.createElementNS(SVG_NS, 'defs');
  const filter = svgEl<SVGFilterElement>('filter', {
    id: filterId,
    x: '-50%',
    y: '-50%',
    width: '200%',
    height: '200%',
    'color-interpolation-filters': 'sRGB',
  });

  // 1 — pre-displacement blur
  const blurEl = svgEl<SVGFEGaussianBlurElement>('feGaussianBlur', {
    in: 'SourceGraphic',
    stdDeviation: blur,
    result: 'blurred',
  });
  filter.appendChild(blurEl);

  // 2 — displacement map image
  const dispImgEl = feImg(`${filterId}-di`, width, height, 'displacement_map');
  filter.appendChild(dispImgEl);

  // 3 — displacement
  const displace = (by: number, result: string) => {
    const node = svgEl<SVGFEDisplacementMapElement>('feDisplacementMap', {
      in: 'blurred',
      in2: 'displacement_map',
      scale: by,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result,
    });
    filter.appendChild(node);
    return node;
  };

  let dispMapEl: SVGFEDisplacementMapElement;
  let dispersed: FilterRefs['dispersed'];
  if (dispersion > 0) {
    // Real glass bends blue and red by different amounts. Displace each channel on its
    // own, keep only that channel, then add the three together.
    const channel = (from: string, row: number) => {
      const values = [0, 1, 2]
        .map((i) => [0, 1, 2, 3, 4].map((j) => (i === row && j === row ? 1 : 0)).join(' '))
        .concat('0 0 0 1 0')
        .join(' ');
      filter.appendChild(
        svgEl('feColorMatrix', { in: from, type: 'matrix', values, result: `${from}_only` }),
      );
    };
    const add = (a: string, b: string, result: string) =>
      filter.appendChild(
        svgEl('feComposite', { in: a, in2: b, operator: 'arithmetic', k2: 1, k3: 1, result }),
      );
    const red = displace(scale * (1 + dispersion), 'red');
    channel('red', 0);
    dispMapEl = displace(scale, 'green');
    channel('green', 1);
    const blue = displace(scale * (1 - dispersion), 'blue');
    channel('blue', 2);
    add('red_only', 'green_only', 'red_green');
    add('red_green', 'blue_only', 'displaced');
    dispersed = { red, blue, amount: dispersion };
  } else {
    dispMapEl = displace(scale, 'displaced');
  }

  // 4 — saturation
  const satEl = svgEl<SVGFEColorMatrixElement>('feColorMatrix', {
    in: 'displaced',
    type: 'saturate',
    values: saturation,
    result: 'displaced_saturated',
  });
  filter.appendChild(satEl);

  // 5 — specular image
  const specImgEl = feImg(`${filterId}-si`, width, height, 'specular_layer');
  filter.appendChild(specImgEl);

  if (filterMode === 'composite') {
    filter.appendChild(
      svgEl('feComposite', {
        in: 'displaced_saturated',
        in2: 'specular_layer',
        operator: 'in',
        result: 'specular_saturated',
      }),
    );
    const tr = svgEl('feComponentTransfer', { in: 'specular_layer', result: 'specular_faded' });
    const fa = svgEl('feFuncA', { type: 'linear', slope: specularSlope });
    tr.appendChild(fa);
    filter.appendChild(tr);
    filter.appendChild(
      svgEl('feBlend', {
        in: 'specular_saturated',
        in2: 'displaced',
        mode: 'normal',
        result: 'withSaturation',
      }),
    );
    filter.appendChild(
      svgEl('feBlend', {
        in: 'specular_faded',
        in2: 'withSaturation',
        mode: 'normal',
      }),
    );
  } else {
    const tr = svgEl('feComponentTransfer', { in: 'specular_layer', result: 'specular_faded' });
    tr.appendChild(svgEl('feFuncA', { type: 'linear', slope: specularSlope }));
    filter.appendChild(tr);
    filter.appendChild(
      svgEl('feBlend', {
        in: 'specular_faded',
        in2: 'displaced_saturated',
        mode: 'screen',
      }),
    );
  }

  defs.appendChild(filter);
  svg.appendChild(defs);

  const refs: FilterRefs = { dispImgEl, specImgEl, dispMapEl, blurEl, satEl };
  if (dispersed) refs.dispersed = dispersed;
  return { svg, refs };
}

export function injectImages(refs: FilterRefs, dispUrl: string, specUrl: string): void {
  setHref(refs.dispImgEl, dispUrl);
  setHref(refs.specImgEl, specUrl);
}

export function setScale(refs: FilterRefs, scale: number): void {
  refs.dispMapEl.setAttribute('scale', String(scale));
  if (refs.dispersed) {
    const { red, blue, amount } = refs.dispersed;
    red.setAttribute('scale', String(scale * (1 + amount)));
    blue.setAttribute('scale', String(scale * (1 - amount)));
  }
}
