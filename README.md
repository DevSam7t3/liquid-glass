<p align="center">
  <img alt="header" src="https://shieldcn.dev/header/dots.svg?title=%40avenra%2Fliquid-glass&amp;subtitle=A+delightful+liquid+glass+component+library&amp;logo=https%3A%2F%2Fdocs.avenra.online%2Flogo.png&amp;mode=dark&amp;image=https%3A%2F%2Fimages.unsplash.com%2Fphoto-1462331940025-496dfbfc7564%3Fw%3D1600%26q%3D70%26fit%3Dcrop%26fm%3Djpg&amp;overlay=1" />
</p>

<p align="center">
  <a href="https://github.com/DevSam7t3/liquid-glass/actions"><img alt="CI" src="https://shieldcn.dev/github/DevSam7t3/liquid-glass/ci.svg?theme=zinc&amp;split=true&amp;logo=github" /></a>
  <a href="https://www.npmjs.com/package/@avenra/liquid-glass"><img alt="version" src="https://shieldcn.dev/npm/@avenra/liquid-glass.svg?split=true" /></a>
  <a href="https://www.npmjs.com/package/@avenra/liquid-glass"><img alt="license" src="https://shieldcn.dev/npm/license/@avenra/liquid-glass.svg?split=true" /></a>
</p>

<p align="center">
  <img alt="chart" src="https://shieldcn.dev/chart/npm/%40avenra/liquid-glass.svg?bg=transparent&amp;logo=false" />
</p>

Physics-based liquid glass UI effect for the web. Snell's law refraction baked into an SVG displacement map, specular rim light, spring animations — zero runtime dependencies.

> **Browser note:** Chrome and Edge bend the live page. Safari and Firefox cannot, so there you name an image, video or canvas as the [`backdrop`](#safari-and-firefox) and get the same refraction through WebGL. Without one they show frosted blur.

---

## Install

```bash
npm install @avenra/liquid-glass
```

```html
<!-- CDN (production) -->
<script src="https://cdn.jsdelivr.net/npm/@avenra/liquid-glass/dist/liquid-glass.umd.min.js"></script>
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/@avenra/liquid-glass/styles/liquid-glass.css"
/>
```

---

## Quick start

### npm / bundler

```ts
import { createLiquidButton, createLiquidSwitch, createLiquidSlider } from '@avenra/liquid-glass';
import '@avenra/liquid-glass/styles';

const btn = createLiquidButton('#myBtn', { label: 'Save' });
btn.on('click', (e: MouseEvent) => console.log('clicked'));

const sw = createLiquidSwitch('#toggle', { checked: false });
sw.on('change', ({ checked }) => console.log('switch:', checked));

const sl = createLiquidSlider('#slider', { min: 0, max: 100, value: 50 });
sl.on('input', ({ value }) => updateVolume(value));
sl.on('change', ({ value }) => savePreference(value)); // fires on release
```

### CDN / script tag

```html
<script src="https://cdn.jsdelivr.net/npm/@avenra/liquid-glass/dist/liquid-glass.umd.min.js"></script>
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/@avenra/liquid-glass/styles/liquid-glass.css"
/>
<button id="btn"></button>
<script>
  const { createLiquidButton } = LiquidGlass;
  createLiquidButton('#btn', { label: 'Click me' }).on('click', () => alert('hello'));
</script>
```

### Zero-JS — data attributes

```html
<button data-liquid-button data-label="Subscribe"></button>
<div data-liquid-switch data-checked="true"></div>
<div data-liquid-slider data-min="0" data-max="100" data-value="50"></div>
<div data-liquid-glass></div>
```

```js
import { init } from '@avenra/liquid-glass';
const handles = init(); // scans document and applies everything
```

---

## React

React components ship in the same package. React 17 or newer is an optional peer dependency.

```tsx
import { LiquidButton, LiquidSlider, LiquidSwitch } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export function Settings() {
  const [volume, setVolume] = useState(50);
  return (
    <form>
      <LiquidSwitch name="wifi" defaultChecked aria-label="Wi-Fi" />
      <LiquidSlider value={volume} onValueChange={setVolume} aria-label="Volume" />
      <LiquidButton type="submit">Save</LiquidButton>
    </form>
  );
}
```

| Component                                       | Value props                                      | Callbacks                            |
| ----------------------------------------------- | ------------------------------------------------ | ------------------------------------ |
| `LiquidGlass`, `LiquidCursor`                   | —                                                | `onResize` (glass only)              |
| `LiquidButton`                                  | —                                                | `onClick` and other DOM events       |
| `LiquidSwitch`, `LiquidCheckbox`                | `checked` / `defaultChecked`                     | `onCheckedChange`                    |
| `LiquidSlider`                                  | `value` / `defaultValue`                         | `onValueChange`, `onValueCommit`     |
| `LiquidDial`, `LiquidRadio`                     | `value` / `defaultValue`                         | `onValueChange`                      |
| `LiquidInput`, `LiquidTextarea`, `LiquidSelect` | `value` / `defaultValue`                         | `onValueChange`, `onFocus`, `onBlur` |
| `LiquidDatePicker`                              | `value` / `defaultValue`                         | `onValueChange`, `onOpenChange`      |
| `LiquidFileUpload`                              | —                                                | `onFilesChange`                      |
| `LiquidProgress`                                | `value`                                          | —                                    |
| `LiquidCard`, `LiquidNavbar`                    | —                                                | —                                    |
| `LiquidDialog`                                  | `open`                                           | `onOpenChange`                       |
| `LiquidTabs`                                    | `items` with `content`, `value` / `defaultValue` | `onValueChange`                      |
| `LiquidTooltip`                                 | `text`, one child as the trigger                 | `onOpenChange`                       |

Every component also takes the options from the API reference as props, a `ref` to its host element, and a `handleRef` for the imperative handle. Changing an option such as `max` or `bezelWidth` rebuilds the component and keeps its current value. The components work in StrictMode and are marked `'use client'` for Next.js.

---

## Safari and Firefox

Point the glass at the media it sits on:

```html
<img id="hero" src="/hero.jpg" />
<div id="card">Hello</div>
```

```ts
createLiquidCard('#card', { backdrop: '#hero', dispersion: 0.15 });
```

In React, pass a ref: `<LiquidCard backdrop={heroRef}>`.

- `backdrop` takes an `<img>`, `<video>` or `<canvas>`, or a selector for one. Videos and canvases stay live.
- `object-fit` and `object-position` are followed. Rotated glass or media is not.
- Only the media bends. Page text between the glass and the media does not show through the glass.
- Media from another origin needs CORS: set `crossorigin="anonymous"` and serve it with the right header. Otherwise the glass falls back to blur and logs a warning.
- Switch, slider and progress ignore `backdrop`, because their glass sits on their own track.
- Chrome and Edge ignore it too, unless you set `renderer: 'webgl'`.

---

## Forms

Switch, checkbox, slider, dial, input, textarea, select, radio, file upload and date picker take part in normal HTML forms:

```ts
createLiquidSwitch('#wifi', { name: 'wifi', value: 'yes' });
createLiquidRadio('#plan', { name: 'plan', required: true, options });
const email = createLiquidInput('#email', { name: 'email', type: 'email', id: 'email-field' });
email.disabled = true;
```

| Option     | Type      | Description                                                                             |
| ---------- | --------- | --------------------------------------------------------------------------------------- |
| `name`     | `string`  | Submit the value under this name                                                        |
| `required` | `boolean` | Block submission until there is a value (not on slider and dial, which always have one) |
| `disabled` | `boolean` | Ignore user input. Also a property on the handle, and available on buttons              |
| `id`       | `string`  | `id` for the inner field of input, textarea, select and file upload, for `<label for>`  |

Resetting the form puts every component back to its starting value.

---

## Accessibility

Every control works with the keyboard and exposes its role and state. Name controls that have no visible label with the `ariaLabel` option, or with `aria-label` / `aria-labelledby` on the element.

| Component        | Keys                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------ |
| Switch, checkbox | Space, Enter                                                                         |
| Slider           | Arrows, Page Up / Down, Home, End                                                    |
| Dial             | Arrows (5°), Page Up / Down (45°), Home                                              |
| Radio            | Arrows move and select                                                               |
| Date picker      | Enter, Space or Down opens. Arrows, Page Up / Down, Home and End move. Escape closes |
| Tooltip          | Shown on focus. Escape hides it                                                      |

With `prefers-reduced-motion`, components jump to their end state instead of animating.

---

## Theming — CSS custom properties

Override these in your stylesheet to skin every glass element without touching JS:

```css
:root {
  /* Glass surface: off by default */
  --lg-tint: rgba(255, 255, 255, 0.05); /* glass body fill */
  --lg-border: rgba(255, 255, 255, 0.2); /* 1px edge */
  --lg-shadow-out: 0 10px 30px rgba(0, 0, 0, 0.3); /* drop shadow (not on buttons) */
  --lg-shadow-hi: inset 0 2px 5px rgba(255, 255, 255, 0.25); /* top highlight (not on buttons) */
  --lg-shadow-lo: inset 0 -2px 5px rgba(0, 0, 0, 0.15); /* bottom shade (not on buttons) */

  --lg-fg: 255 255 255; /* text, icons and tracks, as RGB channels */
  --lg-popup: rgba(10, 10, 15, 0.72); /* calendar background */
  --lg-well: rgba(0, 0, 0, 0.3); /* progress track */
  --lg-accent: #3b82f6; /* slider and progress gradient start */
  --lg-accent-2: #60a5fa; /* gradient end */
  --lg-focus: #60a5fa; /* keyboard focus ring */
}
```

On a light background, set `data-lg-theme="light"` on `<html>` or any container. Use `"auto"` to follow the system setting, and `"dark"` to switch back inside a light container.

---

## API Reference

### Common options (all components inherit these)

| Option             | Type                                                    | Default            | Description                                                     |
| ------------------ | ------------------------------------------------------- | ------------------ | --------------------------------------------------------------- |
| `bezelWidth`       | `number`                                                | `20`               | Refractive bezel rim width in px                                |
| `glassThickness`   | `number`                                                | `80`               | Virtual glass depth (larger = more lateral ray drift)           |
| `refractiveIndex`  | `number`                                                | `1.5`              | Index of refraction n₂ (1.0 = no bend, 2.0 = strong)            |
| `profile`          | `'convexSquircle' \| 'convexCircle' \| 'concave' \| fn` | `'convexSquircle'` | Bezel surface shape                                             |
| `blur`             | `number`                                                | `0.5`              | Pre-displacement Gaussian blur stdDeviation                     |
| `saturation`       | `number`                                                | `1.3`              | Post-displacement colour saturation multiplier                  |
| `specularSlope`    | `number`                                                | `0.8`              | Specular highlight intensity 0–1                                |
| `filterMode`       | `'screen' \| 'composite'`                               | `'screen'`         | SVG filter blend pipeline                                       |
| `dispersion`       | `number`                                                | `0`                | Colour fringing at the rim, 0 to 1. Try `0.15`                  |
| `backdrop`         | `string \| Element`                                     | none               | Image, video or canvas behind the glass, for Safari and Firefox |
| `renderer`         | `'auto' \| 'svg' \| 'webgl' \| 'blur'`                  | `'auto'`           | Force a renderer                                                |
| `width` / `height` | `number`                                                | auto               | Override element dimensions for map generation                  |
| `radius`           | `number \| null`                                        | auto               | Corner radius override (null = read from CSS)                   |

### Common handle API (every factory returns this)

```ts
handle.on(event, fn); // subscribe — returns handle (chainable)
handle.off(event, fn); // unsubscribe a specific listener
handle.once(event, fn); // subscribe once — auto-removed after first fire
handle.destroy(); // clean up all injected DOM and stop animations
```

All events include a `destroy` event fired when `destroy()` is called.

---

### `createLiquidGlass(target, options?)`

Apply the glass effect to any element.

```ts
const glass = createLiquidGlass('#myCard', {
  bezelWidth: 24,
  glassThickness: 120,
  refractiveIndex: 2.0,
});

glass.on('resize', ({ width, height }) => console.log(width, height));
glass.refresh(); // rebuild maps (auto-called on resize)
glass.destroy();
```

| Event     | Payload                             |
| --------- | ----------------------------------- |
| `resize`  | `{ width: number; height: number }` |
| `destroy` | —                                   |

---

### `createLiquidButton(target, options?)`

```ts
const btn = createLiquidButton('#myBtn', { label: 'Save Changes' });
btn.on('click', (e: MouseEvent) => handleSave(e));
btn.setLabel('Saved ✓');
btn.destroy();
```

| Option  | Type     | Description |
| ------- | -------- | ----------- |
| `label` | `string` | Button text |

| Event                       | Payload      |
| --------------------------- | ------------ |
| `click`                     | `MouseEvent` |
| `mouseenter` / `mouseleave` | `MouseEvent` |
| `mousedown` / `mouseup`     | `MouseEvent` |
| `destroy`                   | —            |

---

### `createLiquidSwitch(target, options?)`

```ts
const sw = createLiquidSwitch('#toggle', { checked: true });
sw.on('change', ({ checked }) => applyTheme(checked));
sw.checked = false; // programmatic setter
sw.toggle();
sw.destroy();
```

| Option    | Type      | Default |
| --------- | --------- | ------- |
| `checked` | `boolean` | `false` |

| Event     | Payload                                  |
| --------- | ---------------------------------------- |
| `change`  | `{ checked: boolean; element: Element }` |
| `destroy` | —                                        |

---

### `createLiquidSlider(target, options?)`

```ts
const sl = createLiquidSlider('#slider', { min: 0, max: 100, value: 50, step: 5 });
sl.on('input', ({ value }) => updateUI(value)); // while dragging
sl.on('change', ({ value }) => saveToServer(value)); // on release
sl.value = 75; // programmatic setter
sl.disabled = true;
sl.destroy();
```

| Option        | Type     | Default     |
| ------------- | -------- | ----------- |
| `min` / `max` | `number` | `0` / `100` |
| `value`       | `number` | `50`        |
| `step`        | `number` | `1`         |

| Event     | Payload                               |
| --------- | ------------------------------------- |
| `input`   | `{ value: number; element: Element }` |
| `change`  | `{ value: number; element: Element }` |
| `destroy` | —                                     |

---

### `createLiquidCursor(container, options?)`

Glass orb that replaces the system cursor inside `container`. The orb grows on hover, shrinks on click.

```ts
const cursor = createLiquidCursor('#stage', { size: 90 });
cursor.destroy(); // restores the default cursor
```

| Option | Type     | Default |
| ------ | -------- | ------- |
| `size` | `number` | `90`    |

---

### `createLiquidInput(target, options?)`

Glass-wrapped `<input>` with micro-vibration on each keystroke and scale spring on focus.

```ts
const inp = createLiquidInput('#searchBox', {
  placeholder: 'Search…',
  type: 'text',
});
inp.on('input', ({ value }) => runSearch(value));
inp.on('focus', () => showSuggestions());
inp.value = 'prefilled text'; // getter/setter
inp.focus();
inp.destroy();
```

| Option        | Type     | Default  |
| ------------- | -------- | -------- |
| `placeholder` | `string` | `''`     |
| `value`       | `string` | `''`     |
| `type`        | `string` | `'text'` |

| Event     | Payload                               |
| --------- | ------------------------------------- |
| `focus`   | `FocusEvent`                          |
| `blur`    | `FocusEvent`                          |
| `input`   | `{ value: string; element: Element }` |
| `destroy` | —                                     |

---

### `createLiquidDial(target, options?)`

Rotary knob — pointer drag spins it continuously.

```ts
const dial = createLiquidDial('#knob', { value: 0 });
dial.on('change', ({ angle }) => setFilter(angle));
dial.angle = 90; // programmatic setter (degrees)
dial.destroy();
```

| Option  | Type               | Default |
| ------- | ------------------ | ------- |
| `value` | `number` (degrees) | `0`     |

| Event     | Payload                               |
| --------- | ------------------------------------- |
| `change`  | `{ angle: number; element: Element }` |
| `destroy` | —                                     |

---

### `createLiquidTooltip(target, options)`

Glass pill that springs above a trigger element on hover/focus.

```ts
// Assuming #myTooltip is positioned relative to its parent:
const tip = createLiquidTooltip('#myTooltip', {
  trigger: '#triggerBtn',
  text: 'More details',
});
tip.on('show', () => {});
tip.show(); // programmatic show
tip.hide(); // programmatic hide
tip.toggle();
tip.setText('Updated text');
tip.destroy();
```

| Option    | Type                | Required |
| --------- | ------------------- | -------- |
| `trigger` | `string \| Element` | ✓        |
| `text`    | `string`            | —        |

| Event           | Payload |
| --------------- | ------- |
| `show` / `hide` | —       |
| `destroy`       | —       |

---

### `createLiquidProgress(target, options?)`

Fluid progress bar with squish animation on value update.

```ts
const bar = createLiquidProgress('#progressBar', { value: 0 });
bar.on('change', ({ value }) => console.log(value + '%'));
bar.value = 65; // triggers spring + squish
bar.destroy();
```

| Option  | Type           | Default |
| ------- | -------------- | ------- |
| `value` | `number` 0–100 | `0`     |

| Event     | Payload                               |
| --------- | ------------------------------------- |
| `change`  | `{ value: number; element: Element }` |
| `destroy` | —                                     |

---

### `createLiquidCard(target, options?)`

Padded, rounded glass panel around existing content. Same handle as `createLiquidGlass`.

---

### `createLiquidDialog(target, options?)`

Modal on a native `<dialog>`, so the browser handles the focus trap, Escape and returning focus.

```ts
const dialog = createLiquidDialog('#confirm'); // must be a <dialog>
dialog.on('close', ({ returnValue }) => console.log(returnValue));
dialog.open();
```

| Option            | Type      | Default |
| ----------------- | --------- | ------- |
| `closeOnBackdrop` | `boolean` | `true`  |

Events: `open`, `close` (`{ returnValue }`), `destroy`. Handle: `open()`, `close(returnValue?)`, `isOpen`.

---

### `createLiquidTabs(target, options)`

Tabs, or a segmented control when the items have no `panel`.

```ts
const tabs = createLiquidTabs('#tabs', {
  ariaLabel: 'Views',
  items: [
    { value: 'list', label: 'List', panel: '#list' },
    { value: 'grid', label: 'Grid', panel: '#grid' },
  ],
});
tabs.on('change', ({ value }) => console.log(value));
```

Handle: `value`, `disabled`. Arrow keys, Home and End switch tabs.

---

### `createLiquidNavbar(target, options?)`

Glass bar around existing links. A pill marks the link with `aria-current` and follows the pointer and focus.

```ts
const nav = createLiquidNavbar('#nav', { sticky: true });
nav.on('navigate', ({ link, event }) => {
  event.preventDefault();
  nav.setActive(link);
});
```

| Option   | Type      | Default       |
| -------- | --------- | ------------- |
| `links`  | `string`  | `'a, button'` |
| `sticky` | `boolean` | `false`       |

---

### `init(options?)`

Scan the DOM for `data-liquid-*` attributes and apply the matching factory automatically.

```ts
import { init } from '@avenra/liquid-glass';

const handles = init(); // whole document
const handles = init({ root: '#myApp' }); // limit to subtree
```

**Supported data attributes:**

| Attribute            | Options via `data-*`                                              |
| -------------------- | ----------------------------------------------------------------- |
| `data-liquid-button` | `data-label`                                                      |
| `data-liquid-switch` | `data-checked`                                                    |
| `data-liquid-slider` | `data-min`, `data-max`, `data-value`, `data-step`                 |
| `data-liquid-glass`  | `data-bezel-width`, `data-refractive-index`, `data-profile`, etc. |

Returns `AnyHandle[]` — one handle per matched element.

---

## TypeScript

All types are exported from the package root:

```ts
import type {
  LiquidGlassHandle,
  LiquidGlassOptions,
  LiquidGlassEventMap,
  LiquidButtonHandle,
  LiquidButtonOptions,
  LiquidButtonEventMap,
  LiquidSwitchHandle,
  LiquidSwitchOptions,
  LiquidSwitchEventMap,
  LiquidSliderHandle,
  LiquidSliderOptions,
  LiquidSliderEventMap,
  LiquidCursorHandle,
  LiquidCursorOptions,
  LiquidInputHandle,
  LiquidInputOptions,
  LiquidInputEventMap,
  LiquidDialHandle,
  LiquidDialOptions,
  LiquidDialEventMap,
  LiquidTooltipHandle,
  LiquidTooltipOptions,
  LiquidTooltipEventMap,
  LiquidProgressHandle,
  LiquidProgressOptions,
  LiquidProgressEventMap,
  AnyHandle,
} from '@avenra/liquid-glass';
```

---

## Advanced — low-level API

Build a fully custom glass component using the raw physics engine:

```ts
import {
  Spring,
  PROFILES,
  buildMaps,
  createFilterSVG,
  injectImages,
  setScale,
  nextFilterId,
  supportsBackdropFilter,
} from '@avenra/liquid-glass';

const { dispUrl, specUrl, maxDisplacement } = buildMaps({
  width: 200,
  height: 140,
  radius: 70,
  bezelWidth: 30,
  glassThickness: 150,
  refractiveIndex: 1.5,
});

const filterId = nextFilterId('my-lens');
const { svg, refs } = createFilterSVG({ filterId, width: 200, height: 140 });
injectImages(refs, dispUrl, specUrl);
myElement.appendChild(svg);

if (supportsBackdropFilter()) {
  innerEl.style.backdropFilter = `url("#${filterId}")`;
}

// Animation loop — spring the displacement scale
const spring = new Spring(maxDisplacement, 300, 20);
spring.setTarget(maxDisplacement * 1.5);
requestAnimationFrame(function loop() {
  setScale(refs, spring.update(1 / 60));
  if (!spring.isSettled()) requestAnimationFrame(loop);
});
```

---

## Browser compatibility

| Feature                                      | Chrome | Edge | Firefox | Safari |
| -------------------------------------------- | ------ | ---- | ------- | ------ |
| Refracts the live page                       | ✓      | ✓    | —       | —      |
| Refracts a `backdrop` image, video or canvas | ✓      | ✓    | ✓       | ✓      |
| Frosted blur without a `backdrop`            | ✓      | ✓    | ✓       | ✓      |

The test suite runs in Chromium, Firefox and WebKit.

---

## Build from source

```bash
npm install
npm run build    # outputs dist/
npm test         # build + Node tests
npx playwright install --only-shell chromium && npm run test:browser
```

## License

MIT

---

## Support

Need help? Please see our [Support Guide](SUPPORT.md).

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

## Security

If you discover a security vulnerability, please see our [Security Policy](SECURITY.md).

## Getting started

Write anything here using **Markdown**. Add headings, lists, code blocks, links, and tables.

```bash
npm install your-package
```
