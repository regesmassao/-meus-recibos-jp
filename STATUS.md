# STATUS — Salro Recibos (ler primeiro; evita reler tudo; nunca bloqueia publicar)

Atualizado: 2026-12-31, v1.35.8 linhas completas.

## Já lido
- Repo main e209d816 = v1.35.7 home novo + histórico Salário. AGENTS.md: issue/PR, dados casal sagrados, ¥/R$ separados, estimativa rotulada, teste antes publicar.
- Auditoria backup 2026-12-31: guardava só nível recibo; produtos da IA eram descartados.

## Decidido (Reges)
- Construir linhas completas agora; categoria Banco saque e campo Taxas só registrados, NÃO construir agora.
- Futuros Compras/Supermercado reaproveitam backup sem redigitar/duplicar.
- Publicar só com todos testes passando; falha bloqueia e reporta.

## Feito v1.35.8
- Schema aditivo lines[] (JP/PT, qtd, unitário, total, desconto, imposto 8/10, JAN, validade, garantia) + subtotal, tax8/tax10, desconto total, pontos ganhos/usados, pagamento. Branco/null sem inventar.
- IA itens→lines; revisão editável "Produtos do recibo" antes salvar; backup/import/merge preservam via sanitizeItem; Excel aba Produtos; manual v1.35.8.
- Testes: linhas-completas + home/histórico + ponte Salário + ciclo + hubs + untangle = 20/20.

## Falta
- Ponte Apps Script ai-read: ampliar prompt para devolver campos novos estruturados (app já aceita; hoje itens nome/preço já entram).
- Reges testar no iPhone com recibo supermercado real.
- Depois: Compras, depois Supermercado; categoria Banco/Taxas quando ele mandar construir.
