/**
 * Component regression tests, run in headless Chromium against the UMD bundle.
 * Needs a build first, and `npx playwright install chromium` once.
 */
const assert = require('assert');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const tests = [];
const test = (name, html, fn) => tests.push({ name, html, fn });
const center = async (page, selector) => {
  const b = await page.locator(selector).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test(
  'init() reads slider range as numbers',
  '<div data-liquid-slider data-min="0" data-max="100" data-value="50"></div>',
  async (page) => {
    assert.strictEqual(await page.evaluate(() => LiquidGlass.init()[0].value), 50);
  },
);

test(
  'init() keeps text and date values intact',
  '<div data-liquid-input data-value="2025 Main St"></div>' +
    '<div data-liquid-datepicker data-value="2025-01-15" data-min="2025-01-10"></div>',
  async (page) => {
    const values = await page.evaluate(() => LiquidGlass.init().map((h) => h.value));
    assert.deepStrictEqual(values, ['2025 Main St', '2025-01-15']);
  },
);

test('init() can re-initialise after destroy()', '<div data-liquid-switch></div>', async (page) => {
  const counts = await page.evaluate(() => {
    const first = LiquidGlass.init();
    const whileAlive = LiquidGlass.init().length;
    first[0].destroy();
    return [first.length, whileAlive, LiquidGlass.init().length];
  });
  assert.deepStrictEqual(counts, [1, 0, 1]);
});

test('destroy() removes everything it injected', '', async (page) => {
  const leftovers = await page.evaluate(() => {
    const names = Object.keys(LiquidGlass).filter((k) => /^createLiquid/.test(k));
    return names.flatMap((name) => {
      const el = document.createElement('div');
      document.body.append(el);
      const options = { trigger: document.body, label: 'x' };
      if (/Radio|Select/.test(name)) options.options = [{ value: 'a', label: 'a' }];
      LiquidGlass[name](el, options).destroy();
      return el.children.length || el.style.transform || el.style.opacity ? [name] : [];
    });
  });
  assert.deepStrictEqual(leftovers, []);
});

test('switch works after destroy() and re-create', '<div id="a"></div>', async (page) => {
  await page.evaluate(() => {
    LiquidGlass.createLiquidSwitch('#a').destroy();
    window.sw = LiquidGlass.createLiquidSwitch('#a');
  });
  await page.waitForTimeout(200);
  await page.mouse.click(...(await center(page, '#a .lg-switch-thumb')));
  assert.strictEqual(await page.evaluate(() => window.sw.checked), true);
});

test('slider: track click, drag and decimal steps', '<div id="a"></div>', async (page) => {
  await page.evaluate(() => {
    window.log = [];
    window.sl = LiquidGlass.createLiquidSlider('#a', { min: 0, max: 1, step: 0.1, value: 0.3 });
    window.sl.on('input', (e) => window.log.push(['input', e.value]));
    window.sl.on('change', (e) => window.log.push(['change', e.value]));
  });
  assert.strictEqual(await page.evaluate(() => window.sl.value), 0.3);
  const box = await page.locator('.lg-slider-track').boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.click(box.x + box.width - 2, y);
  assert.deepStrictEqual(await page.evaluate(() => window.log), [
    ['input', 1],
    ['change', 1],
  ]);
  await page.mouse.move(...(await center(page, '.lg-slider-thumb')));
  await page.mouse.down();
  await page.mouse.move(box.x, y);
  await page.mouse.up();
  assert.strictEqual(await page.evaluate(() => window.sl.value), 0);
});

test(
  'focus/open springs grow, then shrink back',
  '<div id="Input"></div><div id="Textarea"></div><div id="Select"></div><div id="DatePicker"></div>',
  async (page) => {
    const scale = (id) =>
      page.evaluate((i) => {
        const m = /scale\(([\d.]+)/.exec(document.getElementById(i).style.transform);
        return m ? Number(m[1]) : 1;
      }, id);
    for (const id of ['Input', 'Textarea', 'Select', 'DatePicker']) {
      await page.evaluate((i) => {
        window.h = LiquidGlass['createLiquid' + i]('#' + i);
        if (i === 'DatePicker') window.h.open();
        else document.querySelector(`#${i} :is(input,textarea,select)`).focus();
      }, id);
      await page.waitForTimeout(700);
      assert.ok((await scale(id)) > 1.01, `${id} did not grow`);
      await page.evaluate((i) => {
        if (i === 'DatePicker') window.h.close();
        else document.activeElement.blur();
      }, id);
      await page.waitForTimeout(700);
      assert.ok(Math.abs((await scale(id)) - 1) < 0.005, `${id} did not shrink back`);
    }
  },
);

test('dial.angle setter turns the knob', '<div id="a"></div>', async (page) => {
  await page.evaluate(() => {
    window.dial = LiquidGlass.createLiquidDial('#a');
    window.dial.angle = 90;
  });
  await page.waitForTimeout(900);
  assert.strictEqual(await page.evaluate(() => window.dial.angle), 90);
  const [knobX, knobY] = await center(page, '.lg-dial-knob');
  const [dotX, dotY] = await center(page, '.lg-dial-indicator');
  assert.ok(dotX - knobX > 40 && Math.abs(dotY - knobY) < 2, 'dot should point right at 90deg');
  // A rotated glass layer stops refracting in Chromium.
  const knob = await page.evaluate(() => document.querySelector('.lg-dial-knob').style.transform);
  assert.ok(!knob.includes('rotate'), knob);
});

test(
  'cursor grows only over interactive elements',
  '<div id="a" style="width:500px;height:300px"><button style="position:absolute;left:300px;top:100px;width:100px;height:60px">x</button></div>',
  async (page) => {
    await page.evaluate(() => LiquidGlass.createLiquidCursor('#a'));
    const { x, y } = await page.locator('#a').boundingBox();
    const scaleAt = async (dx, dy) => {
      await page.mouse.move(x + dx, y + dy, { steps: 3 });
      await page.waitForTimeout(900);
      return page.evaluate(() =>
        Number(/scale\(([\d.]+)/.exec(document.querySelector('.lg-cursor').style.transform)[1]),
      );
    };
    const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `expected ${b}, got ${a}`);
    near(await scaleAt(80, 80), 1);
    near(await scaleAt(350, 130), 1.6);
    near(await scaleAt(80, 80), 1);
  },
);

test(
  'cursor orb is centred on the pointer in any layout',
  '<div id="a" style="width:500px;height:300px;border:10px solid;display:flex;align-items:center;justify-content:center"><p>text</p></div>',
  async (page) => {
    await page.evaluate(() => LiquidGlass.createLiquidCursor('#a'));
    const { x, y } = await page.locator('#a').boundingBox();
    await page.mouse.move(x + 90, y + 80, { steps: 3 });
    await page.waitForTimeout(900);
    const [orbX, orbY] = await center(page, '.lg-cursor');
    assert.ok(Math.abs(orbX - x - 90) < 1, `x is off by ${orbX - x - 90}`);
    assert.ok(Math.abs(orbY - y - 80) < 1, `y is off by ${orbY - y - 80}`);
  },
);

test(
  'glass sits behind content, except over the progress fill',
  '<div id="card" style="background:#fff;padding:30px"><span>Readable</span></div><div id="bar"></div>',
  async (page) => {
    const top = await page.evaluate(() => {
      LiquidGlass.createLiquidGlass('#card');
      LiquidGlass.createLiquidProgress('#bar', { value: 100 });
      // Make the layers hit-testable, so elementFromPoint reports the paint order.
      document
        .querySelectorAll('.lg-inner, .lg-progress-fill')
        .forEach((n) => (n.style.pointerEvents = 'auto'));
      const at = (selector) => {
        const b = document.querySelector(selector).getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + 20, b.top + b.height / 2);
        return hit.className || hit.tagName;
      };
      const card = document.querySelector('#card').getBoundingClientRect();
      return {
        text: at('#card span'),
        background: document.elementFromPoint(card.left + 5, card.top + 5).className,
        bar: at('#bar'),
      };
    });
    assert.deepStrictEqual(top, { text: 'SPAN', background: 'lg-inner', bar: 'lg-inner' });
  },
);

test(
  'pill, percentage and square corners all refract',
  '<div id="pill" style="width:200px;height:60px;border-radius:9999px"></div>' +
    '<div id="pct" style="width:60px;height:60px;border-radius:50%"></div>',
  async (page) => {
    const r = await page.evaluate(() => {
      const L = LiquidGlass;
      const map = L.compute1D(80, 20, 'convexSquircle', 1.5);
      const px = (radius) =>
        Array.from(L.compute2D(200, 60, radius, 20, L.maxDisp(map), map).data).join();
      const flat = (w, h) => {
        const d = L.compute2D(w, h, 30, 20, 1, [0]);
        return L.imageDataToURL(d);
      };
      const rendered = (id, w, h) => {
        L.createLiquidGlass('#' + id);
        return document.querySelector(`#${id} feImage`).getAttribute('href') !== flat(w, h);
      };
      const at = (x, y) => {
        const d = L.compute2D(200, 60, 0, 20, L.maxDisp(map), map).data;
        const i = (y * 200 + x) * 4;
        return [d[i], d[i + 1]];
      };
      return {
        clamped: px(9999) === px(30),
        pill: rendered('pill', 200, 60),
        pct: rendered('pct', 60, 60),
        left: at(1, 30),
        right: at(198, 30),
        middle: at(100, 30),
      };
    });
    assert.ok(r.clamped, 'oversized radius should behave like height / 2');
    assert.ok(r.pill && r.pct, 'rendered map must not be flat');
    assert.ok(r.left[0] > 128 && r.right[0] < 128, 'square edges bend inwards');
    assert.deepStrictEqual(r.middle, [128, 128]);
  },
);

(async () => {
  console.log('liquid-glass — browser tests\n');
  const browser = await chromium.launch();
  let failed = 0;
  // One page at a time: background tabs do not get animation frames.
  for (const { name, html, fn } of tests) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'warning' && errors.push(m.text()));
    try {
      await page.setContent(`<body style="background:#346">${html}</body>`);
      await page.addStyleTag({ path: path.join(ROOT, 'styles/liquid-glass.css') });
      await page.addScriptTag({ path: path.join(ROOT, 'dist/liquid-glass.umd.js') });
      await fn(page);
      assert.deepStrictEqual(errors, []);
      console.log(`  ok  ${name}`);
    } catch (e) {
      failed++;
      console.error(`  FAIL ${name}\n       ${e.message}`);
    }
    await page.close();
  }
  await browser.close();
  console.log(`\n${tests.length - failed} of ${tests.length} test(s) passed`);
  if (failed) process.exitCode = 1;
})();
