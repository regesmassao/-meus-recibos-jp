/* ============================================================
   Recibos — Pacote Futuro (A contas recorrentes, B parcelas,
   C página da conta, D comprometido + renda) — v1.34.1
   + redistribuição celular 2026-12-20 (calendário de
   quadradinhos + próximo compromisso fixo).
   CÓPIA LOCAL DE ADIANTAMENTO (2026-12-18): nada publicado.
   Spec: specs-pos-22/recibos-pacote-futuro.md + regra-porcento.
   Carregado DEPOIS de app.js; usa os globais dele (items,
   saveItems, esc, fmtYen, toast, showView, CATEGORIES...).
   Estado próprio em localStorage 'rec-futuro-v1' (pequeno, sem
   foto) e viaja no backup/nuvem dentro do envelope (campo
   `futuro`) — backup antigo sem o campo não apaga o Futuro.
   ============================================================ */

/* ---------- % da casa (spec regra-porcento §4/§5) ---------- */
/* 1 casa decimal, vírgula; <0,1% pra parte ínfima; todo zero ou
   ausente -> null (nenhuma % inventada). */
function formatarPorcento(parte, todo) {
  if (todo == null || !isFinite(Number(todo)) || Number(todo) === 0) return null;
  if (parte == null || !isFinite(Number(parte))) return null;
  var pct = Number(parte) / Number(todo) * 100;
  if (pct > 0 && pct < 0.05) return '<0,1%';
  if (pct < 0 && pct > -0.05) return '>-0,1%';
  var r = Math.round(Math.abs(pct) * 10) / 10; /* metade pra cima */
  var txt = r.toFixed(1).replace('.', ',') + '%';
  return (pct < 0 ? '-' : '') + txt;
}
function porcentoNumero(parte, todo) { /* fração p/ Excel (número real) */
  if (!todo || !isFinite(Number(todo)) || Number(todo) === 0) return null;
  return Number(parte) / Number(todo);
}

/* ---------- datas / competências (puras) ---------- */
function futPad2(n) { return (n < 10 ? '0' : '') + n; }
function futCompDe(iso) { return String(iso || '').slice(0, 7); }
function futAddMeses(comp, n) {
  var y = +String(comp).slice(0, 4), m = +String(comp).slice(5, 7) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + futPad2(m + 1);
}
function futDiffMeses(a, b) { /* b - a, em meses */
  return (+String(b).slice(0, 4) - +String(a).slice(0, 4)) * 12 +
    (+String(b).slice(5, 7) - +String(a).slice(5, 7));
}
function futUltimoDia(comp) {
  return new Date(+comp.slice(0, 4), +comp.slice(5, 7), 0).getDate();
}
function futDataVenc(comp, dia) {
  var d = Math.min(Math.max(1, parseInt(dia, 10) || 1), futUltimoDia(comp));
  return comp + '-' + futPad2(d);
}
function futCompValida(c) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(c || '')); }

/* ---------- estado ---------- */
var FUTURO_LS_KEY = 'rec-futuro-v1';
var futuro = { contas: [], parcelas: [], vencimentos: [], renda: null, historicoSalario: [] };
var futuroEditando = null; /* {tipo:'conta'|'parcela', id|null} */
var futuroHeroAnimado = false;
var futuroCalComp = null; /* mês do calendário pequeno */
var futuroDiaSel = null; /* dia tocado no calendário */

function futuroVazio() { return { contas: [], parcelas: [], vencimentos: [], renda: null, historicoSalario: [] }; }
function futNum(v) { var n = Math.round(Number(v) || 0); return n > 0 ? n : 0; }
function futId(prefixo) {
  return prefixo + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
function sanitizeConta(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  return {
    id: String(raw.id), nome: String(raw.nome || 'Conta').slice(0, 80),
    categoria: (typeof CATEGORIES !== 'undefined' && CATEGORIES.indexOf(raw.categoria) >= 0)
      ? raw.categoria : 'Contas da casa',
    tipoValor: raw.tipoValor === 'variavel' ? 'variavel' : 'fixo',
    valorFixo: futNum(raw.valorFixo), valorEstimado: futNum(raw.valorEstimado),
    periodicidade: ['mensal', 'bimestral', 'anual'].indexOf(raw.periodicidade) >= 0
      ? raw.periodicidade : 'mensal',
    diaVencimento: Math.min(31, Math.max(1, parseInt(raw.diaVencimento, 10) || 1)),
    formaPagamento: ['debito', 'boleto', 'cartao'].indexOf(raw.formaPagamento) >= 0
      ? raw.formaPagamento : 'debito',
    diasAviso: [0, 1, 3, 7].indexOf(parseInt(raw.diasAviso, 10)) >= 0 ? parseInt(raw.diasAviso, 10) : 3,
    inicio: futCompValida(raw.inicio) ? raw.inicio : futCompDe(typeof todayISO === 'function' ? todayISO() : '2026-01-01'),
    fim: futCompValida(raw.fim) ? raw.fim : null,
    ativa: raw.ativa !== false,
    criadoEm: Number(raw.criadoEm) || Date.now(),
    atualizadoEm: Number(raw.atualizadoEm) || Number(raw.criadoEm) || Date.now(),
    apagadoEm: Number(raw.apagadoEm) || null
  };
}
function sanitizeParcela(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  var n = Math.min(120, Math.max(1, parseInt(raw.numeroParcelas, 10) || 1));
  var total = futNum(raw.valorTotal), vp = futNum(raw.valorParcela);
  if (!total && vp) total = vp * n;
  if (!vp && total) vp = Math.floor(total / n);
  return {
    id: String(raw.id), nome: String(raw.nome || 'Compra parcelada').slice(0, 80),
    categoria: (typeof CATEGORIES !== 'undefined' && CATEGORIES.indexOf(raw.categoria) >= 0)
      ? raw.categoria : 'Compras',
    valorTotal: total, numeroParcelas: n, valorParcela: vp,
    primeiraCompetencia: futCompValida(raw.primeiraCompetencia)
      ? raw.primeiraCompetencia : futCompDe(typeof todayISO === 'function' ? todayISO() : '2026-01-01'),
    diaVencimento: Math.min(31, Math.max(1, parseInt(raw.diaVencimento, 10) || 1)),
    onde: String(raw.onde || '').slice(0, 60),
    estado: ['ativa', 'quitada', 'cancelada'].indexOf(raw.estado) >= 0 ? raw.estado : 'ativa',
    criadoEm: Number(raw.criadoEm) || Date.now(),
    atualizadoEm: Number(raw.atualizadoEm) || Number(raw.criadoEm) || Date.now(),
    apagadoEm: Number(raw.apagadoEm) || null
  };
}
function sanitizeVencimento(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  return {
    id: String(raw.id),
    contaId: raw.contaId ? String(raw.contaId) : null,
    parcelaId: raw.parcelaId ? String(raw.parcelaId) : null,
    numero: parseInt(raw.numero, 10) || null,
    competencia: futCompValida(raw.competencia) ? raw.competencia : null,
    dataVencimento: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.dataVencimento || '')) ? raw.dataVencimento : null,
    valorPrevisto: futNum(raw.valorPrevisto),
    ehEstimativa: !!raw.ehEstimativa,
    estado: ['aberto', 'pago', 'cancelado'].indexOf(raw.estado) >= 0 ? raw.estado : 'aberto',
    pagamentoId: raw.pagamentoId ? String(raw.pagamentoId) : null,
    valorPago: raw.valorPago == null ? null : futNum(raw.valorPago),
    pagoEm: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.pagoEm || '')) ? raw.pagoEm : null,
    atualizadoEm: Number(raw.atualizadoEm) || 0
  };
}
function sanitizeHistoricoSalario(raw) {
  var byComp = {};
  (Array.isArray(raw) ? raw : []).forEach(function (h) {
    if (!h || !futCompValida(h.competencia) || futNum(h.valor) <= 0) return;
    var pessoas = (Array.isArray(h.pessoas) ? h.pessoas : []).slice(0, 10).map(function (p) {
      if (!p || futNum(p.valor) <= 0) return null;
      return { id: String(p.id || '').slice(0, 60), name: String(p.name || 'Pessoa').slice(0, 60),
        valor: futNum(p.valor), competencia: futCompValida(p.competencia) ? p.competencia : h.competencia,
        ehEstimativa: !!p.ehEstimativa };
    }).filter(Boolean);
    var item = { competencia: h.competencia, valor: futNum(h.valor),
      ehEstimativa: !!h.ehEstimativa, pessoas: pessoas, lidaEm: h.lidaEm || null };
    var atual = byComp[h.competencia];
    if (!atual || historicoVence(item, atual)) byComp[h.competencia] = item;
  });
  return Object.keys(byComp).sort().map(function (c) { return byComp[c]; }).slice(-36);
}
/* Holerite (não estimativa) sempre vence estimativa da mesma
   competência — substitui, nunca soma. Empate: leitura mais nova. */
function historicoVence(novo, atual) {
  if (!!novo.ehEstimativa !== !!atual.ehEstimativa) return !novo.ehEstimativa;
  return String(novo.lidaEm || '') >= String(atual.lidaEm || '');
}
function sanitizeFuturo(raw) {
  var out = futuroVazio();
  if (!raw || typeof raw !== 'object') return out;
  out.contas = (Array.isArray(raw.contas) ? raw.contas : []).map(sanitizeConta).filter(Boolean);
  out.parcelas = (Array.isArray(raw.parcelas) ? raw.parcelas : []).map(sanitizeParcela).filter(Boolean);
  out.vencimentos = (Array.isArray(raw.vencimentos) ? raw.vencimentos : []).map(sanitizeVencimento).filter(Boolean);
  if (raw.renda && futNum(raw.renda.valor) > 0) {
    var pessoas = Array.isArray(raw.renda.pessoas)
      ? raw.renda.pessoas.slice(0, 10).map(function (p) {
        if (!p || typeof p !== 'object' || futNum(p.valor) <= 0) return null;
        return {
          id: String(p.id || '').slice(0, 60),
          name: String(p.name || 'Pessoa').slice(0, 60),
          valor: futNum(p.valor),
          competencia: futCompValida(p.competencia) ? p.competencia : null,
          ehEstimativa: !!p.ehEstimativa
        };
      }).filter(Boolean)
      : [];
    out.renda = {
      valor: futNum(raw.renda.valor),
      competencia: futCompValida(raw.renda.competencia) ? raw.renda.competencia : null,
      fonte: raw.renda.fonte === 'salario' ? 'salario' : 'manual-temporaria',
      origem: raw.renda.origem === 'localStorage' || raw.renda.origem === 'backup-salario'
        ? raw.renda.origem : 'manual',
      ehEstimativa: !!raw.renda.ehEstimativa,
      pessoas: pessoas,
      lidaEm: raw.renda.lidaEm || null
    };
  }
  out.historicoSalario = sanitizeHistoricoSalario(raw.historicoSalario);
  return out;
}
function futuroLoad() {
  try { futuro = sanitizeFuturo(JSON.parse(localStorage.getItem(FUTURO_LS_KEY) || 'null')); }
  catch (e) { futuro = futuroVazio(); }
  return futuro;
}
function futuroSave() {
  try { localStorage.setItem(FUTURO_LS_KEY, JSON.stringify(futuro)); } catch (e) {/* dado guardado inválido: segue com o padrão seguro */}
  /* mesma pendência/subida dos itens: o envelope carrega o futuro */
  if (typeof markDriveDirty === 'function') markDriveDirty();
  if (typeof scheduleAutoSync === 'function') scheduleAutoSync();
}
function futuroDigest() {
  var s = JSON.stringify(futuro);
  var h = 0;
  for (var i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) | 0;
  return 'fut' + futuro.contas.length + '/' + futuro.parcelas.length + '/' +
    futuro.vencimentos.length + '/' + h;
}
/* Junção por id, mais novo vence (atualizadoEm); empate: pago vence
   aberto (não "despaga" por cópia velha). Backup antigo sem campo
   futuro nunca chama isto — o local fica intacto. */
function futuroMerge(incomingRaw) {
  if (!incomingRaw || typeof incomingRaw !== 'object') return false;
  var inc = sanitizeFuturo(incomingRaw);
  var mudou = false;
  [['contas'], ['parcelas'], ['vencimentos']].forEach(function (k) {
    var key = k[0], byId = {};
    futuro[key].forEach(function (x) { byId[x.id] = x; });
    inc[key].forEach(function (x) {
      var local = byId[x.id];
      if (!local) { byId[x.id] = x; mudou = true; return; }
      var inAt = Number(x.atualizadoEm) || 0, loAt = Number(local.atualizadoEm) || 0;
      if (inAt > loAt) { byId[x.id] = x; mudou = true; }
      else if (inAt === loAt && key === 'vencimentos' &&
               x.estado === 'pago' && local.estado !== 'pago') { byId[x.id] = x; mudou = true; }
    });
    futuro[key] = Object.keys(byId).map(function (id) { return byId[id]; });
  });
  if (inc.renda && (!futuro.renda ||
      String(inc.renda.lidaEm || '') > String(futuro.renda.lidaEm || ''))) {
    futuro.renda = inc.renda; mudou = true;
  }
  var histAntes = JSON.stringify(futuro.historicoSalario || []);
  futuro.historicoSalario = sanitizeHistoricoSalario(
    (futuro.historicoSalario || []).concat(inc.historicoSalario || []));
  if (JSON.stringify(futuro.historicoSalario) !== histAntes) mudou = true;
  if (mudou) { try { localStorage.setItem(FUTURO_LS_KEY, JSON.stringify(futuro)); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */} }
  return mudou;
}

/* ---------- geração de vencimentos (idempotente) ---------- */
function futContaNaCompetencia(conta, comp) {
  if (comp < conta.inicio) return false;
  if (conta.fim && comp > conta.fim) return false;
  var diff = futDiffMeses(conta.inicio, comp);
  if (conta.periodicidade === 'mensal') return true;
  if (conta.periodicidade === 'bimestral') return diff % 2 === 0;
  return diff % 12 === 0; /* anual */
}
function futUltimoPago(contaId, estado) {
  var pagos = estado.vencimentos.filter(function (v) {
    return v.contaId === contaId && v.estado === 'pago' && v.valorPago != null;
  }).sort(function (a, b) { return String(a.competencia).localeCompare(String(b.competencia)); });
  return pagos.length ? pagos[pagos.length - 1].valorPago : null;
}
function futValorPrevistoConta(conta, estado) {
  if (conta.tipoValor === 'fixo') return { valor: conta.valorFixo, estimativa: false };
  var ultimo = futUltimoPago(conta.id, estado);
  return { valor: ultimo != null ? ultimo : conta.valorEstimado, estimativa: true };
}
/* Gera/atualiza os próximos 12 meses. Pago nunca muda; aberto futuro
   acompanha edição da conta; conta cancelada cancela abertos futuros.
   Chave natural contaId:competencia / parcelaId:numero — rodar de
   novo (ou nos dois celulares) nunca duplica. */
function gerarVencimentos(estado, hojeISO) {
  var compHoje = futCompDe(hojeISO);
  var byId = {};
  estado.vencimentos.forEach(function (v) { byId[v.id] = v; });
  estado.contas.forEach(function (conta) {
    if (conta.apagadoEm) return;
    var inicioJanela = conta.inicio > compHoje ? conta.inicio : compHoje;
    for (var i = 0; i < 12; i++) {
      var comp = futAddMeses(inicioJanela, i);
      if (!futContaNaCompetencia(conta, comp)) continue;
      var id = conta.id + ':' + comp;
      var prev = futValorPrevistoConta(conta, estado);
      var existente = byId[id];
      if (!existente) {
        if (!conta.ativa) continue;
        var novo = sanitizeVencimento({
          id: id, contaId: conta.id, competencia: comp,
          dataVencimento: futDataVenc(comp, conta.diaVencimento),
          valorPrevisto: prev.valor, ehEstimativa: prev.estimativa,
          estado: 'aberto', atualizadoEm: Date.now()
        });
        estado.vencimentos.push(novo); byId[id] = novo;
      } else if (existente.estado === 'aberto') {
        if (!conta.ativa) {
          existente.estado = 'cancelado'; existente.atualizadoEm = Date.now();
        } else {
          existente.dataVencimento = futDataVenc(comp, conta.diaVencimento);
          existente.valorPrevisto = prev.valor;
          existente.ehEstimativa = prev.estimativa;
        }
      } else if (existente.estado === 'cancelado' && conta.ativa &&
                 existente.dataVencimento >= hojeISO) {
        existente.estado = 'aberto';
        existente.dataVencimento = futDataVenc(comp, conta.diaVencimento);
        existente.valorPrevisto = prev.valor;
        existente.ehEstimativa = prev.estimativa;
        existente.atualizadoEm = Date.now();
      }
    }
  });
  estado.parcelas.forEach(function (p) {
    if (p.apagadoEm) return;
    for (var n = 1; n <= p.numeroParcelas; n++) {
      var comp = futAddMeses(p.primeiraCompetencia, n - 1);
      var id = p.id + ':' + n;
      /* última parcela fecha o total exato (ex.: 10.000 em 3x) */
      var valor = n < p.numeroParcelas ? p.valorParcela
        : p.valorTotal - p.valorParcela * (p.numeroParcelas - 1);
      var existente = byId[id];
      if (!existente) {
        if (p.estado !== 'ativa') continue;
        var novo = sanitizeVencimento({
          id: id, parcelaId: p.id, numero: n, competencia: comp,
          dataVencimento: futDataVenc(comp, p.diaVencimento),
          valorPrevisto: valor, ehEstimativa: false,
          estado: 'aberto', atualizadoEm: Date.now()
        });
        estado.vencimentos.push(novo); byId[id] = novo;
      } else if (existente.estado === 'aberto') {
        if (p.estado === 'cancelada') {
          existente.estado = 'cancelado'; existente.atualizadoEm = Date.now();
        } else {
          existente.competencia = comp;
          existente.dataVencimento = futDataVenc(comp, p.diaVencimento);
          existente.valorPrevisto = valor;
        }
      }
    }
  });
  return estado;
}

/* ---------- contas derivadas (puras sobre o estado) ---------- */
function futVencDaConta(estado, contaId) {
  return estado.vencimentos.filter(function (v) { return v.contaId === contaId; })
    .sort(function (a, b) { return String(a.dataVencimento).localeCompare(String(b.dataVencimento)); });
}
function futVencDaParcela(estado, parcelaId) {
  return estado.vencimentos.filter(function (v) { return v.parcelaId === parcelaId; })
    .sort(function (a, b) { return (a.numero || 0) - (b.numero || 0); });
}
function futSaldoParcela(estado, parcela) {
  var pagos = futVencDaParcela(estado, parcela.id).filter(function (v) { return v.estado === 'pago'; });
  var pagoTotal = pagos.reduce(function (s, v) {
    return s + (v.valorPago != null ? v.valorPago : v.valorPrevisto);
  }, 0);
  return {
    pagas: pagos.length, faltam: Math.max(0, parcela.numeroParcelas - pagos.length),
    pagoTotal: pagoTotal, saldo: Math.max(0, parcela.valorTotal - pagoTotal),
    terminaEm: futAddMeses(parcela.primeiraCompetencia, parcela.numeroParcelas - 1)
  };
}
/* Comprometido de uma competência: recorrentes + parcelas dela
   (abertos e já pagos daquele mês; cancelado fora). */
function futComprometido(estado, comp) {
  var rec = 0, par = 0, temEstimativa = false;
  estado.vencimentos.forEach(function (v) {
    if (v.competencia !== comp || v.estado === 'cancelado') return;
    var valor = v.estado === 'pago' && v.valorPago != null ? v.valorPago : v.valorPrevisto;
    if (v.contaId) rec += valor; else if (v.parcelaId) par += valor;
    if (v.ehEstimativa && v.estado !== 'pago') temEstimativa = true;
  });
  return { total: rec + par, recorrentes: rec, parcelas: par, temEstimativa: temEstimativa };
}
/* D — renda: a fonte oficial é o Salário (meu-salario-japao).
   Leitura SOMENTE LEITURA no mesmo formato do app Salário:
   - msj-employees (lista {id, name, color})
   - msj-v4-3-months-AAAA-MM (principal) / msj-func-<id>-months-AAAA-MM
   Funciona em dois caminhos reais:
   1) mesma origem: lê direto do localStorage (nunca escreve em msj-*);
   2) backup JSON do Salário: importa para futuro.renda (origem 'backup-salario').
   A renda manual temporária só entra se não houver leitura do Salário. */
var SALARIO_APP_ID = 'meu-salario-japao';
function salarioDisplayNet(snap) {
  if (!snap || typeof snap !== 'object') return null;
  var hasPayslip = snap.source === 'payslip' && snap.net != null && isFinite(Number(snap.net));
  var net = snap.net != null && isFinite(Number(snap.net)) ? Number(snap.net) : null;
  var estNet = snap.estNet != null && isFinite(Number(snap.estNet)) ? Number(snap.estNet) : null;
  var displayNet = net;
  var ehEstimativa = false;
  if (displayNet == null && estNet != null) {
    displayNet = estNet;
    ehEstimativa = true;
  }
  if (displayNet == null) return null;
  var be = snap.bonusEntry;
  var bonusEntryNet = (be && Number(be.net) > 0) ? Number(be.net) : 0;
  var slipHasBonus = !!(snap.raiox && Array.isArray(snap.raiox.earnings) &&
    snap.raiox.earnings.some(function (l) { return l && l.term === 'bonusPay' && Number(l.amount) > 0; }));
  if (bonusEntryNet > 0 && !slipHasBonus) displayNet += bonusEntryNet;
  var valor = futNum(displayNet);
  if (!valor) return null;
  return { valor: valor, ehEstimativa: ehEstimativa, hasPayslip: hasPayslip };
}
function salarioMonthPrefix(empId) {
  return empId === 'principal' ? 'msj-v4-3-months-' : 'msj-func-' + empId + '-months-';
}
function salarioLerDeMapa(kv, compAlvo, opts) {
  if (!kv || typeof kv !== 'object') return null;
  var options = opts || {};
  var emps = [{ id: 'principal', name: 'Principal' }];
  try {
    var parsedEmps = JSON.parse(kv['msj-employees'] || 'null');
    if (Array.isArray(parsedEmps) && parsedEmps.length) {
      var validos = parsedEmps.filter(function (e) { return e && e.id && e.name; });
      if (validos.length) emps = validos;
    }
  } catch (e) {/* lista de funcionários inválida: usa o funcionário principal */}
  var modo = typeof appMode === 'function' ? appMode() : 'familia';
  if (modo === 'individual') {
    var filtroId = kv['msj-deviceOwner'] || kv['msj-activeEmployee'] || '';
    var dono = emps.filter(function (e) { return e.id === filtroId; });
    if (dono.length) emps = dono;
  }
  var keys = Object.keys(kv);
  var pessoas = [];
  var total = 0;
  var temEstimativa = false;
  var compUsada = null;
  var alvo = futCompValida(compAlvo) ? compAlvo : null;
  emps.forEach(function (emp) {
    var prefix = salarioMonthPrefix(emp.id);
    var comps = keys.filter(function (k) {
      return k.indexOf(prefix) === 0 && futCompValida(k.slice(prefix.length));
    }).map(function (k) { return k.slice(prefix.length); }).sort();
    if (!comps.length) return;
    var escolhida = null;
    if (alvo && comps.indexOf(alvo) >= 0) {
      escolhida = alvo;
    } else if (alvo) {
      var anteriores = comps.filter(function (c) { return c <= alvo; });
      escolhida = anteriores.length ? anteriores[anteriores.length - 1] : comps[comps.length - 1];
    } else {
      escolhida = comps[comps.length - 1];
    }
    var snap = null;
    try { snap = JSON.parse(kv[prefix + escolhida] || 'null'); } catch (e) { return; }
    var d = salarioDisplayNet(snap);
    if (!d) return;
    total += d.valor;
    if (d.ehEstimativa) temEstimativa = true;
    if (!compUsada || escolhida > compUsada) compUsada = escolhida;
    pessoas.push({
      id: String(emp.id),
      name: String(emp.name),
      valor: d.valor,
      competencia: escolhida,
      ehEstimativa: d.ehEstimativa
    });
  });
  if (!total || !pessoas.length) return null;
  return {
    valor: futNum(total),
    competencia: compUsada,
    fonte: 'salario',
    origem: options.origem === 'localStorage' ? 'localStorage' : 'backup-salario',
    ehEstimativa: temEstimativa,
    pessoas: pessoas,
    lidaEm: options.lidaEm || new Date().toISOString()
  };
}
/* Histórico completo do Salário: uma linha por competência,
   casal somado. Pessoa sem aquele mês não entra (nada inventado). */
function salarioHistoricoDeMapa(kv, opts) {
  if (!kv || typeof kv !== 'object') return [];
  var options = opts || {};
  var emps = [{ id: 'principal', name: 'Principal' }];
  try {
    var parsedEmps = JSON.parse(kv['msj-employees'] || 'null');
    if (Array.isArray(parsedEmps) && parsedEmps.length) {
      var validos = parsedEmps.filter(function (e) { return e && e.id && e.name; });
      if (validos.length) emps = validos;
    }
  } catch (e) {/* lista inválida: usa o funcionário principal */}
  var modo = typeof appMode === 'function' ? appMode() : 'familia';
  if (modo === 'individual') {
    var filtroId = kv['msj-deviceOwner'] || kv['msj-activeEmployee'] || '';
    var dono = emps.filter(function (e) { return e.id === filtroId; });
    if (dono.length) emps = dono;
  }
  var comps = {};
  emps.forEach(function (emp) {
    var prefix = salarioMonthPrefix(emp.id);
    Object.keys(kv).forEach(function (k) {
      if (k.indexOf(prefix) === 0 && futCompValida(k.slice(prefix.length))) {
        comps[k.slice(prefix.length)] = true;
      }
    });
  });
  return Object.keys(comps).sort().map(function (comp) {
    var pessoas = [], total = 0, temEstimativa = false;
    emps.forEach(function (emp) {
      var snap = null;
      try { snap = JSON.parse(kv[salarioMonthPrefix(emp.id) + comp] || 'null'); }
      catch (e) { return; }
      var d = salarioDisplayNet(snap);
      if (!d) return;
      total += d.valor;
      if (d.ehEstimativa) temEstimativa = true;
      pessoas.push({ id: String(emp.id), name: String(emp.name), valor: d.valor,
        competencia: comp, ehEstimativa: d.ehEstimativa });
    });
    if (!total) return null;
    return { competencia: comp, valor: futNum(total), ehEstimativa: temEstimativa,
      pessoas: pessoas, lidaEm: options.lidaEm || new Date().toISOString() };
  }).filter(Boolean);
}
function futMesclarHistoricoSalario(lista) {
  var antes = JSON.stringify(futuro.historicoSalario || []);
  futuro.historicoSalario = sanitizeHistoricoSalario(
    (futuro.historicoSalario || []).concat(lista || []));
  var mudou = JSON.stringify(futuro.historicoSalario) !== antes;
  if (mudou) futuroSave();
  return mudou;
}
function salarioColetarLocalStorage() {
  if (typeof localStorage === 'undefined') return null;
  var kv = {};
  var achou = false;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('msj-') === 0) {
        kv[k] = localStorage.getItem(k);
        if (k.indexOf('-months-') >= 0) achou = true;
      }
    }
  } catch (e) {
    /* armazenamento do aparelho indisponível: segue sem ler o Salário */
    return null;
  }
  return achou ? kv : null;
}
function lerRendaDoSalario(compAlvo) {
  var kv = salarioColetarLocalStorage();
  if (kv) {
    futMesclarHistoricoSalario(salarioHistoricoDeMapa(kv, {}));
    var aoVivo = salarioLerDeMapa(kv, compAlvo, { origem: 'localStorage' });
    if (aoVivo) return aoVivo;
  }
  if (futuro.renda && futuro.renda.fonte === 'salario') return futuro.renda;
  return null;
}
function futRendaAtual(compAlvo) { return lerRendaDoSalario(compAlvo) || futuro.renda || null; }
function importarBackupSalario(parsed) {
  if (!parsed || parsed.app !== SALARIO_APP_ID || !parsed.data || typeof parsed.data !== 'object') {
    return { ok: false, motivo: 'Este arquivo não é um backup do app Meu Salário Japão.' };
  }
  var hoje = typeof todayISO === 'function' ? todayISO() : '2026-01-01';
  var compProx = futAddMeses(futCompDe(hoje), 1);
  var lida = salarioLerDeMapa(parsed.data, compProx, {
    origem: 'backup-salario',
    lidaEm: parsed.exportedAt || new Date().toISOString()
  });
  if (!lida) {
    return { ok: false, motivo: 'O backup do Salário foi lido, mas ainda não tem resumo mensal salvo (holerite ou estimativa).' };
  }
  futuro.renda = lida;
  futuro.historicoSalario = sanitizeHistoricoSalario(
    (futuro.historicoSalario || []).concat(
      salarioHistoricoDeMapa(parsed.data, { lidaEm: lida.lidaEm })));
  futuroSave();
  if (typeof document !== 'undefined' && typeof renderFuturo === 'function') renderFuturo();
  return { ok: true, renda: lida };
}

/* ---------- pagar / desfazer (cria UM gasto, sem duplicar) ---------- */
function futAcharItemPagamento(vencId) {
  if (typeof items === 'undefined') return null;
  for (var i = 0; i < items.length; i++) {
    if (items[i].futuroVencimentoId === vencId) return items[i];
  }
  return null;
}
function futPagarVencimento(vencId, valorPago, hojeISO) {
  var v = null;
  futuro.vencimentos.forEach(function (x) { if (x.id === vencId) v = x; });
  if (!v || v.estado === 'pago') return null;
  var dono = null, nome = '', categoria = 'Outros';
  futuro.contas.forEach(function (c) { if (c.id === v.contaId) dono = c; });
  futuro.parcelas.forEach(function (p) { if (p.id === v.parcelaId) dono = p; });
  if (dono) { nome = dono.nome; categoria = dono.categoria; }
  if (v.parcelaId && dono) nome = dono.nome + ' (' + v.numero + '/' + dono.numeroParcelas + ')';
  var valor = futNum(valorPago != null ? valorPago : v.valorPrevisto);
  var existente = futAcharItemPagamento(v.id);
  var item = existente;
  if (!item && typeof items !== 'undefined') {
    item = sanitizeItem({
      id: futId('rec'), type: 'conta', date: hojeISO, store: nome,
      amount: valor, category: categoria, dueDate: v.dataVencimento,
      paid: true, note: 'Pago pela aba Futuro', futuroVencimentoId: v.id,
      origin: typeof deviceName === 'function' ? deviceName() : '',
      createdAt: Date.now(), updatedAt: Date.now()
    });
    items.push(item);
    if (typeof saveItems === 'function') saveItems(items);
  }
  v.estado = 'pago'; v.valorPago = valor; v.pagoEm = hojeISO;
  v.pagamentoId = item ? item.id : null; v.atualizadoEm = Date.now();
  /* parcela quitada por completo muda de estado */
  if (v.parcelaId && dono && futSaldoParcela(futuro, dono).faltam === 0) {
    dono.estado = 'quitada'; dono.atualizadoEm = Date.now();
  }
  futuroSave();
  return v;
}
function futDesfazerPagamento(vencId) {
  var v = null;
  futuro.vencimentos.forEach(function (x) { if (x.id === vencId) v = x; });
  if (!v || v.estado !== 'pago') return null;
  var item = futAcharItemPagamento(v.id);
  /* recibo fotografado vinculado nunca é apagado (spec §5);
     gasto criado pelo Futuro (sem foto) sai, com lápide. */
  if (item && !item.photo && typeof items !== 'undefined') {
    var outrosUsam = futuro.vencimentos.some(function (x) {
      return x.id !== v.id && x.pagamentoId === item.id && x.estado === 'pago';
    });
    if (!outrosUsam) {
      items = items.filter(function (x) { return x.id !== item.id; });
      if (typeof addTombstone === 'function') addTombstone(item.id);
      if (typeof saveItems === 'function') saveItems(items);
    }
  }
  v.estado = 'aberto'; v.valorPago = null; v.pagoEm = null;
  v.pagamentoId = null; v.atualizadoEm = Date.now();
  futuro.parcelas.forEach(function (p) {
    if (p.id === v.parcelaId && p.estado === 'quitada') {
      p.estado = 'ativa'; p.atualizadoEm = Date.now();
    }
  });
  futuroSave();
  return v;
}
function futQuitarParcela(parcelaId, hojeISO) {
  var p = null;
  futuro.parcelas.forEach(function (x) { if (x.id === parcelaId) p = x; });
  if (!p) return null;
  var abertas = futVencDaParcela(futuro, parcelaId).filter(function (v) { return v.estado === 'aberto'; });
  if (!abertas.length) return p;
  var totalRestante = abertas.reduce(function (s, v) { return s + v.valorPrevisto; }, 0);
  /* um gasto só, do valor quitado hoje; todas marcam pagas ligadas a ele */
  var item = null;
  if (typeof items !== 'undefined') {
    item = sanitizeItem({
      id: futId('rec'), type: 'conta', date: hojeISO,
      store: p.nome + ' (quitação)', amount: totalRestante, category: p.categoria,
      dueDate: hojeISO, paid: true, note: 'Quitação antecipada pela aba Futuro',
      futuroVencimentoId: abertas[0].id,
      origin: typeof deviceName === 'function' ? deviceName() : '',
      createdAt: Date.now(), updatedAt: Date.now()
    });
    items.push(item);
    if (typeof saveItems === 'function') saveItems(items);
  }
  abertas.forEach(function (v) {
    v.estado = 'pago'; v.valorPago = v.valorPrevisto; v.pagoEm = hojeISO;
    v.pagamentoId = item ? item.id : null; v.atualizadoEm = Date.now();
  });
  p.estado = 'quitada'; p.atualizadoEm = Date.now();
  futuroSave();
  return p;
}

/* ---------- Excel: aba Futuro (números reais, só ¥) ---------- */
function futuroExcelSheets() {
  var nomes = {};
  futuro.contas.forEach(function (c) { nomes[c.id] = c.nome; });
  futuro.parcelas.forEach(function (p) { nomes[p.id] = p.nome; });
  var rows = [['Conta / compra', 'Tipo', 'Competência', 'Vencimento',
    'Valor previsto (¥)', 'Estimativa', 'Estado', 'Valor pago (¥)', 'Pago em']];
  var totalAberto = 0;
  futuro.vencimentos.slice().sort(function (a, b) {
    return String(a.dataVencimento).localeCompare(String(b.dataVencimento));
  }).forEach(function (v) {
    if (v.estado === 'aberto') totalAberto += v.valorPrevisto;
    rows.push([
      nomes[v.contaId || v.parcelaId] || '', v.contaId ? 'Conta que se repete' : 'Parcela',
      v.competencia || '', v.dataVencimento || '', v.valorPrevisto,
      v.ehEstimativa ? 'estimativa' : '', v.estado,
      v.valorPago == null ? '' : v.valorPago, v.pagoEm || ''
    ]);
  });
  if (rows.length > 1) rows.push(['Total em aberto (¥)', '', '', '', totalAberto, '', '', '', '']);
  var prows = [['Compra parcelada', 'Onde', 'Valor total (¥)', 'Parcelas',
    'Valor da parcela (¥)', 'Pagas', 'Faltam', 'Saldo restante (¥)', 'Termina em']];
  futuro.parcelas.filter(function (p) { return !p.apagadoEm; }).forEach(function (p) {
    var s = futSaldoParcela(futuro, p);
    prows.push([p.nome, p.onde, p.valorTotal, p.numeroParcelas, p.valorParcela,
      s.pagas, s.faltam, s.saldo, s.terminaEm]);
  });
  return [
    { name: 'Futuro', rows: rows },
    { name: 'Parcelas', rows: prows }
  ];
}

/* ============================================================
   Interface (só no navegador)
   ============================================================ */
function futQuandoTexto(iso, hojeISO) {
  if (typeof daysUntil !== 'function') return fmtDateBR(iso);
  var d = daysUntil(iso);
  if (d == null) return fmtDateBR(iso);
  if (d < 0) return 'venceu ' + (d === -1 ? 'ontem' : 'há ' + Math.abs(d) + ' dias');
  if (d === 0) return 'vence hoje';
  if (d === 1) return 'vence amanhã';
  return 'vence em ' + d + ' dias';
}
function futCompTexto(comp) {
  if (!comp) return '—';
  return MONTH_NAMES[+comp.slice(5, 7) - 1] + '/' + comp.slice(0, 4);
}
function futProximoAbertoConta(contaId) {
  var abertos = futVencDaConta(futuro, contaId).filter(function (v) { return v.estado === 'aberto'; });
  return abertos.length ? abertos[0] : null;
}
function futNomeDoVenc(v) {
  var nome = '';
  futuro.contas.forEach(function (c) { if (c.id === v.contaId) nome = c.nome; });
  futuro.parcelas.forEach(function (p) {
    if (p.id === v.parcelaId) nome = p.nome + ' (' + v.numero + '/' + p.numeroParcelas + ')';
  });
  return nome || 'Compromisso';
}
function futProximoCompromisso(hoje) {
  var abertos = futuro.vencimentos.filter(function (v) { return v.estado === 'aberto'; })
    .sort(function (a, b) { return String(a.dataVencimento).localeCompare(String(b.dataVencimento)); });
  return abertos.length ? abertos[0] : null;
}
/* Calendário pequeno do mês: quadradinhos coloridos por tipo
   (conta marinho, parcela ocre, pago verde, vencido vermelho),
   hoje com anel dourado. Toca num dia e vê os vencimentos dele. */
function renderFuturoCalendario(hoje) {
  var calEl = $('futuroCalendario');
  if (!calEl) return;
  if (!futuroCalComp) futuroCalComp = futCompDe(hoje);
  var titulo = $('futuroCalTitulo');
  if (titulo) titulo.textContent = '🗓️ ' + MONTH_NAMES[+futuroCalComp.slice(5, 7) - 1] +
    ' de ' + futuroCalComp.slice(0, 4);
  var porDia = {};
  futuro.vencimentos.forEach(function (v) {
    if (!v.dataVencimento || futCompDe(v.dataVencimento) !== futuroCalComp) return;
    if (v.estado === 'cancelado') return;
    (porDia[v.dataVencimento] = porDia[v.dataVencimento] || []).push(v);
  });
  var primeiro = new Date(+futuroCalComp.slice(0, 4), +futuroCalComp.slice(5, 7) - 1, 1);
  var ultimoDia = futUltimoDia(futuroCalComp);
  var html = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
    .map(function (d) { return '<div class="cal-head">' + d + '</div>'; }).join('');
  for (var i = 0; i < primeiro.getDay(); i++) html += '<div class="cal-day empty"></div>';
  for (var dia = 1; dia <= ultimoDia; dia++) {
    var iso = futuroCalComp + '-' + futPad2(dia);
    var vencs = porDia[iso] || [];
    var marks = vencs.slice(0, 4).map(function (v) {
      var cls = v.estado === 'pago' ? 'sq-paid'
        : iso < hoje ? 'sq-overdue' : v.parcelaId ? 'sq-parcela' : 'sq-conta';
      return '<span class="cal-mark ' + cls + '"></span>';
    }).join('');
    html += '<button type="button" class="cal-day' + (iso === hoje ? ' today' : '') +
      (iso === futuroDiaSel ? ' selected' : '') + '" data-futuro-dia="' + iso +
      '" aria-label="Dia ' + dia + (vencs.length ? ', ' + vencs.length + ' vencimento(s)' : '') + '">' +
      '<span>' + dia + '</span><span class="cal-marks">' + marks + '</span></button>';
  }
  calEl.innerHTML = html;
  var detalhe = $('futuroDiaDetalhe');
  if (!detalhe) return;
  if (!futuroDiaSel) { detalhe.innerHTML = ''; return; }
  var doDia = futuro.vencimentos.filter(function (v) {
    return v.dataVencimento === futuroDiaSel && v.estado !== 'cancelado';
  });
  detalhe.innerHTML = '<p class="muted"><strong>' + fmtDateBR(futuroDiaSel) + '</strong> · ' +
    (doDia.length ? doDia.length + (doDia.length === 1 ? ' vencimento' : ' vencimentos')
                   : 'nenhum vencimento neste dia') + '</p>' +
    doDia.map(function (v) {
      var valor = v.estado === 'pago' && v.valorPago != null ? v.valorPago : v.valorPrevisto;
      return '<div class="due-row"><button type="button" class="item receipt-card" ' +
        (v.contaId ? 'data-futuro-conta="' + esc(v.contaId) + '"' : 'data-futuro-parcela="' + esc(v.parcelaId) + '"') + '>' +
        '<div class="thumb thumb-none">' + (v.parcelaId ? '🧩' : '🔁') + '</div>' +
        '<div class="item-main"><div class="item-title">' + esc(futNomeDoVenc(v)) + '</div>' +
        '<div class="item-sub">' + (v.estado === 'pago' ? 'pago ✔' : futQuandoTexto(v.dataVencimento, hoje)) +
        (v.ehEstimativa && v.estado !== 'pago' ? ' • estimativa' : '') + '</div></div>' +
        '<div class="item-amount">' + fmtYen(valor) + '</div></button>' +
        (v.estado === 'aberto'
          ? '<button type="button" class="paid-quick" data-futuro-pagar="' + esc(v.id) + '">✔ Paguei</button>' : '') +
        '</div>';
    }).join('');
}
/* Próximo compromisso fixo embaixo, acima das abas (polegar). */
function renderFuturoProximo(hoje) {
  var el = $('futuroProximo');
  if (!el) return;
  var prox = futProximoCompromisso(hoje);
  if (!prox) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  el.innerHTML = '<div class="futuro-next-main">' +
    '<div class="futuro-next-label">Próximo compromisso</div>' +
    '<div class="futuro-next-title">' + esc(futNomeDoVenc(prox)) + ' · ' + fmtYen(prox.valorPrevisto) +
    (prox.ehEstimativa ? ' (estimativa)' : '') + '</div>' +
    '<div class="futuro-next-sub">' + futQuandoTexto(prox.dataVencimento, hoje) +
    ' • ' + fmtDateBR(prox.dataVencimento) + '</div></div>' +
    '<button type="button" class="paid-quick" data-futuro-pagar="' + esc(prox.id) + '">✔ Paguei</button>';
}
function renderFuturo() {
  var hoje = todayISO();
  gerarVencimentos(futuro, hoje);
  var compProx = futAddMeses(futCompDe(hoje), 1);
  var comp = futComprometido(futuro, compProx);
  var renda = futRendaAtual(compProx);
  var hero = $('futuroHero');
  if (hero) {
    var pctRenda = renda ? formatarPorcento(comp.total, renda.valor) : null;
    var sobra = renda ? renda.valor - comp.total : null;
    var rendaOrigemTxt = '';
    if (renda && renda.fonte === 'salario') {
      rendaOrigemTxt = ' (Salário' +
        (renda.competencia ? ' · ' + futCompTexto(renda.competencia) : '') +
        (renda.origem === 'backup-salario' ? ' · backup' : ' · automático') +
        (renda.ehEstimativa ? ' · ESTIMATIVA' : '') + ')';
    } else if (renda) {
      rendaOrigemTxt = ' (ESTIMATIVA manual temporária — o certo é vir do Salário)';
    }
    var pessoasHtml = '';
    if (renda && Array.isArray(renda.pessoas) && renda.pessoas.length > 1) {
      pessoasHtml = '<div class="futuro-hero-sub">' + renda.pessoas.map(function (p) {
        var pp = formatarPorcento(p.valor, renda.valor);
        return esc(p.name) + ': ' + fmtYen(p.valor) + (pp ? ' (' + pp + ')' : '') +
          (p.ehEstimativa ? ' ESTIMATIVA' : '');
      }).join(' · ') + '</div>';
    }
    hero.innerHTML =
      '<div class="total-label">Do próximo salário (' + futCompTexto(compProx) + '), já está falado' +
      (comp.temEstimativa ? ' · ESTIMATIVA' : '') + '</div>' +
      '<div class="total-value" id="futuroHeroValor">' + fmtYen(comp.total) + '</div>' +
      (renda
        ? '<div class="futuro-hero-sub">' + (pctRenda || '') + ' da renda ' +
          (renda.ehEstimativa ? 'ESTIMATIVA' : 'esperada') + ' de ' + fmtYen(renda.valor) +
          rendaOrigemTxt + '</div>' +
          pessoasHtml +
          '<div class="futuro-hero-sub">Sobra esperada: <strong class="' +
          (sobra < 0 ? 'mneg' : 'mpos') + '">' + (sobra < 0 ? '↓ ' : '↑ ') + fmtYen(sobra) + '</strong></div>'
        : '<div class="futuro-hero-sub">Renda ainda não lida do Salário — por isso não mostro a %. ' +
          'Abra os dois apps na mesma origem ou importe o backup JSON do Salário abaixo.</div>') +
      '<div class="split2">' +
      '<div class="split-box"><span class="split-icon">🔁</span><span class="split-label">Contas que se repetem</span>' +
      '<span class="split-value">' + fmtYen(comp.recorrentes) + '</span>' +
      '<span class="split-pct">' + (formatarPorcento(comp.recorrentes, comp.total) || '') + ' do comprometido</span></div>' +
      '<div class="split-box"><span class="split-icon">🧩</span><span class="split-label">Parcelas</span>' +
      '<span class="split-value">' + fmtYen(comp.parcelas) + '</span>' +
      '<span class="split-pct">' + (formatarPorcento(comp.parcelas, comp.total) || '') + ' do comprometido</span></div>' +
      '</div>';
    /* número-herói conta uma vez ao abrir e termina exato */
    var el = $('futuroHeroValor');
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el && !futuroHeroAnimado && !reduz && comp.total > 0 && window.requestAnimationFrame) {
      futuroHeroAnimado = true;
      var inicio = null, alvo = comp.total;
      var passo = function (t) {
        if (!inicio) inicio = t;
        var k = Math.min(1, (t - inicio) / 300);
        el.textContent = fmtYen(Math.round(alvo * k));
        if (k < 1) requestAnimationFrame(passo); else el.textContent = fmtYen(alvo);
      };
      requestAnimationFrame(passo);
    }
  }
  var rendaStatus = $('futuroRendaStatus');
  if (rendaStatus) {
    if (renda && renda.fonte === 'salario') {
      rendaStatus.textContent = 'Conectado ao Salário (' +
        (renda.origem === 'backup-salario' ? 'backup importado' : 'leitura automática neste aparelho') +
        '): ' + fmtYen(renda.valor) +
        (renda.competencia ? ' · ' + futCompTexto(renda.competencia) : '') +
        (renda.ehEstimativa ? ' · ESTIMATIVA' : '') + '.';
    } else if (renda) {
      rendaStatus.textContent = 'Usando valor manual temporário (ESTIMATIVA): ' + fmtYen(renda.valor) + '.';
    } else {
      rendaStatus.textContent = 'Nenhuma renda do Salário encontrada ainda neste aparelho.';
    }
  }
  var rendaInput = $('futuroRendaValor');
  if (rendaInput && document.activeElement !== rendaInput) {
    rendaInput.value = renda && renda.fonte !== 'salario' ? renda.valor : '';
  }

  var contasAtivas = futuro.contas.filter(function (c) { return c.ativa && !c.apagadoEm; });
  var parcelasAtivas = futuro.parcelas.filter(function (p) { return p.estado === 'ativa' && !p.apagadoEm; });
  var vazio = $('futuroVazio');
  if (vazio) vazio.classList.toggle('hidden', !!(contasAtivas.length || parcelasAtivas.length));

  /* Contas que vêm aí: próximo vencimento aberto de cada conta */
  var linhas = contasAtivas.map(function (c) {
    return { conta: c, venc: futProximoAbertoConta(c.id) };
  }).filter(function (x) { return x.venc; })
    .sort(function (a, b) { return String(a.venc.dataVencimento).localeCompare(String(b.venc.dataVencimento)); });
  var compMesAtual = futComprometido(futuro, futCompDe(hoje)).total;
  $('futuroContas').innerHTML = linhas.length ? linhas.map(function (x) {
    var v = x.venc;
    var pct = formatarPorcento(v.valorPrevisto, compMesAtual);
    var avisar = x.conta.diasAviso > 0 && typeof daysUntil === 'function' &&
      daysUntil(v.dataVencimento) != null && daysUntil(v.dataVencimento) <= x.conta.diasAviso &&
      daysUntil(v.dataVencimento) >= 0;
    return '<div class="due-row">' +
      '<button type="button" class="item receipt-card" data-futuro-conta="' + esc(x.conta.id) + '">' +
      '<div class="thumb thumb-none">🔁</div><div class="item-main">' +
      '<div class="item-title">' + esc(x.conta.nome) + '</div>' +
      '<div class="item-sub">' + futQuandoTexto(v.dataVencimento, hoje) + ' • ' + fmtDateBR(v.dataVencimento) +
      (v.ehEstimativa ? ' • estimativa' : '') + (avisar ? ' • 🔔 avisar' : '') +
      (pct ? ' • ' + pct + ' do comprometido do mês' : '') + '</div></div>' +
      '<div class="item-amount">' + fmtYen(v.valorPrevisto) + '</div></button>' +
      '<button type="button" class="paid-quick" data-futuro-pagar="' + esc(v.id) + '">✔ Paguei</button></div>';
  }).join('') : '<div class="empty">Nenhuma conta que se repete cadastrada ainda.</div>';

  $('futuroParcelas').innerHTML = parcelasAtivas.length ? parcelasAtivas.map(function (p) {
    var s = futSaldoParcela(futuro, p);
    var pctPagas = p.numeroParcelas ? Math.round(s.pagas / p.numeroParcelas * 100) : 0;
    var prox = futVencDaParcela(futuro, p.id).filter(function (v) { return v.estado === 'aberto'; })[0];
    return '<button type="button" class="barbtn" data-futuro-parcela="' + esc(p.id) + '">' +
      '<div class="catbar-top"><span>🧩 ' + esc(p.nome) + '</span><strong>' + fmtYen(s.saldo) + ' restantes</strong></div>' +
      '<div class="catbar-track"><div class="catbar-fill" style="width:' + pctPagas + '%"></div></div>' +
      '<div class="bar-sub">faltam ' + s.faltam + ' de ' + p.numeroParcelas + ' • parcela de ' +
      fmtYen(p.valorParcela) + (prox ? ' • próxima ' + futQuandoTexto(prox.dataVencimento, hoje) : '') +
      ' • termina em ' + futCompTexto(s.terminaEm) + '</div></button>';
  }).join('') : '<div class="empty">Nenhuma compra parcelada cadastrada ainda.</div>';
  renderFuturoCalendario(hoje);
  renderFuturoProximo(hoje);
  futuroAvisosLocais(hoje);
}

/* Avisos locais no aparelho (sem servidor): só se a pessoa ativou.
   Se o aparelho não permitir, a aba mostra "vence em X dias" ao abrir. */
function futuroAvisosLocais(hoje) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  var marca = {};
  try { marca = JSON.parse(localStorage.getItem('rec-futuro-avisos') || '{}'); } catch (e) {/* dado guardado inválido: segue com o padrão seguro */}
  var mudou = false;
  futuro.contas.filter(function (c) { return c.ativa && !c.apagadoEm; }).forEach(function (c) {
    var v = futProximoAbertoConta(c.id);
    if (!v || typeof daysUntil !== 'function') return;
    var d = daysUntil(v.dataVencimento);
    if (d == null || d < 0 || d > c.diasAviso) return;
    var chave = v.id + '@' + hoje;
    if (marca[chave]) return;
    marca[chave] = 1; mudou = true;
    try {
      new Notification('Conta vencendo', {
        body: (d === 0 ? 'Hoje vence: ' : d === 1 ? 'Amanhã vence: ' : 'Em ' + d + ' dias vence: ') +
          c.nome + ' ' + fmtYen(v.valorPrevisto) + (v.ehEstimativa ? ' (estimativa)' : '')
      });
    } catch (e) {/* erro opcional ignorado de propósito: o fluxo principal segue */}
  });
  if (mudou) { try { localStorage.setItem('rec-futuro-avisos', JSON.stringify(marca)); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */} }
}

/* ---------- formulário conta / parcela ---------- */
function futuroAbrirForm(tipo, id, prefillNome) {
  futuroEditando = { tipo: tipo, id: id || null };
  var hojeComp = futCompDe(todayISO());
  $('futuroFormTitulo').textContent = tipo === 'conta'
    ? (id ? 'Editar conta que se repete' : 'Conta que se repete')
    : (id ? 'Editar compra parcelada' : 'Compra parcelada');
  $('futuroFormConta').classList.toggle('hidden', tipo !== 'conta');
  $('futuroFormParcela').classList.toggle('hidden', tipo !== 'parcela');
  var cats = CATEGORIES.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('');
  $('fcCategoria').innerHTML = cats;
  $('fpCategoria').innerHTML = cats;
  if (tipo === 'conta') {
    var c = null;
    futuro.contas.forEach(function (x) { if (x.id === id) c = x; });
    $('fcNome').value = c ? c.nome : (prefillNome || '');
    $('fcCategoria').value = c ? c.categoria : 'Contas da casa';
    $('fcTipoValor').value = c ? c.tipoValor : 'fixo';
    $('fcValor').value = c ? (c.tipoValor === 'fixo' ? c.valorFixo : c.valorEstimado) || '' : '';
    $('fcPeriodicidade').value = c ? c.periodicidade : 'mensal';
    $('fcDia').value = c ? c.diaVencimento : '';
    $('fcForma').value = c ? c.formaPagamento : 'debito';
    $('fcAviso').value = String(c ? c.diasAviso : 3);
    $('fcInicio').value = c ? c.inicio : hojeComp;
    $('fcFim').value = c && c.fim ? c.fim : '';
    futuroFormContaValorRotulo();
  } else {
    var p = null;
    futuro.parcelas.forEach(function (x) { if (x.id === id) p = x; });
    $('fpNome').value = p ? p.nome : (prefillNome || '');
    $('fpCategoria').value = p ? p.categoria : 'Compras';
    $('fpTotal').value = p ? p.valorTotal || '' : '';
    $('fpParcela').value = p ? p.valorParcela || '' : '';
    $('fpNumero').value = p ? p.numeroParcelas : '';
    $('fpPrimeira').value = p ? p.primeiraCompetencia : hojeComp;
    $('fpDia').value = p ? p.diaVencimento : '';
    $('fpOnde').value = p ? p.onde : '';
    futuroFormParcelaPreview();
  }
  showView('futuro-form');
}
function futuroFormContaValorRotulo() {
  var variavel = $('fcTipoValor').value === 'variavel';
  $('fcValorRotulo').textContent = variavel
    ? 'Valor aproximado (¥) — estimativa; o valor certo vem na conta'
    : 'Valor fixo (¥)';
}
function futuroFormParcelaPreview() {
  var total = futNum($('fpTotal').value), vp = futNum($('fpParcela').value);
  var n = parseInt($('fpNumero').value, 10) || 0;
  var primeira = $('fpPrimeira').value;
  var el = $('fpPreview');
  if (!el) return;
  if (!n || (!total && !vp) || !futCompValida(primeira)) {
    el.textContent = 'Preencha o valor total OU o valor da parcela, e quantas parcelas são. Eu mostro a conta aqui antes de salvar.';
    return;
  }
  if (!vp) vp = Math.floor(total / n);
  if (!total) total = vp * n;
  el.textContent = 'A conta: ' + n + ' × ' + fmtYen(vp) + ' = ' + fmtYen(total) +
    ' (a última pode ajustar a diferença). Termina em ' +
    futCompTexto(futAddMeses(primeira, n - 1)) + '.';
}
function futuroSalvarForm() {
  var hoje = todayISO();
  if (futuroEditando.tipo === 'conta') {
    var nome = String($('fcNome').value || '').trim();
    var valor = futNum($('fcValor').value);
    var dia = parseInt($('fcDia').value, 10);
    if (!nome) { toast('Dê um nome pra conta (ex.: Aluguel).'); return; }
    if (!valor) { toast('Informe o valor da conta.'); return; }
    if (!dia || dia < 1 || dia > 31) { toast('Informe o dia do vencimento (1 a 31).'); return; }
    var dados = {
      nome: nome, categoria: $('fcCategoria').value,
      tipoValor: $('fcTipoValor').value,
      valorFixo: $('fcTipoValor').value === 'fixo' ? valor : 0,
      valorEstimado: $('fcTipoValor').value === 'variavel' ? valor : 0,
      periodicidade: $('fcPeriodicidade').value, diaVencimento: dia,
      formaPagamento: $('fcForma').value, diasAviso: parseInt($('fcAviso').value, 10),
      inicio: futCompValida($('fcInicio').value) ? $('fcInicio').value : futCompDe(hoje),
      fim: futCompValida($('fcFim').value) ? $('fcFim').value : null,
      ativa: true, atualizadoEm: Date.now()
    };
    var conta = null;
    futuro.contas.forEach(function (x) { if (x.id === futuroEditando.id) conta = x; });
    if (conta) { Object.keys(dados).forEach(function (k) { conta[k] = dados[k]; }); }
    else {
      conta = sanitizeConta(Object.assign({ id: futId('conta'), criadoEm: Date.now() }, dados));
      futuro.contas.push(conta);
    }
    gerarVencimentos(futuro, hoje);
    futuroSave();
    var prox = futProximoAbertoConta(conta.id);
    toast('Pronto. ' + (prox ? 'A próxima vence ' + fmtDateBR(prox.dataVencimento) + '.' : 'Conta salva.'));
  } else {
    var pnome = String($('fpNome').value || '').trim();
    var total = futNum($('fpTotal').value), vp = futNum($('fpParcela').value);
    var n = parseInt($('fpNumero').value, 10) || 0;
    var pdia = parseInt($('fpDia').value, 10);
    if (!pnome) { toast('Dê um nome pra compra (ex.: Geladeira).'); return; }
    if (!n || n < 1) { toast('Informe quantas parcelas são.'); return; }
    if (!total && !vp) { toast('Informe o valor total ou o valor da parcela.'); return; }
    if (!pdia || pdia < 1 || pdia > 31) { toast('Informe o dia do vencimento (1 a 31).'); return; }
    if (!vp) vp = Math.floor(total / n);
    if (!total) total = vp * n;
    var pdados = {
      nome: pnome, categoria: $('fpCategoria').value, valorTotal: total,
      numeroParcelas: n, valorParcela: vp,
      primeiraCompetencia: futCompValida($('fpPrimeira').value)
        ? $('fpPrimeira').value : futCompDe(hoje),
      diaVencimento: pdia, onde: String($('fpOnde').value || '').trim(),
      estado: 'ativa', atualizadoEm: Date.now()
    };
    var parcela = null;
    futuro.parcelas.forEach(function (x) { if (x.id === futuroEditando.id) parcela = x; });
    if (parcela) { Object.keys(pdados).forEach(function (k) { parcela[k] = pdados[k]; }); }
    else {
      parcela = sanitizeParcela(Object.assign({ id: futId('parcela'), criadoEm: Date.now() }, pdados));
      futuro.parcelas.push(parcela);
    }
    gerarVencimentos(futuro, hoje);
    futuroSave();
    toast('Pronto. Termina em ' + futCompTexto(futAddMeses(parcela.primeiraCompetencia, n - 1)) + '.');
  }
  renderFuturo();
  showView('futuro');
}

/* ---------- página da conta (C) e detalhe da parcela ---------- */
function futuroAbrirConta(contaId) {
  var c = null;
  futuro.contas.forEach(function (x) { if (x.id === contaId) c = x; });
  if (!c) return;
  gerarVencimentos(futuro, todayISO());
  var vencs = futVencDaConta(futuro, contaId);
  var pagos = vencs.filter(function (v) { return v.estado === 'pago'; });
  var prox = futProximoAbertoConta(contaId);
  var ultimos = pagos.slice(-12);
  var media = ultimos.length
    ? Math.round(ultimos.reduce(function (s, v) { return s + (v.valorPago || 0); }, 0) / ultimos.length) : null;
  var valores = pagos.map(function (v) { return v.valorPago || 0; });
  var variacaoHtml = '';
  if (pagos.length >= 2) {
    var ultimo = pagos[pagos.length - 1], anterior = pagos[pagos.length - 2];
    var dif = (ultimo.valorPago || 0) - (anterior.valorPago || 0);
    var pct = formatarPorcento(dif, anterior.valorPago);
    variacaoHtml = '<div class="branch-row"><span>Variação do último mês (sobre o mês anterior)</span><strong class="' +
      (dif > 0 ? 'mneg' : dif < 0 ? 'mpos' : '') + '">' + (dif > 0 ? '↑ ' : dif < 0 ? '↓ ' : '') +
      fmtYen(Math.abs(dif)) + (pct ? ' (' + pct + ')' : '') + '</strong></div>';
  }
  var maxValor = Math.max.apply(null, valores.concat([0]));
  $('futuroDetalhe').innerHTML =
    '<button id="futuroVoltar" class="ghost" type="button">← Voltar</button>' +
    '<h2>🔁 ' + esc(c.nome) + '</h2>' +
    '<p class="muted">' + esc(c.categoria) + ' • ' +
    (c.periodicidade === 'mensal' ? 'todo mês' : c.periodicidade === 'bimestral' ? 'a cada 2 meses' : 'todo ano') +
    ', dia ' + c.diaVencimento + ' • ' +
    (c.formaPagamento === 'debito' ? 'débito em conta' : c.formaPagamento === 'boleto' ? 'boleto/papel (konbini)' : 'cartão') +
    (c.tipoValor === 'variavel' ? ' • valor muda todo mês (estimativa pelo último pago)' : ' • valor fixo') + '</p>' +
    (prox ? '<div class="branch-row"><span>Próximo vencimento</span><strong>' +
      fmtDateBR(prox.dataVencimento) + ' • ' + fmtYen(prox.valorPrevisto) +
      (prox.ehEstimativa ? ' (estimativa)' : '') + '</strong></div>' : '') +
    (media != null ? '<div class="branch-row"><span>Média dos últimos ' + ultimos.length + ' meses pagos</span><strong>' + fmtYen(media) + '</strong></div>' : '') +
    (valores.length ? '<div class="branch-row"><span>Maior / menor já pago</span><strong>' +
      fmtYen(Math.max.apply(null, valores)) + ' / ' + fmtYen(Math.min.apply(null, valores)) + '</strong></div>' : '') +
    variacaoHtml +
    '<h3>Mês a mês</h3>' +
    (vencs.length ? vencs.slice().reverse().map(function (v) {
      var valor = v.estado === 'pago' ? v.valorPago : v.valorPrevisto;
      var largura = maxValor > 0 && valor ? Math.round(valor / maxValor * 100) : 0;
      return '<div class="catbar"><div class="catbar-top"><span>' + futCompTexto(v.competencia) +
        ' • ' + fmtDateBR(v.dataVencimento) + '</span><strong>' + fmtYen(valor || 0) +
        (v.ehEstimativa && v.estado !== 'pago' ? ' (estimativa)' : '') + '</strong></div>' +
        '<div class="catbar-track"><div class="catbar-fill" style="width:' + largura + '%"></div></div>' +
        '<div class="bar-sub">' + (v.estado === 'pago' ? 'paga' + (v.pagoEm ? ' em ' + fmtDateBR(v.pagoEm) : '')
          : v.estado === 'cancelado' ? 'cancelada' : futQuandoTexto(v.dataVencimento, todayISO())) +
        (v.estado === 'pago'
          ? ' • <button type="button" class="ghost" data-futuro-desfazer="' + esc(v.id) + '">desfazer pagamento</button>'
          : v.estado === 'aberto'
            ? ' • <button type="button" class="ghost" data-futuro-pagar="' + esc(v.id) + '">✔ Paguei</button>' : '') +
        '</div></div>';
    }).join('') : '<div class="empty">Ainda sem vencimentos.</div>') +
    '<div class="stack mt">' +
    (prox ? '<button type="button" class="primary big" data-futuro-pagar="' + esc(prox.id) + '">✔ Paguei a deste mês</button>' : '') +
    '<button type="button" class="big" data-futuro-editar-conta="' + esc(c.id) + '">Editar conta</button>' +
    '<button type="button" class="big" data-futuro-cancelar-conta="' + esc(c.id) + '">Não tenho mais esta conta</button>' +
    '</div>';
  showView('futuro-detalhe');
}
function futuroAbrirParcela(parcelaId) {
  var p = null;
  futuro.parcelas.forEach(function (x) { if (x.id === parcelaId) p = x; });
  if (!p) return;
  gerarVencimentos(futuro, todayISO());
  var s = futSaldoParcela(futuro, p);
  var vencs = futVencDaParcela(futuro, parcelaId);
  var prox = vencs.filter(function (v) { return v.estado === 'aberto'; })[0];
  $('futuroDetalhe').innerHTML =
    '<button id="futuroVoltar" class="ghost" type="button">← Voltar</button>' +
    '<h2>🧩 ' + esc(p.nome) + '</h2>' +
    '<p class="muted">' + esc(p.categoria) + (p.onde ? ' • ' + esc(p.onde) : '') +
    ' • ' + p.numeroParcelas + ' × ' + fmtYen(p.valorParcela) + ' = ' + fmtYen(p.valorTotal) + '</p>' +
    '<div class="branch-row"><span>Pagas / faltam</span><strong>' + s.pagas + ' pagas • faltam ' + s.faltam + ' de ' + p.numeroParcelas + '</strong></div>' +
    '<div class="branch-row"><span>Saldo restante</span><strong>' + fmtYen(s.saldo) + '</strong></div>' +
    '<div class="branch-row"><span>Termina em</span><strong>' + futCompTexto(s.terminaEm) + '</strong></div>' +
    (prox ? '<div class="branch-row"><span>Próxima parcela</span><strong>' +
      fmtDateBR(prox.dataVencimento) + ' • ' + fmtYen(prox.valorPrevisto) + '</strong></div>' : '') +
    '<h3>Parcelas</h3>' +
    vencs.map(function (v) {
      return '<div class="branch-row"><span>' + v.numero + '/' + p.numeroParcelas + ' • ' +
        fmtDateBR(v.dataVencimento) + '</span><strong>' + fmtYen(v.estado === 'pago' ? v.valorPago : v.valorPrevisto) +
        ' • ' + (v.estado === 'pago' ? 'paga' : v.estado) + '</strong></div>' +
        (v.estado === 'pago'
          ? '<div class="bar-sub"><button type="button" class="ghost" data-futuro-desfazer="' + esc(v.id) + '">desfazer pagamento</button></div>'
          : '');
    }).join('') +
    '<div class="stack mt">' +
    (prox ? '<button type="button" class="primary big" data-futuro-pagar="' + esc(prox.id) + '">✔ Paguei a parcela deste mês</button>' : '') +
    (s.faltam > 0 ? '<button type="button" class="big" data-futuro-quitar="' + esc(p.id) + '">Quitar tudo agora (' + fmtYen(s.saldo) + ')</button>' : '') +
    '<button type="button" class="big" data-futuro-editar-parcela="' + esc(p.id) + '">Editar compra parcelada</button>' +
    '</div>';
  showView('futuro-detalhe');
}

/* ---------- ligação com a tela ---------- */
function futuroBind() {
  var tab = $('tabFuturo');
  if (tab) tab.onclick = function () { renderFuturo(); showView('futuro'); };
  var addConta = $('futuroAddConta');
  if (addConta) addConta.onclick = function () { futuroAbrirForm('conta', null); };
  var addParcela = $('futuroAddParcela');
  if (addParcela) addParcela.onclick = function () { futuroAbrirForm('parcela', null); };
  document.querySelectorAll('[data-futuro-exemplo]').forEach(function (b) {
    b.onclick = function () { futuroAbrirForm('conta', null, b.getAttribute('data-futuro-exemplo')); };
  });
  var calPrev = $('futuroCalPrev'), calNext = $('futuroCalNext');
  if (calPrev) calPrev.onclick = function () {
    futuroCalComp = futAddMeses(futuroCalComp || futCompDe(todayISO()), -1); renderFuturo();
  };
  if (calNext) calNext.onclick = function () {
    futuroCalComp = futAddMeses(futuroCalComp || futCompDe(todayISO()), 1); renderFuturo();
  };
  var salvar = $('futuroFormSalvar');
  if (salvar) salvar.onclick = futuroSalvarForm;
  var cancelar = $('futuroFormCancelar');
  if (cancelar) cancelar.onclick = function () { renderFuturo(); showView('futuro'); };
  var tipoValor = $('fcTipoValor');
  if (tipoValor) tipoValor.onchange = futuroFormContaValorRotulo;
  ['fpTotal', 'fpParcela', 'fpNumero', 'fpPrimeira'].forEach(function (id) {
    var el = $(id);
    if (el) { el.addEventListener('input', futuroFormParcelaPreview); el.addEventListener('change', futuroFormParcelaPreview); }
  });
  var salarioBtn = $('futuroSalarioImport');
  var salarioFile = $('fileSalarioImport');
  if (salarioBtn && salarioFile) {
    salarioBtn.onclick = function () { salarioFile.click(); };
    salarioFile.onchange = function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || ''));
          var res = importarBackupSalario(parsed);
          if (!res.ok) { toast(res.motivo); return; }
          toast('Renda importada do Salário: ' + fmtYen(res.renda.valor) +
            (res.renda.ehEstimativa ? ' (ESTIMATIVA).' : '.'));
        } catch (e) {
          toast('Arquivo inválido. Selecione o backup JSON do app Meu Salário Japão.');
        }
      };
      reader.readAsText(file);
    };
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', function (ev) {
      if (ev && ev.key && ev.key.indexOf('msj-') === 0) renderFuturo();
    });
  }
  var rendaSalvar = $('futuroRendaSalvar');
  if (rendaSalvar) rendaSalvar.onclick = function () {
    var valor = futNum($('futuroRendaValor').value);
    if (!valor) { toast('Informe o valor da renda esperada.'); return; }
    var kvLive = salarioColetarLocalStorage();
    var aoVivo = kvLive ? salarioLerDeMapa(kvLive, futAddMeses(futCompDe(todayISO()), 1), { origem: 'localStorage' }) : null;
    if (aoVivo) {
      toast('Este aparelho já lê a renda direto do Salário (' + fmtYen(aoVivo.valor) + ').');
      renderFuturo();
      return;
    }
    futuro.renda = {
      valor: valor, competencia: futAddMeses(futCompDe(todayISO()), 1),
      fonte: 'manual-temporaria', origem: 'manual', ehEstimativa: true,
      pessoas: [], lidaEm: new Date().toISOString()
    };
    futuroSave(); renderFuturo();
    toast('ESTIMATIVA manual temporária salva. Quando o Salário estiver ligado, ela vem de lá sozinha.');
  };
  var avisos = $('futuroAvisos');
  if (avisos) avisos.onclick = function () {
    if (typeof Notification === 'undefined') {
      toast('Este aparelho não permite aviso do app. A aba Futuro mostra os vencimentos ao abrir.');
      return;
    }
    Notification.requestPermission().then(function (perm) {
      toast(perm === 'granted'
        ? 'Avisos ativados neste aparelho ✔'
        : 'Aviso não ativado. A aba Futuro continua mostrando os vencimentos ao abrir.');
      renderFuturo();
    });
  };
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest) return;
    var diaEl = ev.target.closest('[data-futuro-dia]');
    if (diaEl) { futuroDiaSel = diaEl.getAttribute('data-futuro-dia'); renderFuturo(); return; }
    var voltar = ev.target.closest('#futuroVoltar');
    if (voltar) { renderFuturo(); showView('futuro'); return; }
    var pagar = ev.target.closest('[data-futuro-pagar]');
    if (pagar) {
      var vid = pagar.getAttribute('data-futuro-pagar');
      var v = null;
      futuro.vencimentos.forEach(function (x) { if (x.id === vid) v = x; });
      if (!v) return;
      var resposta = window.prompt(
        'Quanto você pagou? (¥)' + (v.ehEstimativa ? ' O previsto era estimativa.' : ''),
        String(v.valorPrevisto || ''));
      if (resposta == null) return;
      var valor = futNum(String(resposta).replace(/[^0-9]/g, ''));
      if (!valor) { toast('Valor não reconhecido. Nada foi marcado.'); return; }
      futPagarVencimento(vid, valor, todayISO());
      gerarVencimentos(futuro, todayISO()); /* estimativa do próximo = último pago */
      futuroSave();
      var compProxP = futComprometido(futuro, futAddMeses(futCompDe(todayISO()), 1));
      var rendaP = futRendaAtual();
      var pctP = rendaP ? formatarPorcento(compProxP.total, rendaP.valor) : null;
      toast('Pago ✔ Saiu dos vencimentos. Comprometido do próximo mês: ' +
        fmtYen(compProxP.total) + (pctP ? ' (' + pctP + ' da renda)' : '') + '.');
      if (v.contaId) futuroAbrirConta(v.contaId);
      else if (v.parcelaId) futuroAbrirParcela(v.parcelaId);
      else { renderFuturo(); showView('futuro'); }
      if (typeof renderHome === 'function') renderHome();
      return;
    }
    var desfazer = ev.target.closest('[data-futuro-desfazer]');
    if (desfazer) {
      var dv = futDesfazerPagamento(desfazer.getAttribute('data-futuro-desfazer'));
      toast('Pagamento desfeito.');
      if (dv && dv.contaId) futuroAbrirConta(dv.contaId);
      else if (dv && dv.parcelaId) futuroAbrirParcela(dv.parcelaId);
      if (typeof renderHome === 'function') renderHome();
      return;
    }
    var contaEl = ev.target.closest('[data-futuro-conta]');
    if (contaEl) { futuroAbrirConta(contaEl.getAttribute('data-futuro-conta')); return; }
    var parcelaEl = ev.target.closest('[data-futuro-parcela]');
    if (parcelaEl) { futuroAbrirParcela(parcelaEl.getAttribute('data-futuro-parcela')); return; }
    var editarConta = ev.target.closest('[data-futuro-editar-conta]');
    if (editarConta) { futuroAbrirForm('conta', editarConta.getAttribute('data-futuro-editar-conta')); return; }
    var editarParcela = ev.target.closest('[data-futuro-editar-parcela]');
    if (editarParcela) { futuroAbrirForm('parcela', editarParcela.getAttribute('data-futuro-editar-parcela')); return; }
    var cancelarConta = ev.target.closest('[data-futuro-cancelar-conta]');
    if (cancelarConta) {
      var cid = cancelarConta.getAttribute('data-futuro-cancelar-conta');
      var c = null;
      futuro.contas.forEach(function (x) { if (x.id === cid) c = x; });
      if (c && window.confirm('Parar de gerar vencimentos de "' + c.nome + '"? O histórico fica guardado.')) {
        c.ativa = false; c.atualizadoEm = Date.now();
        gerarVencimentos(futuro, todayISO());
        futuroSave();
        toast('Conta encerrada. O histórico continua aqui.');
        renderFuturo(); showView('futuro');
      }
      return;
    }
    var quitar = ev.target.closest('[data-futuro-quitar]');
    if (quitar) {
      var pid = quitar.getAttribute('data-futuro-quitar');
      var p = null;
      futuro.parcelas.forEach(function (x) { if (x.id === pid) p = x; });
      if (p && window.confirm('Quitar "' + p.nome + '" agora? Entra um gasto só, do saldo restante.')) {
        futQuitarParcela(pid, todayISO());
        toast('Quitado ✔ Saldo zerado.');
        futuroAbrirParcela(pid);
        if (typeof renderHome === 'function') renderHome();
      }
    }
  });
}


/* ===== Início formato novo (aprovado 2026-12-30) =====
   Benefício primeiro: saldo do mês (entradas do Salário menos
   saídas dos Recibos), % da renda, comprometido, prontidão,
   marcos e histórico. Sem renda lida, mostra o caminho honesto
   — nunca inventa saldo. Estimativa rotulada; holerite substitui. */
function futCompTextoLongo(comp) {
  if (!futCompValida(comp)) return comp || '';
  var nomes = (typeof MONTH_NAMES !== 'undefined') ? MONTH_NAMES :
    ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  return nomes[+comp.slice(5, 7) - 1] + ' de ' + comp.slice(0, 4);
}
function futBarraProntidao(rotulo, pct) {
  var p = pct == null ? null : Math.max(0, Math.min(100, Math.round(pct)));
  return '<div class="hn-bar-row"><span>' + esc(rotulo) + '</span><b>' +
    (p == null ? '—' : p + '%') + '</b></div>' +
    '<div class="hn-bar"><div class="hn-fill" style="width:' + (p || 0) + '%"></div></div>';
}
/* v1.35.18 (correção Reges 2027-01-01): gasto do mês vive do
   dinheiro que entrou no mês ANTERIOR. Janeiro baixa do salário
   de dezembro (pago antes), nunca da renda de janeiro que ainda
   nem caiu — era isso que deixava o saldo vermelho no começo do
   mês. Vale para qualquer ciclo configurado: a referência é
   sempre uma competência antes do período das saídas. */
function futCompEntradaReferencia(compSaidas) {
  return futAddMeses(compSaidas, -1);
}
function renderHomeNovo() {
  var el = document.getElementById('homeNovo');
  if (!el || typeof viewMonth === 'undefined' || !viewMonth) return;
  var comp = monthKey(viewMonth.y, viewMonth.m);
  var compEntrada = futCompEntradaReferencia(comp);
  /* leitura ao vivo também alimenta o histórico (mesma origem) */
  var rendaViva = (typeof lerRendaDoSalario === 'function') ? lerRendaDoSalario(compEntrada) : null;
  var hist = futuro.historicoSalario || [];
  var entrada = null;
  hist.forEach(function (h) { if (h.competencia === compEntrada) entrada = h; });
  if (!entrada && rendaViva && rendaViva.competencia === compEntrada) entrada = rendaViva;
  var vis = (typeof visibleItems === 'function') ? visibleItems() : [];
  var saidasItens = vis.filter(function (it) {
    return (it.type === 'recibo' && periodKeyOf(it.date) === comp) ||
           (it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === comp);
  });
  var saidas = saidasItens.reduce(function (s, it) { return s + (it.amount || 0); }, 0);
  var entradas = entrada ? entrada.valor : null;
  var saldo = entradas != null ? entradas - saidas : null;
  var pctSaldo = entradas ? formatarPorcento(saldo, entradas) : null;
  var pctSaidas = entradas ? formatarPorcento(saidas, entradas) : null;
  var compProx = futAddMeses(futCompDe(todayISO()), 1);
  var comprometido = futComprometido(futuro, compProx);
  var rendaProx = null;
  hist.forEach(function (h) { if (h.competencia === compProx) rendaProx = h; });
  if (!rendaProx && futuro.renda && futuro.renda.competencia === compProx) rendaProx = futuro.renda;
  var pctComp = rendaProx ? formatarPorcento(comprometido.total, rendaProx.valor) : null;
  /* prontidão derivada só dos lançamentos */
  var vencMes = futuro.vencimentos.filter(function (v) {
    return v.competencia === futCompDe(todayISO()) && v.estado !== 'cancelado';
  });
  var contasCobertas = vencMes.length
    ? vencMes.filter(function (v) { return v.estado === 'pago'; }).length / vencMes.length * 100 : null;
  var reserva = (entradas && saldo > 0) ? saldo / entradas * 100 : (entradas ? 0 : null);
  var classificados = saidasItens.length
    ? saidasItens.filter(function (it) { return it.category && it.category !== 'Outros'; }).length /
      saidasItens.length * 100 : null;
  var pessoasHtml = entrada && entrada.pessoas && entrada.pessoas.length
    ? entrada.pessoas.map(function (p) {
        return '<div class="hn-row"><span>' + esc(p.name) + ' · ' +
          (p.ehEstimativa ? 'ESTIMATIVA' : 'holerite') + '</span><b>' + fmtYen(p.valor) +
          (formatarPorcento(p.valor, entradas) ? ' <span class="pct">' +
            formatarPorcento(p.valor, entradas) + '</span>' : '') + '</b></div>';
      }).join('')
    : '<p class="muted">Importe o backup do Salário na aba Futuro ou abra os dois apps neste aparelho.</p>';
  var byCat = {};
  saidasItens.forEach(function (it) {
    var g = it.category || 'Outros'; byCat[g] = (byCat[g] || 0) + (it.amount || 0);
  });
  var catsHtml = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; })
    .slice(0, 6).map(function (c) {
      return '<div class="hn-row"><span>' + esc(c) + '</span><b>' + fmtYen(byCat[c]) +
        (entradas && formatarPorcento(byCat[c], entradas)
          ? ' <span class="pct">' + formatarPorcento(byCat[c], entradas) + ' da renda</span>' : '') +
        '</b></div>';
    }).join('') || '<p class="muted">Sem saídas lançadas neste período.</p>';
  var histHtml = hist.slice(-6).reverse().map(function (h) {
    return '<div class="hn-row"><span>' + esc(futCompTextoLongo(h.competencia)) +
      (h.ehEstimativa ? ' · ESTIMATIVA' : ' · holerite') + '</span><b>' + fmtYen(h.valor) + '</b></div>';
  }).join('') || '<p class="muted">Nenhum mês do Salário importado ainda. Na aba Futuro, importe o backup do Salário uma vez — os meses anteriores entram juntos.</p>';
  el.innerHTML =
    '<div class="hn-hero"><small>Você sabe se o mês está sobrando</small>' +
    (saldo != null
      ? '<div class="hn-saldo ' + moneyClass(saldo, 'total') + '">' + fmtYen(saldo) + '</div>' +
        '<div>Saldo do mês · salário de ' + esc(futCompTextoLongo(compEntrada)) + (pctSaldo ? ' · <b>' + pctSaldo + ' da renda</b>' : '') +
        (entrada.ehEstimativa ? ' · ESTIMATIVA' : '') + '</div>'
      : '<div class="hn-saldo">Renda ainda não lida</div>' +
        '<div>Por isso não mostro saldo inventado. Conecte o Salário na aba Futuro.</div>') +
    '<p>Salário de ' + esc(futCompTextoLongo(compEntrada)) + ' menos saídas de ' + esc(futCompTextoLongo(comp)) + '. Toque nos cartões para ver de onde veio cada número.</p></div>' +
    '<div class="hn-grid">' +
    '<button type="button" class="hn-card" data-hn="entradas" aria-expanded="false">↓ Entradas<b>' +
      (entradas != null ? fmtYen(entradas) : '—') + '</b><span>' +
      (entrada ? ('Salário de ' + futCompTextoLongo(compEntrada) + (entrada.ehEstimativa ? ' · ESTIMATIVA' : ' · holerite')) : 'Salário de ' + futCompTextoLongo(compEntrada) + ' não lido') +
      ' ›</span></button>' +
    '<button type="button" class="hn-card" data-hn="saidas" aria-expanded="false">↑ Saídas<b class="' +
      moneyClass(saidas, 'out') + '">' + fmtYen(saidas) + '</b><span>' +
      (pctSaidas ? pctSaidas + ' da renda' : 'recibos + contas') + ' ›</span></button></div>' +
    '<div class="hn-detail hidden" id="hn-entradas"><b>De onde veio</b>' + pessoasHtml +
    '<p class="muted">Estimativa aparece marcada ESTIMATIVA e é substituída pelo holerite, sem somar duas vezes.</p></div>' +
    '<div class="hn-detail hidden" id="hn-saidas"><b>Para onde foi</b>' + catsHtml + '</div>' +
    '<details class="hn-fold"><summary>Próximo mês já comprometido</summary>' +
    '<div class="card hn-section"><h2>Próximo mês já comprometido</h2>' +
    '<div class="hn-big">' + fmtYen(comprometido.total) +
    (pctComp ? ' · ' + pctComp + ' da renda' : '') +
    (comprometido.temEstimativa ? ' · ESTIMATIVA' : '') + '</div>' +
    (rendaProx && comprometido.total
      ? '<div class="hn-bar"><div class="hn-fill" style="width:' +
        Math.min(100, Math.round(comprometido.total / rendaProx.valor * 100)) + '%"></div></div>' : '') +
    '<p class="muted">Contas e parcelas de ' + esc(futCompTextoLongo(compProx)) +
    ' — você vê antes de vencer, sem surpresa.</p></div></details>' +
    '<details class="hn-fold"><summary>Sua prontidão do mês</summary>' +
    '<div class="card hn-section"><h2>Sua prontidão do mês</h2>' +
    futBarraProntidao('Contas cobertas', contasCobertas) +
    futBarraProntidao('Reserva do mês', reserva) +
    futBarraProntidao('Lançamentos classificados', classificados) +
    '<p class="muted">Barras calculadas dos seus lançamentos. Não é nota oficial nem promessa.</p></div></details>' +
    '<details class="hn-fold"><summary>Marcos simples</summary>' +
    '<div class="card hn-section"><h2>Marcos simples</h2>' +
    '<div class="hn-row"><span>Semana 1</span><b>Conferir holerite</b></div>' +
    '<div class="hn-row"><span>Semana 2</span><b>Contas do mês</b></div>' +
    '<div class="hn-row"><span>Semana 3</span><b>Separar reserva</b></div>' +
    '<div class="hn-row"><span>Semana 4</span><b>Fechar e comparar</b></div></div></details>' +
    '<details class="hn-fold"><summary>Histórico do Salário</summary>' +
    '<div class="card hn-section"><h2>Histórico do Salário</h2>' + histHtml +
    '<p class="muted">Meses anteriores importados uma vez; depois cada holerite novo entra sem duplicar.</p></div></details>';
  if (!el.dataset.hnBound) {
    el.dataset.hnBound = '1';
    el.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-hn]');
      if (!btn) return;
      var det = document.getElementById('hn-' + btn.getAttribute('data-hn'));
      if (!det) return;
      var abrir = det.classList.contains('hidden');
      det.classList.toggle('hidden', !abrir);
      btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      btn.classList.toggle('on', abrir);
    });
  }
}
if (typeof renderHome === 'function' && !renderHome.__hn) {
  var renderHomeOriginal = renderHome;
  renderHome = function () { renderHomeOriginal(); renderHomeNovo(); };
  renderHome.__hn = true;
}


if (typeof document !== 'undefined' && document.getElementById) {
  var futuroInit = function () {
    futuroLoad();
    gerarVencimentos(futuro, todayISO());
    futuroBind();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', futuroInit);
  } else futuroInit();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    formatarPorcento: formatarPorcento, porcentoNumero: porcentoNumero,
    futAddMeses: futAddMeses, futDataVenc: futDataVenc, futDiffMeses: futDiffMeses,
    sanitizeFuturo: sanitizeFuturo, sanitizeConta: sanitizeConta,
    sanitizeParcela: sanitizeParcela, gerarVencimentos: gerarVencimentos,
    futComprometido: futComprometido, futSaldoParcela: futSaldoParcela,
    futContaNaCompetencia: futContaNaCompetencia,
    futuroMerge: futuroMerge, futuroExcelSheets: futuroExcelSheets,
    salarioDisplayNet: salarioDisplayNet, salarioLerDeMapa: salarioLerDeMapa,
    salarioHistoricoDeMapa: salarioHistoricoDeMapa, sanitizeHistoricoSalario: sanitizeHistoricoSalario,
    lerRendaDoSalario: lerRendaDoSalario, importarBackupSalario: importarBackupSalario,
    futCompEntradaReferencia: futCompEntradaReferencia,
    getFuturo: function () { return futuro; },
    setFuturo: function (f) { futuro = sanitizeFuturo(f); return futuro; }
  };
}
