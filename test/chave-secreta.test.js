'use strict';
/* Chave secreta/senha nunca visível por padrão (auditoria 2026-12-31):
   type=password no HTML/gate, autocomplete=off, olho rotulado
   mostrar/ocultar, e nenhum console.* logando segredo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (n) => fs.readFileSync(path.join(raiz, n), 'utf8');
const index = ler('index.html');
const app = ler('app.js');
const gate = ler('gate.js');

test('chave secreta nasce mascarada no HTML, autocomplete off', () => {
  assert.match(index, /<input id="driveKey" type="password" autocomplete="off"/);
  assert.doesNotMatch(index, /<input id="driveKey" type="text"/);
});
test('olho rotulado mostrar/ocultar a chave, com aria', () => {
  assert.match(index, /id="driveKeyToggle"[^>]*aria-controls="driveKey"[^>]*aria-pressed="false"[^>]*aria-label="Mostrar chave secreta">👁 Mostrar chave</);
  assert.match(app, /driveKeyToggle/);
  assert.match(app, /Ocultar chave/);
});
test('senhas da trava mascaradas, autocomplete off, com olho rotulado', () => {
  for (const id of ['salroSenha', 'salroSenhaNova']) {
    assert.match(gate, new RegExp(`<input id="${id}" type="password" autocomplete="off"`), id);
    assert.match(gate, new RegExp(`id="${id}Toggle"[^>]*aria-pressed="false"`), id);
  }
  assert.match(gate, /Mostrar senha/);
  assert.match(gate, /Ocultar /);
});
test('nenhum console.* em produção (segredo nunca logado)', () => {
  for (const [nome, t] of [['app.js', app], ['gate.js', gate], ['index.html', index]]) {
    assert.doesNotMatch(t, /console\.(log|debug|info|warn|error)\s*\(/, nome);
  }
});

test('quadradinhos copiar/colar por campo, sem botão gigante (v1.35.14)', () => {
  for (const [id, label] of [['driveUrlCopy', 'Copiar link'], ['driveUrlPaste', 'Colar link'],
                             ['driveKeyCopy', 'Copiar chave'], ['driveKeyPaste', 'Colar chave']]) {
    assert.match(index, new RegExp(`id="${id}" class="square-btn"[^>]*aria-label="${label}" title="${label}"`), id);
  }
  assert.doesNotMatch(index, /driveCopyAccess/);
  assert.doesNotMatch(index, /📋 Copiar acesso/);
  assert.match(index, /id="driveCopyWarn"[^>]*>[^<]*inclui a chave secreta — trate como senha/);
  assert.match(index, /id="driveCopyStatus"[^>]*role="status"/);
  assert.match(app, /function driveCopyField/);
  assert.match(app, /function drivePasteField/);
  assert.match(app, /function driveExtractField/);
  assert.match(app, /Link do script:/);
  assert.match(app, /Chave secreta:/);
  assert.match(app, /inclui a chave secreta, trate como senha/);
  assert.match(app, /driveUrlCopy/);
  assert.match(app, /driveKeyPaste/);
  assert.doesNotMatch(app, /function driveCopyAccess/);
});
