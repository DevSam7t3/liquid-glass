/** Shared runner for the tests that need a real browser. */
const assert = require('assert');
const path = require('path');
const playwright = require('playwright');

const ROOT = path.join(__dirname, '..');
/** BROWSER=firefox or BROWSER=webkit runs the same tests in another engine. */
const BROWSER = process.env.BROWSER || 'chromium';
const tests = [];

const test = (name, html, fn) => tests.push({ name, html, fn });

const center = async (page, selector) => {
  const b = await page.locator(selector).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};

/** Pages load the UMD bundle, or `script` (source text) when given. */
async function run(title, script) {
  console.log(`liquid-glass — ${title} (${BROWSER})\n`);
  // CI machines have no GPU, and Firefox refuses WebGL there unless told otherwise.
  const firefoxUserPrefs = BROWSER === 'firefox' ? { 'webgl.force-enabled': true } : undefined;
  // Headless Firefox on Linux has no WebGL at all, so CI sets HEADED and a virtual display.
  const browser = await playwright[BROWSER].launch({
    headless: !process.env.HEADED,
    firefoxUserPrefs,
  });
  let failed = 0;
  // One page at a time: background tabs do not get animation frames.
  for (const { name, html, fn } of tests) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      // Software GL reports how slow it is. That says nothing about the library.
      const isNoise = /GL Driver Message|WebGL.*software|willReadFrequently/i.test(m.text());
      if (['warning', 'error'].includes(m.type()) && !isNoise) errors.push(m.text());
    });
    try {
      await page.setContent(`<body style="background:#346">${html}</body>`);
      await page.addStyleTag({ path: path.join(ROOT, 'styles/liquid-glass.css') });
      await page.addScriptTag(
        script ? { content: script } : { path: path.join(ROOT, 'dist/liquid-glass.umd.js') },
      );
      await fn(page);
      // A test that provokes a warning on purpose says so in page.expected.
      const unexpected = errors.filter((e) => !page.expected?.test(e));
      assert.deepStrictEqual(unexpected, []);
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
}

module.exports = { ROOT, BROWSER, test, center, run };
