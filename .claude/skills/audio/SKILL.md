---
name: audio
description: Áudio do VolktraEditor — aprimorar a narração (voz.mjs), efeitos sonoros e música gerados por código, ducking (som abaixa na fala) e volume -14 LUFS. Use ao tratar narração, escolher sons/música de um vídeo, mexer em volumes ou conferir o volume final.
---

# Áudio (tudo gerado/processado por código — nada de IA paga, nada baixado)

> **Kit Premium:** as músicas e os efeitos/ambientes prontos citados aqui vêm do Kit Premium (pasta `premium\`). Sem ela, só existem os que o usuário
> importou (`node motor\sons.mjs`, `node motor\efeitos.mjs`); com ela, veja os pacotes novos em `premium\docs\kit.md`.

## Narração gerada pelo texto (só quando o usuário pedir)
`node motor\gerar-voz.mjs --texto roteiro.txt --nome "Nome" --voz F1` → `projetos\voz-nome\voz_gerada.wav` (já limpa: não precisa do Aprimorar voz). Vozes, personagens,
pausas e pronúncia: `.claude\docs\gerar-voz.md`. `"vozGerada": true` no pedido → a legenda do post avisa que a voz é de IA.

## Narração do usuário → aprimorar antes de usar
> Várias vozes (um áudio por personagem): `motor\personagens.mjs` corta, monta e iguala o volume (-18 LUFS cada voz). Ver a skill **video-animado**.

```
node motor\voz.mjs --pasta voz-<nome> --estilo cinema --ruido auto --pausas encurtar
```
- `ruido`: auto | nenhum | leve | medio | forte (medio/forte usam o RNNoise local). `auto` mede a distância voz × ruído
  de fundo (≥55 dB leve, ≥40 medio, abaixo forte) — o terminal mostra o diagnóstico. Muito chiado → `forte` (pode deixar
  a voz "metálica": conferir). Gravação estourada (clipping) é detectada e consertada sozinha (adeclip).
- `estalos sim` tira estalos de boca/cliques (o `forte` já tira).
- `estilo`: natural | microfone (voz próxima, padrão bom para Shorts) | podcast (quente, macia) | cinema (grave + eco leve,
  narração dramática) | radio (comprimida, efeito) | telefone (efeito ligação/walkie-talkie).
- Ritmo: `pausas` manter | encurtar (máx. 0,45 s) | curtas (máx. 0,25 s); `aparar` (padrão sim) tira silêncio das pontas;
  `velocidade` 0.8–1.4 sem mudar o tom. Para Reels/TikTok, `encurtar` + 1.1 costuma dar ritmo bom.
  Com corte sai `original_cortado.mp3` (comparador antes × depois). Cortar pausas muda os tempos: refazer o
  `palavras.json` do vídeo que usar essa voz.
- `ambiente` 0–100 (eco), `tom` -4..+2 semitons, `graves`/`presenca`/`brilho` ±6 dB. Fade curto nas pontas sempre.
- Usar o `voz_aprimorada.wav` como `"narracao"` no `edicao.json` (o .wav é melhor que o .mp3 para editar).
- Conferir: `node motor\conferir.mjs --pasta voz-<nome>` (volume -14 LUFS, pico, silêncios).

## Efeitos sonoros (campo `som` dos carimbos ou `sons: [{ t, som }]`)
Definidos no `motor\efeitos.mjs` (`node motor\efeitos.mjs` lista todos, com os do usuário). Volume ~0,55 do áudio original.
| som | quando |
|---|---|
| `ding` | sucesso, acerto, "passou" |
| `ding3` | grande conquista (antes do final) |
| `whoosh` | assunto novo, troca de cena, passo novo (já toca sozinho no começo) |
| `impacto` | revelação, flagra, frase forte (grave, sem sino) |
| `erro` | bug, erro, falha, "não faça isso" |
| `boom` | **só no final** (boom + fanfarra) |
| `pop` | algo aparece (setas, ícones) |
| `clique` | clique na tela, "E VOCÊ?" |
| `tecla` | digitação |
| `tique` | contagem rápida (sem ruído: não estoura o pico) |
| `whoosh-curto` | troca rápida, chicote, flash, texto entrando ligeiro |
| `whoosh-longo` | troca lenta, escurecer, desfoque, "enquanto isso…" |
| `subida` | o "sobe" ANTES da revelação: **termina no tempo `t`** (começa 1,3 s antes). Use antes de resposta, número, antes × depois |
| `suspense` | pancada grave + acorde sombrio: mistério, notícia, "mas tinha um detalhe…" |
| `coracao` | tensão, medo, momento decisivo (tum-tum) |
| `arranhao` | quebra de expectativa: "só que não", virada cômica |
| `machado` | cortar árvore, martelar, pregar tábua (toc grave de madeira) |
| `onda` | mar, praia, ilha, barco (2,4 s) |
| `trovao` | raio/tempestade (3,2 s; ~0,2 s depois do clarão) |
| `chuva` | chuva forte (4,2 s; repetir a cada 4 s) |
| `fogo` | fogueira estalando (3,2 s; repetir) |
| `glitch` | bug digital, erro de sistema, tecnologia, corte do estilo cinético |
| `moeda` | dinheiro, preço, economia, moeda 3D |
| `dinheiro` | venda feita, lucro, "cha-ching" (caixa registradora) |
| `notificacao` | mensagem, celular, chat, alerta de app |
| `brilho` | revelação bonita, produto, diamante, destaque dourado, estrela |
| `pagina` | virar a página, próximo capítulo, caderno |
| `rabisco` | caneta riscando, anotação, marca-texto |
| `bipe` | contagem regressiva 3-2-1 |
| `fanfarra` | vitória, conquista, final feliz (metais "tã-tã-tã-tãã") |
| `fracasso` | deu errado, piada, "falhou" (trombone triste, 2,4 s) |
| `rufar` | resultado/revelação: tambor que **termina no tempo `t`** com prato (começa 1,5 s antes) |
| `prato` | virada, impacto brilhante, revelação |
| `campainha` | chegou alguém, novidade, visita (ding-dong) |
| `porta` | toc-toc: chegou alguém, mistério, pergunta |
| `camera` | foto, print, "flagra" |
| `swipe` | passar card/tela, deslizar o dedo |
| `zip` | texto ou item entrando rápido, abrir algo |
| `estalo` | estalo de dedos: "pronto!", mágica, troca instantânea |
| `alarme` | atenção, perigo, prazo acabando |
| `laser` | games, ficção científica, "eliminar" algo |
| `level-up` / `game-over` | games: subiu de nível, bônus / perdeu, fim de jogo |
| `boing` / `queda` | desenho animado: pulo, susto engraçado / algo despencando |
| `vidro` | quebrou, erro grave, "quebrou a internet" |
| `gongo` | anúncio solene, revelação, início de algo |
| `aplausos` | parabéns, apresentação, final (2,6 s) |
Cada som sai um pouco diferente a cada vez (tom, volume e lado sorteados pelo nome + tempo: o mesmo vídeo refeito sai igual).
Volume: `"volumeEfeitos"` no edicao.json (padrão 0,55) vale para todos; `{ "t", "som", "vol" }` ajusta um som. Em vídeo narrado de
história, efeito é ambiente: 0,15–0,25 (0,55 ficou alto demais para o usuário). Sons novos: `splash`, `bolhas`, `arremesso`.
`"variarSons": false` no edicao.json desliga. Varie também a ESCOLHA: não use o mesmo som em todos os textos que pulam.
Não empilhe dois sons a menos de ~0,4 s um do outro (embola). No máximo um som por carimbo.

### Sons do usuário (biblioteca `sons\`)
O usuário pode importar efeitos e músicas dele no menu **Sons e músicas**. Liste com `node motor\sons.mjs`: efeito pelo id em `som`
(ex.: `"som": "whoosh-do-canal"`), música em `"musica": "<id>"` (+ `"musicaInicio"` para começar de outro ponto). Se o pedido citar um
som/música dele pelo nome, procure aqui. Use os dele quando combinarem com o momento (é a "assinatura" do canal), sem trocar o critério
acima. Já chegam com volume igualado; o `volume` (%) de cada um foi escolhido pelo usuário: não compense no edicao.json.

## Música de fundo
Geradas no `motor\musica.mjs`. Escolha pelo CLIMA do vídeo (não repita sempre a mesma):
| `"musica"` | clima | combina com |
|---|---|---|
| `suave` | calmo, 92 BPM | explicativo, estudo, dica tranquila |
| `alegre` | pop pra cima, 112 BPM | dica, tutorial, humor, lista |
| `tensao` | menor com pulso, 100 BPM | flagra, polêmica, "ninguém te conta" |
| `lofi` | lento, piano elétrico, vinil, 78 BPM | rotina, estudo, conversa, vlog |
| `epica` | cordas, tambores, metais, 88 BPM | conquista, história, antes × depois, motivação |
| `eletronica` | bumbo reto, synth, 124 BPM | tecnologia, games, ritmo rápido |
| `misterio` | sem batida, caixinha de música | curiosidade, caso real, suspense, história narrada |
| `corporativa` | piano + marimba, 108 BPM | negócios, produto, apresentação, app |
| `trap` | grave 808, chimbal em rajada, 140 BPM (meio tempo) | lifestyle, dinheiro, carro, "flex", games |
| `acustica` | violão batido + shaker, 96 BPM | vlog, viagem, rotina, receita, dia a dia |
| `batidao` | funk/pop brasileiro, grave forte, 130 BPM | humor, trend, desafio, dança, meme |
| `retro` | synthwave, caixa com eco, 108 BPM | nostalgia, games retrô, tecnologia, noite |
| `emocional` | piano + cordas, sem batida, 72 BPM | história tocante, superação, homenagem |
| `bossa` | violão, flauta, aro, 126 BPM | comida, viagem, café, lifestyle, conversa leve |
| `divertida` | ukulele + xilofone, baixo saltitante, 120 BPM | infantil, humor leve, "você sabia?" |
| `chill` | chill hop: teclado, synth suave, 808 macio, chimbal em rajada, ~65 BPM (130 no chimbal) | tutorial, programação, vlog, estudo |
| `relax` | sem batida, camadas suaves, flauta, 66 BPM | bem-estar, natureza, meditação, ASMR |

`false` = sem música. No formato "somente vídeo" o padrão é sem música, a não ser que peçam.
- Cada vídeo sai numa versão diferente da música escolhida (tom, andamento, acordes, melodia — sorteio pela pasta).
  Não gostou da versão? `"musicaSemente": 2` (ou outro número) no edicao.json gera outra. A parte B (mais cheia, com melodia)
  entra depois da intro: num Short de 20–30 s isso acontece lá pela metade.
- `musicaVolume` padrão `{ "normal": 0.32, "narrando": 0.11 }` (tutorial: 0.22 → 0.08). Se a voz ficar "brigando"
  com a música, baixe o `narrando` (0.08) antes de mexer na voz.

## Som do lugar, eco e música que acompanha o momento (editar.mjs; o animado.mjs repassa)
- `"ambiente": [{ "de", "ate", "tipo", "vol" }]`: som contínuo do lugar numa faixa própria (abaixa um pouco na fala), com fade de
  1,2 s. Tipos (`AMBIENTES` no efeitos.mjs): vento, mar, lava, caverna, chuva, noite, fogo, maquinas, agua, interior. Fica ~20 dB abaixo
  da voz: é sensação de lugar, não efeito. Vários tipos podem se sobrepor (caverna + agua).
- `"eco": [{ "de", "ate", "forca" }]`: reverberação só nos EFEITOS desses trechos (caverna, subsolo, túnel; forca 0,35 padrão). A voz
  do narrador não ganha eco (ele está "fora" da cena).
- `"musicaHumor": [{ "de", "ate", "humor" }]` (só música gerada): perigo (sem melodia, batida grave + camada de tensão), calmo (sem
  bateria), acao (bateria cheia), vitoria (parte cheia com melodia). Troca no compasso. Sem o campo a música sai igual a antes.
- `"musicaSilencio": [t, ...]`: a música some ~1 s antes do susto em t e volta logo depois. No máximo 1 a cada 20–30 s.
- Passos: efeitos `passo` (terra/grama), `passo-duro` (pedra/piso) e `pouso` (pulo), um por pisada, em `sons`.

## Ducking e mixagem
- `fundo` = som original do vídeo: `{ "normal": 1.0, "narrando": 0.18 }` no formato narração. Vídeo com fala
  própria que não deve aparecer → `narrando: 0.05`.
- O motor abaixa música e fundo em cada trecho de fala (com folga de 0,35 s antes e 0,5 s depois).
- Final sempre normalizado em **-14 LUFS**, pico -1,5 dB (loudnorm). Confira no vídeo pronto com
  `node motor\conferir.mjs --pasta video-<nome>`: volume fora de -14 ± 1 LUFS é problema; pico um pouco acima de
  -1 dBTP (ex.: -0,9) é aceitável, mas avise.

## Mudanças globais
Os efeitos ficam no `motor\efeitos.mjs` (mudou um → `node motor\efeitos.mjs --amostras`), a música no `motor\musica.mjs` e os volumes
padrão no topo do `motor\editar.mjs`. Só alterar lá se o usuário pedir para
todos os vídeos; para um vídeo, use os campos do `edicao.json`.
