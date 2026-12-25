# Cortes para Shorts — detalhes técnicos

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## CORTES PARA SHORTS
Menu **Cortes para Shorts**: um vídeo longo (live, podcast, aula, entrevista) vira vários vídeos curtos 9:16 com o padrão de
edição. Pedido: `pedido.json` `tipo: "cortes"` + `modo` (separados | melhores) + `quantidade` (auto|3|5|8|10|15|20|30; auto = ~1 a cada 6 min), `duracaoCorte` (auto|30|60|90), `enxugar`
(nao|sim|zoom, padrão sim), `chamadaFinal`, `musica`, `legenda`; o `roteiro.txt` = o que o usuário quer nos cortes.
- Código: **`motor\cortes.mjs`** (campos no topo). Cada corte: recorta o trecho (reencode, corte exato) → palavras do trecho já
  corrigidas → `enxugar.mjs` (se pedido) → carimbos convertidos → `editar.mjs` → `cortes\NN-titulo.mp4` + `.srt` + `.txt`
  (título + legenda do post + hashtags) e a lista `cortes\cortes.json`. Trabalho em `trabalho\cortes\NN\`.
- **Tempos (inicio, fim, carimbos, sons) sempre do vídeo LONGO**: o script converte para o tempo de cada corte (inclusive
  depois de cortar as pausas). `chamada` = texto final dourado + boom nos últimos 2,2 s. `focoX` geral ou por corte.
- Modelo: `exemplos\cortes\edicao.json`. Como fazer e critério de escolha dos trechos: skill **cortes**.
  1. Vários vídeos → `juntar.mjs`. 2. `transcrever.mjs` (pelo "Editar agora" o app já fez 1 e 2 antes de chamar o Claude).
  3. `node motor\cortes.mjs --pasta video-X --texto` (fala em parágrafos com tempo e índice) → escolher os trechos.
  4. `folha.mjs --de <video> --quadros 8` → `focoX` (rápido mesmo em live de horas).
  5. `node motor\cortes.mjs --pasta video-X` (`--so N` refaz um). 6. Conferir cada corte (`conferir.mjs --de cortes\NN-x.mp4`).
- **Já baixados** (3º cartão no passo 2 do Cortes, `GET /api/baixados`): lista os projetos com `link` no pedido e `original.mp4`
  completo (duração, tamanho, "fala já reconhecida", "já tem cortes"). Escolher = reaproveita a MESMA pasta (nome travado, envio com
  `continuar: true`), sem baixar de novo, e volta o layout marcado da última vez.
- **Chat da live** (`motor\chat.mjs`, opção "💬 Usar o chat da live" no Cortes, `pedido.chat`): VOD do YouTube = replay do chat pelo yt-dlp
  (`live_chat`, tempo de cada mensagem no vídeo; o "Editar agora" baixa antes do Claude); live ao vivo = YouTube pelo yt-dlp (live_chat ao
  vivo) e Twitch pelo chat público (IRC por WebSocket, login anônimo `justinfan`, só leitura), convertido do relógio para o tempo do
  `ao-vivo.mp4` pelas `partes` da gravação. Twitch VOD e Kick: sem chat. Saída `trabalho\chat.json`. Sinal = mensagens + risadas (kkkk) +
  pedidos de clipe (CLIPA) + espanto + Super Chat/bits, **relativo ao ritmo normal do chat** (±5 min; o começo da live é sempre agitado) e
  olhando 4–15 s depois do momento (o chat reage atrasado). No `cortes.mjs --texto`: **💬CHAT** nos parágrafos, "💬 Chat da live" com os
  picos e mensagens de exemplo, e o chat entra na nota dos 🎯 candidatos.
- **Revisão visual dos cortes** (`interface\revisao.mjs`, opção "✂ Revisar os cortes antes de gerar" = `pedido.revisar`, ligada por padrão):
  na 1ª escolha o Claude monta o edicao.json (com `nota` 1–10 e `motivo` de cada corte) e **para** (não roda o cortes.mjs); "pronto" desse
  passo = o edicao.json existe; status `revisar` em Meus vídeos → **✂ Revisar cortes**. Janela: lista (aprovar/descartar), player do
  vídeo longo, começo/fim (±1 s, ±0,2 s, "ponto do vídeo", clicar na PALAVRA da fala para começar/terminar nela), título, "+ Novo corte
  aqui", linha do tempo da live inteira (volume + chat + cortes). **Gerar** = `cortes.mjs --so N1,N2` direto, sem IA (`POST
  /api/projetos/<id>/revisao/gerar`, andamento ao vivo). Descartar = `"descartado": true` no item (os números não mudam; o cortes.mjs
  apaga o vídeo dele). Também abre por "✂ Revisar tempos" no "Ver cortes" (ajuste depois de gerado). Rodadas de live e "gerar mais"
  continuam gerando direto.
- **Live AO VIVO** (link de live ainda no ar → caixa "🔴 Essa live está AO VIVO" no passo 2): **grava a partir de agora** (o que já passou
  não entra) e faz cortes DURANTE a live. Motor sem IA `motor\aovivo.mjs`: yt-dlp dá os endereços (YouTube = vídeo e áudio separados;
  Twitch/Kick = um só) e o ffmpeg grava em pedaços de 30 s (`aovivo\seg_NNNNN.ts`, lista dos fechados em `aovivo\lista-N.csv`);
  caiu/endereço venceu = pega outro e continua (sem internet, insiste por até 30 min e a tela mostra "Sem conexão com a live"; só encerra
  antes disso se o site confirmar que a live acabou); a cada 5 min gravados reconhece a fala do bloco e soma no `palavras.json` (tempo do
  `ao-vivo.mp4`); `aovivo\previa.mp4` (1º minuto) serve para marcar a webcam; acabou/parou = reconhece o resto, junta em
  `ao-vivo.mp4` e apaga os pedaços. Estado em `trabalho\aovivo.json` (do motor); parar = arquivo `trabalho\aovivo-parar`.
  Servidor `interface\aovivo.mjs` (rotas `/api/projetos/<id>/aovivo[/cortes]`, agendamento em `trabalho\aovivo-cortes.json`:
  `cortesACada` 30 | 60 | 0 = só quando pedir | `fim`, `cortadoAte`, `modelo`). Cada **rodada**: junta o que já foi gravado em
  `ao-vivo.mp4` → ajuste para o Claude com o trecho [cortadoAte, fala reconhecida] (só cortes NOVOS, `--so N1,N2`; 1ª rodada = pedido
  completo + o trecho). A rodada automática só começa depois que o pedido foi enviado; quando a live acaba (e os cortes não são
  "só quando pedir") faz a última rodada. "Editar agora" numa live = rodada do trecho novo. O programa não fecha sozinho enquanto
  grava. Meus vídeos: linha "🔴 Gravando · X min" + botão **Live** (painel: frequência, Gerar cortes agora, Parar, Continuar gravando
  se o programa foi fechado no meio). `pedido.aovivo` = live (o "Editar agora" não retranscreve).
- **Vídeo por LINK** (YouTube, Twitch, Kick…): `motor\ytdlp.mjs` usa o **yt-dlp.exe** (roda sozinho, sem Python instalado), baixado do
  GitHub oficial no 1º uso para `%APPDATA%\VolktraEditor\bin\` e atualizado a cada 7 dias. Na tela: "Ver vídeo" (`POST /api/link/info`:
  título, canal, duração; live ainda no ar é recusada) → trecho opcional (começo/fim) → "Baixar" cria a pasta do projeto e baixa para
  `original.mp4` (até 1080p; `POST/GET/DELETE /api/projetos/<id>/baixar` = começar/progresso/cancelar) → "Enviar" regrava o pedido
  (`continuar: true`) mantendo `videos`, `link`, `trecho` e `origem`. A tela avisa: só lives/vídeos do usuário ou com permissão.
  Terminal: `node motor\ytdlp.mjs --info LINK` · `--pasta video-X --link LINK [--de 1:00:00 --ate 1:30:00]`.
- **Layout de live com webcam** (`motor\layout.mjs`, `pedido.layout`): o usuário marca a webcam (retângulo verde) e a área do jogo (azul)
  num quadro e escolhe `cam-jogo` (cam em cima), `jogo-cam`, `jogo-cam-canto` (canto esq/dir), `jogo`, `cam` ou normal; `legenda`
  meio (na emenda) | baixo | cima; `proporcaoCam` 0,25–0,5. **Formato da webcam**: `formatoCam` `reto` (padrão, preenche a faixa) |
  `arredondado` | `quadrado` | `circulo` (webcam que já é redonda no vídeo: marcar a área justa em volta dela), `borda` (false = sem borda
  nem linha na emenda) e `corBorda` "#RRGGBB". Fora do `reto` a cam fica solta em cima do jogo (canto) ou do jogo borrado (faixa e só a cam);
  a conta é repetida na prévia do `ferramentas.js` (mudou uma, mudar a outra). O `cortes.mjs` monta o 9:16 no mesmo passo do recorte (emenda verde) e
  põe a legenda e os textos que pulam na altura certa do layout. Sem `layout` no edicao.json, usa o do `pedido.json`.
- `cortes.mjs --texto` marca os parágrafos de **🔊ALTO** (volume acima do percentil 90: grito, risada, empolgação) e lista os 10 maiores
  picos de áudio — sinal forte de momento bom em live (cache em `trabalho\energia.json`).
- **Momentos de imagem** (`motor\visual.mjs`, sem IA): o vídeo longo inteiro em miniatura (64×36, 4 quadros/s, `-skip_frame noref`:
  live de 2 h ≈ 2–3 min; a placa de vídeo foi MAIS lenta), **sem a webcam marcada no layout**. Por segundo: quanto a imagem mudou,
  brilho, vermelhidão e uma assinatura da tela (grade 8×4). Tipos: 💥 brusca, ⚡ clarão, 🌑 apagou, 🟥 vermelha, 🌀 agito — sempre
  **relativo ao ritmo normal da live** (mediana de ±60 s). Abrir mapa/menu/celular/loading também muda a tela: cai se um lado da troca
  fica parado ou se a tela de antes/depois se REPETE na live. Nota 0–10 por tipo + 3 com **🗣 reação** (pico de voz novo e no top 10%
  nos 5 s depois = o streamer reagiu; é o sinal mais forte). O `--texto` marca **🎬TELA** nos parágrafos, lista "🎬 Momentos de imagem"
  e soma na nota dos 🎯 candidatos (`--sem-imagem` pula). Cache em `trabalho\visual.json` (`ao-vivo.mp4` mede só a parte nova).
  O "Editar agora" mede antes do Claude (`prepararImagem` no `edicao-claude.mjs`). Ainda sobra menu/mapa: o Claude confere com `folha.mjs --t`.
- **Rosto sempre enquadrado** (`motor\rosto.mjs`, sem IA paga): no layout Normal com vídeo deitado, o 9:16 **segue o rosto de quem fala**.
  Detector UltraFace (`motor\modelos\rosto-rfb640.onnx`, MIT, ~18 ms/quadro no onnxruntime-node que já vem com o Whisper): lê o trecho
  a 10 quadros/s, acha rostos 5×/s e liga em trilhas (pessoas). Só segue pessoa presente em ≥ 30% do trecho e com rosto ≥ 10% da
  altura (rosto pequeno no canto = webcam → use layout; rosto que aparece e some = personagem de jogo). Quem fala = cuja boca mexe
  **junto com a voz** (correlação boca × volume em ±3 s; o movimento da testa é descontado). Câmera: segue suave com zona morta;
  troca de quem fala = corte seco (≥ 0,8 s de liderança, ≥ 1,5 s desde a última troca); 2 pessoas que cabem juntas = enquadra as duas.
  O `cortes.mjs` aplica no recorte (`sendcmd` + `crop`, arquivo `trabalho\rosto.cmd` lido pela pasta de trabalho porque "E:" quebra o
  filtro) e o corte já sai 9:16 (o editar.mjs não recorta de novo). Sem rosto = `focoX` fixo. `"seguirRosto": false` (geral, no corte
  ou `pedido.seguirRosto`, caixa "🙂 Seguir o rosto de quem fala" no layout Normal) desliga. Teste: `node motor\rosto.mjs --pasta video-X --de 120 --ate 160`.
- **Melhores momentos** (`pedido.modo: "melhores"`, chips "Cortes separados / ⚡ Melhores momentos" no Cortes e nos cortes de animado;
  `quantidade` 1|2|3, `duracaoCorte` 30|60|90): o corte tem `"trechos": [{ inicio, fim }]` no lugar de inicio/fim. O `cortes.mjs` recorta
  cada trecho (rosto seguido em cada um; se algum não tiver rosto, ele corta fixo no `focoX` para todos saírem 9:16), junta em ordem com
  fade de 40 ms no som, converte palavras/carimbos/sons pelo trecho de cada um e põe whoosh-curto + `zooms` (punch-in sem texto,
  `editar.mjs`) em cada emenda. `--texto` com `modo: melhores` (ou `--curtos`) lista os ⚡ pedaços de 10 s mais fortes. No `cortes.json`
  o item leva `trechos`; a revisão (`revisao.mjs`) aceita `trechos` no PUT e a tela mostra abas por trecho (ajustar, ＋ Trecho aqui,
  tirar, mover, tocar todos). Prompt do "Editar agora": `edicao-claude.mjs`.
- "Pronto" = existe `cortes\cortes.json`. Em Meus vídeos: "Ver cortes" (assistir, baixar, .srt, copiar o texto do post),
  **✎ Ajustar** em cada corte (pedido de ajuste `[Só o corte N — "título" (tempos)] …` → o Claude muda só aquele item e roda `--so N`)
  e **+ Gerar mais cortes** (5/10/15: mantém os atuais e acrescenta novos com `--so N1,N2,N3`). O prompt de ajuste de cortes
  (`edicao-claude.mjs`) proíbe rodar o `cortes.mjs` sem `--so`.
- `--texto` termina com os **🎯 Momentos candidatos** (janelas de 45 s com mais fala + volume alto + !/?, espalhadas pela live) e a
  **meta do auto: ~1 corte a cada 6 min** (live de 2 h ≈ 20); duração auto 25–60 s. Marcações de som ([Música], (risos)) e laços do
  Whisper ("e aí e aí e aí…") saem pelo `motor\fala.mjs` (transcrever, cortes e editar; mantém os índices das `correcoes`).
  Os cortes aparecem no Upload do YouTube ("Dos meus vídeos"), um por um.

## Cortes de vídeo animado (menu "Gerar cortes de vídeos horizontais animados")
Vídeo animado DEITADO (feito pelo `animado.mjs`, 1920x1080) → Shorts EM PÉ desenhados de novo pelo motor (nada de fundo borrado
nem recorte do vídeo deitado). Código: `motor\cortes-animado.mjs` + `motor\cortes.mjs` (ramo "animado"). Rotas e tela: `interface\animado-rotas.mjs`.
- Projeto: `projetos\video-<origem>-cortes\` com `pedido.json` tipo "cortes" + `"animado": "video-<origem>"` + `"zoomVertical"`.
  O app roda `cortes-animado.mjs --preparar` antes do Claude: `longo.mp4` = ligação física para o vídeo pronto da origem (não
  ocupa espaço; refeita se a origem mudar) e `palavras.json` = a narração do animado no tempo do vídeo (com as correções dela).
- Escolher trechos: `node motor\cortes-animado.mjs --pasta video-X --cenas` (cenas com tempo, placa "DIA N" e a frase de cada plano)
  + `cortes.mjs --texto`. Começar numa troca de plano com gancho e terminar numa frase completa; trecho de ação sem fala vale (ele tem
  música e efeitos). Um corte pode juntar a virada mais forte de um dia inteiro.
- `edicao.json`: o de cortes de sempre + `"animado"`, `"video": "longo.mp4"`, `"zoomVertical"` (do pedido). Sem `musica` (o som do
  vídeo pronto já tem narração, música e efeitos), sem `layout`, `recorte`, `enxugar` nem `seguirRosto`. Os textos do próprio animado
  (placa, HUD, títulos) já aparecem no quadro em pé: use poucos carimbos (gancho no começo + chamada no fim), em cima (`carimboY` ~470)
  para não brigar com o HUD.
- Animado cheio de texto na tela (listas, números, cinético): a legenda por cima encavala com a cena. Cada corte aceita
  `"legenda": { "trechos": [[ini, fim]] }` (tempo do CORTE, somado trecho a trecho na compilação), que entra por cima da `legenda` geral:
  copie os `legenda.trechos` do edicao.json da origem (onde ela só mostrava legenda sobre vídeo/gravação) convertidos para o corte.
- O `cortes.mjs` desenha cada trecho com `animado.mjs --orientacao vertical --trecho a-b` (~1,3 s de espera por segundo de corte) e
  junta o som do `longo.mp4`. Prévia de um quadro: `animado.mjs --pasta <origem> --orientacao vertical --t SEG`.
