'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const proof = path.join(root, 'build/factory-proof');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4'
};

// Match the GitHub Pages project path. Only serve files used by the site.
const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1');
  const file = pathname.slice('/fastblock/'.length) || 'index.html';
  const type = mime[path.extname(file)];
  if (!pathname.startsWith('/fastblock/') || !type || !/^(?:assets\/|video\/|play\/|[^/]+$)/.test(file)) {
    return res.writeHead(404).end();
  }
  fs.readFile(path.join(root, file), (error, data) => {
    if (error) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': type }).end(data);
  });
});

async function play(browser, name, viewport) {
  const mobile = name === 'mobile';
  const dir = path.join(proof, name);
  const context = await browser.newContext({
    viewport, hasTouch: mobile, isMobile: mobile, recordVideo: { dir, size: viewport }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
  const shot = (file, target = page) => target.screenshot({
    path: path.join(dir, file + '.png'), animations: 'disabled'
  });
  const trial = page.locator('#trial');
  const moves = trial.locator('#moves');
  page.setDefaultTimeout(10000);
  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/fastblock/?lang=ru');
    const game = mobile ? 'priliv' : 'plyuh';
    if (mobile) await press('[data-select=priliv]');
    await shot('cover');

    await press(mobile ? '.quick-play' : '#links [data-play]');
    const player = page.frameLocator('#screen iframe[src*="game=' + game + '"]');
    await player.locator('canvas[aria-label]').waitFor();
    await player.locator('#status').waitFor({ state: 'detached', timeout: 45000 });
    await shot('godot-' + game);
    await press('#media .dismiss');
    await page.locator('#screen iframe').waitFor({ state: 'detached' });

    if (mobile) {
      await press('[data-select=plyuh]');
      await press('.menu');
    }
    await press('#links a[href="#trial"]');
    await press('#hint');
    await page.locator('.suggested[data-dir=left]').waitFor();
    const slide = direction => mobile
      ? press('[data-dir=' + direction.toLowerCase() + ']')
      : trial.locator('#grid').press('Arrow' + direction);
    await slide('Left');
    await moves.getByText('1', {exact: true}).waitFor();
    await slide('Down');
    await trial.locator('#result').getByText('За два хода. Короче некуда!').waitFor();
    assert.equal(await moves.textContent(), '2');
    await shot('plyuh', trial);

    await press('#another');
    await page.locator('#trial[data-level=priliv]').waitFor();
    for (const cell of [0, 1]) await press('[data-cell="' + cell + '"]');
    await page.locator('#feedback').getByText('Ряд не сложился. Попробуйте другую пару.').waitFor();
    assert.equal(await moves.textContent(), '0');
    for (const cell of [7, 12]) await press('[data-cell="' + cell + '"]');
    await page.locator('#result').getByText('Три в ряд за один ход').waitFor();
    assert.equal(await moves.textContent(), '1');
    await shot('priliv', trial);
    await press('#reset');
    assert.equal(await moves.textContent(), '0');
    assert.equal(await page.locator('#grid [data-cell] img').count(), 25);
  } finally {
    await context.close();
    fs.renameSync(await page.video().path(), path.join(dir, 'play.webm'));
  }
  assert.deepEqual(errors, []);
  assert.ok(fs.statSync(path.join(dir, 'play.webm')).size > 0, 'Нет записи игры');
}

async function verify() {
  for (const dir of [path.dirname(proof), proof]) {
    assert.ok(!fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink(), 'Отказ от записи через ссылку ' + dir);
  }
  if (fs.existsSync(proof)) {
    assert.ok(!fs.readdirSync(proof).length || fs.existsSync(path.join(proof, 'result.txt')),
      'В каталоге отчёта есть посторонние файлы ' + proof);
    fs.rmSync(proof, { recursive: true });
  }
  fs.mkdirSync(proof, { recursive: true });
  const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
  const log = line => {
    console.log(line);
    fs.appendFileSync(path.join(proof, 'result.txt'), line + '\n');
  };
  log(git('rev-parse', 'HEAD') + (git('status', '--porcelain') ? ' + local changes' : ''));
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch();
    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      await play(browser, name, {width, height});
      log(name + ' ' + width + '×' + height + ' — запуск Godot, «Плюх!» за два хода, «Прилив!» за один, сброс — OK');
    }
    log('PASS');
  } catch (error) {
    log(error.stack);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
}

verify();
