// Uses the built page the way a person does. Run `npm run build` first, then `npm run test:page`.
// BROWSER picks an installed browser (msedge, chrome); the default is msedge.
import { chromium } from 'playwright-core';
import { misfits, outputSelected } from './helpers.mjs';
import { serveBuild } from './serve.mjs';

const site = await serveBuild(Number(process.env.PORT ?? 4404));
const browser = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge', headless: true });
const problems = [];
let failed = 0;

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
// Written as code points: an editor would show ready-made shapes in a confusing order.
const MUHAMMAD = 'م\u064Fح\u064Eم\u0651\u064Eد\u064C';
const MUHAMMAD_OUT = '\uFEAA\u064C\uFEE4\u0651\u064E\uFEA4\u064E\uFEE3\u064F';
const SALAM_OUT = '\uFEE1\uFEFC\uFEB3';
const GREETING_OUT = '\uFEE2\uFEDC\uFEF4\uFEE0\uFECB \uFEE1\uFEFC\uFEB4\uFEDF\uFE8D';

function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : detail);
}

async function open(options = {}, before) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    permissions: ['clipboard-read', 'clipboard-write'],
    ...options,
  });
  const page = await context.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(site.url) && problems.push(`request to ${r.url()}`));
  if (before) await page.addInitScript(before);
  await page.goto(site.url);
  await page.waitForSelector('[name=view][value=set]:checked', { state: 'attached' });
  return page;
}

const clipboard = (p) => p.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n'));
const report = (p) => p.textContent('#report');
const action = (p, n = 0) => p.locator('#acts button').nth(n);
const field = (p) => p.inputValue('#text');
const output = (p) => p.inputValue('#output');
const still = (p) => p.waitForTimeout(900);
const choose = (p, name, value) => p.click(`[name=${name}][value=${value}] + span`);

async function typingAndCopying() {
  const p = await open();
  await p.click('#raw summary');
  await p.click('#text');
  await p.keyboard.press('Control+a');
  await p.keyboard.type(MUHAMMAD, { delay: 20 });
  check('vowels stay on their letters', (await output(p)) === MUHAMMAD_OUT, await output(p));
  await p.keyboard.press('Control+Enter');
  await p.waitForTimeout(100);
  check('Ctrl+Enter copies', (await clipboard(p)) === MUHAMMAD_OUT);
  check('the page says so', /^Copied/.test(await report(p)), await report(p));
  await action(p, 1).click();
  check('help opens from there', await p.isVisible('#info-title'));
  await p.keyboard.press('Escape');

  await p.evaluate(() => navigator.clipboard.writeText('لا\nسلام'));
  await p.click('#text');
  await p.keyboard.press('Control+a');
  await p.keyboard.press('Control+v');
  check('paste works, line by line', (await output(p)) === `\uFEFB\n${SALAM_OUT}`, await output(p));

  await p.fill('#text', '١٢ م\u064Fد\u0651');
  await choose(p, 'digits', 'western');
  await choose(p, 'tashkeel', 'drop');
  check('settings reach the output', (await output(p)) === '\uFEAA\uFEE3 12', await output(p));
  await choose(p, 'digits', 'keep');
  await choose(p, 'tashkeel', 'keep');

  await p.click('#clear');
  check('Clear offers undo', /Cleared/.test(await report(p)));
  await action(p).click();
  check('undo brings the text back', (await field(p)) === '١٢ م\u064Fد\u0651');

  await p.fill('#text', GREETING_OUT);
  check('converted text is recognised', /already converted/.test(await report(p)));
  await p.click('#stamp');
  await p.waitForTimeout(100);
  check('stamping it copies it unchanged', (await clipboard(p)) === GREETING_OUT, await clipboard(p));
  await action(p).click();
  await action(p).click();
  check('it turns back to normal Arabic', (await field(p)) === 'السلام عليكم', await field(p));

  await p.fill('#text', 'بڕ');
  check('missing shapes are named', /ڕ/.test(await report(p)), await report(p));
  await p.fill('#text', '');
  await p.click('#stamp');
  check('an empty stamp explains itself', /nothing to copy/.test(await report(p)));
  await p.focus('#table');
  await p.keyboard.press('Control+Enter');
  check('also when it is pressed from the blocks', /nothing to copy/.test(await report(p)), await report(p));
  await p.click('#letters [data-l="ب"]');
  await p.click('#letters [data-l="لا"]');
  await p.click('#keys button:last-child');
  check('the letter table types and deletes', (await field(p)) === 'بل', await field(p));
  await p.context().close();
}

async function opening() {
  const p = await open();
  await p.goto(site.url);
  check('a short text is never called partly drawn', (await p.textContent('#partly')) === '', await p.textContent('#partly'));
  check('it starts the way a program without Arabic shows it', /every letter alone/.test(await report(p)));
  await p.waitForSelector('[name=view][value=set]:checked', { state: 'attached' });
  check('and then sets itself right', /Ready to copy/.test(await report(p)), await report(p));
  await p.reload();
  await p.click('#letters [data-l="ب"]');
  await p.waitForTimeout(1800);
  check('also when a letter is pressed meanwhile', /Ready to copy/.test(await report(p)), await report(p));
  await p.context().close();
}

async function blocks() {
  const p = await open();
  await p.fill('#text', 'بيت\nنور');
  await still(p);
  const table = await p.locator('#table').boundingBox();
  const y = table.y + table.height * 0.35;
  let x = table.x + table.width - 20;
  while (x > table.x && !/ب.*start shape/.test(await report(p))) await p.mouse.move((x -= 8), y);
  check('pointing names the block', /U\+FE91/.test(await report(p)), await report(p));
  await p.mouse.move((x -= 10), y);
  await p.mouse.down();
  for (let moved = 0; moved < 400 && (await field(p)) !== 'يتب\nنور'; moved += 10) await p.mouse.move((x -= 10), y);
  await p.mouse.up();
  check('dragging a block rewrites its word', (await field(p)) === 'يتب\nنور', await field(p));

  await p.fill('#text', 'سلام');
  await still(p);
  await p.mouse.move(5, 5);
  await p.focus('#table');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  check('arrow keys walk the blocks', /لا.*end shape.*U\+FEFC/.test(await report(p)), await report(p));
  const spoken = await p.evaluate(() => {
    const id = document.querySelector('#table').getAttribute('aria-activedescendant');
    return (id && document.getElementById(id)?.textContent) ?? '';
  });
  check('the chosen block is there for screen readers', spoken.includes('FEFC'), spoken);
  await p.keyboard.press('Alt+ArrowLeft');
  check('Alt and an arrow key moves it', (await field(p)) === 'سملا', await field(p));
  await p.keyboard.press('Delete');
  check('Delete removes it', (await field(p)) === 'سم', await field(p));
  await p.fill('#text', '\u200Fسلام');
  await still(p);
  check('a hidden character draws no block', (await p.locator('#blocks li').count()) === 3);
  await p.context().close();
}

async function longText() {
  const p = await open();
  const long = 'و\u064Fل\u0650دت الحروف العربية لتتصل، ولكل حرف مكانه. '.repeat(1100).trim();
  const type = (text) =>
    p.evaluate((t) => {
      const el = document.querySelector('#text');
      el.value = t;
      const start = performance.now();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return Math.round(performance.now() - start);
    }, text);
  await type(long.slice(0, 5000));
  const at5000 = await type(`${long.slice(0, 5000)} ا`);
  const atAll = await type(long);
  console.log(`       one key press: ${at5000} ms at 5,000 characters, ${atAll} ms at ${long.length}`);
  // Usually 30 and 120 ms; the limit leaves room for a busy computer.
  check('typing in a long text stays quick', at5000 < 300 && atAll < 300);
  await p.click('#stamp');
  await p.waitForTimeout(600);
  const partly = await p.textContent('#partly');
  check('says that only part is drawn', /Only the first [\d,]+ of [\d,]+ letters are drawn\. All are copied/.test(partly), partly);
  const copied = await clipboard(p);
  // Every lam-alef becomes one character; this text has none.
  check('the whole text is copied', copied.length === long.length && copied.startsWith('.\uFEEA\uFEE7'), `${copied.length} of ${long.length}`);
  await p.context().close();
}

async function refusedClipboard() {
  const refuse = () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
  };
  const p = await open({}, refuse);
  await p.click('#stamp');
  await p.waitForTimeout(200);
  check('a refused copy says what to press', /Ctrl \+ C/.test(await report(p)), await report(p));
  check('and leaves the text selected, in view', (await p.evaluate(outputSelected)) && (await p.isVisible('#output')));
  await p.click('h1');
  await action(p).click();
  check('it can be selected again', await p.evaluate(outputSelected));
  await p.context().close();

  const phone = await open(PHONE, refuse);
  await phone.tap('#stamp');
  await phone.waitForTimeout(200);
  check('a phone is told to hold the text', /hold it/.test(await report(phone)), await report(phone));
  await phone.context().close();
}

async function languages() {
  const p = await open();
  const state = () => p.evaluate(() => `${document.documentElement.lang} ${document.documentElement.dir}`);
  await p.click('#lang');
  check('Arabic page reads from the right', (await state()) === 'ar rtl' && /محوّل/.test(await p.title()));
  const left = await p.evaluate(() => {
    const empty = [...document.querySelectorAll('[data-t],[data-n]')].filter((e) => !e.textContent.trim()).length;
    return empty || /\b(the|and|Copy|Stamp|About|Keep)\b/.exec(document.body.innerText)?.[0];
  });
  check('nothing left empty or in English', !left, String(left));
  await p.reload();
  check('the language is remembered', (await state()) === 'ar rtl');
  await p.evaluate(() => localStorage.setItem('arabic-converter.language', '{broken'));
  await p.reload();
  check('damaged saved data is ignored', (await state()) === 'en ltr');
  await p.context().close();

  const arabic = await open({ locale: 'ar-LB' });
  check('an Arabic browser starts in Arabic', (await arabic.getAttribute('html', 'lang')) === 'ar');
  await arabic.context().close();
  const blocked = await open({}, () => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await blocked.click('#lang');
  check('works with storage blocked', (await blocked.getAttribute('html', 'lang')) === 'ar');
  await blocked.context().close();
}

async function phone() {
  const p = await open(PHONE);
  const inField = () => p.evaluate(() => document.activeElement?.id === 'text');
  await p.tap('#clear');
  await p.tap('h1');
  await p.evaluate(() => document.activeElement?.blur());
  await p.tap('#letters [data-l="س"]');
  check('the letter table does not open the phone keyboard', (await field(p)) === 'س' && !(await inField()));
  await p.tap('#text');
  await p.tap('#letters [data-l="ل"]');
  check('and does not close it', await inField());

  // What a phone keyboard does: the word changes several times before it is final.
  const keyboard = await p.context().newCDPSession(p);
  await p.fill('#text', '');
  for (const text of ['س', 'سل', 'سلا']) {
    await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  }
  await keyboard.send('Input.insertText', { text: 'سلام' });
  check('a phone keyboard works normally', (await field(p)) === 'سلام', await field(p));
  const cells = p.locator('#letters [data-l="ع"] span');
  const size = await cells.first().evaluate((s) => parseFloat(getComputedStyle(s).fontSize));
  check('keys show the four real shapes', (await cells.allTextContents()).every(Boolean) && size >= 14, String(size));
  await still(p);
  const { width, height } = await p.locator('#table').boundingBox();
  await p.tap('#table', { position: { x: width / 2, y: height / 2 } });
  check('a tapped block says its name', /U\+FE/.test(await report(p)), await report(p));
  await p.tap('#letters [data-l="ب"]');
  check('until the text changes', /Ready to copy/.test(await report(p)), await report(p));
  await p.tap('#keys button:last-child');

  await p.tap('#stamp');
  await p.waitForTimeout(100);
  check('the phone copies', (await clipboard(p)) === SALAM_OUT, await clipboard(p));
  await p.context().close();
}

async function reducedMotion() {
  const p = await open({ reducedMotion: 'reduce' });
  await p.click('#stamp');
  await p.waitForTimeout(100);
  const first = await p.locator('#stage').screenshot();
  await p.waitForTimeout(200);
  check('with reduced motion nothing moves after the stamp', first.equals(await p.locator('#stage').screenshot()));
  await p.context().close();
}

async function fits(width, height) {
  const small = width < 900;
  const p = await open({ viewport: { width, height }, hasTouch: small, isMobile: small });
  const long = 'الحروف العربية تتغير بحسب مكانها. '.repeat(60);
  const bad = [];
  const look = async (what) => {
    await p.waitForTimeout(40);
    const r = await p.evaluate(misfits);
    if (r.wide || r.cut.length || r.covered) bad.push([what, r]);
    return r;
  };
  for (const language of ['en', 'ar']) {
    if (language === 'ar') await p.click('#lang');
    for (const text of ['السلام عليكم', 'لَا إِلَّا', 'بڕ', '', long]) {
      await p.fill('#text', text);
      const r = await look(`${language} ${text.slice(0, 12)}`);
      if (r.stampBelow) bad.push([language, 'stamp below the fold']);
    }
    await p.click('#stamp');
    await look(`${language} copied`);
    if (await p.isVisible('#more')) {
      await p.click('#more');
      await look(`${language} settings`);
      await p.click('#more');
    }
    await p.click('#about');
    const help = await p.evaluate(() => {
      const d = document.querySelector('#info');
      const b = d.getBoundingClientRect();
      return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && d.scrollWidth <= d.clientWidth;
    });
    if (!help) bad.push([language, 'help']);
    await p.keyboard.press('Escape');
  }
  check(`fits ${width} x ${height}`, !bad.length, JSON.stringify(bad));
  await p.context().close();
}

const SIZES = [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 640], [844, 390], [667, 375]];
const parts = [opening, typingAndCopying, blocks, longText, refusedClipboard, languages, phone, reducedMotion];
try {
  for (const part of parts) await part().catch((e) => check(part.name, false, e.message));
  for (const [w, h] of SIZES) await fits(w, h).catch((e) => check(`fits ${w} x ${h}`, false, e.message));
  check('no console errors, no outside requests', !problems.length, problems.join(' | '));
} finally {
  await browser.close();
  site.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
