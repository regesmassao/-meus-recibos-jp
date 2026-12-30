'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const futuro = require('../futuro.js');

test('salarioDisplayNet: holerite vence estimativa e bônus não duplica', () => {
  assert.deepEqual(
    futuro.salarioDisplayNet({ source: 'payslip', net: 250000, estNet: 210000 }),
    { valor: 250000, ehEstimativa: false, hasPayslip: true }
  );
  assert.deepEqual(
    futuro.salarioDisplayNet({ estOnly: true, estNet: 195400 }),
    { valor: 195400, ehEstimativa: true, hasPayslip: false }
  );
  assert.deepEqual(
    futuro.salarioDisplayNet({ source: 'payslip', net: 250000, bonusEntry: { net: 50000 } }),
    { valor: 300000, ehEstimativa: false, hasPayslip: true }
  );
  assert.deepEqual(
    futuro.salarioDisplayNet({
      source: 'payslip',
      net: 300000,
      bonusEntry: { net: 50000 },
      raiox: { earnings: [{ term: 'bonusPay', amount: 60000 }] }
    }),
    { valor: 300000, ehEstimativa: false, hasPayslip: true }
  );
  assert.equal(futuro.salarioDisplayNet({ gross: 300000 }), null);
});

test('salarioLerDeMapa: soma casal, respeita competência e marca estimativa', () => {
  const kv = {
    'msj-employees': JSON.stringify([
      { id: 'principal', name: 'Pessoa A', color: '#2563eb' },
      { id: 'pessoa-b', name: 'Pessoa B', color: '#db2777' }
    ]),
    'msj-v4-3-months-2026-12': JSON.stringify({ source: 'payslip', net: 240000 }),
    'msj-v4-3-months-2027-01': JSON.stringify({ estOnly: true, estNet: 260000 }),
    'msj-func-pessoa-b-months-2026-12': JSON.stringify({ source: 'payslip', net: 180000 })
  };

  const r = futuro.salarioLerDeMapa(kv, '2027-01', { origem: 'localStorage', lidaEm: '2026-12-29T10:00:00.000Z' });
  assert.equal(r.fonte, 'salario');
  assert.equal(r.origem, 'localStorage');
  assert.equal(r.valor, 440000);
  assert.equal(r.competencia, '2027-01');
  assert.equal(r.ehEstimativa, true);
  assert.deepEqual(r.pessoas, [
    { id: 'principal', name: 'Pessoa A', valor: 260000, competencia: '2027-01', ehEstimativa: true },
    { id: 'pessoa-b', name: 'Pessoa B', valor: 180000, competencia: '2026-12', ehEstimativa: false }
  ]);
});

test('importarBackupSalario: valida envelope do app meu-salario-japao', () => {
  const ruim = futuro.importarBackupSalario({ app: 'outro-app', data: {} });
  assert.equal(ruim.ok, false);

  const vazio = futuro.importarBackupSalario({ app: 'meu-salario-japao', data: {} });
  assert.equal(vazio.ok, false);

  const ok = futuro.importarBackupSalario({
    app: 'meu-salario-japao',
    version: 1,
    exportedAt: '2026-12-29T12:00:00.000Z',
    data: {
      'msj-v4-3-months-2026-12': JSON.stringify({ source: 'payslip', net: 275000 })
    }
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.renda.valor, 275000);
  assert.equal(ok.renda.origem, 'backup-salario');
  assert.equal(ok.renda.ehEstimativa, false);
  assert.equal(futuro.getFuturo().renda.valor, 275000);
});
