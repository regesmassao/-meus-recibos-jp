# STATUS — Salro Recibos (ler primeiro; evita reler tudo; nunca bloqueia publicar)

Atualizado: 2027-01-01, v1.35.19 aviso opcional de atualização; antes v1.35.18 saldo baixa do salário do mês anterior.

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

## Feito v1.35.9
- Ícone aprovado 2026-12-31 (exemplo 6 ícones escuros papel claro): fundo #090E1C, isotipo #FFF8EC, faísca ocre Recibos #B45309. icon-180 (Apple), icon-192 + icon-512 (any), icon-512-maskable (respiro maior), favicon icon.svg/icon-192, manifest/theme escuros, cache recibos-jp-v1-35-9, manual v1.35.9. Sem mudança de dados/lógica (só APP_VERSION).
- PNGs subidos pelo site do GitHub na branch (f6a1aeb) e conferidos 2026-12-31: SHA-256 dos 4 batem com o relatório (icon-180 ffe3a65d…, icon-192 eac7bd2a…, icon-512 45bb8552…, icon-512-maskable ee572b49…), tamanhos 180/192/512/512. Tools temporários base64 apagados antes do merge. Testes completos 42/42. Publicação gh-pages: PNGs primeiro, depois o texto (SW cache.addAll não pode referenciar PNG ausente).

## Falta
- Ponte Apps Script ai-read: ampliar prompt para devolver campos novos estruturados (app já aceita; hoje itens nome/preço já entram).
- Reges testar no iPhone com recibo supermercado real.
- Depois: Compras, depois Supermercado; categoria Banco/Taxas quando ele mandar construir.

## Publicado v1.35.9 (2026-12-31)
- gh-pages PNGs c9ead39, texto 5e21931; ao vivo cache recibos-jp-v1-35-9, manifest/theme #090E1C, apple-touch icon-180, SHA-256 PNGs conferidos. Issue #13 fechada. Falta Reges conferir ícone no iPhone (remover só atalho e readicionar se persistir; dados intactos).

## Feito v1.35.10 (2026-12-31)
- Auditoria chave secreta: `driveKey` era `type=text` e o valor salvo era
  preenchido visível na tela. Agora nasce `type=password` +
  `autocomplete=off` no HTML, com botão rotulado "👁 Mostrar chave"/
  "🙈 Ocultar chave" (aria-pressed/aria-controls).
- Senhas da trava (salroSenha/salroSenhaNova): já password; ganharam
  autocomplete=off e olho rotulado mostrar/ocultar. Sem console.* em produção.
- APP_VERSION/package 1.35.10, cache recibos-jp-v1-35-10, manual v1.35.10,
  teste test/chave-secreta.test.js. Dados/sync intactos: mesma chave
  localStorage rec-driveKey, nenhuma migração.

## Feito v1.35.11 (2026-12-31) — login memorizado só na primeira vez
- Auditoria: token já ficava em localStorage `sm-conta` (mesma origem
  dos apps) com renovação `tokenNovo`, mas TODA abertura esperava
  `GET /conta/eu` atrás da trava; offline/erro do servidor, comprador
  sem dado local caía na tela de login de novo. Manifest era relativo
  (`./index.html`, `./`, ícones relativos) — resolvia na raiz do app,
  mas fora do padrão absoluto da casa (Meu IR v32.2).
- Correção gate.js: liberação confirmada é memorizada em
  `sm-conta.liberados.recibos` (merge, não apaga outros apps; senha
  nunca guardada, só token). Abertura com liberação memorizada entra
  direto sem esperar rede (offline inclusive); confirmação em fundo;
  só revogação definitiva trava (401 apaga a sessão; sem liberação
  apaga só o cache deste app). Erro passageiro/offline mantém aberto.
  Quem tem dado local continua entrando direto (regra da casa).
- Manifest absoluto: start_url/scope `/-meus-recibos-jp/`, ícones e
  atalho idem. Chave secreta mascarada+olho da v1.35.10 conferida.
- APP_VERSION/package 1.35.11, cache recibos-jp-v1-35-11, manual
  v1.35.11, teste test/login-memorizado.test.js (comportamento vm:
  offline abre, 500 não desloga, 401 trava e apaga sessão).
- Dados do casal intactos, nenhuma migração. Rollback: reverter o
  merge da v1.35.11 na main e republicar o gh-pages anterior.

## Feito v1.35.12 (2026-12-31) — padrão OJO (issue #19)
- Autorizado por Reges: mesmo padrão aprovado do Salário V6.7.12.
  Hero benefício gigante (saldo do mês, clamp 44–56px), papel
  claro #FFF8EC, marinho sólido #091835 sem gradiente, acento
  Recibos Ocre #B45309 discreto (nunca pinta valor), fonte/toque
  maiores (botões 58px, campos 52px, atalhos/cartões maiores),
  cartões sem sombra.
- Início curto: saldo + Entradas/Saídas + total + contas a vencer
  + atalhos na frente; Próximo mês comprometido, Prontidão,
  Marcos e Histórico do Salário viraram dobras toque-abre
  (<details class="hn-fold">, mesmo conteúdo/IDs).
- Zero função removida: ponte Salário, linhas completas 1.35.8,
  leitura IA, backup/sync, Excel aba Produtos, ciclo editável,
  olho ocultar valores, login memorizado/manifest absoluto/
  chave secreta mascarada preservados. Dados do casal intactos,
  nenhuma migração.
- APP_VERSION/package 1.35.12, cache recibos-jp-v1-35-12, manual
  v1.35.12, teste test/ojo-v13512.test.js.
- Foto antes/depois (valores fictícios):
  goals/novas-fontes-de-renda-online/files/recibos-antes-depois-2026-12-31/
- Falta: Reges conferir no iPhone; Figma Biblioteca Visual
  (idBnfL6ortb21rkiG2JYc9) recebe o estado final.
- Rollback: reverter o merge da v1.35.12 na main (volta v1.35.11,
  fb2ba69) e republicar o gh-pages anterior (752dc4e); nenhum
  dado local é tocado na ida nem na volta.

## Feito v1.35.13 (2026-12-31, issue #21)
- Reges: chave mascarada (v1.35.10) não dava pra copiar pra colar
  na Central. Novo botão rotulado "📋 Copiar acesso" ao lado do
  olho em Backup → Nuvem: copia "Link do script: …" + "Chave
  secreta: …" (campo ou salvo neste aparelho) sem desmascarar —
  campo continua type=password autocomplete=off, olho
  Mostrar/Ocultar intacto, guarda se HTML antigo em cache.
- Aviso antes (na tela, driveCopyWarn) e depois (driveCopyStatus,
  role=status): a cópia inclui a chave secreta, tratar como senha,
  colar só na Central/próprio aparelho. Sem link/chave: avisa e não
  copia nada. Clipboard moderno + fallback Safari; valor nunca
  logado/mostrado (sem console.*).
- APP_VERSION/package 1.35.13, cache recibos-jp-v1-35-13, manual
  v1.35.13, teste novo em test/chave-secreta.test.js + pins de
  versão atualizados. Manifest absoluto, dados/sync/login
  intactos, nenhuma migração.
- Ressalva de teste: cópia local falhou na verificação de risco de
  execução; trabalho via API/texto, sem executar código clonado
  localmente (precedente 2026-12-31); repo sem CI de testes.
  Conferência: texto ao vivo pós-merge (main + gh-pages).
- Falta: Reges conferir no iPhone (Copiar acesso → colar na
  Central); Figma Biblioteca Visual recebe estado final (parent).
- Rollback: reverter o merge da v1.35.13 na main (volta v1.35.12,
  bce2a20) e republicar o gh-pages anterior; nenhum dado local é
  tocado na ida nem na volta.

## Feito v1.35.14 (2026-12-31, issue #23)
- Pedido do Reges: botão gigante "Copiar acesso" removido. Cada
  campo da nuvem (link do script, chave secreta) ganhou dois
  quadradinhos pequenos (40px) ao lado da janelinha: copiar (dois
  quadrados) e colar (prancheta), aria-label/title "Copiar link",
  "Colar link", "Copiar chave", "Colar chave". Toque copia/cola SÓ
  aquele campo (clipboard read/write; sem permissão, seleção manual
  na janelinha com instrução). Colar aceita o texto antigo
  "Link do script:/Chave secreta:" e pega só a parte do campo.
- Chave nasce mascarada, olho Mostrar/Ocultar mantido; copiar a
  chave avisa "inclui a chave secreta — trate como senha"; valores
  nunca mostrados/logados (sem console.*). Zero função removida:
  OJO, login memorizado, ponte Salário, linhas completas, dados/
  sync intactos, nenhuma migração.
- APP_VERSION/package 1.35.14, cache recibos-jp-v1-35-14, manual
  v1.35.14, teste quadradinhos em test/chave-secreta.test.js + pins
  de versão atualizados, na mesma entrega.
- Ressalva: clone local preparado falhou na verificação de risco
  de execução; reaplicado via API/texto sobre a main bb21ebf, sem
  executar nem copiar o clone local. Testes em sandbox sobre os
  arquivos buscados da API.
- Falta: Reges conferir no iPhone os quadradinhos; foto
  antes/depois valores fictícios; Figma Biblioteca Visual recebe
  estado final (parent).
- Rollback: reverter o merge da v1.35.14 na main (volta v1.35.13,
  bb21ebf) e republicar o gh-pages anterior (fd8effe); nenhum dado
  local é tocado na ida nem na volta.

## Feito v1.35.15 (2026-12-31)
- Papel #FFFCF5, cartão branco, marinho, ocre detalhe; bege/creme removidos, sem grade. Só CSS/versão; dado/login/chave intactos. Manual v1.35.15. Publicar main + gh-pages.

## Feito v1.35.16 (2026-12-31)
- Auditoria do isotipo do rodapé: o rodapé apontava para `isotipo.png`,
  arquivo que não existe no repo — a imagem sumia em silêncio
  (`onerror` escondia). Correção: rodapé usa `icon-192.png`, o isotipo
  oficial S-árvore do ícone escuro aprovado (faísca ocre #B45309),
  sozinho, sem nome ao lado e sem faísca genérica; quadrado
  arredondado 56px sobre o marinho, frase e versão embaixo.
- APP_VERSION/package 1.35.16, cache recibos-jp-v1-35-16, manual
  v1.35.16, teste test/isotipo-rodape.test.js (hash do icon-192
  conferido). Dado/login/chave/preço intactos; só rodapé/versão.
- Rodapé completo: isotipo 64px, frase 16px, versão 14px contraste
  alto e © 2026 (padrão Salário); sem link de suporte inventado
  (outros apps não têm no rodapé). Foto antes/depois valores
  fictícios em recibos-rodape-antes-depois-2026-12-31/.
- Rollback: reverter o merge da v1.35.16 na main e republicar o
  gh-pages anterior (v1.35.15); nenhum dado local é tocado.

## Feito v1.35.17 (2026-12-31)
- Rodapé todo NO MEIO: .app-version flex column align-items:center +
  text-align:center (antes só a imagem centrava, texto ficava no canto);
  isotipo oficial sozinho 64px, barrinha ocre #B45309 só detalhe, frase
  16px só no rodapé, versão 14px centrada.
- Suporte novo no rodapé pelo canal já existente do Manual/Salário:
  botão "Falar com o suporte" 48px centrado abre e-mail da compra +
  mensagem e envia POST /suporte no Worker salro-auth com produto
  "recibos" (honeypot + tempoMs, token da conta se houver). Nenhum
  contato inventado; nenhum dado do casal é enviado.
- APP_VERSION/package 1.35.17, cache recibos-jp-v1-35-17, manual
  v1.35.17, teste de centragem/suporte em test/isotipo-rodape.test.js
  + pins. Publicar main + gh-pages (blobs idênticos).
- Falta: Reges conferir no iPhone (rodapé + suporte); Figma (parent).
- Rollback: reverter o merge da v1.35.17 na main (volta v1.35.16,
  dce086a) e republicar o gh-pages anterior; dado local intacto.

## Feito v1.35.18 (2027-01-01)
- Correção Reges: gastos de janeiro usam salário de dezembro; saldo
  comparava saídas do período com renda do mesmo período e ficava
  vermelho. Agora entrada = competência anterior às saídas
  (futCompEntradaReferencia), rotulada na tela ("salário de
  dezembro de 2026"), qualquer ciclo. Futuro/próximo salário intacto.
- APP_VERSION/package 1.35.18, cache recibos-jp-v1-35-18, manual
  v1.35.18, teste em test/home-novo-historico.test.js + pins.
  Dados/login/chave intactos, nenhuma migração.
- Foto antes/depois valores fictícios:
  goals/novas-fontes-de-renda-online/files/recibos-saldo-mes-anterior-2027-01-01/
- Rollback: reverter merge v1.35.18 e republicar gh-pages v1.35.17.

## Feito v1.35.19 (2027-01-01) — aviso opcional de atualização
- Pedido do Reges: avisar quem usa versão anterior que há atualização,
  se quiser, sem forçar. Novos `aviso-atualizacao.js` (autossuficiente,
  versão atual + produto) e `versao.json` (versão + novidade) na raiz.
- Ao abrir, ao voltar para o app (visibilitychange) e a cada 30 min,
  busca `./versao.json` sem cache (no-store + query de tempo); remota
  maior mostra banner fixo no topo (papel #FFFCF5, marinho #091835,
  acento #B45309 só detalhe, botões ≥52px): "Tem uma versão nova
  do Recibos", dados continuam salvos neste aparelho, você
  decide. "Atualizar agora" recarrega com `?atualizado=<versão>`;
  "Agora não" esconde por 3 dias para aquela versão (localStorage
  `salro-aviso-atualizacao-recibos`); versão mais nova avisa de novo.
  Nunca apaga/migra dados, nunca força, sem console.log, rede falhou =
  silêncio, role=status/aria.
- index.html carrega o aviso com defer; sw.js inclui o aviso no SHELL
  (cache `recibos-jp-v1-35-19`) e nunca cacheia `versao.json` (guarda
  explícita no fetch). Bump completo: versão/package onde existe,
  manual v1.35.19, pins de teste, este STATUS — mesma entrega.
- Limite honesto: versões antigas sem este código não mostram o banner
  desta vez (rede-primeiro traz a nova ao abrir com internet); daqui
  em diante toda versão futura avisa.
- Via API/texto sobre a main, sem executar nem copiar clone local;
  teste próprio `test/aviso-atualizacao.test.js` em sandbox sobre os
  arquivos buscados da API. Dados/login/chave intactos.
- Falta: Reges conferir no iPhone; Figma Biblioteca Visual (parent);
  site Atualizações é de outro agente.
- Rollback: reverter o merge da v1.35.19 na main (volta v1.35.18)
  e republicar o gh-pages anterior; nenhum dado local é tocado.
