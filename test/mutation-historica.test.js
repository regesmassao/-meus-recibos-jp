'use strict';
/* Mutation histórica (2026-12-24): protege os bugs reais já acontecidos.
   Gate executado em vm com DOM/localStorage falsos; funções puras do
   app.js/futuro.js extraídas por marcadores e executadas de verdade.
   Rodar: node --test test/mutation-historica.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

function storageFake(inicial) {
  const m = new Map(Object.entries(inicial || {}));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m,
  };
}
function rodarGate({ dados = {}, fetchImpl } = {}) {
  const localStorage = storageFake(dados);
  const sessionStorage = storageFake();
  const registro = new Map();
  const classes = new Set();
  const ouvintes = {};
  function elemento(tag) {
    const el = {
      tag, id: '', className: '', style: {}, value: '', textContent: '', children: [],
      appendChild(filho) { if (filho.id) registro.set(filho.id, filho); this.children.push(filho); return filho; },
      remove() { if (this.id) registro.delete(this.id); },
      focus() {},
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
      get: () => html,
      set: (v) => {
        html = v;
        for (const mm of v.matchAll(/id="([^"]+)"/g)) {
          if (!registro.has(mm[1])) { const e = elemento('div'); e.id = mm[1]; registro.set(mm[1], e); }
        }
      },
    });
    return el;
  }
  const document = {
    readyState: 'complete',
    documentElement: elemento('html'),
    head: elemento('head'),
    body: elemento('body'),
    createElement: (tag) => elemento(tag),
    getElementById: (id) => registro.get(id) || null,
    addEventListener: (ev, fn) => { (ouvintes[ev] = ouvintes[ev] || []).push(fn); },
  };
  document.documentElement.classList = {
    add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
  };
  const ctx = vm.createContext({
    localStorage, sessionStorage, document, console,
    location: { hash: '', pathname: '/', search: '' },
    history: { replaceState() {} },
    fetch: fetchImpl || (() => Promise.reject(new Error('sem rede no teste'))),
    Date, JSON, Promise, setTimeout,
  });
  vm.runInContext(ler('gate.js'), ctx);
  for (const fn of ouvintes.DOMContentLoaded || []) fn();
  return { localStorage, registro, travado: () => classes.has('salro-travado') };
}
const esperar = () => new Promise((r) => setImmediate(r));
const fetchConta = (liberados) => () => Promise.resolve({
  status: 200,
  json: () => Promise.resolve({ email: 'a@b.c', liberados }),
});

test('gate: visitante novo sem dados e sem compra fica travado, nada é apagado', () => {
  const g = rodarGate();
  assert.equal(g.travado(), true);
  const trava = g.registro.get('salroTrava');
  assert.ok(trava);
  assert.match(trava.innerHTML, /R\$ 59,70 <span>lançamento/);
  assert.match(trava.innerHTML, /id="salroEsqueci">Esqueci minha senha<\/button>/);
  assert.equal(g.localStorage.length, 0);
});

test('gate: casal com recibos salvos entra direto, dados intactos', () => {
  const dados = { 'rec-items': '[{"id":"1","amount":1000}]' };
  const g = rodarGate({ dados });
  assert.equal(g.travado(), false);
  assert.equal(g.localStorage.getItem('rec-items'), dados['rec-items']);
});

test('gate: dado vazio ([]) não conta como uso', () => {
  assert.equal(rodarGate({ dados: { 'rec-items': '[]' } }).travado(), true);
});

test('gate: conta com Recibos liberado entra; sem liberação e sem dados trava', async () => {
  const ok = rodarGate({
    dados: { 'sm-conta': JSON.stringify({ email: 'a@b.c', token: 'tok' }) },
    fetchImpl: fetchConta(['recibos']),
  });
  await esperar(); await esperar();
  assert.equal(ok.travado(), false);
  const nao = rodarGate({
    dados: { 'sm-conta': JSON.stringify({ email: 'a@b.c', token: 'tok' }) },
    fetchImpl: fetchConta(['salario']),
  });
  await esperar(); await esperar();
  assert.equal(nao.travado(), true);
});

test('gate: sem internet + dados neste celular = entra', async () => {
  const g = rodarGate({
    dados: {
      'sm-conta': JSON.stringify({ email: 'a@b.c', token: 'tok' }),
      'rec-profile': '{"name":"x"}',
    },
  });
  await esperar(); await esperar();
  assert.equal(g.travado(), false);
});

test('olho de valores nunca borra os campos da trava', () => {
  const gate = ler('gate.js');
  assert.match(gate, /#salroTrava input:not\(\[type="password"\]\)\{-webkit-text-security:none!important;text-security:none!important;filter:none!important\}/);
  assert.match(gate, /#salroTrava input\[type="password"\]\{-webkit-text-security:disc/);
});

/* ---- funções puras extraídas e executadas ---- */
function extrair(arquivo, inicio, fim, extras, nomes) {
  const src = ler(arquivo);
  const a = src.indexOf(inicio);
  const b = src.indexOf(fim, a);
  assert.ok(a >= 0 && b > a, 'marcadores: ' + inicio);
  const ctx = vm.createContext(Object.assign({ console, Date, Math, JSON }, extras || {}));
  return vm.runInContext(src.slice(a, b) + '\n;({' + nomes.join(',') + '})', ctx);
}
const lsCiclo = storageFake();
function puras() {
  return extrair('app.js', 'function pad2(', 'function newId(',
    { localStorage: lsCiclo },
    ['pad2', 'toISODate', 'fmtYen', 'moneyClass', 'monthKeyOf', 'cycleCloseDay',
     'cycleStartDayForClose', 'cycleCloseDayForStart', 'periodKeyOf', 'periodRange', 'periodOfDate']);
}

test('ciclo editável + total pela data do recibo (não pela foto)', () => {
  const f = puras();
  for (let d = 1; d <= 31; d++) assert.equal(f.cycleCloseDayForStart(f.cycleStartDayForClose(d)), d);
  assert.equal(f.periodKeyOf('2026-12-25', 25), '2026-12');
  assert.equal(f.periodKeyOf('2026-12-26', 25), '2027-01');
  assert.equal(f.periodKeyOf('2027-02-28', 31), '2027-02');
  assert.equal(f.periodKeyOf('2026-12-31', null), '2026-12');
  const r = f.periodRange(2026, 11, 25); /* dezembro, fecha 25 */
  assert.equal(r.start, '2026-11-26');
  assert.equal(r.end, '2026-12-25');
  assert.deepEqual({ ...f.periodOfDate('2026-12-10') }, { y: 2026, m: 11 });
  assert.equal(f.fmtYen(1234567), '¥1,234,567');
  assert.equal(f.moneyClass(-5, 'total'), 'mneg');
  assert.equal(f.moneyClass(5, 'total'), 'mpos');
  assert.equal(f.moneyClass(5, 'out'), 'mneg');
  assert.equal(f.moneyClass(5, 'in'), '');
  assert.equal(f.moneyClass(0, 'total'), '');
});

test('monthTotalForKey: recibo pela data, conta pelo vencimento, transferência fora', () => {
  const f = puras();
  const itens = [
    { type: 'recibo', date: '2026-12-10', amount: 1000, photoAt: '2027-01-05' },
    { type: 'recibo', date: '2026-11-30', amount: 500 },
    { type: 'conta', date: '2026-11-20', dueDate: '2026-12-27', amount: 2000 },
    { type: 'transferencia', date: '2026-12-15', amount: 99999 },
  ];
  const g = extrair('app.js', 'function monthTotalForKey(', 'function savedFeedbackText(',
    { visibleItems: () => itens, periodKeyOf: (iso) => f.periodKeyOf(iso, null) },
    ['monthTotalForKey']);
  assert.equal(g.monthTotalForKey('2026-12'), 3000);
  assert.equal(g.monthTotalForKey('2026-11'), 500);
});

function parser() {
  const base = puras();
  return extrair('app.js', 'function findAllDates(', 'function isoFromMs(',
    {
      localStorage: lsCiclo,
      pad2: base.pad2, toISODate: base.toISODate, todayISO: () => '2026-12-24',
      CONTA_KEYWORDS: ['請求', 'お支払い', 'お支払', '払込', '期限', '振込'],
      PROMO_KEYWORDS: ['OFF', 'セール', 'クーポン', '割引'],
      CATEGORY_HINTS: [[/セブン|ローソン/, 'Konbini'], [/スーパー|イオン/, 'Supermercado']],
    },
    ['extractFromText', 'extractMoney', 'extractReceiptTime', 'findDuplicateReceipt', 'findAllDates', 'scanTaxes', 'isPricedItemLine']);
}

test('OCR nunca inventa: sem valor legível = sem total; sem hora = null', () => {
  const p = parser();
  const vazio = p.extractFromText('obrigado pela compra\nvolte sempre');
  assert.ok(!vazio.amount, 'amount vazio/nulo, nunca inventado: ' + vazio.amount);
  assert.equal(p.extractReceiptTime('2026年12月20日\n合計 1,000'), null);
  assert.equal(p.extractReceiptTime('2026年12月20日 14:32\n合計 1,000'), '14:32');
});

test('OCR: total impresso manda e data é a do papel', () => {
  const p = parser();
  const r = p.extractFromText('スーパー\n2026年12月20日 14:32\n小計 909\n消費税 91\n合計 ¥1,000\nお預り 5,000\nお釣り 4,000');
  assert.equal(r.amount, 1000);
  assert.equal(r.date, '2026-12-20');
  assert.equal(r.time, '14:32');
});

test('duplicado: data+valor iguais avisam mesmo com loja diferente; hora diferente libera', () => {
  const p = parser();
  const lista = [{ id: 'a', date: '2026-12-20', amount: 1000, store: 'Loja X', time: '14:32' }];
  assert.ok(p.findDuplicateReceipt(lista, { date: '2026-12-20', amount: 1000, store: 'Outra', time: '14:32' }));
  assert.equal(p.findDuplicateReceipt(lista, { date: '2026-12-20', amount: 1000, store: 'Loja X', time: '15:00' }), null);
  assert.equal(p.findDuplicateReceipt(lista, { date: '2026-12-20', amount: 999, store: 'Loja X' }), null);
  assert.equal(p.findDuplicateReceipt(lista, { date: '2026-12-20', amount: 1000 }, 'a'), null);
});

test('merge por id: mais novo vence, cópia velha nunca sobrescreve, foto local fica', () => {
  const base = puras();
  const p = parser();
  const g = extrair('app.js', 'function numOrNull_(', /* v1.35.8: sanitizeItem usa sanitizeLines */ 'function mergeImport(',
    {
      CATEGORIES: ['Supermercado', 'Outros'],
      TYPES: { recibo: 'Recibo', conta: 'Conta', promocao: 'Promoção', transferencia: 'Transferência' },
      todayISO: () => '2026-12-24',
      normalizePlaceName: (s) => String(s || '').trim(),
      isoFromMs: () => '2026-12-24',
    }, ['sanitizeItem']);
  const m = extrair('app.js', 'function mergeImport(', '/* ============ Lugares',
    { sanitizeItem: g.sanitizeItem }, ['mergeImport']);
  const local = [{ id: '1', type: 'recibo', date: '2026-12-20', amount: 1000, store: 'A', category: 'Outros', createdAt: 100, updatedAt: 200, photo: 'data:image/png;base64,x' }];
  const velha = [{ id: '1', type: 'recibo', date: '2026-12-20', amount: 555, store: 'A', category: 'Outros', createdAt: 100, updatedAt: 150 }];
  const r1 = m.mergeImport(local, velha);
  assert.equal(r1.items[0].amount, 1000);
  assert.equal(r1.updated, 0);
  const nova = [{ id: '1', type: 'recibo', date: '2026-12-20', amount: 1200, store: 'A', category: 'Outros', createdAt: 100, updatedAt: 300 },
                { id: '2', type: 'recibo', date: '2026-12-21', amount: 300, store: 'B', category: 'Outros', createdAt: 100, updatedAt: 300 }];
  const r2 = m.mergeImport(local, nova);
  assert.equal(r2.items.length, 2);
  assert.equal(r2.added, 1);
  const um = r2.items.find((i) => i.id === '1');
  assert.equal(um.amount, 1200);
  assert.equal(um.photo, 'data:image/png;base64,x');
  assert.ok(base && p);
});

test('nada salva sem revisão: leitura abre a tela de revisão', () => {
  const src = ler('app.js');
  const a = src.indexOf('function openReview(');
  const b = src.indexOf('\nfunction ', a + 10);
  assert.ok(a >= 0);
  assert.match(src.slice(a, b), /Confira antes de salvar/);
  assert.match(src.slice(a, b), /showView\('review'\)/);
});

test('Futuro: % da categoria, parcela fecha total exato, comprometido e merge', () => {
  const ls = storageFake();
  const f = extrair('futuro.js', 'function formatarPorcento(', '/* D — renda',
    { localStorage: ls },
    ['formatarPorcento', 'porcentoNumero', 'futAddMeses', 'futDataVenc',
     'gerarVencimentos', 'futSaldoParcela', 'futComprometido', 'futContaNaCompetencia', 'sanitizeFuturo']);
  assert.equal(f.formatarPorcento(1, 4), '25,0%');
  assert.equal(f.formatarPorcento(0, 100), '0,0%');
  assert.equal(f.formatarPorcento(1, 10000), '<0,1%');
  assert.equal(f.formatarPorcento(5, 0), null);
  assert.equal(f.porcentoNumero(1, 4), 0.25);
  assert.equal(f.futAddMeses('2026-12', 1), '2027-01');
  assert.equal(f.futDataVenc('2027-02', 31), '2027-02-28');
  assert.equal(f.futContaNaCompetencia({ inicio: '2026-12', periodicidade: 'bimestral' }, '2027-01'), false);
  assert.equal(f.futContaNaCompetencia({ inicio: '2026-12', periodicidade: 'bimestral' }, '2027-02'), true);
  assert.equal(f.futContaNaCompetencia({ inicio: '2026-12', fim: '2026-12', periodicidade: 'mensal' }, '2027-01'), false);

  const estado = {
    contas: [{ id: 'c1', nome: 'Aluguel', ativa: true, inicio: '2026-12', fim: null, periodicidade: 'mensal', diaVencimento: 27, tipoValor: 'fixo', valorFixo: 80000, valorEstimado: 0 }],
    parcelas: [{ id: 'p1', nome: 'Geladeira', estado: 'ativa', valorTotal: 10000, numeroParcelas: 3, valorParcela: 3333, primeiraCompetencia: '2026-12', diaVencimento: 10 }],
    vencimentos: [], renda: null,
  };
  f.gerarVencimentos(estado, '2026-12-24');
  const n1 = estado.vencimentos.length;
  f.gerarVencimentos(estado, '2026-12-24'); /* idempotente: rodar de novo não duplica */
  assert.equal(estado.vencimentos.length, n1);
  const parc = estado.vencimentos.filter((v) => v.parcelaId === 'p1');
  assert.deepEqual(parc.map((v) => v.valorPrevisto), [3333, 3333, 3334]);
  const comp = f.futComprometido(estado, '2026-12');
  assert.equal(comp.recorrentes, 80000);
  assert.equal(comp.parcelas, 3333);
  assert.equal(comp.total, 83333);
  parc[0].estado = 'pago'; parc[0].valorPago = 3333;
  const saldo = f.futSaldoParcela(estado, estado.parcelas[0]);
  assert.equal(saldo.pagas, 1);
  assert.equal(saldo.faltam, 2);
  assert.equal(saldo.saldo, 6667);
});

test('gate: CSS trava só o app (body>*), botão esqueci válido', () => {
  const g = rodarGate();
  assert.match(ler('gate.js'), /html\.salro-travado body>\*:not\(#salroTrava\)\{visibility:hidden\}/);
  assert.match(g.registro.get('salroTrava').innerHTML,
    /<button type="button" class="salroTravaLink" id="salroEsqueci">Esqueci minha senha<\/button>/);
});

test('OCR imposto interno degradado e linha de item não vira loja', () => {
  const p = parser();
  assert.deepEqual([...p.scanTaxes(['(内費科等 8% ¥78)']).inner], [78]);
  assert.deepEqual([...p.scanTaxes(['8% ¥78']).inner], []);
  assert.equal(p.isPricedItemLine(['abcd ¥100'], 'abcd'), true);
  assert.equal(p.isPricedItemLine(['abc ¥100'], 'abc'), false);
});

test('sanitize: campo ausente vira vazio, nunca "undefined"; OCR lê até 3000px', () => {
  const g = extrair('app.js', 'function numOrNull_(', /* v1.35.8: sanitizeItem usa sanitizeLines */ 'function transferRoute(',
    {
      CATEGORIES: ['Outros'],
      TYPES: { recibo: 'Recibo' },
      todayISO: () => '2026-12-24',
      normalizePlaceName: (s) => String(s || '').trim(),
      isoFromMs: () => '2026-12-24',
    }, ['sanitizeItem']);
  const it = g.sanitizeItem({ id: 'x', amount: -50, category: 'Inventada' });
  assert.equal(it.link, '');
  assert.equal(it.amount, 0);
  assert.equal(it.category, 'Outros');
  assert.match(ler('app.js'), /var OCR_SOURCE_MAX = 3000;/);
});
