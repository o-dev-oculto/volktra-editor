# Interface gráfica (servidor, tela, "Editar agora")

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## Interface gráfica
- Abrir com dois cliques em **`Abrir VolktraEditor.bat`** ou no atalho **VolktraEditor** da Área de Trabalho (criado pelo
  instalador, com o ícone `interface\icone.ico`). Servidor Node puro, sem dependências; só escuta em 127.0.0.1.
- **Abre como programa** (`interface\janela.mjs`): o `.bat` roda `node interface\servidor.mjs --janela` → o servidor sobe
  **escondido** (registro em `%APPDATA%\VolktraEditor\servidor.log`), o console fecha e a interface abre no **modo aplicativo do
  Edge/Chrome** (janela própria, sem abas, perfil separado em `%APPDATA%\VolktraEditor\janela`, tamanho lembrado).
  A página (`?janela=1`) manda um sinal a cada 4 s (`/api/janela/sinal`); sem sinal por ~90 s o programa **fecha sozinho** (fechar a janela de verdade manda `/api/janela/saiu` → fecha em ~8 s). A janela abre com `--disable-background-timer-throttling` e afins: minimizada/atrás de outra, o Edge segurava o sinal (1 por minuto) e o programa fechava com a janela aberta (vídeos e telas vazios). Se o sinal falha 2x, a página mostra um aviso para abrir de novo pelo atalho —
  mas nunca no meio de edição do Claude, upload do YouTube ou voz (termina em segundo plano). Abrir de novo com ele rodando
  só abre outra janela. Links externos clicados na janela abrem no navegador do usuário (`/api/abrir-link`).
  **Todo programa que o servidor chama (ffmpeg, yt-dlp, powershell, explorer, node do motor) leva `windowsHide: true`**: o servidor
  roda sem console, e sem essa opção o Windows abre uma janela de terminal que pisca e fecha a cada chamada.
  Opções: `--console` (com --janela, mostra o registro no console), `--navegador` (aba, como era antes), `--sem-navegador` (testes).
- **Trava de segurança (início do servidor)**: Host que não seja `localhost`/`127.0.0.1` na porta = 403 em tudo (bloqueia site que
  aponta um endereço para o PC); POST/PUT/DELETE com `Origin` de outro endereço (ou `Sec-Fetch-Site: cross-site`) = 403 (bloqueia
  site aberto no navegador mandando "Editar agora" com pedido dele). Pedido sem Origin (programa local, testes) passa.
  Rota nova não precisa fazer nada: já fica protegida. Não tirar essa trava.
- **🧹 Limpar arquivos temporários** (botão em Meus vídeos; `interface\limpeza.mjs`): `POST /api/limpeza/medir` mede por trás,
  `GET /api/limpeza` dá o andamento e o resultado (a janela mostra a barra), `POST /api/limpeza/limpar` apaga de vez **só o que foi
  medido**: o que está em `trabalho\` de `projetos\*` e `exemplos\*` e que o motor refaz (pastas render-animado/render/quadros/
  previa/cortes; vídeos, áudios, imagens, .ass/.log/.f32) + envios `.parcial` com mais de 6 h. Fica sempre: .json/.txt/.srt,
  fundo*, enxuto*, o que o edicao.json/pedido.json citar ("trabalho/x"), pastas fora da lista e o projeto ocupado ou mexido há
  menos de 20 min. Arquivo novo de trabalho que NÃO se refaz → pôr nas exceções do `limpeza.mjs`.
- **Envio de arquivos** (`interface\envio.mjs`): toda rota que recebe arquivo usa `receberArquivo(req, destino)` (grava em `.parcial`, só troca
  no fim, apaga se o envio cair). O formulário manda `arquivos: [{ tipo, nome, tamanho }]` no `POST /api/projetos` e recebe de volta o
  `salvo` de cada um: nome repetido ganha `-2`; `video_editado.*` e `juntado.*` (nomes do programa) ganham `original-`. O
  `/concluir` recusa (409) enquanto falta arquivo. Envio parado = cartão com **Continuar envio** (`envio.js`, `GET .../envio`); clicar de novo em
  enviar no formulário também continua (`continuarEnvio: true`), sem mandar o que já chegou.
- **Geração que falha ou é cancelada** (Editor e Editor de cenas): `interface\reserva.mjs` guarda os arquivos de antes em
  `trabalho\reserva-editor\` e devolve; se o programa fechou no meio, devolve ao abrir (`voltarPendentes`).
- **Avisos e perguntas da tela** (`interface\publico\avisos.js`): `avisar(texto)`, `await confirmar('Pergunta?\n\ndetalhes')`, `await perguntar(texto, valor)`.
  **Nunca usar `alert`/`confirm`/`prompt`**; sem o `await`, a resposta é sempre "sim" (o teste das telas acusa).
- **Rascunho dos formulários** (`rascunho.js`): o que está preenchido fica no localStorage e volta ao abrir; some ao enviar ou limpar.
  Formulário novo → entrar em `TELAS`; estado fora de campo/chip com `id` → `lerRascunho()`/`porRascunho()` no módulo da tela.
- **Aviso do Windows** (`interface\avisos-windows.mjs`): sai quando uma tarefa demorada termina ou para e a janela não está na frente
  (`?foco=` no sinal da página). Liga/desliga na janela de acompanhar (`/api/avisos`). Tarefa demorada nova → chamar `avisarWindows`.
- **Testes** (`npm.cmd test`): `interface\testes\` abre uma cópia do programa numa pasta temporária (porta, %APPDATA% e projetos próprios, sem
  Lixeira nem avisos; `apoio.mjs`) e confere envio, exclusão, limpeza, Editor, Editor de cenas e todas as telas.
- `interface\servidor.mjs` (servidor/API) e `interface\publico\index.html` (tela). Cores da logo:
  verde **#22F23C** e preto; a logo é o `interface\logo.jpg` (o servidor aceita `logo.png/.jpg/.jpeg/.webp` em `interface\` ou na raiz).
- **Tamanhos (obrigatório)**: letra só `--letra-pp/p/n/m/g/gg` (12, 13, 15, 17, 20, 34 px) e canto só `--canto-p/m/g` (8, 12, 18 px), pílula 99px ou 50%. Ficam no
  `programa.css` (a página da oficina só tem ele). Só prévia de vídeo tem tamanho próprio. O `interface\testes\aparencia.test.mjs` acusa número solto.
- **Nome da IA**: nunca escrever "o Claude faz" na tela; usar `{IA}` no HTML fixo, `${nomeIA()}` no script e `nomeIA()` do `ias.mjs` no servidor (importar!).
  "Claude" fixo só quando for do Claude mesmo (planos, instalação). **Plural**: `qtd(n, 'vídeo')`, nunca "vídeo(s)".
- Botão apagado precisa dar para ler (contraste ≥ 4,5).
- Visual: **`interface\publico\tema.css`** (carregado por último; só refina as classes que já existem: vidro, rolagem
  personalizada, animações leves que desligam com "reduzir movimento") + **`tema.js`** (menu recolhível em ícones, lembrado no
  navegador; dica dos ícones; item ativo visível; paleta **Ctrl+K** "Ir para…" com todas as telas e abas do YouTube).
  **O verde é só do botão principal e do que está escolhido** (`.sel`, `.ativo`, `.ativa`). Título, borda, número, ícone, link e passar o
  mouse ficam em cinza e sem brilho: no tema.css `--verde-borda` e `--verde-fundo` são neutros de propósito; escolhido usa `--escolhido`.
  Menu lateral: logo e "Ir para…" fixos em cima, `#lateral-nav` com rolagem própria, bloco da IA embaixo (`#lateral-ia`: fechado mostra IA, modelo e uso da conta;
  aberto, os seletores e o mostrador; lembrado).
  **Nunca pôr etiqueta "NOVO"/"novo"** em itens do menu, cartões ou botões. O menu tem **7 itens**: Início, Criar, Meus vídeos, Áudio, Biblioteca, Meu canal e Configurações; cinco são grupos (`.menu-grupo` + `.menu-sub`, um
  aberto por vez, a tela atual abre o dela; `com-alerta` num item fechado aparece como ponto no grupo). Tela nova entra no `.menu-sub` do grupo dela, nunca como item solto (e um apelido de busca em `APELIDOS` no tema.js). A lateral usa `overflow: clip`
  (com `hidden`, `scrollIntoView` rolava a lateral inteira e escondia a logo).
- **Botão que ainda não pode ser usado diz o que falta**: `travarBotao(botao, 'O que falta.')` (index.html) deixa ele com cara de
  desabilitado, mostra o aviso ao lado (`.falta-dica`) e faz o aviso tremer no clique; `travarBotao(botao, null)` libera. Formulário
  de pedido: `prepararBotao(form, pendencias)` já faz isso e confere quando a tela abre; `pendencias()` devolve `[[texto, '#campo', 'nome curto'], ...]` e o
  rodapé fixo (`.formulario > .acoes`, sempre à vista) lista todas: o clique leva até o campo (`irAoCampo`). **Nunca deixar `disabled` sem explicar**:
  `disabled` só para "ocupado" (enviando, processando) ou com `title`/texto ao lado dizendo o motivo.
- **Início** (`inicio.js` + `inicio.css`, módulo `IN`): primeira tela, "O que você quer fazer?" com 6 cartões e os 4 últimos vídeos.
- **Formulário mostra só o essencial**: o resto leva a classe `so-mais` e abre no botão **Mais opções** (`.mais-opcoes` na `.form-grade`; lembrado por
  tela; fechado, resume o que está escolhido = `RESUMOS` no inicio.js). Vale em Editar, Vídeo animado, Cortes, Tutorial e Carrossel. Campo novo opcional
  nasce `so-mais` e entra no resumo; campo obrigatório nunca fica lá.
- **Legenda** (`criarLegenda`): no formulário só o resumo (`.leg-resumo`: amostra, fonte, tema, posição); "Mudar legenda" abre a janela `.leg-janela`, que fica
  no body. O módulo se acha por `$('.leg-resumo', form).parentElement._leg`.
- Layout: as telas ocupam a largura toda da área principal (sem largura máxima nem centralização). Os blocos dos formulários
  ficam dentro de `<div class="form-grade">`: a partir de 1440 px os passos andam em LINHAS na ordem (1 | 2, 3 | 4…), e os
  dois cards de cada linha ficam com a mesma altura; abaixo disso, 1 por linha. Bloco grande (legenda, estilo, roteiro
  longo) ou que ficaria sozinho na linha ganha `class="bloco largo"` (linha inteira). Grades de opções usam
  `repeat(auto-fill, minmax(...))` para render bem em qualquer largura.
- Telas do menu: **Editar novo vídeo** (nome, formato, vídeos, narração, roteiro, música, plataformas, cortar pausas),
  **Cortes para Shorts**, **Gerar cortes de vídeos horizontais animados** (animado deitado pronto → Shorts desenhados de novo em pé;
  `interface\animado-rotas.mjs` + tela `CA` no ferramentas.js; detalhes na skill cortes, "Cortes de vídeo animado"), **Vídeo tutorial**, **Gravar narração** (teleprompter), **Carrossel / post**, **Thumbnail**,
  **Vídeo animado** (roteiro, voz opcional, visual, materiais opcionais, duração, música, chamada final), **Roteiro** (gerador),
  **Estilos de vídeo** (biblioteca de estilos: prévia em pé e deitada lado a lado, exemplo, usar, pedir ajuste, variação, **📦 importar estilo pronto .zip**: `.claude\docs\bibliotecas.md`), **Importar biblioteca** (estilo novo a partir de vídeo de exemplo), Aprimorar voz, **Gerar voz** (texto → narração; `.claude\docs\gerar-voz.md`), **Sons e músicas** (biblioteca de áudio: ouvir e importar), Fontes, Transições
  , **Atualizações** (seção "Programa"; ver `.claude\docs\atualizacao.md`) e **Meus vídeos** (lista as pastas `projetos\video-*`, assiste o `video_editado.mp4`; busca, filtros por situação/tipo e ordem; cartão = miniatura
  (`interface\miniaturas.mjs`, guardada em `%APPDATA%\VolktraEditor\miniaturas`) + botão principal verde na linha toda +
  grade de 2 colunas + rodapé "📁 Abrir pasta" / "🗑 Excluir"). **Excluir** abre a janela `#m-excluir` → `DELETE /api/projetos/<id>`: a pasta
  inteira vai para a Lixeira do Windows. Projeto de cortes oferece **"Só os cortes"** (`DELETE /api/projetos/<id>/cortes`, rota própria: servidor antigo responde 404 em vez de apagar tudo): manda `cortes\` e `edicao.json` para a
  Lixeira, apaga `trabalho\cortes` e `trabalho\claude.json` e mantém o vídeo longo, `palavras.json` e as medições (energia, imagem, chat) →
  o cartão volta a "✨ Editar agora" (cortes novos sem baixar/transcrever de novo); live que acabou volta com `cortadoAte: 0` e
  `cortesACada: 0` (sem rodada automática). Recusa se o Claude está editando, a live está gravando, o vídeo está baixando, cortes/Editor
  estão gerando ou há upload do YouTube na fila desse vídeo, e avisa se algum arquivo está aberto.
- As telas novas (Cortes, Carrossel, Thumbnail, Gravar narração, janela de cortes/slides) ficam em `interface\publico\ferramentas.js`
  + `ferramentas.css` (carregados depois do script principal do index.html e usando as funções dele).
- Ao enviar, cria `projetos\video-<nome>\` com os vídeos, a narração, `roteiro.txt` e **`pedido.json`**
  (`titulo, formato, roteiro, musica, plataformas, videos, narracao, status`).
- "Chamada no final" (tutorial e animado) vem vazia: o usuário escreve a dele (vazio no `pedido.json` → o Claude escolhe
  uma que combine com o assunto).
- **Botão "Editar agora"** (na tela "Pedido salvo" e em "Meus vídeos"): o servidor roda o Claude Code do usuário sozinho
  (`claude -p`, stream-json, `--permission-mode acceptEdits`, só libera Read/Write/Edit/Glob/Grep + comandos `node`,
  `Get-ChildItem`, `Get-Content`). Código: **`interface\edicao-claude.mjs`**.
  **Antes do Claude, o próprio app** (sem IA) junta os vídeos e reconhece a fala nos formatos cortes / somente vídeo / vídeo +
  narração (`prepararFala`): andamento de 10 em 10% com o tempo que falta, cancelar continua de onde parou, e se o `palavras.json`
  já é do mesmo arquivo pula. No animado com **Várias vozes** (`pedido.personagens`, `prepararVozes`) ele roda o `motor\personagens.mjs`: um áudio por
  personagem (envio `tipo=voz` → pasta `vozes\`) vira uma narração só. Tela: `criarVozes` no index.html; nomes do roteiro: `POST /api/personagens/roteiro`. O prompt avisa o Claude para não transcrever de novo, não deixar comando esperando em segundo plano
  e usar `folha.mjs --quadros 8` em vídeo longo.
  Um vídeo por vez (fila), botão cancelar (mata o processo e o que ele abriu), andamento ao vivo num painel,
  resumo final com dúvidas/avisos e campo **"Quer mudar alguma coisa?"** (pede um ajuste = nova rodada com o pedido do usuário).
  Estado em `projetos\video-<nome>\trabalho\claude.json`. Status: `na-fila`, `editando`, `pronto`, `erro`.
  **"↻ Continuar de onde parou"** (vídeos, estilos, perfis): tarefa que parou no meio depois de chamar a IA (limite de uso da conta,
  erro, cancelada, programa fechado) fica com `podeRetomar` no claude.json; `POST .../editar|criar|gerar { retomar: true }` faz a mesma
  tarefa (mesmo ajuste) continuar: Claude = `--resume <sessao>` (id da conversa guardado em `sessao`) + pedido curto; outras IAs ou conversa
  sumida = pedido inteiro + lista do que já foi feito (`retomada.feito`), com a ordem de não refazer nem criar outro id. `limite.renova` =
  hora em que a conta volta (do `rate_limit_event`), mostrada no erro. "Começar do zero" continua existindo (pede confirmação).
  "Pronto" depende do tipo (`saidaDoPedido` no servidor): `video_editado.mp4`; cortes = `cortes\cortes.json`; carrossel = `carrossel\carrossel.json`.
  **IA, modelo e esforço** (`interface\ias.mjs`, ver `.claude\docs\ias.md`): seletor "Assistente de IA" (`.sel-ia`) no menu lateral e
  seletores de modelo/esforço no menu lateral e ao lado de todo seletor de modelo (o `.sel-esforco` é criado sozinho do lado de cada
  `.sel-modelo`; mesma escolha em todos, lembrada no navegador). A tela manda a escolha para `POST /api/claude/escolha` (ao abrir e ao
  trocar) → `projetos\claude-escolha.json` (`{ ia, modelo, esforco }`). **Toda chamada de IA do app** sai de `rodarIA()` (edição, ajustes,
  cortes e rodadas automáticas da live, estilos, mesclar atualização, roteiro, YouTube): modelo do pedido (vazio = o guardado) + esforço
  guardado, na IA escolhida. Claude: `MODELOS` '' (padrão da conta), fable, opus, sonnet, haiku (apelidos = sempre a versão mais nova);
  esforços '' (padrão do modelo), low, medium, high, xhigh, max. O esforço só vai se o `--help` do programa mostrar a opção (versão antiga
  daria erro); sem ela o seletor fica desligado com a dica de atualizar.
  A edição grava `modelo`/`esforco` no claude.json (vale o escolhido na hora do pedido, mesmo esperando na fila).
  O servidor recusa estilo/transição que não conhece (servidor aberto antes de o estilo existir) em vez de trocar pelo padrão.
  **Quando rodar por esse botão não há ninguém para responder:** nunca perguntar; decidir, anotar e listar as dúvidas
  na última mensagem (é ela que aparece para o usuário). Escrever em português, inclusive as descrições dos comandos.
- **Conferir em vez de refazer**: "Editar agora" num vídeo que JÁ tem `video_editado.mp4` (botão "✔ Conferir se está ok"
  no painel; em Meus vídeos o botão é "Editar / ajustar") = o Claude só valida (skill conferir-video) e só refaz se achar problema real.
  Num ajuste, primeiro vê se ele já está feito. O `edicao-claude.mjs` dá "pronto" se o Claude terminou bem e a saída existe
  (`refeito` no claude.json diz se gerou de novo).
- **Menu Roteiro** (`interface\roteiro-claude.mjs`, POST `/api/roteiro`): ideia + tipo/duração/tom → `claude -p --tools ""
  --no-session-persistence` numa pasta temporária → texto (título, roteiro com tempos e "Na tela:", legenda do post, hashtags) só
  para copiar. **O roteiro não é salvo** (nem pasta, nem sessão). Um roteiro por vez; fechar a tela mata o processo.
  **Perfis** (os mesmos PERFIS DE CANAL do vídeo: `interface\perfis.mjs`, `projetos\perfis\<id>\perfil.json`, ver `.claude\docs\perfis.md`; a atualização não mexe): nome, sobre o
  canal, regras e até 12 roteiros-modelo (anexar .txt/.md/.srt/.vtt ou colar; Word/PDF = copiar e colar) + as escolhas padrão
  (tipo/duração/tom/público/chamada). Com perfil, o `/api/roteiro` recebe `perfil: <id>` e o servidor lê o perfil e põe os modelos
  no pedido (os mais novos primeiro, até 60 mil letras, entre `<modelo>`; copiar o estilo, nunca o conteúdo). "⭐ Guardar no perfil"
  acrescenta o roteiro da tela (com as mudanças do usuário) como mais um modelo. Rotas: GET/POST `/api/roteiro/perfis`,
  GET `/api/roteiro/perfis/<id>`, POST `.../<id>/modelo`, DELETE `.../<id>/apagar`. O último perfil usado volta sozinho (localStorage).
  Andamento ao vivo: `stream-json --include-partial-messages` → o servidor responde em NDJSON (`etapa`/`texto`/`fim`/`erro`)
  → janela `#m-roteiro` com etapas, cronômetro e o texto aparecendo enquanto o Claude escreve (Cancelar / Esc para).
- **Menu Perfis de canal** (Biblioteca; `interface\perfis.mjs` + `interface\publico\perfis.js`, módulo `PF`; detalhes em `.claude\docs\perfis.md`):
  ver/editar o padrão de cada canal; "✨ Criar perfil com a IA" (descrição + vídeos de referência/link/arquivos fixos → tarefa da IA com o
  motor do "Editar agora", `prefixo: 'perfis\'`, acompanhada na mesma janela `#m-edicao` com `tipo 'perfil'`); "⭐ Virar perfil" no rodapé
  dos cartões de Meus vídeos. Os formulários Editar novo vídeo, Cortes, Tutorial e Vídeo animado ganham a barra "⭐ Perfil do canal" no topo
  (`.sel-perfil` → `pedido.perfilCanal`; escolher ajusta proporção, formato, estilo, paleta, transição, música, chamada e marca). A janela de
  ajuste mostra a caixinha "⭐ Guardar no perfil" quando o vídeo tem perfil (`guardarNoPerfil` → `aoTerminar` do editor no servidor).
  Vídeo animado com Livre: lista "Momentos do vídeo" (`pedido.momentos`).
- **Menu Importar biblioteca** (`interface\biblioteca.mjs`): o usuário anexa vídeo(s) de exemplo → `projetos\estilo-<nome>\`
  (vídeos + `pedido.json` com `tipo: "estilo"`, `observacoes`) → o mesmo motor do "Editar agora" (`criarEditor(..., { prefixo: 'estilo-',
  saida: 'exemplo.mp4', prompt: promptEstilo })`) manda o Claude estudar quadro a quadro (`folha.mjs --pasta estilo-X --de <vídeo>`),
  escrever `analise.md`, criar o estilo no `motor\visuais.mjs` (+ animado.html/cenas-motion.js/tres.js, skill video-animado, CLAUDE.md),
  o modelo `exemplos\animado-<id>`, a miniatura `interface\publico\estilos\<id>.jpg`, `estilo.json` e `exemplo.mp4` na pasta.
  Só a gramática de edição: nunca copiar logo/personagem/foto/música do exemplo. Rotas `/api/estilos/<id>/(arquivo|concluir|criar|edicao|cancelar|abrir)`
  e `POST /api/estilos/de-link` ("🧬 Clonar estilo" da área YouTube: baixa o vídeo e já começa).
  O servidor relê o `visuais.mjs` quando ele muda e a tela do Vídeo animado cria sozinha o cartão de todo estilo que não tem cartão fixo,
  toda vez que a tela é aberta (`AN.atualizarEstilos`; não precisa reabrir o servidor nem editar o index.html).
  **Excluir estilo** ("🗑 Excluir" no rodapé dos cartões de Estilos de vídeo e Importar biblioteca, janela `#m-excluir`):
  `DELETE /api/estilos/biblioteca/<estilo>` ou `DELETE /api/estilos/<pasta>/excluir` (rotas próprias) → as pastas `projetos\estilo-*` do
  estilo vão para a Lixeira e o id entra em `projetos\estilos-excluidos.json` (id → data). O código do estilo **fica** no `visuais.mjs`
  (vídeos já feitos com ele refazem igual); o `/api/visuais` tira os excluídos de `estilos` e manda `excluidos` (a tela do Vídeo animado
  esconde o cartão, até os fixos). O estilo padrão não pode ser excluído; recusa se o Claude está mexendo nele ou o vídeo ainda baixa.
  Trazer de volta: chips "↺" no fim de Estilos de vídeo (`POST /api/estilos/biblioteca/<estilo>/restaurar`). Estilo criado depois
  com o mesmo id (estilo.json mais novo que a exclusão) volta a aparecer sozinho.
  Listas que se atualizam sozinhas (Meus vídeos, Importar biblioteca) usam `trocarHtml`: só redesenham se mudou e a animação de entrada
  dos cartões roda só na 1ª vez (senão os cartões piscam a cada 3 s). As pastas `estilo-*` não aparecem em "Meus vídeos".
- O `editar.mjs` grava em `trabalho\saida-parcial.mp4` e só troca o `video_editado.mp4` no fim (cancelar no meio não estraga o anterior).
- Quando o usuário pedir "edite o vídeo video-<nome>": ler o `pedido.json`, montar o `edicao.json`
  a partir do roteiro (o formato já vem escolhido no pedido — não precisa perguntar) e seguir o "Como fazer".
  Se houver mais de um vídeo, juntar na ordem da lista `videos`.
- **Andamento da edição** (janela "Acompanhar" e cartões de Meus vídeos; `interface\andamento.mjs` + `andamento()` no `edicao-claude.mjs`): etapas (Preparar →
  IA montando → Gerar o vídeo → Conferir), a porcentagem **medida** do que roda no computador ("Desenhando o vídeo: 62% · falta ~3 min") e a **geral estimada**
  ("~58%"), pelo tempo que as edições do mesmo tipo costumam levar. O trabalho da IA não dá para medir: a geral nunca volta para trás, para em 97 até
  o vídeo ficar pronto e não aparece sem histórico (nem quando a IA só confere). A medida vem de `trabalho\andamento.json`, que os scripts do motor gravam com
  `andar()` (`motor\andamento.mjs`; `passarAdiante()` = o script chamado continua no mesmo arquivo; ffmpeg com porcentagem = `ffmpegAndando()`).
  **Script novo que demora: chamar `andar()`.** O arquivo some no fim; de um processo que já morreu, é ignorado. Teste: `interface\testes\andamento.test.mjs`.
- **Previsão da edição do Claude** (`interface\edicao-claude.mjs`): cada "Editar agora" que termina anota tipo (formato/cortes/carrossel/
  estilo), se foi ajuste, tempo, passos (`num_turns`) e custo equivalente na API (`total_cost_usd`) em `projetos\historico-claude.json`
  (até 300; na 1ª vez começa com as edições guardadas nos `claude.json`). `GET /api/projetos/<id>/previsto[?ajuste=1]` = mediana das
  últimas 8 que deram certo do mesmo tipo → aparece na tela "Pedido salvo" e no painel durante a edição ("costuma levar ~X").
  O custo é só referência: no plano Pro/Max ele sai da cota da conta, não é cobrado à parte.
- **Banco de mídia** (menu, seção Áudio) e **🎬 Editor de cenas** (Meus vídeos, vídeos animados): ver `.claude\docs\midia.md` e `editor-tela.md`.
