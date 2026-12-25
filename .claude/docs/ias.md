# Assistentes de IA (Claude Code, Codex, Antigravity, Gemini CLI)

O usuário escolhe QUAL IA faz o trabalho do programa: na tela Assistentes de IA, nas boas-vindas ou no menu lateral.
A escolha vale para tudo que o app pede à IA: Editar agora, ajustes, cortes (e rodadas da live), estilos, cenas, roteiro, YouTube, mesclar atualização.

## Onde fica
- **`interface\ias.mjs`**: um ADAPTADOR por IA (comando, como instalar/entrar, modelos, esforços, argumentos do modo "agente" e do
  modo "pergunta", e a leitura do andamento em JSON linha a linha) + a escolha guardada (`projetos\claude-escolha.json`:
  `{ ia, modelo, esforco }`) + `rodarIA()` (chama e devolve eventos num formato único) + `traduzirErroIA()`.
- `interface\edicao-claude.mjs` (agente) e `interface\roteiro-claude.mjs` → `perguntarClaude()` (pergunta) só usam o `rodarIA`.
  IA nova = um adaptador novo no `ias.mjs`; o resto do programa não muda.
- Rotas: `GET /api/claude` (IA escolhida, as instaladas, modelos e esforços dela) e `POST /api/claude/escolha { ia?, modelo?, esforco? }`.
  Trocar de IA zera modelo e esforço. Modelo de outra IA mandado por uma tela antiga é ignorado (`resolver`).
- **Tela "Assistentes de IA"** (`interface\contas-ia.mjs`, rotas `/api/ias*`, módulo CI do `programa.js`; também nas boas-vindas): um cartão por
  IA com Instalar, Entrar na conta, Usar esta, Testar, Procurar atualização, Trocar de conta e Sair. Uma tarefa por IA; os comandos são fixos.
  - Entrar: o programa da IA roda escondido (medido: `claude auth login`, `codex login` e `agy login` não precisam de terminal), abre a página
    oficial sozinho; a tela mostra o endereço, pergunta a cada 3 s se conectou e, no Claude (ou `agy login --no-browser`), aceita colar o código.
    O código vai pela entrada do programa e nunca é registrado.
  - Gemini CLI: chave da API no cofre do Windows (`%APPDATA%\VolktraEditor\ias\cofre.dat`); só o processo do Gemini recebe (`ambiente()`).
  - Sair da conta vale para o computador inteiro: a tela avisa antes.
- Pelo terminal ainda dá: **`motor\entrar-ia.mjs --ia <id>`**. O `entrar-ia` confere se a conta já está conectada (`conectadoIA`: `claude auth status`,
  `codex login status`, `agy login --status`; Gemini = `%USERPROFILE%\.gemini\oauth_creds.json` ou `GEMINI_API_KEY`) e, se não
  estiver, abre o login da própria IA nesta janela (`claude auth login`, `codex login`, `agy login`; Gemini abre e pede /quit) e confere de novo.
  O menu lateral avisa se a IA escolhida está instalada mas sem conta conectada (`conectado: false` no `GET /api/claude`).

- Windows: a IA com instalador oficial em PowerShell (Claude Code, Antigravity) é baixada para um arquivo e depois executada; numa linha só
  (`irm ... | iex`) alguns antivírus barram e o cmd mostra só "Acesso negado.". Se falhar, tenta o winget (`Google.AntigravityCLI`,
  `Anthropic.ClaudeCode`); se nem assim, avisa que NÃO instalou e mostra o que fazer (nunca mandar entrar na conta sem o comando existir).

## Mostrador de uso (tokens e cota)
- Menu lateral, abaixo do esforço ("Uso da conta", `GET /api/ia/uso` → `usoIA()`): quanto já foi usado da conta e os tokens que o
  VolktraEditor gastou hoje e em 7 dias com a IA escolhida. Atualiza ao abrir, ao trocar de IA, a cada 1 min e quando uma edição termina.
- Quanto sobra da conta, **ao vivo** (o mesmo número do app do Claude, contando o gasto fora do VolktraEditor; cache de 2 min, uma busca
  por vez): **Claude** = `claude -p /usage` (o Claude Code responde sozinho, sem chamar o modelo: custo 0, 0 tokens; `lerUsoClaude()` lê
  o texto "Current session/week ... % used ... resets ..."). Só roda se o init listar o comando `usage` (Claude Code antigo mandaria
  "/usage" ao modelo e gastaria cota). O `rate_limit_event` do fim de cada tarefa também atualiza. `allowed_warning` (passou de 75%)
  não é limite atingido. **Antigravity** = `agy usage --json` (semana, não gasta cota). **Codex e Gemini CLI** não informam (o mostrador
  diz isso). Sem resposta ao vivo, a tela mostra o último número guardado com a data e a hora da medição.
- Tokens = entrada + cache (releitura, barata) + saída, somados ao vivo na tarefa (evento `tokens` do `rodarIA`) e trocados pelo total
  que a IA manda no fim. Guardados em `projetos\uso-ia.json` (por dia e por IA, 90 dias). A janela de acompanhar a edição mostra os
  tokens da tarefa ("até agora" enquanto roda) e a previsão mostra a mediana das edições do mesmo tipo **da mesma IA**.

## Planos grátis (para testar sem pagar)
- **Antigravity**: plano individual grátis com cota semanal (conta Google pessoal). É o caminho para testar de graça.
- **Gemini CLI**: o login grátis com conta Google pessoal acabou (o Google mandou esses usuários para o Antigravity CLI);
  só com chave grátis da API do Gemini (Google AI Studio, poucos pedidos por dia, modelo Flash) em `GEMINI_API_KEY`.
- **Codex**: precisa de plano do ChatGPT; no grátis o acesso pelo terminal não é garantido.

## Regras e skills para todas as IAs
- **Fonte única: `CLAUDE.md` + `.claude\skills\`** (o Claude Code só acha as skills lá; o pacote, a atualização e o "Importar
  biblioteca" já mexem nesses arquivos). Nada é copiado para outro lugar à mão.
- **`AGENTS.md`** (pasta principal) é o que Codex, Antigravity e Gemini CLI leem sozinhos ao abrir na pasta. Curto de propósito
  (o Antigravity corta arquivo de regras grande; o CLAUDE.md não caberia): manda ler o CLAUDE.md, explica o que muda (nomes de
  ferramenta, "o Claude" = você, olhar as folhas .png de verdade) e lista as skills com o caminho de cada SKILL.md.
  **Gerado por `node motor\agentes.mjs`** (o `empacotar.mjs` roda antes de montar o pacote; `--conferir` diz se está em dia).
  Não rodar no PC do cliente: mudar o AGENTS.md lá vira "conflito" na atualização.
- As skills já estão no formato padrão aberto de Agent Skills (pasta + `SKILL.md` com `name`/`description`), o mesmo que o Codex e
  o Antigravity usam, só que eles procuram em `.agents\skills\`. Por isso o AGENTS.md diz onde estão. Se um dia precisar que elas
  apareçam como skill de verdade nessas IAs: uma junção `.agents\skills` → `.claude\skills` criada pelo instalador (sem copiar).
- Pelo "Editar agora" o pedido ainda começa com o `PREAMBULO_OUTRAS` (o mesmo recado do AGENTS.md), caso a IA não leia o AGENTS.md.

## Como cada uma roda (sem janela)
| IA | Comando | Agente | Pergunta | Andamento |
|---|---|---|---|---|
| Claude Code | `claude -p` | `--permission-mode acceptEdits` + lista fechada de ferramentas (só node) | `--tools ""` | stream-json |
| Codex | `codex exec --json -` | `--sandbox workspace-write` + rede liberada (render fala com 127.0.0.1) | `--sandbox read-only --ephemeral` | JSONL (`item.*`, `turn.*`) |
| Antigravity | `agy --input-format stream-json --output-format stream-json` | `--dangerously-skip-permissions` | sem permissões (o agy pula as ações) | `init` / `step_update` / `result` |
| Gemini CLI | `gemini -o stream-json -p "Siga o pedido acima."` (pedido pela entrada) | `--approval-mode yolo` | `--approval-mode default` | `init` / `message` / `tool_use` / `result` |

- As outras IAs **não leem o CLAUDE.md nem têm a ferramenta Skill**: no modo agente o pedido começa com um preâmbulo
  (`PREAMBULO_OUTRAS`) mandando ler o CLAUDE.md e tratar "use a skill X" como "leia `.claude\skills\X\SKILL.md`".
- Opção que depende da versão do programa só entra se o `--help` dele mostrar (`temOpcao`): opção desconhecida = erro e nada roda.
- Modo **imagem** (Claude por código, Antigravity e Codex; "Criar com IA" da Thumbnail, `interface\imagem-ia.mjs`): ver `.claude\docs\thumbnail-gravar.md`.
- Modelos do Codex e do Antigravity vêm do próprio programa (`codex debug models`, `agy models`); sem eles, só "Padrão da conta".
- Gemini CLI não escolhe esforço (o seletor fica desligado).

## Situação
- Claude Code: testado pelo módulo novo (pergunta e agente).
- **Antigravity (agy 1.6.1, plano grátis "Starter Quota"): testado.** Login, modelos (`agy models`), pergunta, Roteiro e um
  "Editar agora" completo (somente vídeo horizontal, 22 s): leu CLAUDE.md, skills e referencia.md sozinho, olhou as folhas, gerou o
  vídeo (-14,8 LUFS, fechamento dourado), conferiu e criou o .bat em CRLF em ~2 min. O `response` do fim junta o texto da conversa
  inteira: o resumo usa só a última mensagem (`respostaJuntaTudo`). Cota: `agy usage` (% semanal que sobra e quando renova).
  1º login de conta nova pode dar "Account verification is required": o Google quer confirmar a conta (ou usar outra conta pessoal).
- **Codex e Gemini CLI: instalar, abrir o login (Codex) e guardar a chave (Gemini) testados; login completo e edição AINDA NÃO RODARAM.** Roteiro do 1º teste de cada um:
  1. instalar e entrar na conta (`codex login` / `agy login` / `gemini`); escolher no menu lateral;
  2. Roteiro (menu Roteiro) → confere o modo pergunta e a leitura do texto ao vivo;
  3. "Editar agora" num vídeo curto de teste → confere: lê o CLAUDE.md e as skills, roda o motor (render com navegador e ffmpeg
     dentro do sandbox do Codex), as etapas aparecem na tela, o resultado sai e o resumo final chega;
  4. cancelar no meio (o taskkill mata a IA e o que ela abriu).
- Pontos a conferir no teste: nomes dos campos do JSON de cada um (`ler()` de cada adaptador), se o Codex no Windows deixa o
  render rodar com `workspace-write`, e se o Antigravity aceita o pedido só pela entrada. Gemini e Antigravity no agente rodam sem
  pedir aprovação (o Claude tem lista fechada): trocar por regras de permissão deles quando der.
