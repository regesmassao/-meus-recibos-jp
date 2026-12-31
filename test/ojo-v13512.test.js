'use strict';
/* v1.35.12 (issue #19): padrão OJO do Salário V6.7.12 no Recibos.
   Hero saldo gigante, papel claro, ocre discreto, fonte/toque
   maiores, Início curto com atalhos/dobras. Zero função removida:
   ponte Salário, linhas completas, IA, backup/sync, Excel
   Produtos, ciclo editável, olho, login memorizado, manifest
   absoluto e chave mascarada preservados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('OJO: papel claro, marinho, ocre, hero saldo clamp 44-56', () => {
  const css = read('styles.css');
  assert.match(css, /v1\.35\.12 — padrão OJO/);
  assert.match(css, /--fundo-papel:#FFF8EC/);
  assert.match(css, /--faixa-marinho:#091835/);
  assert.match(css, /--acento-do-app:#B45309/);
  assert.match(css, /\.hn-hero\{[^}]*border-top:4px solid var\(--acento-do-app\)[^}]*border-radius:24px/);
  assert.match(css, /\.hn-saldo\{font-size:clamp\(44px,13vw,56px\)/);
  assert.match(css, /button\.big,button\.primary\{min-height:58px/);
  assert.match(css, /input,select,textarea\{min-height:52px;font-size:16px/);
  assert.match(css, /\.card,[^{]*\{box-shadow:none/);
  /* acento nunca pinta valor: saldo usa cores de dinheiro */
  assert.match(css, /\.hn-saldo\.mpos\{color:var\(--saldo-positivo-no-marinho\)\}/);
  assert.match(css, /\.hn-saldo\.mneg\{color:var\(--valor-negativo-no-marinho\)\}/);
});

test('Início curto: dobras toque-abre com o mesmo conteúdo', () => {
  const fut = read('futuro.js');
  for (const titulo of ['Próximo mês já comprometido', 'Sua prontidão do mês',
    'Marcos simples', 'Histórico do Salário']) {
    assert.ok(fut.includes('<details class="hn-fold"><summary>' + titulo + '</summary>'),
      'dobra ' + titulo);
    assert.ok(fut.includes('<h2>' + titulo + '</h2>'), 'conteúdo ' + titulo);
  }
  assert.equal((fut.match(/hn-fold/g) || []).length, 4);
  const css = read('styles.css');
  assert.match(css, /\.hn-fold>summary\{min-height:60px/);
  /* atalhos Entradas/Saídas e blocos da Início seguem na frente */
  assert.ok(fut.includes('data-hn="entradas"') && fut.includes('data-hn="saidas"'));
  const html = read('index.html');
  for (const b of ['dist', 'places', 'promos', 'months']) {
    assert.ok(html.includes('data-homeblock="' + b + '"'), 'atalho ' + b);
  }
});

test('zero função removida: ponte, linhas, IA, backup, Excel, ciclo, olho', () => {
  const app = read('app.js');
  const fut = read('futuro.js');
  const html = read('index.html');
  assert.ok(fut.includes('lerRendaDoSalario') && fut.includes('historicoSalario'), 'ponte Salário');
  assert.ok(app.includes('lines') && html.includes('id="fLines"'), 'linhas completas');
  assert.ok(html.includes('id="btnReadAI"') || html.includes('id="btnCamera"'), 'leitura IA');
  assert.ok(html.includes('id="btnExportXlsx"'), 'Excel');
  assert.ok(app.includes('Produtos'), 'aba Produtos');
  assert.ok(html.includes('id="cfgCycleStartDay"') && html.includes('id="cfgCycleDay"'), 'ciclo editável');
  assert.ok(html.includes('salro-olho-valores'), 'olho ocultar valores');
  assert.ok(html.includes('id="driveKey"'), 'backup/sync');
});

test('login memorizado, manifest absoluto e chave mascarada preservados', () => {
  const gate = read('gate.js');
  assert.ok(gate.includes('liberados'), 'login memorizado');
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, '/-meus-recibos-jp/');
  assert.equal(m.scope, '/-meus-recibos-jp/');
  const html = read('index.html');
  assert.match(html, /id="driveKey"[^>]*type="password"|type="password"[^>]*id="driveKey"/);
  assert.ok(html.includes('driveKeyToggle'), 'olho da chave');
});

test('versão 1.35.13 em sincronia (app, package, sw, manual, status)', () => {
  assert.match(read('app.js'), /var APP_VERSION = '1\.35\.13';/);
  assert.equal(JSON.parse(read('package.json')).version, '1.35.13');
  assert.match(read('sw.js'), /const CACHE = "recibos-jp-v1-35-13";/);
  assert.match(read('manual-recibos-v1.35.13.md'), /Copiar acesso/);
  assert.match(read('STATUS.md'), /v1\.35\.13/);
});
