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

## v1.28 (2026-12-05) — o pacote inteiro, conforme o estudo aprovado

Construída seguindo EXATAMENTE `estudo-v1.28.md`, com as decisões
D1–D8 aprovadas por ele em 2026-12-05 ("Aprovo tudo como
recomendado"). Entrou:
- **Carimbo de origem por aparelho:** campo `origin` na lista branca;
  item novo (formulário e foto/QR/IA) nasce com o `rec-deviceName`
  (config só do aparelho, editável nas Configurações); edição
  preserva; etiqueta discreta no histórico e "Lançado por" no
  detalhe; sem nome configurado, nasce sem carimbo (D1); item da
  nuvem mantém o origin de quem lançou (inclusive "Muse").
- **Propagação de exclusões (tombstones):** envelope ganha
  `deleted: [{id, at}]` (a ponte NÃO muda — JSON opaco); excluir
  grava a lápide na mesma gravação; toda junção (nuvem, arquivo,
  pré-subida) une lápides → remove lapidados → junta filtrando;
  lápide vence presença de item (sem ressurreição, nos dois
  sentidos da corrida — provado nos cenários M–S); teto de 1.000
  lápides, sem poda por idade (D6); texto do Salro Link atualizado
  (quem escreve pela ponte preserva o `deleted`).
- **Configurações (botão "⚙️ Ajustes" no topo, D5):** modo de uso
  família × individual — filtro ÚNICO de leitura (`visibleItems`)
  em Início/Histórico/Custos/Lugares; item antigo sem origin
  aparece nos dois modos (D2); instalação existente entra em
  família em silêncio; pergunta de primeira abertura só sem itens
  E sem ponte (D7); Backup e exportações levam TUDO, fora do
  filtro (D8). Identificação do aparelho mora aqui.
- **Ficha completa nas Configurações:** uma por aparelho (D4),
  SÓ neste aparelho (`rec-profile`, D3 — não viaja na nuvem):
  nome, endereço japonês em partes (〒/província/cidade/bairro/
  rua-número/prédio-apto), telefone, e-mail; cada campo com botão
  Copiar + botão do endereço completo montado na ordem japonesa.
- **Visual (paleta + Apple Design):** acento Ocre Papel `#B45309`
  (só a variável `--accent`; dinheiro não usa essa variável);
  `:active` compartilhado (botões, abas, `.item`) + `touchstart`
  vazio no init (o `:active` preguiçoso do iOS); transições
  fadeUp 180ms modeladas na Salro Central (views, overlay com
  popIn, toast) + bloco `prefers-reduced-motion`; tipografia
  (`line-height:1.5`, `letter-spacing:-0.01em` no total).
- **Testes:** `domtest/test-recibos-v128.cjs` — **125/125** (os 76
  herdados A–L com o pino corrigido pra 1.28 + 49 novos: origem,
  lápides M–S, modo/config, ficha, CSS/SW). Harness de extração:
  166 PASS / 3 FAIL pré-existentes, inalterados.
- **⚠️ Pré-condição do teste real de exclusão:** atualizar os DOIS
  iPhones pra v1.28 antes (a janela de versões mistas está
  analisada no estudo, item 2). **Aguardando a verificação dele
  pelo rodapé (1.28) nos dois aparelhos.**

## Próxima versão — pacote de ideias dele (decisão 2026-12-02) — ✅ ENTREGUE na v1.28 (2026-12-05), aguardando verificação dele
Ele pediu pra JUNTAR as ideias e fazer tudo de uma vez na próxima versão (não publicar picado). Primeira da fila:
- **Carimbo de origem por aparelho** ✅ ENTREGUE v1.28 (desenho aprovado 02/12): campo "Identificação deste aparelho" no Backup (só no aparelho, editável — ex. "Reges · iPhone", "Gislaine · iPhone", "iPad de casa"); todo item novo nasce com `origin`; etiqueta discreta no histórico/detalhe; antigos sem origin não mostram nada; edição não troca o origin; itens da Muse via nuvem podem vir com origin "Muse". Conferir sanitizeItem/applyIncomingItems pra preservar o campo.
- **Propagação de exclusões entre aparelhos** ✅ ENTREGUE v1.28 (problema REAL achado por ele, 2026-12-02 21:51): ele apagou os 3 itens de teste (¥123/¥321/¥777) no iPhone dele — a exclusão SUBIU pra nuvem (Muse conferiu via GET: nuvem com 29 itens, sem os testes, e com o novo ¥888 "Teste final"), mas no iPhone da Gislaine os itens continuaram: a puxada (abertura e volta) só ADICIONA/atualiza por id, nunca remove — não distingue "apagado no outro aparelho" de "ainda não subiu". Correção desenhada: lápides (tombstones) — o envelope passa a carregar a lista de ids excluídos (com data); a puxada remove localmente os ids tombados; a subida registra as exclusões locais novas. RISCO que a correção também fecha: se o aparelho que ainda tem os itens fizer qualquer lançamento, a subida dele pode RESSUSCITAR os itens apagados na nuvem (e eles voltam pro outro aparelho). Contorno manual até lá: apagar os mesmos itens nos dois aparelhos.
- **v1.26 CONFIRMADA ao vivo (2026-12-02 21:51):** ele lançou o item ¥888 ("Teste final") no aparelho dele e o item APARECEU no da Gislaine só com a volta ao app, sem fechar — a puxada na volta funciona nos dois aparelhos reais. Rodapé 1.26 confirmado por ele no teste.
- **Modo de uso: família × individual + tela de Configurações** ✅ ENTREGUE v1.28 (ideia da GISLAINE, trazida por ele em 2026-12-02 22:12): hoje o casal usa o Recibos em família (dados compartilhados), mas usuários futuros podem usar individualmente. Desenho: (1) na PRIMEIRA abertura (instalação), o app pergunta "Como você vai usar?" — [Em família: dados compartilhados, igual ao casal hoje] × [Individual: só os meus dados]; a escolha pode ser alterada depois; (2) criar a área **Configurações** no Recibos (hoje não existe — as coisas moram no Backup), onde ficam: modo de uso, identificação deste aparelho (item do carimbo de origem) e futuras preferências; (3) modo família = comportamento atual, sem mudança; modo individual = o app mostra só os lançamentos com a origem do próprio aparelho/pessoa (depende do carimbo de origem — os dois itens se completam no mesmo pacote); (4) instalação existente (o casal) NÃO vê tela de primeira abertura: entra direto em modo família, e a escolha aparece só nas Configurações. Pensar-grande: já nasce pronto pro usuário individual da Fase 3.
  - Enquadramento dele (2026-12-02 22:14): modo família = pensado pra **quem tem filhos — controlar o gasto da casa inteira** (cada membro com seu aparelho identificado; os pais veem o todo); modo individual = **quem mora só**. A identificação de aparelho/membro deve comportar a família toda, não só um casal.
- **Ficha completa (cadastro) nas Configurações** ✅ ENTREGUE v1.28 (ideia dele, 2026-12-02 22:15, na sequência da área de Configurações): cadastrar os dados da pessoa, incluindo **endereço** — uma ficha completa, "que pode ser útil". Desenho: seção Perfil/Ficha nas Configurações com nome completo, endereço no formato japonês (CEP, província, cidade, bairro, rua e número, prédio e apartamento), telefone e e-mail; em modo família, uma ficha por membro (ligada à identificação do aparelho). Os dados ficam nos dados do próprio app (aparelho + nuvem da família), nunca fora; utilidade futura: preencher formulários automaticamente, identificar membros e servir de base pra conta da Fase 3. Campos exatos ele confirma quando o pacote for montado.
  - **A dor por trás (dele, 2026-12-02 22:15):** no Japão ninguém decora o próprio endereço (é longo e cheio de números) — toda hora precisa caçar onde ele está salvo (zairyu card, cartas, outro app). A ficha vira O lugar de consultar. **Cópia com um toque em QUALQUER dado (aprovado por ele, 2026-12-02 22:16):** a sugestão da Muse era um botão "Copiar endereço"; ele aprovou e GENERALIZOU — todo campo da ficha (nome, telefone, e-mail, endereço completo e cada linha dele) é tocável pra copiar, pronto pra colar em qualquer formulário; exibição em linhas curtas, fáceis de ler em voz alta/digitar.
- **ENTREGUE na v1.27 (2026-12-02, via ideia aceita por ele): aba "Custos" (fixos × variáveis).** Nova aba 📊 Custos na barra inferior: mês lado a lado — FIXOS = contas pelo vencimento, VARIÁVEIS = recibos pela data (a mesma régua da Início, então fixos + variáveis = Total do mês, exato). Listas dos dois lados com toque pro detalhe (volta pra aba), setas de mês próprias (viewMonth compartilhado), promoção fora dos dois lados. Testes: 30/30 com os dados reais da nuvem (dez: fixos ¥3.200 do gás × variáveis ¥5.566 = ¥8.766; nov: ¥42.350 × ¥86.366 = ¥128.716); regressão v1.26 verde (só o pino de versão). Commits main 4c47b95 / gh-pages 27069b9; curl confirmou v1.27 no ar. Aguarda a conferência dele pelo rodapé.

**Itens da auditoria Apple Design (2026-12-04) — ✅ ENTREGUES na v1.28 (2026-12-05), aguardando verificação dele:**
6. **R1 — Quase nada responde ao toque:** princípio §1 Response + §10 Tap (skill apple-design). Em `styles.css`, `button`, `.tabbar button` e `.item` (a linha de recibo/conta — o elemento mais tocado do app) não têm `:active`; só `.barbtn:active` existe. Melhoria: `:active` compartilhado (fundo levemente mais escuro ou `scale(.98)`, 100ms) pra botões, abas e `.item`. **Impacto alto · esforço baixo.**
7. **R2 — Telas, overlay e toast em corte seco:** §12 Materials + consistência espacial. `showView()` alterna `hidden` + `scrollTo(0,0)`; `.overlay`/`.overlay-box` e `.toast` surgem instantaneamente (o overlay de câmera abre com um corte duro). Melhoria: fadeUp curto nas views (mesmo padrão dos apps irmãos), fade + escala sutil (0.97→1) no `.overlay-box`, fade no toast; criar junto o bloco `@media (prefers-reduced-motion: reduce)` — hoje o app não tem nenhum. **Impacto médio · esforço baixo.**
8. **R3 — Tipografia (leading do corpo + tracking do total):** §15 Typography. `body` sem `line-height` (vale o padrão do navegador pros textos de 12–14px, incluindo nomes de loja em japonês, cujos glifos pedem leading maior) e `.total-value{font-size:34px}` sem tracking. Melhoria: `body{line-height:1.5}` e `.total-value{letter-spacing:-0.01em}`. **Impacto médio-baixo · esforço baixo.**
