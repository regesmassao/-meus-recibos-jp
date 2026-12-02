# Meus Recibos JP — ideias futuras

## Captura máxima de informações do estabelecimento (ideia do Reges, 2026-11-20)

Ao fotografar qualquer recibo ou conta, capturar o **máximo de informações
possíveis** do papel: nome do estabelecimento, endereço, telefone, data e
hora — e criar uma **lista de estabelecimentos** consultável no app.

**O raciocínio (exemplo dele):** acabou de pagar a conta da oficina do
carro e foi embora; no caminho, o carro deu outra pane. Ele não lembra o
telefone de cabeça — abriria o app, acharia a oficina na lista e ligaria.

**Futuro (fase seguinte):** interligar com IA por voz, tipo Alexa — pedir
por voz para ligar na oficina e perguntar se eles têm reboque.

Notas de viabilidade (Muse):
- Recibos japoneses costumam imprimir 店名 (nome), 住所 (endereço) e
  電話番号/TEL no cabeçalho ou rodapé — o OCR atual já lê o papel inteiro;
  a evolução é extrair esses campos de forma estruturada na tela de
  revisão (nome/endereço/telefone editáveis, como já são data/valor).
- A foto original já fica guardada no item, então mesmo sem extração
  perfeita o telefone pode ser conferido na imagem.
- Lista de estabelecimentos: agrupar itens por estabelecimento, com
  botão de ligar (tel:) e último atendimento/valor.
- Voz/IA por telefone é fase bem posterior (envolve chamada real e
  conversa em japonês) — registrar como visão, não como próximo passo.

## Expansão da visão (Reges, 2026-11-20)

Com o tempo, **tudo que a pessoa comprar** vai alimentando o arquivo:
lojas e lugares somam um **vasto arquivo de informações** — e esse arquivo
é **útil aos usuários**. Ou seja: não é só organização pessoal; é um banco
de dados de estabelecimentos que cresce a cada compra, com valor para quem
usa o app (histórico de onde comprou, quanto pagou, contatos, endereços).
Pensar nisso como ativo de dados do produto (Salro), não só como recurso.


## Comprovante do banco → checklist marca sozinho (ideia dele, 29/11/2026)
Ele viu o checklist, pagou o boleto da Grão pelo app do banco e pensou: compartilhar o comprovante do app do banco direto pro Recibos, e o app marcar o item do checklist como pago sozinho. Fluxo: compartilhar foto/PDF do comprovante → IA lê (beneficiário, valor, data) → casa com o item aberto do checklist/contas → marca pago e guarda o comprovante como evidência. Nota técnica: compartilhar direto pra PWA no iOS é limitado (Web Share Target não funciona no Safari); caminho provável = dentro do Recibos, o "Adicionar com IA" aceitar comprovante e fazer o casamento — ou ele compartilha com a Muse, que lança. CONSTRUIR DEPOIS (congelado até o reset/veredito de 22/12).
  - REQUISITO dele (29/11, complemento): tem que ficar NA SALRO. Mandar o comprovante pra Muse e ela lançar funciona, mas NÃO serve — o comprovante e a baixa do item precisam morar no Recibos (dados/nuvem do próprio app), não no chat. A rota via Muse é só quebra-galho, não é o desenho.

## v1.24 (2026-12-02) — o que entrou

- **Auditoria de UX (achado R1):** no detalhe, o "Excluir" saiu do bloco dos
  botões grandes: virou botão discreto (texto vermelho, sem a classe `big`),
  separado por uma linha (`.danger-zone`). A confirmação ao excluir continua.
- **Exportar Excel (.xlsx):** botão novo na tela Backup. Gera a planilha no
  aparelho, sem biblioteca (ZIP gravado + XML, mesma abordagem da Central):
  planilha "Lançamentos" (todos os itens por data; total final soma só
  recibos + contas — promoção é vitrine, fora do total) e "Resumo mensal"
  (gastos pela data, despesas pelo vencimento — mesma regra da tela inicial,
  então os totais batem com o app). Valores como números de verdade.
- **Cor do dinheiro (achado R2):** `moneyClass` no padrão da Central. O total
  do mês (gastos + despesas = dinheiro saindo) e o desdobramento ganharam o
  vermelho de saída (`kind 'out'`) no cartão principal; valores unitários
  (histórico/detalhe) seguem na cor padrão, como manda a regra de 2026-11-28.
- Auto-sync (v1.23), leitura com IA e armazenamento: intocados.
  Testes: `domtest/test-recibos-v124.cjs` — 44/44 (regressão do auto-sync +
  moneyClass + render + Excel + UX). Harness de extração: 166 PASS, 3 FAIL
  pré-existentes (hardcode '1.16' do próprio harness, telefone e data do caso
  Costco — dependente da data, nenhum dos três nas áreas alteradas).

## v1.25 (2026-12-02) — conserto do auto-sync encalhado

- **Bug real (relatado por ele no aparelho):** lançou um item manual e o
  backup não subiu sozinho; a nuvem ficou com o updatedAt de 01/12 e a
  Gislaine não recebeu o lançamento. O envio manual funcionava.
- **Causa raiz (provada em jsdom com o envelope real da nuvem, 28 itens):**
  a cadeia da v1.23 estava certa (boot → pull, formulário → saveItems →
  timer → push), mas era frágil: TODA falha de subida era engolida em
  silêncio, não existia marca de "mudança pendente" e a abertura do app
  só BAIXAVA — nunca empurrava o que só existia naquele aparelho. Uma
  única subida interrompida (o iOS suspende o PWA e mata o fetch quando
  ele troca de app, dentro da janela de 4s do debounce/flush) encalhava
  a mudança pra sempre. Reprodução comportamental: na v1.24, write
  interrompido → reabrir → 0 writes; na v1.25 → 1 write sozinho.
- **Correção (especificação dele: "quando reconhecer que teve alteração
  no histórico, subir novo backup"):**
  - `rec-driveDirty`: toda gravação local marca a pendência persistente;
    juntar a nuvem (`applyIncomingItems`) NÃO marca; importar arquivo marca.
  - Subida confirmada limpa a marca — a automática (só se o digest do que
    subiu é o estado atual; mudou durante → agenda outra) e a manual.
  - Abertura do app e volta ao app (visibilitychange → visible) com a
    marca agendam a subida; falha de subida agenda nova tentativa
    (até 5, a cada 20s).
  - Botões manuais e visual: intocados (a tela Backup já mostra Envio/Baixa).
- **Testes:** `domtest/test-recibos-v125.cjs` — **61/61** (os 44 da v1.24
  com a versão atualizada + 17 novos: cenário dele de ponta a ponta com a
  fixture real `fixture-recibos-nuvem-real-2026-12-02.json`, encalhe →
  reabertura, abertura sem mudança não sobe nada, retry automático).
  Harness de extração: 166 PASS, 3 FAIL pré-existentes (os mesmos).

## v1.26 (2026-12-02) — a volta ao app também puxa

- **Pedido confirmado no aparelho:** a Gislaine precisou FECHAR e reabrir
  o Recibos pra receber os lançamentos dele (¥321 encalhado da v1.24 e
  ¥777) — a puxada só acontecia na abertura fria; trocar de app e voltar
  não baixava nada. A subida (v1.25) estava ok: conferido na nuvem, os
  dois itens subiram sozinhos às 12:43.
- **Correção (mesmo padrão da Salro Central v2.7.0):** nova
  `autoSyncOnReturn()`, chamada em `visibilitychange → visible` e no
  `focus` da janela:
  - com pendência de subida (`rec-driveDirty`), a SUBIDA tem prioridade
    (agenda o push, que já relê e junta a nuvem antes de postar) — nada
    de puxada separada, sem corrida; push em voo também bloqueia a
    puxada (ele já relê a nuvem);
  - sem pendência, roda a puxada existente (`autoSyncPull`), no máximo
    1× por minuto: `autoSyncLastPullAt` é carimbado em TODA puxada
    (inclusive a da abertura fria, que não mudou de comportamento).
  - Botões manuais e visual: intocados; nenhum elemento novo na tela.
- **Testes:** `domtest/test-recibos-v126.cjs` — **76/76** (os 61 da
  v1.25 com o pin atualizado + 15 novos com eventos reais: volta puxa
  item novo sem fechar; duas voltas em 1 min = 1 puxada só, e passado
  1 min puxa de novo; volta com pendência sobe em vez de puxar — write
  único com o item local + o remoto juntado). Suíte v125 mantida verde
  (61/61, só o pin). Harness de extração: 166 PASS, 3 FAIL
  pré-existentes, inalterados.
