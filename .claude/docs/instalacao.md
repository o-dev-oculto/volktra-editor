# Instalação

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## INSTALAÇÃO
- **`Instalar VolktraEditor.bat`** (curto): confere/instala o Node (winget), instala as bibliotecas (`motor\bibliotecas.mjs --instalar`),
  roda **`node motor\instalar.mjs --sem-modelos`** e abre o programa. IA, conta e modelos de fala ficam para as boas-vindas.
  `/sem-abrir` = não abre no fim (o instalador do Kit Premium usa). O `instalar.mjs` confere Node, ffmpeg, codificador da placa
  (NVENC/QSV/AMF/x264), Edge/Chrome, three.js, copia Arial Black e Impact do `C:\Windows\Fonts` (são da Microsoft: não
  distribuir os arquivos), baixa os modelos do Whisper em `modelos-voz\` e confere o Claude Code. Grava `motor\instalacao.json`.
  `--sem-modelos` = só confere. Pode rodar de novo quando quiser.
- **Claude instalado mas "não reconhecido como comando"**: o instalador oficial põe o `claude.exe` em `%USERPROFILE%\.local\bin`
  e às vezes não acrescenta essa pasta ao PATH. O `instalar.mjs` grava a pasta no PATH do usuário (registro HKCU, sem administrador)
  e o `motor\dependencias.mjs` (`PASTA_CLAUDE`) a soma ao PATH do processo, então o servidor e o "Editar agora" acham o Claude
  mesmo antes de reinstalar. Para o cliente que já tem o programa: rodar o "Instalar VolktraEditor.bat" de novo resolve.
- `package.json` tem `allowScripts` (npm 11+ bloqueia scripts de instalação): ffmpeg-static, onnxruntime-node, sharp,
  protobufjs precisam rodar. Se atualizar uma versão, atualizar ali também.
- `Abrir VolktraEditor.bat` roda antes `motor\oficina.mjs --se-precisar --janela`: biblioteca faltando ou atualização pela metade =
  conserta sozinho mostrando as etapas e já abre o programa (sai com 10). Sem o Node, oferece rodar o instalador.
- Os `.bat` conferem o Node **rodando `node -v`**, nunca com `where node` (o `where` acha restos de instalações antigas que não
  rodam; aí a versão vinha vazia, o `if LSS 20` dava erro de sintaxe e a janela fechava sozinha). Se não rodar, procuram em
  `%ProgramFiles%\nodejs` e `%LOCALAPPDATA%\Programs\nodejs` e põem no PATH (também logo depois do winget, sem reabrir).
  Nenhum caminho de saída de um `.bat` pode fechar a janela sem `pause`.
- O instalador (passo 7) gera o ícone (`interface\icone.ico`) e cria o atalho **VolktraEditor** na Área de Trabalho (abre o
  `.bat` minimizado → o programa abre em janela própria; ver "Interface gráfica").
- Textos da interface não falam em "navegador"/"aba"/"janela do servidor": o usuário vê uma janela de programa. Para "reiniciar",
  orientar: fechar a janela, esperar ~30 s (o servidor fecha uns 20 s depois) e abrir pelo atalho.
- **Todo `.bat` precisa ter quebra de linha CRLF** (com LF o `cmd` quebra os comandos). Ao criar um `.bat` com a
  ferramenta de escrever arquivo, converter depois para CRLF.
- `licencas\` tem as licenças de terceiros (`TERCEIROS.txt` = bibliotecas; `fontes\` = licença de cada fonte).
- Conhecido: `transcrever.mjs --modelo Xenova/whisper-base` devolve 0 palavras (o `whisper-small`, padrão, funciona).

## Oficina: o que só dá para fazer com o programa fechado
- **`motor\oficina.mjs --fazer atualizar|voltar|consertar|reabrir`**: o servidor chama (`chamarOficina`, `interface\saude.mjs`) e fecha. Ela espera,
  assume o **mesmo endereço** (127.0.0.1:4600) e responde só `GET /api/oficina` (etapas), roda o trabalho em outro processo e abre o programa
  de novo. A janela que já estava aberta mostra as etapas (`oficina.js`) e recarrega; sem janela olhando, abre uma. Nada de console preto.
- O trabalho avisa com `@@ETAPA id` e `@@FALHA texto` (`etapa()`/`falha()` do `bibliotecas.mjs`). Registro em
  `%APPDATA%\VolktraEditor\oficina.log`; resultado em `oficina.json` (falhou → faixa no alto do programa).
- Endereço ainda ocupado depois de 20 s = outro VolktraEditor aberto: não mexe em nada.
- **`reabrir`** (`POST /api/saude/reabrir`) só fecha e abre. Existe por causa do Kit Premium: estilos, transições, músicas, efeitos e temas são lidos
  uma vez, quando o programa abre. Kit instalado (ou trocado de versão) com ele aberto → `faltaReabrir()` (`motor\premium.mjs`) →
  `/api/premium` responde `reabrir: true` → faixa no alto + botão na tela Atualizações (`programa.js`). Teste: `kit-reabrir.test.mjs`.
- **Bibliotecas** (`reinstalarBibliotecas`): `node_modules` vira `node_modules-antigo`, roda `npm ci` e só então a antiga é apagada. Sem internet,
  npm com erro ou arquivo preso = a antiga volta. Nunca rodar `npm ci` direto por cima.
- **`motor\consertar.mjs`**: desfaz atualização pela metade → bibliotecas → `instalar.mjs`.

## Tela "Saúde do programa" (`interface\saude.mjs`, módulo SD do `programa.js`)
- `GET /api/saude[?conferir]`, `POST /api/saude/corrigir {id}` (fontes, modelos, atalho: com o programa aberto), `POST /api/saude/consertar`,
  `GET /api/saude/relatorio` (passa pelo `limparRelatorio`: sem usuário, e-mail, chave, token nem nome de projeto; o usuário vê antes de colar).
- **Boas-vindas** (módulo BV): só na primeira abertura de quem nunca usou (`projetos\boas-vindas.json` marca que já passou): IA → modelos de fala → pronto.
- Testes numa cópia: `PORTA`, `APPDATA`, `VOLKTRA_SEM_NAVEGADOR=1` e `VOLKTRA_SEM_ATALHO=1` (não mexe no atalho da Área de Trabalho).
