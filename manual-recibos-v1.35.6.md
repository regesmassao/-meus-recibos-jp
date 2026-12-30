# Manual do app Recibos — v1.35.6 (2026-12-30)

## Novidade: renda vinda do Salário (ponte Salário → Recibos)

1. Abra a aba **Futuro**. Se o app Salário estiver no mesmo aparelho/origem,
   o Recibos lê a renda sozinho e mostra **"Conectado ao Salário"**.
2. Se não ler sozinho, toque em importar o **backup JSON do Salário**
   (arquivo exportado pelo app Salário). Arquivo de outro app é recusado
   com aviso simples.
3. **Holerite vence estimativa:** quando o holerite do mês existe, é ele
   que vale; a estimativa nunca soma junto. Sem holerite, o valor aparece
   rotulado **ESTIMATIVA**.
4. **Bônus não duplica:** bônus já dentro do holerite não soma de novo.
5. Casal: a renda soma as duas pessoas, com a quebra por pessoa visível.
6. Sem renda lida, o app **não inventa** saldo nem %: mostra o aviso
   "Renda ainda não lida do Salário" e o caminho para conectar.
7. Valor digitado à mão só entra como reserva, rotulado
   **ESTIMATIVA manual temporária**.

Dados já salvos neste aparelho não são apagados nem migrados por esta
versão. ¥ e R$ continuam separados.
