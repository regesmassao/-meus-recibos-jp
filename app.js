/* Meus Recibos JP — v1.31
   Tudo fica no aparelho (IndexedDB; até a v1.20 era localStorage,
   prefixo rec-). Nada é enviado a terceiros.
   A leitura de fotos (OCR) roda no aparelho com Tesseract.js (jpn).
   v1.3: extração reforçada (nome fantasia, total/valor pago/troco) e
   salvamento automático após a leitura — editar virou opcional.
   v1.4: cada item ganha lugar (place), filial (branch) e telefone; nova
   aba Lugares agrupando visitas por categoria → lugar → filial, com
   filtro por ano; histórico agrupado por ano — uma agenda pessoal de
   lugares.
   v1.5: OCR refeito — a foto é recortada na faixa do papel (fundo escuro
   virava ruído), ganha contraste e é lida em 3 passadas (PSM 4) em
   escalas/recortes diferentes, com os textos combinados; extração
   tolerante a erros típicos do OCR (0→C/Z no ano, "/"→7 na data,
   "2.900" com ponto, お預り sem o 預 legível, 9 lido como 3 etc.).
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.5.md (fora do repo).
   v1.6: fidelidade ao recibo — o total é o 合計 impresso; 小計（税抜）
   nunca vira total (com 消費税 lido e o 合計 ilegível, o total é a
   soma dos dois componentes impressos, confirmada por outro valor
   do papel); a taxa ("8%") não é mais confundida com dinheiro; data
   no formato 年月日 com espaços entre os blocos; rede canoniza
   mesmo com kana trocado/engolido ("セブンイブン" → セブン-イレブン);
   valor picado do rodapé ("1. 06 ら 0") recompõe o お預り; e cada
   item guarda `photoAt` (data da foto, via EXIF) separado da data
   do recibo — quem manda em totais/histórico/Lugares é a do recibo.
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.6.md (fora do repo).
   v1.7: a v1.6 passou no harness (OCR reproduzido via PIL), mas no
   iPhone o mesmo recibo do Seven salvou ¥982 de novo — cada motor de
   desenho (PIL/Skia/Safari) entrega um texto OCR diferente, e no do
   aparelho a evidência do imposto não sobreviveu nas formas que a
   extração conhecia. Correções: a linha do imposto vale também na
   forma degradada "(内費科等 8% ¥78)" (sem o 消費税 legível); a base
   "（税率N%対象 ¥X)" entra como evidência impressa do total; o
   お預り picado é recomposto também das linhas "お?り" (rótulo com o
   kanji trocado); 小計（税抜）sem imposto lido NÃO é mais salvo como
   total (era o 982); tipo/categoria/loja toleram os espaços e kana
   enfiados do OCR do aparelho. E cada item passa a guardar o texto
   bruto do OCR (`ocrText`, seção "Texto lido (OCR)" no detalhe):
   a próxima falha já nasce diagnosticável pelo backup.
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.7.md (fora do repo).
   v1.8: duas falhas reais novas, diagnosticadas do ocrText que o
   aparelho gravou. (1) FamilyMart: a linha do 合計 não sobreviveu e
   a base saiu "( 8※X 対 象 620)" — sem o prefixo 税率 que o
   scanTaishou exigia; agora a base "N%対象" vale também com o 税
   destruído (※) e até com o 対象 destruído, se a linha curta
   começar pela taxa e trouxer o valor com ¥/\; dígito solto perto
   do お預り destruído virava "pago ¥9" — entregue/troco < ¥100 sem
   rótulo+valor limpos na mesma linha não é mais salvo; e redes com
   nome latino no cabeçalho (FamilyMart, Seven-Eleven, Lawson,
   Ministop) canonizam pro katakana + categoria. (2) Saizeriya, foto
   nova e boa: as passadas A–D leram só o topo do recibo (273
   caracteres, nada da zona de totais) — o pipeline ganhou passadas
   de RESGATE: sem marcadores de totais no texto, ou sem total
   extraído, ele relê a zona de totais em outras escalas/PSM e a
   zona da data antes de salvar. E o rodapé das telas Início e
   Backup mostra "Meus Recibos JP · versão 1.8" (APP_VERSION —
   atualizar junto com o CACHE do sw.js a cada release).
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.8.md (fora do repo).
   v1.9: UMA regra nova de extração — o fechamento pela zona de
   pagamento (paymentZoneClose). No reteste real da v1.8, a Saizeriya
   (foto 2) salvou data e troco certos, mas total e pago zerados: no
   ocrText do aparelho o ¥2.900 aparece 4+ vezes na zona de totais
   sem NUNCA colar num 合計/小計 legível, e o ¥3.000 aparece limpo
   uma vez, numa linha "頂り" (o 預 lido como 頂). Quando nenhum
   caminho acha o total mas o troco C saiu ancorado (> 0), a regra
   procura um pago T impresso em linha com cara de pago (redondo,
   > C) tal que V = T − C apareça ≥ 2 vezes na zona de totais
   (contando as leituras degradadas: "Z,900", ",900)") ou 1 vez
   limpo com ¥/\ — a aritmética só desempata entre valores
   PRESENTES no papel; T nunca nasce de soma. Sem isso, nada muda.
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.9.md (fora do repo). */
'use strict';

/* ============ Constantes ============ */
/* v1.15 (2026-11-23): qualidade da LEITURA (a extração não muda).
   Três recibos reais do dia salvaram ¥0 com nome lixo, com fotos
   perfeitamente legíveis: a causa raiz era a caixa do papel — sobre
   mesa CLARA, detectPaperBoxes escolhia a mesa vazia em vez do
   papel, e TODAS as passadas (e o resgate) nasciam do recorte
   errado. Correções:
   1. Rede de segurança em QUADRO INTEIRO: quando nem as passadas
      clássicas nem o resgate acham total, entram passadas sobre a
      foto inteira — cinza PSM 4/6, binarizada (Otsu) PSM 6, metade
      dos totais binarizada e PSM 11 — sem depender da caixa. (Só
      sem total: com total achado, passada a mais já regrediu um
      caso bom — Seven 1,060 lido "1,080" por UMA passada nova.)
   2. makeOcrVariant ganha binarização Otsu opcional (resgata a
      letra miúda do Ito-Yokado fotografado de longe).
   3. Foto NOVA: o OCR lê uma cópia de até 3000px do arquivo
      original; a foto guardada continua em 1200px (armazenamento).
   4. Botão "Reler foto" no detalhe: relê a foto guardada com o
      pipeline novo e atualiza só os campos que a leitura achou.
   5. CHAIN_NAMES: オフハウス e イトーヨーカドー (as duas lojas dos
      recibos quebrados; mesmo padrão da v1.14 com o Shake Shack).
   Diagnóstico completo em test-ocr/DIAGNOSTICO-v1.15.md.
   v1.16 (2026-11-24): o dígito perdido — dois recibos de 23/11
   perderam o 1º dígito do total no OCR ("15,754" saiu "5,754";
   "2,060" saiu ",060" → ¥0). Correções, só extração (nenhuma
   passada nova de OCR): (1) total < ¥100 passa a valer "sem
   total" já dentro da extração, pra os caminhos de resgate
   poderem rodar (o resgate do pipeline também dispara com total
   < ¥100, não só com total nulo); (2) reconciliação pelo
   pagamento — entregue − troco rotulados fechando num valor
   impresso que tem o total atual como cauda decimal corrige o
   total (Costco: 20.000 − 4.246 = 15.754); (3) reconstrução da
   cauda pelo imposto — a mesma cauda ",060" em ≥ 2 linhas
   rotuladas + um único dígito inicial que fecha com o imposto
   impresso (2.060 → ¥187 a 10%) devolve o total; (4) "売上"
   não é mais aceito como nome da loja (é palavra de documento,
   como 領収書). Diagnóstico em test-ocr/DIAGNOSTICO-v1.16.md.
   v1.18: botão "✨ Ler com IA" no detalhe do item, logo abaixo do
   "Reler foto": manda a foto guardada pra ponte da nuvem (ação
   "lerFoto"), que lê com o Gemini (IA de visão) e devolve os campos
   estruturados. O resultado NÃO salva direto: abre a tela de revisão
   de sempre, pra conferir antes de salvar. Se a ponte falhar, estiver
   sem internet ou a IA ainda não estiver ativada na ponte, avisa e
   cai pra leitura no aparelho (o "Reler foto" de sempre), sem travar.
   A leitura no aparelho não muda em nada.
   v1.19: o MESMO "✨ Ler com IA" também na tela de revisão/cadastro
   (botão btnReadAINew, logo abaixo da foto): com foto no formulário,
   a primeira leitura já pode ser pela IA, sem precisar salvar e
   abrir o item no histórico. A chamada à ponte virou a função única
   callAiRead, usada pelos dois botões; o preenchimento continua
   sendo aiReadingToFormData + openReview. Diferença de
   comportamento: no cadastro, se a IA falhar, o formulário fica
   EXATAMENTE como estava (a leitura do aparelho já feita continua
   valendo) — não cai pro "Reler foto". O botão do detalhe continua
   como estava, com o fallback de sempre.
   v1.20: TRAVA DE DUPLICADO (ideia dele, 2026-11-28) — o mesmo
   recibo lido duas vezes não entra duas vezes. A leitura passa a
   capturar a HORA IMPRESSA no recibo (a hora da compra no papel,
   lida pelo OCR ou pela IA — nunca photoAt nem createdAt, que são
   horários do app) no campo `time` do item. A chave de duplicidade
   é data + valor + loja normalizada, e a hora desempata quando os
   DOIS lados têm hora (compra repetida de verdade, mesma loja/dia/
   valor em hora diferente, NÃO trava). A trava atua: (a) no fim da
   leitura por foto — duplicado não salva sozinho: abre a revisão
   com o aviso e o Salvar travado; (b) no botão Salvar (inclusive
   lançamento manual); (c) nas releituras do detalhe, sem nunca
   acusar o próprio item. Quem decide é ele: o aviso tem a saída
   "Não é o mesmo recibo — salvar mesmo assim". A ponte atual não
   devolve hora na leitura por IA — pra ela vale a chave de 3
   campos, até a ponte um dia devolver `hora`.
   v1.20 (adição, pedido dele na mesma noite): "Tem que somar as
   despesas. Não somente os gastos." — o total do mês na tela
   inicial passa a ser gastos (recibos) + despesas (contas pelo
   vencimento, mesma regra da Central), com o desdobramento em
   linhas visíveis no cartão principal. E a distribuição do mês
   fica completa e SOMADA (correção dele: "Mas não em linha.
   Somados."): o cartão de categorias mostra os gastos por
   categoria + as despesas como grupo(s) somado(s) — nada de
   lista de itens na tela inicial; item individual é no
   Histórico, como sempre.
   v1.21 (2026-11-28): a base de armazenamento sai do localStorage
   e vai pro IndexedDB. Diagnóstico dele: "toda hora que abro o
   app tem que ficar importando e juntando; ele não tá segurando
   — ao fechar volta pro 5.120". O backup tinha 3,09 MB (3,05 MB
   de fotos em base64) e o localStorage do iOS (~5 MB, com custo
   dobrado em UTF-16) estourava: a gravação nova falhava e, ao
   reabrir, voltava o último estado que coube (o de 21/11, ¥5.120).
   Agora os itens vivem no IndexedDB (banco recibos-jp-db), que
   tem cota muito maior e é o lugar certo pra app de fotos. Na
   primeira abertura, a v1.21 migra o que está no localStorage:
   grava no IndexedDB, relê e confere (contagem de itens, soma dos
   valores e tamanho das fotos) — só com a conferência batendo é
   que a chave antiga é apagada; se não bater, nada é apagado e o
   app segue no localStorage como antes (fallback honesto).
   Gravação que falha NÃO é mais silenciosa: aparece o aviso fixo
   "Não foi possível salvar no aparelho" com botão "Tentar de
   novo". E foto nova entra mais leve: até 1280px, JPEG a partir
   de 0,72, reencodando até mirar ≤ ~180 KB (fotos antigas não são
   tocadas nem reencodadas). Envelope da nuvem, merge por id,
   trava de duplicados, totais e distribuição: intocados.
   v1.22 (2026-11-29): botão "✨ Adicionar com IA" na tela Adicionar
   (relato dele: "no modo adicionar sumiu" — depois de fotografar,
   o app salvava sozinho via OCR e a tela de revisão, onde mora o
   botão de IA do cadastro (v1.19), nem abria; o botão só era
   alcançável editando item salvo ou no desvio de duplicado). O
   botão novo abre a escolha da fonte (câmera ou galeria) e a foto
   vai DIRETO pra ponte (callAiRead), sem OCR no aparelho: o
   resultado abre a revisão pra conferir antes de salvar, com
   pendingExtracted carregando o photoAt da leitura. Falha da
   ponte/IA não perde a foto: avisa e cai pro OCR do aparelho,
   como na v1.18. Botões antigos, trava de duplicado, totais e
   armazenamento: intocados.
   v1.23 (2026-11-29): SINCRONIZAÇÃO AUTOMÁTICA com a nuvem (pedido
   dele: "sincronizar toda vez que abre" + "backup automático toda
   vez que inserir coisa nova"). Ao abrir, o app baixa a nuvem e
   junta sozinho (merge por id, nunca apaga, em silêncio — some o
   aviso de "backup mais novo" como passo manual). Toda gravação
   agenda uma subida 4s depois (agrupa lançamentos seguidos); se o
   app for pro fundo com subida pendente, ela sai na hora
   (visibilitychange). A subida relê a nuvem antes de postar: se a
   nuvem está igual à última vista deste aparelho, posta o estado
   local como está (é assim que exclusões se propagam); se outro
   aparelho subiu algo, junta antes e posta o juntado — nunca um
   backup menor por cima de um maior. Sem ponte configurada ou sem
   rede, nada muda e nada trava. Botões manuais de subir/baixar
   continuam onde estavam.
   v1.24 (2026-12-02): três frentes que já estavam devidas.
   (1) Auditoria de UX: no detalhe, o "Excluir" sai do bloco dos
   botões grandes e vira botão discreto (texto vermelho, sem a
   classe big), separado por uma linha — ação destrutiva não pode
   ter o mesmo peso visual do botão principal (a confirmação ao
   excluir continua). (2) Botão "Exportar Excel (.xlsx)" na tela
   Backup: gera a planilha NO APARELHO a partir dos itens do app
   (planilhas "Lançamentos" e "Resumo mensal", valores como
   números de verdade e totais que batem com a tela inicial),
   sem biblioteca externa — ZIP gravado + XML, mesma abordagem
   da Salro Central. (3) COR DO DINHEIRO (regra dele, 2026-11-28)
   no cartão do total do mês: o total é dinheiro SAINDO, então
   ganha o vermelho de saída (moneyClass com kind 'out', o mesmo
   padrão da Central) — total e desdobramento; valores unitários
   (histórico, detalhe) seguem na cor padrão, como a regra manda.
   Auto-sync, leitura com IA e armazenamento: intocados.
   v1.25 (2026-12-02): conserto do auto-sync encalhado. BUG REAL:
   ele lançou um item manual e o backup não subiu sozinho (a nuvem
   ficou com o updatedAt do dia anterior e a Gislaine não recebeu).
   A cadeia da v1.23 estava certa, mas era frágil: se a subida
   agendada morria no meio (o iOS suspende o PWA e mata o fetch
   quando ele troca de app; TODA falha era engolida em silêncio),
   nada tentava de novo — não havia marca de pendência e a abertura
   do app só BAIXAVA, nunca empurrava o que só existia naquele
   aparelho. Correção, na especificação dele ("quando reconhecer
   que teve alteração no histórico, subir novo backup"): toda
   gravação local marca a pendência persistente rec-driveDirty;
   subida confirmada (automática ou manual) limpa a marca; juntar
   a nuvem NÃO marca; abertura e volta ao app com marca agendam a
   subida; falha de subida agenda nova tentativa (até 5, a cada
   20s). Botões manuais e visual: intocados.
   v1.26 (2026-12-02): a VOLTA ao app também PUXA. Confirmado no
   aparelho: a Gislaine precisou FECHAR e reabrir o app pra receber
   os lançamentos dele, porque a puxada só acontecia na abertura
   fria — trocar de app e voltar não baixava nada. Agora, ao voltar
   (visibilitychange → visible e focus da janela, mesmo padrão da
   Salro Central v2.7.0), sem pendência de subida, o app puxa e
   junta a nuvem — no máximo 1× por minuto. Com pendência, a subida
   tem prioridade (o push já junta a nuvem antes de postar, então
   puxar separado seria corrida à toa). Abertura fria, subida
   automática, botões manuais e visual: intocados.
   v1.27 (2026-12-02): aba Custos (fixos × variáveis) — mesma
   régua da Início, os dois lados somando o total do mês.
   v1.28 (2026-12-05): o pacote aprovado por ele (estudo em
   estudo-v1.28.md; decisões D1–D8, todas como recomendado):
   (1) CARIMBO DE ORIGEM por aparelho — campo `origin` na lista
   branca; item novo (formulário e foto/QR/IA) nasce com o nome
   deste aparelho (rec-deviceName, só no aparelho); edição
   preserva; etiqueta discreta no histórico e "Lançado por" no
   detalhe; sem nome configurado, nasce sem carimbo (D1).
   (2) PROPAGAÇÃO DE EXCLUSÕES por lápides (tombstones): o
   envelope ganha `deleted: [{id, at}]`; excluir grava a lápide
   na mesma gravação; TODA junção (nuvem, arquivo, pré-subida)
   une as lápides, remove os lapidados e filtra os recebidos —
   excluir num aparelho some no outro e backup velho não
   ressuscita. Teto de 1.000 lápides, sem poda por idade (D6).
   A ponte não muda (o envelope é JSON opaco pra ela).
   (3) CONFIGURAÇÕES (botão "⚙️ Ajustes" no topo, D5): modo de
   uso família × individual (ideia da Gislaine) — filtro de
   LEITURA por aparelho (visibleItems) em Início/Histórico/
   Custos/Lugares; item antigo sem origin aparece nos dois
   modos (D2); instalação existente entra em família em
   silêncio e a pergunta de primeira abertura só aparece sem
   itens E sem ponte (D7); exportações levam TUDO, fora do
   filtro (D8). (4) FICHA COMPLETA nas Configurações — uma por
   aparelho (D4), só neste aparelho (D3): nome, endereço
   japonês em partes, telefone, e-mail; cada campo com botão
   de copiar + endereço completo montado na ordem japonesa.
   (5) VISUAL: acento Ocre Papel #B45309 (paleta Salro — só a
   variável --accent; dinheiro não usa essa variável),
   resposta ao toque (:active), transições fadeUp modeladas
   na Salro Central com prefers-reduced-motion, tipografia
   (line-height 1.5, tracking do total).
   v1.29 (2026-12-10): o pacote que ele aprovou do backlog.
   (1) TIPO "TRANSFERÊNCIA" (pedido dele, 2026-12-05): tipo
   próprio pra dinheiro que ele move entre as PRÓPRIAS contas
   (ex.: Yucho → Wise) — NÃO é gasto: fica FORA de todos os
   totais (a régua dos totais só soma recibo e conta, igual à
   promoção, que também nunca entra). Campos novos na lista
   branca: fromAccount/toAccount (de onde → pra onde); no
   histórico ela aparece pela rota ("Yucho → Wise"), com
   filtro próprio, detalhe com De/Para e foto opcional pelo
   mesmo formulário. No backup/envelope ela viaja como item
   type "transferencia" com a rota — é assim que a Salro
   Central a lê como movimentação entre contas, não despesa.
   (2) TOP LUGARES por VISITAS (observação dele, 2026-12-06):
   o cartão da Início reordenava os lugares por total gasto;
   agora vale a ordem do groupPlaces — visitas (maior → menor),
   desempate pelo total; a barra mede visitas e o total gasto
   continua visível como informação secundária de cada lugar.
   A aba Lugares já ordenava por visitas e não muda.
   v1.30 (2026-12-10): pacote de usabilidade aprovado por ele
   ("Todas me parecem boas") pro app que ele mais usa todo dia.
   (1) ATALHO DE TELA INICIAL "📸 Novo recibo": o manifest ganha
   shortcuts pro deep link ?screen=add&foto=1 — abrir pelo atalho
   cai direto no Adicionar com a câmera acionada (mesmo padrão do
   atalho da Jornada no Salário). Se o iOS ignorar o clique
   programático no input da foto, nada quebra: o app já abre na
   tela certa, com o botão 📷 na frente dele. (2) DESFAZER ao
   salvar e ao excluir: toast com botão Desfazer por alguns
   segundos, restaurando a foto do estado anterior (itens +
   lápides) — o padrão snapshot que ele pediu no Salário V6.2
   ("igual Excel"). Salvar de novo ou excluir de novo troca a
   foto guardada; um toast comum novo apaga o botão, como nos
   outros apps. (3) CONTAS COMO BOTÕES na transferência: os
   campos De/Pra ganham chips tocáveis com as contas dele
   (Yucho, Wise, Nomad, Nubank, Rakuten) — tocar preenche o
   campo, digitar outro nome continua valendo, e o chip da conta
   escolhida fica marcado. Nome idêntico sempre é o que deixa a
   Central cruzar a transferência com a ponte depois.
   A caixa de confirmação das movimentações por e-mail (item 4
   do pacote) NÃO entra: segue condicionada ao teste dos e-mails
   dos bancos, ainda em andamento.
   v1.30.1 (2026-12-10): o atalho de tela inicial da v1.30 NÃO foi
   reconhecido pelo iOS no aparelho já instalado dele (testado por
   ele: o menu do toque longo no ícone não mostra o atalho — e
   apagar/reinstalar o ícone está fora de questão). Correção: o
   mesmo "📸 Novo recibo" vira um BOTÃO principal no topo da
   Início, dentro do próprio app — um toque e a câmera abre, o
   mesmo clique do botão 📷 Tirar foto, sem depender do iOS.
   O atalho do manifest fica como está: se o iOS o reconhecer um
   dia, os dois caminhos fazem a mesma coisa. Nada mais muda.
   v1.31 (2026-12-10): LEITURA COM IA DE VERDADE — a ponte ganha
   a versão 2 (ação "ai-read"): quem lê a foto passa a ser o
   Gemini (Flash-Lite, camada gratuita), com a chave guardada
   nas Propriedades do script da ponte — nunca no app. O app
   troca a ação chamada de "lerFoto" pra "ai-read" e passa a
   entender o erro novo "ai_nao_configurada" (o mesmo recado do
   "sem_chave" antigo: IA ainda não ativada na ponte — cai pra
   leitura do aparelho). A ponte v2 também devolve a HORA
   impressa (campo `hora`, cuja porta existia desde a v1.20): a
   trava de duplicado ganha o desempate pela hora nas leituras
   por IA. Os botões são os de sempre (✨ Adicionar com IA,
   ✨ Ler com IA no cadastro e no detalhe), a revisão continua
   obrigatória — a IA nunca salva sozinha — e, sem a ponte
   atualizada, tudo degrada pro OCR do aparelho, como antes.
   Ativação é passo dele na ponte: guia-ativar-leitura-ia.md.
   v1.33.2 (2026-12-13): auditoria de sincronização (pedido dele:
   "quando tem algo novo, envia o backup e quando não tem, toda
   vez que entra ele puxa sozinho"). Envio com debounce, puxada na
   abertura/volta, pendência e lápides já existiam; faltava:
   (1) o MAIS NOVO vencer na junção — item ganha updatedAt
   carimbado na gravação local e cópia velha da nuvem/backup
   nunca mais sobrescreve edição mais nova (empate com pendência
   local: local vence; foto local nunca some); (2) indicador
   visível ☁️ Sincronizado/Pendente abaixo do topo, em todas as
   telas. Ponte e botões manuais: intocados. */
var APP_VERSION = '1.35.17'; /* isotipo oficial do rodapé: icon-192.png (isotipo.png não existia) (2026-12-31) */ /* quadradinhos copiar/colar por campo, sem botão gigante (2026-12-31) */ /* botão Copiar acesso link+chave sem desmascarar (2026-12-31) */ /* padrão OJO Salário V6.7.12: hero saldo gigante + Início curto (2026-12-31) */ /* login memorizado só na primeira vez + manifest absoluto (2026-12-31) */ /* chave secreta mascarada + olho mostrar/ocultar (2026-12-31) */ /* ícone escuro papel claro, faísca ocre #B45309 (aprovado 2026-12-31) */ /* ponte Salário→Recibos publicada 2026-12-30 */ /* ciclo visível na Início se não configurado 2026-12-26, local não publicado */ /* aviso IA/consentimento 2026-12-26 */ /* ciclo 16→15, migração única 2026-12-25 */ /* gate pago 2026-12-24 */ /* publicada 2026-12-20 por ordem dele (Futuro + redistribuição + ciclo início/fechamento + caixa de decisão/tokens/rodapé) */
var LS_KEY = 'rec-items';

/* v1.35.2 (2026-12-25): correção única do ciclo 26->25 para
   16->15. O holerite fecha dia 15 e paga dia 25; o ciclo certo
   começa dia 16 e fecha dia 15. Quem tinha fechamento 25 salvo
   neste aparelho passa uma única vez para início 16/fechamento
   15 (flag rec-cycleFix1615). Depois disso a migração nunca
   mais mexe: quem fecha dia 25 de verdade pode voltar nos
   Ajustes e fica. Nenhum recibo/conta é tocado - só as duas
   chaves do ciclo neste aparelho. Roda na abertura, antes de
   qualquer leitura do ciclo pela tela. */
(function migrateCycleFix1615() {
  try {
    if (localStorage.getItem('rec-cycleFix1615')) return;
    if (localStorage.getItem('rec-cycleCloseDay') === '25') {
      localStorage.setItem('rec-cycleCloseDay', '15');
      localStorage.setItem('rec-cycleStartDay', '16');
    }
    localStorage.setItem('rec-cycleFix1615', '1');
  } catch (e) { /* armazenamento indisponível: segue sem travar a abertura */ }
})();
var CATEGORIES = ['Supermercado', 'Konbini', 'Restaurante', 'Transporte', 'Moradia',
  'Contas da casa', 'Saúde', 'Farmácia', 'Compras', 'Lazer', 'Lavanderia', 'Outros'];
var TYPES = { recibo: 'Recibo', conta: 'Conta', promocao: 'Promoção', transferencia: 'Transferência' };
var TYPE_ICONS = { recibo: '🧾', conta: '📄', promocao: '🏷️', transferencia: '🔁' };

var CONTA_KEYWORDS = ['請求', 'お支払い', 'お支払', '払込', '期限', '振込'];
var PROMO_KEYWORDS = ['OFF', 'セール', 'クーポン', '割引'];
var CATEGORY_HINTS = [
  [/セブン|ローソン|ファミリーマート|ミニストップ|コンビニ|FamilyMart|Seven[-\s]?Eleven|Lawson|Ministop/i, 'Konbini'],
  [/ドラッグ|薬局|マツモトキヨシ|ウエルシア|スギ薬局/, 'Farmácia'],
  [/病院|クリニック|歯科|眼科/, 'Saúde'],
  [/スーパー|イオン|業務スーパー|西友|ライフ|マルエツ|サンワ|コストコ|マイバスケット|オーケー/, 'Supermercado'],
  [/サイゼリヤ|ガスト|マクドナルド|モスバーガー|すき家|吉野家|松屋|日高屋|スシロー|くら寿司|はま寿司|かっぱ寿司|コメダ|スターバックス|ドトール|タリーズ|レストラン|食堂|ラーメン|居酒屋|カフェ|STARBUCKS|シェイクシャック/i, 'Restaurante'],
  [/バーガー|burger|patty/i, 'Restaurante'],
  [/ダイソー|セリア|キャンドゥ|3COINS|ブックオフ|ハードオフ|ドン・キホーテ/, 'Compras'],
  [/電車|バス|タクシー|Suica|PASMO|チャージ/, 'Transporte'],
  [/コインランドリー|ランドリー|クリーニング|Lavanderia/i, 'Lavanderia']
];

/* ============ Utilidades puras ============ */
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function toISODate(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
function todayISO() {
  var t = new Date();
  return toISODate(t.getFullYear(), t.getMonth() + 1, t.getDate());
}
function fmtYen(n) {
  n = Math.round(Number(n) || 0);
  return '¥' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
/* Cor do dinheiro (regra dele, 2026-11-28 — o mesmo padrão da
   Salro Central): negativo é SEMPRE vermelho ('mneg'); positivo
   só é verde ('mpos') quando é total/saldo (kind 'total'); saída
   (kind 'out': gasto, conta) é vermelha; qualquer outro positivo
   (valor unitário, entrada) fica na cor padrão (classe vazia).
   Zero e valor ausente/inválido: cor padrão. */
function moneyClass(value, kind) {
  if (value == null || !isFinite(Number(value))) return '';
  var v = Number(value);
  if (v < 0) return 'mneg';
  if (v === 0) return '';
  if (kind === 'total') return 'mpos';
  if (kind === 'out') return 'mneg';
  return '';
}
function fmtDateBR(iso) {
  if (!iso) return '—';
  var p = String(iso).split('-');
  if (p.length !== 3) return iso;
  return p[2] + '/' + p[1] + '/' + p[0];
}
function daysUntil(iso) {
  if (!iso) return null;
  var a = new Date(todayISO() + 'T00:00:00');
  var b = new Date(iso + 'T00:00:00');
  if (isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}
function monthKeyOf(iso) { return iso ? String(iso).slice(0, 7) : ''; }
/* ============ Ciclo do mês editável (v1.34-dev3, pedido dele
   2026-12-20) ============
   Cada pessoa recebe num dia e fecha o ciclo em outro: quem
   recebe dia 25 vive do dia 26 ao dia 25 do mês seguinte, não
   do dia 1 ao último dia do calendário. O campo mora em
   ⚙️ Ajustes ("Dia que fecha seu ciclo", 1–31) e fica salvo só
   neste aparelho (rec-cycleCloseDay, mesmo padrão de rec-mode/
   rec-deviceName — não viaja no backup/nuvem: cada aparelho/
   pessoa pode ter o seu dia).
   SEM configuração, nada muda: período = mês do calendário
   (dia 1 ao último dia), exatamente como sempre foi.
   Com fechamento D, o período de referência "dezembro" vai do
   dia seguinte ao fechamento de novembro até o fechamento de
   dezembro (ex.: D=25 → 26/nov–25/dez). Mês curto: o fechamento
   cai no último dia do mês (D=31 em fevereiro fecha dia 28/29)
   e o período seguinte começa no dia seguinte ao fechamento.
   A chave do período continua 'AAAA-MM' (mês em que o ciclo
   FECHA), então navegação ◀ ▶, barras e agrupamentos seguem a
   mesma régua sem trocar de formato. Vencimento continua data
   real: Futuro/calendário de vencimentos não muda. */
function cycleCloseDay() {
  try {
    var n = parseInt(localStorage.getItem('rec-cycleCloseDay'), 10);
    return (n >= 1 && n <= 31) ? n : null;
  } catch (e) { return null; }
}
/* v1.34.1 (correção dele, 2026-12-20): o INÍCIO também é campo
   editável e explícito em Ajustes, não só derivado. Os dois
   campos andam ligados — início é o dia seguinte ao fechamento
   (26→25, 1→31, 31→30) — porque é isso que garante o ano
   inteiro sem buraco e sem dobra: cada dia cai em exatamente um
   período. Mexeu num campo, o outro acompanha na hora, com o
   exemplo ao vivo antes de salvar. O dia de início fica salvo
   em rec-cycleStartDay (só neste aparelho, igual ao fechamento);
   quem já tinha só o fechamento salvo (v1.34.0) vê o início
   preenchido a partir dele, sem perder nada. */
function cycleStartDayForClose(D) { return D >= 31 ? 1 : D + 1; }
function cycleCloseDayForStart(S) { return S <= 1 ? 31 : S - 1; }
function cycleStartDay() {
  var D = cycleCloseDay();
  if (!D) return null;
  try {
    var n = parseInt(localStorage.getItem('rec-cycleStartDay'), 10);
    if (n >= 1 && n <= 31 && cycleCloseDayForStart(n) === D) return n;
  } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  return cycleStartDayForClose(D);
}
function lastDayOfMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
/* Dia em que o ciclo fecha no mês (y, m 0..11) com fechamento D. */
function cycleClosingDay(y, m, D) { return Math.min(D, lastDayOfMonth(y, m)); }
/* Chave do período ('AAAA-MM', mês do fechamento) de uma data.
   D omitido = o configurado neste aparelho; D null = calendário. */
function periodKeyOf(iso, D) {
  if (!iso) return '';
  var s = String(iso);
  var y = +s.slice(0, 4), m = (+s.slice(5, 7)) - 1, d = +s.slice(8, 10);
  if (!y || m < 0 || m > 11 || !d) return s.slice(0, 7);
  if (D === undefined) D = cycleCloseDay();
  if (!D) return s.slice(0, 7);
  if (d <= cycleClosingDay(y, m, D)) return y + '-' + pad2(m + 1);
  var nd = new Date(y, m + 1, 1);
  return nd.getFullYear() + '-' + pad2(nd.getMonth() + 1);
}
/* Início e fim (ISO, inclusivos) do período de referência (y, m). */
function periodRange(y, m, D) {
  if (D === undefined) D = cycleCloseDay();
  if (!D) return { start: toISODate(y, m + 1, 1), end: toISODate(y, m + 1, lastDayOfMonth(y, m)) };
  var end = toISODate(y, m + 1, cycleClosingDay(y, m, D));
  var prev = new Date(y, m - 1, 1);
  var py = prev.getFullYear(), pm = prev.getMonth();
  var startDate = new Date(py, pm, cycleClosingDay(py, pm, D) + 1);
  return {
    start: toISODate(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate()),
    end: end
  };
}
var MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/* "26 nov – 25 dez" (com ano quando o período cruza o ano;
   "1–28 fev" quando começa e termina no mesmo mês). */
function periodRangeLabel(y, m, D) {
  var r = periodRange(y, m, D);
  var sd = +r.start.slice(8, 10), sm = +r.start.slice(5, 7) - 1, sy = +r.start.slice(0, 4);
  var ed = +r.end.slice(8, 10), em = +r.end.slice(5, 7) - 1, ey = +r.end.slice(0, 4);
  if (sy !== ey) return sd + ' ' + MONTH_SHORT[sm] + ' ' + sy + ' – ' + ed + ' ' + MONTH_SHORT[em] + ' ' + ey;
  if (sm === em) return sd + '–' + ed + ' ' + MONTH_SHORT[em];
  return sd + ' ' + MONTH_SHORT[sm] + ' – ' + ed + ' ' + MONTH_SHORT[em];
}
/* Período (referência) que contém uma data — pra abrir o app e
   voltar do salvar já no período certo. */
function periodOfDate(iso) {
  var key = periodKeyOf(iso) || monthKeyOf(todayISO());
  return { y: +key.slice(0, 4), m: (+key.slice(5, 7)) - 1 };
}

function newId() {
  return 'rec-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

/* ============ Parser de texto OCR (funções puras, testáveis) ============ */
function findAllDates(text) {
  var out = [];
  var re1 = /(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/g, m;
  while ((m = re1.exec(text)) !== null) {
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push(toISODate(y, mo, d));
  }
  /* O OCR devolve "2026 年 10 月 02 日" — espaços entre TODOS os
     blocos, inclusive entre o ano e o 年 (v1.6). */
  var re2 = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
  while ((m = re2.exec(text)) !== null) {
    var y2 = +m[1], mo2 = +m[2], d2 = +m[3];
    if (mo2 >= 1 && mo2 <= 12 && d2 >= 1 && d2 <= 31) out.push(toISODate(y2, mo2, d2));
  }
  // Reiwa: 令和N年 = 2018 + N
  var re3 = /令和\s*(\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
  while ((m = re3.exec(text)) !== null) {
    out.push(toISODate(2018 + (+m[1]), +m[2], +m[3]));
  }
  // Passada tolerante (v1.5): o OCR troca dígitos por letras parecidas
  // (0→O/C, 2→Z) e a "/" do mês/dia por "7" — ex.: "2CZ26/11720" é
  // 2026/11/20. Só entra se a forma estrita não achou a mesma data.
  var tol = findTolerantDates(text);
  for (var i = 0; i < tol.length; i++) {
    if (out.indexOf(tol[i]) < 0) out.push(tol[i]);
  }
  return out;
}

/* Ano a partir de um token "sujo" do OCR: corrige O/C/G→0 e Z→2,
   desfaz um dígito duplicado ("20226"→"2026") e exige 2015–2035.
   (v1.8: G→0 — a passada de resgate leu "2G26/11720" na Saizeriya.) */
function yearFromOcrToken(tok) {
  var d = String(tok).replace(/[OoCcGg]/g, '0').replace(/[Zz]/g, '2');
  if (!/^\d{4,5}$/.test(d)) return null;
  if (d.length === 5) d = d.replace(/(\d)\1/, '$1');
  if (d.length !== 4) return null;
  var y = parseInt(d, 10);
  return (y >= 2015 && y <= 2035) ? y : null;
}

function findTolerantDates(text) {
  var out = [];
  var m;
  var reA = /([0-9OoCcGgZz]{4,5})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})/g;
  while ((m = reA.exec(text)) !== null) {
    var y = yearFromOcrToken(m[1]);
    if (y === null) continue;
    var mo = +m[2], da = +m[3];
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) out.push(toISODate(y, mo, da));
  }
  // "/" entre mês e dia lida como "7": "2026/11720" = 2026/11/20
  var reB = /([0-9OoCcGgZz]{4,5})\s*[\/.-]\s*(\d{2})[7](\d{2})(?!\d)/g;
  while ((m = reB.exec(text)) !== null) {
    var y2 = yearFromOcrToken(m[1]);
    if (y2 === null) continue;
    var mo2 = +m[2], da2 = +m[3];
    if (mo2 >= 1 && mo2 <= 12 && da2 >= 1 && da2 <= 31) out.push(toISODate(y2, mo2, da2));
  }
  return out;
}

/* Normaliza o texto do OCR antes de extrair: converte dígitos/letras/
   pontuação de largura cheia (１２３，：) para meia largura, ￥ para ¥ e
   junta espaços que o OCR costuma enfiar no meio dos números
   ("1, 234" e "1 234" viram "1234"). Idempotente. */
function normalizeOcr(text) {
  var t = String(text == null ? '' : text);
  t = t.replace(/[！-～]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });
  t = t.replace(/　/g, ' ');
  t = t.replace(/￥/g, '¥');
  t = t.replace(/(\d)\s*,\s*(?=\d)/g, '$1,');
  var prev = null;
  while (prev !== t) {
    prev = t;
    t = t.replace(/(\d)\s+(\d{3})(?!\d)/g, '$1$2');
  }
  return t;
}

/* Converte um token numérico do OCR: "2,900" e "2.900" (ponto como
   separador de milhar, comum em recibo térmico) viram 2900; um token
   com ponto decimal ("22.46") fica com a parte inteira. */
function parseNumToken(tok) {
  tok = String(tok);
  if (/^\d{1,3}([.,]\d{3})+$/.test(tok)) {
    return parseInt(tok.replace(/[.,]/g, ''), 10);
  }
  var v = parseInt(tok.split('.')[0].replace(/,/g, ''), 10);
  return isNaN(v) ? null : v;
}

/* Todos os números de uma linha (sem ¥ nem vírgulas). */
function numbersInLine(line) {
  var out = [];
  var re = /[0-9][0-9,.]*[0-9]|[0-9]/g, m;
  while ((m = re.exec(String(line))) !== null) {
    var v = parseNumToken(m[0]);
    if (v !== null) out.push(v);
  }
  return out;
}

/* Versão tolerante, só para linhas de dinheiro: letras que o OCR troca
   por dígitos entram no token (O/U→0, I/l→1) — "fIUU" vira 100 e
   "2.90O" vira 2900. Tokens sem nenhum dígito de verdade e curtos
   ("No", "TEL") são ignorados. */
function numbersInLineFuzzy(line) {
  var out = [];
  var re = /[0-9OoUuIl][0-9OoUuIl,.]*[0-9OoUuIl]|[0-9OoUuIl]/g, m;
  var s = String(line);
  while ((m = re.exec(s)) !== null) {
    var tok = m[0];
    if (!/[0-9]/.test(tok) && tok.length < 3) continue;
    var mapped = tok.replace(/[OoUu]/g, '0').replace(/[Il]/g, '1');
    var v = parseNumToken(mapped);
    if (v !== null) out.push(v);
  }
  return out;
}

/* Tira as taxas percentuais ("8%", "10％") de uma linha antes de
   procurar dinheiro: o número da taxa NÃO é valor — era ele que
   virava o "total" quando o OCR perdia a coluna de valores
   ("小計(税抜8%)" devolvia 8). */
function stripRates(s) {
  return String(s).replace(/\d{1,2}\s*[%％]/g, ' ');
}

/* Procura uma palavra-chave (comparando sem espaços, porque o OCR
   devolve "合 計" / "お 釣 り") e devolve o maior número depois dela na
   mesma linha; se a linha não tiver número, olha a linha seguinte. */
function moneyByKeywords(lines, keywords) {
  for (var i = 0; i < lines.length; i++) {
    var stripped = lines[i].replace(/\s/g, '');
    for (var k = 0; k < keywords.length; k++) {
      var pos = stripped.indexOf(keywords[k]);
      if (pos < 0) continue;
      var nums = numbersInLineFuzzy(stripRates(stripped.slice(pos + keywords[k].length)));
      if (!nums.length) nums = numbersInLineFuzzy(stripRates(lines[i]));
      if (!nums.length && i + 1 < lines.length) nums = numbersInLineFuzzy(stripRates(lines[i + 1]));
      if (nums.length) return Math.max.apply(null, nums);
    }
  }
  return null;
}

var TOTAL_KEYWORDS = ['合計金額', '税込合計', 'お買上計', 'お買い上げ',
  '請求金額', 'お支払金額', 'お支払い金額', '合計'];
var TENDERED_KEYWORDS = ['お預かり金', 'お預かり', 'お預り', '預り金', '預り'];
var CHANGE_KEYWORDS = ['お釣り', 'おつり', '釣銭', '釣り銭'];

/* Linhas "お?り": o recibo imprime お預り (valor entregue) e depois
   お釣り (troco), mas o OCR troca o kanji do meio (お聞り, お約り…).
   Devolve as linhas nesse formato, em ordem, com os valores lidos. */
function ojiriLines(lines) {
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var s = lines[i].replace(/\s/g, '');
    if (/^お.り/.test(s)) out.push({ idx: i, nums: numbersInLineFuzzy(lines[i]) });
  }
  return out;
}

/* Valores candidatos de uma linha de troco: além do número lido, um
   token como "1IUU" pode ser o "¥" colado no valor (¥100 lido como
   1100) — gera também a variante sem o primeiro dígito. */
function changeCandidates(line) {
  var out = numbersInLineFuzzy(line);
  var extra = [];
  for (var i = 0; i < out.length; i++) {
    if (out[i] >= 1000 && out[i] % 1000 !== 0) extra.push(out[i] % 1000);
  }
  for (var j = 0; j < extra.length; j++) {
    if (extra[j] > 0 && out.indexOf(extra[j]) < 0) out.push(extra[j]);
  }
  return out;
}

/* Observações de 小計 no texto inteiro: as passadas repetem a mesma
   linha com ruídos diferentes — agrupa por valor (o mais frequente
   vence) e anota o qualificador: 税抜 em QUALQUER leitura daquele
   valor marca o subtotal como "sem imposto". */
function scanSubtotals(lines) {
  var byVal = {}, order = [];
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    var pos = st.indexOf('小計');
    if (pos < 0) continue;
    var nums = numbersInLineFuzzy(stripRates(st.slice(pos + 2)));
    if (!nums.length) nums = numbersInLineFuzzy(stripRates(lines[i]));
    if (!nums.length && i + 1 < lines.length) nums = numbersInLineFuzzy(stripRates(lines[i + 1]));
    if (!nums.length) continue;
    var v = Math.max.apply(null, nums);
    if (!byVal[v]) { byVal[v] = { value: v, taxExcluded: false, count: 0 }; order.push(v); }
    byVal[v].count++;
    if (st.indexOf('税抜') >= 0) byVal[v].taxExcluded = true;
  }
  var best = null;
  for (var j = 0; j < order.length; j++) {
    if (!best || byVal[order[j]].count > best.count) best = byVal[order[j]];
  }
  return best;
}

/* Observações de 消費税: separa a linha "solta" (a que é SOMADA ao
   小計（税抜）pra formar o total) da linha "（内…）" (que só informa
   quanto de imposto já está incluso num total 税込）.
   v1.7: a linha interna vale também na forma degradada que o OCR do
   aparelho entrega — "(内費科等 8% ¥78)", sem o 消費税 legível (o 消
   some e o 税 vira 科）: 内…等 com % e valor é a linha do imposto. */
function scanTaxes(lines) {
  var loose = [], inner = [];
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    var pos = st.indexOf('消費税');
    var degradedInner = pos < 0 && /^\(?内.*等/.test(st) && st.indexOf('%') >= 0;
    if (pos < 0 && !degradedInner) continue;
    /* Fragmento de linha (ex.: "(内消費税等 8 え" — sobrou o dígito
       da TAXA, sem % nem ¥) não é linha de dinheiro: sem nenhum
       símbolo de valor, o número é ruído, não o imposto. */
    if (st.indexOf('%') < 0 && st.indexOf('¥') < 0 && st.indexOf('￥') < 0 &&
        st.indexOf('\\') < 0 && st.indexOf('円') < 0) continue;
    var nums = numbersInLineFuzzy(stripRates(pos >= 0 ? st.slice(pos + 3) : st));
    if (!nums.length) nums = numbersInLineFuzzy(stripRates(lines[i]));
    /* v1.7: NADA de procurar o valor na linha seguinte — nas
       leituras degradadas, a linha seguinte à do imposto é a do
       合計 destruída ou a do お預り, e os fragmentos dela ("1. 06")
       viravam um "imposto" de ¥1/¥6 que fechava um total errado
       (982 + 1 = 983). Linha de imposto de verdade traz o valor
       nela mesma, em todos os recibos observados. */
    if (!nums.length) continue;
    var v = Math.max.apply(null, nums);
    if (degradedInner || st.indexOf('内消費税') >= 0) inner.push(v); else loose.push(v);
  }
  return { loose: loose, inner: inner };
}

/* Linhas "（税率N%対象 ¥X)": o valor é a base COM imposto daquela
   taxa — em recibo de taxa única, é o próprio 合計 impresso; com
   duas taxas (8%/10%), a soma das bases é o 合計. É evidência
   impressa e rotulada do total, e no aparelho foi a linha que
   sobreviveu quando a do 合計 não foi lida. Devolve os valores
   distintos, em ordem de aparição.
   v1.8: o aparelho leu a base do FamilyMart como "( 8※X 対 象 620)"
   — sem o prefixo 税率 (o "%" virou ※ e sobrou um X): a linha vale
   se trouxer 税率, um "%", OU a taxa (dígito + %/％/※) antes do
   対象. E quando até o 対象 é destruído, a linha curta que COMEÇA
   pela taxa e traz o valor com ¥/\ ("8 % 記 家 \620)") é a mesma
   linha degradada — vale como candidata, com o valor marcado. */
function scanTaishou(lines) {
  var byVal = {}, order = [];
  function push(v) {
    if (v !== null && v >= 100 && !byVal[v]) { byVal[v] = true; order.push(v); }
  }
  for (var i = 0; i < lines.length; i++) {
    var raw = lines[i].replace(/\s/g, '');
    if (raw.indexOf('対象') < 0) continue;
    var pos = raw.indexOf('対象');
    var pre = raw.slice(0, pos);
    if (raw.indexOf('税率') < 0 && raw.indexOf('%') < 0 &&
        !/\d\s*[%％※]/.test(pre)) continue;
    var nums = numbersInLineFuzzy(stripRates(raw.slice(pos + 2)));
    if (!nums.length) nums = numbersInLineFuzzy(stripRates(raw));
    for (var j = 0; j < nums.length; j++) push(nums[j]);
  }
  for (var k = 0; k < lines.length; k++) {
    var st = lines[k].replace(/\s/g, '');
    if (st.indexOf('対象') >= 0) continue;
    if (!/^\(?\d{1,2}\s*[%％※]/.test(st)) continue;
    if (st.length > 16) continue;
    if (/小計|合計|消費税|値引|割引/.test(st)) continue;
    var vm = /[¥\\]\s*([0-9][0-9,.]*)/.exec(st);
    if (!vm) continue;
    push(parseNumToken(vm[1]));
  }
  return order;
}

/* v1.13: o valor aparece impresso numa linha de "計" do papel
   (合計/総合計, mesmo degradada — "総台計"), fora das linhas de
   対象 (que carregam a base, não o total)? A leitura G→6 é local
   a esta checagem: o "G18" da linha do 総合計 é o 618 com a
   primeira casa trocada pelo OCR. */
function totalPrintedOnKeLine(lines, v) {
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    if (st.indexOf('計') < 0 || st.indexOf('対象') >= 0) continue;
    var mapped = st.replace(/[Gg]/g, '6');
    if (numbersInLineFuzzy(mapped).indexOf(v) >= 0) return true;
  }
  return false;
}

/* Todos os números "de dinheiro" do texto (sem taxas), como conjunto
   — usado pra confirmar candidatos: uma soma 小計＋消費税 só é
   aceita de olhos fechados quando o próprio papel traz esse valor
   impresso em outra linha （対象, お預り…). */
function collectAllNumbers(lines) {
  var set = {};
  for (var i = 0; i < lines.length; i++) {
    numbersInLineFuzzy(stripRates(lines[i])).forEach(function (v) { set[v] = true; });
  }
  return set;
}

/* Recompõe um valor "picado" do rodapé térmico: os grupos de dígitos
   depois do rótulo, concatenados em ordem ("1. 06 ら 0" → 1060).
   Só com 2+ grupos e 3–7 dígitos no total — fora disso é chute. */
function digitConcatValue(s) {
  var mapped = String(s).replace(/[OoUu]/g, '0').replace(/[Il]/g, '1');
  var runs = mapped.match(/\d+/g);
  if (!runs || runs.length < 2) return null;
  var joined = runs.join('');
  if (joined.length < 3 || joined.length > 7) return null;
  var v = parseInt(joined, 10);
  return v > 0 ? v : null;
}

/* Candidatos picados das linhas de entregue (預） e troco （釣）:
   o valor depois do kanji do rótulo, com os dígitos concatenados. */
function labelConcatCandidates(lines, tOut, cOut) {
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    var p = st.lastIndexOf('預');
    if (p >= 0) {
      var vt = digitConcatValue(st.slice(p + 1).replace(/^り/, ''));
      if (vt !== null && tOut.indexOf(vt) < 0) tOut.push(vt);
    }
    var q = st.lastIndexOf('釣');
    if (q >= 0) {
      var vc = digitConcatValue(st.slice(q + 1).replace(/^り/, ''));
      if (vc !== null && cOut.indexOf(vc) < 0) cOut.push(vc);
    }
  }
}

/* Evidência forte de um valor pequeno (< ¥100) de entregue/troco:
   a linha tem o rótulo e, depois dele, SÓ o valor (com ¥/円 no
   máximo) — "お釣り ¥45" limpo. Se depois do rótulo tem lixo junto
   ("お預り ーー り 9. ログ 2"), o dígito é fragmento, não dinheiro:
   foi assim que o aparelho salvou "pago ¥9" no FamilyMart (v1.8). */
function strongLabelValue(lines, keywords, v) {
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    for (var k = 0; k < keywords.length; k++) {
      var pos = st.indexOf(keywords[k]);
      if (pos < 0) continue;
      var rest = st.slice(pos + keywords[k].length).replace(/[¥￥\\円]/g, '');
      if (/^\d+$/.test(rest) && parseInt(rest, 10) === v) return true;
    }
  }
  return false;
}

/* v1.9: conta as ocorrências de um valor V no texto, incluindo as
   leituras degradadas equivalentes: o token fuzzy com Z→2 ("Z,900"
   e "%Z.900" são o 2900 — o Z já é corrigido pra 2 nas datas) e o
   fragmento de cauda ",900"/".900" (o dígito da frente destruído:
   a cauda é só CONSISTENTE com a do valor procurado — dígito
   nenhum é inventado, porque o V inteiro vem da aritmética de quem
   chama). cleanMarked conta as ocorrências como token completo
   com ¥ ou \ colado antes: a forma "limpa e marcada" do impresso. */
function countValueOccurrences(lines, v) {
  var count = 0, cleanMarked = 0;
  var tail = v >= 1000 ? ('00' + (v % 1000)).slice(-3) : null;
  for (var i = 0; i < lines.length; i++) {
    var s = String(lines[i]);
    var re = /[0-9ZzOoUuIl][0-9ZzOoUuIl,.]*/g, m;
    while ((m = re.exec(s)) !== null) {
      var tok = m[0];
      if (!/[0-9]/.test(tok) && tok.length < 3) continue;
      var mapped = tok.replace(/[OoUu]/g, '0').replace(/[Il]/g, '1')
        .replace(/[Zz]/g, '2');
      if (parseNumToken(mapped) !== v) continue;
      count++;
      if (/[¥\\]$/.test(s.slice(0, m.index).replace(/\s/g, ''))) cleanMarked++;
    }
    if (tail) {
      var reT = /(^|[^0-9ZzOoUuIl,.])[.,](\d{3})(?!\d)/g, m2;
      while ((m2 = reT.exec(s)) !== null) {
        if (m2[2] === tail) count++;
      }
    }
  }
  return { count: count, cleanMarked: cleanMarked };
}

/* v1.9: valores em linhas com "cara de pago" — o rótulo お預り sai
   destruído de várias formas (お移り, 上頂り…), mas a linha guarda
   um kanji da família 預/頂/移/交 seguido de り, ou a forma お?り
   das linhas de entregue/troco. É o ÚNICO lugar onde um candidato
   a "pago" pode nascer pro fechamento da zona de pagamento: fora
   daí, número redondo solto no texto não é evidência de pagamento. */
function paymentLineValues(lines) {
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    if (!(/[預頂移交]り/.test(st) || /^お.り/.test(st) ||
          st.indexOf('預') >= 0)) continue;
    numbersInLineFuzzy(lines[i]).forEach(function (v) {
      if (out.indexOf(v) < 0) out.push(v);
    });
  }
  return out;
}

/* v1.9: fechamento pela zona de pagamento. Só é chamado quando
   NENHUM caminho achou o total, mas o troco C saiu ancorado (> 0).
   A conta fecha com três evidências impressas ao mesmo tempo:
   (1) um candidato a pago T em linha com cara de pago, redondo
   (múltiplo de ¥100), maior que o troco e — se um entregue já foi
   lido por outro caminho — igual a ele (a regra não contradiz
   leitura ancorada); (2) V = T − C ≥ ¥100 e diferente de qualquer
   imposto lido no texto; (3) V aparece na zona de totais ≥ 2 vezes
   (contando as leituras degradadas equivalentes) ou 1 vez como
   valor limpo marcado com ¥/\. A aritmética só desempata entre
   candidatos PRESENTES no papel — T nunca nasce de soma. Se mais
   de um V distinto fechar, é ambíguo: não chuta (devolve null). */
function paymentZoneClose(lines, change, knownTendered) {
  var taxes = scanTaxes(lines);
  var taxSet = {};
  taxes.loose.concat(taxes.inner).forEach(function (v) { taxSet[v] = true; });
  var cands = paymentLineValues(lines);
  var found = {};
  for (var i = 0; i < cands.length; i++) {
    var t = cands[i];
    if (t <= change || t % 100 !== 0 || t > 100000) continue;
    if (knownTendered !== null && t !== knownTendered) continue;
    var v = t - change;
    if (v < 100 || taxSet[v]) continue;
    var occ = countValueOccurrences(lines, v);
    if (occ.count >= 2 || occ.cleanMarked >= 1) found[v] = t;
  }
  var vs = Object.keys(found);
  if (vs.length !== 1) return null;
  return { amount: +vs[0], tendered: found[vs[0]] };
}

/* v1.11: total por repetição + imposto consistente. Recibo de
   lanchonete quase todo em inglês (caso real do aparelho,
   2026-11-22): TODAS as linhas rotuladas morreram — sem 合計，
   sem 対象， o "¥" virou "\" e o total só sobreviveu repetido nas
   passadas ("5,220" ×4, mais a forma "5.220") ao lado do imposto
   impresso (¥474). Um valor V vira o total quando fecha TRÊS
   evidências do próprio papel ao mesmo tempo: (1) V aparece
   ≥ 3 vezes no texto, contando as leituras degradadas
   equivalentes (countValueOccurrences); (2) o imposto de V —
   floor(V × taxa/(100+taxa)), taxa 10 ou 8 — está impresso numa
   linha com 税 (a conta é a do recibo 税込： ¥5.220 → ¥474);
   (3) V é o ÚNICO valor que fecha (1) e (2) — dois candidatos =
   ambíguo, não chuta. A aritmética não cria valor nenhum: V e o
   imposto estão impressos; ela só confere um contra o outro.
   Preço de item repetido (o hambúrguer de ¥1.980 sai 3×) não
   fecha porque o imposto dele (¥180/¥146) não está no papel. */
function repeatedTaxTotal(lines) {
  var taxSet = {};
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].indexOf('税') < 0) continue;
    numbersInLineFuzzy(stripRates(lines[i])).forEach(function (v) {
      if (v >= 20) taxSet[v] = true;
    });
  }
  if (!Object.keys(taxSet).length) return null;
  var all = collectAllNumbers(lines);
  var found = [];
  for (var k in all) {
    var v = +k;
    if (v < 300 || taxSet[v]) continue;
    var okTax = taxSet[Math.floor(v * 10 / 110)] ||
      taxSet[Math.floor(v * 8 / 108)];
    if (!okTax) continue;
    if (countValueOccurrences(lines, v).count >= 3) found.push(v);
  }
  return found.length === 1 ? found[0] : null;
}

/* v1.16: total reconstruído a partir da cauda — o OCR perde o 1º
   dígito do total ("2,060" sai ",060") e o valor some (< ¥100,
   bloqueado como fragmento). A cauda sozinha não diz o dígito:
   ele vem do imposto impresso. Fecha quando: (1) a mesma cauda
   de 3 dígitos aparece em ≥ 2 linhas rotuladas de dinheiro
   (小計/合計/対象計/お預り/領収金額/現金); (2) exatamente UM
   dígito inicial d (1–9) faz V = d×1000 + cauda ter o imposto
   impresso (floor(V×10/110) ou floor(V×8/108) numa linha de 税);
   (3) V não é um imposto lido. A aritmética só desempata entre
   valores que o papel sustenta — o dígito vem do imposto, não
   do chute. Sem imposto impresso, ou com dois dígitos possíveis,
   não chuta (null). */
function fragmentTaxTotal(lines) {
  var labels = ['合計', '小計', '対象計', 'お預り', '預り', '領収金額', '現金'];
  var tails = {}, order = [];
  for (var i = 0; i < lines.length; i++) {
    var st = lines[i].replace(/\s/g, '');
    var labeled = false;
    for (var k = 0; k < labels.length; k++) {
      if (st.indexOf(labels[k]) >= 0) { labeled = true; break; }
    }
    if (!labeled) continue;
    var re = /(^|[^0-9])[.,](\d{3})(?!\d)/g, m;
    while ((m = re.exec(lines[i])) !== null) {
      var tail = m[2];
      if (!tails[tail]) { tails[tail] = 0; order.push(tail); }
      tails[tail]++;
    }
  }
  var taxSet = {};
  for (var j = 0; j < lines.length; j++) {
    if (lines[j].indexOf('税') < 0) continue;
    numbersInLineFuzzy(stripRates(lines[j])).forEach(function (v) {
      if (v >= 20) taxSet[v] = true;
    });
  }
  if (!Object.keys(taxSet).length) return null;
  var found = [];
  for (var t = 0; t < order.length; t++) {
    var tailStr = order[t];
    if (tails[tailStr] < 2) continue;
    var tailNum = parseInt(tailStr, 10);
    for (var d = 1; d <= 9; d++) {
      var v = d * 1000 + tailNum;
      if (taxSet[v]) continue;
      var okTax = taxSet[Math.floor(v * 10 / 110)] ||
        taxSet[Math.floor(v * 8 / 108)];
      if (!okTax) continue;
      if (found.indexOf(v) < 0) found.push(v);
    }
  }
  return found.length === 1 ? found[0] : null;
}

/* Extrai total, valor entregue (お預かり) e troco (お釣り) do texto.
   tendered/change ficam null quando não aparecem no papel.
   v1.5: total também via 小計 e, em último caso, via um 計 solto;
   tendered/change combinam palavra-chave, linhas お?り e a conta
   tendered − total = troco quando as evidências concordam.
   v1.6: fidelidade ao recibo — o 合計 impresso manda; 小計（税抜）
   nunca é o total (com 消費税 lido, o total é a soma dos dois
   componentes impressos); 小計 税込/sem qualificador já é o total.
   v1.7: sem o imposto lido, a base "（税率N%対象 ¥X)" — impressa e
   rotulada — fecha o total do recibo 税抜 (conferida contra o
   subtotal: tem que excedê-lo por no máximo o imposto de ~10%);
   e 小計（税抜）sozinho NÃO vira mais o total: foi assim que o
   aparelho salvou ¥982 sem imposto na v1.6. Sem evidência do total,
   amount fica null (salva 0, editável) — número errado é pior. */
function extractMoney(rawText) {
  var text = normalizeOcr(rawText);
  var lines = text.split(/\n/);
  var amount = moneyByKeywords(lines, TOTAL_KEYWORDS);
  var sub = null;
  if (amount === null) {
    sub = scanSubtotals(lines);
    if (sub && !sub.taxExcluded) {
      amount = sub.value;
    } else if (sub && sub.taxExcluded) {
      /* 小計（税抜）+ 消費税： o total é a soma dos dois valores
         impressos. Entre os candidatos de imposto, prefere o que
         faz a soma aparecer impressa em outra linha do papel. */
      var taxes = scanTaxes(lines);
      var taxCands = [];
      taxes.loose.concat(taxes.inner).forEach(function (v) {
        if (taxCands.indexOf(v) < 0) taxCands.push(v);
      });
      if (taxCands.length) {
        var allNums = collectAllNumbers(lines);
        var chosenTax = null;
        for (var ti = 0; ti < taxCands.length; ti++) {
          if (allNums[sub.value + taxCands[ti]]) { chosenTax = taxCands[ti]; break; }
        }
        if (chosenTax === null) chosenTax = taxCands[0];
        amount = sub.value + chosenTax;
      } else {
        /* Imposto não lido: a base 対象 (com imposto) fecha o
           total se exceder o subtotal por no máximo ~10% + 1. */
        var tsh0 = scanTaishou(lines);
        if (tsh0.length) {
          var tsum0 = tsh0.reduce(function (s2, v2) { return s2 + v2; }, 0);
          if (tsum0 > sub.value && tsum0 <= Math.round(sub.value * 1.11) + 1) {
            amount = tsum0;
          }
        }
      }
    }
  }
  /* v1.13: guarda do total impossível — um candidato a total MENOR
     que a maior base 対象 impressa não pode ser o total: a base já
     é parte do total (com imposto, é parcela dele; sem imposto, é
     menor que ele). Caso real do aparelho (Starbucks, 2026-11-22):
     a linha do 合計 saiu destruída ("合計 ... ら 7 い") e o
     fragmento "7" virou o total, com a base "(8%対象 ¥573)"
     legível no mesmo papel. Candidato impossível é descartado e
     a cadeia de reservas abaixo roda. */
  if (amount !== null) {
    var tshGuard = scanTaishou(lines);
    if (tshGuard.length && amount < Math.max.apply(null, tshGuard)) {
      amount = null;
    }
  }
  if (amount === null) {
    /* Sem subtotal aproveitável: a soma das bases 対象 é o total
       (taxa única: a própria base; duas taxas: a soma delas). */
    var tsh = scanTaishou(lines);
    /* v1.15: base-fragmento — quando a 1ª casa da base sai lida
       como kanji ("8%対象額 X,129"), a cauda (129) entra como base
       separada e a soma FABRICA um total que não está no papel
       (129 + 4.129 = 4.258, Ito-Yokado 2026-11-23, com o 4.129
       impresso e ancorado no mesmo texto). Se um valor é a cauda
       decimal de outro (129 = 4.129 mod 1000) e a soma NÃO aparece
       impressa numa linha de 計, a cauda é pedaço da base maior e
       sai da soma. Se a soma está impressa, vale a soma (recibo de
       duas taxas de verdade). A aritmética não cria valor: só para
       de somar o que é fragmento do mesmo número. */
    if (tsh.length >= 2) {
      var sumAll = tsh.reduce(function (s0, v0) { return s0 + v0; }, 0);
      if (!totalPrintedOnKeLine(lines, sumAll)) {
        tsh = tsh.filter(function (v) {
          return !tsh.some(function (w) {
            return w > v && w % Math.pow(10, String(v).length) === v;
          });
        });
      }
    }
    if (tsh.length) {
      var tsum = tsh.reduce(function (s3, v3) { return s3 + v3; }, 0);
      if (tsum >= 100 && (!sub || !sub.taxExcluded || tsum > sub.value)) {
        amount = tsum;
        /* v1.13: arbitragem da base SEM imposto — cadeias como a
           Starbucks imprimem a base 対象 sem o imposto ("(8%対象
           ¥573 消費税 ¥45)") e o total é base + imposto. Com UMA
           base só, se o fechamento base+imposto (a 8% ou a 10%)
           aparece impresso numa linha de 計 do papel, é ELE o
           total, não a base. Sem essa confirmação impressa, vale
           a soma das bases (leitura com imposto) — a aritmética
           não cria valor, só desempata entre valores impressos. */
        if (tsh.length === 1) {
          var baseV = tsh[0];
          var closures13 = [baseV + Math.floor(baseV * 8 / 100),
                            baseV + Math.floor(baseV * 10 / 100)];
          var confirmed13 = [];
          for (var ci = 0; ci < closures13.length; ci++) {
            if (closures13[ci] === tsum) continue;
            if (totalPrintedOnKeLine(lines, closures13[ci])) {
              confirmed13.push(closures13[ci]);
            }
          }
          if (confirmed13.length === 1) amount = confirmed13[0];
        }
      }
    }
  }
  if (amount === null) {
    for (var i = 0; i < lines.length; i++) {
      var st = lines[i].replace(/\s/g, '');
      if (st.indexOf('計') < 0 || st.indexOf('対象計') >= 0) continue;
      var ns = numbersInLineFuzzy(lines[i]).filter(function (v) {
        return v >= 100 && v < 50000;
      });
      if (ns.length) { amount = Math.max.apply(null, ns); break; }
    }
  }
  if (amount === null) {
    var maxY = null, m;
    var reY = /¥\s*([0-9][0-9,]*)/g;
    while ((m = reY.exec(text)) !== null) {
      var vy = parseInt(m[1].replace(/,/g, ''), 10);
      if (!isNaN(vy) && (maxY === null || vy > maxY)) maxY = vy;
    }
    amount = maxY;
  }
  if (amount === null) {
    var maxE = null;
    var reE = /([0-9][0-9,]*)\s*円/g;
    while ((m = reE.exec(text)) !== null) {
      var ve = parseInt(m[1].replace(/,/g, ''), 10);
      if (!isNaN(ve) && (maxE === null || ve > maxE)) maxE = ve;
    }
    amount = maxE;
  }

  /* v1.16: total < ¥100 é fragmento, não total — o runOCR já o
     descarta ao salvar, mas aqui ele é descartado ANTES de
     resolver entregue/troco, pra os caminhos de "sem total"
     (fechamento pela zona de pagamento, repetição+imposto e
     reconstrução da cauda) poderem rodar sobre a evidência
     real. Um total legítimo < ¥100 não existe na prática e o
     app nunca o persistiria mesmo. */
  if (amount !== null && amount < 100) amount = null;

  var tenderedKw = moneyByKeywords(lines, TENDERED_KEYWORDS);
  var changeKw = moneyByKeywords(lines, CHANGE_KEYWORDS);
  /* v1.8: guarda anti-lixo — entregue/troco < ¥100 vindo de linha
     com o rótulo destruído é fragmento (o "9" do FamilyMart), não
     dinheiro. Só sobrevive com rótulo+valor limpos na mesma linha. */
  if (tenderedKw !== null && tenderedKw > 0 && tenderedKw < 100 &&
      !strongLabelValue(lines, TENDERED_KEYWORDS, tenderedKw)) tenderedKw = null;
  if (changeKw !== null && changeKw > 0 && changeKw < 100 &&
      !strongLabelValue(lines, CHANGE_KEYWORDS, changeKw)) changeKw = null;
  var ojiri = ojiriLines(lines);
  var concatT = [], concatC = [];
  labelConcatCandidates(lines, concatT, concatC);
  /* v1.7: o valor picado também é recomposto das linhas "お?り"
     quando o kanji do rótulo foi trocado (お上り por お預り — o
     labelConcatCandidates só enxerga 預/釣 legíveis). O candidato
     só é usado como entregue se cobrir o total, então uma linha de
     troco lida no lugar não contamina. */
  var ojiriConcat = [];
  ojiri.forEach(function (o) {
    var st = lines[o.idx].replace(/\s/g, '');
    var v = digitConcatValue(st.slice(3));
    if (v !== null && ojiriConcat.indexOf(v) < 0) ojiriConcat.push(v);
  });

  /* Valor entregue e troco: as linhas お?り das várias passadas se
     misturam (cada passada traz o seu par お預り/お釣り). Com o total
     conhecido, separa pelo valor: candidato a entregue cobre o total;
     candidato a troco é menor que o total. Sem total, vale a ordem do
     papel: a primeira linha お?り é a do entregue. */
  var tendered = null;
  var cCands = [];
  var hasChangeLine = changeKw !== null;
  if (amount !== null) {
    var tPool = [];
    if (tenderedKw !== null && tenderedKw >= amount) tPool.push(tenderedKw);
    ojiri.forEach(function (o) {
      o.nums.forEach(function (v) {
        if (v >= amount) { if (tPool.indexOf(v) < 0) tPool.push(v); }
      });
      changeCandidates(lines[o.idx]).forEach(function (v) {
        if (v > 0 && v < amount && cCands.indexOf(v) < 0) cCands.push(v);
      });
      if (o.nums.length) hasChangeLine = true;
    });
    if (tPool.length) tendered = Math.min.apply(null, tPool);
    concatT.forEach(function (v) {
      if (v >= amount && (tendered === null || v < tendered)) tendered = v;
    });
    ojiriConcat.forEach(function (v) {
      if (v >= amount && (tendered === null || v < tendered)) tendered = v;
    });
    /* v1.8: par redondo — com os rótulos お預り/お釣り destruídos
       (a Saizeriya refeita só leu "{2 3,000 計" na zona de
       pagamento), o entregue pode ser um valor REDONDO (múltiplo de
       ¥100) maior que o total cujo troco (ele − total) TAMBÉM está
       impresso no papel: os dois valores impressos fecham a conta
       um do outro, como a soma 小計+消費税 da v1.6. Sem o par, não
       entra — número solto maior que o total pode ser telefone,
       registro, qualquer coisa. */
    if (tendered === null) {
      var allNumsR = collectAllNumbers(lines);
      var roundCands = [];
      for (var rk in allNumsR) {
        var rv = +rk;
        if (rv > amount && rv <= amount + 10000 && rv % 100 === 0 &&
            allNumsR[rv - amount]) roundCands.push(rv);
      }
      if (roundCands.length) {
        tendered = Math.min.apply(null, roundCands);
        var rDiff = tendered - amount;
        if (rDiff > 0 && cCands.indexOf(rDiff) < 0) cCands.push(rDiff);
        hasChangeLine = true;
      }
    }
    concatC.forEach(function (v) {
      if (v > 0 && v < amount && cCands.indexOf(v) < 0) cCands.push(v);
    });
    if (concatC.length) hasChangeLine = true;
    if (changeKw !== null && changeKw < amount && cCands.indexOf(changeKw) < 0) {
      cCands.push(changeKw);
    }
  } else {
    if (tenderedKw !== null) tendered = tenderedKw;
    else if (ojiri.length && ojiri[0].nums.length) {
      /* Sem total conhecido, só valores plausíveis de entregue
         (≥ ¥100): dígito solto de linha "お?り" não é dinheiro. */
      var bigNums = ojiri[0].nums.filter(function (v) { return v >= 100; });
      if (bigNums.length) tendered = Math.max.apply(null, bigNums);
    }
    if (changeKw !== null) cCands.push(changeKw);
    for (var o = 1; o < ojiri.length; o++) {
      hasChangeLine = true;
      changeCandidates(lines[ojiri[o].idx]).forEach(function (v) {
        if (v > 0 && cCands.indexOf(v) < 0) cCands.push(v);
      });
    }
  }

  /* Troco: pagou EXATO (entregue = total) → troco é 0 por definição,
     não é chute. Se algum candidato bate com tendered − total, ele
     vence; senão, um candidato único é aceito como lido; senão, a
     aritmética vale quando há linha de troco e o resultado é
     plausível (troco menor que o total). */
  var expected = (tendered !== null && amount !== null && tendered >= amount)
    ? tendered - amount : null;
  /* v1.8: candidato de troco < ¥100 só vale se for o troco exato da
     conta (expected) ou tiver rótulo+valor limpos — fragmento solto
     de linha お?り (o "10" de um ¥10.020 destruído) não é troco. */
  cCands = cCands.filter(function (v) {
    return v >= 100 || v === expected ||
      strongLabelValue(lines, CHANGE_KEYWORDS, v);
  });
  var change = null;
  if (expected !== null && expected === 0) change = 0;
  else if (expected !== null && cCands.indexOf(expected) >= 0) change = expected;
  else if (cCands.length === 1) change = cCands[0];
  else if (expected !== null && hasChangeLine && expected < amount && expected <= 5000) change = expected;
  else if (cCands.length) change = cCands[0];

  /* v1.9: sem total por nenhum caminho, mas com o troco ancorado,
     a zona de pagamento pode fechar a conta (paymentZoneClose) —
     foi o caso da Saizeriya no aparelho: 合計 e お預り ilegíveis
     como rótulo, mas o troco ¥100 ancorado na linha "お移り", o
     pago ¥3.000 impresso na linha "頂り" e o ¥2.900 repetido na
     zona de totais (3.000 − 100 = 2.900, os três no papel). */
  if (amount === null && change !== null && change > 0) {
    var pz = paymentZoneClose(lines, change, tendered);
    if (pz) { amount = pz.amount; tendered = pz.tendered; }
  }

  /* v1.11: último recurso — sem total por nenhum caminho rotulado,
     o total pode fechar por repetição + imposto consistente
     (repeatedTaxTotal). Pagamento foi por cartão no caso real,
     então entregue/troco continuam null: nada é inventado. */
  if (amount === null) {
    var rt = repeatedTaxTotal(lines);
    if (rt !== null) amount = rt;
  }

  /* v1.16: reconstrução da cauda pelo imposto (fragmentTaxTotal)
     — o caso da Saizeriya desbotada de 2026-11-23: o total saiu
     ",060" em todas as linhas rotuladas e só o imposto (¥187)
     sobreviveu inteiro. */
  if (amount === null) {
    var ft = fragmentTaxTotal(lines);
    if (ft !== null) amount = ft;
  }

  /* v1.16: reconciliação pelo pagamento — o OCR perde o 1º dígito
     do total ("15,754" sai "5,754") e o valor errado passa em
     todos os caminhos, mas o papel também traz o entregue e o
     troco rotulados, e a conta entregue − troco = total fecha num
     valor IMPRESSO que tem o total atual como cauda decimal exata.
     Corrige só com as três evidências juntas: (1) troco C vem de
     linha rotulada (お釣り/釣銭); (2) entregue T está impresso
     (resolvido ou na linha 現金/お預り); (3) V = T − C está
     impresso no texto e tem o total atual como cauda (a assinatura
     da perda do 1º dígito). Sem as três, nada muda — e se dois
     entregues diferentes fecharem valores diferentes, é ambíguo:
     não chuta. */
  if (amount !== null && amount >= 100 && change !== null && change > 0) {
    var changeAnchored16 = moneyByKeywords(lines, CHANGE_KEYWORDS) === change;
    if (changeAnchored16) {
      var tCands16 = [];
      if (tendered !== null) tCands16.push(tendered);
      var cashKw16 = moneyByKeywords(lines, TENDERED_KEYWORDS.concat(['現金']));
      if (cashKw16 !== null && tCands16.indexOf(cashKw16) < 0) tCands16.push(cashKw16);
      var fixed16 = [], fixedT16 = [];
      for (var ti16 = 0; ti16 < tCands16.length; ti16++) {
        var t16 = tCands16[ti16];
        if (t16 === null || t16 <= change) continue;
        if (countValueOccurrences(lines, t16).count < 1) continue;
        var v16 = t16 - change;
        if (v16 < 100 || v16 === amount) continue;
        if (String(v16).length <= String(amount).length) continue;
        if (String(v16).slice(-String(amount).length) !== String(amount)) continue;
        if (countValueOccurrences(lines, v16).count < 1) continue;
        if (fixed16.indexOf(v16) < 0) { fixed16.push(v16); fixedT16.push(t16); }
      }
      if (fixed16.length === 1) {
        amount = fixed16[0];
        if (tendered === null) tendered = fixedT16[0];
      }
    }
  }

  return { amount: amount, tendered: tendered, change: change };
}

function extractAmount(text) {
  return extractMoney(text).amount;
}

function classifyType(text) {
  var t = String(text || '');
  for (var i = 0; i < CONTA_KEYWORDS.length; i++) {
    if (t.indexOf(CONTA_KEYWORDS[i]) >= 0) return 'conta';
  }
  /* v1.16: papel com cara de recibo (合計/小計/領収/お預り/お釣り/
     消費税/税率/登録番号) é recibo mesmo que traga palavra de
     promoção — "ホールセール" (Costco) contém セール e caía em
     promoção, tirando a compra do gasto do mês; e "割引" aparece
     em rodapé de recibo comum (Ito-Yokado). A checagem de promoção
     só vale pro papel sem cara de recibo. */
  if (/合計|小計|領収|お預|お釣|釣銭|消費税|税率|登録番号/.test(t.replace(/\s/g, ''))) return 'recibo';
  for (var j = 0; j < PROMO_KEYWORDS.length; j++) {
    if (t.indexOf(PROMO_KEYWORDS[j]) >= 0) return 'promocao';
  }
  if (t.indexOf('%') >= 0 || t.indexOf('％') >= 0) {
    /* Recibo de restaurante/supermercado traz "10%対象計" — o "%"
       sozinho não faz dele promoção; só vira promoção se o papel não
       tiver cara de recibo. Os marcadores são testados SEM espaços:
       o OCR do aparelho devolve "小 計" e a v1.6 marcava promoção.
       v1.8: 消費税/税率/登録番号 também são cara de recibo — nas
       passadas de resgate da Saizeriya só o rodapé "軽減税率対象品目"
       sobreviveu, e o texto virava "promocao" sem eles. */
    if (!/合計|小計|領収|お預|お釣|釣銭|消費税|税率|登録番号/.test(t.replace(/\s/g, ''))) return 'promocao';
  }
  return 'recibo';
}

function guessCategory(text) {
  /* O OCR enfia espaços e até dígitos no meio dos nomes ("サイ ゼ リ
     ヤ", "サイ1ゼリヤ") — testa o texto cru, sem espaços, sem
     símbolos e, por fim, só kana/kanji. A prioridade é da DICA (a
     identidade da rede — セブン, サイゼリヤ…) sobre a variante: uma
     palavra genérica ("カフェ") lida no texto cru cheio de ruído não
     pode vencer o nome da rede que só aparece numa variante limpa
     (era o que fazia o Seven virar "Restaurante" no OCR do aparelho). */
  var raw = String(text || '');
  var variants = [raw, raw.replace(/\s/g, ''),
    raw.replace(/[^ぁ-んァ-ヶー一-龯A-Za-z0-9]/g, ''),
    raw.replace(/[^ぁ-んァ-ヶー一-龯]/g, '')];
  for (var i = 0; i < CATEGORY_HINTS.length; i++) {
    for (var v = 0; v < variants.length; v++) {
      if (CATEGORY_HINTS[i][0].test(variants[v])) return CATEGORY_HINTS[i][1];
    }
  }
  return 'Outros';
}

/* Procura o nome de uma rede no texto, tolerante ao ruído do OCR:
   compara o texto sem espaços, a versão sem símbolos e a versão só
   kana/kanji (que apaga até dígito enfiado no meio do nome). */
function chainHit(text, needle) {
  var n1 = String(needle).replace(/\s/g, '');
  if (String(text).replace(/\s/g, '').indexOf(n1) >= 0) return true;
  /* Nome latino (v1.8): o cabeçalho pode trazer "FamilyMart" em
     letras latinas, com a capitalização que o OCR enxergou —
     compara sem caixa nos dois lados. */
  if (/[A-Za-z]/.test(n1)) {
    if (String(text).replace(/\s/g, '').toLowerCase()
        .indexOf(n1.toLowerCase()) >= 0) return true;
  }
  var n2 = n1.replace(/[^ぁ-んァ-ヶー一-龯A-Za-z0-9]/g, '');
  var clean = String(text).replace(/[^ぁ-んァ-ヶー一-龯A-Za-z0-9]/g, '');
  if (n2.length >= 2 && clean.indexOf(n2) >= 0) return true;
  var nK = n1.replace(/[^ぁ-んァ-ヶー一-龯]/g, '');
  var cleanK = String(text).replace(/[^ぁ-んァ-ヶー一-龯]/g, '');
  if (nK.length >= 2 && cleanK.indexOf(nK) >= 0) return true;
  /* Passada difusa (v1.6): o OCR troca kana "vizinhos" (ブ↔フ↔プ,
     レ↔ル) e às vezes engole um kana do nome ("セブンイブン" por
     セブンイレブン). Normaliza os dois lados pro mesmo "esqueleto"
     e aceita também o nome com um kana a menos. Só pra nomes com
     5+ kana no esqueleto — curto demais viraria falso positivo. */
  var skN = kanaSkeleton(n1);
  if (skN.length >= 5) {
    var skT = kanaSkeleton(text);
    if (skT.indexOf(skN) >= 0) return true;
    for (var d = 0; d < skN.length; d++) {
      var cut = skN.slice(0, d) + skN.slice(d + 1);
      if (cut.length >= 4 && skT.indexOf(cut) >= 0) return true;
    }
    /* E o caminho inverso (v1.7): o OCR também ENFIA um kana no
       nome — no aparelho, セブンイレブン saiu "セブンイレルブン"
       (um ル a mais) e a loja não canonizava. Procura o esqueleto
       do nome em janelas do texto com um caractere a mais, apagando
       uma posição por vez. */
    for (var w = 0; w + skN.length + 1 <= skT.length; w++) {
      var win = skT.slice(w, w + skN.length + 1);
      for (var del = 0; del < win.length; del++) {
        if (win.slice(0, del) + win.slice(del + 1) === skN) return true;
      }
    }
  }
  return false;
}

/* "Esqueleto" kana de um texto: só kana/kanji, sem o "ー", com os
   pares que o OCR confunde dobrados pro mesmo sinal (ハ行 com e sem
   dakuten vira ハ行; ル vira レ). Aplicado dos dois lados da
   comparação, então o nome certo continua casando consigo mesmo. */
function kanaSkeleton(s) {
  var t = String(s).replace(/[^ぁ-んァ-ヶー一-龯]/g, '');
  t = t.replace(/[バビブベボパピプペポ]/g, function (c) {
    return 'ハヒフヘホ'[ 'バビブベボパピプペポ'.indexOf(c) % 5 ];
  });
  t = t.replace(/ル/g, 'レ');
  t = t.replace(/ー/g, '');
  return t;
}

/* Redes conhecidas: [trecho procurado no texto sem espaços, nome exibido].
   O recibo costuma trazer o nome fantasia em destaque e a razão social
   (株式会社…) miúda no rodapé — por isso a rede é procurada no texto
   inteiro antes de olhar linha a linha. */
var CHAIN_NAMES = [
  ['セブン-イレブン', 'セブン-イレブン'], ['セブンイレブン', 'セブン-イレブン'],
  ['Seven-Eleven', 'セブン-イレブン'], ['SevenEleven', 'セブン-イレブン'],
  ['ファミリーマート', 'ファミリーマート'], ['ファミマ', 'ファミリーマート'],
  ['FamilyMart', 'ファミリーマート'],
  ['ローソン', 'ローソン'], ['Lawson', 'ローソン'],
  ['ミニストップ', 'ミニストップ'], ['Ministop', 'ミニストップ'],
  ['デイリーヤマザキ', 'デイリーヤマザキ'],
  ['マイバスケット', 'マイバスケット'], ['まいばすけっと', 'マイバスケット'],
  ['業務スーパー', '業務スーパー'], ['コストコ', 'コストコ'],
  ['マルエツ', 'マルエツ'], ['サンワ', 'サンワ'], ['ライフ', 'ライフ'],
  ['イオン', 'イオン'], ['西友', '西友'], ['オーケー', 'オーケー'],
  ['ドン・キホーテ', 'ドン・キホーテ'], ['ドンキホーテ', 'ドン・キホーテ'],
  ['ダイソー', 'ダイソー'], ['セリア', 'セリア'], ['キャンドゥ', 'キャンドゥ'],
  ['スリーコインズ', '3COINS'], ['3COINS', '3COINS'],
  ['ブックオフ', 'ブックオフ'], ['ハードオフ', 'ハードオフ'],
  ['ノジマ', 'ノジマ'], ['ヤマダ電機', 'ヤマダ電機'], ['ケーズデンキ', 'ケーズデンキ'],
  ['マツモトキヨシ', 'マツモトキヨシ'], ['ウエルシア', 'ウエルシア'],
  ['サンドラッグ', 'サンドラッグ'], ['クリエイト', 'クリエイト'],
  ['マクドナルド', 'マクドナルド'], ['モスバーガー', 'モスバーガー'],
  ['シェイクシャック', 'シェイクシャック'], ['Shake Shack', 'シェイクシャック'],
  ['すき家', 'すき家'], ['吉野家', '吉野家'], ['松屋', '松屋'],
  ['ガスト', 'ガスト'], ['サイゼリヤ', 'サイゼリヤ'],
  ['スシロー', 'スシロー'], ['くら寿司', 'くら寿司'],
  ['はま寿司', 'はま寿司'], ['かっぱ寿司', 'かっぱ寿司'],
  ['日高屋', '日高屋'], ['コメダ珈琲', 'コメダ珈琲'],
  ['スターバックス', 'スターバックス'], ['ドトール', 'ドトール'],
  ['タリーズコーヒー', 'タリーズコーヒー'], ['タリーズ', 'タリーズコーヒー'],
  /* v1.15: as duas lojas dos recibos de 2026-11-23 que salvaram
     com nome lixo — o texto do OCR traz o nome (com espaços, que a
     normalização remove), mas a rede não estava no mapa. */
  ['オフハウス', 'オフハウス'], ['OFF HOUSE', 'オフハウス'], ['OFFHOUSE', 'オフハウス'],
  ['イトーヨーカドー', 'イトーヨーカドー'], ['ヨーカドー', 'イトーヨーカドー']
];

/* Linhas que nunca são o nome da loja: cabeçalhos de recibo, telefone,
   endereço postal, datas, linhas só de números e a linha do total. */
function isJunkStoreLine(s) {
  if (/領収書|領収証|レシート|いらっしゃいませ|ありがとう/.test(s)) return true;
  /* v1.16: "売上" (e "売上高") é palavra de documento, não nome
     de loja — no Costco de 2026-11-23 ela virou o "nome" porque o
     cabeçalho COSTCO é gráfico e o rodapé não foi lido. */
  if (/売上/.test(s)) return true;
  /* v1.12: linha com "#" (店舗 # 0005, レシート # 410178) é linha
     de número/terminal, e linha com ¥/\ é linha de dinheiro ou
     item ("SE1 CorOona EXtra \OoOU") — nenhuma das duas é o nome
     da loja. No reteste do recibo da lanchonete (2026-11-22) eram
     essas as linhas que sobravam no topo depois dos descartes da
     v1.11, e uma delas virava o "nome". */
  if (/#/.test(s)) return true;
  if (/[¥￥\\]/.test(s)) return true;
  if (/TEL|電話|〒|郵便|登録番号/.test(s)) return true;
  if (/合計|小計/.test(s)) return true;
  if (/^[0-9¥%.,:：\/\-\s]+$/.test(s)) return true;
  var flat = s.replace(/\s/g, '');
  if (/^\d{4}[\/.-]?\d{1,2}[\/.-]?\d{1,2}/.test(flat)) return true;
  if (/\d{4}年\s*\d{1,2}月\s*\d{1,2}日/.test(s)) return true;
  /* v1.11: linha com hora (13:17) é a linha da data/hora do recibo,
     mesmo com a data destruída pelo OCR ("20267 衝 722( 日 )
     13:17") — nome de loja não tem relógio. */
  if (/\d{1,2}:\d{2}/.test(s)) return true;
  /* v1.11: telefone sem o rótulo TEL ("EL 04.-503-2330"), linha de
     imposto ("(内 費 科 等 8% ¥78)") e código solto sem kana
     ("2Z33U") viraram "nome da loja" nas passadas cruas quando a
     linha certa era descartada — nenhum dos três é nome. */
  if (/0\d{1,4}[-.]\d{1,4}[-.]\d{4}/.test(s) || /\d{9,}/.test(s)) return true;
  if (/消費税|税等|対象|内消費/.test(s)) return true;
  if (/[%％]/.test(s)) return true;
  var flatAll = s.replace(/\s/g, '');
  if (!/[ぁ-んァ-ヶ一-龯]/.test(flatAll) && /\d/.test(flatAll) &&
      /[A-Za-z]/.test(flatAll) && !/\s/.test(s.trim())) return true;
  /* v1.14: fragmento minúsculo com dígito ("6 こつ" — o que sobrou
     do logo do Shake Shack na passada principal, 2026-11-22) não é
     nome de loja: juntando tudo tem ≤4 caracteres, tem dígito e
     nenhuma sequência de 3+ kana/kanji/letras. A guarda de linha
     fragmentada exige 3+ tokens e não pegava o caso de 2 tokens. */
  if (flatAll.length <= 4 && /\d/.test(flatAll) &&
      !/[ぁ-んァ-ヶ一-龯]{3,}/.test(flatAll) && !/[A-Za-z]{3,}/.test(flatAll)) return true;
  return false;
}

/* v1.11: linha fragmentada — o OCR de um nome/logo ilegível
   devolve kanji e kana SOLTOS, separados por espaço ("大 間 。
   呈 由 番 弓 1 4 っ", "ンー 0 考"): todos os tokens têm 1–2
   caracteres. Nome de verdade não vem assim — e rede conhecida
   já casou antes, no chainHit que ignora espaços (um nome com
   kana espaçado de verdade, "サイ ゼリ ヤ", tem a sequência de
   3+ kana ao juntar, e não é marcado). O que não se lê com
   segurança fica em branco, não vira "nome da loja". */
function isFragmentedLine(s) {
  var toks = s.trim().split(/\s+/);
  if (toks.length < 3) return false;
  for (var i = 0; i < toks.length; i++) if (toks[i].length > 2) return false;
  if (toks.length >= 4) return true;
  var flat = s.replace(/\s/g, '');
  return !/[ぁ-んァ-ヶ一-龯]{3,}/.test(flat) && !/[A-Za-z]{3,}/.test(s);
}

/* v1.11: linha de ITEM não é nome da loja — em recibo em inglês,
   a primeira linha "limpa" do topo pode ser um prato do cardápio
   ("Avocado cheeSe burger", sem preço naquela passada). Se a
   mesma linha aparece em outra passada COM preço (≥ ¥100), ela
   é item: nome de loja nunca é vendido no próprio recibo. */
function isPricedItemLine(lines, cand) {
  var c = cand.replace(/\s/g, '').toLowerCase();
  if (c.length < 4) return false;
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].replace(/\s/g, '').toLowerCase();
    if (l.length <= c.length || l.indexOf(c) !== 0) continue;
    var nums = numbersInLineFuzzy(lines[i]);
    for (var j = 0; j < nums.length; j++) if (nums[j] >= 100) return true;
  }
  return false;
}

function extractStore(rawText) {
  var text = normalizeOcr(rawText);
  for (var i = 0; i < CHAIN_NAMES.length; i++) {
    if (chainHit(text, CHAIN_NAMES[i][0])) return CHAIN_NAMES[i][1];
  }
  var lines = text.split(/\n/);
  var legalFallback = '';
  for (var j = 0; j < Math.min(lines.length, 8); j++) {
    var s = lines[j].trim();
    if (s.length < 2 || s.length > 30) continue;
    if (isJunkStoreLine(s)) continue;
    if (isFragmentedLine(s)) continue;
    if (isPricedItemLine(lines, s)) continue;
    if (/株式会社|有限会社|合同会社|（株）|\(株\)/.test(s)) {
      if (!legalFallback) legalFallback = s;
      continue;
    }
    if (/[ぁ-んァ-ヶ一-龯A-Za-z]/.test(s)) return s;
  }
  return legalFallback.slice(0, 60);
}

/* Nome de lugar "canônico" — a chave de agrupamento da aba Lugares:
   sem espaços sobrando nas pontas nem espaços duplos no meio. */
function normalizePlaceName(s) {
  return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
}

/* Telefone japonês no papel (045-XXX-XXXX, 090-XXXX-XXXX, 03-XXXX-XXXX,
   0120-XXX-XXX). Devolve com hífens ou '' se não achar. Só aceita o
   formato com separadores, pra não confundir com valores e datas. */
function extractPhone(rawText) {
  var text = normalizeOcr(rawText);
  var patterns = [
    /0120[- ]\d{3}[- ]\d{3}/,
    /* v1.16: o grupo final pode ter 3 dígitos — o 0570 do Costco
       ("0570-200-800") não casava com \d{4} e caía no caminho
       tolerante, que devolvia outro número. */
    /0\d{1,4}[- ]\d{1,4}[- ]\d{3,4}/
  ];
  for (var i = 0; i < patterns.length; i++) {
    var m = patterns[i].exec(text);
    if (m) {
      var digits = m[0].replace(/[^0-9]/g, '');
      if (digits.length >= 10 && digits.length <= 11) return m[0].replace(/\s/g, '-');
    }
  }
  /* Tolerante (v1.5): separador lido como "." ou espaço no meio do
     grupo e letras trocadas por dígitos (O/U→0) — ex.: "045-503 2 33U".
     Reconstrói o número pelos dígitos, no agrupamento japonês comum. */
  var m2 = /0[0-9OoUu][0-9OoUu .-]{6,}[0-9OoUu]/.exec(text);
  if (m2) {
    var digs = m2[0].replace(/[Oo]/g, '0').replace(/[Uu]/g, '0').replace(/[^0-9]/g, '');
    if (digs.length === 10) {
      if (/^0[36]/.test(digs)) return digs.slice(0, 2) + '-' + digs.slice(2, 6) + '-' + digs.slice(6);
      return digs.slice(0, 3) + '-' + digs.slice(3, 6) + '-' + digs.slice(6);
    }
    if (digs.length === 11) {
      return digs.slice(0, 3) + '-' + digs.slice(3, 7) + '-' + digs.slice(7);
    }
  }
  return '';
}

/* Separa lugar (place) e filial (branch) a partir do texto lido.
   Rede conhecida: place é o nome fantasia da rede; a filial é o que vem
   logo depois do nome na mesma linha (…生麦店) ou uma linha vizinha do
   topo que é só o nome da filial. Fora de rede: place é o nome extraído
   linha a linha, sem filial. `store` continua sendo o texto de
   exibição: place + ' ' + branch. */
function extractPlaceInfo(rawText) {
  var text = normalizeOcr(rawText);
  var lines = text.split(/\n/);
  for (var i = 0; i < CHAIN_NAMES.length; i++) {
    var needle = CHAIN_NAMES[i][0].replace(/\s/g, '');
    if (!chainHit(text, CHAIN_NAMES[i][0])) continue;
    var display = CHAIN_NAMES[i][1];
    var branch = '';
    for (var j = 0; j < lines.length && !branch; j++) {
      var flatLine = lines[j].replace(/\s/g, '');
      var pos = flatLine.indexOf(needle);
      if (pos < 0) continue;
      var suffix = flatLine.slice(pos + needle.length);
      var cut = suffix.indexOf('店');
      if (cut >= 0) {
        var cand = suffix.slice(0, cut + 1);
        if (cand.length >= 2 && cand.length <= 14) branch = cand;
      }
    }
    if (!branch) {
      /* Linha do cabeçalho que é SÓ o nome da filial, terminando em
         店 (ex.: 横浜京急生麦駅前店) — vale mais que um recorte
         parcial da mesma linha. */
      for (var k = 0; k < Math.min(lines.length, 8); k++) {
        var s = lines[k].trim().replace(/\s/g, '');
        if (s.length < 3 || s.length > 14) continue;
        if (!/店$/.test(s)) continue;
        /* Só kana/kanji: linha de cabeçalho de documento (領収証…)
           lida errado pelo OCR não é filial. */
        if (!/^[ぁ-んァ-ヶー一-龯]+店$/.test(s)) continue;
        if (/合計|小計|TEL|電話|領収|請求|頁/.test(s)) continue;
        if (s.indexOf(needle) >= 0) continue;
        branch = s;
        break;
      }
    }
    if (!branch) {
      /* Filial "…駅前" (ex.: 生麦駅前) numa linha do cabeçalho. */
      for (var e = 0; e < Math.min(lines.length, 10) && !branch; e++) {
        var se = lines[e].replace(/\s/g, '');
        var me = /[ぁ-んァ-ヶー一-龯]{1,4}駅前/.exec(se);
        if (me) branch = me[0];
      }
    }
    return {
      place: display,
      branch: branch,
      store: display + (branch ? ' ' + branch : '')
    };
  }
  var store = extractStore(text);
  return { place: normalizePlaceName(store), branch: '', store: store };
}

/* Procura a data na linha do vencimento (期限/お支払い), comum em contas. */
function findDueDate(text) {
  var lines = String(text).split(/\n/);
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].indexOf('期限') >= 0 || lines[i].indexOf('お支払い') >= 0 || lines[i].indexOf('お支払') >= 0) {
      var ds = findAllDates(lines[i]);
      if (ds.length) return ds[ds.length - 1];
    }
  }
  return null;
}

/* Extrai os campos do formulário a partir do texto lido (OCR ou QR). */
function extractFromText(rawText) {
  var text = normalizeOcr(rawText);
  var type = classifyType(text);
  var dates = findAllDates(text);
  var money = extractMoney(text);
  var info = extractPlaceInfo(text);
  var due = null, valid = null;
  if (type === 'conta') due = findDueDate(text) || (dates.length > 1 ? dates[dates.length - 1] : null);
  if (type === 'promocao' && dates.length > 1) valid = dates[dates.length - 1];
  return {
    type: type,
    date: dates.length ? dates[0] : todayISO(),
    time: extractReceiptTime(text),
    store: info.store,
    place: info.place,
    branch: info.branch,
    phone: extractPhone(text),
    amount: money.amount,
    tendered: money.tendered,
    change: money.change,
    category: guessCategory(text),
    dueDate: due,
    validUntil: valid
  };
}

/* ============ Hora impressa no recibo + trava de duplicado (v1.20) ============
   A hora que vale é a IMPRESSA NO PAPEL (a hora da compra, lida pelo
   OCR ou pela IA) — nunca photoAt (quando a foto foi tirada) nem
   createdAt (quando o item foi salvo): fotografar o mesmo recibo
   dias depois muda os horários do app, mas a hora impressa é a
   mesma, e é ela que identifica o recibo. Se a leitura não trouxer
   a hora impressa, o campo fica vazio e a chave de duplicidade
   trabalha sem ela. NUNCA inventar hora. */

/* Extrai a hora impressa (HH:MM) do texto lido. Conservadora:
   1º a hora na MESMA linha da data (o formato dos recibos térmicos:
   "2026年11月20日 14:32", "2026/11/20(木) 14:32"); 2º a hora em
   estilo japonês "14時32分" em qualquer linha; 3º a hora na linha
   logo abaixo da data. Hora válida: 0–23h, 0–59min. Sem hora
   legível com segurança → null. Função pura, testável. */
function extractReceiptTime(rawText) {
  var text = normalizeOcr(rawText);
  function valid(h, m) { return h >= 0 && h <= 23 && m >= 0 && m <= 59; }
  function colonTime(s) {
    var m = /(\d{1,2}):(\d{2})(?::\d{2})?\b/.exec(s);
    if (!m) return null;
    return valid(+m[1], +m[2]) ? pad2(+m[1]) + ':' + pad2(+m[2]) : null;
  }
  function jpTime(s) {
    var m = /(\d{1,2})時(\d{1,2})分/.exec(s);
    if (!m) return null;
    return valid(+m[1], +m[2]) ? pad2(+m[1]) + ':' + pad2(+m[2]) : null;
  }
  var dateRe = /(\d{4}\s*年|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|令和)/;
  var lines = text.split(/\n/);
  var i, t;
  for (i = 0; i < lines.length; i++) {
    if (!dateRe.test(lines[i])) continue;
    t = colonTime(lines[i]) || jpTime(lines[i]);
    if (t) return t;
  }
  t = jpTime(text);
  if (t) return t;
  for (i = 0; i + 1 < lines.length; i++) {
    if (!dateRe.test(lines[i])) continue;
    t = colonTime(lines[i + 1]);
    if (t) return t;
  }
  return null;
}

/* Nome da loja pra COMPARAÇÃO: caixa insensível, espaços (inclusive
   os de largura cheia que o OCR enfia) colapsados, pontas aparadas. */
function normalizeStoreKey(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
}

/* Chave de duplicidade: data + valor + loja normalizada — e a hora
   impressa desempata QUANDO OS DOIS LADOS TÊM HORA (horas diferentes
   = compras diferentes, não trava; um lado sem hora = a chave de 3
   campos decide). Sem data, sem valor (> 0) ou sem loja, não há
   chave confiável: devolve null (nada de travar lançamento vazio).
   `excludeId` tira o próprio item da comparação (releitura/edição
   nunca se autoacusa). Devolve o item existente que casou, ou null.
   Função pura, testável. */
function findDuplicateReceipt(list, cand, excludeId) {
  if (!cand || !cand.date || !(Number(cand.amount) > 0)) return null;
  var cs = normalizeStoreKey(cand.store);
  /* v1.33: loja NÃO é mais exigida nem precisa bater igual — a IA
     leu o mesmo recibo com nome de loja diferente e duplicou 3
     lançamentos (2026-12-13). Data + valor iguais já avisam
     "parece duplicado"; quem decide é ele (salvar mesmo assim). */
  var ct = typeof cand.time === 'string' ? cand.time : '';
  for (var i = 0; i < (list || []).length; i++) {
    var it = list[i];
    if (!it || (excludeId && it.id === excludeId)) continue;
    if (it.date !== cand.date) continue;
    if ((Number(it.amount) || 0) !== (Number(cand.amount) || 0)) continue;
    /* loja diferente NÃO libera: data+valor iguais = suspeito */
    var tt = typeof it.time === 'string' ? it.time : '';
    if (ct && tt && ct !== tt) continue;
    return it;
  }
  return null;
}

/* ============ Data da foto (photoAt) ============
   `date` é a data IMPRESSA no recibo — é ela que vale pra totais,
   histórico e Lugares. `photoAt` é outra coisa: o dia em que a foto
   foi tirada/importada, guardado separado pra conferência. */

/* ms → 'YYYY-MM-DD' (data local). */
function isoFromMs(ms) {
  var d = new Date(ms);
  if (isNaN(d.getTime())) return todayISO();
  return toISODate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/* Lê a data de captura do EXIF de um JPEG (bytes crus do arquivo).
   Parser mínimo: segmentos JPEG → APP1 "Exif" → TIFF (II ou MM) →
   ExifIFD (ponteiro 0x8769) → DateTimeOriginal (0x9003); sem ele,
   vale o DateTime do IFD0 (0x0132). TEM que ler do arquivo original:
   o canvas do downscale apaga o EXIF. Devolve 'YYYY-MM-DD' ou null. */
function parseExifDate(bytes) {
  if (!bytes || bytes.length < 4) return null;
  if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  var pos = 2;
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xFF) return null;
    var marker = bytes[pos + 1];
    if (marker === 0xDA || marker === 0xD9) return null;
    var len = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (len < 2) return null;
    if (marker === 0xE1 && pos + 10 <= bytes.length &&
        bytes[pos + 4] === 0x45 && bytes[pos + 5] === 0x78 &&
        bytes[pos + 6] === 0x69 && bytes[pos + 7] === 0x66 &&
        bytes[pos + 8] === 0 && bytes[pos + 9] === 0) {
      return exifDateFromTiff(bytes, pos + 10);
    }
    pos += 2 + len;
  }
  return null;
}

function exifDateFromTiff(b, t0) {
  if (t0 + 8 > b.length) return null;
  var little = b[t0] === 0x49 && b[t0 + 1] === 0x49;
  var big = b[t0] === 0x4D && b[t0 + 1] === 0x4D;
  if (!little && !big) return null;
  function u16(o) {
    return little ? (b[o] | (b[o + 1] << 8)) : ((b[o] << 8) | b[o + 1]);
  }
  function u32(o) {
    return little
      ? ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0)
      : (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
  }
  if (u16(t0 + 2) !== 42) return null;
  function readIfd(off) {
    var entries = {};
    if (off < t0 || off + 2 > b.length) return entries;
    var n = u16(off), i, e;
    for (i = 0; i < n; i++) {
      e = off + 2 + i * 12;
      if (e + 12 > b.length) break;
      entries[u16(e)] = { type: u16(e + 2), count: u32(e + 4), valOff: e + 8, raw: u32(e + 8) };
    }
    return entries;
  }
  function asciiOf(ent) {
    if (!ent || ent.type !== 2 || !ent.count) return null;
    var start = ent.count <= 4 ? ent.valOff : t0 + ent.raw;
    if (start < 0 || start >= b.length) return null;
    var s = '';
    for (var i = 0; i < ent.count && start + i < b.length; i++) {
      var c = b[start + i];
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
  function toISODateStr(s) {
    if (!s) return null;
    var m = /(\d{4}):(\d{2}):(\d{2})/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return toISODate(y, mo, d);
  }
  var ifd0 = readIfd(t0 + u32(t0 + 4));
  var ptr = ifd0[0x8769];
  if (ptr) {
    var dto = toISODateStr(asciiOf(readIfd(t0 + ptr.raw)[0x9003]));
    if (dto) return dto;
  }
  return toISODateStr(asciiOf(ifd0[0x0132]));
}

/* Prioridade da data da foto: EXIF → lastModified do arquivo → agora. */
function resolvePhotoAt(exifISO, lastModified, nowMs) {
  if (exifISO) return exifISO;
  if (lastModified) return isoFromMs(lastModified);
  return isoFromMs(nowMs || Date.now());
}

/* Lê o EXIF do arquivo escolhido (antes de qualquer canvas) e
   resolve o photoAt; qualquer falha cai pro lastModified/agora. */
function readPhotoAt(file, cb) {
  var finish = function (exifISO) {
    cb(resolvePhotoAt(exifISO, file && file.lastModified, Date.now()));
  };
  if (!file || typeof file.arrayBuffer !== 'function') { finish(null); return; }
  file.arrayBuffer().then(function (buf) {
    var iso = null;
    try { iso = parseExifDate(new Uint8Array(buf)); } catch (e) { iso = null; }
    finish(iso);
  }, function () { finish(null); });
}

/* ============ Armazenamento ============
   v1.21: os itens vivem no IndexedDB (banco 'recibos-jp-db',
   store 'kv', chave 'items') — cota muito maior que a do
   localStorage e o lugar certo pra guardar fotos. As chaves
   pequenas de configuração (link/chave da ponte) continuam no
   localStorage. bootStorage() decide a fonte na abertura:
   1. Se o IndexedDB já tem os itens, é ele quem manda.
   2. Se não tem e existe 'rec-items' no localStorage, MIGRA:
      grava no IndexedDB, relê e confere (contagem, soma dos
      valores e tamanho das fotos); só com tudo batendo é que a
      chave antiga é apagada e a migração é marcada.
   3. Sem IndexedDB, ou com a migração não conferida, o app segue
      no localStorage como até a v1.20 (fallback honesto — nada
      é apagado sem conferência).
   TODA gravação passa por saveItems: em série (saveChain) e,
   se falhar, o aviso fixo #saveWarn aparece — nunca mais a
   falha silenciosa que fazia o app "não segurar" os dados. */
var IDB_NAME = 'recibos-jp-db';
var IDB_STORE = 'kv';
var IDB_ITEMS_KEY = 'items';
var LS_MIGRATED_KEY = 'rec-idb-migrated';
var storageMode = 'idb'; /* 'idb' | 'ls' — decidido no bootStorage */
var storageBootPromise = null;
var idbDbPromise = null;
var saveChain = Promise.resolve();
var saveFailed = false;

function idbFactory() {
  try {
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    if (typeof indexedDB !== 'undefined') return indexedDB;
  } catch (e) { /* ambiente sem IndexedDB */ }
  return null;
}
function idbOpen() {
  if (idbDbPromise) return idbDbPromise;
  var factory = idbFactory();
  if (!factory) { idbDbPromise = Promise.resolve(null); return idbDbPromise; }
  idbDbPromise = new Promise(function (resolve) {
    var req;
    try { req = factory.open(IDB_NAME, 1); } catch (e) { resolve(null); return; }
    req.onupgradeneeded = function () {
      var db = req.result;
      if (db && db.objectStoreNames && !db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = function () { resolve(req.result || null); };
    req.onerror = function () { resolve(null); };
    req.onblocked = function () { resolve(null); };
  });
  return idbDbPromise;
}
function idbGet(key) {
  return idbOpen().then(function (db) {
    if (!db) return null;
    return new Promise(function (resolve) {
      var out = null;
      var tx;
      try { tx = db.transaction(IDB_STORE, 'readonly'); }
      catch (e) { resolve(null); return; }
      var rq = tx.objectStore(IDB_STORE).get(key);
      rq.onsuccess = function () { out = rq.result === undefined ? null : rq.result; };
      rq.onerror = function () { out = null; };
      tx.oncomplete = function () { resolve(out); };
      tx.onerror = function () { resolve(null); };
      tx.onabort = function () { resolve(null); };
    });
  });
}
function idbPut(key, value) {
  return idbOpen().then(function (db) {
    if (!db) throw new Error('IndexedDB indisponível');
    return new Promise(function (resolve, reject) {
      var tx;
      try { tx = db.transaction(IDB_STORE, 'readwrite'); }
      catch (e) { reject(e); return; }
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('falha ao gravar no IndexedDB')); };
      tx.onabort = function () { reject(tx.error || new Error('gravação interrompida')); };
    });
  });
}

/* Leitura/gravação no formato antigo (localStorage) — usada pelo
   fallback e como fonte da migração. lsLoadItems devolve null
   quando não há nada (ou está ilegível); lsSaveItems pode lançar
   (cota cheia) e quem chama trata. */
function lsLoadItems() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : null;
  } catch (e) { return null; }
}
function lsSaveItems(arr) {
  localStorage.setItem(LS_KEY, JSON.stringify(arr));
}

/* Impressão digital simples pra conferência da migração: o que
   foi gravado tem que reler idêntico nestas três medidas. */
function itemsDigest(arr) {
  var sum = 0, photoChars = 0;
  (arr || []).forEach(function (it) {
    if (!it) return;
    sum += Math.max(0, parseInt(it.amount, 10) || 0);
    if (typeof it.photo === 'string') photoChars += it.photo.length;
  });
  return { count: (arr || []).length, sum: sum, photoChars: photoChars };
}

/* ============ Lápides de exclusão (tombstones, v1.28) ============
   A correção do defeito real de 2026-12-02: a puxada era união
   por id e nunca removia — excluir num aparelho não sumia no
   outro, e uma subida do aparelho atrasado podia RESSUSCITAR o
   item na nuvem. Desenho: cada exclusão deixa uma lápide
   {id, at}; o envelope da nuvem carrega a lista em `deleted`
   (a ponte guarda o JSON opaco — não precisa mudar); e TODA
   junção obedece à ordem: (1) une as lápides, (2) remove os
   itens lapidados, (3) junta os itens recebidos filtrando os
   lapidados. Lápide vence presença de item — é isso que impede
   a ressurreição por backup velho ou nuvem atrasada, nos dois
   sentidos da corrida. O `at` NÃO decide correção (a união é
   por id); serve só ao teto. Teto de 1.000 lápides mais
   recentes, sem poda por idade (D6: poda reabriria a porta da
   ressurreição via backup muito antigo).
   Persistência: ao lado dos itens — chave 'deleted' no
   IndexedDB, 'rec-deleted' no fallback localStorage. Não é
   config de aparelho: é dado, e sobrevive igual aos itens. */
var IDB_DELETED_KEY = 'deleted';
var LS_DELETED_KEY = 'rec-deleted';
var TOMBSTONE_CAP = 1000;
var tombstones = [];
function sanitizeTombstones(raw) {
  if (!Array.isArray(raw)) return [];
  var byId = {};
  raw.forEach(function (t) {
    if (!t || typeof t !== 'object' || !t.id) return;
    var id = String(t.id);
    var at = Number(t.at) || 0;
    if (!byId[id] || at > byId[id].at) byId[id] = { id: id, at: at };
  });
  var out = Object.keys(byId).map(function (k) { return byId[k]; });
  out.sort(function (a, b) { return b.at - a.at; });
  return out.slice(0, TOMBSTONE_CAP);
}
function lsLoadDeleted() {
  try {
    var arr = JSON.parse(localStorage.getItem(LS_DELETED_KEY) || 'null');
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function loadTombstones() {
  if (storageMode === 'idb') {
    return idbGet(IDB_DELETED_KEY).then(function (v) {
      tombstones = sanitizeTombstones(v);
      /* Aparelho que já estava no IndexedDB mas sem a chave das
         lápides (pré-v1.28) pode tê-las no localStorage: herda. */
      if (!tombstones.length) tombstones = sanitizeTombstones(lsLoadDeleted());
    });
  }
  tombstones = sanitizeTombstones(lsLoadDeleted());
  return Promise.resolve();
}
/* União por id; em conflito vale o `at` maior. Devolve true se
   a lista mudou. */
function mergeTombstones(incoming) {
  var before = tombstones.map(function (t) { return t.id + '@' + t.at; }).join('|');
  tombstones = sanitizeTombstones(tombstones.concat(Array.isArray(incoming) ? incoming : []));
  var after = tombstones.map(function (t) { return t.id + '@' + t.at; }).join('|');
  return before !== after;
}
function addTombstone(id) {
  if (!id) return;
  mergeTombstones([{ id: String(id), at: Date.now() }]);
}
function isTombstoned(id) {
  for (var i = 0; i < tombstones.length; i++) if (tombstones[i].id === id) return true;
  return false;
}
function getTombstones() { return tombstones; }
/* Impressão digital do estado sincronizável (itens + lápides) —
   usada pela subida pra saber se o que subiu é o estado atual. */
function stateDigest() {
  var d = itemsDigest(items);
  var ids = tombstones.map(function (t) { return t.id; }).sort().join(',');
  var fut = (typeof futuroDigest === 'function') ? futuroDigest() : '';
  return d.count + '/' + d.sum + '/' + d.photoChars + '/' + ids + '/' + fut;
}

function bootStorage() {
  if (storageBootPromise) return storageBootPromise;
  storageBootPromise = idbGet(IDB_ITEMS_KEY).then(function (fromIdb) {
    if (Array.isArray(fromIdb)) {
      storageMode = 'idb';
      return fromIdb;
    }
    var fromLs = lsLoadItems();
    if (!fromLs) {
      /* Nada guardado em lugar nenhum: app novo. As gravações
         futuras vão pro IndexedDB (ou pro localStorage, se o
         aparelho não tiver IndexedDB). */
      storageMode = idbFactory() ? 'idb' : 'ls';
      return [];
    }
    if (!idbFactory()) { storageMode = 'ls'; return fromLs; }
    /* Migração localStorage → IndexedDB, com conferência. */
    var clean = fromLs.map(sanitizeItem).filter(Boolean);
    var before = itemsDigest(clean);
    return idbPut(IDB_ITEMS_KEY, clean).then(function () {
      return idbGet(IDB_ITEMS_KEY);
    }).then(function (back) {
      var after = itemsDigest(Array.isArray(back) ? back : []);
      var ok = Array.isArray(back) && after.count === before.count &&
        after.sum === before.sum && after.photoChars === before.photoChars;
      if (!ok) { storageMode = 'ls'; return fromLs; } /* nada apagado */
      try { localStorage.removeItem(LS_KEY); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
      try { localStorage.setItem(LS_MIGRATED_KEY, '1'); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
      storageMode = 'idb';
      return clean;
    }, function () {
      storageMode = 'ls'; /* gravação falhou: nada apagado */
      return fromLs;
    });
  }).then(function (loadedItems) {
    /* v1.28: as lápides de exclusão carregam junto, da mesma
       fonte que os itens acabaram de vir. */
    return loadTombstones().then(function () { return loadedItems; });
  });
  return storageBootPromise;
}

/* Único caminho de gravação dos itens. No IndexedDB as
   escritas são serializadas (saveChain) e a promessa devolvida
   nunca rejeita — falha vira saveFailed + aviso visível
   (#saveWarn), com o botão "Tentar de novo" regravando o estado
   atual. No fallback localStorage a gravação é síncrona, como
   até a v1.20, com a mesma regra: falhou, avisou. */
/* v1.33.2: assinatura barata por item (sem a foto inteira) pra
   detectar o que mudou numa gravação local e carimbar updatedAt. */
var lastItemSigs = {};
function itemSig(it) {
  if (!it) return '';
  var copy = {};
  Object.keys(it).forEach(function (k) {
    if (k !== 'photo' && k !== 'updatedAt') copy[k] = it[k];
  });
  return JSON.stringify(copy) + '|' + (typeof it.photo === 'string' ? it.photo.length : 0);
}
function refreshItemSigs(arr) {
  lastItemSigs = {};
  (arr || items || []).forEach(function (it) { if (it && it.id) lastItemSigs[it.id] = itemSig(it); });
}
function stampChangedItems(target) {
  var now = Date.now();
  (target || []).forEach(function (it) {
    if (!it || !it.id) return;
    if (lastItemSigs[it.id] !== itemSig(it)) it.updatedAt = now;
  });
  refreshItemSigs(target);
}
function saveItems(arr) {
  var target = arr || items;
  /* v1.33.2: gravação local carimba o que mudou; aplicar a nuvem
     só atualiza as assinaturas (o carimbo que veio é o que vale). */
  if (autoSyncApplyingRemote) refreshItemSigs(target);
  else stampChangedItems(target);
  /* v1.23: toda gravação agenda a subida automática (a função se
     protege sozinha: sem ponte, antes do sync de abertura ou
     enquanto aplica a nuvem, ela não faz nada). */
  scheduleAutoSync();
  /* v1.25: gravação LOCAL de verdade marca a pendência persistente
     de subida — é ela que garante o backup mesmo se a tentativa da
     hora morrer no meio. Gravação aplicando a nuvem não marca:
     aquele conteúdo já está na nuvem. */
  if (!autoSyncApplyingRemote) markDriveDirty();
  if (storageMode !== 'idb') {
    try {
      lsSaveItems(target);
      /* v1.28: as lápides gravam na mesma gravação dos itens. */
      try { localStorage.setItem(LS_DELETED_KEY, JSON.stringify(tombstones)); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
      if (saveFailed) { saveFailed = false; hideSaveWarn(); }
    } catch (e) {
      saveFailed = true;
      showSaveWarn();
    }
    return saveChain;
  }
  function write() {
    /* v1.28: itens e lápides na mesma escrita serializada. */
    return idbPut(IDB_ITEMS_KEY, target).then(function () {
      return idbPut(IDB_DELETED_KEY, tombstones);
    });
  }
  var run = saveChain.then(write, write);
  saveChain = run.then(function () {
    if (saveFailed) { saveFailed = false; hideSaveWarn(); }
  }, function () {
    saveFailed = true;
    showSaveWarn();
  });
  return saveChain;
}

/* Aviso fixo de falha de gravação (v1.21). O elemento existe no
   HTML; com HTML antigo em cache, ele é criado aqui — mesmo
   padrão do rodapé de versão. */
function saveWarnEl() {
  if (typeof document === 'undefined' || !document.getElementById) return null;
  var el = document.getElementById('saveWarn');
  if (el) return el;
  if (!document.createElement || !document.querySelector) return null;
  var main = document.querySelector('main');
  if (!main) return null;
  el = document.createElement('div');
  el.id = 'saveWarn';
  el.className = 'notice save-warn hidden';
  var span = document.createElement('span');
  span.textContent = '⚠️ Não foi possível salvar no aparelho — toque em "Tentar de novo".';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost';
  btn.id = 'saveWarnRetry';
  btn.textContent = 'Tentar de novo';
  el.appendChild(span);
  el.appendChild(btn);
  main.insertBefore(el, main.firstChild);
  bindSaveWarn(el);
  return el;
}
function bindSaveWarn(box) {
  var el = box || saveWarnEl();
  if (!el || el.__saveWarnBound || !el.querySelector) return;
  var btn = el.querySelector('#saveWarnRetry');
  if (!btn) return;
  el.__saveWarnBound = true;
  btn.onclick = function () { saveItems(items); };
}
function showSaveWarn() {
  var el = saveWarnEl();
  if (el) el.classList.remove('hidden');
}
function hideSaveWarn() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  var el = document.getElementById('saveWarn');
  if (el) el.classList.add('hidden');
}

/* v1.35.8: linhas completas do recibo (base Compras/Supermercado).
   Aditivo e retrocompatível: item antigo sem lines continua válido;
   campo não lido com segurança fica null/'' — nunca inventado. */
function numOrNull_(v){var n=Number(v);return (v!==null&&v!==undefined&&v!==''&&isFinite(n)&&n>=0)?Math.round(n):null;}
function sanitizeLines(raw){
  if(!Array.isArray(raw)) return [];
  return raw.slice(0,200).map(function(l){
    if(!l||typeof l!=='object') return null;
    var nameJp=String(l.nameJp||l.nome_jp||l.nome||l.name||'').trim().slice(0,160);
    var namePt=String(l.namePt||l.nome_pt||'').trim().slice(0,160);
    if(!nameJp&&!namePt) return null;
    var qty=Number(l.qty!=null?l.qty:(l.quantidade!=null?l.quantidade:null));
    var tax=Number(l.taxRate!=null?l.taxRate:(l.imposto_aliquota!=null?l.imposto_aliquota:null));
    return {nameJp:nameJp,namePt:namePt,
      qty:(isFinite(qty)&&qty>0)?qty:null,
      unitPrice:numOrNull_(l.unitPrice!=null?l.unitPrice:l.preco_unitario),
      lineTotal:numOrNull_(l.lineTotal!=null?l.lineTotal:(l.total_linha!=null?l.total_linha:l.preco)),
      discount:numOrNull_(l.discount!=null?l.discount:l.desconto),
      taxRate:(tax===8||tax===10)?tax:null,
      jan:String(l.jan||l.codigo||'').replace(/[^0-9]/g,'').slice(0,14),
      expiry:(typeof (l.expiry||l.validade)==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(l.expiry||l.validade))?(l.expiry||l.validade):null,
      warranty:String(l.warranty||l.garantia||'').trim().slice(0,120)};
  }).filter(Boolean);
}
function linesToText(lines){
  return sanitizeLines(lines).map(function(l){
    return [l.nameJp||l.namePt,l.qty==null?'':l.qty,l.unitPrice==null?'':l.unitPrice,l.lineTotal==null?'':l.lineTotal].join(' | ');
  }).join('\n');
}
function parseLinesText(text,previous){
  var prev=sanitizeLines(previous);
  return String(text||'').split('\n').map(function(row,i){
    var p=row.split('|').map(function(s){return s.trim();});
    if(!p[0]) return null;
    var old=prev[i]||{};
    return sanitizeLines([{nameJp:p[0],namePt:old.namePt||'',qty:p[1]?Number(p[1]):null,
      unitPrice:p[2]?Number(String(p[2]).replace(/[^0-9]/g,'')):null,
      lineTotal:p[3]?Number(String(p[3]).replace(/[^0-9]/g,'')):null,
      discount:old.discount,taxRate:old.taxRate,jan:old.jan,expiry:old.expiry,warranty:old.warranty}])[0];
  }).filter(Boolean);
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  var type = TYPES[raw.type] ? raw.type : 'recibo';
  var store = String(raw.store || '');
  var createdAt = raw.createdAt || Date.now();
  /* Migração v1.4: item antigo sem `place` herda o nome da loja
     (normalizado) — nenhum dado se perde. */
  var place = normalizePlaceName(
    typeof raw.place === 'string' && raw.place ? raw.place : store);
  var phoneDigits = String(raw.phone || '').replace(/[^0-9]/g, '');
  return {
    id: String(raw.id),
    type: type,
    date: typeof raw.date === 'string' ? raw.date : todayISO(),
    /* v1.20: hora IMPRESSA no recibo ('HH:MM'), lida pelo OCR/IA.
       Item antigo ou leitura sem hora fica '' — nunca photoAt nem
       createdAt (horários do app não identificam o recibo). */
    time: (typeof raw.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time))
      ? raw.time : '',
    store: store,
    place: place,
    branch: normalizePlaceName(raw.branch || ''),
    phone: phoneDigits.length >= 10 && phoneDigits.length <= 11
      ? String(raw.phone || '').replace(/\s/g, '-')
      : '',
    amount: Math.max(0, parseInt(raw.amount, 10) || 0),
    tendered: Math.max(0, parseInt(raw.tendered, 10) || 0),
    change: Math.max(0, parseInt(raw.change, 10) || 0),
    category: CATEGORIES.indexOf(raw.category) >= 0 ? raw.category : 'Outros',
    dueDate: raw.dueDate || null,
    validUntil: raw.validUntil || null,
    paid: !!raw.paid,
    note: String(raw.note || ''),
    link: String(raw.link || ''),
    photo: typeof raw.photo === 'string' && raw.photo.indexOf('data:image') === 0 ? raw.photo : null,
    /* Migração v1.6: item antigo sem `photoAt` herda o dia do
       `createdAt` — a melhor aproximação do dia da foto. */
    photoAt: (typeof raw.photoAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.photoAt))
      ? raw.photoAt : isoFromMs(createdAt),
    /* v1.7: o texto bruto do OCR que gerou o item (passadas
       combinadas, até ~6.000 caracteres). É diagnóstico — não entra
       em nenhum cálculo — e viaja no backup pra qualquer falha
       futura ser investigável sem simular o aparelho. Item antigo
       ou vindo de QR/formulário fica ''. */
    ocrText: typeof raw.ocrText === 'string' ? raw.ocrText.slice(0, 6000) : '',
    /* v1.28: carimbo de origem — em que aparelho/pessoa o item
       nasceu (ex.: "Reges · iPhone", ou "Muse" quando o
       lançamento veio pela ponte). A lista branca só PRESERVA;
       quem carimba é a criação local (deviceName). Item antigo
       fica '' e não mostra etiqueta nenhuma (D1). */
    origin: typeof raw.origin === 'string' ? raw.origin.slice(0, 60) : '',
    /* v1.29: a rota da transferência — de onde o dinheiro saiu
       e pra onde foi, nas contas DELE (ex.: "Yucho" → "Wise").
       Só tem valor quando type === 'transferencia'; nos outros
       tipos fica ''. É o que a Salro Central lê no backup pra
       enxergar a movimentação entre contas. */
    fromAccount: typeof raw.fromAccount === 'string' ? raw.fromAccount.trim().slice(0, 60) : '',
    toAccount: typeof raw.toAccount === 'string' ? raw.toAccount.trim().slice(0, 60) : '',
    /* v1.34-dev (Futuro): vínculo vencimento->gasto, anti-duplicidade */
    futuroVencimentoId: typeof raw.futuroVencimentoId === 'string' ? raw.futuroVencimentoId.slice(0, 120) : '',
    lines: sanitizeLines(raw.lines),
    subtotal: numOrNull_(raw.subtotal),
    tax8: numOrNull_(raw.tax8),
    tax10: numOrNull_(raw.tax10),
    discountTotal: numOrNull_(raw.discountTotal),
    pointsEarned: numOrNull_(raw.pointsEarned),
    pointsUsed: numOrNull_(raw.pointsUsed),
    paymentMethod: String(raw.paymentMethod || '').trim().slice(0, 60),
    createdAt: createdAt,
    /* v1.33.2: carimbo da última alteração LOCAL do item — é ele
       que decide a junção (mais novo vence; cópia velha da nuvem
       nunca sobrescreve edição mais nova). Item antigo herda o
       createdAt. Quem carimba é o saveItems ao detectar mudança. */
    updatedAt: Number(raw.updatedAt) || createdAt
  };
}
/* v1.29: a rota da transferência como texto — "Yucho → Wise".
   Faltando um lado, vale o que houver; sem nada, o nome do tipo. */
function transferRoute(it) {
  var de = String((it && it.fromAccount) || '').trim();
  var pra = String((it && it.toAccount) || '').trim();
  if (de && pra) return de + ' → ' + pra;
  return de || pra || 'Transferência';
}
/* v1.30: as contas dele como botões (chips) nos campos De/Pra da
   transferência — tocar num chip preenche o campo; digitar outro
   nome continua valendo (o campo é texto livre, como sempre).
   Nome idêntico sempre é o que deixa a Central cruzar a
   transferência com a ponte depois. A mesma lista vale pros
   dois campos. Com guarda, como no resto do formulário: HTML
   antigo em cache não tem as caixas de chips e nada quebra. */
/* v1.32: entra o "Dinheiro vivo" (espécie) — saque é Yucho →
   Dinheiro vivo, depósito é o caminho inverso; faltava a opção
   (feedback dele, 2026-12-10). Vai por último pra não mexer na
   ordem dos chips que ele já conhece. */
var ACCOUNT_CHIPS = ['Yucho', 'Wise', 'Nomad', 'Nubank', 'Rakuten', 'Dinheiro vivo'];
var ACCOUNT_CHIP_FIELDS = [['chipsFrom', 'fFrom'], ['chipsTo', 'fTo']];
function syncAccountChips() {
  ACCOUNT_CHIP_FIELDS.forEach(function (pair) {
    var box = $(pair[0]); if (!box) return;
    var inp = $(pair[1]);
    var val = inp ? inp.value.trim() : '';
    box.querySelectorAll('button[data-account]').forEach(function (b) {
      b.classList.toggle('on', !!val && b.getAttribute('data-account') === val);
    });
  });
}
function bindAccountChips() {
  ACCOUNT_CHIP_FIELDS.forEach(function (pair) {
    var box = $(pair[0]); if (!box) return;
    var inp = $(pair[1]); if (!inp) return;
    box.querySelectorAll('button[data-account]').forEach(function (b) {
      b.onclick = function () {
        inp.value = b.getAttribute('data-account');
        syncAccountChips();
      };
    });
    inp.addEventListener('input', syncAccountChips);
  });
}
/* ============ Portas por intenção no Adicionar (v1.32) ============
   Feedback dele (2026-12-10): a Transferência estava escondida
   dentro do caminho "sem foto" — "qualquer um erraria". A tela
   Adicionar organizava pelo MÉTODO (com foto / sem foto); a
   pessoa pensa pela INTENÇÃO. Agora, ao tocar no ＋, as portas
   aparecem de cara (🧾 Recibo · 📄 Conta · 🔁 Transferência ·
   🏷️ Promoção) e a foto vira opção DENTRO de cada porta.
   Os fluxos de foto/IA/QR são os mesmos de sempre (mesmos ids,
   mesma leitura, tipo detectado pela leitura e editável na
   revisão); o que a porta manda é o lançamento manual, que abre
   o formulário já no tipo escolhido. Com guarda: HTML antigo em
   cache não tem as portas e o Adicionar segue como antes. */
var ADD_DOOR_HINTS = {
  recibo: 'Compra do dia a dia: fotografe o recibo e o app lê pra você.',
  conta: 'Conta com vencimento (água, luz, gás, aluguel…): fotografe o boleto ou lance na mão.',
  transferencia: 'Dinheiro entre as suas contas (ex.: saque Yucho → Dinheiro vivo): não é gasto, fica fora dos totais.',
  promocao: 'Panfleto ou oferta com validade: fotografe pra não perder o prazo.'
};
var ADD_DOOR_MANUAL = {
  recibo: '✍️ Lançar recibo sem foto',
  conta: '✍️ Lançar conta sem foto',
  transferencia: '✍️ Lançar transferência sem foto',
  promocao: '✍️ Lançar promoção sem foto'
};
var addDoor = 'recibo';
function selectAddDoor(t) {
  if (!ADD_DOOR_HINTS[t]) t = 'recibo';
  addDoor = t;
  var box = $('addDoors');
  if (box) {
    box.querySelectorAll('button[data-door]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-door') === t);
    });
  }
  var hint = $('addDoorHint');
  if (hint) hint.textContent = ADD_DOOR_HINTS[t];
  var manual = $('btnManual');
  if (manual) manual.textContent = ADD_DOOR_MANUAL[t];
}
function bindAddDoors() {
  var box = $('addDoors');
  if (!box) return;
  box.querySelectorAll('button[data-door]').forEach(function (b) {
    b.onclick = function () { selectAddDoor(b.getAttribute('data-door')); };
  });
  selectAddDoor(addDoor);
}
/* ============ Origem, modo de uso e ficha (v1.28) ============
   Configurações DESTE aparelho: vivem no localStorage (prefixo
   rec-), nunca entram no backup/envelope — como o link/chave da
   nuvem. O que viaja é só o carimbo já gravado em cada item. */
function deviceName() {
  try { return String(localStorage.getItem('rec-deviceName') || '').trim().slice(0, 60); }
  catch (e) { return ''; }
}
/* Modo de uso: 'familia' (padrão, comportamento de sempre) ou
   'individual' (filtro de leitura por aparelho). Sem a chave,
   vale família — a resolução da primeira abertura mora no init. */
function appMode() {
  try { return localStorage.getItem('rec-mode') === 'individual' ? 'individual' : 'familia'; }
  catch (e) { return 'familia'; }
}
/* O filtro ÚNICO do modo individual (D2): item sem origin (a
   base antiga, de antes da identificação) aparece nos dois
   modos; com origin, só aparece no aparelho de mesmo nome.
   Início, Histórico, Custos e Lugares leem por aqui — nada de
   filtrar na mão em cada tela, senão os totais divergem.
   Backup e exportações NÃO usam o filtro (D8: levam tudo). */
function visibleItems() {
  if (appMode() !== 'individual') return items;
  var me = deviceName();
  return items.filter(function (it) {
    return !it.origin || (me !== '' && it.origin === me);
  });
}
/* Ficha completa (D3/D4): uma por aparelho, só neste aparelho
   (rec-profile) — dado pessoal sensível não viaja na nuvem. */
var PROFILE_FIELDS = ['name', 'zip', 'pref', 'city', 'district', 'street', 'building', 'phone', 'email'];
function loadProfile() {
  try {
    var raw = JSON.parse(localStorage.getItem('rec-profile') || 'null');
    var p = {};
    PROFILE_FIELDS.forEach(function (f) { p[f] = raw && typeof raw[f] === 'string' ? raw[f] : ''; });
    return p;
  } catch (e) {
    var p2 = {};
    PROFILE_FIELDS.forEach(function (f) { p2[f] = ''; });
    return p2;
  }
}
function saveProfile(p) {
  var clean = {};
  PROFILE_FIELDS.forEach(function (f) { clean[f] = String((p && p[f]) || '').trim(); });
  try { localStorage.setItem('rec-profile', JSON.stringify(clean)); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  return clean;
}
/* Endereço completo na ordem japonesa: 〒CEP província+cidade+
   bairro+rua/número prédio/apto — pronto pra colar em formulário. */
function profileAddress(p) {
  var prof = p || loadProfile();
  var main = [prof.pref, prof.city, prof.district, prof.street]
    .filter(function (s) { return s && String(s).trim(); }).join('');
  var out = (prof.zip ? '〒' + prof.zip + ' ' : '') + main +
    (prof.building ? (main ? ' ' : '') + prof.building : '');
  return out.trim();
}
/* Cópia com um toque (o mesmo mecanismo do Salro Link: clipboard
   moderno com fallback pro Safari antigo). */
function copyTextGeneric(text, okMsg) {
  if (!text) { toast('Nada pra copiar aqui.'); return; }
  var done = function () { toast(okMsg || 'Copiado ✔'); };
  var fallback = function () {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); }
    catch (e) { toast('Não consegui copiar. Tente de novo.'); }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else fallback();
}

function mergeImport(existing, incoming, opts) {
  var byId = {};
  existing.forEach(function (it) { byId[it.id] = it; });
  var added = 0, updated = 0;
  incoming.forEach(function (raw) {
    var it = sanitizeItem(raw);
    if (!it) return;
    var local = byId[it.id];
    if (!local) { added++; byId[it.id] = it; return; }
    /* v1.33.2: o MAIS NOVO vence (updatedAt). Cópia mais velha —
       nuvem atrasada, backup antigo — nunca sobrescreve a edição
       mais nova deste aparelho. Empate: na junção automática com
       pendência local, o local vence (protectLocalOnTie); na
       importação manual confirmada, vale a cópia de fora, como
       sempre. Foto local nunca é apagada por cópia sem foto. */
    var inAt = Number(it.updatedAt) || 0;
    var localAt = Number(local.updatedAt) || Number(local.createdAt) || 0;
    if (inAt < localAt) return;
    if (inAt === localAt && opts && opts.protectLocalOnTie) return;
    if (!it.photo && local.photo) it.photo = local.photo;
    updated++;
    byId[it.id] = it;
  });
  return {
    items: Object.keys(byId).map(function (k) { return byId[k]; }),
    added: added, updated: updated
  };
}

/* ============ Lugares: agrupamento (funções puras) ============ */
/* Junta os recibos por lugar (place): quantas visitas, quanto somou,
   primeira/última visita, categoria mais frequente do lugar, telefone
   (o primeiro que aparecer num recibo) e a quebra por filial — a
   filial '' representa recibos sem filial identificada. yearFilter é
   'todos' ou um ano '2026'. Ordena por visitas, depois por total. */
function groupPlaces(list, yearFilter) {
  var map = {};
  (list || []).forEach(function (it) {
    if (!it || it.type !== 'recibo') return;
    var place = normalizePlaceName(it.place || it.store || '');
    if (!place) return;
    if (yearFilter && yearFilter !== 'todos' &&
        String(it.date || '').slice(0, 4) !== String(yearFilter)) return;
    var g = map[place];
    if (!g) {
      g = map[place] = {
        place: place, visits: 0, total: 0, avg: 0,
        firstDate: '', lastDate: '', category: 'Outros',
        phone: '', cats: {}, branches: {}, items: []
      };
    }
    g.visits++;
    g.total += Math.max(0, parseInt(it.amount, 10) || 0);
    if (!g.firstDate || it.date < g.firstDate) g.firstDate = it.date;
    if (!g.lastDate || it.date > g.lastDate) g.lastDate = it.date;
    var cat = it.category || 'Outros';
    g.cats[cat] = (g.cats[cat] || 0) + 1;
    var br = normalizePlaceName(it.branch || '');
    var b = g.branches[br];
    if (!b) b = g.branches[br] = { branch: br, visits: 0, total: 0 };
    b.visits++;
    b.total += Math.max(0, parseInt(it.amount, 10) || 0);
    if (!g.phone && it.phone) g.phone = it.phone;
    g.items.push(it);
  });
  var out = Object.keys(map).map(function (k) {
    var g = map[k];
    var best = 'Outros', bestN = -1;
    Object.keys(g.cats).forEach(function (c) {
      if (g.cats[c] > bestN) { bestN = g.cats[c]; best = c; }
    });
    g.category = best;
    g.avg = g.visits ? Math.round(g.total / g.visits) : 0;
    g.branchList = Object.keys(g.branches).map(function (bk) { return g.branches[bk]; })
      .sort(function (a, b) { return b.visits - a.visits || b.total - a.total; });
    g.items.sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt;
    });
    return g;
  });
  out.sort(function (a, b) { return b.visits - a.visits || b.total - a.total; });
  return out;
}

/* Anos que têm pelo menos um recibo com lugar, do mais novo pro mais velho. */
function placeYears(list) {
  var seen = {};
  (list || []).forEach(function (it) {
    if (!it || it.type !== 'recibo') return;
    if (!normalizePlaceName(it.place || it.store || '')) return;
    var y = String(it.date || '').slice(0, 4);
    if (/^\d{4}$/.test(y)) seen[y] = true;
  });
  return Object.keys(seen).sort().reverse();
}

/* ============ Estado e DOM ============ */
var items = [];
var viewMonth = null; // {y, m} m = 0..11
var editingId = null;
var pendingPhoto = null;
var pendingPhotoAt = null; // data da foto do arquivo em leitura (EXIF)
/* v1.22: true quando a próxima foto vem do "✨ Adicionar com IA" —
   ela vai direto pra IA, sem passar pelo OCR do aparelho. */
var aiAddMode = false;
var pendingLink = '';
/* v1.20: leitura que a trava de duplicado desviou pra revisão (foto
   → OCR → casou com item existente): guarda photoAt/ocrText/telefone/
   lugar da leitura original pra, se ele salvar mesmo assim, o item
   nascer completo. Qualquer outra abertura de revisão zera isto. */
var pendingExtracted = null;
/* v1.20: liberação da trava de duplicado ("Não é o mesmo recibo —
   salvar mesmo assim"). Vale só pro formulário aberto; qualquer
   edição nos campos-chave ou nova abertura de revisão zera isto. */
var dupOverride = false;
var currentDetailId = null;
var placesYear = 'todos'; // filtro da aba Lugares
var currentPlace = ''; // lugar aberto no detalhe de lugar
var placeReturn = 'places'; // de onde o detalhe de lugar foi aberto
var detailReturn = 'history'; // de onde o detalhe do item foi aberto
var filters = { type: 'todos', category: 'todas', search: '' };
var placesReturnView = 'home'; /* Lugares é janelinha: volta pra onde abriu */
var pulseHomeTotal = false; /* recompensa simples ao salvar (2026-12-20) */

/* Total do período na mesma régua do Início (recibos pela data
   do recibo + contas pelo vencimento; período = mês do
   calendário ou ciclo configurado) — pro retorno ao salvar. */
function monthTotalForKey(key) {
  return visibleItems().filter(function (it) {
    return (it.type === 'recibo' && periodKeyOf(it.date) === key) ||
           (it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === key);
  }).reduce(function (sum, it) { return sum + (it.amount || 0); }, 0);
}
function savedFeedbackText(data, updated) {
  var key = periodKeyOf(data.type === 'conta' ? (data.dueDate || data.date) : data.date);
  var total = monthTotalForKey(key);
  var pct = (typeof formatarPorcento === 'function' && data.amount > 0)
    ? formatarPorcento(data.amount, total) : null;
  if (cycleCloseDay()) {
    return (updated ? 'Item atualizado ✔' : 'Salvo ✔') +
      ' Total do período ' + periodRangeLabel(+key.slice(0, 4), +key.slice(5, 7) - 1) +
      ': ' + fmtYen(total) +
      (pct ? ' · este lançamento é ' + pct + ' do período' : '');
  }
  var mes = MONTH_NAMES[+key.slice(5, 7) - 1];
  return (updated ? 'Item atualizado ✔' : 'Salvo ✔') +
    ' Total de ' + mes + ': ' + fmtYen(total) +
    (pct ? ' · este lançamento é ' + pct + ' do mês' : '');
}
function dueRemainingText() {
  var due = visibleItems().filter(function (it) { return it.type === 'conta' && !it.paid; });
  if (!due.length) return 'Nenhuma conta a vencer 🎉';
  var soma = due.reduce(function (sum, it) { return sum + (it.amount || 0); }, 0);
  return 'Faltam ' + due.length + (due.length === 1 ? ' conta' : ' contas') +
    ' a vencer · ' + fmtYen(soma);
}

/* Caixa de decisão (v1.34-dev4, estudo 2026-12-20): a conta
   vencida/vencendo vira pergunta curta — "Já pagou?" — com 2
   botões grandes: ✔ Já paguei / 🔔 Lembrar amanhã.
   "Lembrar amanhã" NÃO muda vencimento, NÃO apaga nada e NÃO
   sincroniza: é só um adiamento da pergunta neste aparelho
   (rec-decision-snooze-v1, mesmo padrão do dia do ciclo). A
   conta continua em Contas a vencer, com o ✔ Paga de sempre.
   "Já paguei" usa a MESMA gravação do ✔ Paga (saveItems: carimbo
   + pendência de subida), então o sync segue intacto. */
function decisionSnoozeUntil(id) {
  try {
    var m = JSON.parse(localStorage.getItem('rec-decision-snooze-v1') || '{}');
    return (m && m[id]) || '';
  } catch (e) { return ''; }
}
function snoozeDecision(id) {
  var d = new Date(); d.setDate(d.getDate() + 1);
  var amanha = toISODate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  try {
    var m = JSON.parse(localStorage.getItem('rec-decision-snooze-v1') || '{}');
    if (!m || typeof m !== 'object') m = {};
    m[id] = amanha;
    localStorage.setItem('rec-decision-snooze-v1', JSON.stringify(m));
  } catch (e) {/* dado guardado inválido: segue com o padrão seguro */}
  return amanha;
}
/* % das contas do período de hoje já pagas (contagem, não ¥):
   é a % que sobe quando a pessoa responde "Já paguei". Período
   = mês do calendário ou ciclo configurado, mesma régua dos
   totais. Sem conta no período, pct null = nenhuma % inventada. */
function contasPagasPeriodo() {
  var key = periodKeyOf(todayISO());
  var contas = visibleItems().filter(function (it) {
    return it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === key;
  });
  var pagas = contas.filter(function (it) { return it.paid; }).length;
  return {
    pagas: pagas, total: contas.length,
    pct: contas.length ? Math.round(pagas / contas.length * 100) : null,
    rotulo: cycleCloseDay() ? 'do período' : 'do mês'
  };
}
function decisionProgressHtml(prog, pctAntes) {
  if (!prog || prog.pct == null) return '';
  var sobe = (pctAntes != null && pctAntes !== prog.pct)
    ? ' class="sobe" style="--de:' + pctAntes + '%;width:' + prog.pct + '%"'
    : ' style="width:' + prog.pct + '%"';
  return '<div class="decision-progress" aria-hidden="true"><div' + sobe + '></div></div>' +
    '<p class="decision-sub">Contas ' + prog.rotulo + ' pagas: <strong>' + prog.pct +
    '%</strong> (' + prog.pagas + ' de ' + prog.total + ')</p>';
}

function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
var toastTimer = null;
function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  clearTimeout(toastActionTimer);
  toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 3200);
}
/* v1.30: toast com botão de ação — hoje é o Desfazer do salvar/
   excluir. Fica mais tempo na tela (6s) pra dar tempo de tocar;
   um toast comum novo substitui e o botão some junto. */
var toastActionTimer = null;
function toastAction(msg, btnLabel, onAction) {
  var t = $('toast');
  t.textContent = '';
  var span = document.createElement('span');
  span.textContent = msg;
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toast-action';
  btn.textContent = btnLabel;
  btn.onclick = function () {
    clearTimeout(toastActionTimer);
    t.classList.add('hidden');
    if (onAction) onAction();
  };
  t.appendChild(span);
  t.appendChild(btn);
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  clearTimeout(toastActionTimer);
  toastActionTimer = setTimeout(function () { t.classList.add('hidden'); }, 6000);
}
/* v1.30: foto do estado (itens + lápides) pra o Desfazer — o
   padrão snapshot do Salário V6.2. Restaurar regrava tudo pela
   mesma porta de sempre (saveItems grava itens e lápides na
   mesma escrita), então o desfazer também sobe pra nuvem e
   chega no outro aparelho como qualquer gravação. */
function snapshotState() {
  return {
    items: JSON.parse(JSON.stringify(items)),
    tombstones: JSON.parse(JSON.stringify(tombstones)),
    futuro: (typeof futuro !== 'undefined') ? JSON.parse(JSON.stringify(futuro)) : null
  };
}
function restoreState(snap) {
  if (!snap) return;
  items = snap.items;
  tombstones = snap.tombstones;
  if (snap.futuro && typeof futuro !== 'undefined') { futuro = snap.futuro; if (typeof futuroSave==='function') futuroSave(); }
  saveItems(items);
}
function showView(name) {
  ['home', 'add', 'review', 'history', 'detail', 'backup', 'places', 'place', 'costs', 'config', 'firstrun', 'futuro', 'futuro-form', 'futuro-detalhe'].forEach(function (v) {
    $('view-' + v).classList.toggle('hidden', v !== name);
  });
  /* Redistribuição 2026-12-20: 5 abas (Lugares virou janelinha
     no Início/Histórico — acende a aba de onde foi aberta). */
  var placesOrigin = (name === 'places' || name === 'place' ||
    (name === 'detail' && detailReturn === 'place')) ? placesReturnView : null;
  $('tabHome').classList.toggle('on', name === 'home' || placesOrigin === 'home' ||
    (name === 'detail' && detailReturn === 'home'));
  $('tabAdd').classList.toggle('on', name === 'add' || name === 'review');
  $('tabHistory').classList.toggle('on',
    name === 'history' || placesOrigin === 'history' ||
    (name === 'detail' && detailReturn !== 'place' && detailReturn !== 'costs' && detailReturn !== 'home'));
  $('tabCosts').classList.toggle('on',
    name === 'costs' || (name === 'detail' && detailReturn === 'costs'));
  var tabFuturoEl = $('tabFuturo');
  if (tabFuturoEl) tabFuturoEl.classList.toggle('on', name.indexOf('futuro') === 0);
  window.scrollTo(0, 0);
}

var MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function monthLabel(y, m) { return MONTH_NAMES[m] + ' de ' + y; }
function monthKey(y, m) { return y + '-' + pad2(m + 1); }
/* Nome do período na tela: "dezembro de 2026" e, com ciclo
   configurado, embaixo menor o intervalo somado ("26 nov –
   25 dez") — a pessoa vê exatamente o que está somando. */
function setPeriodLabel(el, y, m) {
  if (!el) return;
  if (!cycleCloseDay()) { el.textContent = monthLabel(y, m); return; }
  el.innerHTML = esc(monthLabel(y, m)) +
    '<span class="period-range">' + esc(periodRangeLabel(y, m)) + '</span>';
}

/* ============ Início (painel) ============ */
function renderHome() {
  var key = monthKey(viewMonth.y, viewMonth.m);
  var vis = visibleItems(); /* v1.28: filtro do modo (família × individual) */
  setPeriodLabel($('monthLabel'), viewMonth.y, viewMonth.m);
  var comCiclo = !!cycleCloseDay();
  var cycleWarnEl = $('cycleWarn');
  if (cycleWarnEl) cycleWarnEl.classList.toggle('hidden', comCiclo);
  var mtlEl = $('monthTotalLabel');
  if (mtlEl) mtlEl.textContent = comCiclo ? 'Total do período' : 'Total do mês';
  var hbDistLbl = $('hbDistLabel');
  if (hbDistLbl) hbDistLbl.textContent = comCiclo ? 'Distribuição do período ›' : 'Distribuição do mês ›';
  var distTitleEl = $('distTitle');
  if (distTitleEl) distTitleEl.textContent = comCiclo ? '📊 Distribuição do período' : '📊 Distribuição do mês';
  var hbMonthsLbl = $('hbMonthsLabel');
  if (hbMonthsLbl) hbMonthsLbl.textContent = comCiclo ? 'Gasto por período ›' : 'Gasto por mês ›';
  var monthsTitleEl = $('monthsTitle');
  if (monthsTitleEl) monthsTitleEl.textContent = comCiclo ? '🗓️ Gasto por período' : '🗓️ Gasto por mês';

  var monthReceipts = vis.filter(function (it) {
    return it.type === 'recibo' && periodKeyOf(it.date) === key;
  });
  var gastos = monthReceipts.reduce(function (s, it) { return s + it.amount; }, 0);
  /* v1.20 (pedido dele, 2026-11-28): "Tem que somar as despesas.
     Não somente os gastos." Despesas do mês = CONTAS pelo
     VENCIMENTO (dueDate; sem vencimento, a data do lançamento),
     pagas ou não — a mesma regra que a Salro Central usa pro
     "saiu" do mês. O total principal vira gastos + despesas, com o
     desdobramento VISÍVEL no cartão (nada de trocar o número em
     silêncio). Mês sem contas: sem desdobramento, total = gastos,
     como era antes. Categoria e ticket médio continuam só de
     recibos — categoria é coisa de gasto. */
  var monthBills = vis.filter(function (it) {
    return it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === key;
  });
  var despesas = monthBills.reduce(function (s, it) { return s + it.amount; }, 0);
  var total = gastos + despesas;

  /* --- KPIs do mês --- */
  /* v1.24: cor do dinheiro — o total do mês é dinheiro SAINDO
     (gastos + despesas), então ele e o desdobramento ganham o
     vermelho de saída (kind 'out'), como na Salro Central. */
  var mtEl = $('monthTotal');
  mtEl.textContent = fmtYen(total);
  mtEl.className = 'total-value ' + moneyClass(total, 'out') + (pulseHomeTotal ? ' pulse' : '');
  pulseHomeTotal = false;
  var mbEl = $('monthBreakdown');
  if (mbEl) {
    if (total > 0) {
      /* v1.33.1: mesmo padrão dos sub-cards de Custos — grade
         de 2 colunas iguais, ícone em cima, rótulo e valor
         embaixo (antes eram duas linhas soltas). */
      mbEl.innerHTML =
        '<button type="button" class="split-box" data-breakdown="recibo"><span class="split-icon">🧾</span><span class="split-label">Gastos (recibos) ›</span><span class="split-value ' + moneyClass(gastos, 'out') + '">' + fmtYen(gastos) + '</span>' + ((typeof formatarPorcento==='function' && formatarPorcento(gastos,total)) ? '<span class="split-pct">' + formatarPorcento(gastos,total) + ' do total</span>' : '') + '</button>' +
        '<button type="button" class="split-box" data-breakdown="conta"><span class="split-icon">📄</span><span class="split-label">Despesas (contas) ›</span><span class="split-value ' + moneyClass(despesas, 'out') + '">' + fmtYen(despesas) + '</span>' + ((typeof formatarPorcento==='function' && formatarPorcento(despesas,total)) ? '<span class="split-pct">' + formatarPorcento(despesas,total) + ' do total</span>' : '') + '</button>';
      mbEl.className = 'split2';
    } else {
      mbEl.innerHTML = '';
      mbEl.className = 'hidden';
    }
  }
  $('kpiReceipts').textContent = String(monthReceipts.length);
  var monthPlaces = groupPlaces(monthReceipts, 'todos');
  $('kpiPlaces').textContent = String(monthPlaces.length);
  $('kpiAvg').textContent = monthReceipts.length
    ? fmtYen(Math.round(gastos / monthReceipts.length)) : '¥0';
  /* v1.33: tendência do total vs mês anterior — seta + cor juntas
     (gastou menos = ↓ verde; gastou mais = ↑ vermelho). */
  var trendEl = $('monthTrend');
  if (trendEl) {
    var pd = new Date(viewMonth.y, viewMonth.m - 1, 1);
    var pk = monthKey(pd.getFullYear(), pd.getMonth());
    var prevTotal = vis.filter(function (it) {
      return (it.type === 'recibo' && periodKeyOf(it.date) === pk) ||
             (it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === pk);
    }).reduce(function (sum, it) { return sum + it.amount; }, 0);
    if (prevTotal > 0 && total !== prevTotal) {
      var down = total < prevTotal;
      var trendPct = (typeof formatarPorcento === 'function')
        ? formatarPorcento(Math.abs(total - prevTotal), prevTotal) : null;
      trendEl.innerHTML = '<span class="trend ' + (down ? 'trend-down' : 'trend-up') + '">' +
        (down ? '↓' : '↑') + ' ' + fmtYen(Math.abs(total - prevTotal)) +
        (trendPct ? ' (' + trendPct + ')' : '') +
        (down ? ' a menos' : ' a mais') +
        (comCiclo ? ' que o período anterior' : ' que o mês anterior') + '</span>';
      trendEl.classList.remove('hidden');
    } else { trendEl.innerHTML = ''; trendEl.classList.add('hidden'); }
  }



  /* --- Gráfico 1: distribuição do mês, SOMADA (toca numa
     categoria de gasto → histórico filtrado) ---
     v1.20 (adição 2, corrigida por ele: "Mas não em linha.
     Somados."): NADA de lista de itens na tela inicial — cada
     grupo aparece com o seu TOTAL somado. Os gastos por categoria
     (como sempre) + as DESPESAS como grupo(s) somado(s) no mesmo
     cartão: conta com categoria própria agrupa nela; sem
     categoria (ou 'Outros'), cai no grupo "Contas". As barras de
     despesa têm cor própria e o marcador 📄. Gastos + despesas
     aqui fecham com o total desdobrado do cartão principal. O
     Histórico continua sendo o lugar dos itens individuais. */
  var byCat = {};
  monthReceipts.forEach(function (it) { byCat[it.category] = (byCat[it.category] || 0) + it.amount; });
  var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
  var byBill = {};
  monthBills.forEach(function (it) {
    var g = (it.category && it.category !== 'Outros') ? it.category : 'Contas';
    byBill[g] = (byBill[g] || 0) + it.amount;
  });
  var billGroups = Object.keys(byBill).sort(function (a, b) { return byBill[b] - byBill[a]; });
  var maxCat = Math.max(cats.length ? byCat[cats[0]] : 0, billGroups.length ? byBill[billGroups[0]] : 0);
  var gasBars = cats.map(function (c) {
    var pct = maxCat > 0 ? Math.round(byCat[c] / maxCat * 100) : 0;
    var pctCat = (typeof formatarPorcento === 'function') ? formatarPorcento(byCat[c], total) : null;
    return '<button type="button" class="barbtn" data-cat="' + esc(c) + '">' +
      '<div class="catbar-top"><span>' + esc(c) + '</span>' +
      '<strong>' + fmtYen(byCat[c]) + (pctCat ? ' <span class="pct">' + pctCat + (comCiclo ? ' do período' : ' do mês') + '</span>' : '') + '</strong></div>' +
      '<div class="catbar-track"><div class="catbar-fill" style="width:' + pct + '%"></div></div></button>';
  }).join('');
  var billBars = billGroups.map(function (g) {
    var pct = maxCat > 0 ? Math.round(byBill[g] / maxCat * 100) : 0;
    var pctBill = (typeof formatarPorcento === 'function') ? formatarPorcento(byBill[g], total) : null;
    return '<button type="button" class="barbtn bill-bar" data-billcat="' + esc(g) + '">' +
      '<div class="catbar-top"><span>📄 ' + esc(g) + '</span>' +
      '<strong>' + fmtYen(byBill[g]) + (pctBill ? ' <span class="pct">' + pctBill + (comCiclo ? ' do período' : ' do mês') + '</span>' : '') + '</strong></div>' +
      '<div class="catbar-track"><div class="catbar-fill bill-fill" style="width:' + pct + '%"></div></div></button>';
  }).join('');
  $('catBars').innerHTML = (gasBars || billBars)
    ? gasBars + billBars
    : '<div class="empty">' + (comCiclo ? 'Sem lançamentos registrados neste período.' : 'Sem lançamentos registrados neste mês.') + '</div>';

  /* --- Gráfico 2: top lugares do mês (toca → detalhe do lugar) ---
     v1.29 (observação dele, 2026-12-06): o ranking é por VISITAS,
     não por preço — o groupPlaces já devolve nessa ordem (visitas
     maior → menor, desempate pelo total gasto). A v1.28 reordenava
     por total aqui, e o lugar mais caro passava na frente do mais
     visitado. Agora a barra e o número em destaque medem visitas;
     o total gasto continua visível, como informação secundária. */
  var topPlaces = monthPlaces.slice(0, 5);
  var maxVisits = topPlaces.length ? topPlaces[0].visits : 0;
  $('topPlaces').innerHTML = topPlaces.length ? topPlaces.map(function (g) {
    var pct = maxVisits > 0 ? Math.round(g.visits / maxVisits * 100) : 0;
    return '<button type="button" class="barbtn" data-place="' + esc(g.place) + '">' +
      '<div class="catbar-top"><span>📍 ' + esc(g.place) + '</span>' +
      '<strong>' + g.visits + (g.visits === 1 ? ' visita' : ' visitas') + '</strong></div>' +
      '<div class="catbar-track"><div class="catbar-fill place-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="bar-sub">' + fmtYen(g.total) + ' no total' +
      ((typeof formatarPorcento === 'function' && formatarPorcento(g.total, gastos))
        ? ' · ' + formatarPorcento(g.total, gastos) + (comCiclo ? ' dos gastos do período' : ' dos gastos do mês') : '') + '</div></button>';
  }).join('') : '<div class="empty">' + (comCiclo ? 'Nenhum lugar visitado neste período.' : 'Nenhum lugar visitado neste mês.') + '</div>';

  /* --- Gráfico 3: gasto por mês, últimos 6 (toca → vai pro mês) --- */
  var months = [];
  for (var back = 5; back >= 0; back--) {
    var d = new Date(viewMonth.y, viewMonth.m - back, 1);
    var mk = monthKey(d.getFullYear(), d.getMonth());
    var mt = vis.filter(function (it) {
      return it.type === 'recibo' && periodKeyOf(it.date) === mk;
    }).reduce(function (s, it) { return s + it.amount; }, 0);
    months.push({ key: mk, y: d.getFullYear(), m: d.getMonth(), total: mt });
  }
  var maxMonth = Math.max.apply(null, months.map(function (x) { return x.total; }).concat([0]));
  var sixMonthTotal = months.reduce(function (sum, x) { return sum + x.total; }, 0);
  $('monthBars').innerHTML = months.map(function (x) {
    var pct = maxMonth > 0 ? Math.round(x.total / maxMonth * 100) : 0;
    var label = MONTH_NAMES[x.m].slice(0, 3) + '/' + String(x.y).slice(2);
    return '<button type="button" class="barbtn' + (x.key === key ? ' on-month' : '') +
      '" data-monthbtn="' + x.key + '">' +
      '<div class="catbar-top"><span>' + label + '</span>' +
      '<strong>' + fmtYen(x.total) +
      ((typeof formatarPorcento === 'function' && formatarPorcento(x.total, sixMonthTotal))
        ? ' <span class="pct">' + formatarPorcento(x.total, sixMonthTotal) + (comCiclo ? ' dos 6 períodos' : ' dos 6 meses') + '</span>' : '') +
      '</strong></div>' +
      (comCiclo ? '<div class="bar-sub">' + periodRangeLabel(x.y, x.m) + '</div>' : '') +
      '<div class="catbar-track"><div class="catbar-fill month-fill" style="width:' + pct + '%"></div></div></button>';
  }).join('');

  var today = todayISO();
  var due = vis.filter(function (it) { return it.type === 'conta' && !it.paid; })
    .sort(function (a, b) { return String(a.dueDate || a.date).localeCompare(String(b.dueDate || b.date)); });
  var dueTitleEl = $('dueTitle');
  if (dueTitleEl) dueTitleEl.textContent = 'Contas a vencer' + (due.length
    ? ' · ' + fmtYen(due.reduce(function (sum, it) { return sum + it.amount; }, 0)) : '');
  var dueSqEl = $('dueSquares');
  if (dueSqEl) {
    dueSqEl.innerHTML = due.length ? due.slice(0, 14).map(function (it) {
      var refSq = it.dueDate || it.date;
      var clsSq = refSq < today ? 'sq-overdue' : refSq === today ? 'sq-today' : 'sq-soon';
      return '<button type="button" class="due-square ' + clsSq + '" data-open="' + esc(it.id) +
        '" aria-label="Abrir conta que vence em ' + fmtDateBR(refSq) + '">' +
        String(+refSq.slice(8, 10)) + '</button>';
    }).join('') + (due.length > 14
      ? '<button type="button" class="due-square more" data-breakdown="conta">+' + (due.length - 14) + '</button>' : '')
      : '';
  }
  /* Caixa de decisão (v1.34-dev4): UMA pergunta por vez — a
     conta mais urgente vencida ou vencendo em até 3 dias e não
     adiada pra amanhã neste aparelho. Ela sai da lista abaixo
     (não duplica) e volta pra lista se a pergunta for adiada.
     Conta que vence longe não vira pergunta: segue na lista. */
  var decision = due.filter(function (it) {
    var dDec = daysUntil(it.dueDate || it.date);
    return dDec != null && dDec <= 3 && decisionSnoozeUntil(it.id) <= today;
  })[0] || null;
  var decisionEl = $('dueDecision');
  if (decisionEl) {
    if (decision) {
      var refDec = decision.dueDate || decision.date;
      var dDec2 = daysUntil(refDec);
      var whenDec = dDec2 < 0 ? 'Venceu há ' + Math.abs(dDec2) + (Math.abs(dDec2) === 1 ? ' dia' : ' dias')
        : dDec2 === 0 ? 'Vence hoje' : 'Vence em ' + dDec2 + (dDec2 === 1 ? ' dia' : ' dias');
      var totalDue = due.reduce(function (sum, it) { return sum + (it.amount || 0); }, 0);
      var pctDue = (typeof formatarPorcento === 'function')
        ? formatarPorcento(decision.amount, totalDue) : null;
      decisionEl.innerHTML =
        '<div class="decision-card" role="group" aria-label="Conta para decidir">' +
        '<p class="decision-question"><strong>' + esc(decision.store || TYPES[decision.type]) +
        '</strong> · ' + fmtYen(decision.amount) + '<br>' +
        whenDec + ' (' + fmtDateBR(refDec) + '). Já pagou?</p>' +
        (pctDue ? '<p class="decision-sub">É ' + pctDue + ' do total a vencer (' + fmtYen(totalDue) + ').</p>' : '') +
        decisionProgressHtml(contasPagasPeriodo()) +
        '<div class="decision-actions">' +
        '<button type="button" class="decision-paid" data-decision-paid="' + esc(decision.id) + '">✔ Já paguei</button>' +
        '<button type="button" class="decision-snooze" data-decision-snooze="' + esc(decision.id) + '">🔔 Lembrar amanhã</button>' +
        '</div></div>';
    } else decisionEl.innerHTML = '';
  }
  var restDue = decision ? due.filter(function (it) { return it.id !== decision.id; }) : due;
  var shownDue = decision ? 4 : 5;
  $('dueList').innerHTML = restDue.length ? restDue.slice(0, shownDue).map(function (it) {
    var ref = it.dueDate || it.date;
    var overdue = ref < today;
    var d = daysUntil(ref);
    var when = overdue ? 'venceu há ' + Math.abs(d) + (Math.abs(d) === 1 ? ' dia' : ' dias')
      : d === 0 ? 'vence hoje' : 'vence em ' + d + (d === 1 ? ' dia' : ' dias');
    return '<div class="due-row">' + itemRow(it, '<span class="badge' + (overdue ? ' overdue' : '') + '">' + when + ' • ' + fmtDateBR(ref) + '</span>') +
      '<button type="button" class="paid-quick" data-paid-toggle="' + esc(it.id) + '">✔ Paga</button></div>';
  }).join('') + (restDue.length > shownDue
    ? '<button type="button" class="big" data-breakdown="conta">Ver as outras ' + (restDue.length - shownDue) + ' contas ›</button>' : '')
    : (due.length ? '' : '<div class="empty">Nenhuma conta pendente. 🎉</div>');

  var promos = vis.filter(function (it) {
    return it.type === 'promocao' && (!it.validUntil || it.validUntil >= today);
  }).sort(function (a, b) { return String(a.validUntil || '9999').localeCompare(String(b.validUntil || '9999')); });
  $('promoList').innerHTML = promos.length ? promos.slice(0, 8).map(function (it) {
    var badge = '';
    if (it.validUntil) {
      var d = daysUntil(it.validUntil);
      badge = '<span class="badge">' + (d === 0 ? 'último dia hoje' : 'faltam ' + d + (d === 1 ? ' dia' : ' dias')) + ' • até ' + fmtDateBR(it.validUntil) + '</span>';
    } else badge = '<span class="badge">sem validade definida</span>';
    return itemRow(it, badge);
  }).join('') : '<div class="empty">Nenhuma promoção válida no momento.</div>';

  /* v1.33.1: valor de cada card-bloco da Início — dinheiro
     saindo em vermelho (regra de cores), contadores no texto
     normal. O detalhe de cada bloco mora atrás do toque. */
  var hbDist = $('hbDistValue');
  if (hbDist) { hbDist.textContent = fmtYen(total); hbDist.className = 'home-block-value ' + moneyClass(total, 'out'); }
  var hbPlaces = $('hbPlacesValue');
  if (hbPlaces) hbPlaces.textContent = monthPlaces.length + (monthPlaces.length === 1 ? ' lugar' : ' lugares');
  var hbMonths = $('hbMonthsValue');
  if (hbMonths) { hbMonths.textContent = fmtYen(gastos); hbMonths.className = 'home-block-value ' + moneyClass(gastos, 'out'); }
  var hbPromos = $('hbPromosValue');
  if (hbPromos) hbPromos.textContent = promos.length + (promos.length === 1 ? ' válida' : ' válidas');
}

function itemRow(it, badgeHtml) {
  var sub = fmtDateBR(it.date) + ' • ' + TYPES[it.type] +
    (it.type === 'recibo' ? ' • ' + esc(it.category) : '') +
    (it.type === 'conta' && it.paid ? ' • <span class="badge paid">paga</span>' : '') +
    /* v1.28: etiqueta discreta de origem — só quando o item tem
       carimbo (antigo sem origin não mostra nada). */
    (it.origin ? ' • ' + esc(it.origin) : '');
  var thumb = it.photo
    ? '<img class="thumb" src="' + it.photo + '" alt="">'
    : '<div class="thumb thumb-none">' + TYPE_ICONS[it.type] + '</div>';
  var amount = it.amount > 0 ? '<div class="item-amount">' + fmtYen(it.amount) + '</div>' : '';
  /* v1.29: transferência não tem loja — o título da linha é a
     rota (de onde → pra onde). */
  var rowTitle = it.type === 'transferencia' ? transferRoute(it) : (it.store || TYPES[it.type]);
  return '<button type="button" class="item receipt-card" data-open="' + esc(it.id) + '">' + thumb +
    '<div class="item-main"><div class="item-title">' + esc(rowTitle) + '</div>' +
    '<div class="item-sub">' + sub + '</div>' + (badgeHtml || '') + '</div>' + amount + '</button>';
}

/* ============ Custos fixos × variáveis (v1.27) ============
   Aba aceita por ele em 2026-12-02: o mês lado a lado —
   FIXOS = contas do mês (pelo vencimento, a mesma régua das
   "despesas" da Início) e VARIÁVEIS = recibos do dia a dia
   (pela data, os "gastos" da Início). Como a régua é a mesma
   do renderHome, fixos + variáveis fecham EXATAMENTE com o
   "Total do mês" da Início. Só entra o que já está lançado —
   nada é estimado nem inventado. */
function renderCosts() {
  var key = monthKey(viewMonth.y, viewMonth.m);
  var vis = visibleItems(); /* v1.28: mesma régua da Início, com o filtro do modo */
  setPeriodLabel($('costsMonthLabel'), viewMonth.y, viewMonth.m);
  var ctlEl = $('costsTotalLabel');
  if (ctlEl) ctlEl.textContent = cycleCloseDay() ? 'Total do período' : 'Total do mês';
  var monthReceipts = vis.filter(function (it) {
    return it.type === 'recibo' && periodKeyOf(it.date) === key;
  });
  var monthBills = vis.filter(function (it) {
    return it.type === 'conta' && periodKeyOf(it.dueDate || it.date) === key;
  });
  var varTotal = monthReceipts.reduce(function (s, it) { return s + it.amount; }, 0);
  var fixTotal = monthBills.reduce(function (s, it) { return s + it.amount; }, 0);
  var total = fixTotal + varTotal;
  var ctEl = $('costsTotal');
  ctEl.textContent = fmtYen(total);
  ctEl.className = 'total-value ' + moneyClass(total, 'out');
  var cfEl = $('costsFixed');
  cfEl.textContent = fmtYen(fixTotal) + ((typeof formatarPorcento==='function' && formatarPorcento(fixTotal,total)) ? ' · ' + formatarPorcento(fixTotal,total) : '');
  cfEl.className = 'split-value ' + moneyClass(fixTotal, 'out');
  var cvEl = $('costsVar');
  cvEl.textContent = fmtYen(varTotal) + ((typeof formatarPorcento==='function' && formatarPorcento(varTotal,total)) ? ' · ' + formatarPorcento(varTotal,total) : '');
  cvEl.className = 'split-value ' + moneyClass(varTotal, 'out');
  var bills = monthBills.slice().sort(function (a, b) {
    return String(a.dueDate || a.date).localeCompare(String(b.dueDate || b.date));
  });
  /* v1.33: a lista extensa da aba Custos SAIU — o detalhe mora
     atrás do toque nos totais Fixos/Variáveis (histórico filtrado). */
  $('costsFixedList').innerHTML = '<button type="button" class="big" data-breakdown="conta">Ver as contas do mês ›</button>';
  $('costsVarList').innerHTML = '<button type="button" class="big" data-breakdown="recibo">Ver os recibos do mês ›</button>';
}

/* ============ Histórico ============ */
function renderHistory() {
  var list = visibleItems().filter(function (it) {
    if (filters.type !== 'todos' && it.type !== filters.type) return false;
    if (filters.category !== 'todas' && it.category !== filters.category) return false;
    /* v1.29: a busca também enxerga a rota da transferência
       (buscar "Wise" acha a transferência, que não tem loja). */
    if (filters.search && (it.store + ' ' + (it.fromAccount || '') + ' ' + (it.toAccount || ''))
      .toLowerCase().indexOf(filters.search.toLowerCase()) < 0) return false;
    return true;
  }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt; });

  if (!list.length) {
    $('historyList').innerHTML = '<div class="card"><div class="empty">Nada por aqui ainda. Toque em ＋ Adicionar para fotografar o primeiro papel.</div></div>';
    return;
  }
  /* Redistribuição 2026-12-20: histórico agrupado por MÊS
     (pilha de notas), foto pequena à esquerda (itemRow), busca
     fixa no topo. Mês do recibo = data do recibo; conta =
     vencimento (mesma régua dos totais). Cada mês mostra o
     subtotal e a % dele no total mostrado. Mês atual/primeiro
     abre; os outros abrem no toque. Buscando, tudo abre. */
  var groups = {}, order = [];
  var shownTotal = 0;
  list.forEach(function (it) {
    var refDate = it.type === 'conta' ? (it.dueDate || it.date) : it.date;
    var g = periodKeyOf(refDate) || 'sem-data';
    if (!groups[g]) { groups[g] = { items: [], monthTotal: 0 }; order.push(g); }
    groups[g].items.push(it);
    if (it.type === 'recibo' || it.type === 'conta') {
      groups[g].monthTotal += it.amount || 0;
      shownTotal += it.amount || 0;
    }
  });
  order.sort().reverse();
  var searching = !!(filters.search || filters.type !== 'todos' || filters.category !== 'todas');
  var html = order.map(function (g, idx) {
    var grp = groups[g];
    var rows = grp.items.map(function (it) {
      var badge = '';
      if (it.type === 'conta' && it.dueDate && !it.paid) {
        var overdue = it.dueDate < todayISO();
        badge = '<span class="badge' + (overdue ? ' overdue' : '') + '">vence ' + fmtDateBR(it.dueDate) + '</span>';
      }
      if (it.type === 'promocao' && it.validUntil) {
        var d = daysUntil(it.validUntil);
        badge = d < 0 ? '<span class="badge">expirada</span>'
          : '<span class="badge">faltam ' + d + (d === 1 ? ' dia' : ' dias') + '</span>';
      }
      return itemRow(it, badge);
    }).join('');
    var titulo = g === 'sem-data' ? 'Sem data'
      : monthLabel(+g.slice(0, 4), +g.slice(5, 7) - 1) +
        (cycleCloseDay() ? ' · ' + periodRangeLabel(+g.slice(0, 4), +g.slice(5, 7) - 1) : '');
    var pctMes = (typeof formatarPorcento === 'function' && grp.monthTotal > 0)
      ? formatarPorcento(grp.monthTotal, shownTotal) : null;
    return '<details class="niche month-niche" data-month-group="' + esc(g) + '"' +
      (searching || idx === 0 ? ' open' : '') + '><summary><span class="month-group-head">' +
      '<span>' + esc(titulo) + '</span><strong>' +
      (grp.monthTotal ? fmtYen(grp.monthTotal) + (pctMes ? ' <span class="pct">' + pctMes + ' do mostrado</span>' : '')
        : grp.items.length + (grp.items.length === 1 ? ' item' : ' itens')) +
      '</strong></span></summary>' + rows + '</details>';
  }).join('');
  $('historyList').innerHTML = html;
}

/* Abre o histórico já filtrado por uma categoria (vindo do gráfico
   de categorias do painel). */
function openHistoryCategory(cat) {
  filters.category = cat;
  filters.type = 'todos';
  $('filterCategory').value = cat;
  $('filterType').querySelectorAll('button').forEach(function (x) {
    x.classList.toggle('on', x.getAttribute('data-type') === 'todos');
  });
  renderHistory();
  showView('history');
}

/* ============ Lugares ============ */
function placeRow(g) {
  var sub = g.visits + (g.visits === 1 ? ' visita' : ' visitas') +
    ' · última em ' + fmtDateBR(g.lastDate);
  return '<button type="button" class="item" data-place="' + esc(g.place) + '">' +
    '<div class="thumb thumb-none">📍</div>' +
    '<div class="item-main"><div class="item-title">' + esc(g.place) + '</div>' +
    '<div class="item-sub">' + sub + '</div></div>' +
    '<div class="item-amount">' + fmtYen(g.total) + '</div></button>';
}

function renderPlaces() {
  var years = placeYears(visibleItems());
  if (placesYear !== 'todos' && years.indexOf(placesYear) < 0) placesYear = 'todos';
  var seg = '<button type="button" data-year="todos"' +
    (placesYear === 'todos' ? ' class="on"' : '') + '>Todos</button>';
  years.forEach(function (y) {
    seg += '<button type="button" data-year="' + esc(y) + '"' +
      (placesYear === y ? ' class="on"' : '') + '>' + esc(y) + '</button>';
  });
  $('placeYears').innerHTML = seg;
  $('placeYears').querySelectorAll('button').forEach(function (b) {
    b.onclick = function () { placesYear = b.getAttribute('data-year'); renderPlaces(); };
  });

  var groups = groupPlaces(visibleItems(), placesYear);
  if (!groups.length) {
    $('placesList').innerHTML = '<div class="card"><div class="empty">Nenhum lugar por aqui ainda. Os lugares aparecem quando você fotografa recibos — cada loja e restaurante vira um lugar com visitas e somas.</div></div>';
    return;
  }
  /* Categoria → lugares (na ordem da lista de categorias do app). */
  var byCat = {};
  groups.forEach(function (g) {
    (byCat[g.category] = byCat[g.category] || []).push(g);
  });
  var html = '';
  CATEGORIES.forEach(function (c) {
    if (!byCat[c]) return;
    html += '<div class="month-group">' + esc(c) + '</div>';
    byCat[c].forEach(function (g) { html += placeRow(g); });
  });
  $('placesList').innerHTML = html;
}

/* Detalhe do lugar: totais de todos os anos (a "agenda" do lugar),
   telefone quando algum recibo trouxe, quebra por filial quando há
   mais de um grupo de filial e os recibos do lugar. */
function renderPlaceDetail(place) {
  var groups = groupPlaces(visibleItems(), 'todos');
  var g = null;
  for (var i = 0; i < groups.length; i++) {
    if (groups[i].place === place) { g = groups[i]; break; }
  }
  if (!g) { renderPlaces(); showView('places'); return; }
  currentPlace = g.place;
  $('pTitle').textContent = '📍 ' + g.place;

  var phoneBox = $('pPhoneBox');
  if (g.phone) {
    phoneBox.innerHTML = '<a class="telbtn" href="tel:' +
      esc(g.phone.replace(/[^0-9+]/g, '')) + '">📞 ' + esc(g.phone) + '</a>';
    phoneBox.classList.remove('hidden');
  } else {
    phoneBox.innerHTML = '';
    phoneBox.classList.add('hidden');
  }

  var rows = [
    ['Categoria', g.category],
    ['Visitas', String(g.visits)],
    ['Total gasto', fmtYen(g.total)],
    ['Média por visita', fmtYen(g.avg)],
    ['Primeira visita', fmtDateBR(g.firstDate)],
    ['Última visita', fmtDateBR(g.lastDate)]
  ];
  $('pFields').innerHTML = rows.map(function (r) {
    return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
  }).join('');

  var bw = $('pBranchesWrap');
  if (g.branchList.length > 1) {
    $('pBranches').innerHTML = g.branchList.map(function (b) {
      var name = b.branch || 'Sem filial identificada';
      return '<div class="branch-row"><span>' + esc(name) + '</span>' +
        '<strong>' + b.visits + (b.visits === 1 ? ' visita' : ' visitas') +
        ' · ' + fmtYen(b.total) + '</strong></div>';
    }).join('');
    bw.classList.remove('hidden');
  } else {
    $('pBranches').innerHTML = '';
    bw.classList.add('hidden');
  }

  $('pItems').innerHTML = g.items.map(function (it) { return itemRow(it, ''); }).join('');
  showView('place');
}

/* ============ Detalhe ============ */
function renderDetail(id) {
  var it = items.find(function (x) { return x.id === id; });
  if (!it) { showView('history'); renderHistory(); return; }
  currentDetailId = id;
  $('dTitle').textContent = TYPE_ICONS[it.type] + ' ' +
    (it.type === 'transferencia' ? transferRoute(it) : (it.store || TYPES[it.type]));
  var ph = $('dPhoto');
  if (it.photo) { ph.src = it.photo; ph.classList.remove('hidden'); }
  else ph.classList.add('hidden');

  var rows = [
    ['Tipo', TYPES[it.type]],
    ['Data do recibo', fmtDateBR(it.date)],
    ['Valor', it.amount > 0 ? fmtYen(it.amount) : '—']
  ];
  /* v1.20: a hora impressa no recibo, quando a leitura achou. */
  if (it.time) rows.splice(2, 0, ['Hora do recibo', it.time]);
  if (it.photoAt) rows.push(['Foto', fmtDateBR(it.photoAt)]);
  if (it.tendered > 0) rows.push(['Valor pago', fmtYen(it.tendered)]);
  if (it.change > 0) rows.push(['Troco', fmtYen(it.change)]);
  if (it.type === 'recibo') rows.push(['Categoria', it.category]);
  if (it.type === 'recibo' && it.place) {
    rows.push(['Lugar', it.place + (it.branch ? ' · ' + it.branch : '')]);
  }
  if (it.phone) rows.push(['Telefone', it.phone]);
  if (it.type === 'conta') {
    rows.push(['Vencimento', it.dueDate ? fmtDateBR(it.dueDate) : '—']);
    rows.push(['Situação', it.paid ? 'Paga ✅' : 'A pagar']);
  }
  if (it.type === 'promocao' && it.validUntil) rows.push(['Válida até', fmtDateBR(it.validUntil)]);
  /* v1.29: a rota da transferência, campo a campo. */
  if (it.type === 'transferencia') {
    rows.push(['De', it.fromAccount || '—']);
    rows.push(['Para', it.toAccount || '—']);
  }
  if (it.note) rows.push(['Observações', it.note]);
  if (it.link) rows.push(['Link', it.link]);
  /* v1.28: quem lançou (aparelho/pessoa), quando o item tem carimbo. */
  if (it.origin) rows.push(['Lançado por', it.origin]);
  $('dFields').innerHTML = rows.map(function (r) {
    return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
  }).join('');

  /* v1.7: o texto bruto do OCR, recolhível — diagnóstico quando
     algum campo saiu errado. Item sem leitura (QR, manual, antigo)
     não mostra a seção. (Com guarda: um index.html antigo em cache
     não pode quebrar o detalhe.) */
  var ow = $('dOcrWrap');
  if (ow && it.ocrText) {
    $('dOcrText').textContent = it.ocrText;
    ow.classList.remove('hidden');
  } else if (ow) ow.classList.add('hidden');

  var tp = $('btnTogglePaid');
  if (it.type === 'conta') {
    tp.classList.remove('hidden');
    tp.textContent = it.paid ? 'Desmarcar como paga' : '✔ Marcar como paga';
  } else tp.classList.add('hidden');

  /* v1.15: "Reler foto" só faz sentido com foto guardada. (Com
     guarda, igual às seções acima: HTML antigo em cache não quebra
     o detalhe — só não mostra o botão.) */
  var rb = $('btnReread');
  if (rb) rb.classList.toggle('hidden', !it.photo);
  /* v1.18: "Ler com IA" segue a mesma regra do "Reler foto". */
  var ab = $('btnReadAI');
  if (ab) ab.classList.toggle('hidden', !it.photo);
  showView('detail');
}

/* v1.15: relê a foto GUARDADA do item com o pipeline atual e
   atualiza os campos — conserta item salvo por uma leitura ruim
   (ex.: os 3 recibos de 2026-11-23, ¥0 e nome lixo) sem precisar
   fotografar de novo. Fidelidade: só sobrescreve o que a nova
   leitura ACHOU; o que ela não achou fica como estava — e o tipo,
   a foto, a data da foto, pago/nota/link nunca mudam. */
function rereadCurrentPhoto() {
  /* v1.33: leitura simples (OCR local) SAIU — reler é com IA. */
  aiReadCurrentPhoto();
  return;
  var it = items.find(function (x) { return x.id === currentDetailId; });
  if (!it || !it.photo) return;
  var btn = $('btnReread');
  var label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '🔄 Lendo a foto… pode demorar'; }
  prepareAndOcr(it.photo).then(function (text) {
    var data = extractFromText(text || '');
    var datesFound = findAllDates(normalizeOcr(text || ''));
    /* v1.20: a trava vale na releitura também — se o resultado
       casar com OUTRO item do histórico, a foto deste item é, na
       prática, o recibo do outro: NÃO aplica nada e avisa. O
       próprio item fica fora da comparação (reler o próprio recibo
       nunca se autoacusa). Pra corrigir na mão, o caminho é o
       Editar, onde a trava tem a saída "salvar mesmo assim". */
    var cand = {
      date: datesFound.length ? data.date : it.date,
      store: data.store || it.store,
      amount: (data.amount != null && data.amount >= 100) ? data.amount : it.amount,
      time: data.time || it.time || ''
    };
    var dup = findDuplicateReceipt(items, cand, it.id);
    if (dup) {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      toast('⚠️ Essa foto parece ser de um recibo já lançado: ' +
        (dup.store || 'loja') + ' · ' + fmtDateBR(dup.date) +
        (dup.time ? ' ' + dup.time : '') + ' · ' + fmtYen(dup.amount) +
        '. Releitura não aplicada.');
      return;
    }
    if (data.store) { it.store = data.store; it.place = data.place; it.branch = data.branch; }
    if (data.time) it.time = data.time;
    if (data.phone) it.phone = data.phone;
    if (datesFound.length) it.date = data.date;
    /* Total < ¥100 é fragmento, não total (mesmo critério da guarda
       anti-lixo da v1.8 pra entregue/troco): uma releitura fraca
       não pode trocar o "não lido" por um valor fabricado. */
    if (data.amount != null && data.amount >= 100) it.amount = data.amount;
    if (data.tendered != null) it.tendered = data.tendered;
    if (data.change != null) it.change = data.change;
    if (data.dueDate) it.dueDate = data.dueDate;
    if (data.validUntil) it.validUntil = data.validUntil;
    if (data.category && data.category !== 'Outros') it.category = data.category;
    if (text) it.ocrText = text;
    saveItems(items);
    if (btn) { btn.disabled = false; btn.textContent = label; }
    renderDetail(it.id);
    toast('Foto relida: ' + (it.store || 'loja não lida') +
      (it.amount != null && it.amount > 0 ? ' · ' + fmtYen(it.amount) : ' · valor não lido'));
  }).catch(function () {
    if (btn) { btn.disabled = false; btn.textContent = label; }
    toast('Não consegui reler a foto.');
  });
}

/* ============ Leitura com IA (v1.18; ponte v2 na v1.31) ============
   A foto guardada vai pra ponte da nuvem (ação "ai-read"), que lê
   com IA de visão (Gemini) e devolve os campos estruturados. Aqui
   vale a mesma fidelidade de sempre: o que a IA não leu NÃO é
   inventado — na revisão, o campo fica como já estava no item (ou
   em branco); total < ¥100 é fragmento, não total. E nada salva
   direto: o resultado abre a tela de revisão pra conferir. */

function aiValidDate_(v) {
  if (typeof v !== 'string') return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return m[1] + '-' + m[2] + '-' + m[3];
}

function aiNumOrNull_(v) {
  var n = Number(v);
  return (v !== null && v !== undefined && isFinite(n) && n >= 0) ? Math.round(n) : null;
}

/* Hora impressa vinda da IA ('HH:MM'), validada. A ponte v2
   (v1.31) devolve a hora no campo `hora`; se um dia ela não
   vier, vale null e a chave de duplicidade trabalha com os
   3 campos. */
function aiTimeOrNull_(v) {
  if (typeof v !== 'string') return null;
  var m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(v.trim());
  return m ? m[1] + ':' + m[2] : null;
}

/* Junta a leitura da IA com o item atual, no formato que a tela de
   revisão entende. Campo que a IA não achou mantém o valor que o
   item já tinha — igual ao "Reler foto": só sobrescreve o que a
   nova leitura ACHOU. Função pura, testável. */
function aiReadingToFormData(leitura, it) {
  var l = leitura || {};
  var total = aiNumOrNull_(l.total);
  if (total !== null && total < 100) total = null; // fragmento, não total
  var cat = CATEGORIES.indexOf(l.categoria_sugerida) >= 0 ? l.categoria_sugerida : null;
  var tipo = ['recibo', 'conta', 'promocao'].indexOf(l.tipo) >= 0 ? l.tipo : null;
  var loja = typeof l.loja === 'string' ? l.loja.trim() : '';
  return {
    type: tipo || (it ? it.type : 'recibo'),
    date: aiValidDate_(l.data) || (it ? it.date : todayISO()),
    time: aiTimeOrNull_(l.hora) || (it ? (it.time || '') : ''),
    store: loja || (it ? it.store : ''),
    amount: total !== null ? total : (it && it.amount > 0 ? it.amount : null),
    tendered: aiNumOrNull_(l.valor_pago) !== null ? aiNumOrNull_(l.valor_pago) : (it ? it.tendered : null),
    change: aiNumOrNull_(l.troco) !== null ? aiNumOrNull_(l.troco) : (it ? it.change : null),
    category: cat || (it ? it.category : 'Outros'),
    dueDate: aiValidDate_(l.vencimento) || (it ? it.dueDate : null),
    validUntil: aiValidDate_(l.valida_ate) || (it ? it.validUntil : null),
    note: it ? (it.note || '') : '',
    lines: sanitizeLines(l.lines || l.itens).length ? sanitizeLines(l.lines || l.itens) : (it ? sanitizeLines(it.lines) : []),
    subtotal: aiNumOrNull_(l.subtotal) !== null ? aiNumOrNull_(l.subtotal) : (it ? numOrNull_(it.subtotal) : null),
    tax8: aiNumOrNull_(l.imposto_8) !== null ? aiNumOrNull_(l.imposto_8) : (it ? numOrNull_(it.tax8) : null),
    tax10: aiNumOrNull_(l.imposto_10) !== null ? aiNumOrNull_(l.imposto_10) : (it ? numOrNull_(it.tax10) : null),
    discountTotal: aiNumOrNull_(l.desconto_total) !== null ? aiNumOrNull_(l.desconto_total) : (it ? numOrNull_(it.discountTotal) : null),
    pointsEarned: aiNumOrNull_(l.pontos_ganhos) !== null ? aiNumOrNull_(l.pontos_ganhos) : (it ? numOrNull_(it.pointsEarned) : null),
    pointsUsed: aiNumOrNull_(l.pontos_usados) !== null ? aiNumOrNull_(l.pontos_usados) : (it ? numOrNull_(it.pointsUsed) : null),
    paymentMethod: (typeof l.forma_pagamento === 'string' && l.forma_pagamento.trim()) ? l.forma_pagamento.trim().slice(0,60) : (it ? (it.paymentMethod || '') : '')
  };
}

/* Chamada ÚNICA à ponte (ação "ai-read", ponte v2), compartilhada
   pelo botão do detalhe (v1.18) e pelo botão do cadastro (v1.19).
   Até a v1.30.1 a ação chamava "lerFoto"; a ponte v2 atende pelo
   nome novo e mantém o antigo como apelido. Resolve com a leitura
   da IA; rejeita com um Error com .code: o código de erro da
   ponte (ai_nao_configurada — e o legado sem_chave — quando a
   chave do Gemini ainda não foi cadastrada na ponte;
   unauthorized, leitura_falhou…), 'resposta_invalida' quando a
   resposta não é uma leitura válida, ou 'rede' quando nem a
   resposta chegou. Quem chama decide o que fazer com a falha. */

/* v1.35.4 — aviso claro antes da primeira leitura por IA.
   A foto sai do aparelho para a ponte configurada e dela para o
   Google Gemini. O app não sabe se a ponte usa camada gratuita ou
   paga; por isso o aviso explica os dois casos sem prometer o que
   não foi provado. A escolha fica só neste aparelho. */
var AI_NOTICE_VERSION = 1;
var AI_NOTICE_KEY = 'rec-ai-notice-v1';
function aiNoticeAccepted() {
  try {
    var raw = localStorage.getItem(AI_NOTICE_KEY);
    if (!raw) return false;
    var v = JSON.parse(raw);
    return !!(v && v.version === AI_NOTICE_VERSION && v.choice === 'accepted');
  } catch (e) { return false; }
}
function aiNoticeSave(choice) {
  try {
    localStorage.setItem(AI_NOTICE_KEY, JSON.stringify({
      version: AI_NOTICE_VERSION, choice: choice, at: new Date().toISOString()
    }));
  } catch (e) { /* sem armazenamento: aviso reaparece na próxima leitura, nada é enviado */ }
}
function showAiNotice(force) {
  if (!force && aiNoticeAccepted()) return Promise.resolve(true);
  return new Promise(function (resolve) {
    var old = document.getElementById('aiNoticeOverlay');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.id = 'aiNoticeOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'aiNoticeTitle');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(9,24,53,.72);display:flex;align-items:flex-end;justify-content:center;padding:16px;box-sizing:border-box';
    overlay.innerHTML =
      '<div style="background:#fffaf0;color:#111827;max-width:620px;width:100%;max-height:92vh;overflow:auto;border-radius:22px;padding:22px;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.35)">' +
      '<h2 id="aiNoticeTitle" style="margin:0 0 12px;font-size:24px;line-height:1.2">Antes de ler com IA</h2>' +
      '<p style="font-size:17px;line-height:1.5;margin:0 0 12px">A foto <strong>sai deste aparelho</strong>: ela vai para a ponte que você configurou e, dela, para o <strong>Google Gemini</strong>, que lê os valores e devolve para você conferir.</p>' +
      '<ul style="font-size:16px;line-height:1.55;margin:0 0 12px;padding-left:22px">' +
      '<li><strong>Nada salva sozinho.</strong> Você confere e corrige antes de tocar em Salvar.</li>' +
      '<li>Não envie documento sensível desnecessário. Fotografe só o recibo ou a conta.</li>' +
      '<li>Este app não sabe se a sua ponte está na camada gratuita ou paga do Google.</li>' +
      '<li><strong>Se for gratuita:</strong> o Google diz que pode usar o conteúdo e a resposta para melhorar seus produtos e tecnologias, e revisores humanos podem ler o material depois de desligado da conta, da chave e do projeto. O Google orienta não enviar informação sensível, confidencial ou pessoal nessa camada.</li>' +
      '<li><strong>Se for paga:</strong> o Google diz que não usa a foto nem a resposta para melhorar seus produtos, mas guarda registros por tempo limitado para segurança e obrigações legais, podendo armazenar em outro país.</li>' +
      '<li>Se você salvar o item, a foto fica no app e pode ir no backup da ponte, como os outros dados.</li>' +
      '</ul>' +
      '<p style="font-size:16px;line-height:1.5;margin:0 0 16px">Você pode cancelar e lançar na mão, sem foto ou com a foto guardada para preencher depois.</p>' +
      '<div style="display:grid;gap:10px">' +
      '<button id="aiNoticeContinue" type="button" style="min-height:56px;border:0;border-radius:14px;background:#091835;color:#fff;font-size:18px;font-weight:700;padding:14px">Entendi, continuar</button>' +
      '<button id="aiNoticeCancel" type="button" style="min-height:56px;border:2px solid #091835;border-radius:14px;background:#fff;color:#091835;font-size:18px;font-weight:700;padding:14px">Agora não</button>' +
      '</div></div>';
    document.body.appendChild(overlay);
    var done = function (ok) {
      aiNoticeSave(ok ? 'accepted' : 'declined');
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      resolve(ok);
    };
    var onKey = function (e) { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('#aiNoticeContinue').onclick = function () { done(true); };
    overlay.querySelector('#aiNoticeCancel').onclick = function () { done(false); };
    overlay.querySelector('#aiNoticeContinue').focus();
  });
}
function ensureAiNotice() {
  return showAiNotice(false).then(function (ok) {
    if (ok) return true;
    var err = new Error('ai-notice-declined');
    err.code = 'consent_declined';
    throw err;
  });
}
function installAiNoticeLinks() {
  [['btnReadAINew', 'aiNoticeLinkNew'], ['btnReadAI', 'aiNoticeLinkDetail']].forEach(function (pair) {
    var btn = $(pair[0]);
    if (!btn || document.getElementById(pair[1]) || !btn.parentNode) return;
    var link = document.createElement('button');
    link.id = pair[1];
    link.type = 'button';
    link.className = 'big';
    link.textContent = 'Privacidade da leitura por IA';
    link.onclick = function () { showAiNotice(true); };
    btn.parentNode.insertBefore(link, btn.nextSibling);
  });
}

function callAiRead(photo) {
  return ensureAiNotice().then(function () { return callAiReadAfterNotice(photo); });
}
function callAiReadAfterNotice(photo) {
  var b64 = photo;
  var virgula = b64.indexOf(',');
  if (virgula > 0) b64 = b64.slice(virgula + 1);
  var p;
  try {
    p = fetch(driveApiUrl('ai-read'), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ foto: b64, mime: 'image/jpeg' })
    });
  } catch (e) { p = Promise.reject(e); }
  return p.then(function (res) {
    return res.json().catch(function () { return null; });
  }).then(function (body) {
    if (body && body.ok === true && body.leitura) return body.leitura;
    var err = new Error('ai-read');
    err.code = body && body.error ? body.error : 'resposta_invalida';
    throw err;
  }, function () {
    var err = new Error('ai-read');
    err.code = 'rede';
    throw err;
  });
}

function aiReadCurrentPhoto() {
  var it = items.find(function (x) { return x.id === currentDetailId; });
  if (!it || !it.photo) return;
  var c = driveConfig();
  if (!c.url || !c.key) {
    toast('Pra ler com IA, configure a ponte da nuvem (tela Backup).');
    return;
  }
  var btn = $('btnReadAI');
  var label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '✨ Lendo com IA… pode demorar'; }
  var restore = function () { if (btn) { btn.disabled = false; btn.textContent = label; } };
  /* Qualquer falha da ponte/IA: avisa curto e cai pra leitura no
     aparelho (o "Reler foto"), sem travar o app. */
  var fallback = function (msg) {
    restore();
    toast(msg + ' Nada foi alterado — edite na mão se precisar.');
  };
  callAiRead(it.photo).then(function (leitura) {
    restore();
    openReview(aiReadingToFormData(leitura, it), it.photo, it.link, it.id);
    toast('Leitura por IA pronta — confira tudo antes de salvar.');
  }).catch(function (err) {
    var code = err && err.code;
    if (code === 'sem_chave' || code === 'ai_nao_configurada') {
      fallback('A leitura por IA ainda não foi ativada na ponte.');
    } else if (code === 'unauthorized') {
      fallback('❌ A ponte recusou a chave (confira em Backup → Nuvem).');
    } else if (code === 'consent_declined') fallback('Leitura por IA cancelada.');
    else if (code === 'rede') {
      fallback('Sem conexão com a ponte.');
    } else {
      fallback('A leitura por IA não respondeu.');
    }
  });
}

/* ============ Leitura com IA no cadastro (v1.19) ============
   O mesmo "✨ Ler com IA", agora na tela de revisão/cadastro: com a
   foto recém-capturada no formulário, a primeira leitura já pode ser
   pela IA — sem salvar antes nem passar pelo histórico. A mescla
   usa como base o que JÁ está no formulário (a leitura do aparelho
   e/ou o que ele digitou): campo que a IA não leu mantém esse valor
   (a mesma fidelidade de aiReadingToFormData). Nada salva sem ele
   tocar em Salvar. Se a IA falhar, avisa curto e o formulário fica
   EXATAMENTE como estava — aqui não cai pro "Reler foto", porque a
   leitura do aparelho já feita continua valendo. */

function formSnapshotForAi() {
  var num = function (id) {
    var n = parseInt(String($(id).value).replace(/[^0-9]/g, ''), 10);
    return isNaN(n) ? 0 : n;
  };
  return {
    type: formType,
    date: $('fDate').value || todayISO(),
    time: formTimeValue(),
    store: $('fStore').value,
    amount: num('fAmount'),
    tendered: num('fTendered'),
    change: num('fChange'),
    category: $('fCategory').value || 'Outros',
    dueDate: $('fDue').value || null,
    validUntil: $('fValid').value || null,
    note: $('fNote').value,
    lines: $('fLines') ? parseLinesText($('fLines').value, []) : [],
    subtotal: $('fSubtotal') && $('fSubtotal').value!=='' ? num('fSubtotal') : null,
    tax8: $('fTax8') && $('fTax8').value!=='' ? num('fTax8') : null,
    tax10: $('fTax10') && $('fTax10').value!=='' ? num('fTax10') : null,
    discountTotal: $('fDiscountTotal') && $('fDiscountTotal').value!=='' ? num('fDiscountTotal') : null,
    pointsEarned: $('fPointsEarned') && $('fPointsEarned').value!=='' ? num('fPointsEarned') : null,
    pointsUsed: $('fPointsUsed') && $('fPointsUsed').value!=='' ? num('fPointsUsed') : null,
    paymentMethod: $('fPaymentMethod') ? $('fPaymentMethod').value.trim() : ''
  };
}

function aiReadPendingPhoto() {
  if (!pendingPhoto) return;
  var c = driveConfig();
  if (!c.url || !c.key) {
    toast('Pra ler com IA, configure a ponte da nuvem (tela Backup).');
    return;
  }
  var btn = $('btnReadAINew');
  var label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '✨ Lendo com IA… pode demorar'; }
  var restore = function () { if (btn) { btn.disabled = false; btn.textContent = label; } };
  var fail = function (msg) { restore(); toast(msg); };
  callAiRead(pendingPhoto).then(function (leitura) {
    var merged = aiReadingToFormData(leitura, formSnapshotForAi());
    var photo = pendingPhoto, link = pendingLink, editId = editingId;
    restore();
    openReview(merged, photo, link, editId);
    toast('Leitura por IA pronta — confira tudo antes de salvar.');
  }).catch(function (err) {
    var code = err && err.code;
    if (code === 'sem_chave' || code === 'ai_nao_configurada') fail('A leitura por IA ainda não foi ativada na ponte.');
    else if (code === 'unauthorized') fail('❌ A ponte recusou a chave (confira em Backup → Nuvem).');
    else if (code === 'consent_declined') fail('Leitura por IA cancelada — os dados continuam como estão.');
    else if (code === 'rede') fail('Sem conexão com a ponte — os dados continuam como estão.');
    else fail('A leitura por IA não respondeu — os dados continuam como estão.');
  });
}

/* ============ Edição (opcional, depois de salvar) ============ */
var formType = 'recibo';
function setFormType(t) {
  formType = t;
  var btns = $('fType').querySelectorAll('button');
  btns.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-type') === t); });
  $('wrapDue').classList.toggle('hidden', t !== 'conta');
  var wPaid = $('wrapPaid'); if (wPaid) wPaid.classList.toggle('hidden', t !== 'conta');
  $('wrapValid').classList.toggle('hidden', t !== 'promocao');
  $('wrapCategory').classList.toggle('hidden', t !== 'recibo');
  /* v1.29: transferência troca a loja pela rota (de onde → pra
     onde) e esconde entregue/troco, que são coisa de recibo.
     Com guarda, como nos outros campos: HTML antigo em cache
     não quebra o formulário, só não mostra a rota. */
  var wTr = $('wrapTransfer'); if (wTr) wTr.classList.toggle('hidden', t !== 'transferencia');
  var wSt = $('wrapStore'); if (wSt) wSt.classList.toggle('hidden', t === 'transferencia');
  var wTe = $('wrapTendered'); if (wTe) wTe.classList.toggle('hidden', t === 'transferencia');
  var wCh = $('wrapChange'); if (wCh) wCh.classList.toggle('hidden', t === 'transferencia');
}
function openReview(data, photo, link, editId) {
  editingId = editId || null;
  pendingPhoto = photo || null;
  pendingLink = link || '';
  pendingExtracted = null; // quem desvia por duplicado religa isto depois
  $('reviewTitle').textContent = editId ? 'Editar item' : 'Confira antes de salvar';
  var ph = $('fPhoto');
  if (pendingPhoto) { ph.src = pendingPhoto; ph.classList.remove('hidden'); }
  else ph.classList.add('hidden');
  /* v1.19: "Ler com IA" no cadastro — visível quando o formulário
     tem foto (recém-capturada ou do item em edição). Com guarda,
     como nos outros botões: HTML antigo em cache não quebra a
     revisão, só não mostra o botão. */
  var nb = $('btnReadAINew');
  if (nb) nb.classList.toggle('hidden', !pendingPhoto);
  setFormType(data.type || 'recibo');
  $('fStore').value = data.store || '';
  $('fDate').value = data.date || todayISO();
  /* v1.20: a hora impressa vai pro campo próprio do formulário
     (com guarda: HTML antigo em cache não tem o campo). */
  var ftEl = $('fTime');
  if (ftEl) ftEl.value = (typeof data.time === 'string' && /^\d{2}:\d{2}$/.test(data.time)) ? data.time : '';
  $('fAmount').value = data.amount != null ? data.amount : '';
  $('fTendered').value = data.tendered ? data.tendered : '';
  $('fChange').value = data.change ? data.change : '';
  $('fCategory').value = data.category || 'Outros';
  $('fDue').value = data.dueDate || '';
  var fPaidEl = $('fPaid'); if (fPaidEl) fPaidEl.checked = !!data.paid;
  $('fValid').value = data.validUntil || '';
  /* v1.29: a rota da transferência volta pros campos na edição
     (com guarda: HTML antigo em cache não tem os campos). */
  var fFromEl = $('fFrom'); if (fFromEl) fFromEl.value = data.fromAccount || '';
  var fToEl = $('fTo'); if (fToEl) fToEl.value = data.toAccount || '';
  /* v1.30: os chips acompanham os valores que vieram pro form. */
  syncAccountChips();
  $('fNote').value = data.note || '';
  var setVal=function(id,v){var e=$(id); if(e) e.value=(v==null?'':v);};
  setVal('fLines', linesToText(data.lines));
  setVal('fSubtotal', data.subtotal); setVal('fTax8', data.tax8); setVal('fTax10', data.tax10);
  setVal('fDiscountTotal', data.discountTotal); setVal('fPointsEarned', data.pointsEarned);
  setVal('fPointsUsed', data.pointsUsed); setVal('fPaymentMethod', data.paymentMethod || '');
  if (pendingLink) {
    $('fLinkBox').classList.remove('hidden');
    var a = $('fLink');
    a.href = pendingLink; a.textContent = pendingLink;
  } else $('fLinkBox').classList.add('hidden');
  /* v1.20: revisão aberta = conferência de duplicado refeita do
     zero (a liberação "salvar mesmo assim" não vaza entre itens). */
  dupOverride = false;
  checkDuplicateForm();
  showView('review');
}
/* ============ Trava de duplicado no formulário (v1.20) ============ */
function formTimeValue() {
  var el = $('fTime');
  return el ? (el.value || '') : '';
}

/* O candidato à chave de duplicidade, do que está NO formulário. */
function formCandidate() {
  var amount = parseInt(String($('fAmount').value).replace(/[^0-9]/g, ''), 10);
  return {
    date: $('fDate').value || '',
    store: $('fStore').value || '',
    amount: isNaN(amount) ? 0 : amount,
    time: formTimeValue()
  };
}

/* Confere o formulário contra o histórico (o próprio item em edição
   fica de fora) e reflete o resultado: casou → aviso visível com os
   dados do item que JÁ existe + Salvar travado; não casou → aviso
   escondido + Salvar livre. A liberação (dupOverride) esconde o
   aviso e destrava. Sem a caixa no HTML (cache antigo), não trava
   nada — degrada em silêncio, como os outros botões com guarda. */
function checkDuplicateForm() {
  var box = $('dupWarn'), btn = $('btnSave');
  if (!box || !btn) return null;
  /* v1.29: a trava é de RECIBO duplicado — transferência entre
     contas não é recibo e nunca é travada por ela. */
  if (formType === 'transferencia') {
    box.classList.add('hidden');
    btn.disabled = false;
    return null;
  }
  var match = dupOverride ? null : findDuplicateReceipt(items, formCandidate(), editingId);
  if (match) {
    var txt = $('dupWarnText');
    if (txt) {
      txt.textContent = '⚠️ Parece duplicado — já existe lançamento com esta data e valor: ' +
        (match.store || 'loja') + ' · ' + fmtDateBR(match.date) +
        (match.time ? ' ' + match.time : '') + ' · ' + fmtYen(match.amount);
    }
    box.classList.remove('hidden');
    btn.disabled = true;
  } else {
    box.classList.add('hidden');
    btn.disabled = false;
  }
  return match;
}

function saveFromForm() {
  /* v1.30: foto do estado ANTES de mexer em qualquer coisa — é
     ela que o Desfazer do toast restaura (item novo some; edição
     volta ao conteúdo anterior; o mês exibido volta junto). */
  var undoSnap = snapshotState();
  var undoMonth = { y: viewMonth.y, m: viewMonth.m };
  var undoSave = function () {
    restoreState(undoSnap);
    viewMonth = undoMonth;
    renderHome();
    toast('Desfeito.');
  };
  /* v1.20: a trava vale também aqui dentro — nem um Salvar
     disparado por fora do botão (ou com o botão reabilitado na mão)
     salva um duplicado sem a liberação explícita dele. */
  if (formType !== 'transferencia' && !dupOverride && findDuplicateReceipt(items, formCandidate(), editingId)) {
    checkDuplicateForm();
    toast('⚠️ Parece duplicado — confira o aviso antes de salvar.');
    return;
  }
  var amount = parseInt(String($('fAmount').value).replace(/[^0-9]/g, ''), 10);
  var tendered = parseInt(String($('fTendered').value).replace(/[^0-9]/g, ''), 10);
  var change = parseInt(String($('fChange').value).replace(/[^0-9]/g, ''), 10);
  var data = {
    id: editingId || newId(),
    type: formType,
    date: $('fDate').value || todayISO(),
    time: formTimeValue(),
    /* v1.29: transferência não tem loja (o campo fica escondido
       e pode guardar texto de outro lançamento) — vai ''. */
    store: formType === 'transferencia' ? '' : $('fStore').value.trim(),
    place: '',
    branch: '',
    phone: '',
    amount: isNaN(amount) ? 0 : amount,
    tendered: isNaN(tendered) ? 0 : tendered,
    change: isNaN(change) ? 0 : change,
    category: formType === 'recibo' ? $('fCategory').value : 'Outros',
    dueDate: formType === 'conta' && $('fDue').value ? $('fDue').value : null,
    validUntil: formType === 'promocao' && $('fValid').value ? $('fValid').value : null,
    /* v1.29: a rota só existe no tipo transferência; nos outros
       tipos vai vazia (e a lista branca descarta o resto). */
    fromAccount: formType === 'transferencia' && $('fFrom') ? $('fFrom').value.trim() : '',
    toAccount: formType === 'transferencia' && $('fTo') ? $('fTo').value.trim() : '',
    paid: formType === 'conta' && $('fPaid') ? !!$('fPaid').checked : false,
    note: $('fNote').value.trim(),
    lines: $('fLines') ? parseLinesText($('fLines').value, editingId ? ((items.find(function(x){return x.id===editingId;})||{}).lines) : (pendingExtracted ? pendingExtracted.lines : [])) : [],
    subtotal: $('fSubtotal') && $('fSubtotal').value!=='' ? parseInt($('fSubtotal').value,10) : null,
    tax8: $('fTax8') && $('fTax8').value!=='' ? parseInt($('fTax8').value,10) : null,
    tax10: $('fTax10') && $('fTax10').value!=='' ? parseInt($('fTax10').value,10) : null,
    discountTotal: $('fDiscountTotal') && $('fDiscountTotal').value!=='' ? parseInt($('fDiscountTotal').value,10) : null,
    pointsEarned: $('fPointsEarned') && $('fPointsEarned').value!=='' ? parseInt($('fPointsEarned').value,10) : null,
    pointsUsed: $('fPointsUsed') && $('fPointsUsed').value!=='' ? parseInt($('fPointsUsed').value,10) : null,
    paymentMethod: $('fPaymentMethod') ? $('fPaymentMethod').value.trim() : '',
    link: pendingLink || '',
    photo: pendingPhoto,
    createdAt: Date.now()
  };
  if (editingId) {
    var old = items.find(function (x) { return x.id === editingId; });
    if (old) {
      data.createdAt = old.createdAt; /* v1.33: paga vem do interruptor do formulário */
      /* Edição sem hora no campo mantém a hora que o item já tinha
         (o campo mostra a hora do item ao abrir; isto é só a rede
         de segurança pra HTML antigo sem o campo fTime). */
      if (!data.time) data.time = old.time || '';
      data.phone = old.phone || '';
      data.photoAt = old.photoAt || null; // foto não muda na edição
      data.ocrText = old.ocrText || ''; // leitura original não muda na edição
      data.origin = old.origin || ''; // v1.28: edição NÃO troca a origem
      /* Se o nome não mudou, mantém lugar/filial; se mudou, o lugar
         passa a ser o nome novo (sem filial). */
      if (data.store === old.store) {
        data.place = old.place || '';
        data.branch = old.branch || '';
      } else {
        data.place = normalizePlaceName(data.store);
        data.branch = '';
      }
    }
    items = items.map(function (x) { return x.id === editingId ? sanitizeItem(data) || data : x; });
  } else {
    data.place = normalizePlaceName(data.store);
    /* v1.28: item novo nasce com o carimbo deste aparelho (sem
       nome configurado, nasce sem carimbo — D1). */
    data.origin = deviceName();
    /* v1.20: item que nasceu de uma leitura desviada pela trava
       herda o que a leitura original tinha achado (data da foto,
       texto do OCR, telefone, lugar/filial) — salvar mesmo assim
       não pode perder o que a leitura leu. */
    if (pendingExtracted) {
      data.photoAt = pendingExtracted.photoAt || null;
      data.ocrText = pendingExtracted.ocrText || '';
      if (pendingExtracted.phone) data.phone = pendingExtracted.phone;
      if (pendingExtracted.place) data.place = pendingExtracted.place;
      data.branch = pendingExtracted.branch || '';
      if (!data.lines.length && pendingExtracted.lines) data.lines = pendingExtracted.lines;
      ['subtotal','tax8','tax10','discountTotal','pointsEarned','pointsUsed'].forEach(function(k){ if(data[k]==null && pendingExtracted[k]!=null) data[k]=pendingExtracted[k]; });
      if (!data.paymentMethod && pendingExtracted.paymentMethod) data.paymentMethod = pendingExtracted.paymentMethod;
    }
    items.push(sanitizeItem(data) || data);
  }
  var wasEditing = !!editingId;
  saveItems(items);
  toastAction(savedFeedbackText(data, wasEditing), 'Desfazer', undoSave);
  pulseHomeTotal = true;
  editingId = null; pendingPhoto = null; pendingLink = ''; pendingExtracted = null;
  /* Com ciclo configurado, volta pro período do lançamento
     (conta pelo vencimento, recibo pela data) — o total na tela
     inclui o que acabou de salvar. Sem ciclo, como sempre. */
  viewMonth = cycleCloseDay()
    ? periodOfDate(data.type === 'conta' ? (data.dueDate || data.date) : data.date)
    : { y: +(data.date.slice(0, 4)), m: (+(data.date.slice(5, 7))) - 1 };
  renderHome();
  showView('home');
}

/* ============ Salvamento automático (foto/QR) ============ */
/* Fotografou, salvou: o item entra na hora com o que a leitura achou —
   mesmo que não tenha achado nada (fica a foto e a data de hoje).
   Conferir e corrigir é opcional, depois, tocando no item no
   histórico (detalhe → Editar). */
function saveExtractedItem(data, photo, link) {
  /* v1.30: o salvamento automático da foto também ganha Desfazer
     (fotografou o papel errado, um toque e o lançamento some). */
  var undoSnap = snapshotState();
  var undoMonth = { y: viewMonth.y, m: viewMonth.m };
  var item = sanitizeItem({
    id: newId(),
    type: data.type || 'recibo',
    date: data.date || todayISO(),
    time: data.time || '',
    store: data.store || '',
    place: data.place || '',
    branch: data.branch || '',
    phone: data.phone || '',
    amount: data.amount != null ? data.amount : 0,
    tendered: data.tendered != null ? data.tendered : 0,
    change: data.change != null ? data.change : 0,
    category: data.type === 'recibo' ? (data.category || 'Outros') : 'Outros',
    dueDate: data.dueDate || null,
    validUntil: data.validUntil || null,
    paid: false,
    note: data.note || '',
    lines: data.lines || [], subtotal: data.subtotal, tax8: data.tax8, tax10: data.tax10,
    discountTotal: data.discountTotal, pointsEarned: data.pointsEarned, pointsUsed: data.pointsUsed,
    paymentMethod: data.paymentMethod || '',
    link: link || '',
    photo: photo || null,
    photoAt: data.photoAt || null,
    ocrText: data.ocrText || '',
    /* v1.28: salvamento automático também carimba a origem. */
    origin: deviceName(),
    createdAt: Date.now()
  });
  items.push(item);
  saveItems(items);
  viewMonth = cycleCloseDay()
    ? periodOfDate(item.type === 'conta' ? (item.dueDate || item.date) : item.date)
    : { y: +(item.date.slice(0, 4)), m: (+(item.date.slice(5, 7))) - 1 };
  pulseHomeTotal = true;
  renderHome();
  showView('home');
  var summary = savedFeedbackText(item, false) + ' ' + (item.store || TYPES[item.type]);
  toastAction(summary + ' — se algo estiver errado, toque no item pra corrigir.', 'Desfazer', function () {
    restoreState(undoSnap);
    viewMonth = undoMonth;
    renderHome();
    toast('Desfeito.');
  });
  return item;
}

/* ============ Foto + OCR ============ */
/* v1.21: a foto GUARDADA tem teto — até 1280px no maior lado e
   mirando ≤ ~180 KB de JPEG. Se a primeira codificação (0,72)
   passar do alvo, a qualidade cai em degraus e, por último, o
   tamanho encolhe, até caber. A leitura (OCR/IA) não perde nada:
   o OCR usa a cópia grande separada, feita do arquivo original
   (makeOcrSource), e 1280px segue legível pra IA. Fotos já
   guardadas NÃO passam por aqui — nunca são reencodadas. */
var PHOTO_MAX_DIM = 1280;
var PHOTO_TARGET_BYTES = 180 * 1024;
function dataUrlBytes(u) {
  if (!u) return 0;
  var i = u.indexOf(',');
  var b64 = i >= 0 ? u.slice(i + 1) : u;
  return Math.floor(b64.length * 3 / 4);
}
function encodeStoredPhoto(img, w, h) {
  var canvas = document.createElement('canvas');
  var cw = Math.max(1, w), ch = Math.max(1, h);
  var quality = 0.72;
  var url = '';
  for (var attempt = 0; attempt < 10; attempt++) {
    canvas.width = cw; canvas.height = ch;
    canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
    url = canvas.toDataURL('image/jpeg', quality);
    if (dataUrlBytes(url) <= PHOTO_TARGET_BYTES) break;
    if (quality > 0.45) {
      quality = Math.max(0.42, Math.round((quality - 0.14) * 100) / 100);
    } else {
      cw = Math.max(320, Math.round(cw * 0.82));
      ch = Math.max(320, Math.round(ch * 0.82));
      quality = 0.62;
    }
  }
  return url;
}
function downscaleImage(file, cb) {
  var url = URL.createObjectURL(file);
  var img = new Image();
  img.onload = function () {
    var w = img.naturalWidth, h = img.naturalHeight;
    var scale = Math.min(1, PHOTO_MAX_DIM / Math.max(w, h));
    var cw = Math.round(w * scale), ch = Math.round(h * scale);
    URL.revokeObjectURL(url);
    cb(encodeStoredPhoto(img, cw, ch));
  };
  img.onerror = function () { URL.revokeObjectURL(url); toast('Não consegui abrir essa imagem.'); };
  img.src = url;
}

/* v1.15: cópia SÓ pra leitura (OCR), bem maior que a foto guardada.
   A foto salva é a versão leve (v1.21: até 1280px, ≤ ~180 KB),
   mas recibo comprido fotografado de longe — letra miúda, como o
   Ito-Yokado de 2026-11-23 — some na versão de 1200px; o OCR lê
   esta cópia de até 3000px feita do arquivo original. Devolve null
   quando a foto já é pequena (a guardada serve de fonte). */
var OCR_SOURCE_MAX = 3000;
function makeOcrSource(file, cb) {
  var url;
  try { url = URL.createObjectURL(file); } catch (e) { cb(null); return; }
  var img = new Image();
  img.onload = function () {
    try {
      var w = img.naturalWidth, h = img.naturalHeight;
      var scale = Math.min(1, OCR_SOURCE_MAX / Math.max(w, h));
      if (!w || !h || scale >= 0.99) { URL.revokeObjectURL(url); cb(null); return; }
      var cv = document.createElement('canvas');
      cv.width = Math.round(w * scale);
      cv.height = Math.round(h * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cb(cv.toDataURL('image/jpeg', 0.85));
    } catch (e) { URL.revokeObjectURL(url); cb(null); }
  };
  img.onerror = function () { URL.revokeObjectURL(url); cb(null); };
  img.src = url;
}
/* ============ Preparação da foto pro OCR (v1.5) ============
   A foto crua reprova: o recibo é uma faixa clara e estreita sobre
   um fundo escuro e texturizado, e o Tesseract perde a segmentação
   (o fundo vira páginas de ruído e o texto miúdo some). A preparação:
   1. acha a faixa do papel pelo brilho médio das colunas/linhas;
   2. gera variantes em cinza com contraste esticado e borda branca,
      em escalas e recortes diferentes (cabeçalho, recibo inteiro,
      zona dos totais) — cada passada lê melhor uma parte;
   3. lê as variantes com PSM 4 e junta os textos pra extração. */

/* Acha a caixa do papel (recorte "solto" e "folgado") ou null.
   Analisa uma cópia de 200px de largura: papel é a maior sequência
   de colunas/linhas com brilho médio acima do meio-termo. */
function detectPaperBoxes(img) {
  var W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) return null;
  var aw = 200, ah = Math.max(1, Math.round(H * aw / W));
  var cv = document.createElement('canvas');
  cv.width = aw; cv.height = ah;
  var cx = cv.getContext('2d');
  cx.drawImage(img, 0, 0, aw, ah);
  var data;
  try {
    data = cx.getImageData(0, 0, aw, ah).data;
  } catch (e) { return null; }
  function lum(x, y) {
    var p = (y * aw + x) * 4;
    return (data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000;
  }
  function axisRun(means) {
    var mn = Infinity, mx = -Infinity, i;
    for (i = 0; i < means.length; i++) {
      if (means[i] < mn) mn = means[i];
      if (means[i] > mx) mx = means[i];
    }
    if (mx < 140) return null;
    var thr = (mn + mx) / 2;
    var best = null, cur = null;
    for (i = 0; i < means.length; i++) {
      if (means[i] > thr && cur === null) cur = i;
      if ((means[i] <= thr || i === means.length - 1) && cur !== null) {
        var end = (means[i] <= thr) ? i : i + 1;
        if (!best || end - cur > best[1] - best[0]) best = [cur, end];
        cur = null;
      }
    }
    if (!best) return null;
    var len = best[1] - best[0];
    if (len < means.length * 0.25 || len >= means.length * 0.97) return null;
    return best;
  }
  var colMeans = [], rowMeans = [], x, y, s;
  for (x = 0; x < aw; x++) {
    s = 0;
    for (y = 0; y < ah; y++) s += lum(x, y);
    colMeans.push(s / ah);
  }
  for (y = 0; y < ah; y++) {
    s = 0;
    for (x = 0; x < aw; x++) s += lum(x, y);
    rowMeans.push(s / aw);
  }
  var runX = axisRun(colMeans), runY = axisRun(rowMeans);
  function toBox(rx, ry, padFrac) {
    var x0 = rx ? rx[0] : 0, x1 = rx ? rx[1] : aw;
    var y0 = ry ? ry[0] : 0, y1 = ry ? ry[1] : ah;
    var px = Math.round((x1 - x0) * padFrac), py = Math.round((y1 - y0) * padFrac);
    x0 = Math.max(0, x0 - px); x1 = Math.min(aw, x1 + px);
    y0 = Math.max(0, y0 - py); y1 = Math.min(ah, y1 + py);
    return {
      x: Math.round(x0 / aw * W), y: Math.round(y0 / ah * H),
      w: Math.round((x1 - x0) / aw * W), h: Math.round((y1 - y0) / ah * H)
    };
  }
  if (!runX && !runY) return null;
  return { tight: toBox(runX, runY, 0.06), wide: toBox(runX, runY, 0.12) };
}

/* Desenha o recorte em cinza, com contraste esticado (mín/máx) e
   borda branca, escalado pra largura alvo (altura máx. 3600px).
   v1.15: com `binarize`, aplica limiar de Otsu depois do contraste
   (preto/branco puros) — em letra miúda ou térmica desbotada, o
   motor lê a versão binarizada onde a cinza falha. */
function makeOcrVariant(img, box, targetW, binarize) {
  var scale = targetW / box.w;
  if (box.h * scale > 3600) scale = 3600 / box.h;
  var w = Math.max(50, Math.round(box.w * scale));
  var h = Math.max(50, Math.round(box.h * scale));
  var cv = document.createElement('canvas');
  cv.width = w + 48; cv.height = h + 48;
  var cx = cv.getContext('2d');
  cx.fillStyle = '#ffffff';
  cx.fillRect(0, 0, cv.width, cv.height);
  cx.drawImage(img, box.x, box.y, box.w, box.h, 24, 24, w, h);
  var id = cx.getImageData(0, 0, cv.width, cv.height);
  var d = id.data;
  var mn = 255, mx = 0, i, g;
  for (i = 0; i < d.length; i += 4) {
    g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    d[i] = g;
    if (g < mn) mn = g;
    if (g > mx) mx = g;
  }
  var range = mx - mn;
  for (i = 0; i < d.length; i += 4) {
    var v = d[i];
    if (range >= 30) v = Math.max(0, Math.min(255, (v - mn) * 255 / range));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  if (binarize) {
    var hist = [], totalPx = 0, sumPx = 0, t2;
    for (t2 = 0; t2 < 256; t2++) hist[t2] = 0;
    for (i = 0; i < d.length; i += 4) { hist[d[i]]++; totalPx++; sumPx += d[i]; }
    var sumB = 0, wB = 0, bestVar = -1, thr = 127;
    for (t2 = 0; t2 < 256; t2++) {
      wB += hist[t2];
      if (!wB) continue;
      var wF = totalPx - wB;
      if (!wF) break;
      sumB += t2 * hist[t2];
      var mB = sumB / wB, mF = (sumPx - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > bestVar) { bestVar = between; thr = t2; }
    }
    for (i = 0; i < d.length; i += 4) {
      var bv = d[i] > thr ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = bv;
    }
  }
  cx.putImageData(id, 0, 0);
  return cv.toDataURL('image/jpeg', 0.9);
}

function loadImageEl(src) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = reject;
    img.src = src;
  });
}

/* Lê as variantes com um worker só, trocando o PSM por passada. */
function ocrPasses(variants, onPass) {
  return Tesseract.createWorker('jpn', 1, {
    logger: function (m) {
      if (m.status === 'recognizing text' && onPass) onPass(m.progress);
    }
  }).then(function (worker) {
    var text = '';
    var chain = Promise.resolve();
    variants.forEach(function (v, idx) {
      chain = chain.then(function () {
        if (onPass) onPass(0, idx + 1, variants.length);
        return worker.setParameters({ tessedit_pageseg_mode: v.psm })
          .then(function () { return worker.recognize(v.img); })
          .then(function (res) {
            text += '\n' + ((res && res.data && res.data.text) || '');
          });
      });
    });
    return chain.then(function () {
      return worker.terminate().then(function () { return text; });
    }, function (err) {
      try { worker.terminate(); } catch (e) {/* rede/resposta falhou: segue com o que já está na tela */}
      throw err;
    });
  });
}

/* Marcadores da zona de totais: se nenhum aparece no texto
   combinado, as passadas não leram a metade de baixo do recibo. */
function hasTotalsMarkers(text) {
  return /合計|小計|対象|預|釣|税/.test(String(text || '').replace(/\s/g, ''));
}

/* v1.15: nota de qualidade do texto lido — quantos sinais de recibo
   de verdade ele carrega (marcadores de totais, valores com ¥,
   densidade de dígitos, telefone, data). DIAGNÓSTICO: a primeira
   versão da v1.15 usava a nota pra disparar a rede em quadro
   inteiro mesmo com total achado, e isso regrediu um caso bom
   (Seven 1,060 → 1,080); a rede final só roda sem total nenhum.
   A nota fica como medida objetiva nos diagnósticos (bom ≥ 20,
   quebrado ≈ 0). */
function scoreOcrText(text) {
  if (!text) return 0;
  var t = String(text).replace(/\s/g, ''), s = 0, i;
  var markers = ['合計', '小計', 'お買上計', '買上計', '対象額', '対象',
    '内税', '消費税', 'お預り', '預り', 'お釣り', '釣り', '領収'];
  for (i = 0; i < markers.length; i++) if (t.indexOf(markers[i]) >= 0) s += 3;
  var amounts = t.match(/[¥￥\\][0-9][0-9,]{1,}/g);
  if (amounts) s += Math.min(amounts.length, 6) * 2;
  var digits = t.replace(/[^0-9]/g, '').length;
  s += Math.min(Math.floor(digits / 25), 8);
  if (/0\d{1,4}-\d{2,4}-\d{3,4}/.test(t)) s += 3;
  if (/\d{4}[年\/\-]\d{1,2}[月\/\-]\d{1,2}/.test(t)) s += 3;
  return s;
}

/* Passadas de RESGATE (v1.8): a foto nova da Saizeriya — reta, bem
   iluminada — rendeu só 273 caracteres nas passadas A–D: a zona de
   totais não foi lida em nenhuma escala/PSM delas. O resgate relê
   a zona de totais em outras combinações (PSM 6 lê o bloco térmico
   denso melhor que o PSM 4 em vários motores; 1100px às vezes vence
   2200px) e a zona da data (a linha do TEL/data fica no meio do
   recibo, fora dos recortes de totais). Só roda quando precisa:
   sem marcador de totais no texto OU sem total extraído — marcador
   sozinho não basta, porque o rodapé "軽減税率対象品目" carrega
   税/対象 sem a zona de totais ter sido lida. */
function rescueVariants(img, boxes) {
  var full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  var tight = boxes ? boxes.tight : full;
  function zone(y0, y1) {
    return {
      x: tight.x, y: Math.round(tight.y + tight.h * y0),
      w: tight.w, h: Math.round(tight.h * (y1 - y0))
    };
  }
  var totals = zone(0.53, 1);
  return [
    { img: makeOcrVariant(img, totals, 1500), psm: '6' },
    { img: makeOcrVariant(img, totals, 2200), psm: '4' },
    { img: makeOcrVariant(img, totals, 2200), psm: '6' },
    { img: makeOcrVariant(img, totals, 1100), psm: '6' },
    { img: makeOcrVariant(img, zone(0.12, 0.52), 2000), psm: '6' }
  ];
}

/* Rede de segurança em QUADRO INTEIRO (v1.15): todas as variantes
   acima nascem da caixa do papel — se a detecção erra (mesa clara:
   a maior faixa brilhante é a mesa vazia, não o recibo), passadas e
   resgate leem o recorte errado e o texto sai 100% lixo, como nos
   recibos de 2026-11-23 (Ito-Yokado e OFF HOUSE: ¥0, nome lixo).
   Estas variantes ignoram a caixa: a foto inteira em cinza (PSM 4
   e 6), binarizada Otsu (PSM 6), a metade dos totais da foto
   inteira binarizada e uma esparsa (PSM 11, formato 領収証).
   Entram junto do resgate clássico; a extração — que só aceita
   valor ancorado — escolhe o que presta no texto combinado. */
function fullFrameRescueVariants(img) {
  var full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  var totalsFull = {
    x: 0, y: Math.round(full.h * 0.35),
    w: full.w, h: full.h - Math.round(full.h * 0.35)
  };
  return [
    { img: makeOcrVariant(img, full, 1600), psm: '4' },
    { img: makeOcrVariant(img, full, 1600), psm: '6' },
    { img: makeOcrVariant(img, full, 1600, true), psm: '6' },
    { img: makeOcrVariant(img, totalsFull, 1800, true), psm: '6' },
    { img: makeOcrVariant(img, full, 1600, true), psm: '11' }
  ];
}

/* Pipeline completo: prepara as variantes e lê. Se o telefone não
   sair nas passadas PSM 4, tenta uma passada extra em PSM automático
   na variante folgada (ela lê melhor a linha do TEL). Se a zona de
   totais não tiver sido lida (ou o total não tiver saído), roda as
   passadas de resgate antes de devolver o texto. */
function prepareAndOcr(dataUrl) {
  return loadImageEl(dataUrl).then(function (img) {
    var boxes = detectPaperBoxes(img);
    var full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    var tight = boxes ? boxes.tight : full;
    var wide = boxes ? boxes.wide : full;
    var totals = {
      x: tight.x, y: Math.round(tight.y + tight.h * 0.53),
      w: tight.w, h: Math.round(tight.h * 0.47)
    };
    var variants = [
      { img: makeOcrVariant(img, tight, 1100), psm: '4' },
      { img: makeOcrVariant(img, wide, 1650), psm: '4' },
      { img: makeOcrVariant(img, totals, 1500), psm: '4' }
    ];
    var totalPasses = variants.length;
    return ocrPasses(variants, function (progress, passIdx, passCount) {
      if (passIdx) {
        $('ocrStatus').textContent = 'Lendo a foto… parte ' + passIdx + ' de ' + passCount;
        $('ocrBar').style.width = Math.round((passIdx - 1) / passCount * 100) + '%';
      } else if (typeof progress === 'number') {
        $('ocrBar').style.width = Math.min(99, Math.round(progress * 100)) + '%';
      }
    }).then(function (merged) {
      if (extractPhone(merged)) return merged;
      var extra = [{ img: makeOcrVariant(img, wide, 1100), psm: '3' }];
      return ocrPasses(extra, null).then(function (t) {
        return merged + '\n' + t;
      }, function () { return merged; });
    }).then(function (merged) {
      /* v1.16: total < ¥100 é fragmento (a v1.15 já o descarta ao
         salvar) — aqui ele também conta como "sem total", pra o
         resgate rodar. Com total plausível achado, o resgate
         continua suprimido (a lição do Seven 1,060 → 1,080). */
      var amtRescue = extractMoney(merged).amount;
      if (hasTotalsMarkers(merged) && amtRescue !== null && amtRescue >= 100) {
        return merged;
      }
      $('ocrStatus').textContent = 'Lendo a foto… parte extra (totais)';
      return ocrPasses(rescueVariants(img, boxes), null).then(function (t) {
        return merged + '\n' + t;
      }, function () { return merged; });
    }).then(function (merged) {
      /* v1.15: rede em quadro inteiro — SÓ quando nem as passadas
         clássicas nem o resgate acharam total nenhum. A primeira
         versão rodava a rede também com total achado e texto
         "fraco" (scoreOcrText) e REGREDIU um caso bom: no Seven, a
         passada nova leu o total 1,060 como "合計 \1.080" (6→8) e o
         valor errado venceu o certo, ancorado em 3 linhas do texto
         clássico. Sem total nenhum, o risco inverte: leitura a mais
         é bem-vinda, porque a extração só aceita valor ancorado.
         v1.16: total < ¥100 conta como sem total (fragmento). */
      var amtFull16 = extractMoney(merged).amount;
      if (amtFull16 !== null && amtFull16 >= 100) return merged;
      $('ocrStatus').textContent = 'Lendo a foto… tentando o quadro inteiro';
      return ocrPasses(fullFrameRescueVariants(img), null).then(function (t) {
        return merged + '\n' + t;
      }, function () { return merged; });
    });
  });
}

/* dataUrl = foto GUARDADA (1200px); ocrDataUrl = cópia grande só
   pra leitura (v1.15) — o item salva sempre a guardada. */
/* v1.20: fim de uma leitura por foto. Sem duplicado, salva sozinho
   como sempre. COM duplicado, a trava não deixa o salvamento ser
   silencioso: abre a tela de revisão com os dados da leitura, o
   aviso de duplicado e o Salvar travado — ele confere e decide
   (cancelar, ou "salvar mesmo assim" no aviso). */
function saveOrReviewExtracted(data, photo) {
  if (findDuplicateReceipt(items, data, null)) {
    openReview(data, photo, '');
    pendingExtracted = data; // openReview zera; a leitura é esta
    checkDuplicateForm();
    toast('⚠️ Parece que este recibo já foi lançado — confira antes de salvar.');
    return null;
  }
  return saveExtractedItem(data, photo, '');
}

function runOCR(dataUrl, ocrDataUrl) {
  var ocrSrc = ocrDataUrl || dataUrl;
  var box = $('ocrBox');
  box.classList.remove('hidden');
  $('ocrStatus').textContent = 'Preparando a foto…';
  $('ocrBar').style.width = '5%';
  if (typeof Tesseract === 'undefined' || !Tesseract.createWorker) {
    box.classList.add('hidden');
    saveExtractedItem({ type: 'recibo', date: todayISO(), category: 'Outros', photoAt: pendingPhotoAt }, dataUrl, '');
    return;
  }
  prepareAndOcr(ocrSrc).then(function (text) {
    box.classList.add('hidden');
    var data = extractFromText(text);
    /* v1.15: total < ¥100 vindo de leitura fracassada é fragmento
       (um dígito solto numa linha de 合計 destruída — a Saizeriya
       desbotada de 2026-11-23 rendeu "7"), não total: fica "não
       lido", como manda a regra de nunca inventar valor. */
    if (data.amount != null && data.amount < 100) data.amount = null;
    data.photoAt = pendingPhotoAt;
    data.ocrText = text;
    saveOrReviewExtracted(data, dataUrl);
  }).catch(function () {
    /* Plano B: leitura simples, como era antes da v1.5. */
    Tesseract.recognize(ocrSrc, 'jpn', {
      logger: function (m) {
        if (m.status === 'recognizing text') {
          $('ocrBar').style.width = Math.round(m.progress * 100) + '%';
          $('ocrStatus').textContent = 'Lendo a foto… ' + Math.round(m.progress * 100) + '%';
        }
      }
    }).then(function (res) {
      box.classList.add('hidden');
      var text = (res && res.data && res.data.text) || '';
      var data = extractFromText(text);
      if (data.amount != null && data.amount < 100) data.amount = null;
      data.photoAt = pendingPhotoAt;
      data.ocrText = text;
      saveOrReviewExtracted(data, dataUrl);
    }).catch(function () {
      box.classList.add('hidden');
      saveExtractedItem({ type: 'recibo', date: todayISO(), category: 'Outros', photoAt: pendingPhotoAt }, dataUrl, '');
    });
  });
}
/* v1.22: primeira leitura DIRETO pela IA. A foto capturada/escolhida
   no modo "✨ Adicionar com IA" vai pra ponte (callAiRead) e o
   resultado abre a tela de revisão pra conferir antes de salvar —
   nada é salvo sem revisão, como nas outras leituras por IA.
   pendingExtracted guarda a leitura (openReview zera), pro item
   nascer com o photoAt certo se ele salvar — mesmo padrão do desvio
   da trava de duplicado (v1.20), inclusive a checagem de duplicado
   do formulário. Falha da ponte/IA NÃO perde a foto: avisa e cai pra
   leitura no aparelho (OCR), igual ao fallback da v1.18 no detalhe. */
function runAiAdd(photo, file) {
  var box = $('ocrBox');
  var showStatus = function () {
    if (box) box.classList.remove('hidden');
    $('ocrStatus').textContent = '✨ Lendo com IA… pode demorar';
    $('ocrBar').style.width = '40%';
  };
  var hideStatus = function () { if (box) box.classList.add('hidden'); };
  var fallbackOcr = function (msg) {
    /* v1.33: sem IA, NUNCA OCR silencioso — avisa e abre o
       lançamento manual com a foto guardada pra ele preencher. */
    hideStatus();
    toast(msg + ' Preencha na mão — a foto fica guardada.');
    var data = { type: addDoor && addDoor !== 'transferencia' ? addDoor : 'recibo',
      date: todayISO(), category: 'Outros', photoAt: pendingPhotoAt };
    openReview(data, photo, '', null);
    pendingExtracted = data;
  };
  var c = driveConfig();
  if (!c.url || !c.key) {
    fallbackOcr('Pra ler com IA, configure a ponte da nuvem (tela Backup).');
    return;
  }
  showStatus();
  callAiRead(photo).then(function (leitura) {
    hideStatus();
    var data = aiReadingToFormData(leitura, null);
    data.photoAt = pendingPhotoAt;
    openReview(data, photo, '', null);
    pendingExtracted = data; // openReview zera; a leitura é esta
    checkDuplicateForm();
    toast('Leitura por IA pronta — confira tudo antes de salvar.');
  }).catch(function (err) {
    var code = err && err.code;
    if (code === 'sem_chave' || code === 'ai_nao_configurada') fallbackOcr('A leitura por IA ainda não foi ativada na ponte.');
    else if (code === 'unauthorized') fallbackOcr('❌ A ponte recusou a chave (confira em Backup → Nuvem).');
    else if (code === 'consent_declined') fallbackOcr('Leitura por IA cancelada.');
    else if (code === 'rede') fallbackOcr('Sem conexão com a ponte.');
    else fallbackOcr('A leitura por IA não respondeu.');
  });
}

function handlePhotoFile(file) {
  if (!file) return;
  /* EXIF primeiro: o downscale (canvas) apaga os metadados. */
  readPhotoAt(file, function (photoAt) {
    pendingPhotoAt = photoAt;
    downscaleImage(file, function (dataUrl) {
      /* v1.22: vindo do "✨ Adicionar com IA", a foto vai direto pra
         IA (sem OCR no aparelho) e abre a revisão. */
      /* v1.33: toda foto lê com IA (atalho, botão da Início,
         câmera e galeria) — leitura simples não existe mais. */
      aiAddMode = false;
      runAiAdd(dataUrl, file);
    });
  });
}

/* ============ QR Code ============ */
var qrStream = null, qrRAF = null, qrDetector = null;
function stopQR() {
  if (qrRAF) cancelAnimationFrame(qrRAF);
  qrRAF = null;
  if (qrStream) { qrStream.getTracks().forEach(function (t) { t.stop(); }); qrStream = null; }
  $('qrOverlay').classList.add('hidden');
}
function handleQRText(text) {
  stopQR();
  var isUrl = /^https?:\/\//i.test(text.trim());
  if (isUrl) {
    saveExtractedItem({ type: 'recibo', date: todayISO(), category: 'Outros' }, null, text.trim());
  } else {
    var data = extractFromText(text);
    if (data.amount == null && !data.store) data.note = text.slice(0, 300);
    saveExtractedItem(data, null, '');
  }
}
function startQR() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Câmera não disponível neste aparelho/navegador.');
    return;
  }
  $('qrOverlay').classList.remove('hidden');
  $('qrStatus').textContent = 'Aponte a câmera para o QR Code…';
  qrDetector = null;
  if ('BarcodeDetector' in window) {
    try { qrDetector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { qrDetector = null; }
  }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(function (stream) {
      qrStream = stream;
      var video = $('qrVideo');
      video.srcObject = stream;
      video.play();
      var canvas = $('qrCanvas');
      var ctx = canvas.getContext('2d');
      function tick() {
        if (!qrStream) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          if (qrDetector) {
            qrDetector.detect(video).then(function (codes) {
              if (codes && codes.length) { handleQRText(codes[0].rawValue || ''); return; }
              qrRAF = requestAnimationFrame(tick);
            }).catch(function () { qrRAF = requestAnimationFrame(tick); });
            return;
          }
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (typeof jsQR !== 'undefined' && canvas.width) {
            var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            var code = jsQR(img.data, img.width, img.height);
            if (code && code.data) { handleQRText(code.data); return; }
          }
        }
        qrRAF = requestAnimationFrame(tick);
      }
      qrRAF = requestAnimationFrame(tick);
    })
    .catch(function () {
      stopQR();
      toast('Sem acesso à câmera. Verifique a permissão do navegador.');
    });
}

/* ============ Backup ============ */
/* O backup carrega os itens e, desde a v1.28, a lista de lápides
   (`deleted`). Link/chave da nuvem (rec-drive*) vivem em outras
   chaves do localStorage e nunca entram neste arquivo; na
   importação, só os campos `items` e `deleted` são lidos (e cada
   item passa pela lista branca do sanitizeItem), então nada de
   configuração viaja junto. */
function buildBackupPayload() {
  return {
    app: 'recibos-jp', version: 1, exportedAt: new Date().toISOString(),
    items: items, deleted: tombstones,
    futuro: (typeof futuro !== 'undefined') ? futuro : undefined
  };
}
function exportBackup() {
  var payload = JSON.stringify(buildBackupPayload(), null, 1);
  var blob = new Blob([payload], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'recibos-jp-backup-' + todayISO() + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast('Backup exportado ✔');
}
/* ============ Exportar Excel (.xlsx) — v1.24 ============
   Regra dele (2026-11-29): todo app Salro ganha o botão
   "Exportar Excel (.xlsx)", gerando a planilha NO APARELHO a
   partir dos dados do próprio app, com números de verdade e
   totais conferíveis. Aqui são duas planilhas:
   - "Lançamentos": todos os itens, por data; a linha final soma
     recibos + contas (promoção é vitrine, não é dinheiro gasto —
     fica fora do total, como na tela inicial; transferência
     entre as próprias contas, v1.29, também é movimentação,
     não gasto — fora do total, com a rota na coluna da loja).
   - "Resumo mensal": por mês, gastos (recibos, pela data) e
     despesas (contas, pelo vencimento) — a MESMA regra do total
     da tela inicial, então os números batem com o app.
   buildXlsx monta o arquivo sem biblioteca: ZIP gravado (store)
   + XML das planilhas, a mesma abordagem da Salro Central. */
function excelSheets() {
  var rows = [['Data', 'Tipo', 'Loja / conta', 'Categoria', 'Valor (¥)', 'Vencimento', 'Paga']];
  var sorted = items.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
  var totalDinheiro = 0;
  sorted.forEach(function (it) {
    var amount = Number(it.amount) || 0;
    if (it.type === 'recibo' || it.type === 'conta') totalDinheiro += amount;
    rows.push([
      it.date || '',
      TYPES[it.type] || it.type || '',
      /* v1.29: transferência não tem loja — a coluna mostra a rota. */
      it.type === 'transferencia' ? transferRoute(it) : (it.store || ''),
      it.category || '',
      amount,
      it.type === 'conta' ? (it.dueDate || '') : (it.type === 'promocao' ? (it.validUntil || '') : ''),
      it.type === 'conta' ? (it.paid ? 'sim' : 'não') : ''
    ]);
  });
  if (sorted.length) rows.push(['Total — recibos + contas', '', '', '', totalDinheiro, '', '']);

  var byMonth = {};
  items.forEach(function (it) {
    var key = null, campo = null;
    if (it.type === 'recibo') { key = periodKeyOf(it.date); campo = 'gastos'; }
    else if (it.type === 'conta') { key = periodKeyOf(it.dueDate || it.date); campo = 'despesas'; }
    if (!key || !campo) return;
    if (!byMonth[key]) byMonth[key] = { gastos: 0, despesas: 0 };
    byMonth[key][campo] += Number(it.amount) || 0;
  });
  var cicloExcel = cycleCloseDay();
  var mrows = [[cicloExcel ? 'Período (ciclo)' : 'Mês', 'Gastos — recibos (¥)', 'Despesas — contas (¥)', 'Total (¥)']];
  var totG = 0, totD = 0;
  Object.keys(byMonth).sort().forEach(function (key) {
    var g = byMonth[key].gastos, d = byMonth[key].despesas;
    totG += g; totD += d;
    var rotuloPeriodo = monthLabel(+(key.slice(0, 4)), +(key.slice(5, 7)) - 1) +
      (cicloExcel ? ' (' + periodRangeLabel(+(key.slice(0, 4)), +(key.slice(5, 7)) - 1) + ')' : '');
    mrows.push([rotuloPeriodo, g, d, g + d]);
  });
  if (mrows.length > 1) mrows.push(['Total geral', totG, totD, totG + totD]);

  /* v1.34-dev: distribuição por categoria com % como número real
     (só ¥ — este app não mistura moeda) + abas do Futuro. */
  var byCatAll = {}, totalCat = 0;
  items.forEach(function (it) {
    if (it.type !== 'recibo' && it.type !== 'conta') return;
    byCatAll[it.category] = (byCatAll[it.category] || 0) + (Number(it.amount) || 0);
    totalCat += Number(it.amount) || 0;
  });
  var crows = [['Categoria', 'Valor (¥)', '% do total']];
  Object.keys(byCatAll).sort(function (a, b) { return byCatAll[b] - byCatAll[a]; }).forEach(function (c) {
    crows.push([c, byCatAll[c],
      (typeof porcentoNumero === 'function' && porcentoNumero(byCatAll[c], totalCat) != null)
        ? { v: porcentoNumero(byCatAll[c], totalCat), fmt: 'pct' } : '']);
  });
  if (crows.length > 1) crows.push(['Total', totalCat, { v: 1, fmt: 'pct' }]);
  var lrows = [['Data','Loja','Produto (JP)','Produto (PT)','Qtd','Preço unit. (¥)','Total linha (¥)','Desconto (¥)','Imposto %','JAN','Validade','Garantia']];
  sorted.forEach(function(it){ sanitizeLines(it.lines).forEach(function(l){
    lrows.push([it.date||'',it.store||'',l.nameJp,l.namePt,l.qty==null?'':l.qty,l.unitPrice==null?'':l.unitPrice,l.lineTotal==null?'':l.lineTotal,l.discount==null?'':l.discount,l.taxRate==null?'':l.taxRate,l.jan,l.expiry||'',l.warranty]);
  }); });
  var sheets = [
    { name: 'Lançamentos', rows: rows },
    { name: 'Produtos', rows: lrows },
    { name: 'Resumo mensal', rows: mrows },
    { name: 'Categorias', rows: crows }
  ];
  if (typeof futuroExcelSheets === 'function') sheets = sheets.concat(futuroExcelSheets());
  return sheets;
}
function buildXlsx(sheets) {
  function escX(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function colRef(i) {
    var s = '', n = i + 1;
    while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function sheetXml(rows) {
    var body = rows.map(function (row, ri) {
      return '<row r="' + (ri + 1) + '">' + row.map(function (cell, ci) {
        var ref = colRef(ci) + (ri + 1);
        if (cell && typeof cell === 'object' && cell.fmt === 'pct' && isFinite(cell.v))
          return '<c r="' + ref + '" s="1"><v>' + cell.v + '</v></c>';
        if (typeof cell === 'number' && isFinite(cell)) return '<c r="' + ref + '"><v>' + cell + '</v></c>';
        if (cell === '' || cell == null) return '<c r="' + ref + '"/>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escX(cell) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + body + '</sheetData></worksheet>';
  }
  var names = sheets.map(function (s, i) { return s.name || ('Planilha ' + (i + 1)); });
  var files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + names.map(function (n, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map(function (n, i) { return '<sheet name="' + escX(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
    { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + names.map(function (n, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' }
  ];
  sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s.rows || []) }); });
  var enc = new TextEncoder();
  if (!buildXlsx._crc) {
    var t = [];
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
    buildXlsx._crc = t;
  }
  var crcTable = buildXlsx._crc;
  function crc32(bytes) { var c = 0xFFFFFFFF; for (var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }
  var chunks = [];
  var central = [];
  var offset = 0;
  files.forEach(function (f) {
    var nameB = enc.encode(f.name);
    var dataB = enc.encode(f.data);
    var crc = crc32(dataB);
    var local = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(dataB.length), u32(dataB.length), u16(nameB.length), u16(0)));
    chunks.push(local, nameB, dataB);
    central.push({ nameB: nameB, crc: crc, size: dataB.length, offset: offset });
    offset += local.length + nameB.length + dataB.length;
  });
  var cdSize = 0;
  central.forEach(function (cd) {
    var rec = new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(cd.crc), u32(cd.size), u32(cd.size), u16(cd.nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(cd.offset)));
    chunks.push(rec, cd.nameB);
    cdSize += rec.length + cd.nameB.length;
  });
  chunks.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(offset), u16(0))));
  var totalLen = chunks.reduce(function (s, ch) { return s + ch.length; }, 0);
  var out = new Uint8Array(totalLen);
  var p = 0;
  chunks.forEach(function (ch) { out.set(ch, p); p += ch.length; });
  return out;
}
function exportExcel() {
  var bytes = buildXlsx(excelSheets());
  var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'recibos-jp-' + todayISO() + '.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  toast('Planilha exportada ✔');
}
/* Junta o que veio de fora (arquivo importado ou nuvem) com o
   estado local. Desde a v1.28 a junção obedece às lápides, na
   ordem obrigatória: (1) une as lápides recebidas às locais;
   (2) remove dos itens locais todo id lapidado; (3) junta os
   itens recebidos FILTRANDO qualquer id lapidado — lápide
   vence presença de item, então backup velho ou nuvem atrasada
   não ressuscita o que foi excluído. Envelope antigo (sem o
   campo `deleted`) entra como lista vazia: compatível, e as
   lápides LOCAIS continuam valendo. `removed` no resultado
   conta quantos itens locais saíram pelas lápides. */
function applyIncomingItems(incoming, incomingDeleted, opts, incomingFuturo) {
  if (Array.isArray(incomingDeleted)) mergeTombstones(incomingDeleted);
  var beforeCount = items.length;
  items = items.filter(function (it) { return !isTombstoned(it.id); });
  var removed = beforeCount - items.length;
  var filtered = (Array.isArray(incoming) ? incoming : []).filter(function (raw) {
    return !(raw && raw.id && isTombstoned(String(raw.id)));
  });
  var res = mergeImport(items, filtered, opts);
  items = res.items;
  /* v1.34-dev: futuro junta por id; backup antigo (sem campo) não apaga */
  if (incomingFuturo && typeof futuroMerge === 'function') futuroMerge(incomingFuturo);
  res.removed = removed;
  /* Aplicar a nuvem não é mudança local: grava sem marcar a
     pendência de subida (v1.25) e sem agendar subida por isso —
     lápide aplicada também não dispara subida (senão os
     aparelhos entram em ping-pong de pushes). */
  var wasApplying = autoSyncApplyingRemote;
  autoSyncApplyingRemote = true;
  try { saveItems(items); } finally { autoSyncApplyingRemote = wasApplying; }
  renderBackupInfo();
  return res;
}
function importBackup(file) {
  var reader = new FileReader();
  reader.onload = function () {
    try {
      var parsed = JSON.parse(String(reader.result));
      if (parsed && parsed.app === 'meu-salario-japao' && typeof importarBackupSalario === 'function') {
        var salRes = importarBackupSalario(parsed);
        toast(salRes.ok
          ? 'Renda importada do Salário: ' + fmtYen(salRes.renda.valor) + (salRes.renda.ehEstimativa ? ' (ESTIMATIVA).' : '.')
          : salRes.motivo);
        return;
      }
      var incoming = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(incoming)) throw new Error('formato');
      /* v1.28: as lápides LOCAIS filtram a importação (backup
         velho não ressuscita excluído) e as do arquivo, se
         houver, se unem às locais. */
      var res = applyIncomingItems(incoming, Array.isArray(parsed) ? null : parsed.deleted, null, Array.isArray(parsed) ? null : parsed.futuro);
      /* Importar arquivo É mudança local (v1.25): marca a pendência
         e agenda a subida, como qualquer lançamento. */
      markDriveDirty();
      scheduleAutoSync();
      toast('Importado: ' + res.added + ' novo(s), ' + res.updated + ' atualizado(s).' +
        (res.removed ? ' ' + res.removed + ' excluído(s) em outro aparelho também saiu/saíram daqui.' : ' Nada foi apagado.'));
    } catch (e) {
      toast('Arquivo inválido. Nenhum dado foi alterado.');
    }
  };
  reader.readAsText(file);
}
function renderBackupInfo() {
  $('backupInfo').textContent = items.length + (items.length === 1 ? ' item salvo neste aparelho.' : ' itens salvos neste aparelho.');
}

/* ============ Nuvem (Google Drive) ============ */
/* Mesma ponte dos outros apps: um Apps Script na conta Google dele
   guarda UM arquivo de backup no Drive. GET ?key=&action=read devolve
   {ok, exists, updatedAt, data}; POST ?key=&action=write (corpo = o
   JSON do backup, como texto puro, pra não disparar preflight de CORS)
   devolve {ok, updatedAt}. Link e chave ficam salvos só neste aparelho
   (rec-driveUrl/rec-driveKey), fora de qualquer backup. */
function driveConfig() {
  return {
    url: String(localStorage.getItem('rec-driveUrl') || '').trim(),
    key: String(localStorage.getItem('rec-driveKey') || '').trim()
  };
}
function driveApiUrl(action) {
  var c = driveConfig();
  var sep = c.url.indexOf('?') >= 0 ? '&' : '?';
  return c.url + sep + 'key=' + encodeURIComponent(c.key) + '&action=' + action;
}
function driveSetStatus(msg) {
  var el = $('driveStatus');
  if (el) el.textContent = msg;
}
function driveFmtWhen(ts) {
  var n = Number(ts || 0);
  return n > 0 ? new Date(n).toLocaleString('pt-BR') : 'nunca';
}
function driveRenderSync() {
  var el = $('driveSync');
  if (el) el.textContent = 'Envio: ' + driveFmtWhen(localStorage.getItem('rec-driveLastUp')) +
    ' · Baixa: ' + driveFmtWhen(localStorage.getItem('rec-driveLastDown'));
  renderSyncStatus();
}
/* v1.33.2: indicador visível logo abaixo do topo, em todas as
   telas — sincronizado ou pendente sem precisar abrir o Backup.
   Sem nuvem configurada, some (sem poluição visual). Com HTML
   antigo em cache, o elemento é criado aqui. */
function renderSyncStatus() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  var el = document.getElementById('syncStatus');
  if (!el) {
    var main = document.querySelector && document.querySelector('main');
    if (!main || !document.createElement) return;
    el = document.createElement('p');
    el.id = 'syncStatus';
    el.className = 'sync-status hidden';
    main.insertBefore(el, main.firstChild);
  }
  if (!autoSyncConfigured()) { el.textContent = ''; el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  if (autoSyncRunning) el.textContent = '☁️ Sincronizando…';
  else if (driveIsDirty()) el.textContent = '☁️ Pendente — vai enviar sozinho';
  else {
    var last = Math.max(Number(localStorage.getItem('rec-driveLastUp') || 0),
                        Number(localStorage.getItem('rec-driveLastDown') || 0));
    el.textContent = '☁️ Sincronizado' + (last > 0
      ? ' · ' + new Date(last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  }
}
function driveSaveConfig() {
  localStorage.setItem('rec-driveUrl', String($('driveUrl').value || '').trim());
  localStorage.setItem('rec-driveKey', String($('driveKey').value || '').trim());
  driveSetStatus('✔️ Link e chave salvos neste aparelho.');
  autoSyncOnOpen();
}
/* v1.35.15 (issue #23): quadradinhos pequenos copiar/colar POR
   CAMPO — o botão gigante "Copiar acesso" (v1.35.13) saiu. Cada
   quadradinho copia/cola SÓ o seu campo (link ou chave). A chave
   continua type=password na tela, nunca é logada nem mostrada;
   copiar a chave avisa que inclui a chave secreta (senha). Colar
   aceita o texto antigo "Link do script:/Chave secreta:" e pega só
   a parte do campo. Sem permissão de clipboard, instrução manual
   na própria janelinha. */
function driveFieldMeta(kind) {
  return kind === 'key'
    ? { input: 'driveKey', storage: 'rec-driveKey', nome: 'chave secreta', rotulos: ['Chave secreta:', '- Chave:'] }
    : { input: 'driveUrl', storage: 'rec-driveUrl', nome: 'link do script', rotulos: ['Link do script:', '- Link da ponte:'] };
}
function driveExtractField(text, kind) {
  var raw = String(text || '');
  var rotulos = driveFieldMeta(kind).rotulos;
  var linhas = raw.split(/\r?\n/);
  for (var i = 0; i < linhas.length; i++) {
    var linha = linhas[i].trim();
    for (var j = 0; j < rotulos.length; j++) {
      if (linha.indexOf(rotulos[j]) === 0) return linha.slice(rotulos[j].length).trim();
    }
  }
  return raw.trim();
}
function driveCopyField(kind) {
  var st = $('driveCopyStatus');
  var meta = driveFieldMeta(kind);
  var el = $(meta.input);
  var value = String(((el && el.value) || localStorage.getItem(meta.storage) || '')).trim();
  if (!value) {
    if (st) st.textContent = 'Nada para copiar: o campo ' + meta.nome + ' está vazio. Cole o valor e toque em Salvar link e chave primeiro.';
    return;
  }
  var done = function () {
    if (!st) return;
    st.textContent = kind === 'key'
      ? '✔ Chave copiada — inclui a chave secreta, trate como senha: cole só na Central ou no seu próprio aparelho, nunca em grupos ou com outras pessoas.'
      : '✔ Link copiado. Cole na Central ou no seu próprio aparelho.';
  };
  var fallback = function () {
    var ta = document.createElement('textarea');
    ta.value = value;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); }
    catch (e) { if (st) st.textContent = 'Não consegui copiar automaticamente. Toque e segure na janelinha e escolha Copiar, sem mostrar pra ninguém.'; }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value).then(done, fallback);
  } else fallback();
}
function drivePasteField(kind) {
  var st = $('driveCopyStatus');
  var meta = driveFieldMeta(kind);
  var el = $(meta.input);
  var manual = function () {
    if (el) { el.focus(); if (el.select) el.select(); }
    if (st) st.textContent = 'O aparelho não deixou colar sozinho. Toque e segure na janelinha do ' + meta.nome + ' e escolha Colar. Depois toque em Salvar link e chave.';
  };
  var aplicar = function (text) {
    var value = driveExtractField(text, kind);
    if (!value) { manual(); return; }
    if (el) el.value = value;
    if (st) st.textContent = '✔ ' + (kind === 'key' ? 'Chave colada (continua escondida).' : 'Link colado.') + ' Toque em Salvar link e chave para guardar neste aparelho.';
  };
  if (navigator.clipboard && navigator.clipboard.readText) {
    navigator.clipboard.readText().then(aplicar, manual);
  } else manual();
}
/* Salro Link (v1.17): texto de conexão que o dono cola no assistente
   dele (Muse), pra ele ler e lançar neste app pela mesma ponte. */
function linkPromptText(url, key) {
  return [
    'Você agora está conectado ao meu app Salro Recibos (Meus Recibos JP) (padrão Salro Link). Meus dados ficam numa ponte na nuvem, no meu próprio Google Drive:',
    '- Link da ponte: ' + url,
    '- Chave: ' + key,
    '',
    'COMO LER: faça GET em "' + url + '?action=read&key=' + key + '". A resposta é um JSON {ok, exists, updatedAt, data} — dentro de data vem o backup do app: {app: "recibos-jp", version, exportedAt, items, deleted}. items é a lista de registros: cada item é um recibo, uma conta com vencimento ou uma promoção fotografada, com a data do recibo (date), a data da foto (photoAt), o valor total, o local, a categoria e, nas contas, o vencimento (dueDate). Um item também pode ter type "transferencia" (v1.29): é dinheiro que ele moveu entre as PRÓPRIAS contas, com fromAccount (de onde saiu) e toAccount (pra onde foi) — NÃO é gasto nem receita, não entra em total nenhum; leia como movimentação entre contas. deleted é a lista de lápides de exclusão: pares {id, at} dos registros que foram excluídos num aparelho.',
    'COMO ESCREVER: primeiro leia o estado atual; aplique a alteração sobre ele; depois faça POST em "' + url + '?action=write&key=' + key + '" com o backup COMPLETO atualizado (corpo JSON, content-type text/plain). Nunca envie um backup parcial — a escrita substitui o arquivo inteiro. Confirme a escrita com um novo GET e compare o que voltou.',
    'EXCLUSÕES: preserve o campo "deleted" INTEIRO ao regravar o backup — sem ele, um registro já excluído volta a aparecer nos aparelhos. Para excluir um registro de verdade, remova o item de items E acrescente {id: <id do item>, at: <agora em ms>} à lista deleted.',
    '',
    'REGRAS DE SEGURANÇA (obrigatórias):',
    '1. Nunca sobrescreva um backup com MENOS itens do que o que você leu, sem me avisar antes.',
    '2. Ao juntar dados, una pelos IDs dos itens — nunca apague um item que você não criou.',
    '3. Nunca mostre a minha chave em respostas, arquivos ou registros; ela é uma senha.',
    '4. Os registros são fiéis ao recibo: a data principal é a data DO RECIBO (a data da foto fica separada, em photoAt). O que não der para ler com segurança fica em branco, nunca inventado — e nunca salve um subtotal sem imposto como se fosse o total.',
    '5. Valores em ienes (¥) e em reais (R$) sempre separados; se converter, diga a taxa usada.',
    '',
    'Para confirmar que entendeu: leia a ponte agora e me diga quantos itens encontrou, de que período eles são e quais contas estão para vencer.'
  ].join('\n');
}
function linkCopyText() {
  var st = $('linkStatus');
  var c = driveConfig();
  if (!c.url || !c.key) {
    if (st) st.textContent = 'Configure a nuvem acima primeiro: cole o link e a chave da ponte e toque em Salvar link e chave.';
    return;
  }
  var text = linkPromptText(c.url, c.key);
  var done = function () { if (st) st.textContent = 'Texto de conexão copiado ✔ Agora é só colar numa conversa com o seu Muse.'; };
  var fallback = function () {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); }
    catch (e) { if (st) st.textContent = 'Não consegui copiar automaticamente. Tente de novo.'; }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else fallback();
}
function driveFetchJson(url, options) {
  var p;
  try { p = fetch(url, options); } catch (e) { p = Promise.reject(e); }
  return p.then(function (res) {
    return res.json().catch(function () { return null; });
  }).then(function (body) {
    if (!body || body.ok !== true) {
      if (body && body.error === 'unauthorized') throw new Error('unauthorized');
      throw new Error('network');
    }
    return body;
  }).catch(function (e) {
    if (e && e.message === 'unauthorized') throw e;
    throw new Error('network');
  });
}
function driveErrorToast(e) {
  toast(e && e.message === 'unauthorized'
    ? '❌ O script recusou a chave. Confira se a chave salva aqui é igual à chave do script.'
    : '❌ Não consegui falar com o script. Confira o link e a conexão com a internet.');
}
function driveUpload() {
  var c = driveConfig();
  if (!c.url || !c.key) { toast('Primeiro cole o link do script e a chave secreta, e toque em Salvar.'); return; }
  driveSetStatus('Enviando pra nuvem…');
  driveFetchJson(driveApiUrl('write'), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(buildBackupPayload())
  }).then(function (r) {
    localStorage.setItem('rec-driveLastUp', String(Date.now()));
    if (r.updatedAt) localStorage.setItem('rec-driveRemoteAt', String(r.updatedAt));
    clearDriveDirty(); /* v1.25: envio manual confirmado quita a pendência */
    driveSetStatus('✔️ Backup enviado pra nuvem com ' + items.length + (items.length === 1 ? ' item.' : ' itens.'));
    toast('Backup enviado pra nuvem ✔');
    driveRenderSync();
    driveHideNotice();
  }).catch(function (e) {
    driveSetStatus('');
    driveErrorToast(e);
  });
}
function driveDownload() {
  var c = driveConfig();
  if (!c.url || !c.key) { toast('Primeiro cole o link do script e a chave secreta, e toque em Salvar.'); return; }
  driveSetStatus('Consultando a nuvem…');
  driveFetchJson(driveApiUrl('read'), { method: 'GET' }).then(function (r) {
    if (!r.exists || !r.data) {
      driveSetStatus('Ainda não há backup na nuvem. Envie o primeiro pelo botão de enviar.');
      return;
    }
    var data = r.data;
    if (!data || typeof data !== 'object' || data.app !== 'recibos-jp' || !Array.isArray(data.items)) {
      driveSetStatus('❌ O que veio da nuvem não é um backup válido. Nada foi alterado.');
      return;
    }
    /* Mesma junção do importar arquivo — desde a v1.28, com as
       lápides: o que foi excluído em outro aparelho sai daqui. */
    var res = applyIncomingItems(data.items, data.deleted, null, data.futuro);
    localStorage.setItem('rec-driveLastDown', String(Date.now()));
    if (r.updatedAt) localStorage.setItem('rec-driveRemoteAt', String(r.updatedAt));
    driveSetStatus('');
    driveRenderSync();
    driveHideNotice();
    renderHome();
    toast('Baixado da nuvem: ' + res.added + ' novo(s), ' + res.updated + ' atualizado(s).' +
      (res.removed ? ' ' + res.removed + ' excluído(s) em outro aparelho também saiu/saíram daqui.' : ' Nada foi apagado.'));
  }).catch(function (e) {
    driveSetStatus('');
    driveErrorToast(e);
  });
}
function driveShowNotice(iso) {
  var box = $('driveNotice'), txt = $('driveNoticeText');
  if (!box || !txt) return;
  var d = iso ? new Date(iso) : null;
  txt.textContent = '☁️ Há um backup mais novo na nuvem (de ' +
    (d && !isNaN(d.getTime()) ? d.toLocaleString('pt-BR') : String(iso || '')) +
    '). Se quiser trazer pra este aparelho, abra Backup → “Baixar da nuvem e juntar”.';
  box.classList.remove('hidden');
}
function driveHideNotice() {
  var box = $('driveNotice');
  if (box) box.classList.add('hidden');
}
function driveCheckOnOpen() {
  var c = driveConfig();
  if (!c.url || !c.key) return;
  driveFetchJson(driveApiUrl('read'), { method: 'GET' }).then(function (r) {
    if (!r.exists || !r.updatedAt) return;
    var known = String(localStorage.getItem('rec-driveRemoteAt') || '');
    if (String(r.updatedAt) !== known) driveShowNotice(r.updatedAt);
  }).catch(function () { /* silencioso: abrir o app nunca mostra erro da nuvem */ });
}

/* ============ Sincronização automática (v1.23) ============
   Pedido dele: "sincronizar toda vez que abre" + "backup automático
   toda vez que inserir coisa nova" — sem tocar nos botões manuais,
   que continuam funcionando. Desenho:
   - ABERTURA: baixa a nuvem e junta (merge por id, nunca apaga),
     em silêncio; falha de rede não mostra erro nem trava o app.
   - MUDANÇA LOCAL: toda gravação (saveItems) agenda uma subida com
     espera de 4s (agrupa lançamentos seguidos). Ao esconder o app
     (visibilitychange), a subida pendente acontece na hora.
   - SUBIDA SEGURA: antes de postar, relê a nuvem. Se ela está
     EXATAMENTE como este aparelho viu por último (updatedAt igual
     ao guardado), posta o estado local como está — é assim que
     EXCLUSÕES se propagam. Se a nuvem mudou (outro aparelho subiu
     algo), junta primeiro e posta o resultado juntado — nunca um
     backup menor por cima de um maior, a regra de sempre. */
var autoSyncReady = false;      // true depois do sync de abertura
var autoSyncApplyingRemote = false; // true enquanto aplica a nuvem
var autoSyncRunning = false;
var autoSyncTimer = null;
var autoSyncLastPullAt = 0;     // v1.26: última puxada (throttle da volta)

/* ============ Pendência de subida (v1.25) ============
   Marca persistente de "este aparelho tem alteração que a nuvem
   ainda não tem". É a rede de segurança do auto-sync: a subida
   agendada pode morrer no meio (iOS suspendendo o app, rede
   caindo) e a falha é silenciosa de propósito — mas a MARCA fica,
   e abertura/volta ao app/nova tentativa usam a marca pra subir
   o que faltou. Sem marca, a abertura continua só baixando. */
function markDriveDirty() {
  try { localStorage.setItem('rec-driveDirty', '1'); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  renderSyncStatus();
}
function clearDriveDirty() {
  try { localStorage.removeItem('rec-driveDirty'); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  renderSyncStatus();
}
function driveIsDirty() {
  try { return !!localStorage.getItem('rec-driveDirty'); } catch (e) { return false; }
}
var autoSyncRetryTimer = null;
var autoSyncRetryCount = 0;
function scheduleAutoSyncRetry() {
  if (autoSyncRetryTimer || autoSyncRetryCount >= 5) return;
  autoSyncRetryTimer = setTimeout(function () {
    autoSyncRetryTimer = null;
    if (driveIsDirty() && autoSyncReady && autoSyncConfigured()) autoSyncPush();
  }, 20000);
}

function autoSyncConfigured() {
  var c = driveConfig();
  return !!(c.url && c.key);
}

/* Aplica o que veio da nuvem sem disparar nova subida. */
function autoSyncApply(itemsIn, deletedIn, futuroIn) {
  autoSyncApplyingRemote = true;
  try { return applyIncomingItems(itemsIn, deletedIn, { protectLocalOnTie: driveIsDirty() }, futuroIn); }
  finally { autoSyncApplyingRemote = false; }
}

/* Baixa e junta. Resolve true se algo entrou/atualizou. Silencioso. */
function autoSyncPull() {
  if (!autoSyncConfigured()) return Promise.resolve(false);
  autoSyncLastPullAt = Date.now(); /* v1.26: carimba pra volta não repetir */
  return driveFetchJson(driveApiUrl('read'), { method: 'GET' }).then(function (r) {
    if (!r.exists || !r.data) return false;
    var data = r.data;
    if (!data || typeof data !== 'object' || data.app !== 'recibos-jp' || !Array.isArray(data.items)) return false;
    var res = autoSyncApply(data.items, data.deleted, data.futuro);
    localStorage.setItem('rec-driveLastDown', String(Date.now()));
    if (r.updatedAt) localStorage.setItem('rec-driveRemoteAt', String(r.updatedAt));
    driveRenderSync();
    driveHideNotice();
    if (res.added || res.updated || res.removed) renderHome();
    return !!(res.added || res.updated || res.removed);
  }).catch(function () { return false; });
}

/* Sobe o estado atual, com a leitura de conferência antes. */
function autoSyncPush() {
  if (!autoSyncConfigured() || autoSyncRunning) return Promise.resolve(false);
  autoSyncRunning = true;
  renderSyncStatus();
  var finish = function (ok) { autoSyncRunning = false; renderSyncStatus(); return ok; };
  var sentDigest = '';
  return driveFetchJson(driveApiUrl('read'), { method: 'GET' }).then(function (r) {
    var known = String(localStorage.getItem('rec-driveRemoteAt') || '');
    var cloudSame = !!(r && r.exists && r.updatedAt && String(r.updatedAt) === known);
    if (r && r.exists && !cloudSame) {
      /* A nuvem andou (outro aparelho): junta antes de subir —
         com as lápides (v1.28): é esta junção filtrada que faz a
         exclusão local vencer a corrida e o payload postado já
         sair limpo, com a lápide dentro. */
      var data = r.data;
      if (data && typeof data === 'object' && data.app === 'recibos-jp' && Array.isArray(data.items)) {
        autoSyncApply(data.items, data.deleted, data.futuro);
      }
    }
    sentDigest = stateDigest();
    return driveFetchJson(driveApiUrl('write'), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(buildBackupPayload())
    });
  }).then(function (r) {
    localStorage.setItem('rec-driveLastUp', String(Date.now()));
    if (r && r.updatedAt) localStorage.setItem('rec-driveRemoteAt', String(r.updatedAt));
    autoSyncRetryCount = 0;
    /* v1.25: quita a pendência só se o que subiu é o estado atual;
       se algo mudou DURANTE a subida, agenda outra em seguida.
       v1.28: o digest cobre itens E lápides (stateDigest). */
    if (stateDigest() === sentDigest) clearDriveDirty();
    else scheduleAutoSync();
    driveRenderSync();
    driveHideNotice();
    return finish(true);
  }).catch(function () {
    /* v1.25: falhar não é mais o fim da linha — a pendência segue
       marcada e uma nova tentativa é agendada (a abertura e a
       volta ao app também tentam de novo enquanto a marca existir). */
    autoSyncRetryCount++;
    scheduleAutoSyncRetry();
    return finish(false);
  });
}

function scheduleAutoSync() {
  if (!autoSyncReady || autoSyncApplyingRemote || !autoSyncConfigured()) return;
  if (autoSyncTimer) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(function () {
    autoSyncTimer = null;
    autoSyncPush();
  }, 4000);
}

/* Sobe já, se houver subida agendada (app indo pro fundo). */
function flushAutoSync() {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = null;
    autoSyncPush();
    return;
  }
  /* v1.33.2: pendência sem timer também sobe ao esconder o app. */
  if (autoSyncReady && driveIsDirty() && autoSyncConfigured()) autoSyncPush();
}

/* Abertura do app (e logo após salvar link+chave): baixa e junta,
   e só então libera as subidas automáticas. */
function autoSyncOnOpen() {
  if (!autoSyncConfigured()) { autoSyncReady = true; return Promise.resolve(false); }
  return autoSyncPull().then(function (changed) {
    autoSyncReady = true;
    /* v1.25: a abertura também EMPURRA o que só existe neste
       aparelho (pendência marcada por uma subida interrompida) —
       antes ela só baixava, e a mudança encalhava pra sempre. */
    if (driveIsDirty()) scheduleAutoSync();
    return changed;
  });
}

/* Volta ao app (v1.26): trocar de app e voltar também sincroniza —
   antes só a abertura fria puxava, e quem deixava o app aberto no
   fundo não recebia o que o outro aparelho subiu (a Gislaine
   precisou fechar e reabrir pra ver os lançamentos). Regras:
   - pendência de subida tem PRIORIDADE: o push já relê e junta a
     nuvem antes de postar, então puxar separado seria corrida;
   - push em voo idem (ele já relê a nuvem) — não puxa por cima;
   - sem pendência, puxa e junta — no máximo 1× por minuto
     (qualquer puxada carimba autoSyncLastPullAt, inclusive a da
     abertura). Mesmo padrão da Salro Central v2.7.0. */
function autoSyncOnReturn() {
  if (!autoSyncReady || autoSyncApplyingRemote || !autoSyncConfigured()) return;
  if (driveIsDirty()) { scheduleAutoSync(); return; }
  if (autoSyncRunning) return;
  if (Date.now() - autoSyncLastPullAt < 60000) return;
  autoSyncPull();
}

/* ============ Configurações (v1.28) ============ */
var PROFILE_INPUTS = {
  name: 'pfName', zip: 'pfZip', pref: 'pfPref', city: 'pfCity',
  district: 'pfDistrict', street: 'pfStreet', building: 'pfBuilding',
  phone: 'pfPhone', email: 'pfEmail'
};
function renderConfig() {
  var mode = appMode();
  var bf = $('cfgModeFamilia'), bi = $('cfgModeIndividual');
  if (bf) bf.classList.toggle('on', mode === 'familia');
  if (bi) bi.classList.toggle('on', mode === 'individual');
  var dn = $('cfgDeviceName');
  if (dn) dn.value = deviceName();
  var cd = $('cfgCycleDay');
  if (cd) cd.value = cycleCloseDay() || '';
  var cs = $('cfgCycleStartDay');
  if (cs) cs.value = cycleStartDay() || '';
  renderCycleExample();
  var p = loadProfile();
  Object.keys(PROFILE_INPUTS).forEach(function (f) {
    var el = $(PROFILE_INPUTS[f]);
    if (el) el.value = p[f] || '';
  });
}
/* Exemplo ao vivo do campo do ciclo (⚙️ Ajustes): mostra o
   período de agora com o dia digitado, antes de salvar — a
   pessoa confere com os próprios olhos o que vai somar. */
function renderCycleExample(source) {
  var el = $('cfgCycleExample'), input = $('cfgCycleDay'), startInput = $('cfgCycleStartDay');
  if (!el || !input) return;
  /* Campo que a pessoa mexeu manda; o outro acompanha. */
  if (source === 'start' && startInput) {
    var sv = parseInt(startInput.value, 10);
    if (sv >= 1 && sv <= 31) input.value = cycleCloseDayForStart(sv);
    else if (!String(startInput.value).trim()) input.value = '';
  } else if (source === 'close' && startInput) {
    var cv = parseInt(input.value, 10);
    if (cv >= 1 && cv <= 31) startInput.value = cycleStartDayForClose(cv);
    else if (!String(input.value).trim()) startInput.value = '';
  }
  var v = parseInt(input.value, 10);
  if (!(v >= 1 && v <= 31)) {
    el.textContent = 'Sem dias escolhidos: vale o mês do calendário, do dia 1 ao último dia do mês.';
    return;
  }
  var key = periodKeyOf(todayISO(), v);
  var r = periodRange(+key.slice(0, 4), +key.slice(5, 7) - 1, v);
  el.textContent = 'Exemplo: começando no dia ' + cycleStartDayForClose(v) +
    ' e fechando no dia ' + v + ', o período de agora vai de ' +
    (+r.start.slice(8, 10)) + ' de ' + MONTH_NAMES[+r.start.slice(5, 7) - 1] + ' a ' +
    (+r.end.slice(8, 10)) + ' de ' + MONTH_NAMES[+r.end.slice(5, 7) - 1] +
    '. Um gasto do dia de início já entra no período novo.';
}
/* Salva (ou limpa, v = null) o dia do ciclo neste aparelho e
   volta pro período de agora, pra pessoa ver o total novo. */
function setCycleCloseDay(v) {
  try {
    if (v) {
      localStorage.setItem('rec-cycleCloseDay', String(v));
      localStorage.setItem('rec-cycleStartDay', String(cycleStartDayForClose(v)));
    } else {
      localStorage.removeItem('rec-cycleCloseDay');
      localStorage.removeItem('rec-cycleStartDay');
    }
  } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  viewMonth = periodOfDate(todayISO());
  renderConfig();
  renderHome();
  toast(v ? 'Seu mês: começa dia ' + cycleStartDayForClose(v) + ', fecha dia ' + v +
            ' ✔ Os totais agora somam nesse período.'
          : 'Voltou pro mês do calendário (dia 1 ao último dia) ✔');
}
function setAppMode(mode) {
  try { localStorage.setItem('rec-mode', mode); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
  renderConfig();
  renderHome();
  toast(mode === 'individual'
    ? 'Modo individual: mostrando só os lançamentos deste aparelho.'
    : 'Modo família: mostrando todos os lançamentos.');
}
/* Primeira abertura (D7): a pergunta só existe em instalação
   nova de verdade — sem itens E sem ponte configurada. Instalação
   existente entra em família em silêncio e grava a chave.
   Devolve true quando a pergunta deve aparecer. */
function resolveInitialMode() {
  try {
    if (localStorage.getItem('rec-mode')) return false;
    if (items.length || autoSyncConfigured()) {
      localStorage.setItem('rec-mode', 'familia');
      return false;
    }
  } catch (e) { return false; }
  return true;
}

/* ============ Inicialização ============ */
function fillSelects() {
  $('fCategory').innerHTML = CATEGORIES.map(function (c) {
    return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
  }).join('');
  $('filterCategory').innerHTML = '<option value="todas">Todas as categorias</option>' +
    CATEGORIES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
}
function bindEvents() {
  $('tabHome').onclick = function () { renderHome(); showView('home'); };
  /* v1.32: tocar no ＋ mostra as portas de cara, sempre
     começando pelo Recibo (o lançamento mais comum) — começo
     previsível, sem herdar a porta da vez anterior. */
  $('tabAdd').onclick = function () { selectAddDoor('recibo'); showView('add'); };
  $('tabHistory').onclick = function () { detailReturn = 'history'; renderHistory(); showView('history'); };
  $('tabCosts').onclick = function () { renderCosts(); showView('costs'); };
  $('btnBackup').onclick = function () { renderBackupInfo(); driveRenderSync(); showView('backup'); };
  /* v1.28 (com guarda: HTML antigo em cache não tem os botões
     novos — o resto do app segue funcionando). */
  var btnConfigEl = $('btnConfig');
  if (btnConfigEl) btnConfigEl.onclick = function () { renderConfig(); showView('config'); };
  var btnCycleWarnEl = $('btnCycleWarn');
  if (btnCycleWarnEl) btnCycleWarnEl.onclick = function () { renderConfig(); showView('config'); };
  var cfgModeF = $('cfgModeFamilia');
  if (cfgModeF) cfgModeF.onclick = function () { setAppMode('familia'); };
  var cfgModeI = $('cfgModeIndividual');
  if (cfgModeI) cfgModeI.onclick = function () { setAppMode('individual'); };
  /* v1.34-dev3: campo do ciclo (com guarda, HTML antigo em cache). */
  var cfgCycleDayEl = $('cfgCycleDay');
  if (cfgCycleDayEl) cfgCycleDayEl.addEventListener('input', function () { renderCycleExample('close'); });
  var cfgCycleStartEl = $('cfgCycleStartDay');
  if (cfgCycleStartEl) cfgCycleStartEl.addEventListener('input', function () { renderCycleExample('start'); });
  var cfgSaveCycleEl = $('cfgSaveCycle');
  if (cfgSaveCycleEl) cfgSaveCycleEl.onclick = function () {
    var rawClose = String(($('cfgCycleDay') || {}).value || '').trim();
    var rawStart = String(($('cfgCycleStartDay') || {}).value || '').trim();
    if (!rawClose && !rawStart) { setCycleCloseDay(null); return; }
    var v = parseInt(rawClose, 10), s = parseInt(rawStart, 10);
    var closeOk = v >= 1 && v <= 31 && String(v) === rawClose.replace(/^0+/, '');
    var startOk = s >= 1 && s <= 31 && String(s) === rawStart.replace(/^0+/, '');
    if (rawStart && !startOk || rawClose && !closeOk) {
      toast('Digite dias de 1 a 31 — ou deixe vazio pro mês do calendário.');
      return;
    }
    if (startOk && closeOk && cycleCloseDayForStart(s) !== v) {
      toast('O início é o dia seguinte ao fechamento (ex.: começa 26, fecha 25). Ajuste um dos dois.');
      return;
    }
    setCycleCloseDay(closeOk ? v : cycleCloseDayForStart(s));
  };
  var cfgClearCycleEl = $('cfgClearCycle');
  if (cfgClearCycleEl) cfgClearCycleEl.onclick = function () { setCycleCloseDay(null); };
  var cfgSaveDeviceEl = $('cfgSaveDevice');
  if (cfgSaveDeviceEl) cfgSaveDeviceEl.onclick = function () {
    var v = String($('cfgDeviceName').value || '').trim().slice(0, 60);
    try { localStorage.setItem('rec-deviceName', v); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
    toast(v ? 'Aparelho identificado como "' + v + '" ✔' : 'Identificação removida.');
  };
  document.querySelectorAll('[data-copy-field]').forEach(function (b) {
    b.onclick = function () {
      var el = $(b.getAttribute('data-copy-field'));
      copyTextGeneric(el ? String(el.value || '').trim() : '');
    };
  });
  var pfSaveEl = $('pfSave');
  if (pfSaveEl) pfSaveEl.onclick = function () {
    var p = {};
    Object.keys(PROFILE_INPUTS).forEach(function (f) {
      var el = $(PROFILE_INPUTS[f]);
      p[f] = el ? el.value : '';
    });
    saveProfile(p);
    toast('Ficha salva neste aparelho ✔');
  };
  var pfCopyAddressEl = $('pfCopyAddress');
  if (pfCopyAddressEl) pfCopyAddressEl.onclick = function () {
    var p = {};
    Object.keys(PROFILE_INPUTS).forEach(function (f) {
      var el = $(PROFILE_INPUTS[f]);
      p[f] = el ? String(el.value || '').trim() : '';
    });
    copyTextGeneric(profileAddress(p), 'Endereço completo copiado ✔');
  };
  var btnModeFamiliaEl = $('btnModeFamilia');
  if (btnModeFamiliaEl) btnModeFamiliaEl.onclick = function () {
    try { localStorage.setItem('rec-mode', 'familia'); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
    renderHome(); showView('home');
  };
  var btnModeIndividualEl = $('btnModeIndividual');
  if (btnModeIndividualEl) btnModeIndividualEl.onclick = function () {
    try { localStorage.setItem('rec-mode', 'individual'); } catch (e) {/* armazenamento do aparelho indisponível: segue sem travar a tela */}
    renderHome(); showView('home');
    toast('Modo individual: o app mostra só os lançamentos deste aparelho. Identifique o aparelho em ⚙️ Ajustes.');
  };
  /* v1.28 (Apple Design R1): no iPhone, o :active de toque rápido
     nem sempre dispara sem um ouvinte de toque no documento —
     esta linha vazia é a correção conhecida. */
  document.addEventListener('touchstart', function () {}, { passive: true });

  $('monthPrev').onclick = function () {
    viewMonth.m--; if (viewMonth.m < 0) { viewMonth.m = 11; viewMonth.y--; } renderHome();
  };
  $('monthNext').onclick = function () {
    viewMonth.m++; if (viewMonth.m > 11) { viewMonth.m = 0; viewMonth.y++; } renderHome();
  };
  $('costsPrev').onclick = function () {
    viewMonth.m--; if (viewMonth.m < 0) { viewMonth.m = 11; viewMonth.y--; } renderCosts();
  };
  $('costsNext').onclick = function () {
    viewMonth.m++; if (viewMonth.m > 11) { viewMonth.m = 0; viewMonth.y++; } renderCosts();
  };

  $('btnCamera').onclick = function () { aiAddMode = true; $('fileCamera').click(); };
  /* v1.30.1: botão "📸 Novo recibo" no topo da Início — o mesmo
     clique do 📷 Tirar foto (câmera + fluxo normal da foto), sem
     depender do atalho do iOS. Com guarda: HTML antigo em cache
     não tem o botão e o resto do app segue funcionando. */
  var btnHomeNovoEl = $('btnHomeNovoRecibo');
  if (btnHomeNovoEl) btnHomeNovoEl.onclick = function () { aiAddMode = true; $('fileCamera').click(); };
  $('btnGallery').onclick = function () { aiAddMode = true; $('fileGallery').click(); };
  /* v1.22: "✨ Adicionar com IA" abre a escolha da fonte da foto;
     câmera/galeria da IA ligam o modo direto-pra-IA e reusam os
     mesmos inputs de arquivo. Com guarda: HTML antigo em cache não
     tem os botões e o resto do Adicionar segue funcionando. */
  var btnAddAIEl = $('btnAddAI');
  if (btnAddAIEl) btnAddAIEl.onclick = function () {
    var aiBox = $('aiAddBox');
    if (aiBox) aiBox.classList.toggle('hidden');
  };
  var btnCameraAIEl = $('btnCameraAI');
  if (btnCameraAIEl) btnCameraAIEl.onclick = function () {
    aiAddMode = true;
    var aiBox = $('aiAddBox');
    if (aiBox) aiBox.classList.add('hidden');
    $('fileCamera').click();
  };
  var btnGalleryAIEl = $('btnGalleryAI');
  if (btnGalleryAIEl) btnGalleryAIEl.onclick = function () {
    aiAddMode = true;
    var aiBox = $('aiAddBox');
    if (aiBox) aiBox.classList.add('hidden');
    $('fileGallery').click();
  };
  $('fileCamera').onchange = function () { handlePhotoFile(this.files[0]); this.value = ''; };
  $('fileGallery').onchange = function () { handlePhotoFile(this.files[0]); this.value = ''; };
  /* v1.32: as portas por intenção do Adicionar; o lançamento
     manual abre o formulário já no tipo da porta escolhida. */
  bindAddDoors();
  $('btnManual').onclick = function () {
    openReview({ type: addDoor, date: todayISO(), category: 'Outros' }, null, '', null);
  };
  $('btnQR').onclick = startQR;
  $('btnCloseQR').onclick = stopQR;

  $('fType').querySelectorAll('button').forEach(function (b) {
    b.onclick = function () { setFormType(b.getAttribute('data-type')); };
  });
  $('btnSave').onclick = saveFromForm;
  /* v1.30: chips das contas nos campos De/Pra da transferência. */
  bindAccountChips();
  /* v1.20 (com guarda, como os outros botões novos): a saída da
     trava de duplicado e a vigilância dos campos-chave do formulário
     — qualquer mudança em loja/data/valor/hora refaz a conferência
     e derruba uma liberação anterior. */
  var btnDupOverrideEl = $('btnDupOverride');
  if (btnDupOverrideEl) btnDupOverrideEl.onclick = function () {
    dupOverride = true;
    var box = $('dupWarn');
    if (box) box.classList.add('hidden');
    var btn = $('btnSave');
    if (btn) btn.disabled = false;
  };
  ['fStore', 'fDate', 'fAmount', 'fTime'].forEach(function (fid) {
    var el = $(fid);
    if (!el) return;
    var onDupField = function () { dupOverride = false; checkDuplicateForm(); };
    el.addEventListener('input', onDupField);
    el.addEventListener('change', onDupField);
  });
  $('btnCancelReview').onclick = function () {
    editingId = null; pendingPhoto = null; pendingLink = ''; pendingExtracted = null;
    showView(editingId ? 'detail' : 'home');
    renderHome();
  };

  $('filterType').querySelectorAll('button').forEach(function (b) {
    b.onclick = function () {
      filters.type = b.getAttribute('data-type');
      $('filterType').querySelectorAll('button').forEach(function (x) {
        x.classList.toggle('on', x === b);
      });
      renderHistory();
    };
  });
  $('filterCategory').onchange = function () { filters.category = this.value; renderHistory(); };
  $('filterSearch').oninput = function () { filters.search = this.value; renderHistory(); };

  document.addEventListener('click', function (ev) {
    if (!ev.target.closest) return;
    var op = ev.target.closest('[data-open-places]');
    if (op) {
      placesReturnView = op.closest && op.closest('#view-history') ? 'history' : 'home';
      renderPlaces(); showView('places');
      return;
    }
    var mb = ev.target.closest('[data-monthbtn]');
    if (mb) {
      var p = mb.getAttribute('data-monthbtn').split('-');
      viewMonth = { y: +p[0], m: (+p[1]) - 1 };
      renderHome();
      showView('home');
      return;
    }
    /* Caixa de decisão (v1.34-dev4): adiar só cala a pergunta
       até amanhã neste aparelho; pagar grava igual ao ✔ Paga. */
    var ds = ev.target.closest('[data-decision-snooze]');
    if (ds) {
      snoozeDecision(ds.getAttribute('data-decision-snooze'));
      toast('Tá bom — amanhã eu pergunto de novo. A conta continua em Contas a vencer.');
      renderHome();
      return;
    }
    var dp = ev.target.closest('[data-decision-paid]');
    if (dp) {
      var dit = items.find(function (x) { return x.id === dp.getAttribute('data-decision-paid'); });
      if (!dit || dit.paid) return;
      var progAntes = contasPagasPeriodo();
      dit.paid = true;
      saveItems(items);
      var progDepois = contasPagasPeriodo();
      toast('Conta marcada como paga ✔ Saiu de Contas a vencer. ' + dueRemainingText());
      var card = dp.closest ? dp.closest('.decision-card') : null;
      var reduzMov = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (card && !reduzMov) {
        /* Confirmação que se vê: ✓ desenhado em ~200ms e a %
           de contas pagas subindo, depois a tela se refaz. */
        card.className = 'decision-card decision-done-card';
        card.innerHTML =
          '<svg class="decision-check" viewBox="0 0 52 52" aria-hidden="true">' +
          '<path d="M14 27l8 8 16-18"/></svg>' +
          '<p class="decision-done"><strong>Pago ✔</strong></p>' +
          decisionProgressHtml(progDepois, progAntes.pct) +
          '<p class="decision-sub">' + esc(dueRemainingText()) + '</p>';
        setTimeout(renderHome, 350);
      } else renderHome();
      return;
    }
    var pt = ev.target.closest('[data-paid-toggle]');
    if (pt) {
      var pit = items.find(function (x) { return x.id === pt.getAttribute('data-paid-toggle'); });
      if (pit) { pit.paid = !pit.paid; saveItems(items);
        toast(pit.paid ? 'Conta marcada como paga ✔ Saiu de Contas a vencer. ' + dueRemainingText()
                       : 'Conta marcada como a pagar. ' + dueRemainingText());
        renderHome(); }
      return;
    }
    var hb = ev.target.closest('[data-homeblock]');
    if (hb) {
      var hbName = hb.getAttribute('data-homeblock');
      var hbPanel = $('homeBlock-' + hbName);
      var hbWasOpen = hbPanel && !hbPanel.classList.contains('hidden');
      document.querySelectorAll('.home-block-detail').forEach(function (x) { x.classList.add('hidden'); });
      document.querySelectorAll('[data-homeblock]').forEach(function (x) {
        x.classList.remove('on'); x.setAttribute('aria-expanded', 'false');
      });
      if (hbPanel && !hbWasOpen) {
        hbPanel.classList.remove('hidden');
        hb.classList.add('on'); hb.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    var bd = ev.target.closest('[data-breakdown]');
    if (bd) {
      filters.type = bd.getAttribute('data-breakdown'); filters.category = 'todas';
      var fc = $('filterCategory'); if (fc) fc.value = 'todas';
      $('filterType').querySelectorAll('button').forEach(function (x) {
        x.classList.toggle('on', x.getAttribute('data-type') === filters.type);
      });
      renderHistory(); showView('history'); return;
    }
    var bc = ev.target.closest('[data-billcat]');
    if (bc) {
      filters.type = 'conta';
      filters.category = bc.getAttribute('data-billcat') === 'Contas' ? 'todas' : bc.getAttribute('data-billcat');
      var fc2 = $('filterCategory'); if (fc2) fc2.value = filters.category;
      $('filterType').querySelectorAll('button').forEach(function (x) {
        x.classList.toggle('on', x.getAttribute('data-type') === 'conta');
      });
      renderHistory(); showView('history'); return;
    }
    var kpi = ev.target.closest('[data-kpi]');
    if (kpi) {
      var kind = kpi.getAttribute('data-kpi');
      if (kind === 'receipts') { filters.type = 'recibo'; filters.category = 'todas';
        renderHistory(); showView('history'); }
      else if (kind === 'places') { placesReturnView = 'home'; renderPlaces(); showView('places'); }
      else toast('Ticket médio = gastos do mês ÷ nº de recibos do mês.');
      return;
    }
    var cb = ev.target.closest('[data-cat]');
    if (cb) { openHistoryCategory(cb.getAttribute('data-cat')); return; }
    var pl = ev.target.closest('[data-place]');
    if (pl) {
      placeReturn = pl.closest && pl.closest('#view-home') ? 'home'
        : (pl.closest && pl.closest('#view-history') ? 'history' : 'places');
      renderPlaceDetail(pl.getAttribute('data-place'));
      return;
    }
    var el = ev.target.closest('[data-open]');
    if (el) {
      detailReturn = el.closest && el.closest('#view-place') ? 'place'
        : (el.closest && el.closest('#view-costs') ? 'costs'
        : (el.closest && el.closest('#view-home') ? 'home' : 'history'));
      renderDetail(el.getAttribute('data-open'));
    }
  });
  $('btnBackPlace').onclick = function () {
    if (placeReturn === 'home') { renderHome(); showView('home'); }
    else if (placeReturn === 'history') { renderHistory(); showView('history'); }
    else { renderPlaces(); showView('places'); }
  };
  var btnBackPlacesEl = $('btnBackPlaces');
  if (btnBackPlacesEl) btnBackPlacesEl.onclick = function () {
    if (placesReturnView === 'history') { renderHistory(); showView('history'); }
    else { renderHome(); showView('home'); }
  };
  $('btnBackDetail').onclick = function () {
    if (detailReturn === 'place' && currentPlace) { renderPlaceDetail(currentPlace); return; }
    if (detailReturn === 'costs') { renderCosts(); showView('costs'); return; }
    if (detailReturn === 'home') { renderHome(); showView('home'); return; }
    renderHistory(); showView('history');
  };
  $('btnEdit').onclick = function () {
    var it = items.find(function (x) { return x.id === currentDetailId; });
    if (it) openReview(it, it.photo, it.link, it.id);
  };
  $('btnDelete').onclick = function () {
    var it = items.find(function (x) { return x.id === currentDetailId; });
    if (!it) return;
    if (confirm('Excluir "' + (it.type === 'transferencia' ? transferRoute(it) : (it.store || TYPES[it.type])) + '"?')) {
      /* v1.30: foto do estado antes de excluir — o Desfazer do
         toast restaura o item E tira a lápide, na mesma gravação. */
      var undoSnap = snapshotState();
      items = items.filter(function (x) { return x.id !== currentDetailId; });
      /* v1.28: a exclusão deixa a lápide na MESMA gravação — é
         ela que faz o item sumir no outro aparelho e impede a
         ressurreição por backup velho (ver applyIncomingItems). */
      addTombstone(currentDetailId);
      saveItems(items);
      toastAction('Item excluído.', 'Desfazer', function () {
        restoreState(undoSnap);
        renderHistory();
        toast('Desfeito.');
      });
      renderHistory();
      showView('history');
    }
  };
  $('btnTogglePaid').onclick = function () {
    var it = items.find(function (x) { return x.id === currentDetailId; });
    if (!it) return;
    it.paid = !it.paid;
    saveItems(items);
    toast(it.paid ? 'Conta marcada como paga ✔ Saiu de Contas a vencer. ' + dueRemainingText()
                  : 'Conta marcada como a pagar. ' + dueRemainingText());
    renderDetail(currentDetailId);
  };
  /* v1.15 (com guarda: HTML antigo em cache não tem o botão). */
  var btnRereadEl = $('btnReread');
  if (btnRereadEl) btnRereadEl.onclick = function () { rereadCurrentPhoto(); };
  /* v1.18 (mesma guarda). */
  var btnReadAIEl = $('btnReadAI');
  if (btnReadAIEl) btnReadAIEl.onclick = function () { aiReadCurrentPhoto(); };
  /* v1.19 (mesma guarda). */
  var btnReadAINewEl = $('btnReadAINew');
  if (btnReadAINewEl) btnReadAINewEl.onclick = function () { aiReadPendingPhoto(); };
  installAiNoticeLinks();

  $('btnExport').onclick = exportBackup;
  $('btnExportXlsx').onclick = exportExcel;
  $('btnImport').onclick = function () { $('fileImport').click(); };
  $('fileImport').onchange = function () { if (this.files[0]) importBackup(this.files[0]); this.value = ''; };

  $('driveSave').onclick = driveSaveConfig;
  $('driveKeyToggle').onclick = function () {
    var k = $('driveKey'), b = $('driveKeyToggle'), show = k.type === 'password';
    k.type = show ? 'text' : 'password';
    b.textContent = show ? '🙈 Ocultar chave' : '👁 Mostrar chave';
    b.setAttribute('aria-pressed', show ? 'true' : 'false');
    b.setAttribute('aria-label', show ? 'Ocultar chave secreta' : 'Mostrar chave secreta');
  };
  var btnUrlCopy = $('driveUrlCopy');
  if (btnUrlCopy) btnUrlCopy.onclick = function () { driveCopyField('url'); };
  var btnUrlPaste = $('driveUrlPaste');
  if (btnUrlPaste) btnUrlPaste.onclick = function () { drivePasteField('url'); };
  var btnKeyCopy = $('driveKeyCopy');
  if (btnKeyCopy) btnKeyCopy.onclick = function () { driveCopyField('key'); };
  var btnKeyPaste = $('driveKeyPaste');
  if (btnKeyPaste) btnKeyPaste.onclick = function () { drivePasteField('key'); };
  $('linkCopy').onclick = linkCopyText;
  $('driveUp').onclick = driveUpload;
  $('driveDown').onclick = driveDownload;
  $('driveNoticeClose').onclick = driveHideNotice;
  /* v1.21 (com guarda: HTML antigo em cache pode não ter o aviso). */
  bindSaveWarn();
}

/* Rodapé que fecha + versão (v1.8; v1.34-dev4 ganha isotipo
   sozinho e "Valorizando cada momento."): "Meus Recibos JP · versão X.Y" no fim
   das telas Início e Backup — é assim que o usuário confirma que a
   atualização chegou (nos outros apps ele confere a versão em
   Ajustes). A fonte única é APP_VERSION. O texto é preenchido pelo
   JS e, se o HTML em cache for antigo e não tiver o elemento, ele
   é criado aqui — a linha aparece mesmo com HTML velho. */
function renderVersionFooter(doc) {
  var d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.getElementById || !d.createElement) return '';
  var text = 'Meus Recibos JP · versão ' + APP_VERSION +
    (APP_VERSION.indexOf('-dev') >= 0 ? ' · cópia adiantada, não publicada' : '');
  var views = ['view-home', 'view-backup', 'view-config', 'view-costs', 'view-futuro', 'view-futuro-detalhe'];
  for (var i = 0; i < views.length; i++) {
    var view = d.getElementById(views[i]);
    if (!view || !view.appendChild) continue;
    var found = null;
    if (view.querySelectorAll) {
      var kids = view.querySelectorAll('.app-version');
      if (kids && kids.length) found = kids[0];
    }
    if (!found) {
      found = d.createElement('div');
      found.className = 'app-version';
      view.appendChild(found);
    }
    /* Rodapé que fecha (v1.34-dev4): isotipo sozinho — sem
       "Salro" ao lado (regra da assinatura) —, frase da casa
       e a versão conferível embaixo. */
    found.className = 'app-version salro-footer';
    found.innerHTML =
      '<img src="icon-192.png" alt="" width="64" height="64" aria-hidden="true">' +
      '<span class="salro-footer-spark" aria-hidden="true"></span>' +
      '<div class="salro-footer-phrase">Valorizando cada momento.</div>' +
      '<button type="button" class="salro-support-btn" aria-expanded="false">Falar com o suporte</button>' +
      '<form class="salro-support-form" hidden>' +
        '<p class="salro-support-hint">Compra não liberou, conta ou dúvida nos Recibos? Respondemos no seu e-mail.</p>' +
        '<input class="salro-support-trap" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<label>Seu e-mail da compra <input class="salro-support-email" type="email" inputmode="email" autocomplete="email" placeholder="voce@exemplo.com"></label>' +
        '<label>Como podemos ajudar? <textarea class="salro-support-text" rows="4" maxlength="2000" placeholder="Ex.: comprei e o app continua bloqueado"></textarea></label>' +
        '<button class="salro-support-send" type="submit">Enviar para o suporte</button>' +
        '<p class="salro-support-msg" role="status"></p>' +
      '</form>' +
      '<div class="salro-footer-version">' + esc(text) + '</div>' +
      '<div class="salro-footer-copy">© 2026 Reges Massao da Costa — Todos os direitos reservados</div>';
  }
  bindFooterSupport(d);
  return text;
}

/* Suporte no rodapé (v1.35.17): mesmo canal já existente do Manual e
   do Salário — POST /suporte no Worker salro-auth, produto "recibos".
   Nenhum contato novo inventado; nada dos dados do casal é enviado,
   só o e-mail e a mensagem que a pessoa escrever aqui. Classes (sem
   ids) porque o rodapé se repete nas telas. */
var footerSupportOpenedAt = Date.now();
function bindFooterSupport(d) {
  if (!d || !d.querySelectorAll) return;
  var btns = d.querySelectorAll('.salro-support-btn');
  for (var i = 0; i < btns.length; i++) {
    (function (btn) {
      if (btn.dataset && btn.dataset.bound) return;
      if (btn.dataset) btn.dataset.bound = '1';
      var box = btn.parentNode;
      var form = box && box.querySelector ? box.querySelector('.salro-support-form') : null;
      if (!form) return;
      var email = form.querySelector('.salro-support-email');
      var texto = form.querySelector('.salro-support-text');
      var trap = form.querySelector('.salro-support-trap');
      var send = form.querySelector('.salro-support-send');
      var msg = form.querySelector('.salro-support-msg');
      btn.addEventListener('click', function () {
        var abrir = form.hidden;
        form.hidden = !abrir;
        btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
        if (abrir) {
          try { if (!email.value) email.value = localStorage.getItem('sm-ultimo-email') || ''; } catch (e) { /* sem e-mail lembrado: a pessoa digita */ }
          email.focus();
        }
      });
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var clean = (texto.value || '').trim();
        if (clean.length < 3) { msg.textContent = 'Escreva sua dúvida em poucas palavras.'; return; }
        send.disabled = true;
        msg.textContent = 'Enviando…';
        var headers = { 'Content-Type': 'application/json' };
        try {
          var conta = JSON.parse(localStorage.getItem('sm-conta') || 'null');
          if (conta && conta.token) headers.Authorization = 'Bearer ' + conta.token;
        } catch (e) { /* sem conta guardada: envia sem token, como no Manual */ }
        fetch('https://salro-auth.salro.workers.dev/suporte', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({
            email: (email.value || '').trim(),
            produto: 'recibos',
            mensagem: clean,
            armadilha: trap.value || '',
            tempoMs: Date.now() - footerSupportOpenedAt
          })
        }).then(function (resp) {
          return resp.json().catch(function () { return {}; }).then(function (data) {
            if (!resp.ok) throw new Error(data.erro || 'Não foi possível enviar agora.');
            texto.value = '';
            msg.textContent = data.aviso || 'Recebido! Respondemos no seu e-mail.';
          });
        }).catch(function (e) {
          msg.textContent = (e && e.message ? e.message : 'Erro') + ' Confira a internet e tente de novo.';
        }).then(function () { send.disabled = false; });
      });
    })(btns[i]);
  }
}

/* v1.30: deep link do atalho de tela inicial "📸 Novo recibo"
   (atalho declarado no manifest: ?screen=add&foto=1) — cai direto
   no Adicionar e aciona a câmera, o mesmo clique do botão
   📷 Tirar foto. Se o iOS ignorar o clique programático no input
   da foto, nada quebra: o app já está aberto no Adicionar, com o
   botão na frente dele. Sem os parâmetros, a abertura é a de
   sempre e esta função não faz nada. */
function applyDeepLink() {
  var params = null;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  if (!params || params.get('screen') !== 'add') return;
  showView('add');
  if (params.get('foto') === '1') {
    aiAddMode = true; /* v1.33: atalho abre direto a leitura com IA */
    var fc = $('fileCamera');
    if (fc) { try { fc.click(); } catch (e) {/* erro opcional ignorado de propósito: o fluxo principal segue */} }
  }
}

var bootPromise = null;
function init() {
  /* Abre no período que contém hoje (mês do calendário, ou o
     ciclo configurado neste aparelho). */
  viewMonth = periodOfDate(todayISO());
  fillSelects();
  bindEvents();
  renderVersionFooter();
  $('driveUrl').value = localStorage.getItem('rec-driveUrl') || '';
  $('driveKey').value = localStorage.getItem('rec-driveKey') || '';
  driveRenderSync();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {/* armazenamento do aparelho indisponível: segue sem travar a tela */});
  }
  /* v1.23: app indo pro fundo com subida agendada → sobe na hora. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushAutoSync();
    /* v1.25: voltou ao app com pendência de subida → tenta de novo.
       v1.26: sem pendência, a volta também puxa o que outro
       aparelho subiu (autoSyncOnReturn cuida das duas coisas). */
    else autoSyncOnReturn();
  });
  /* v1.26: foco da janela também conta como volta ao app
     (mesmo padrão da Central; o throttle evita puxada dupla). */
  window.addEventListener('focus', autoSyncOnReturn);
  /* v1.21: a leitura dos itens é assíncrona (IndexedDB, com a
     migração do localStorage quando é o caso); a tela inicial
     renderiza quando os dados chegam. */
  return bootStorage().then(function (rawItems) {
    var needsMigration = rawItems.some(function (r) {
      return r && typeof r === 'object' && (r.place === undefined || r.photoAt === undefined);
    });
    items = rawItems.map(sanitizeItem).filter(Boolean);
    refreshItemSigs(items); /* v1.33.2: base pra detectar mudança local */
    if (needsMigration) saveItems(items); // grava place/branch/phone/photoAt derivados
    /* v1.28: instalação existente entra em família em silêncio;
       instalação nova de verdade (sem itens, sem ponte) vê a
       pergunta de primeira abertura (D7). */
    var askFirstRun = resolveInitialMode();
    renderHome();
    showView(askFirstRun ? 'firstrun' : 'home');
    /* v1.30: vindo do atalho "📸 Novo recibo", o deep link vence a
       tela inicial (a pergunta de primeira abertura, quando ela
       existe, continua vindo primeiro). */
    if (!askFirstRun) applyDeepLink();
    autoSyncOnOpen();
    return items;
  });
}

if (typeof document !== 'undefined' && document.getElementById) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { bootPromise = init(); });
  } else {
    bootPromise = init();
  }
}

/* Exporta as funções puras para testes em Node (ignorado no navegador). */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extractFromText: extractFromText, classifyType: classifyType,
    extractAmount: extractAmount, extractMoney: extractMoney,
    extractStore: extractStore, extractPlaceInfo: extractPlaceInfo,
    extractPhone: extractPhone, normalizeOcr: normalizeOcr,
    normalizePlaceName: normalizePlaceName,
    parseExifDate: parseExifDate, resolvePhotoAt: resolvePhotoAt,
    isoFromMs: isoFromMs,
    groupPlaces: groupPlaces, placeYears: placeYears,
    findAllDates: findAllDates,
    fmtYen: fmtYen, fmtDateBR: fmtDateBR, mergeImport: mergeImport,
    sanitizeItem: sanitizeItem, sanitizeLines: sanitizeLines, parseLinesText: parseLinesText, linesToText: linesToText, transferRoute: transferRoute, CATEGORIES: CATEGORIES,
    buildBackupPayload: buildBackupPayload, excelSheets: excelSheets, buildXlsx: buildXlsx, moneyClass: moneyClass,
    APP_VERSION: APP_VERSION, renderVersionFooter: renderVersionFooter, aiNoticeAccepted: aiNoticeAccepted, showAiNotice: showAiNotice,
    hasTotalsMarkers: hasTotalsMarkers,
    aiReadingToFormData: aiReadingToFormData, callAiRead: callAiRead,
    extractReceiptTime: extractReceiptTime,
    normalizeStoreKey: normalizeStoreKey,
    findDuplicateReceipt: findDuplicateReceipt,
    bootStorage: bootStorage, saveItems: saveItems,
    lsLoadItems: lsLoadItems, itemsDigest: itemsDigest,
    dataUrlBytes: dataUrlBytes, encodeStoredPhoto: encodeStoredPhoto,
    getStorageMode: function () { return storageMode; },
    getSaveFailed: function () { return saveFailed; },
    flushSaves: function () { return saveChain; },
    autoSyncPull: autoSyncPull, autoSyncPush: autoSyncPush,
    autoSyncOnReturn: autoSyncOnReturn,
    flushAutoSync: flushAutoSync, scheduleAutoSync: scheduleAutoSync,
    markDriveDirty: markDriveDirty, clearDriveDirty: clearDriveDirty,
    renderSyncStatus: renderSyncStatus, refreshItemSigs: refreshItemSigs,
    driveIsDirty: driveIsDirty,
    getAutoSyncReady: function () { return autoSyncReady; },
    getItems: function () { return items; },
    /* v1.28 */
    applyIncomingItems: applyIncomingItems,
    addTombstone: addTombstone, mergeTombstones: mergeTombstones,
    getTombstones: getTombstones, isTombstoned: isTombstoned,
    sanitizeTombstones: sanitizeTombstones, stateDigest: stateDigest,
    deviceName: deviceName, appMode: appMode, visibleItems: visibleItems,
    loadProfile: loadProfile, saveProfile: saveProfile,
    profileAddress: profileAddress, resolveInitialMode: resolveInitialMode,
    /* v1.30 */
    ACCOUNT_CHIPS: ACCOUNT_CHIPS, syncAccountChips: syncAccountChips,
    /* v1.32 */
    selectAddDoor: selectAddDoor,
    getAddDoor: function () { return addDoor; },
    snapshotState: snapshotState, restoreState: restoreState,
    toastAction: toastAction, applyDeepLink: applyDeepLink,
    getTombstonesRef: function () { return tombstones; },
    /* v1.34-dev3: ciclo editável */
    cycleCloseDay: cycleCloseDay, cycleStartDay: cycleStartDay,
    cycleStartDayForClose: cycleStartDayForClose,
    cycleCloseDayForStart: cycleCloseDayForStart,
    periodKeyOf: periodKeyOf,
    periodRange: periodRange, periodRangeLabel: periodRangeLabel,
    periodOfDate: periodOfDate, monthTotalForKey: monthTotalForKey,
    savedFeedbackText: savedFeedbackText
  };
}
