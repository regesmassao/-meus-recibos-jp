'use strict';
/* Login memorizado só na primeira vez (2026-12-31): sessão salva abre
   direto sem esperar rede (offline inclusive), confirma em fundo e só
   trava em revogação definitiva. Senha nunca é guardada. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const gate = fs.readFileSync(path.join(raiz, 'gate.js'), 'utf8');
const PRODUTO = 'recibos';

function elemento() {
  return {
    style: {}, children: [], textContent: '', innerHTML: '', hidden: false,
    classList: { add() {}, remove() {}, contains: () => false },
    appendChild() {}, remove() {}, focus() {}, setAttribute() {},
    addEventListener() {},
  };
}
function rodar({ conta, fetchImpl }) {
  const store = new Map();
  if (conta) store.set('sm-conta', JSON.stringify(conta));
  const classes = new Set();
  const sandbox = {
    console, Date, JSON, Promise, setTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    sessionStorage: { getItem: () => null, setItem() {} },
    location: { hash: '', pathname: '/', search: '' },
    history: { replaceState() {} },
    fetch: fetchImpl,
    document: {
      readyState: 'complete', hidden: false,
      head: elemento(), body: elemento(),
      documentElement: {
        classList: {
          add: (c) => classes.add(c), remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
        },
      },
      createElement: () => elemento(),
      getElementById: () => elemento(),
      addEventListener() {},
    },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(gate, sandbox);
  return { store, classes };
}
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
const memorizada = () => ({ email: 'a@b.c', token: 'tok', liberados: { [PRODUTO]: 1 } });

test('sessão memorizada abre offline, sem trava e sem pedir login', async () => {
  const { store, classes } = rodar({ conta: memorizada(), fetchImpl: () => Promise.reject(new Error('offline')) });
  assert.equal(classes.has('salro-travado'), false, 'não trava esperando rede');
  await flush();
  assert.equal(classes.has('salro-travado'), false, 'offline não desloga');
  assert.ok(store.get('sm-conta'), 'sessão continua guardada');
});

test('erro passageiro do servidor (500) não desloga sessão memorizada', async () => {
  const { store, classes } = rodar({
    conta: memorizada(),
    fetchImpl: () => Promise.resolve({ status: 500, json: () => Promise.resolve({}) }),
  });
  await flush();
  assert.equal(classes.has('salro-travado'), false);
  assert.ok(store.get('sm-conta'));
});

test('revogação definitiva (401) trava e apaga a sessão', async () => {
  const { store, classes } = rodar({
    conta: memorizada(),
    fetchImpl: () => Promise.resolve({ status: 401, json: () => Promise.resolve({}) }),
  });
  await flush();
  assert.equal(classes.has('salro-travado'), true, 'revogado volta para a tela de entrada');
  assert.equal(store.has('sm-conta'), false, 'sessão revogada é apagada');
});

test('primeira confirmação memoriza a liberação (próxima abertura é direta)', async () => {
  const { store, classes } = rodar({
    conta: { email: 'a@b.c', token: 'tok' },
    fetchImpl: () => Promise.resolve({
      status: 200,
      json: () => Promise.resolve({ email: 'a@b.c', liberados: [PRODUTO], tokenNovo: 'tok2' }),
    }),
  });
  await flush();
  assert.equal(classes.has('salro-travado'), false);
  const salva = JSON.parse(store.get('sm-conta'));
  assert.equal(salva.token, 'tok2', 'token renovado guardado');
  assert.ok(salva.liberados[PRODUTO], 'liberação memorizada');
  assert.equal('senha' in salva, false, 'senha nunca guardada');
  assert.doesNotMatch(gate, /localStorage\.setItem\([^)]*senha/);
});

test('manifest absoluto: start_url/scope/ícones/atalho sem 404 na Tela de Início', () => {
  const m = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.start_url, '/-meus-recibos-jp/');
  assert.equal(m.scope, '/-meus-recibos-jp/');
  for (const i of m.icons) assert.ok(i.src.startsWith('/-meus-recibos-jp/icon-'), i.src);
  assert.ok(m.shortcuts[0].url.startsWith('/-meus-recibos-jp/?'), m.shortcuts[0].url);
  assert.ok(m.shortcuts[0].icons[0].src.startsWith('/-meus-recibos-jp/icon-'));
});
