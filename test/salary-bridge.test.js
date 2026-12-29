'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../salary-bridge.js');
const period=(over={})=>Object.assign({key:'2026-12',startDate:'2026-11-16',endDate:'2026-12-15',gross:300000,deductions:50000,net:250000,status:'payslip',employer:'A'},over);
const payload=(periods=[period()])=>({ok:true,data:{app:'meu-salario-japao',salarySummary:{version:1,currency:'JPY',employees:[{id:'emp_1',name:'Pessoa <um>',periods}]}}});
test('normaliza perfil e períodos aninhados produzidos pelo Salário',()=>{const rows=B.normalizePayload(payload());assert.equal(rows.length,1);assert.equal(rows[0].employeeId,'emp_1');assert.equal(rows[0].name,'Pessoa um');assert.equal(rows[0].periodKey,'2026-12');assert.equal(rows[0].deductions,50000);});
test('valida envelope, chaves, datas, moeda e equação salarial',()=>{assert.equal(B.normalizePayload(payload([period(),period({net:-1})])).length,1);assert.equal(B.normalizePayload(payload([period({key:'2026-13'})])).length,0);assert.equal(B.normalizePayload(payload([period({startDate:'2026-02-31'})]))[0].startDate,'');assert.equal(B.normalizePayload(payload([period({deductions:1})])).length,0);assert.throws(()=>B.normalizePayload({ok:true,data:{}}));});
test('upsert por perfil+período é idempotente e atualiza apenas o resumo',()=>{const a=B.upsert([],B.normalizePayload(payload()));const newer=payload([period({net:240000,deductions:60000})]);const b=B.upsert(a,B.normalizePayload(newer));const c=B.upsert(b,B.normalizePayload(newer));assert.equal(b.length,1);assert.equal(c.length,1);assert.equal(c[0].net,240000);});
