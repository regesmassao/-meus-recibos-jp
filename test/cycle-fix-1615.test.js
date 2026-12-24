'use strict';
/* Teste standalone da migração única do ciclo 26→25 para 16→15
   (v1.35.2, 2026-12-25). Lê app.js/sw.js só como TEXTO (nunca
   importa nem executa o app) e simula a lógica da migração aqui
   dentro, com localStorage falso. Rodar: node test/cycle-fix-1615.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

/* --- texto: versão, cache, flag, ordem --- */
assert.ok(app.includes("var APP_VERSION = '1.35.2';"), 'APP_VERSION 1.35.2');
assert.ok(!app.includes("'1.35.1'"), 'sem 1.35.1 no app.js');
assert.ok(sw.includes("const CACHE = 'recibos-jp-v1-35-2';"), 'cache sw 1-35-2');
assert.ok(!sw.includes('v1-35-1'), 'sem cache velho no sw.js');
assert.ok(app.includes("localStorage.getItem('rec-cycleFix1615')"), 'lê a flag');
assert.ok(app.includes("localStorage.setItem('rec-cycleFix1615', '1')"), 'grava a flag');
assert.ok(app.includes("localStorage.getItem('rec-cycleCloseDay') === '25'"), 'só migra quem fecha 25');
assert.ok(app.includes("localStorage.setItem('rec-cycleCloseDay', '15')"), 'fecha 15');
assert.ok(app.includes("localStorage.setItem('rec-cycleStartDay', '16')"), 'começa 16');
assert.ok(
  app.indexOf('rec-cycleFix1615') < app.indexOf('function cycleCloseDay()'),
  'migração antes da leitura do ciclo'
);

/* --- simulação da lógica (reescrita aqui, sem executar o app) --- */
function fakeStorage(initial) {
  const m = new Map(Object.entries(initial || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    dump: () => Object.fromEntries(m),
  };
}
function migrate(localStorage) {
  try {
    if (localStorage.getItem('rec-cycleFix1615')) return;
    if (localStorage.getItem('rec-cycleCloseDay') === '25') {
      localStorage.setItem('rec-cycleCloseDay', '15');
      localStorage.setItem('rec-cycleStartDay', '16');
    }
    localStorage.setItem('rec-cycleFix1615', '1');
  } catch (e) { /* armazenamento indisponível: segue sem travar */ }
}

/* 1) casal 26→25 vira 16→15, flag gravada, resto intacto */
let s = fakeStorage({ 'rec-cycleStartDay': '26', 'rec-cycleCloseDay': '25', 'rec-items': '[]' });
migrate(s);
assert.deepStrictEqual(s.dump(), {
  'rec-cycleStartDay': '16', 'rec-cycleCloseDay': '15',
  'rec-items': '[]', 'rec-cycleFix1615': '1',
});

/* 2) uma vez só: voltar para 25 nos Ajustes fica 25 */
s.setItem('rec-cycleStartDay', '26'); s.setItem('rec-cycleCloseDay', '25');
migrate(s);
assert.strictEqual(s.getItem('rec-cycleCloseDay'), '25');
assert.strictEqual(s.getItem('rec-cycleStartDay'), '26');

/* 3) sem ciclo configurado: nada muda, flag gravada; escolher 25 depois fica */
s = fakeStorage({});
migrate(s);
assert.deepStrictEqual(s.dump(), { 'rec-cycleFix1615': '1' });
s.setItem('rec-cycleStartDay', '26'); s.setItem('rec-cycleCloseDay', '25');
migrate(s);
assert.strictEqual(s.getItem('rec-cycleCloseDay'), '25');

/* 4) outro fechamento não é tocado */
s = fakeStorage({ 'rec-cycleStartDay': '21', 'rec-cycleCloseDay': '20' });
migrate(s);
assert.strictEqual(s.getItem('rec-cycleCloseDay'), '20');
assert.strictEqual(s.getItem('rec-cycleStartDay'), '21');
assert.strictEqual(s.getItem('rec-cycleFix1615'), '1');

/* 5) já 16→15: intacto */
s = fakeStorage({ 'rec-cycleStartDay': '16', 'rec-cycleCloseDay': '15' });
migrate(s);
assert.strictEqual(s.getItem('rec-cycleCloseDay'), '15');
assert.strictEqual(s.getItem('rec-cycleStartDay'), '16');

/* 6) armazenamento que lança erro não trava a abertura */
assert.doesNotThrow(() => migrate({
  getItem: () => { throw new Error('indisponível'); },
  setItem: () => { throw new Error('indisponível'); },
}));

console.log('cycle-fix-1615: OK (texto + 6 casos simulados)');
