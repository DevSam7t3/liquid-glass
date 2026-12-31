/**
 * Component regression tests, run in headless Chromium against the UMD bundle.
 * Needs a build first, and `npx playwright install chromium` once.
 */
const assert = require('assert');
const { test, center, run } = require('./harness.cjs');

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

test(
  'keyboard: switch, checkbox, slider, dial and radio',
  '<div id="sw"></div><div id="cb"></div><div id="sl"></div><div id="di"></div><div id="ra"></div>',
  async (page) => {
    await page.evaluate(() => {
      const L = LiquidGlass;
      window.h = {
        sw: L.createLiquidSwitch('#sw'),
        cb: L.createLiquidCheckbox('#cb'),
        sl: L.createLiquidSlider('#sl', { min: 0, max: 50, step: 5, value: 25 }),
        di: L.createLiquidDial('#di'),
        ra: L.createLiquidRadio('#ra', {
          value: 'b',
          options: ['a', 'b', 'c'].map((v) => ({ value: v, label: v })),
        }),
      };
    });
    const press = async (...keys) => {
      for (const k of keys) await page.keyboard.press(k);
    };
    const read = (code) => page.evaluate(code);
    await press('Tab', 'Space');
    assert.strictEqual(await read('h.sw.checked'), true);
    assert.strictEqual(await page.getAttribute('#sw', 'aria-checked'), 'true');
    await press('Tab', 'Enter');
    assert.strictEqual(await read('h.cb.checked'), true);
    await press('Tab', 'ArrowRight');
    assert.strictEqual(await read('h.sl.value'), 30);
    await press('End', 'ArrowDown');
    assert.strictEqual(await page.getAttribute('#sl', 'aria-valuenow'), '45');
    await press('Tab', 'ArrowLeft');
    assert.strictEqual(await read('h.di.angle'), -5);
    assert.strictEqual(await page.getAttribute('#di', 'aria-valuenow'), '355');
    await press('Tab', 'ArrowDown');
    assert.strictEqual(await read('h.ra.value'), 'c');
    await press('ArrowDown');
    assert.strictEqual(await read('h.ra.value'), 'a');
  },
);

test(
  'keyboard: date picker opens, moves, selects and closes',
  '<div id="a"></div><button>next</button>',
  async (page) => {
    await page.evaluate(() => {
      window.dp = LiquidGlass.createLiquidDatePicker('#a', {
        value: '2025-01-31',
        max: '2025-03-10',
      });
    });
    const expanded = () => page.getAttribute('.lg-datepicker-display', 'aria-expanded');
    const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.strictEqual(await expanded(), 'true');
    assert.strictEqual(await focused(), 'Jan 31, 2025');
    await page.keyboard.press('PageDown');
    assert.strictEqual(await focused(), 'Feb 28, 2025');
    await page.keyboard.press('ArrowRight');
    assert.strictEqual(await focused(), 'Mar 1, 2025');
    await page.keyboard.press('PageDown');
    assert.strictEqual(await focused(), 'Mar 10, 2025', 'stays inside max');
    await page.keyboard.press('Escape');
    assert.strictEqual(await expanded(), 'false');
    assert.strictEqual(await page.evaluate(() => window.dp.value), '2025-01-31');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    assert.strictEqual(await page.evaluate(() => window.dp.value), '2025-01-30');
    assert.strictEqual(await expanded(), 'false');
    assert.ok(
      await page.evaluate(() => document.activeElement.classList.contains('lg-datepicker-display')),
    );
  },
);

const FORM = [
  'Switch',
  'Checkbox',
  'Slider',
  'Dial',
  'Input',
  'Textarea',
  'Select',
  'Radio',
  'DatePicker',
];
test(
  'forms: submit, reset, required and disabled',
  `<form id="f">${FORM.map((n) => `<div id="${n}"></div>`).join('')}</form>`,
  async (page) => {
    const r = await page.evaluate((names) => {
      const L = LiquidGlass;
      const options = ['a', 'b'].map((v) => ({ value: v, label: v }));
      const start = {
        Switch: { checked: true, value: 'yes' },
        Checkbox: { checked: false },
        Slider: { value: 20 },
        Dial: { value: 45 },
        Input: { value: 'text' },
        Textarea: { value: 'long' },
        Select: { value: 'a', options },
        Radio: { value: 'b', options },
        DatePicker: { value: '2025-01-15' },
      };
      const h = {};
      for (const n of names) h[n] = L['createLiquid' + n]('#' + n, { name: n, ...start[n] });
      const form = document.getElementById('f');
      const data = () => Object.fromEntries(new FormData(form));
      const first = data();
      h.Switch.checked = false;
      h.Checkbox.checked = true;
      h.Slider.value = 80;
      h.Dial.angle = 90;
      h.Input.value = 'other';
      h.Textarea.value = 'other';
      h.Select.value = 'b';
      h.Radio.value = 'a';
      h.DatePicker.value = '2025-02-02';
      const changed = data();
      form.reset();
      return new Promise((resolve) =>
        setTimeout(() => {
          const reset = data();
          const label = document.querySelector('.lg-select-label').textContent;
          names.forEach((n) => (h[n].disabled = true));
          const disabled = data();
          names.forEach((n) => h[n].destroy());
          const mk = (n, o) => {
            const el = document.createElement('div');
            form.append(el);
            return L['createLiquid' + n](el, { required: true, ...o });
          };
          const cb = mk('Checkbox');
          const ra = mk('Radio', { options });
          const invalid = form.checkValidity();
          cb.checked = true;
          ra.value = 'a';
          resolve({ first, changed, reset, label, disabled, invalid, valid: form.checkValidity() });
        }, 50),
      );
    }, FORM);
    const initial = {
      Switch: 'yes',
      Slider: '20',
      Dial: '45',
      Input: 'text',
      Textarea: 'long',
      Select: 'a',
      Radio: 'b',
      DatePicker: '2025-01-15',
    };
    assert.deepStrictEqual(r.first, initial);
    assert.deepStrictEqual(r.changed, {
      Checkbox: 'on',
      Slider: '80',
      Dial: '90',
      Input: 'other',
      Textarea: 'other',
      Select: 'b',
      Radio: 'a',
      DatePicker: '2025-02-02',
    });
    assert.deepStrictEqual(r.reset, initial);
    assert.strictEqual(r.label, 'a');
    assert.deepStrictEqual(r.disabled, {});
    assert.deepStrictEqual([r.invalid, r.valid], [false, true]);
  },
);

test(
  'disabled controls ignore mouse and keyboard',
  '<button id="b"></button><div id="sw"></div>',
  async (page) => {
    await page.evaluate(() => {
      window.clicks = 0;
      window.b = LiquidGlass.createLiquidButton('#b', { label: 'x', disabled: true });
      window.b.on('click', () => window.clicks++);
      window.sw = LiquidGlass.createLiquidSwitch('#sw', { disabled: true });
    });
    await page.waitForTimeout(200);
    await page.mouse.click(...(await center(page, '#b')));
    await page.mouse.click(...(await center(page, '#sw .lg-switch-thumb')));
    await page.focus('#sw');
    await page.keyboard.press('Space');
    const state = () => page.evaluate(() => [window.clicks, window.sw.checked]);
    assert.deepStrictEqual(await state(), [0, false]);
    await page.evaluate(() => (window.b.disabled = window.sw.disabled = false));
    await page.mouse.click(...(await center(page, '#b')));
    await page.mouse.click(...(await center(page, '#sw .lg-switch-thumb')));
    assert.deepStrictEqual(await state(), [1, true]);
  },
);

test(
  'dropped files respect accept and join the form',
  '<form id="f"><div id="a"></div></form>',
  async (page) => {
    const names = await page.evaluate(() => {
      const up = LiquidGlass.createLiquidFileUpload('#a', { name: 'pic', accept: 'image/*,.pdf' });
      const drop = (...files) => {
        const dataTransfer = new DataTransfer();
        files.forEach(([n, type]) => dataTransfer.items.add(new File(['x'], n, { type })));
        up.element.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true }));
        return new FormData(document.getElementById('f')).get('pic').name;
      };
      return [
        drop(['no.txt', 'text/plain']),
        drop(['no.txt', 'text/plain'], ['ok.pdf', ''], ['b.png', 'image/png']),
      ];
    });
    assert.deepStrictEqual(names, ['', 'ok.pdf']);
  },
);

test('animation speed does not depend on the frame rate', '<div id="a"></div>', async (page) => {
  const widths = await page.evaluate(async () => {
    const real = window.requestAnimationFrame;
    const run = async (hz) => {
      let queue = [];
      let now = 0;
      window.requestAnimationFrame = (fn) => queue.push(fn);
      const el = document.createElement('div');
      document.body.append(el);
      const bar = LiquidGlass.createLiquidProgress(el, { value: 0 });
      bar.value = 100;
      for (; now < 150; now += 1000 / hz) queue.splice(0).forEach((fn) => fn(now));
      const width = parseFloat(el.querySelector('.lg-progress-fill').style.width);
      bar.destroy();
      return width;
    };
    const out = [await run(60), await run(120), await run(240)];
    window.requestAnimationFrame = real;
    return out;
  });
  const spread = Math.max(...widths) - Math.min(...widths);
  assert.ok(widths[0] > 20 && widths[0] < 95 && spread < 12, widths.join(' / '));
});

test('reduced motion jumps to the end state', '<div id="a"></div>', async (page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const width = await page.evaluate(async () => {
    const bar = LiquidGlass.createLiquidProgress('#a', { value: 0 });
    await new Promise((r) => setTimeout(r, 100));
    bar.value = 80;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return document.querySelector('.lg-progress-fill').style.width;
  });
  assert.strictEqual(width, '80%');
});

test(
  'theme tokens and data-lg-theme take effect',
  '<style>#a{--lg-tint:rgb(1, 2, 3);--lg-border:rgb(4, 5, 6)}</style><div id="a"></div><div data-lg-theme="light"><div id="b"></div></div>',
  async (page) => {
    const r = await page.evaluate(() => {
      LiquidGlass.createLiquidGlass('#a');
      LiquidGlass.createLiquidInput('#b');
      const inner = getComputedStyle(document.querySelector('#a .lg-inner'));
      return [
        inner.backgroundColor,
        inner.boxShadow.includes('rgb(4, 5, 6)'),
        getComputedStyle(document.querySelector('#b input')).color,
      ];
    });
    assert.deepStrictEqual(r, ['rgb(1, 2, 3)', true, 'rgb(15, 23, 42)']);
  },
);

test('no accessibility violations (axe)', '', async (page) => {
  await page.evaluate(() => {
    const L = LiquidGlass;
    const options = ['a', 'b'].map((v) => ({ value: v, label: v }));
    const make = (n, o, tag = 'div') => {
      const el = document.createElement(tag);
      document.body.append(el);
      const name = n === 'Button' ? null : { ariaLabel: n };
      return L['createLiquid' + n](el, { ...name, ...o });
    };
    make('Button', { label: 'Save' }, 'button');
    make('Button', { label: 'Div button' });
    for (const n of ['Switch', 'Slider', 'Dial', 'Progress', 'Input', 'Textarea', 'FileUpload'])
      make(n, { name: n });
    make('Checkbox', { label: 'Agree', name: 'agree', required: true });
    make('Select', { options });
    make('Radio', { options, name: 'r' });
    make('DatePicker', { value: '2025-01-15' }).open();
  });
  await page.waitForTimeout(500);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const found = await page.evaluate(async () => {
    // Contrast depends on the page behind the glass. Page-level rules need a full document.
    const off = ['color-contrast', 'region', 'landmark-one-main', 'page-has-heading-one'];
    const { violations } = await window.axe.run({
      rules: Object.fromEntries(
        [...off, 'document-title', 'html-has-lang'].map((r) => [r, { enabled: false }]),
      ),
    });
    return violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`,
    );
  });
  assert.deepStrictEqual(found, []);
});

run('browser tests');
