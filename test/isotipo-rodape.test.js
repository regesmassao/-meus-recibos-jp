/* Isotipo oficial do rodapé (v1.35.16, 2026-12-31): o rodapé apontava
   para isotipo.png, arquivo inexistente, e a imagem sumia. Agora usa
   icon-192.png, o isotipo S-árvore oficial do ícone escuro aprovado
   (faísca ocre #B45309), sozinho, sem nome ao lado. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const crypto = require('node:crypto');
const read = (f) => fs.readFileSync(__dirname + '/../' + f, 'utf8');

test('rodapé usa o isotipo oficial icon-192.png, sozinho', () => {
  const app = read('app.js');
  assert.match(app, /<img src="icon-192\.png" alt="" width="64" height="64"/);
  assert.doesNotMatch(app, /src="isotipo\.png"/);
  assert.match(app, /Valorizando cada momento\./);
});

test('icon-192.png é o isotipo oficial aprovado (hash)', () => {
  const dados = fs.readFileSync(__dirname + '/../icon-192.png');
  const sha = crypto.createHash('sha256').update(dados).digest('hex');
  assert.equal(sha, 'eac7bd2a13d44cc22887231fdcfd09948f3d524ae5dd97b51d6bfad28aefcffe');
});

test('versão 1.35.16 em sincronia (app, package, sw, manual, status)', () => {
  assert.match(read('app.js'), /var APP_VERSION = '1\.35\.16';/);
  assert.equal(JSON.parse(read('package.json')).version, '1.35.16');
  assert.match(read('sw.js'), /const CACHE = "recibos-jp-v1-35-16";/);
  assert.match(read('manual-recibos-v1.35.16.md'), /isotipo oficial/);
  assert.match(read('STATUS.md'), /v1\.35\.16/);
});

test('rodapé completo e legível (frase, versão, direitos)', () => {
  const app = read('app.js'); const css = read('styles.css');
  assert.match(app, /salro-footer-copy">© 2026 Reges Massao da Costa/);
  assert.match(css, /\.salro-footer-phrase\{font-size:16px/);
  assert.match(css, /\.salro-footer-version\{font-size:14px/);
  assert.doesNotMatch(app, /src="isotipo\.png"/);
});
