---
name: cortes
description: Transforma um vídeo longo (live, podcast, aula, entrevista) em vários vídeos curtos 9:16 do VolktraEditor — transcreve, escolhe os melhores trechos (gancho, ideia completa), enquadra, põe textos que pulam e chamada final, gera cortes\NN-titulo.mp4 + .srt + texto do post. Use quando o pedido.json tiver tipo "cortes" ou pedirem "cortes", "clipes", "Shorts de um vídeo longo".
---

# Cortes para Shorts (VolktraEditor)

Regras gerais no CLAUDE.md; detalhes técnicos (live, chat, revisão, layout, rosto, link) em `referencia.md` (nesta pasta) — ler antes. Esta skill é o roteiro e o **critério de escolha dos trechos**.

## 1. Preparar
- Leia o `pedido.json`: `videos`, `modo` (separados | **melhores** — ver 3b), `quantidade` (auto|3|5|8|10|15|20|30; auto = ~1 a cada 6 min; no modo melhores 1|2|3),
  `duracaoCorte` (auto|30|60|90), `enxugar` (nao|sim|zoom),
  `chamadaFinal`, `musica`, `legenda`, e o `roteiro.txt` (= o que o usuário quer nos cortes; pode ser genérico).
- Vários vídeos → `node motor\juntar.mjs --pasta video-X` e use `"video": "juntado.mp4"`.
- `edicao.json` a partir de `exemplos\cortes\edicao.json`: `video`, `legenda` (do pedido), `musica` (null = false),
  `enxugar` (`sim` → `{ "zoom": false }`, `zoom` → `{ "zoom": true }`, `nao` → apague o campo), `encaixe: "cortar"`.
- `node motor\conferir.mjs --pasta video-X --de <video>` → resolução e duração. < 720 px no lado menor = avisar.
- Vídeo veio por **link** (`pedido.link`, `pedido.origem`): já está em `original.mp4` (se `pedido.trecho` existe, é só aquele pedaço da
  live: os tempos começam do zero). Se a origem não for do próprio usuário, avise sobre direitos para repostar.
- **Layout de live** (`pedido.layout`): copie para `"layout"` no edicao.json como veio (o cortes.mjs já monta cam + jogo e põe a
  legenda/textos na altura certa). Pediram webcam redonda, quadrada, sem borda ou de outra cor → `formatoCam`, `borda`, `corBorda` no `layout`. Não use `focoX` junto: o enquadramento vem das áreas marcadas.

- **Live ao vivo** (`pedido.aovivo`): o vídeo é `ao-vivo.mp4` (cresce a cada rodada) e a fala vem em blocos do `motor\aovivo.mjs`.
  Cada rodada pede cortes só de um TRECHO (o pedido de ajuste diz de quanto a quanto): olhe só esse trecho no `--texto`, mantenha os
  cortes que já existem e gere só os novos com `--so N1,N2,...`. Nunca rode o cortes.mjs sem `--so` numa live que já tem cortes.

## 2. Ouvir
Pelo botão "Editar agora" o app JÁ reconheceu a fala antes de te chamar (o `palavras.json` existe e o `trabalho\transcricao.json`
diz de qual arquivo): não rode de novo. Rodando à mão: `node motor\transcrever.mjs --pasta video-X` (live de 2 h ≈ 15–25 min;
retoma se parar). Nunca deixe o comando em segundo plano para "esperar o fim", e nunca procure "erro" na saída para saber se
terminou (a fala tem "errou", "erro"...): rode e espere o código de saída.
Depois `node motor\cortes.mjs --pasta video-X --texto` → a fala em parágrafos com tempo (`[m:ss–m:ss] (#i–#j)`).
Corrija nomes/termos errados em `correcoes` (índices `#` do texto) só nos trechos que vão virar corte.

## 3. Escolher os trechos (o mais importante)
**Leia a live INTEIRA, do começo ao fim** (o `--texto` de uma live de 2 h tem ~600 linhas: leia tudo, em partes se precisar).
No fim do `--texto` vêm 3 ajudas: os marcadores **🔊ALTO**, os "Picos de áudio" e os **🎯 Momentos candidatos** (janelas de
45 s com mais fala + empolgação + volume, espalhadas pela live toda) e a **meta** de quantos cortes fazer. Passe por TODOS os
candidatos (e pelos trechos entre eles) antes de decidir.
**Momentos de imagem** (live de jogo, principalmente): parágrafos **🎬TELA** e a lista "🎬 Momentos de imagem" mostram onde a TELA
mudou de repente (💥 brusca: morte, susto, teleporte · ⚡ clarão: explosão, vitória · 🌑 apagou: morte, desmaio · 🟥 vermelha: dano ·
🌀 agito: perseguição, tiroteio). O momento já é o da imagem (sem o atraso do chat). **🗣 reação** = a voz explodiu logo depois:
é o melhor tipo (aconteceu algo no jogo E o streamer reagiu) — comece o corte ~5–10 s ANTES para mostrar o que levou ao momento.
Sem 🗣, desconfie: abrir mapa, menu, celular ou loading também mudam a tela. Antes de usar um 🎬 sem reação, olhe o quadro
(`node motor\folha.mjs --pasta video-X --de <video> --t <segundo>`). Sozinho, um 🎬 sem fala boa não sustenta um corte.
**Chat da live** (quando existe: `trabalho\chat.json`, baixado pelo app): parágrafos **💬CHAT** e a lista "💬 Chat da live"
mostram onde o PÚBLICO reagiu acima do normal (risadas "kkkk", "CLIPA", espanto, Super Chat), com mensagens de exemplo.
É o sinal mais forte de momento bom: o momento fica ~5–15 s ANTES do pico do chat. Leia as mensagens: chat reclamando
("tá sem som", "travou") é problema técnico, não corte; chat perguntando sobre o assunto mostra o que interessa ao público. Em live, grito/risada/empolgação costuma ser o melhor momento (comece
o corte uns segundos ANTES do pico, para mostrar o que causou a reação). Um bom corte:
- **Começa com gancho**: a 1ª frase já prende sozinha (pergunta, afirmação forte, número, conflito, "o erro que…").
  Nunca começa no meio de uma frase, com "e aí", "então", ou respondendo algo que não aparece no corte.
- **Ideia completa**: tem começo, meio e fim; quem não viu o vídeo longo entende. Termina numa frase fechada
  (ponto final da fala), de preferência numa conclusão, virada ou frase de efeito.
- **Duração**: `duracaoCorte` (máximo) ou, em "auto", **25–60 s** (o ideal fica em 30–45 s). Menos de 20 s quase nunca se
  sustenta: se o momento é curto, puxe o contexto de ANTES (o que levou à reação) e a reação/conclusão DEPOIS. Melhor 35 s
  ótimos que 60 s com barriga.
- **Não repete** assunto de outro corte e não se sobrepõe a outro corte.
- `quantidade: auto` → a **meta do `--texto`: ~1 corte a cada 6 min de vídeo** (live de 2 h ≈ 20 cortes; podcast/aula de 1 h ≈ 10).
  Em live de jogo quase tudo vira corte bom: reação a algo do jogo (susto, descoberta, bug, falha, vitória), opinião forte,
  história contada, curiosidade/dica, piada, momento com o chat (com contexto), anúncio/novidade. Só fique abaixo da meta se a
  live tiver mesmo muito trecho morto (só dirigindo calado, tela de carregamento, leitura de nomes do chat) e diga quantos
  ficaram de fora e por quê. Se pediram N, entregue N (pegue os N melhores; não há N bons = faça os bons e avise).
- Espalhe pela live: não concentre os cortes no começo. Patrocínio/propaganda só vira corte se o usuário pedir.
- Respeite o roteiro do usuário (assuntos a focar ou a evitar).
- `inicio` = ~0,15 s antes da 1ª palavra; `fim` = ~0,3 s depois da última (veja os tempos no `palavras.json`).

## 3b. MELHORES MOMENTOS (`pedido.modo: "melhores"`)
Cada corte é UM Short que junta vários pedaços do vídeo INTEIRO (o "resumo do melhor"), em vez de um trecho só.
- No item do corte, use `"trechos": [{ "inicio": 125.4, "fim": 133.0 }, ...]` (tempos do vídeo longo) **no lugar de** `inicio`/`fim`.
  O `cortes.mjs` junta na ORDEM da lista, põe um whoosh curto + punch-in leve em cada emenda (`"somEmenda"`: outro som ou `false`),
  e a legenda, os carimbos (em qualquer trecho) e a chamada final continuam iguais.
- O `--texto` lista no fim os **⚡ MELHORES MOMENTOS**: os pedaços de ~10 s mais fortes do vídeo todo (fala, grito/risada, chat, tela).
  Passe por todos, mas escolha pela fala/ação: **4 a 10 trechos de 3–15 s**, somando `duracaoCorte` (padrão 60 s, ±10%).
- Cada trecho começa e termina numa frase ou ação COMPLETA (nada de palavra cortada no meio); o 1º trecho é o gancho mais forte
  (pode vir fora da ordem do vídeo); o último fecha bem (reação, conclusão, frase de efeito). O resto, de preferência na ordem do vídeo.
- Espalhe pelo vídeo inteiro; não repita o mesmo momento. `quantidade` 2 ou 3 = vídeos com trechos DIFERENTES (ex.: um por parte do vídeo
  ou por tema). Sem fala também vale (ação, susto, explosão) — confira o quadro com `folha.mjs --t`.
- Carimbos: 1 por trecho forte no máximo (o gancho no 1º trecho); `nota`/`motivo` valem para o vídeo todo. A revisão da tela mostra
  abas "Trecho 1, 2, 3…" para o usuário ajustar, tirar, mover e acrescentar trechos.

## 4. Enquadrar
Vídeo horizontal vira 9:16 cortando as laterais. **Sem layout de live, o `cortes.mjs` segue sozinho o rosto de quem fala**
(motor\rosto.mjs: acompanha a pessoa e corta para quem começa a falar; 2 pessoas que cabem juntas ficam juntas). Não precisa
calcular nada para podcast/conversa/vlog. A saída do cortes.mjs diz em cada corte "Rosto: seguindo…" ou o motivo de não seguir.
O `focoX` (0–1, centro do corte) só vale quando NÃO acha rosto (gameplay sem cam, tela compartilhada, paisagem):
`node motor\folha.mjs --pasta video-X --de <video> --quadros 8` (8 quadros espalhados, ~2 s mesmo em live de horas) → veja onde está
o que importa. Ex.: no terço esquerdo ≈ 0.33. Live com webcam pequena no canto: use um **layout** (o rosto pequeno de webcam não é seguido).
`"seguirRosto": false` (no corte ou geral) = enquadramento fixo pelo `focoX` (ex.: o rosto não é o assunto, quer mostrar a mesa/produto).
Se o enquadramento cortar algo importante (tela compartilhada, 2 pessoas longe uma da outra o tempo todo), use `"encaixe": "fundo-borrado"` no corte.
Depois de gerar, confira 1 corte com 2+ pessoas pela folha (`folha.mjs --de cortes\NN-x.mp4 --cada 2`): o rosto certo na tela na hora da fala.

## 5. Preencher cada corte
`titulo` (curto, chamativo, até ~60 letras — vira o nome do arquivo e o título do post), `inicio`, `fim`,
`carimbos` (1 a 3 por corte, **tempos do vídeo longo**; o 1º até ~1,5 s depois do `inicio` resumindo o gancho;
cores/sons da skill motion-graphics), `chamada` (do pedido; vazio = escolha uma que combine, ex.: "EPISÓDIO
COMPLETO NO CANAL"), `legendaPost` (1–3 frases) e `hashtags` (3–6).

## 5b. Revisão (pedido com "revisar": true) e marca
- **Revisão**: na 1ª escolha, monte o edicao.json com todos os campos + `"nota"` (1–10, o quanto o trecho é forte) e `"motivo"` (1 frase:
  por que esse trecho; ex.: "chat explodiu de rir quando ele caiu do prédio") em cada corte, e **pare sem rodar o cortes.mjs**: o usuário
  revisa numa linha do tempo e gera pela tela. A nota e o motivo aparecem para ele: seja honesto (nota baixa = trecho fraco, deixe-o decidir).
- **Marca** (`pedido.marca`): copie `"marca": "<id>"` para o edicao.json (logo e vinhetas saem sozinhas) e use as `hashtags` do pedido nos
  `hashtags` de cada corte (junto com as do assunto). A `chamadaFinal` do pedido já vem da marca quando o usuário deixou vazia.

## 6. Gerar e conferir
`node motor\cortes.mjs --pasta video-X` (ou `--so N` para refazer um). Para cada corte:
`node motor\conferir.mjs --pasta video-X --de cortes\NN-titulo.mp4` e
`node motor\folha.mjs --pasta video-X --de cortes\NN-titulo.mp4 --cada 1` (legenda certa? rosto enquadrado? texto cortado?).

## 7. Atalho
`projetos\video-X\Editar video do X.bat` (começa com `cd /d "%~dp0..\.."`, roda `node motor\cortes.mjs --pasta video-X`
e abre a pasta `projetos\video-X\cortes`). Converter para CRLF.

## Última mensagem
Quantos cortes, o título e a duração de cada um, por que escolheu esses trechos (1 linha cada), dúvidas da legenda,
avisos (baixa resolução, conteúdo de terceiros — direitos para postar).
