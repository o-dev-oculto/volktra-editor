<div align="center">

<img src="interface/logo.jpg" alt="VolktraEditor" width="180">

# VolktraEditor

**A sua máquina de conteúdo para Reels, TikTok, YouTube Shorts e Kwai.**<br>
Você manda o vídeo (ou só o roteiro), o VolktraEditor devolve pronto para postar:
legenda palavra a palavra, textos que pulam, zoom, efeitos sonoros, música, cortes e thumbnail.

[![Entre no Discord](https://img.shields.io/badge/Discord-entre%20na%20comunidade-5865F2?style=for-the-badge&labelColor=000000&logo=discord&logoColor=white)](https://discord.gg/kF3W2JvgEz)<br>
**💬 Dúvidas, ajuda e novidades: [discord.gg/kF3W2JvgEz](https://discord.gg/kF3W2JvgEz)**

[![Conheça o Kit Premium](https://img.shields.io/badge/Kit%20Premium-conheça%20o%20kit-22F23C?style=for-the-badge&labelColor=000000)](https://volktra-editor-web-page.pages.dev/kit/)<br>
**⭐ 25 estilos, músicas, efeitos e modelos prontos: [volktra-editor-web-page.pages.dev/kit](https://volktra-editor-web-page.pages.dev/kit/)**

![Versão](https://img.shields.io/badge/versão-3.1.4-22F23C?style=for-the-badge&labelColor=000000)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-22F23C?style=for-the-badge&labelColor=000000&logo=windows&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-22F23C?style=for-the-badge&labelColor=000000&logo=nodedotjs&logoColor=white)
![Formato](https://img.shields.io/badge/formato-9%3A16%20·%201080×1920-22F23C?style=for-the-badge&labelColor=000000)
![Local](https://img.shields.io/badge/roda-100%25%20no%20seu%20PC-22F23C?style=for-the-badge&labelColor=000000)

<br>

<table>
<tr>
<td align="center" width="34%">
<img src=".github/readme/apresentacao-vertical.webp" alt="Vídeo de apresentação do VolktraEditor, feito pelo próprio VolktraEditor" width="300"><br>
<sub><b>Este vídeo foi feito pelo próprio VolktraEditor</b><br>
<a href=".github/readme/videos/apresentacao-vertical.mp4">▶ vídeo completo com som (MP4, 41 s)</a></sub>
</td>
<td align="center" width="66%">
<img src=".github/readme/telas/lista.jpg" alt="Tela Meus vídeos" width="100%"><br>
<sub>Tudo numa janela só: você pede, a IA monta a edição e o motor grava o vídeo no seu PC.</sub>
</td>
</tr>
</table>

</div>

---

## Sumário

- [O que é](#o-que-é)
- [Novidades da 3.1.1](#novidades-da-311)
- [Novidades da 3.0.0](#novidades-da-300)
- [Veja funcionando](#veja-funcionando)
- [O que ele faz](#o-que-ele-faz)
- [Tour pelas telas](#tour-pelas-telas)
- [Como funciona por dentro](#como-funciona-por-dentro)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Primeiro vídeo em 5 minutos](#primeiro-vídeo-em-5-minutos)
- [O padrão de edição](#o-padrão-de-edição)
- [Versão grátis × Kit Premium](#versão-grátis--kit-premium)
- [Estrutura das pastas](#estrutura-das-pastas)
- [Linha de comando (para quem gosta)](#linha-de-comando-para-quem-gosta)
- [Tecnologias](#tecnologias)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Atualizações](#atualizações)
- [Problemas comuns](#problemas-comuns)
- [Licença](#licença)
- [Licenças de terceiros](#licenças-de-terceiros)

---

## O que é

O **VolktraEditor** é um editor de vídeos **verticais (9:16)** feito para quem produz conteúdo para redes sociais
e não quer passar horas na linha do tempo. Ele roda **inteiro no seu computador**, abre numa janela própria e usa uma
**IA de programação como "editor-chefe"**: a IA lê o seu pedido, escreve o roteiro de edição, escolhe os momentos-chave e
confere o vídeo pronto antes de entregar. Você escolhe qual: **[Claude Code](https://claude.com/claude-code)**, **Codex**,
**Antigravity** ou **Gemini CLI**.

O trabalho pesado (reconhecer a fala, desenhar as animações, gravar quadro a quadro, mixar o áudio, codificar o MP4) é feito
por um **motor em Node.js** que roda localmente, usando a **placa de vídeo** quando ela existe.

> **Sem IA paga para gerar voz ou vídeo.** Só a thumbnail pode ter imagem criada por IA, se você quiser, pela sua própria conta
> (Claude, Antigravity ou Codex). A voz é sua ou gerada no seu próprio computador, os efeitos sonoros e as músicas são gerados por código,
> e a legenda sai de um Whisper que roda offline na sua máquina.

---

## Novidades da 3.1.1

- **🖼️ Imagens de apoio na edição:** em **Editar novo vídeo** e **Vídeo tutorial** (Mais opções) dá para anexar fotos, prints e logos. Elas entram por
  cima do vídeo no momento certo da fala, com moldura, sem moldura (fundo transparente) ou em tela cheia.
- **🔎 Mais bancos de mídia:** entraram **NASA** e **Internet Archive**, e o **Wikimedia** agora traz vídeos também, tudo sem precisar de chave.
- **🎞️ Imagens no roteiro:** o menu **Roteiro** pode pedir fotos e vídeos do banco de mídia, em alguns momentos ou no estilo **documentário**.
- **⚡ Menos gasto da sua IA:** ela lê só as instruções do estilo escolhido e fecha o vídeo com um comando só.

---

## Novidades da 3.0.0

### 🗣️ Gerar voz: escreva e o programa narra
- Menu novo **Gerar voz**: você escreve o texto e sai a narração, com **12 vozes em português**, direto no seu computador e sem pagar API.
- Numa história, **cada personagem pode ter a sua voz**. Dá para refazer só uma frase e ensinar a pronúncia de uma palavra.
- Um clique leva a narração pronta para o vídeo animado.

### 🖼️ Thumbnail com IA e opções prontas
- **✨ Criar com IA**: descreva a imagem e ela é criada pela conta que você já tem (Claude, Antigravity ou Codex), sem API paga.
- **⚡ Gerar opções**: o programa monta várias thumbnails a partir do seu vídeo, para você escolher e ajustar.
- **Recortar a pessoa** da foto com um clique, no seu computador, e **desfazer/refazer** em tudo.

### 🧭 Tela nova, mais simples
- Tela **Início** com o que você quer fazer e os últimos vídeos, menu em grupos e formulários só com o essencial.
- **Porcentagem do andamento** de cada vídeo, na janela da edição e em Meus vídeos.

### 📦 Importar estilo pronto e webcam do seu jeito
- Recebeu um estilo em `.zip`? **Estilos de vídeo → Importar estilo pronto** e ele já aparece no Vídeo animado.
- Nos **cortes**, a webcam pode ficar reta, com cantos redondos, quadrada ou redonda, com borda na cor que você quiser.

### 🛠️ Correções
- Vídeo sem som agora é editado (sem legenda), e um erro de arquivo não fecha mais o programa.
- O Claude instalado que aparecia como "não instalado" passa a ser encontrado.

### ⭐ Kit Premium 1.2.0
O kit também cresceu. Quem já tem o kit instala o `.zip` novo do mesmo jeito ([como instalar](#como-instalar-o-kit-premium)):

| | Antes (1.1.2) | Agora (1.2.0) |
|---|---|---|
| Estilos de vídeo | 17 | **25** |
| Músicas | 24 | **36** |
| Efeitos sonoros | 76 | **100** |
| Temas de legenda | 18 | **28** |
| Paletas de cor | 25 | **33** |

- **8 estilos novos:** Saga 3D, Cubinhos, Mundo Aberto, Bichos (24 animais 3D), Brasa, Colagem, Vidro e Dossiê.
- **12 músicas novas:** Montagem, Brega Funk, Pagode, Reggaeton, Amapiano, House, Drill, Boom Bap, Investigação, Aurora, Jazz de café e Rock.
- **Câmera contínua** nos estilos de história em 3D (Avatares, Saga 3D, Cubinhos, Mundo Aberto e Bichos): a câmera não para entre um corte e outro.
- Transição nova **Objeto na lente**: algo do cenário passa rente à câmera e, atrás dele, a cena já é outra.

<details>
<summary><b>O que entrou depois da 2.0.0, antes da 3.0.0</b></summary>

- **Histórias com várias vozes** no vídeo animado: um áudio por personagem, montados na ordem do roteiro, com a legenda na cor de quem fala.
- **Assistentes de IA** e **Saúde do programa**: instalar a IA, entrar na conta e consertar o programa pela tela, sem terminal.
- **Atualizar com um clique** e **Voltar para a versão anterior**.
- **↻ Continuar de onde parou** quando a IA chega no limite de uso da conta, com a hora em que o limite volta.
- **Editor** com faixa de sons; **Meus vídeos** com miniaturas, busca e filtros; envio de arquivo que continua de onde parou.
- **Live:** se a internet cair, a gravação tenta voltar por até 30 minutos.
</details>

<details>
<summary><b>O que entrou na 2.0.0</b></summary>

#### 🤖 Escolha a IA que monta os seus vídeos
- O VolktraEditor deixou de depender só do Claude: agora você escolhe entre **Claude Code, Codex, Antigravity ou Gemini CLI**,
  no instalador ou no menu lateral (**Assistente de IA**).
- Vale para tudo que o programa pede à IA: Editar agora, ajustes, cortes, estilos, cenas, roteiro e área YouTube.
- O **Antigravity tem plano grátis** (conta Google pessoal, com cota semanal): dá para usar o programa sem pagar IA.
  Codex e Gemini CLI ainda estão em fase de teste.
- O **instalador pergunta qual IA usar**, instala se faltar, confere se a conta está conectada e **abre o login sozinho**.
  O menu lateral avisa quando a IA está instalada mas sem conta conectada.
- O `AGENTS.md` leva as regras do projeto para Codex, Antigravity e Gemini CLI: todas as IAs editam no mesmo padrão.

#### ⭐ Perfis de canal
- Menu novo **Perfis de canal**: o padrão de cada canal num lugar só (formato, visual, música e volumes, webcam e arquivos fixos,
  regras de edição e o **vídeo modelo aprovado**).
- **"Criar perfil com a IA"**: ela estuda a descrição, vídeos de referência, um link do YouTube ou um vídeo pronto e faz um vídeo piloto.
- Barra **"Perfil do canal"** no topo dos formulários: escolheu o perfil, o vídeo já sai no padrão do canal.
- **"⭐ Guardar no perfil"** no ajuste: o pedido vira regra do canal e o vídeo vira o modelo aprovado.
- **"Virar perfil"** em Meus vídeos: um vídeo que ficou bom vira o padrão de um canal.
- O **Roteiro** usa os mesmos perfis (os perfis de roteiro antigos são copiados sozinhos).
- Estilo **Livre** com **"Momentos do vídeo"** feitos à risca, na ordem e no tempo, com a lista de conferência no fim.

#### 📊 Mostrador de uso da IA
- O menu lateral mostra **quanto já foi usado da conta** (Claude: janela de 5 horas e semana; Antigravity: semana).

#### ⚡ Vídeo sem placa de vídeo até 10x mais rápido
- Sem placa de vídeo, o vídeo animado e o tutorial passam a ser desenhados direto no processador e gravados num ajuste mais rápido.
  Num teste, um vídeo animado de 90 s caiu de **~30 min para 2 min 45 s**. Com placa de vídeo, nada muda.

#### Outras melhorias
- Botão que ainda não pode ser usado mostra ao lado **o que falta**, em vez de ficar apagado sem explicação.
- A tela "Pedido salvo!" ficou mais limpa (saiu a previsão de tempo e custo).
- Os textos da tela falam em "a IA" em vez de "o Claude", já que agora a IA é escolha sua.
</details>

---

## Veja funcionando

### Seu vídeo editado: legenda palavra a palavra + textos que pulam

<div align="center">
<img src=".github/readme/legenda-e-carimbos.webp" alt="Legenda com a palavra falada em amarelo e textos que pulam" width="640"><br>
<sub>Formato <b>somente vídeo</b>, horizontal 16:9. A palavra que está sendo falada fica <b>amarela</b>; "TUTORIAL", "PASSO 1 DE 4" e
"E-MAIL BORRADO" são os <b>textos que pulam</b> nos momentos-chave, com zoom de impacto e efeito sonoro.</sub>
</div>

### Vídeo animado do zero (só com o roteiro)

O estilo **Explicativo** vem na versão grátis. O mesmo roteiro sai em pé (Shorts/Reels/TikTok) ou deitado (YouTube longo):

<div align="center">
<table>
<tr>
<td align="center"><img src=".github/readme/estilo-explicativo-vertical.webp" alt="Estilo Explicativo em pé" width="220"><br><sub>9:16 · 1080×1920</sub></td>
<td align="center"><img src=".github/readme/estilo-explicativo-horizontal.webp" alt="Estilo Explicativo deitado" width="440"><br><sub>16:9 · 1920×1080</sub></td>
</tr>
</table>
</div>

### Vídeo horizontal para o YouTube

<div align="center">
<img src=".github/readme/apresentacao-horizontal.webp" alt="Vídeo animado horizontal com tipografia 3D" width="640"><br>
<sub>Apresentação 16:9 feita no estilo <b>Tipografia 3D</b> (Kit Premium) ·
<a href=".github/readme/videos/apresentacao-horizontal.mp4">▶ vídeo completo com som (MP4, 37 s)</a></sub>
</div>

### Carrossel para o Instagram (gerado pela versão grátis)

<div align="center">
<img src=".github/readme/carrossel/01.jpg" width="135" alt="Slide 1: capa">
<img src=".github/readme/carrossel/02.jpg" width="135" alt="Slide 2: texto">
<img src=".github/readme/carrossel/03.jpg" width="135" alt="Slide 3: lista">
<img src=".github/readme/carrossel/04.jpg" width="135" alt="Slide 4: número">
<img src=".github/readme/carrossel/05.jpg" width="135" alt="Slide 5: passo a passo">
<img src=".github/readme/carrossel/08.jpg" width="135" alt="Slide 8: chamada final"><br>
<sub>8 slides 1080×1350 + a legenda do post, a partir do modelo <code>exemplos\carrossel\edicao.json</code>.
Os tipos de slide: capa, texto, lista, passos, número, citação, comparação, imagem e final.</sub>
</div>

---

## O que ele faz

| | Recurso | O que você recebe |
|---|---|---|
| 🎬 | **Editar vídeo** | Seu vídeo com legenda animada, textos que pulam nos momentos-chave, zoom de impacto, efeitos sonoros e `legenda.srt` |
| 🎙️ | **Vídeo + narração** | Vídeo de fundo + sua narração gravada; o som original abaixa quando você fala e entra música de fundo |
| ✂️ | **Cortes para Shorts** | Um vídeo longo (live, podcast, aula) vira vários curtos 9:16 — com gancho, enquadramento no rosto, webcam no formato que você quiser e texto do post |
| ⚡ | **Melhores momentos** | Vários trechos do vídeo inteiro juntos num Short só |
| 🔄 | **Cortes de animados deitados** | Um vídeo animado horizontal vira Shorts **redesenhados** em pé (não é só um recorte) |
| 🖥️ | **Vídeo tutorial** | Gravação de tela vira passo a passo: "PASSO N DE X", câmera com zoom, setas, cliques, destaques e borrão de dados pessoais |
| ✨ | **Vídeo animado do zero** | Só com o roteiro: títulos, listas, números que contam, gráficos, tabelas, comparações, terminal, elementos 3D… |
| 🎭 | **Histórias com várias vozes** | No vídeo animado: um áudio por personagem; o programa separa as falas, monta na ordem do roteiro e pinta a legenda na cor de cada um |
| 🖼️ | **Carrossel / post** | Slides em imagem para o feed (1080×1350) ou Stories (1080×1920) + legenda do post com hashtags |
| 🏷️ | **Thumbnail e capa** | Thumbnail do YouTube (1280×720) e capa de Reels/TikTok (1080×1920): opções prontas a partir do vídeo, imagem criada por IA e recorte da pessoa |
| 🧩 | **Editor de linha do tempo** | Ajuste fino depois que o vídeo ficou pronto: cortar trechos, mover textos, trocar palavra da legenda — sem gastar a IA |
| 🎞️ | **Editor de cenas** | No vídeo animado: mude textos, tempos e a ordem das cenas; ao gerar, só os pedaços que mudaram são desenhados de novo |
| ⭐ | **Perfis de canal** | O padrão de cada canal (formato, visual, música, webcam, regras e vídeo modelo aprovado): escolheu o perfil, o vídeo sai igual |
| 🤖 | **Assistente de IA** | Escolha quem monta os vídeos: Claude Code, Codex, Antigravity (tem plano grátis) ou Gemini CLI — com mostrador de uso da conta |
| 📝 | **Roteiro** | Gerador de roteiros que segue os perfis de canal |
| 🎤 | **Gravar narração** | Teleprompter na tela para gravar a sua voz lendo o roteiro |
| 🗣️ | **Gerar voz** | Escreva o texto e o programa narra: 12 vozes, uma para cada personagem se quiser, tudo no seu computador (baixa ~400 MB na 1ª vez) |
| 🔊 | **Aprimorar voz** | Tira ruído, equaliza e deixa a narração no volume certo |
| 🖼️ | **Banco de mídia** | Fotos e vídeos **livres de direitos** (Pexels, Pixabay, Openverse, Wikimedia, NASA, Internet Archive) com o crédito anotado sozinho |
| ▶️ | **Área YouTube** | Ideias (vídeos em alta), Lives, Painel, Upload, SEO e Engajamento — só pelas APIs oficiais do Google |
| 🧱 | **Estilos e cenas seus** | A IA cria um estilo a partir de um vídeo que você gosta, ou uma cena nova (2D ou 3D) que o programa ainda não tem; também importa estilo pronto em `.zip` |
| 🩺 | **Saúde do programa** | Confere a instalação e conserta sozinho; se precisar de ajuda, gera um relatório sem os seus dados pessoais |
| 🎨 | **Minha marca** | Brand Kit: logo, cores, fontes e vinhetas da sua marca aplicadas nos vídeos |

Também dá para fazer **vídeo horizontal 16:9 (1920×1080) para YouTube longo**: é só escolher "Proporção do vídeo → horizontal".
Vídeos em pé dentro de um vídeo deitado entram inteiros no meio, com fundo borrado.

---

## Tour pelas telas

> Clique em cada item para abrir o print. Os prints são da **versão grátis**, a não ser onde está escrito "Kit Premium".

<details open>
<summary><b>Início</b> — escolha o que quer fazer e continue os últimos vídeos</summary>
<br>

<img src=".github/readme/telas/inicio.jpg" alt="Tela Início">
</details>

### Edição

<details open>
<summary><b>Editar novo vídeo</b> — nome, proporção, formato, vídeos, narração, roteiro, música e plataformas</summary>
<br>

<img src=".github/readme/telas/novo.jpg" alt="Tela Editar novo vídeo">

Vários vídeos são juntados na ordem da lista. Opcionais: recortar uma área do vídeo (só a webcam, só o jogo…), **cortar pausas e vícios
de fala**, **imagens de apoio** (fotos, prints e logos que entram por cima do vídeo), webcam por cima e **trocar o fundo da pessoa na câmera**. Depois é só clicar em **✨ Editar agora**.
</details>

<details>
<summary><b>Meus vídeos</b> — todos os projetos, com assistir, editor, ajustes e thumbnail</summary>
<br>

<img src=".github/readme/telas/lista.jpg" alt="Tela Meus vídeos">

Cada projeto mostra a miniatura, o status (na fila, editando com a **porcentagem do andamento**, pronto), o tipo e as ações: **▶ Assistir**, **🎬 Editor** / **🎬 Editor de cenas**,
**Editar / ajustar** (pedir uma mudança à IA ou só conferir), **🖼 Thumbnail**, **⭐ Virar perfil** (o vídeo vira o padrão de um canal),
abrir a pasta e excluir (vai para a Lixeira). O botão **🧹 Limpar arquivos temporários** apaga só o que o motor consegue refazer.
</details>

<details>
<summary><b>Editor de linha do tempo</b> — ajuste fino com prévia na hora, sem gastar a IA</summary>
<br>

<img src=".github/readme/telas/editor.jpg" alt="Editor de linha do tempo">

Faixas **Fala** (cada palavra), **Textos** (arrastar = mover; puxar a ponta = duração) e **Cortes**. Clique numa palavra para trocar
ou tirar da legenda; `I` / `O` / `X` marcam e cortam um trecho; `T` cria um texto novo. Nada muda no vídeo pronto até
**Aplicar e gerar vídeo**.
</details>

<details>
<summary><b>Cortes para Shorts</b> — vídeo longo, link ou live ao vivo → vários curtos</summary>
<br>

<img src=".github/readme/telas/cortes.jpg" alt="Tela Cortes para Shorts">

De um arquivo ou de um link; também **grava uma live ao vivo** e lê o chat para achar os melhores momentos. Escolha o layout
(normal, câmera em cima + jogo, só o jogo…) e o **formato da webcam** (reto, cantos redondos, quadrado ou redondo, com borda), revise os trechos sugeridos antes de gerar e receba cada corte com `.srt` e texto do post.
</details>

<details>
<summary><b>Gerar cortes de vídeos horizontais animados</b> — o animado deitado vira Shorts em pé, desenhados de novo</summary>
<br>

<img src=".github/readme/telas/cortesanim.jpg" alt="Tela Cortes de vídeos animados">
</details>

<details>
<summary><b>Vídeo tutorial</b> — gravações de tela viram passo a passo</summary>
<br>

<img src=".github/readme/telas/tutorial.jpg" alt="Tela Vídeo tutorial">

Janela com "PASSO N DE X", câmera que dá zoom onde está a ação, setas, cliques, destaques e **borrão de e-mail, senha e dados pessoais**.
</details>

### Criação

<details open>
<summary><b>Vídeo animado</b> — roteiro, voz opcional, visual, materiais, duração, música e chamada final</summary>
<br>

<img src=".github/readme/telas/animado.jpg" alt="Tela Vídeo animado">

Os botões embaixo do roteiro (`+ Título`, `+ Número grande`, `+ Lista`, `+ Comparação`, `+ Gráfico/tabela`, `+ 3D`,
`+ Terminal/chat`…) ajudam a dizer o que aparece em cada parte — ou deixe a IA decidir. No estilo **Livre**, os
**"Momentos do vídeo"** são feitos à risca, na ordem e no tempo que você marcar.

É uma história com personagens? Em **Várias vozes**, o programa acha quem fala no roteiro (`MARIA: a fala dela`) e cada um recebe o seu
áudio, gravado por você ou feito no **Gerar voz**. A legenda sai na cor de quem fala.
</details>

<details>
<summary><b>Perfis de canal</b> — o padrão de cada canal para o roteiro e para o vídeo</summary>
<br>

Cada perfil guarda o jeito do canal: formato, proporção, visual, música e volumes, webcam e arquivos fixos (mascote, logo, vinheta),
regras de edição e o **vídeo modelo aprovado**. Escolha o perfil na barra **"⭐ Perfil do canal"** no topo dos formulários e o vídeo
já sai no padrão. Para criar: preencha à mão, use **"Criar perfil com a IA"** (ela estuda a descrição, vídeos de referência, um link
do YouTube ou um vídeo pronto e faz um piloto) ou clique em **"Virar perfil"** num vídeo de Meus vídeos. No ajuste de um vídeo,
**"⭐ Guardar no perfil"** transforma o pedido em regra do canal. Os perfis ficam em `projetos\perfis\` e a atualização nunca mexe neles.
</details>

<details>
<summary><b>Editor de cenas</b> — mexa no vídeo animado sem refazer tudo <i>(print com o Kit Premium)</i></summary>
<br>

<img src=".github/readme/telas/cenas.jpg" alt="Editor de cenas do vídeo animado">

Cada bloco da linha do tempo é uma cena: clique para mudar textos, itens, imagem (dos seus materiais ou do **🔎 banco de mídia**),
duração e transição. **🖼 Ver com as mudanças** desenha um quadro; **▶ Prévia de 10 s** desenha um trecho; a faixa **Refazer** mostra os
pedaços de 5 s que vão ser desenhados de novo — o resto do vídeo é aproveitado.
</details>

<details>
<summary><b>Carrossel / post</b> — slides para o feed ou Stories</summary>
<br>

<img src=".github/readme/telas/carrossel.jpg" alt="Tela Carrossel">

E o resultado, em Meus vídeos → **🖼 Ver slides**, com "Copiar legenda do post" e "Baixar todos":

<img src=".github/readme/telas/slides.jpg" alt="Slides prontos do carrossel">
</details>

<details>
<summary><b>Thumbnail</b> — thumbnail do YouTube e capa de Reels/TikTok</summary>
<br>

<img src=".github/readme/telas/thumb.jpg" alt="Gerador de thumbnail">

Escolha um quadro do seu vídeo (ou uma foto), ou descreva a imagem em **✨ Criar com IA** (dá para anexar imagens de apoio; usa a sua
conta do Claude, do Antigravity ou do Codex), escreva o texto (`*palavra*` = cor de destaque) e use um estilo pronto
(Explosivo, Mistério, Tech, Cinema, Choque…). Sem ideia? **⚡ Gerar opções** monta várias a partir do seu vídeo. Também dá para
**recortar a pessoa** da foto e desfazer qualquer passo. A miniatura mostra como ela fica pequena na lista do YouTube.
</details>

<details>
<summary><b>Roteiro</b> — gerador de roteiros que segue os perfis de canal</summary>
<br>

<img src=".github/readme/telas/roteiro.jpg" alt="Tela Roteiro">
</details>

### Áudio

<details>
<summary><b>Aprimorar voz</b> — redução de ruído, equalização, ritmo da fala e volume</summary>
<br>

<img src=".github/readme/telas/voz.jpg" alt="Tela Aprimorar voz">
</details>

<details>
<summary><b>Gravar narração</b> — teleprompter para gravar lendo o roteiro</summary>
<br>

<img src=".github/readme/telas/gravar.jpg" alt="Tela Gravar narração">
</details>

<details>
<summary><b>Gerar voz</b> — escreva o texto e o programa narra, no seu computador</summary>
<br>

<img src=".github/readme/telas/gerarvoz.jpg" alt="Tela Gerar voz">

São 12 vozes em português, e numa história cada personagem pode ter a sua. Dá para refazer só uma frase, ensinar a pronúncia de uma palavra
e mandar a narração direto para o vídeo animado. Roda sem internet depois do primeiro download (~400 MB). Ao postar, avise que a voz foi gerada por IA.
</details>

<details>
<summary><b>Sons e músicas</b> — ouça e importe os seus efeitos e músicas <i>(print com o Kit Premium)</i></summary>
<br>

<img src=".github/readme/telas/sons.jpg" alt="Tela Sons e músicas">

As músicas do programa são **geradas por código** e saem um pouco diferentes em cada vídeo (tom, andamento e melodia).
Na versão grátis a lista começa vazia: importe os seus áudios livres de direitos.
</details>

<details>
<summary><b>Banco de mídia</b> — fotos e vídeos livres de direitos para ilustrar os vídeos</summary>
<br>

<img src=".github/readme/telas/midia.jpg" alt="Tela Banco de mídia">

Pexels e Pixabay (com a chave grátis da sua conta), Openverse, Wikimedia Commons, NASA e Internet Archive (sem chave). Só licenças que deixam usar em vídeo
monetizado; o arquivo vai para `materiais\` do projeto e o crédito para `materiais\creditos.txt`.
</details>

### Biblioteca

<details>
<summary><b>Minha marca</b> — Brand Kit: cores, fontes, logo (marca-d'água) e vinhetas</summary>
<br>

<img src=".github/readme/telas/marca.jpg" alt="Tela Minha marca">
</details>

<details>
<summary><b>Fontes</b> — a biblioteca de fontes da legenda e dos textos</summary>
<br>

<img src=".github/readme/telas/fontes.jpg" alt="Tela Fontes">

Adicione fontes do seu computador ou direto do Google Fonts (grátis para vídeo comercial).
</details>

<details>
<summary><b>Estilos de vídeo</b> — prévia em pé e deitada de cada estilo <i>(print com o Kit Premium)</i></summary>
<br>

<img src=".github/readme/telas/estilos.jpg" alt="Tela Estilos de vídeo">

Cada estilo é um molde: **Fazer vídeo**, **Prévia**, **Pedir ajuste** (a IA muda o próprio estilo) ou criar uma variação.
Recebeu um estilo pronto em `.zip`? Use **Importar estilo pronto**.
</details>

<details>
<summary><b>Cenas</b> — cenas novas que a IA cria para você quando o programa ainda não tem o que você pediu</summary>
<br>

Pediu no roteiro do vídeo animado algo que nenhuma cena faz (ex.: *um sistema solar em 3D com a câmera girando*)? A IA cria
uma **cena nova** (2D ou 3D com three.js, também na versão grátis), testa e usa no vídeo. Ela fica na pasta `cenas\` e no menu
**Cenas**, com miniatura e vídeo de teste, e vale para todos os próximos vídeos: é só pedir de novo, ou pedir um ajuste nela.
Quanto mais você usa, mais o programa sabe fazer do seu jeito.
</details>

<details>
<summary><b>Importar biblioteca</b> — crie um estilo novo a partir de um vídeo de exemplo que você gosta</summary>
<br>

<img src=".github/readme/telas/biblioteca.jpg" alt="Tela Importar biblioteca">

A IA estuda o vídeo quadro a quadro (cores, letras, ritmo, transições) e cria um **estilo de edição seu**, que aparece no Vídeo animado.
</details>

### Canais e Programa

<details>
<summary><b>Área YouTube</b> — Ideias, Lives, Painel, Upload, SEO, Engajamento e Conexões</summary>
<br>

<img src=".github/readme/telas/youtube.jpg" alt="Área YouTube">

Cada usuário usa as **próprias credenciais** do Google Cloud (passo a passo na aba Conexões); elas ficam cifradas no cofre do Windows.
Nada é publicado sem a sua confirmação.
</details>

<details>
<summary><b>Atualizações</b> — busca a versão nova direto do GitHub, sem mexer nos seus projetos</summary>
<br>

Dois cliques em **`Atualizar VolktraEditor.bat`** (ou menu **Atualizações**): ele confere o `main` deste repositório, mostra o que mudou
(os títulos dos commits) e atualiza. Pasta clonada com `git clone` → usa o git; pasta baixada como .zip → baixa o .zip novo do GitHub.
Arquivos do programa que você mudou (estilos criados por você) ficam guardados em `projetos\atualizacao-…\` para a IA trazer de volta.

<img src=".github/readme/telas/atualizacao.jpg" alt="Tela Atualizações">
</details>

<details>
<summary><b>Ctrl+K — "Ir para…"</b> — pula para qualquer tela digitando</summary>
<br>

<img src=".github/readme/telas/ctrlk.jpg" alt="Atalho Ctrl+K">

No pé do menu você escolhe também **qual IA** edita, **qual modelo** dela e **quanto ela "pensa"** (esforço).
</details>

<details>
<summary><b>Assistente de IA e uso da conta</b> — escolha quem monta os vídeos e acompanhe o gasto</summary>
<br>

No menu lateral, **Assistente de IA** troca entre **Claude Code, Codex, Antigravity e Gemini CLI**, com o modelo e o esforço de cada um.
Logo abaixo, **Uso da conta** mostra quanto já foi usado (Claude: janela de 5 horas e semana; Antigravity: semana; Codex e Gemini CLI
não informam).
Se a IA estiver instalada mas sem conta conectada, o menu avisa. Na tela **Assistentes de IA** você instala, entra na conta, testa e
troca de conta, sem abrir o terminal.
</details>

<details>
<summary><b>Saúde do programa</b> — confere tudo e conserta com um clique</summary>
<br>

Mostra o que está certo e o que falta na instalação. **Consertar o VolktraEditor** fecha o programa, reinstala o que for preciso e abre
de novo. **Copiar relatório do problema** junta o que o suporte precisa, sem os seus dados pessoais.
</details>

---

## Como funciona por dentro

```mermaid
flowchart LR
    A[Você: vídeo, narração<br/>ou só o roteiro] --> B[Janela do VolktraEditor<br/>pedido.json]
    B --> C[Whisper local<br/>fala → palavras.json]
    C --> D[IA escolhida<br/>Claude Code · Codex · Antigravity · Gemini CLI<br/>monta o edicao.json]
    D --> E[Motor Node.js<br/>legenda · carimbos · zoom · sons · música]
    E --> F[Playwright + GPU<br/>grava quadro a quadro]
    F --> G[ffmpeg<br/>NVENC → Quick Sync → AMF → x264]
    G --> H[Conferência automática<br/>formato · LUFS · ritmo · safe zones]
    H --> I[video_editado.mp4<br/>+ legenda.srt]
```

1. **Você faz o pedido** na janela do programa (vídeo, narração, roteiro, música, plataformas).
2. **O programa reconhece a fala** com o Whisper local, palavra por palavra, em pedaços paralelos — e retoma de onde parou se for interrompido.
3. **A IA escolhida monta a edição** (`edicao.json`), seguindo o perfil do canal se você escolheu um: corrige nomes que o Whisper errou, escolhe os momentos dos textos que pulam, as cores, os sons e a música.
4. **O motor desenha e grava** cada quadro numa página com aceleração de GPU (sem placa de vídeo, direto no processador), em pedaços de 5 s gravados em paralelo.
5. **O ffmpeg junta tudo** num MP4 H.264 + AAC, 30 fps, com o áudio normalizado em **-14 LUFS**.
6. **A conferência automática** mede o resultado e aponta o que precisa de atenção antes de você postar.

Tudo acontece com **um clique no botão "✨ Editar agora"**. No fim, a mensagem da IA lista o que ele decidiu sozinho e os
trechos da legenda em que ficou com dúvida.

---

## Requisitos

| Item | Mínimo | Recomendado |
|---|---|---|
| Sistema | Windows 10 ou 11 (64 bits) | Windows 11 |
| Node.js | 22.13 LTS (o instalador instala se faltar) | a LTS mais nova |
| Navegador | Microsoft Edge ou Google Chrome (o Edge já vem no Windows) | — |
| Placa de vídeo | não é obrigatória (cai no x264) | NVIDIA (NVENC), Intel (Quick Sync) ou AMD (AMF) |
| Memória | 8 GB | 16 GB ou mais |
| Assistente de IA | uma destas: **Claude Code** (conta da Anthropic), **Antigravity** (conta Google, plano grátis com cota semanal), **Codex** (plano do ChatGPT) ou **Gemini CLI** (chave da API do Gemini) | Claude Code |
| Internet | só na instalação, na IA, no banco de mídia e na área YouTube | — |

> A IA é usada para o "Editar agora" (montar a edição, escrever cenas e roteiros). Na primeira abertura você escolhe qual quer: o
> programa instala pelo instalador oficial e abre o login da conta. Codex e Gemini CLI ainda estão em fase de teste. O editor de linha do tempo, o editor
> de cenas, a thumbnail e o aprimorador de voz funcionam sem IA.

---

## Instalação

### Opção 1 — pelo pacote (.zip)

1. Extraia o `.zip` numa pasta qualquer (ex.: `Documentos\VolktraEditor`).
2. Dê **dois cliques em `Instalar VolktraEditor.bat`**. Ele:
   - confere/instala o **Node.js**;
   - instala as bibliotecas (`npm.cmd ci`);
   - descobre o melhor **codificador de vídeo** da sua placa;
   - copia as fontes Arial Black e Impact do seu Windows;
   - cria o atalho **VolktraEditor** na Área de Trabalho.
3. O programa abre e mostra as **boas-vindas**: escolha a **IA** (Claude Code, Codex, Antigravity ou Gemini CLI), instale e **entre na
   sua conta pela própria tela**, e baixe o reconhecimento de fala (Whisper) com um clique.
4. Pronto. Nas próximas vezes, abra pelo atalho da Área de Trabalho (ou por `Abrir VolktraEditor.bat`).

### Opção 2 — pelo Git

```powershell
git clone https://github.com/o-dev-oculto/volktra-editor.git
cd volktra-editor
.\"Instalar VolktraEditor.bat"
```

> No Windows, use sempre **`npm.cmd`** e **`npx.cmd`** (o PowerShell bloqueia `npm`/`npx` por política de scripts).

O instalador pode ser rodado de novo quando quiser: ele só confere o que já está certo.

---

## Primeiro vídeo em 5 minutos

1. Abra o **VolktraEditor**.
2. Vá em **Editar novo vídeo** e dê um nome (ex.: `minha-dica`).
3. Escolha a proporção (**vertical 9:16** ou **horizontal 16:9**) e o formato:
   - **Somente vídeo** — a fala já está no vídeo;
   - **Vídeo + narração** — vídeo com som de fundo + a sua narração gravada à parte.
4. Envie o vídeo (e a narração, se for o caso). Roteiro, música e plataformas são opcionais.
5. Clique em **✨ Editar agora** e acompanhe o progresso.
6. Em **Meus vídeos**, assista o resultado, abra a pasta e pegue o `video_editado.mp4` e o `legenda.srt`.
7. Quer mudar alguma coisa? **🎬 Editor** para ajustar você mesmo, ou **Editar / ajustar** para pedir à IA.
8. Ficou do jeito do seu canal? **⭐ Virar perfil** e os próximos vídeos já saem nesse padrão.

Quer ver o motor funcionando antes de gravar qualquer coisa? Dê dois cliques em
`exemplos\animado\Gerar exemplo animado.bat` — ele gera um vídeo animado de exemplo do zero.

---

## O padrão de edição

Todo vídeo sai **mobile-first**, pronto para o celular:

| Item | Padrão |
|---|---|
| Proporção / resolução | 9:16 · 1080×1920 (horizontal 1920×1080 se pedir) |
| Vídeo | MP4 · H.264 pela placa de vídeo · 30 fps |
| Áudio | AAC · normalizado em **-14 LUFS** · música abaixa sozinha quando a voz fala (*ducking*) |
| Legenda | Arial Black 92 px, branca com contorno preto, MAIÚSCULAS, 1 a 3 palavras por vez, entra com "pop" |
| Palavra falada | fica em **amarelo** (`#FFE500`) |
| Posição da legenda | metade de baixo da tela (y ≈ 1440), desviando de texto que já existe no vídeo |
| Textos que pulam | ~118 px, inclinados, acima da legenda: 🟢 sucesso · 🔴 erro/bug · ⚪ assunto novo · 🟡 final/destaque |
| Movimento | zoom no começo, *punch-in* em cada texto que pula, zoom lento + flash branco no final |
| Sons | sininho, *whoosh*, buzina de erro, *boom* + fanfarra — gerados por código, cada um levemente diferente |
| Safe zones | nada importante nos ~250 px do topo nem nos ~350 px da base (onde fica a interface dos apps) |

Fonte, tamanho, posição e cores da legenda podem mudar **por vídeo**. Antes de entregar, o programa confere resolução,
fps, codecs, volume, picos, silêncios, textos encavalados e **ritmo** (trechos parados e planos longos demais).

---

## Versão grátis × Kit Premium

O **VolktraEditor é grátis**: o motor e **todos os menus** vêm completos. As bibliotecas é que começam vazias,
para você montar as suas.

| | Versão grátis | Com o Kit Premium |
|---|---|---|
| Motor, menus, legenda, cortes, tutorial, carrossel, thumbnail, editores, YouTube | ✅ | ✅ |
| Estilos de vídeo animado | Explicativo + os que você criar ou importar | 25 estilos prontos com exemplos |
| Transições | corte | 26 |
| Paletas de cor | volktra | 33 |
| Músicas geradas por código | as suas (importadas) | 36 receitas (lofi, funk, phonk, piseiro, sertanejo, gospel, terror, natal…) |
| Efeitos sonoros | os seus (importados) | 100 efeitos + 20 ambientes |
| Temas de legenda | clássico | 28 temas + jeitos gigante, emoji, colorida e tremer |
| Fontes | as do programa | 65 fontes |
| Extras | — | 10 filtros de cor, 8 elementos por cima do vídeo, 10 modelos por área, 10 modelos de carrossel e thumbnail, 7 fundos de thumbnail, 32 ganchos + 16 chamadas finais, cenas de motion design e 3D |

O kit é a pasta **`premium\`** dentro da pasta do programa: instalou, o motor reconhece sozinho.
Na versão grátis, o que você criar (estilos pelo **Importar biblioteca**, cenas, sons e músicas, fontes) fica seu e não é apagado nas atualizações.

### Os estilos do Kit Premium

Prévias reais, geradas pelo motor (cada estilo também sai deitado, em 16:9):

<div align="center">
<table>
<tr>
<td align="center"><img src=".github/readme/estilo-explicativo-vertical.webp" width="130" alt="Explicativo"><br><sub><b>Explicativo</b><br>(grátis)</sub></td>
<td align="center"><img src=".github/readme/estilos/cinetico.webp" width="130" alt="Cinético"><br><sub><b>Cinético</b></sub></td>
<td align="center"><img src=".github/readme/estilos/pixel.webp" width="130" alt="Pixel Pop"><br><sub><b>Pixel Pop</b></sub></td>
<td align="center"><img src=".github/readme/estilos/noticia.webp" width="130" alt="Notícia"><br><sub><b>Notícia</b></sub></td>
<td align="center"><img src=".github/readme/estilos/caderno.webp" width="130" alt="Caderno"><br><sub><b>Caderno</b></sub></td>
<td align="center"><img src=".github/readme/estilos/neon.webp" width="130" alt="Neon"><br><sub><b>Neon</b></sub></td>
</tr>
<tr>
<td align="center"><img src=".github/readme/estilos/tipografia3d.webp" width="130" alt="Tipografia 3D"><br><sub><b>Tipografia 3D</b></sub></td>
<td align="center"><img src=".github/readme/estilos/showreel.webp" width="130" alt="Showreel"><br><sub><b>Showreel</b></sub></td>
<td align="center"><img src=".github/readme/estilos/app.webp" width="130" alt="Promo de app"><br><sub><b>Promo de app</b></sub></td>
<td align="center"><img src=".github/readme/estilos/historia.webp" width="130" alt="Historinha"><br><sub><b>Historinha</b></sub></td>
<td align="center"><img src=".github/readme/estilos/vendas.webp" width="130" alt="Anúncio 3D"><br><sub><b>Anúncio 3D</b></sub></td>
<td align="center"><img src=".github/readme/estilos/marketing.webp" width="130" alt="Marketing 3D"><br><sub><b>Marketing 3D</b></sub></td>
</tr>
<tr>
<td align="center"><img src=".github/readme/estilos/conversa3d.webp" width="130" alt="Conversa 3D"><br><sub><b>Conversa 3D</b></sub></td>
<td align="center"><img src=".github/readme/estilos/avatar.webp" width="130" alt="História com avatares"><br><sub><b>História com avatares</b></sub></td>
<td align="center"><img src=".github/readme/estilos/quiz.webp" width="130" alt="Quiz relâmpago"><br><sub><b>Quiz relâmpago</b></sub></td>
<td align="center"><img src=".github/readme/estilos/prefere.webp" width="130" alt="Qual você prefere?"><br><sub><b>Qual você prefere?</b></sub></td>
<td align="center"><img src=".github/readme/estilos/jornada.webp" width="130" alt="Jornada por dentro"><br><sub><b>Jornada por dentro</b></sub></td>
<td align="center"><img src=".github/readme/estilos/explicador.webp" width="130" alt="Explicador"><br><sub><b>Explicador</b></sub></td>
</tr>
<tr>
<td align="center"><img src=".github/readme/estilos/saga.webp" width="130" alt="Saga 3D"><br><sub><b>Saga 3D</b></sub></td>
<td align="center"><img src=".github/readme/estilos/cubinhos.webp" width="130" alt="Cubinhos"><br><sub><b>Cubinhos</b></sub></td>
<td align="center"><img src=".github/readme/estilos/mundoaberto.webp" width="130" alt="Mundo Aberto"><br><sub><b>Mundo Aberto</b></sub></td>
<td align="center"><img src=".github/readme/estilos/bichos.webp" width="130" alt="Bichos"><br><sub><b>Bichos</b></sub></td>
<td align="center"><img src=".github/readme/estilos/brasa.webp" width="130" alt="Brasa"><br><sub><b>Brasa</b></sub></td>
<td align="center"><img src=".github/readme/estilos/colagem.webp" width="130" alt="Colagem"><br><sub><b>Colagem</b></sub></td>
</tr>
<tr>
<td align="center"><img src=".github/readme/estilos/vidro.webp" width="130" alt="Vidro"><br><sub><b>Vidro</b></sub></td>
<td align="center"><img src=".github/readme/estilos/dossie.webp" width="130" alt="Dossiê"><br><sub><b>Dossiê</b></sub></td>
</tr>
</table>
</div>

### Algumas das 26 transições

<div align="center">
<table>
<tr>
<td align="center"><img src=".github/readme/transicoes/chicote.webp" width="100" alt="Chicote"><br><sub>Chicote</sub></td>
<td align="center"><img src=".github/readme/transicoes/cubo.webp" width="100" alt="Cubo"><br><sub>Cubo</sub></td>
<td align="center"><img src=".github/readme/transicoes/circulo.webp" width="100" alt="Círculo"><br><sub>Círculo</sub></td>
<td align="center"><img src=".github/readme/transicoes/cortina.webp" width="100" alt="Cortina"><br><sub>Cortina</sub></td>
<td align="center"><img src=".github/readme/transicoes/fatias.webp" width="100" alt="Fatias"><br><sub>Fatias</sub></td>
<td align="center"><img src=".github/readme/transicoes/flash.webp" width="100" alt="Flash"><br><sub>Flash</sub></td>
</tr>
<tr>
<td align="center"><img src=".github/readme/transicoes/diagonal.webp" width="100" alt="Diagonal"><br><sub>Diagonal</sub></td>
<td align="center"><img src=".github/readme/transicoes/desfoque.webp" width="100" alt="Desfoque"><br><sub>Desfoque</sub></td>
<td align="center"><img src=".github/readme/transicoes/glitch.webp" width="100" alt="Glitch"><br><sub>Glitch</sub></td>
<td align="center"><img src=".github/readme/transicoes/tinta.webp" width="100" alt="Tinta"><br><sub>Tinta</sub></td>
<td align="center"><img src=".github/readme/transicoes/papel.webp" width="100" alt="Papel rasgado"><br><sub>Papel rasgado</sub></td>
<td align="center"><img src=".github/readme/transicoes/rebobinar.webp" width="100" alt="Rebobinar"><br><sub>Rebobinar</sub></td>
</tr>
</table>
</div>

### Como instalar o Kit Premium

Quem compra recebe o arquivo **`VolktraEditor-Kit-Premium-<versão>.zip`**. Dentro dele vêm:

```
VolktraEditor-Kit-Premium-1.2.0\
├─ Instalar Kit Premium.bat
├─ LEIA-ME do Kit Premium.txt
└─ premium\                  ← é ESTA pasta que vai para dentro do VolktraEditor
```

**Jeito fácil (recomendado)**

1. Extraia o `.zip` em qualquer pasta (ex.: Downloads).
2. Dê **dois cliques em `Instalar Kit Premium.bat`**.
3. Ele procura o VolktraEditor no seu computador e pergunta se é ali que vai o kit (achou mais de um: você escolhe qual).
   - **Ainda não tem o VolktraEditor?** Ele oferece baixar do GitHub (com o git, se você tiver; senão, o `.zip`) e roda o
     `Instalar VolktraEditor.bat` antes de instalar o kit.
   - **Baixou o VolktraEditor mas nunca rodou o instalador dele?** O instalador do kit percebe e roda o do programa primeiro.
4. Abra o VolktraEditor pelo atalho da Área de Trabalho (se já estava aberto, feche e abra de novo). Pronto: os estilos,
   transições, músicas, efeitos, temas de legenda, fontes e modelos do kit já aparecem nos menus.

**Jeito manual (arrastar a pasta)**

1. Extraia o `.zip`.
2. Abra a pasta extraída e **copie a pasta `premium`** (a de dentro, não a pasta `VolktraEditor-Kit-Premium-…` inteira)
   para dentro da pasta do VolktraEditor, ao lado de `motor\`, `interface\` e `Abrir VolktraEditor.bat`.
3. Feche e abra o VolktraEditor. Na primeira abertura ele copia sozinho as fontes do kit para a biblioteca de fontes.

Ficou certo se existir o arquivo `VolktraEditor\premium\kit.json`. Para conferir pelo terminal:

```powershell
node motor\premium.mjs
# Kit Premium instalado: Kit Premium VolktraEditor 1.2.0
#   estilos 25 · paletas 33 · transições 26 · músicas 36 · efeitos 100 · ...
```

> ⚠️ **Erro comum:** colar a pasta do .zip inteira (`VolktraEditor\VolktraEditor-Kit-Premium-1.2.0\premium`). Assim o programa
> não acha o kit. A pasta `premium` precisa ficar **direto** dentro da pasta do VolktraEditor: `VolktraEditor\premium`.

- **Kit novo:** é só instalar o .zip novo do mesmo jeito. A pasta `premium\` é trocada inteira, e os seus projetos, sons,
  fontes e estilos criados por você não são mexidos (eles ficam fora dela).
- **Atualizar o programa não apaga o kit:** o atualizador nunca mexe em `premium\`.
- **Não guarde nada seu dentro de `premium\`**, porque ela é substituída quando sai versão nova do kit.
- As fontes do kit são do Google Fonts (OFL/Apache, liberadas para vídeo comercial). A licença de cada uma fica em
  `premium\licencas\fontes\`. Músicas, efeitos, estilos e transições são gerados por código pelo próprio programa, sem
  direitos de terceiros.

---

## Estrutura das pastas

```
VolktraEditor\
├─ Abrir VolktraEditor.bat       abre o programa
├─ Instalar VolktraEditor.bat    instala / confere tudo
├─ Atualizar VolktraEditor.bat   atualiza uma instalação antiga
├─ LEIA-ME.txt                   guia rápido
├─ CLAUDE.md                     regras do projeto para a IA
├─ AGENTS.md                     as mesmas regras para Codex, Antigravity e Gemini CLI
├─ .claude\skills\  .claude\docs\  como a IA edita cada tipo de vídeo
├─ motor\        o motor que edita, grava e confere os vídeos
├─ interface\    o programa (servidor local + tela)
├─ exemplos\     modelos de edicao.json para cada tipo de vídeo
├─ fontes\       biblioteca de fontes
├─ sons\         seus efeitos e músicas importados
├─ cenas\        cenas criadas pela IA para você (aparece na primeira)
├─ estilos\      estilos prontos que você importou (.zip)
├─ licencas\     licenças de terceiros
├─ modelos-voz\  modelos do Whisper (baixados pelo instalador) e as vozes do Gerar voz
├─ premium\      Kit Premium (só se você tiver)
└─ projetos\     TUDO o que você cria
   ├─ video-<nome>\   original · edicao.json · palavras.json · video_editado.mp4 · legenda.srt
   │                  cortes\ · carrossel\ · materiais\ · thumb.jpg · capa.jpg · trabalho\ (temporários)
   ├─ perfis\<id>\    perfis de canal (regras, arquivos fixos, vídeo modelo aprovado)
   └─ voz-<nome>\     narrações aprimoradas ou geradas pelo texto
```

O programa usa **caminhos relativos**: funciona em qualquer pasta e em qualquer PC.

---

## Linha de comando (para quem gosta)

Tudo o que a janela faz também roda pelo terminal, a partir da pasta principal:

```powershell
# reconhecer a fala (Whisper local) → projetos\video-x\palavras.json
node motor\transcrever.mjs --pasta video-x

# editar com o edicao.json da pasta → video_editado.mp4 + legenda.srt
node motor\editar.mjs --pasta video-x

# conferir o vídeo pronto (formato, LUFS, silêncios, ritmo, sobreposições)
node motor\conferir.mjs --pasta video-x

# juntar vários vídeos do pedido em um só
node motor\juntar.mjs --pasta video-x

# vídeo animado do zero, tutorial, cortes e carrossel
node motor\animado.mjs   --pasta video-x
node motor\tutorial.mjs  --pasta video-x
node motor\cortes.mjs    --pasta video-x
node motor\carrossel.mjs --pasta video-x

# buscar e baixar fotos/vídeos livres para um projeto
node motor\midia.mjs --pasta video-x --buscar "city at night" --baixar auto --qtd 2

# listar o que existe: estilos/paletas/transições, efeitos, sons, Kit Premium
node motor\visuais.mjs
node motor\efeitos.mjs
node motor\sons.mjs
node motor\premium.mjs

# ouvir uma música gerada por código
node motor\musica.mjs --tocar lofi --semente 5 --dur 40

# abrir só o servidor / conferir a instalação / rodar os testes
npm.cmd run interface
npm.cmd run verificar
npm.cmd test
```

O `--pasta video-x` procura primeiro em `projetos\`. Os modelos de `edicao.json` de cada tipo ficam em `exemplos\`.

---

## Tecnologias

| Parte | Tecnologia |
|---|---|
| Linguagem | **Node.js** (ES modules, `.mjs`) — sem Python |
| Reconhecimento de fala | **Whisper** local via `@huggingface/transformers` 3.8.1 (`Xenova/whisper-small`) |
| Voz pelo texto | **Supertonic 3** local em ONNX (DirectML ou processador) |
| Animação e 3D | HTML/Canvas + **three.js r170** (modelos 3D gerados por código, `.glb` com meshopt) |
| Gravação | **Playwright 1.48.2** no Edge/Chrome com aceleração de GPU (Direct3D), quadro a quadro |
| Codificação | **ffmpeg** (`ffmpeg-static` 5.2.0): NVENC → Quick Sync → AMF → x264 (`veryfast` sem placa de vídeo) |
| Áudio | efeitos e músicas sintetizados em Node; RNNoise para limpar a voz; -14 LUFS |
| Visão | UltraFace (rosto, para enquadrar cortes) e MODNet (recorte da pessoa na câmera), em ONNX |
| Editor-chefe | **Claude Code**, **Codex**, **Antigravity** ou **Gemini CLI** (um adaptador por IA em `interface\ias.mjs`), com *skills* próprias em `.claude\skills\` |
| Interface | servidor Node puro em `127.0.0.1` + janela em modo aplicativo do Edge/Chrome |
| YouTube | YouTube Data API v3 + Analytics API (oficiais), SQLite nativo (`node:sqlite`) |
| Banco de mídia | APIs oficiais do Pexels, Pixabay, Openverse, Wikimedia Commons, NASA e Internet Archive |

As versões das bibliotecas são **fixas** de propósito: o motor é testado nelas.

---

## Privacidade e segurança

- **Seus vídeos não saem do seu PC.** Reconhecimento de fala, renderização e áudio são locais.
- O servidor só escuta em **`127.0.0.1`** e recusa pedidos vindos de outros sites.
- A IA roda com permissões limitadas (ler/escrever arquivos do projeto e rodar o motor).
- Na área YouTube e no banco de mídia, as credenciais e os tokens ficam num **cofre cifrado na sua conta do Windows** (DPAPI), nunca em texto puro.
- No banco de mídia, só o texto que você busca vai para o banco de imagens.
- O programa avisa quando aparece **e-mail, senha ou dado pessoal na tela** de uma gravação, e o tutorial pode borrar.

---

## Atualizações

- **Pelo programa:** menu **Atualizações → Procurar atualização** (ou "Tenho o arquivo .zip") → **Atualizar agora**.
  Um clique: ele baixa, fecha, mostra as etapas e abre sozinho. Não gostou? **Voltar para a versão anterior** fica na mesma tela.
- **Pelo pacote:** extraia a versão nova em qualquer pasta, rode o `Atualizar VolktraEditor.bat` **dessa pasta nova** e
  escolha onde o VolktraEditor já está instalado.

Nunca são tocados: `projetos\`, `sons\`, `cenas\`, `estilos\`, `modelos-voz\`, `premium\`, as suas fontes e marcas. Se você mudou um arquivo do programa
(ex.: criou um estilo), a sua versão é guardada em `projetos\atualizacao-<versão>\` e o botão
**"Trazer minhas mudanças de volta"** pede à IA para juntar as duas.

---

## Problemas comuns

<details>
<summary><b>O programa não abre</b></summary>

O atalho já conserta sozinho quando falta alguma biblioteca. Se mesmo assim não abrir, rode o `Instalar VolktraEditor.bat` de novo.
Se o programa abre mas algo falha, use **Saúde do programa → Consertar o VolktraEditor**; o botão **Copiar relatório do problema** junta
o que o suporte precisa, sem os seus dados pessoais. O registro do servidor fica em
`%APPDATA%\VolktraEditor\servidor.log`. Para reiniciar: feche a janela, espere uns 30 segundos e abra pelo atalho.
</details>

<details>
<summary><b>A legenda saiu com palavras erradas</b></summary>

O Whisper erra nomes próprios e termos técnicos. A IA corrige o que dá e **avisa os trechos com dúvida** na mensagem
final. Você pode corrigir clicando na palavra no **🎬 Editor** de linha do tempo, ou em `correcoes` no `edicao.json`
(`node motor\conferir.mjs --palavras --pasta video-x` mostra o número de cada palavra).
</details>

<details>
<summary><b>A gravação está lenta</b></summary>

Confira em `npm.cmd run verificar` qual codificador foi encontrado. Sem placa de vídeo compatível o programa desenha direto no
processador e grava com o x264 no ajuste rápido (desde a 2.0.0, até 10x mais rápido que antes). A gravação é em pedaços de 5 s e **retoma de onde parou** se for interrompida. No vídeo animado,
refazer depois de um ajuste só desenha de novo os pedaços que mudaram.
</details>

<details>
<summary><b>O disco está enchendo</b></summary>

Em **Meus vídeos**, use **🧹 Limpar arquivos temporários**: ele apaga só o que o motor consegue refazer (pastas `trabalho\`).
</details>

<details>
<summary><b>O vídeo ficou borrado</b></summary>

O vídeo original provavelmente é de baixa resolução: esticado para 1080×1920 ele perde nitidez. Grave em 1080p ou mais.
</details>

<details>
<summary><b>Um estilo, transição ou música não apareceu</b></summary>

Na versão grátis só vêm o estilo Explicativo, a transição corte e a paleta volktra; músicas e efeitos são os que você importar.
O que faltar o motor pula com um aviso. Com o Kit Premium, confira se a pasta está em `VolktraEditor\premium` (veja
[Como instalar o Kit Premium](#como-instalar-o-kit-premium)).
</details>

<details>
<summary><b>"npm não é reconhecido" / "a execução de scripts foi desabilitada"</b></summary>

No PowerShell use `npm.cmd` e `npx.cmd` em vez de `npm` e `npx`.
</details>

---

## Licença

O VolktraEditor é software livre sob a **AGPL-3.0** (texto completo em [`LICENSE`](LICENSE)). O Kit Premium é vendido à parte e não faz
parte deste repositório.

---

## Licenças de terceiros

O VolktraEditor usa bibliotecas e modelos de código aberto. A lista completa, com a licença de cada um, está em
[`licencas/TERCEIROS.txt`](licencas/TERCEIROS.txt); a licença de cada fonte fica em `licencas\fontes\`.

| Componente | Licença |
|---|---|
| three.js | MIT |
| Playwright | Apache 2.0 |
| Transformers.js / ONNX Runtime | Apache 2.0 / MIT |
| ffmpeg (ffmpeg-static) | GPL-3.0 |
| Modelos Whisper | MIT |
| RNNoise | BSD |
| UltraFace | MIT |
| MODNet | Apache 2.0 |
| Supertonic 3 (vozes do Gerar voz) | OpenRAIL-M (uso comercial liberado, com regras de uso; ver `licencas\supertonic-3.txt`) |
| Fontes do Google Fonts | SIL OFL 1.1 / Apache 2.0 |

Arial Black e Impact são da Microsoft e **não** vêm no pacote: o instalador copia do próprio Windows de quem instala.

> **Atenção ao postar:** conteúdo de terceiros (trechos de filmes, jogos, músicas, vídeos de outros canais) pode ter direitos
> autorais. O programa avisa, mas a responsabilidade pelo que é publicado é de quem publica.

---

<div align="center">

Feito com 💚 e muito café para quem cria conteúdo.

**VolktraEditor** · vídeo pronto para postar, direto do seu PC.

</div>
