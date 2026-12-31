# Manual Recibos v1.35.11 — login memorizado, só na primeira vez

O que mudou (2026-12-31):

1. **Entrou uma vez, fica dentro.** Depois do primeiro login (link do
   e-mail da compra ou senha), o app guarda a sessão neste aparelho e
   abre direto nas próximas vezes — sem pedir e-mail/senha de novo,
   sem esperar a internet e até sem internet.
2. A conferência da conta continua acontecendo em fundo, sem travar a
   tela. Só volta a pedir login se a sessão vencer/for revogada ou se
   a conta deixar de ter o Recibos liberado. A senha nunca fica
   guardada — só a sessão da conta Salro.
3. **Atalho na Tela de Início sem erro:** o endereço de abertura, o
   alcance e os ícones do app agora são absolutos
   (`/-meus-recibos-jp/...`), então o atalho abre o app em vez de cair
   em página não encontrada.

Nada muda nos seus dados: recibos, contas, backup e sincronização
continuam os mesmos, no mesmo aparelho, sem migração. Se o app antigo
ficar em cache, feche e reabra com internet (cache novo
`recibos-jp-v1-35-11`). Nunca apague os dados do Safari para atualizar.
