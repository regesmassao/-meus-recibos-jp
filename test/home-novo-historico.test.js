'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const futuro = require('../futuro.js');

const kv = {
  'msj-employees': JSON.stringify([
    { id: 'principal', name: 'Pessoa A' }, { id: 'pessoa-b', name: 'Pessoa B' }
  ]),
  'msj-v4-3-months-2026-10': JSON.stringify({ source: 'payslip', net: 240000 }),
  'msj-v4-3-months-2026-11': JSON.stringify({ source: 'payslip', net: 250000 }),
  'msj-v4-3-months-2026-12': JSON.stringify({ estOnly: true, estNet: 260000 }),
  'msj-func-pessoa-b-months-2026-11': JSON.stringify({ source: 'payslip', net: 180000 }),
  'msj-func-pessoa-b-months-2026-12': JSON.stringify({ source: 'payslip', net: 190000 })
};

test('histórico Salário: meses anteriores entram, casal somado, estimativa marcada', () => {
  const h = futuro.salarioHistoricoDeMapa(kv, { lidaEm: '2026-12-30T00:00:00.000Z' });
  assert.deepEqual(h.map(x => [x.competencia, x.valor, x.ehEstimativa]), [
    ['2026-10', 240000, false], ['2026-11', 430000, false], ['2026-12', 450000, true]
  ]);
});

test('holerite substitui estimativa da mesma competência, sem duplicar', () => {
  const antes = futuro.salarioHistoricoDeMapa(kv, { lidaEm: '2026-12-30T00:00:00.000Z' });
  const depois = futuro.sanitizeHistoricoSalario(antes.concat([
    { competencia: '2026-12', valor: 455000, ehEstimativa: false, pessoas: [], lidaEm: '2027-01-05T00:00:00.000Z' }
  ]));
  assert.equal(depois.length, 3);
  assert.equal(depois[2].valor, 455000);
  assert.equal(depois[2].ehEstimativa, false);
  /* estimativa velha não volta por cima do holerite */
  const volta = futuro.sanitizeHistoricoSalario(depois.concat(antes));
  assert.equal(volta[2].valor, 455000);
});

test('importar backup grava histórico completo no futuro', () => {
  futuro.setFuturo({});
  const r = futuro.importarBackupSalario({
    app: 'meu-salario-japao', exportedAt: '2026-12-30T00:00:00.000Z', data: kv
  });
  assert.equal(r.ok, true);
  assert.equal(futuro.getFuturo().historicoSalario.length, 3);
});

test('backup antigo sem histórico não apaga o histórico local (merge)', () => {
  const antes = futuro.getFuturo().historicoSalario.length;
  futuro.futuroMerge({ contas: [], parcelas: [], vencimentos: [], renda: null });
  assert.equal(futuro.getFuturo().historicoSalario.length, antes);
});

test('tela inicial formato novo presente e versão/cache alinhados', () => {
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const fut = fs.readFileSync(path.join(root, 'futuro.js'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(index.includes('id="homeNovo"'));
  assert.ok(fut.includes('Saldo do mês') && fut.includes('Histórico do Salário'));
  assert.ok(fut.includes('Sua prontidão do mês') && fut.includes('Marcos simples'));
  const versao = (app.match(/var APP_VERSION = '([0-9.]+)';/) || [])[1];
  assert.equal(versao, '1.35.19');
  assert.ok(sw.includes('recibos-jp-v' + versao.replace(/\./g, '-')));
});

test('v1.35.19: saídas do mês baixam do salário do mês anterior', () => {
  assert.equal(futuro.futCompEntradaReferencia('2027-01'), '2026-12');
  assert.equal(futuro.futCompEntradaReferencia('2027-03'), '2027-02');
  const fut = fs.readFileSync(path.join(__dirname, '..', 'futuro.js'), 'utf8');
  assert.ok(fut.includes('lerRendaDoSalario(compEntrada)'));
  assert.ok(fut.includes('h.competencia === compEntrada'));
  assert.ok(!fut.includes('lerRendaDoSalario(comp)'));
  assert.ok(fut.includes('salário de '));
});
