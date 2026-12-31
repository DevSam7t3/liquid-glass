/**
 * WebGL renderer for browsers without SVG backdrop filters (Safari, Firefox).
 *
 * No browser lets WebGL read the page behind an element, so the glass bends a copy of a
 * known backdrop: an <img>, <video> or <canvas>. It uses the same displacement and
 * specular maps as the SVG filter, so both renderers bend light the same way.
 *
 * All lenses share one WebGL context, because browsers only allow a handful per page. Each
 * lens copies its result into a small 2D canvas.
 */
import type { FilterMode } from './types.js';

export type BackdropMedia = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

export interface LensMaps {
  disp: ImageData;
  spec: ImageData;
}

export interface LensConfig {
  /** Glass element. Its on-screen box decides what part of the backdrop is behind it. */
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  media: BackdropMedia;
  blur: number;
  saturation: number;
  specularSlope: number;
  filterMode: FilterMode;
  dispersion: number;
  /** WebGL is missing, or the backdrop may not be read (cross-origin without CORS). */
  onFail: (reason: string) => void;
}

export interface Lens {
  setMaps(maps: LensMaps): void;
  setScale(scale: number): void;
  destroy(): void;
}

const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uMedia, uDisp, uSpec;
uniform vec2 uPixels;      // output size in device px
uniform vec2 uSize;        // glass size in its own CSS px
uniform vec4 uBox;         // glass box: xy = offset in the media box, zw = size, in media UV
uniform vec4 uClip;        // visible part of the media, in media UV
uniform float uScale, uBlur, uSaturation, uSlope, uDispersion, uLod;
uniform bool uComposite;
out vec4 color;

const int TAPS = 24;
const float GOLDEN = 2.39996323;

vec4 media(vec2 at) {
  vec2 uv = uBox.xy + at / uSize * uBox.zw;
  if (uv.x < uClip.x || uv.y < uClip.y || uv.x > uClip.z || uv.y > uClip.w) return vec4(0.0);
  return textureLod(uMedia, uv, uLod);
}

vec4 blurred(vec2 at) {
  if (uBlur < 0.05) return media(at);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < TAPS; i++) {
    // Radii that spread the taps like a Gaussian with standard deviation uBlur.
    float r = uBlur * sqrt(-2.0 * log(1.0 - (float(i) + 0.5) / float(TAPS)));
    float a = float(i) * GOLDEN;
    sum += media(at + r * vec2(cos(a), sin(a)));
  }
  return sum / float(TAPS);
}

vec3 saturated(vec3 c) {
  float l = dot(c, vec3(0.213, 0.715, 0.072));
  return clamp(mix(vec3(l), c, uSaturation), 0.0, 1.0);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uPixels.y - gl_FragCoord.y) / uPixels;
  vec2 at = uv * uSize;
  vec2 shift = (texture(uDisp, uv).rg * 255.0 - 128.0) / 255.0 * uScale;

  vec4 base = blurred(at + shift);
  if (uDispersion > 0.0 && dot(shift, shift) > 0.01) {
    base.r = blurred(at + shift * (1.0 + uDispersion)).r;
    base.b = blurred(at + shift * (1.0 - uDispersion)).b;
  }
  if (base.a < 0.004) { color = vec4(0.0); return; }

  vec4 spec = texture(uSpec, uv);
  float glow = spec.a * uSlope;
  vec3 rgb;
  if (uComposite) {
    rgb = mix(base.rgb, saturated(base.rgb), spec.a);
    rgb = mix(rgb, spec.rgb, glow);
  } else {
    vec3 s = saturated(base.rgb);
    rgb = s + spec.rgb * glow * (1.0 - s);
  }
  color = vec4(rgb * base.a, base.a);
}`;

const UNIFORMS = [
  'uMedia',
  'uDisp',
  'uSpec',
  'uPixels',
  'uSize',
  'uBox',
  'uClip',
  'uScale',
  'uBlur',
  'uSaturation',
  'uSlope',
  'uDispersion',
  'uLod',
  'uComposite',
] as const;

/** Rendering above 2x costs four times the pixels for no visible gain. */
const MAX_DPR = 2;
const MAX_CONTEXT_LOSSES = 3;

interface Renderer {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  uniforms: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  maxTexture: number;
  media: Map<BackdropMedia, MediaTexture>;
}

interface MediaTexture {
  texture: WebGLTexture;
  /** Identifies the uploaded frame. Null when the media changes without notice (canvas). */
  frame: string | null;
  mipmapped: boolean;
  /** Raised on every upload, so lenses know to redraw. */
  version: number;
}

interface LensState extends LensConfig {
  maps: LensMaps | null;
  scale: number;
  onScreen: boolean;
  drawn: string;
  owner: Renderer | null;
  disp: WebGLTexture | null;
  spec: WebGLTexture | null;
}

let renderer: Renderer | null = null;
let losses = 0;
const lenses = new Set<LensState>();
let frame: number | null = null;
let observer: IntersectionObserver | null = null;

// ─── Shared context ──────────────────────────────────────────────────────────

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
    throw new Error(gl.getShaderInfoLog(shader) ?? 'shader error');
  return shader;
}

function getRenderer(): Renderer | null {
  if (renderer) return renderer;
  if (losses >= MAX_CONTEXT_LOSSES) return null;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // One triangle that covers the viewport.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Renderer['uniforms'];
  gl.uniform1i(uniforms.uMedia, 0);
  gl.uniform1i(uniforms.uDisp, 1);
  gl.uniform1i(uniforms.uSpec, 2);
  const created: Renderer = {
    gl,
    canvas,
    uniforms,
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    media: new Map(),
  };
  canvas.addEventListener('webglcontextlost', () => {
    if (renderer !== created) return;
    // The next frame builds a fresh context and uploads everything again.
    renderer = null;
    losses++;
    lenses.forEach((l) => (l.drawn = ''));
  });
  renderer = created;
  return created;
}

function createTexture(gl: WebGL2RenderingContext, filter: number): WebGLTexture {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  return texture;
}

// ─── Backdrop media ──────────────────────────────────────────────────────────

function mediaSize(m: BackdropMedia): [number, number] {
  if (m instanceof HTMLImageElement) return [m.naturalWidth, m.naturalHeight];
  if (m instanceof HTMLVideoElement) return [m.videoWidth, m.videoHeight];
  return [m.width, m.height];
}

function isReady(m: BackdropMedia): boolean {
  if (m instanceof HTMLImageElement && !m.complete) return false;
  if (m instanceof HTMLVideoElement && m.readyState < 2) return false;
  return mediaSize(m).every((n) => n > 0);
}

/** Upload the current frame if it changed. Throws SecurityError for tainted media. */
function uploadMedia(r: Renderer, m: BackdropMedia): MediaTexture {
  const { gl } = r;
  let entry = r.media.get(m);
  const [w, h] = mediaSize(m);
  const current =
    m instanceof HTMLImageElement
      ? m.currentSrc || m.src
      : m instanceof HTMLVideoElement
        ? `${m.currentSrc}@${m.currentTime}`
        : null;
  if (entry && current !== null && entry.frame === current) return entry;

  let source: TexImageSource = m;
  if (Math.max(w, h) > r.maxTexture) {
    const shrink = r.maxTexture / Math.max(w, h);
    const small = document.createElement('canvas');
    small.width = Math.floor(w * shrink);
    small.height = Math.floor(h * shrink);
    small.getContext('2d')!.drawImage(m, 0, 0, small.width, small.height);
    source = small;
  }
  gl.activeTexture(gl.TEXTURE0);
  if (!entry) {
    entry = { texture: createTexture(gl, gl.LINEAR), frame: null, mipmapped: false, version: 0 };
    r.media.set(m, entry);
  }
  gl.bindTexture(gl.TEXTURE_2D, entry.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  // Mipmaps keep large photos smooth when shown small. Too slow to rebuild for every frame.
  if (m instanceof HTMLImageElement) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    entry.mipmapped = true;
  }
  entry.frame = current;
  entry.version++;
  return entry;
}

/** One `object-position` part as an offset in px. */
function positionOffset(part: string | undefined, free: number): number {
  const n = parseFloat(part ?? '50%');
  if (!Number.isFinite(n)) return free / 2;
  return part?.endsWith('px') ? n : (n / 100) * free;
}

/** Where the media's pixels are on screen, following `object-fit` and `object-position`. */
function mediaRect(m: BackdropMedia) {
  const box = m.getBoundingClientRect();
  const css = getComputedStyle(m);
  const [mw, mh] = mediaSize(m);
  const contain = Math.min(box.width / mw, box.height / mh);
  const cover = Math.max(box.width / mw, box.height / mh);
  const zoom: Record<string, number> = {
    contain,
    cover,
    none: 1,
    'scale-down': Math.min(1, contain),
  };
  const k = zoom[css.objectFit];
  const width = k === undefined ? box.width : mw * k;
  const height = k === undefined ? box.height : mh * k;
  const [px, py] = css.objectPosition.split(' ');
  return {
    box,
    left: box.left + positionOffset(px, box.width - width),
    top: box.top + positionOffset(py, box.height - height),
    width,
    height,
  };
}

// ─── Drawing ─────────────────────────────────────────────────────────────────

interface MediaFrame {
  media: MediaTexture;
  area: ReturnType<typeof mediaRect>;
}

/** Many lenses usually share a backdrop, so measure and upload it once per frame. */
function mediaFrame(
  r: Renderer,
  m: BackdropMedia,
  cache: Map<BackdropMedia, MediaFrame | null>,
): MediaFrame | null {
  let entry = cache.get(m);
  if (entry === undefined) {
    entry = isReady(m) ? { media: uploadMedia(r, m), area: mediaRect(m) } : null;
    cache.set(m, entry);
  }
  return entry;
}

function drawLens(
  r: Renderer,
  lens: LensState,
  cache: Map<BackdropMedia, MediaFrame | null>,
): void {
  const { gl, uniforms: u } = r;
  const shared = lens.maps && mediaFrame(r, lens.media, cache);
  if (!lens.maps || !shared) return;
  const { media, area } = shared;
  const glass = lens.element.getBoundingClientRect();
  if (glass.width < 1 || glass.height < 1) return;

  if (lens.owner !== r) {
    lens.owner = r;
    lens.disp = lens.spec = null;
  }
  const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
  const w = Math.min(r.maxTexture, Math.max(1, Math.round(glass.width * dpr)));
  const h = Math.min(r.maxTexture, Math.max(1, Math.round(glass.height * dpr)));
  const box = [
    (glass.left - area.left) / area.width,
    (glass.top - area.top) / area.height,
    glass.width / area.width,
    glass.height / area.height,
  ];
  const state = [
    ...box.map((n) => n.toFixed(5)),
    w,
    h,
    lens.scale.toFixed(2),
    media.version,
  ].join();
  if (lens.drawn === state && lens.disp) return;

  if (r.canvas.width < w || r.canvas.height < h) {
    r.canvas.width = Math.max(r.canvas.width, w);
    r.canvas.height = Math.max(r.canvas.height, h);
  }
  if (!lens.disp || !lens.spec) {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    lens.disp = createTexture(gl, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lens.maps.disp);
    lens.spec = createTexture(gl, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lens.maps.spec);
  }
  [media.texture, lens.disp, lens.spec].forEach((texture, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  });

  const { disp } = lens.maps;
  const texelsPerPixel = mediaSize(lens.media)[0] / (area.width * dpr);
  gl.viewport(0, 0, w, h);
  gl.uniform2f(u.uPixels, w, h);
  gl.uniform2f(u.uSize, disp.width, disp.height);
  gl.uniform4f(u.uBox, box[0], box[1], box[2], box[3]);
  gl.uniform4f(
    u.uClip,
    Math.max(0, (area.box.left - area.left) / area.width),
    Math.max(0, (area.box.top - area.top) / area.height),
    Math.min(1, (area.box.right - area.left) / area.width),
    Math.min(1, (area.box.bottom - area.top) / area.height),
  );
  gl.uniform1f(u.uScale, lens.scale);
  gl.uniform1f(u.uBlur, lens.blur);
  gl.uniform1f(u.uSaturation, lens.saturation);
  gl.uniform1f(u.uSlope, lens.specularSlope);
  gl.uniform1f(u.uDispersion, lens.dispersion);
  // Wide blurs read from a coarser mip level, otherwise the taps show as grain.
  const spread = Math.max(1, lens.blur * dpr * 0.8);
  gl.uniform1f(u.uLod, media.mipmapped ? Math.max(0, Math.log2(texelsPerPixel * spread)) : 0);
  gl.uniform1i(u.uComposite, lens.filterMode === 'composite' ? 1 : 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (gl.isContextLost()) return;

  const { canvas } = lens;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  // GL's viewport starts at the bottom left corner.
  ctx.drawImage(r.canvas, 0, r.canvas.height - h, w, h, 0, 0, w, h);
  lens.drawn = state;
}

function tick(): void {
  frame = null;
  const cache = new Map<BackdropMedia, MediaFrame | null>();
  for (const lens of [...lenses]) {
    if (!lens.onScreen) continue;
    try {
      const r = getRenderer();
      if (!r) throw new Error('WebGL 2 is not available');
      drawLens(r, lens, cache);
    } catch (e) {
      remove(lens);
      lens.onFail(e instanceof Error ? e.message : String(e));
    }
  }
  schedule();
}

/**
 * The page can move a lens or its backdrop in ways no event reports (animations, layout),
 * so positions are checked every frame. Frames where nothing changed draw nothing.
 */
function schedule(): void {
  if (frame !== null) return;
  for (const lens of lenses)
    if (lens.onScreen) {
      frame = requestAnimationFrame(tick);
      return;
    }
}

function freeMaps(lens: LensState): void {
  if (lens.owner && lens.owner === renderer) {
    lens.owner.gl.deleteTexture(lens.disp);
    lens.owner.gl.deleteTexture(lens.spec);
  }
  lens.disp = lens.spec = null;
}

function remove(lens: LensState): void {
  if (!lenses.delete(lens)) return;
  observer?.unobserve(lens.element);
  freeMaps(lens);
  if (renderer && ![...lenses].some((l) => l.media === lens.media)) {
    const entry = renderer.media.get(lens.media);
    if (entry) renderer.gl.deleteTexture(entry.texture);
    renderer.media.delete(lens.media);
  }
  if (lenses.size === 0) {
    observer?.disconnect();
    observer = null;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    // Keep the one context for the next lens, but not its pixels.
    if (renderer) renderer.canvas.width = renderer.canvas.height = 1;
  }
}

export function addLens(config: LensConfig): Lens {
  const lens: LensState = {
    ...config,
    maps: null,
    scale: 0,
    onScreen: typeof IntersectionObserver === 'undefined',
    drawn: '',
    owner: null,
    disp: null,
    spec: null,
  };
  lenses.add(lens);
  if (typeof IntersectionObserver !== 'undefined') {
    observer ??= new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) =>
          lenses.forEach((l) => {
            if (l.element === entry.target) l.onScreen = entry.isIntersecting;
          }),
        );
        schedule();
      },
      { rootMargin: '100px' },
    );
    observer.observe(lens.element);
  }
  schedule();
  return {
    setMaps(maps) {
      freeMaps(lens);
      lens.maps = maps;
      lens.drawn = '';
    },
    setScale(scale) {
      lens.scale = scale;
    },
    destroy: () => remove(lens),
  };
}
