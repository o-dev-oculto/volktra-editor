# Thumbnail e Gravar narração

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## THUMBNAIL
Menu **Thumbnail** (só o "✨ Criar com IA" usa IA; "⚡ Gerar opções" e o recorte da pessoa rodam no computador): editor na janela (`interface\publico\ferramentas.js`, canvas). Imagem de 5 origens: **✨ Criar com IA** (abaixo),
quadro de um vídeo de um **projeto** (editado, original ou corte; rota `/projetos/<id>/arq/<arquivo>`), quadro de um **vídeo
anexado** (qualquer arquivo do PC, lido na hora, sem copiar), **imagem anexada** ou **🎨 Fundo pronto** (gerado por código no
canvas, `gerarFundo`; cor principal + cor do fundo; "🎲 Variar" troca a semente). O programa tem só o **Degradê**; os outros fundos
(Volktra, Circuito, Grade 3D, Aurora, Raios, Listras, Pontinhos) são do **Kit Premium** (`premium\publico\thumb-fundos.js`, `window.FUNDOS_KIT`,
servido em `/thumb-fundos.js` só com o kit; a tela junta ao Degradê). Fundo novo para o kit vai nesse arquivo. Quadro: tira com 10 miniaturas do vídeo
inteiro (clicar), passos de 1 quadro e de 1 s, barra de tempo. **Imagens por cima** (várias, `st.camadas`; PNG do usuário: rosto
recortado, logo, produto): pelo bloco 6, **soltas direto na thumbnail** (entram onde caíram) ou Ctrl+V; cada uma com posição,
tamanho, giro, espelhar, contorno branco tipo adesivo, sombra e brilho colorido; ordem (para frente/para trás), duplicar, Delete tira,
roda do mouse muda o tamanho. A logo da marca entra como mais uma camada pequena no canto.
Modelos Impacto, Faixas, Centro, Dividido e Limpo; 2 linhas de texto (`*destaque*`), fonte da biblioteca, contorno, giro;
**vários textos**: "＋ Outro texto" cria textos livres (`st.textos`, até 4 linhas, sem o layout do modelo); os controles do bloco 4
(fonte, estilo, tamanho, inclinação, cores) mexem no texto escolhido (chip ou clique na imagem) e cada texto guarda os seus;
**estilo do texto**: Clássico, Contorno duplo, 3D (extrusão), Neon, Metálico, Sombra longa, Etiqueta;
extras seta, seta desenhada (curva), círculo, selo, emoji e brilho; tudo arrastável na imagem; prévia pequena (como aparece na lista do YouTube) e
guias das áreas cobertas (duração no 16:9, safe zones no 9:16).
- **Efeitos** (bloco 3, tudo no canvas, sem IA): look da imagem (Vívido, Cinema, Dramático, Quente, Frio, Neon, P&B), nitidez (unsharp mask),
  vinheta, desfoque fora do foco e granulado; luzes (raios de luz, brilho atrás, luz colorida de lado) e borda, na "cor das luzes".
  Raios/brilho/desfoque saem da **mira ⊕** (arrastável; só aparece com as guias, não sai na imagem) ou de trás da imagem por cima.
  **Estilos prontos** (Explosivo, Mistério, Tech, Cinema, Choque, Sem efeitos) e **🎲 Surpreenda-me** ajustam tudo de uma vez.
  A foto com look + nitidez é calculada uma vez (cache em `fotoProcessada`): arrastar texto/foto não refaz.
- **Desfazer/refazer** (setas ao lado de "Áreas do app", Ctrl+Z / Ctrl+Y; dentro de um campo de texto vale o do campo): cada mudança passa por `desenhar()`, que
  guarda um "retrato" de tudo 350 ms depois da última mexida (`retratar`/`restaurar`, até 60). **Controle novo que muda a imagem entra em `CONTROLES`** (ou no
  `st`, dentro do `retratar` e do `restaurar`). Quadro de vídeo não é guardado: volta pelo tempo do vídeo (variável `volta`).
- **Quadro do vídeo**: o "seeked" pode chegar antes de o quadro existir (sai vazio) ou com o quadro anterior; quem manda é o `requestVideoFrameCallback`.
- Cada controle mostra o valor (claro = mudado) e **dois cliques voltam ao padrão**. Quadro vazio: botões "Por onde você quer começar?" (`#th-comeco`, por
  cima do canvas: nunca desenhar aviso no canvas, porque sai na imagem salva). Teste: `interface\testes\thumbnail.test.mjs`.
- **Borrar uma parte** (bloco 3, `st.borroes`): áreas para esconder rosto, placa ou dado pessoal; cada uma oval ou retângulo,
  Desfoque, Quadradinhos ou Tarja preta, com força, largura e altura. Arrasta na imagem, o canto de baixo à direita (ou a roda do mouse)
  muda o tamanho, Delete tira. Borra o que já foi desenhado (foto, luzes, imagens por cima), antes dos textos e extras (`desenharBorroes`);
  o borrão é feito reduzindo e ampliando o trecho, para não sobrar borda transparente que deixe ver o rosto.
- **⚡ Gerar opções** (bloco 1; `publico\thumb-opcoes.js`, módulo `TO`; sem IA): olha até 24 quadros do vídeo (ou usa a foto), fica com os mais nítidos e diferentes,
  dá preferência a quem tem rosto, recorta a pessoa dos 2 melhores e mostra 6 thumbnails (3 de pessoa recortada num fundo pronto + 3 de quadro; sem pessoa, 6 de quadro).
  Uns 5 s. "Gerar outras 6" troca receitas, cores e quadros. O texto é o do bloco 4; vazio = o nome do vídeo em duas linhas. **O texto nunca encosta no rosto**
  (`porTexto` mede os dois; ao lado, embaixo ou em cima dele). Cada opção é um retrato do desfazer: `TH.pintar` desenha sem mexer na tela e `TH.aplicarRetrato` põe
  nos controles num passo só do Ctrl+Z. Receita nova = uma linha em `FOTO` ou `PESSOA` (com o fundo do kit; sem o kit cai no Degradê).
- **✂ Recortar a pessoa** (bloco 6: da imagem que está na thumbnail, entra por cima no mesmo lugar; "✂ Tirar o fundo" = da imagem por cima escolhida):
  `motor\recorte.mjs` (MODNet, o mesmo do `fundo.mjs`, ~25 MB baixados na 1ª vez; rostos pelo detector do `rosto.mjs`), num processo separado, uns 2 s, tudo no computador.
  Rotas em `interface\recorte.mjs` (`/api/recorte/estado|rostos|pessoa`; 422 = não há pessoa). Só pessoa: bicho, desenho e produto não são garantidos.
  Teste: `interface\testes\thumb-opcoes.test.mjs`.
- Salvar (`PUT /api/thumbs`): com projeto → `projetos\video-X\thumb.jpg` (16:9) ou `capa.jpg` (9:16); sem projeto →
  `projetos\thumbs\<nome>.jpg`. Sempre JPG ≤ 2 MB (limite do YouTube). O `thumb.jpg` entra sozinho na fila do Upload do YouTube.
- Em Meus vídeos, botão "Thumbnail" abre o editor já com o vídeo.
- **📸 Foto do motor** (projeto de vídeo ANIMADO com o "Vídeo pronto" escolhido): o motor desenha de novo o quadro do momento
  escolhido, limpo (sem legenda nem textos por cima), com expressão do personagem, olhar para a câmera e aproximar
  (`GET /api/animados/<id>/foto`, `interface\animado-rotas.mjs` → `animado.mjs --foto`). Leva ~10 s; a abertura da marca é descontada.
- **✨ Criar com IA** (`interface\imagem-ia.mjs` + `publico\thumb-ia.js`, módulo `TI`): o usuário descreve a imagem, anexa até 4 imagens de apoio
  (arrastar, clicar ou colar no pedido) e a IA dele desenha no formato escolhido (16:9 ou 9:16). A imagem entra de fundo; o título continua sendo o texto do
  editor (o pedido à IA proíbe texto na imagem). **"Mudar só um detalhe"** manda a imagem atual como ponto de partida. "Imagens já criadas"
  (`projetos\thumbs\ia\`, com um .json do pedido): usar de fundo, pôr por cima ou apagar (Lixeira).
  - **Claude Code** não tem gerador de imagem: **desenha por código** (3D em three.js, SVG, Canvas). Escreve `imagem.html` numa pasta temporária, roda o
    `motor\desenhar-imagem.mjs` (→ `imagem.png` em 1920×1080 ou 1080×1920; a página não tem internet, só a pasta dela, `/three/` e `/fontes/`), olha e corrige em até
    3 rodadas. Uns 5 min. Bom para objeto, cenário, ilustração e logo intacta; não faz foto realista de pessoa. O código fica em `<nome>-fonte\` e é dele que
    sai o "Mudar só um detalhe". Só pode rodar `node desenhar.mjs` (e não pode mudar esse arquivo). Sem modelo escolhido, usa o Opus.
  - Fazem foto: **Antigravity** (`generate_image`; plano grátis serve, perto de 4% da cota semanal e 40 a 75 s por imagem, medido) e **Codex** (`image_gen`; plano pago
    do ChatGPT) desenham. O Gemini CLI não cria imagem. É escolha própria da tela: não muda a IA do resto do programa.
  - Antigravity e Codex rodam no modo `imagem` do `rodarIA`: pasta temporária só com os apoios, sem comandos de terminal (`permissoes.json` no Antigravity, sandbox só leitura no
    Codex) e sem as chaves de API do ambiente. A IA grava na pasta DELA; o `acharImagem` só aceita arquivo novo, de dentro dessa pasta e que seja imagem mesmo.
  - Sai em ~1344×756 / ~756×1344: a capa 9:16 é ampliada para 1080×1920. **Codex: escrito pela documentação, ainda não rodou com conta.**

## GRAVAR NARRAÇÃO
Menu **Gravar narração** (seção Áudio, não usa o Claude): teleprompter + microfone no navegador. O texto (colado ou o
`roteiro.txt` de um projeto; "Só a fala" tira "Na tela:", tempos e títulos) rola na velocidade escolhida; contagem 3-2-1,
espelhar, tela cheia, medidor de nível; atalhos: espaço pausa o texto, ↑↓ velocidade, R grava/para, roda do mouse volta.
- Grava em `.webm` (Opus) **sem** os filtros do navegador (eco/ruído/ganho desligados: quem limpa é o Aprimorar voz).
- "Aprimorar esta voz" leva o arquivo para o menu Aprimorar voz (o servidor aceita `.webm`). A voz continua sendo do usuário.
