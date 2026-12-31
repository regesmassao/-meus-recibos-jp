'use strict';
/* v1.35.10: ícone escuro papel claro (aprovado 2026-12-31).
   Fundo #090E1C, isotipo #FFF8EC, faísca ocre Recibos #B45309.
   Confere referências, tamanhos reais dos PNGs e versão em sincronia.
   Nenhum dado do usuário é tocado por esta versão. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function pngSize(p) {
  const b = fs.readFileSync(path.join(root, p));
  assert.deepEqual([...b.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], p + ' assinatura PNG');
  assert.equal(b.toString('ascii', 12, 16), 'IHDR', p + ' IHDR');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('PNGs do ícone existem nos tamanhos certos', () => {
  assert.deepEqual(pngSize('icon-180.png'), [180, 180]);
  assert.deepEqual(pngSize('icon-192.png'), [192, 192]);
  assert.deepEqual(pngSize('icon-512.png'), [512, 512]);
  assert.deepEqual(pngSize('icon-512-maskable.png'), [512, 512]);
});

test('index aponta favicon e apple-touch novos, tema escuro', () => {
  const html = read('index.html');
  assert.match(html, /rel="apple-touch-icon" href="icon-180\.png" sizes="180x180"/);
  assert.match(html, /rel="icon" href="icon-192\.png" type="image\/png" sizes="192x192"/);
  assert.match(html, /rel="icon" href="icon\.svg" type="image\/svg\+xml"/);
  assert.match(html, /name="theme-color" content="#090E1C"/);
  assert.doesNotMatch(html, /IMG_67(58|59|60)\.png/);
});

test('manifest: 192/512 any + 512 maskable, cores escuras', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.theme_color, '#090E1C');
  assert.equal(m.background_color, '#090E1C');
  const bySrc = Object.fromEntries(m.icons.map((i) => [i.src, i]));
  assert.equal(bySrc['/-meus-recibos-jp/icon-192.png'].purpose, 'any');
  assert.equal(bySrc['/-meus-recibos-jp/icon-192.png'].sizes, '192x192');
  assert.equal(bySrc['/-meus-recibos-jp/icon-512.png'].purpose, 'any');
  assert.equal(bySrc['/-meus-recibos-jp/icon-512.png'].sizes, '512x512');
  assert.equal(bySrc['/-meus-recibos-jp/icon-512-maskable.png'].purpose, 'maskable');
  assert.equal(bySrc['/-meus-recibos-jp/icon-512-maskable.png'].sizes, '512x512');
  assert.equal(m.shortcuts[0].icons[0].src, '/-meus-recibos-jp/icon-192.png');
});

test('service worker: cache novo e shell com os ícones novos', () => {
  const sw = read('sw.js');
  assert.match(sw, /const CACHE = "recibos-jp-v1-35-14";/);
  for (const f of ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
    assert.ok(sw.includes('"./' + f + '"'), 'shell inclui ' + f);
  }
  assert.doesNotMatch(sw, /IMG_67(58|59|60)\.png/);
});

test('versão 1.35.14 em sincronia (app, package, manual, status, server)', () => {
  assert.match(read('app.js'), /var APP_VERSION = '1\.35\.14';/);
  assert.equal(JSON.parse(read('package.json')).version, '1.35.14');
  assert.match(read('manual-recibos-v1.35.11.md'), /login memorizado/);
  assert.match(read('manual-recibos-v1.35.9.md'), /ícone escuro/);
  assert.match(read('STATUS.md'), /v1\.35\.14/);
  const server = read('server.js');
  for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
    assert.ok(server.includes("'/" + f + "'"), 'server libera ' + f);
  }
});
