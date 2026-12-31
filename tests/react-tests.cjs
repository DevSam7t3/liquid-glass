/** React component tests, in StrictMode, against the built package. */
const assert = require('assert');
const { buildSync } = require('esbuild');
const { ROOT, test, center, run } = require('./harness.cjs');

const APP = `
  import * as React from 'react';
  import { createRoot } from 'react-dom/client';
  import * as Glass from '@avenra/liquid-glass/react';
  window.React = React;
  window.h = React.createElement;
  window.Glass = Glass;
  window.mount = (Component) => {
    const root = createRoot(document.getElementById('root'));
    root.render(h(React.StrictMode, null, h(Component)));
    return root;
  };
`;
const script = buildSync({
  stdin: { contents: APP, resolveDir: ROOT },
  bundle: true,
  write: false,
  define: { 'process.env.NODE_ENV': '"development"' },
}).outputFiles[0].text;

const HTML = '<div id="root"></div>';
const settle = (page) => page.waitForTimeout(250);

test('every component mounts once and unmounts cleanly', HTML, async (page) => {
  await page.evaluate(() => {
    const options = [{ value: 'a', label: 'a' }];
    const props = {
      LiquidTooltip: { text: 'tip', children: h('button', null, 'x') },
      LiquidSelect: { options },
      LiquidRadio: { options, name: 'r' },
      LiquidProgress: { value: 40 },
      LiquidSwitch: { name: 's' },
    };
    window.root = mount(() =>
      h(
        'div',
        { id: 'all' },
        Object.keys(Glass).map((n) => h(Glass[n], { key: n, 'data-n': n, ...props[n] })),
      ),
    );
  });
  await settle(page);
  const surfaces = await page.evaluate(() =>
    [...document.querySelectorAll('[data-n]')].map((e) => [
      e.dataset.n,
      e.querySelectorAll('.lg-inner').length,
    ]),
  );
  assert.strictEqual(surfaces.length, 15);
  assert.deepStrictEqual(
    surfaces.filter(([, count]) => count !== 1),
    [],
  );
  await page.evaluate(() => window.root.unmount());
  await settle(page);
  assert.strictEqual(await page.evaluate(() => document.getElementById('root').innerHTML), '');
});

test('uncontrolled switch and slider respond', HTML, async (page) => {
  await page.evaluate(() => {
    window.log = [];
    mount(() =>
      h(
        'div',
        null,
        h(Glass.LiquidSwitch, { onCheckedChange: (v) => log.push(['switch', v]) }),
        h(Glass.LiquidSlider, {
          defaultValue: 10,
          onValueChange: (v) => log.push(['value', v]),
          onValueCommit: (v) => log.push(['commit', v]),
        }),
      ),
    );
  });
  await settle(page);
  await page.mouse.click(...(await center(page, '.lg-switch-thumb')));
  await page.focus('.lg-slider');
  await page.keyboard.press('ArrowRight');
  assert.deepStrictEqual(await page.evaluate(() => log), [
    ['switch', true],
    ['value', 11],
    ['commit', 11],
  ]);
});

test('controlled values follow the parent, including rejected changes', HTML, async (page) => {
  await page.evaluate(() => {
    mount(() => {
      const [on, setOn] = React.useState(false);
      const [text, setText] = React.useState('ab');
      window.setOn = setOn;
      return h(
        'div',
        null,
        h(Glass.LiquidSwitch, { id: 'free', checked: on, onCheckedChange: setOn }),
        h(Glass.LiquidSwitch, { id: 'locked', checked: false }),
        h(Glass.LiquidInput, {
          id: 'up',
          value: text,
          onValueChange: (v) => setText(v.toUpperCase()),
        }),
      );
    });
  });
  await settle(page);
  const checked = (id) => page.getAttribute(id, 'aria-checked');
  await page.focus('#free');
  await page.keyboard.press('Space');
  await page.focus('#locked');
  await page.keyboard.press('Space');
  await page.focus('#up input');
  await page.keyboard.press('End');
  await page.keyboard.type('cd');
  await settle(page);
  assert.strictEqual(await checked('#free'), 'true');
  assert.strictEqual(await checked('#locked'), 'false');
  assert.strictEqual(await page.inputValue('#up input'), 'ABCD');
  await page.evaluate(() => setOn(false));
  await settle(page);
  assert.strictEqual(await checked('#free'), 'false');
});

test('prop changes: className, options, disabled and label', HTML, async (page) => {
  await page.evaluate(() => {
    window.clicks = 0;
    mount(() => {
      const [s, set] = React.useState({ cls: 'one', max: 100, off: false, label: 'Save' });
      window.set = set;
      return h(
        'div',
        null,
        h(
          Glass.LiquidButton,
          { className: s.cls, disabled: s.off, onClick: () => clicks++ },
          s.label,
        ),
        h(Glass.LiquidSlider, {
          defaultValue: 50,
          max: s.max,
          disabled: s.off,
          'aria-label': 'Volume',
        }),
      );
    });
  });
  await settle(page);
  await page.focus('.lg-slider');
  await page.keyboard.press('ArrowRight');
  await page.mouse.click(...(await center(page, '.lg-button')));
  await page.evaluate(() => set({ cls: 'two', max: 200, off: true, label: 'Saved' }));
  await settle(page);
  await page.mouse.click(...(await center(page, '.lg-button')));
  const r = await page.evaluate(() => {
    const b = document.querySelector('.lg-button');
    const s = document.querySelector('.lg-slider');
    return {
      clicks,
      cls: b.className,
      text: b.textContent,
      disabled: [b.disabled, s.getAttribute('aria-disabled')],
      slider: [s.getAttribute('aria-valuemax'), s.getAttribute('aria-valuenow')],
      label: s.getAttribute('aria-label'),
      thumbs: s.querySelectorAll('.lg-slider-thumb').length,
    };
  });
  assert.deepStrictEqual(r, {
    clicks: 1,
    cls: 'lg-button lg-disabled two',
    text: 'Saved',
    disabled: [true, 'true'],
    slider: ['200', '51'],
    label: 'Volume',
    thumbs: 1,
  });
});

test('children, ref, handleRef, tooltip and form data', HTML, async (page) => {
  await page.evaluate(() => {
    window.el = React.createRef();
    window.handle = React.createRef();
    mount(() => {
      const [n, setN] = React.useState(1);
      window.setN = setN;
      return h(
        'form',
        null,
        h(
          Glass.LiquidGlass,
          { ref: el, handleRef: handle },
          Array.from({ length: n }, (_, i) => h('p', { key: i }, 'p' + i)),
        ),
        h(Glass.LiquidDatePicker, { name: 'day', defaultValue: '2025-01-15' }),
        h(Glass.LiquidInput, { inputId: 'mail', name: 'mail', defaultValue: 'a@b.c' }),
        h(
          Glass.LiquidTooltip,
          { text: 'Hint ' + n },
          h('button', { id: 't', type: 'button' }, 'x'),
        ),
      );
    });
  });
  await settle(page);
  await page.evaluate(() => setN(3));
  await settle(page);
  await page.focus('#t');
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const tip = document.getElementById(
      document.getElementById('t').getAttribute('aria-describedby'),
    );
    return {
      paragraphs: [...el.current.querySelectorAll('p')].map((p) => p.textContent),
      handle: handle.current.element === el.current,
      data: Object.fromEntries(new FormData(document.querySelector('form'))),
      tip: [tip.textContent, Number(tip.style.opacity) > 0.9],
    };
  });
  assert.deepStrictEqual(r, {
    paragraphs: ['p0', 'p1', 'p2'],
    handle: true,
    data: { day: '2025-01-15', mail: 'a@b.c' },
    tip: ['Hint 3', true],
  });
});

run('React tests', script);
