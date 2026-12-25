# Gerar voz (texto → narração)

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

Menu **Gerar voz** (seção "Áudio"): o usuário escreve o texto, escolhe a voz e o programa fala. Tudo no computador, sem conta, sem API, sem Python.
Modelo **Supertonic 3** (Supertone, licença OpenRAIL-M: `licencas\supertonic-3.txt`), 10 vozes prontas (M1–M5, F1–F5), 44,1 kHz, + 2 misturas nossas
(M6 Caio = M1+M5, F6 Lívia = F2+F5): `mistura` no `VOZES` é a média dos arquivos dessas vozes, sem download. Voz nova assim = uma linha no `VOZES` + a amostra em `vozes-ia\`.

## Arquivos
- `motor\gerar-voz.mjs` — o motor (`onnxruntime-node` que já vem com o Whisper). Placa de vídeo (DirectML) no Windows; se ela falhar, ou for mais
  lenta que o processador, troca sozinho. Baixa o modelo (~400 MB) para `modelos-voz\Supertone\supertonic-3` numa **versão fixa** (`REVISAO`) e confere a
  assinatura de cada arquivo (`SHA`): arquivo diferente é recusado. Trocar de versão = trocar os dois.
  A Supertone encerrou o projeto; os mesmos arquivos ficam em `supertone-oss-archive/supertonic-3`, que é a `RESERVA`: entra sozinha se o endereço principal falhar (mesma conferência de assinatura).
- `motor\falado.mjs` — texto escrito → falado: número, preço, data, hora, medida, sigla, site e telefone por extenso, com o gênero certo
  ("2 pessoas" → "duas pessoas"). Testar: `node motor\falado.mjs "texto"`. Palavra em inglês fica como está (o modelo já fala YouTube, TikTok,
  Shorts, download...; escrever "iutúbi" piora); só entra no `INGLES` o que foi medido errado.
- `interface\gerar-voz.mjs` — rotas `/api/gerar-voz/*` + o ajudante `--servir` (um processo com o modelo carregado, fechado após 3 min parado).
- `interface\publico\gerar-voz.js` — a tela (`GV`). `interface\publico\vozes-ia\*.mp3` = amostras, para ouvir antes de baixar.

## Pasta de uma narração
`projetos\voz-<nome>\` (a mesma do Aprimorar voz, que abre ela direto): `fala.json` (texto, voz, velocidade e as frases com tempo e `semente`),
`voz_gerada.wav`, `voz_gerada.mp3`, `voz.json` com `"gerada": true` e `trabalho\falas\` (um pedaço por frase; o 🧹 pode apagar).
- Mesmo texto + voz + velocidade + semente = mesmo áudio. "↻ Outra versão" soma 1 na semente e refaz só aquela frase; mudar o texto da frase também.
- Pronúncias do usuário (vale para todas): `projetos\vozes\pronuncias.json`.
- No texto: `(pausa)` ou `(pausa 2s)`, `(risos)`, `(respira)`, `(suspiro)`. Linhas "Na tela:", títulos `#` e hashtags não são faladas.
- Personagens: `NOME: fala`, lido pelo `lerDialogo` do `motor\personagens.mjs`; cada um com a sua voz, num áudio só.

## Levar para o vídeo
Os botões "Usar no..." anexam o MP3 no formulário (`receberNarracao` nos módulos `N`, `T` e `AN`). O nome começa com `voz-gerada-` e é por ele que o servidor
põe `"vozGerada": true` no `pedido.json`, também quando o usuário baixa e anexa à mão. Com `vozGerada`, a legenda do post avisa que a voz é de IA.

## Terminal
```
node motor\gerar-voz.mjs --texto roteiro.txt --nome "Minha narração" --voz F1 --velocidade 1.05
node motor\gerar-voz.mjs --pasta voz-minha-narracao --refazer 3,7
node motor\gerar-voz.mjs --vozes
```
- Só quando o usuário pedir voz gerada. Depois conferir com `node motor\conferir.mjs --pasta voz-X` e avisar que ele precisa ouvir antes de postar.

## Regras da licença (valem para quem usa e para quem distribui)
Uso comercial liberado. Proibido: enganar ou prejudicar alguém, imitar pessoa real sem autorização, e publicar conteúdo gerado sem avisar que é de máquina. O aviso
e o link da licença ficam no card de download da tela: **não tirar**.
