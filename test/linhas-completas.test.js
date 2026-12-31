'use strict';
const test=require('node:test'); const assert=require('node:assert/strict');
const app=require('../app.js');
test('linhas completas preservadas e antigo sem linhas válido',()=>{
 const novo=app.sanitizeItem({id:'a',type:'recibo',date:'2026-12-31',store:'Mercado',amount:396,category:'Supermercado',subtotal:367,tax8:29,discountTotal:0,pointsEarned:3,paymentMethod:'dinheiro',lines:[{nome:'牛乳',nome_pt:'leite',quantidade:2,preco_unitario:198,total_linha:396,imposto_aliquota:8,jan:'4901234567890'}]});
 assert.equal(novo.lines[0].nameJp,'牛乳'); assert.equal(novo.lines[0].qty,2); assert.equal(novo.tax8,29);
 const antigo=app.sanitizeItem({id:'b',type:'recibo',date:'2026-01-01',amount:100});
 assert.deepEqual(antigo.lines,[]); assert.equal(antigo.subtotal,null);
});
test('IA itens viram lines sem inventar campos',()=>{
 const d=app.aiReadingToFormData({loja:'Mercado',total:396,itens:[{nome:'牛乳',preco:396}],imposto_8:29,forma_pagamento:'dinheiro'},null);
 assert.equal(d.lines[0].lineTotal,396); assert.equal(d.lines[0].qty,null); assert.equal(d.tax8,29);
});
test('revisão texto ida e volta',()=>{
 const lines=app.parseLinesText('牛乳 | 2 | 198 | 396',[]);
 assert.equal(lines[0].unitPrice,198); assert.ok(app.linesToText(lines).includes('牛乳'));
});
test('backup e Excel levam produtos',()=>{
 const payload=app.buildBackupPayload();
 assert.ok(Array.isArray(payload.items));
 const sheets=app.excelSheets(); assert.ok(sheets.some(s=>s.name==='Produtos'));
});
