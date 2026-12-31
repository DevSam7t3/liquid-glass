/**
 * Component regression tests, run in headless Chromium against the UMD bundle.
 * Needs a build first, and `npx playwright install chromium` once.
 */
const assert = require('assert');
const { test, center, run } = require('./harness.cjs');

/** Adds a 400x200 image, left half red and right half blue, and waits for it. */
const addImage = (page) =>
  page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 200;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(255, 0, 0)';
    g.fillRect(0, 0, 200, 200);
    g.fillStyle = 'rgb(0, 0, 255)';
    g.fillRect(200, 0, 200, 200);
    const img = new Image();
    img.id = 'bg';
    img.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:200px';
    img.src = c.toDataURL();
    await img.decode();
    document.body.prepend(img);
    // Reads a pixel of the glass canvas, in CSS px from its corner.
    window.pixel = (selector, x, y) => {
      const canvas = document.querySelector(`${selector} .lg-canvas`);
      const k = canvas.width / canvas.clientWidth;
      const d = canvas.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1);
      return [...d.data];
    };
  });
const GLASS = 'position:absolute;left:150px;top:50px;width:100px;height:100px;border-radius:20px';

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
      const el = document.createElement(name === 'createLiquidDialog' ? 'dialog' : 'div');
      document.body.append(el);
      const options = { trigger: document.body, label: 'x', items: [{ value: 'a', label: 'a' }] };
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
    // Waits for the result, since slow machines draw few frames per second.
    const scaleIs = (id, min, max, message) =>
      page
        .waitForFunction(
          ([i, lo, hi]) => {
            const m = /scale\(([\d.]+)/.exec(document.getElementById(i).style.transform);
            const v = m ? Number(m[1]) : 1;
            return v > lo && v < hi;
          },
          [id, min, max],
          { timeout: 8000 },
        )
        .catch(() => assert.fail(`${id} ${message}`));
    for (const id of ['Input', 'Textarea', 'Select', 'DatePicker']) {
      await page.evaluate((i) => {
        window.h = LiquidGlass['createLiquid' + i]('#' + i);
        if (i === 'DatePicker') window.h.open();
        else document.querySelector(`#${i} :is(input,textarea,select)`).focus();
      }, id);
      await scaleIs(id, 1.01, 1.2, 'did not grow');
      await page.evaluate((i) => {
        if (i === 'DatePicker') window.h.close();
        else document.activeElement.blur();
      }, id);
      await scaleIs(id, 0.995, 1.005, 'did not shrink back');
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
  '<div id="pill" style="position:absolute;left:100px;top:50px;width:200px;height:60px;border-radius:9999px"></div>' +
    '<div id="pct" style="position:absolute;left:170px;top:120px;width:60px;height:60px;border-radius:50%"></div>',
  async (page) => {
    await addImage(page);
    const r = await page.evaluate(async () => {
      const L = LiquidGlass;
      const map = L.compute1D(80, 20, 'convexSquircle', 1.5);
      const px = (radius) =>
        Array.from(L.compute2D(200, 60, radius, 20, L.maxDisp(map), map).data).join();
      // The CSS radius has to give the same picture as the equivalent radius in px.
      const sameAs30px = async (id) => {
        const shots = [];
        for (const radius of [null, 30]) {
          const h = L.createLiquidGlass('#' + id, { renderer: 'webgl', backdrop: '#bg', radius });
          await new Promise((res) => setTimeout(res, 300));
          shots.push(document.querySelector(`#${id} .lg-canvas`).toDataURL());
          h.destroy();
        }
        return shots[0] === shots[1];
      };
      const at = (x, y) => {
        const d = L.compute2D(200, 60, 0, 20, L.maxDisp(map), map).data;
        const i = (y * 200 + x) * 4;
        return [d[i], d[i + 1]];
      };
      return {
        clamped: px(9999) === px(30),
        pill: await sameAs30px('pill'),
        pct: await sameAs30px('pct'),
        left: at(1, 30),
        right: at(198, 30),
        middle: at(100, 30),
      };
    });
    assert.ok(r.clamped, 'oversized radius should behave like height / 2');
    assert.ok(r.pill && r.pct, 'CSS radius should be read');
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
    make('Tabs', { items: options });
    make('Card', { ariaLabel: undefined }).element.textContent = 'Card';
    const nav = document.createElement('nav');
    nav.innerHTML = '<a href="#" aria-current="page">Home</a>';
    document.body.append(nav);
    L.createLiquidNavbar(nav);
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

test(
  'webgl: draws the backdrop behind the glass, bends it and follows movement',
  `<div id="a" style="${GLASS}"></div>`,
  async (page) => {
    await addImage(page);
    await page.evaluate(() => {
      const flat = {
        renderer: 'webgl',
        backdrop: '#bg',
        blur: 0,
        saturation: 1,
        specularSlope: 0,
        glassThickness: 300,
      };
      window.g = LiquidGlass.createLiquidGlass('#a', flat);
    });
    await page.waitForTimeout(400);
    const [left, right, rim] = await page.evaluate(() => [
      pixel('#a', 40, 50),
      pixel('#a', 60, 50),
      pixel('#a', 2, 50),
    ]);
    assert.deepStrictEqual(left, [255, 0, 0, 255]);
    assert.deepStrictEqual(right, [0, 0, 255, 255]);
    assert.deepStrictEqual(
      rim,
      [0, 0, 255, 255],
      'the left rim shows light bent from the right half',
    );
    await page.evaluate(() => (document.getElementById('a').style.left = '20px'));
    await page.waitForTimeout(200);
    assert.deepStrictEqual(await page.evaluate(() => pixel('#a', 60, 50)), [255, 0, 0, 255]);
    await page.evaluate(() => window.g.destroy());
    assert.strictEqual(await page.locator('.lg-canvas').count(), 0);
  },
);

test(
  'webgl: canvas backdrops stay live, and many lenses share one context',
  '<canvas id="bg" width="200" height="200" style="position:absolute;left:0;top:0"></canvas><div id="all"></div>',
  async (page) => {
    const count = await page.evaluate(async () => {
      const g = document.getElementById('bg').getContext('2d');
      g.fillStyle = 'rgb(0, 128, 0)';
      g.fillRect(0, 0, 200, 200);
      for (let i = 0; i < 40; i++) {
        const el = document.createElement('div');
        el.style.cssText = `position:absolute;left:${(i % 8) * 24}px;top:${Math.floor(i / 8) * 24}px;width:22px;height:22px`;
        document.getElementById('all').append(el);
        LiquidGlass.createLiquidGlass(el, {
          renderer: 'webgl',
          backdrop: '#bg',
          saturation: 1,
          bezelWidth: 4,
        });
      }
      await new Promise((r) => setTimeout(r, 400));
      g.fillStyle = 'rgb(200, 0, 0)';
      g.fillRect(0, 0, 200, 200);
      await new Promise((r) => setTimeout(r, 400));
      return [...document.querySelectorAll('.lg-canvas')].filter((c) => {
        const [r, green] = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;
        return r > 190 && green < 10;
      }).length;
    });
    assert.strictEqual(count, 40);
  },
);

test(
  'webgl: object-fit and object-position are followed',
  `<div id="a" style="${GLASS}"></div>`,
  async (page) => {
    await addImage(page);
    const at = async (fit, position) => {
      await page.evaluate(
        ([f, p]) => {
          const img = document.getElementById('bg');
          img.style.height = '400px';
          img.style.objectFit = f;
          img.style.objectPosition = p;
          window.g?.destroy();
          window.g = LiquidGlass.createLiquidGlass('#a', {
            renderer: 'webgl',
            backdrop: '#bg',
            blur: 0,
            saturation: 1,
          });
        },
        [fit, position],
      );
      await page.waitForTimeout(300);
      return page.evaluate(() => pixel('#a', 50, 50));
    };
    assert.deepStrictEqual(await at('cover', '0% 0%'), [255, 0, 0, 255]);
    assert.deepStrictEqual(await at('cover', '100% 0%'), [0, 0, 255, 255]);
    assert.strictEqual(
      (await at('contain', '50% 100%'))[3],
      0,
      'nothing is drawn outside the image',
    );
  },
);

test(
  'renderer: falls back to blur without a backdrop, and rejects a wrong one',
  '<div id="a"></div><p id="p"></p>',
  async (page) => {
    const r = await page.evaluate(() => {
      LiquidGlass.createLiquidGlass('#a', { renderer: 'webgl' });
      const inner = document.querySelector('.lg-inner');
      let message = '';
      try {
        LiquidGlass.createLiquidGlass('#a', { backdrop: '#p' });
      } catch (e) {
        message = e.message;
      }
      const style = inner.style.backdropFilter || inner.style.webkitBackdropFilter;
      return [
        document.querySelectorAll('.lg-canvas').length,
        style.includes('blur'),
        message.includes('backdrop'),
      ];
    });
    assert.deepStrictEqual(r, [0, true, true]);
  },
);

test(
  'dispersion splits colours in both renderers',
  `<div id="a" style="${GLASS}"></div>`,
  async (page) => {
    await addImage(page);
    const r = await page.evaluate(async () => {
      const { svg, refs } = LiquidGlass.createFilterSVG({
        filterId: 'x',
        width: 9,
        height: 9,
        scale: 50,
        dispersion: 0.2,
      });
      LiquidGlass.setScale(refs, 100);
      const scales = [...svg.querySelectorAll('feDisplacementMap')].map((n) =>
        Math.round(n.getAttribute('scale')),
      );
      const img = document.getElementById('bg');
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 200;
      const g = c.getContext('2d');
      for (let x = 0; x < 400; x += 8) {
        g.fillStyle = x % 16 ? '#fff' : '#000';
        g.fillRect(x, 0, 8, 200);
      }
      img.src = c.toDataURL();
      await img.decode();
      const coloured = async (dispersion) => {
        const h = LiquidGlass.createLiquidGlass('#a', {
          renderer: 'webgl',
          backdrop: '#bg',
          dispersion,
          specularSlope: 0,
        });
        await new Promise((res) => setTimeout(res, 300));
        const canvas = document.querySelector('.lg-canvas');
        const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 2]) > 40) n++;
        h.destroy();
        return n;
      };
      return [scales, await coloured(0), (await coloured(0.3)) > 50];
    });
    assert.deepStrictEqual(r, [[120, 100, 80], 0, true]);
  },
);

test(
  'dialog: opens modally, closes by Escape, backdrop and code',
  '<button id="b">open</button><dialog id="d"><h2 id="t">Title</h2><button id="ok">OK</button></dialog>',
  async (page) => {
    await page.evaluate(() => {
      window.log = [];
      window.d = LiquidGlass.createLiquidDialog('#d');
      window.d
        .on('open', () => log.push('open'))
        .on('close', (e) => log.push('close ' + e.returnValue));
      document.getElementById('b').focus();
      window.d.open();
    });
    await page.waitForTimeout(500);
    const box = await page.locator('#d').boundingBox();
    const inner = await page.locator('#d > .lg-inner').boundingBox();
    assert.ok(box.width > 200 && Math.abs(box.width - inner.width) < 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'b');
    await page.evaluate(() => window.d.open());
    await page.mouse.click(box.x + 40, box.y + 10);
    assert.strictEqual(
      await page.evaluate(() => window.d.isOpen),
      true,
      'clicks inside keep it open',
    );
    await page.mouse.click(5, 5);
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => window.d.isOpen), false);
    await page.evaluate(() => window.d.open().close('done'));
    await page.waitForTimeout(100);
    assert.deepStrictEqual(await page.evaluate(() => log), [
      'open',
      'close ',
      'open',
      'close ',
      'open',
      'close done',
    ]);
  },
);

test(
  'tabs: mouse, keyboard, panels and value',
  '<div id="a"></div><p id="p1">one</p><p id="p2">two</p><p id="p3">three</p>',
  async (page) => {
    await page.evaluate(() => {
      window.log = [];
      const items = ['1', '2', '3'].map((n) => ({ value: n, label: 'Tab ' + n, panel: '#p' + n }));
      window.t = LiquidGlass.createLiquidTabs('#a', { items, value: '2', ariaLabel: 'Views' });
      window.t.on('change', (e) => log.push(e.value));
    });
    const visible = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('p')].filter((p) => !p.hidden).map((p) => p.id),
      );
    assert.deepStrictEqual(await visible(), ['p2']);
    await page.click('text=Tab 3');
    assert.deepStrictEqual(await visible(), ['p3']);
    await page.keyboard.press('ArrowRight');
    assert.deepStrictEqual(await visible(), ['p1']);
    await page.evaluate(() => (window.t.value = '2'));
    await page.waitForTimeout(700);
    const pill = await page.locator('.lg-indicator').boundingBox();
    const tab = await page.locator('.lg-tab').nth(1).boundingBox();
    assert.ok(Math.abs(pill.x - tab.x) < 1 && Math.abs(pill.width - tab.width) < 1);
    assert.deepStrictEqual(await page.evaluate(() => log), ['3', '1']);
    await page.evaluate(() => window.t.destroy());
    assert.deepStrictEqual(await visible(), ['p1', 'p2', 'p3']);
  },
);

test(
  'navbar: pill follows the pointer and the current link',
  '<nav id="n"><a href="#1" aria-current="page">One</a><a href="#2">Second</a></nav>',
  async (page) => {
    await page.evaluate(() => {
      window.n = LiquidGlass.createLiquidNavbar('#n');
      window.n.on('navigate', ({ link, event }) => {
        event.preventDefault();
        window.n.setActive(link);
      });
    });
    const isOver = async (i) => {
      await page.waitForTimeout(700);
      const pill = await page.locator('.lg-indicator').boundingBox();
      const link = await page.locator('#n a').nth(i).boundingBox();
      return Math.abs(pill.x - link.x) < 1 && Math.abs(pill.width - link.width) < 1;
    };
    assert.ok(await isOver(0));
    await page.hover('#n a:nth-of-type(2)');
    assert.ok(await isOver(1), 'follows hover');
    await page.mouse.move(5, 400);
    assert.ok(await isOver(0), 'returns to the current page');
    await page.click('#n a:nth-of-type(2)');
    await page.mouse.move(5, 400);
    await page.evaluate(() => document.activeElement.blur());
    assert.ok(await isOver(1), 'follows aria-current');
  },
);

test('webgl: recovers from a lost context', `<div id="a" style="${GLASS}"></div>`, async (page) => {
  page.expected = /context/i;
  await addImage(page);
  const r = await page.evaluate(async () => {
    const real = HTMLCanvasElement.prototype.getContext;
    const contexts = [];
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const c = real.call(this, type, ...rest);
      if (type === 'webgl2') contexts.push(c);
      return c;
    };
    LiquidGlass.createLiquidGlass('#a', { renderer: 'webgl', backdrop: '#bg', saturation: 1 });
    const wait = () => new Promise((res) => setTimeout(res, 300));
    await wait();
    contexts[0].getExtension('WEBGL_lose_context').loseContext();
    await wait();
    document.getElementById('a').style.left = '10px';
    await wait();
    return [contexts.length, pixel('#a', 70, 50)];
  });
  assert.deepStrictEqual(r, [2, [255, 0, 0, 255]]);
});

test(
  'webgl: unreadable cross-origin image falls back to blur',
  `<div id="a" style="${GLASS}"></div>`,
  async (page) => {
    page.expected = /falling back to blur|Cross-origin/;
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await page.route('http://other.test/x.png', (route) =>
      route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') }),
    );
    const r = await page.evaluate(async () => {
      const img = new Image();
      img.id = 'bg';
      img.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:200px';
      document.body.prepend(img);
      img.src = 'http://other.test/x.png';
      await img.decode();
      LiquidGlass.createLiquidGlass('#a', { renderer: 'webgl', backdrop: '#bg' });
      await new Promise((res) => setTimeout(res, 300));
      const { style } = document.querySelector('.lg-inner');
      return [
        document.querySelectorAll('.lg-canvas').length,
        (style.backdropFilter || style.webkitBackdropFilter).includes('blur'),
      ];
    });
    assert.deepStrictEqual(r, [0, true]);
  },
);

run('browser tests');
