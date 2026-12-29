/* Ponte salarial de leitura; configurações e dados ficam separados da nuvem/backup de recibos. */
(function (root) {
  'use strict';
  function validId(v) { return typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v); }
  function validPeriod(v) { return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v); }
  function text(v, max) { return typeof v === 'string' ? v.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max) : ''; }
  function amount(v) { var n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1e12 ? Math.round(n) : null; }
  function date(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    var parts = v.split('-').map(Number), d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.getFullYear() === parts[0] && d.getMonth() === parts[1] - 1 && d.getDate() === parts[2] ? v : '';
  }
  function normalizeEmployee(e) {
    if (!e || typeof e !== 'object' || !validId(e.employeeId) || !validPeriod(e.periodKey)) return null;
    var gross = amount(e.gross), deductions = amount(e.deductions), net = amount(e.net);
    if (gross === null || deductions === null || net === null || gross < net || gross - net !== deductions) return null;
    var status = e.status === 'payslip' ? 'payslip' : e.status === 'estimate' ? 'estimate' : null;
    if (!status) return null;
    return { employeeId:e.employeeId, name:text(e.name,100), periodKey:e.periodKey, startDate:date(e.startDate), endDate:date(e.endDate), sourceDate:date(e.sourceDate), gross:gross, deductions:deductions, net:net, status:status };
  }
  function normalizePayload(p) {
    if (!p || p.ok !== true || !p.data || p.data.app !== 'meu-salario-japao' || !p.data.salarySummary || p.data.salarySummary.version !== 1 || p.data.salarySummary.currency !== 'JPY' || !Array.isArray(p.data.salarySummary.employees)) throw new Error('Resposta salarial inválida.');
    var rows = [];
    p.data.salarySummary.employees.forEach(function (person) {
      if (!person || typeof person !== 'object') return;
      /* Formato nativo do Salário: perfil estável {id,name,periods:[...]}. */
      if (validId(person.id) && Array.isArray(person.periods)) {
        person.periods.forEach(function (period) {
          if (!period || typeof period !== 'object') return;
          var row = normalizeEmployee({ employeeId:person.id, name:person.name, periodKey:period.key, startDate:period.startDate, endDate:period.endDate, sourceDate:period.sourceDate, gross:period.gross, deductions:period.deductions, net:period.net, status:period.status });
          if (row) rows.push(row);
        });
        return;
      }
      /* Compatibilidade defensiva com uma linha já normalizada. */
      var flat = normalizeEmployee(person);
      if (flat) rows.push(flat);
    });
    return rows;
  }
  function upsert(oldRows, newRows) {
    var map = new Map();
    (Array.isArray(oldRows) ? oldRows : []).forEach(function (r) { var x=normalizeEmployee(r); if(x) map.set(x.employeeId+'|'+x.periodKey,x); });
    (Array.isArray(newRows) ? newRows : []).forEach(function (r) { var x=normalizeEmployee(r); if(x) map.set(x.employeeId+'|'+x.periodKey,x); });
    return Array.from(map.values());
  }
  var api = { normalizeEmployee:normalizeEmployee, normalizePayload:normalizePayload, upsert:upsert, validId:validId, validPeriod:validPeriod };
  if (typeof module !== 'undefined' && module.exports) module.exports=api; else root.SalaryBridge=api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
