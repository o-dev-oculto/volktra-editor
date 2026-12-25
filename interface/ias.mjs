// =====================================================================================
// VolktraEditor — ASSISTENTES DE IA (qual IA faz o trabalho: Claude Code, Codex, Antigravity ou Gemini CLI)
// O usuário escolhe a IA, o modelo e o esforço na tela (POST /api/claude/escolha) ou no instalador (motor\instalar.mjs --ia X).
// A escolha fica em projetos\claude-escolha.json (a atualização não mexe em projetos\) e vale para TUDO que o app pede à IA:
// Editar agora, ajustes, cortes (inclusive as rodadas automáticas da live), estilos, roteiro, YouTube, mesclar atualização.
//
// Cada IA é um ADAPTADOR: como chamar o programa dela sem janela (modo "agente" = edita arquivos e roda o motor;
// modo "pergunta" = só devolve texto, sem ferramentas; modo "imagem" = desenha uma imagem, menos o Gemini CLI: imagem-ia.mjs) e como ler o andamento (JSON linha a linha) num formato único:
//   { tipo: 'init', modelo, sessao? } · { tipo: 'pensando' } · { tipo: 'delta', texto } · { tipo: 'mensagem', texto }
//   { tipo: 'ferramenta', nome, input } (nome/input no jeito do Claude: Bash{command}, Write/Edit/Read{file_path})
//   { tipo: 'erro', texto } · { tipo: 'fim', ok, texto, custo, turnos, negados }
// rodarIA() chama o adaptador e devolve { proc, fim: Promise<{ codigo, ok, texto, custo, turnos, negados, stderr, sessao, limite }> } (sessao = id da conversa, só no Claude; limite = { renova } se a conta travou).
//
// Opções que mudam de versão para versão de cada programa só entram se o "--help" dele mostrar (temOpcao):
// uma opção desconhecida faria o programa sair com erro e nada rodaria.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Pastas onde os instaladores oficiais põem cada IA. Logo depois de instalar, o programa (e o .bat) que já estava aberto ainda
// não enxerga a pasta nova no PATH ("não é reconhecido"): acrescenta aqui, só para este processo e os que ele abre.
function pastasWinget(L) {
  if (!L) return [];
  const base = path.join(L, 'Microsoft', 'WinGet'), pacotes = path.join(base, 'Packages');
  let nomes = []; try { nomes = fs.readdirSync(pacotes); } catch {}
  return [path.join(base, 'Links'), ...nomes.filter((n) => /^(Google\.AntigravityCLI|Anthropic\.ClaudeCode)_/.test(n)).map((n) => path.join(pacotes, n))];
}
// O app Claude DESKTOP cria um "Claude.exe" em WindowsApps, que costuma vir antes do Claude Code no PATH: o "claude" abria o app em vez
// do Claude Code e a tela dizia "Não instalada". Por isso WindowsApps vai para o fim; o resto continua na ordem do usuário.
const ehWindowsApps = (d) => /[\\/]Microsoft[\\/]WindowsApps[\\/]?$/i.test(String(d).trim());
/** acerta o PATH deste processo com as pastas que existirem agora (chamado de novo depois de instalar uma IA pela tela) */
export function somarPastasIA() {
  if (process.platform !== 'win32') return;
  const L = process.env.LOCALAPPDATA, R = process.env.APPDATA, U = process.env.USERPROFILE;
  const pastas = [
    U && path.join(U, '.local', 'bin'),   // Claude Code (claude.exe)
    L && path.join(L, 'agy', 'bin'),      // Antigravity (agy.exe)
    R && path.join(R, 'npm'),             // Codex e Gemini CLI (npm install -g)
    ...pastasWinget(L),                   // Antigravity ou Claude Code instalados pelo winget (reserva do instalador)
  ].filter((d) => d && fs.existsSync(d));
  const igual = (d) => path.resolve(d).toLowerCase(), atuais = String(process.env.PATH || '').split(';').filter((d) => d.trim());
  const tem = new Set(atuais.map(igual)), todas = [...atuais, ...pastas.filter((d) => !tem.has(igual(d)))];
  process.env.PATH = [...todas.filter((d) => !ehWindowsApps(d)), ...todas.filter(ehWindowsApps)].join(';');
}
/** pastas do PATH que têm esse programa, na ordem em que o Windows procura. O "claude" de WindowsApps é o app desktop: não conta. */
function pastasCom(cmd) {
  if (process.platform !== 'win32') return [];
  const vistas = new Set();
  return String(process.env.PATH || '').split(';').map((d) => d.trim().replace(/^"|"$/g, '')).filter((d) => {
    if (!d || vistas.has(d.toLowerCase()) || (cmd === 'claude' && ehWindowsApps(d))) return false;
    vistas.add(d.toLowerCase());
    return ['.com', '.exe', '.bat', '.cmd'].some((x) => fs.existsSync(path.join(d, cmd + x)));
  });
}
/** passa essa pasta para a frente do PATH: daqui em diante é esse programa que todos os pedidos usam */
function porNaFrente(pasta) {
  process.env.PATH = [pasta, ...String(process.env.PATH || '').split(';').filter((d) => d.trim() && d.trim().replace(/^"|"$/g, '').toLowerCase() !== pasta.toLowerCase())].join(';');
}
/** tem o app Claude desktop? (ele não serve para o VolktraEditor: quem trabalha é o Claude Code) */
export function temClaudeDesktop() {
  const L = process.env.LOCALAPPDATA;
  return process.platform === 'win32' && !!L && ['Microsoft/WindowsApps/claude.exe', 'AnthropicClaude/claude.exe'].some((p) => { try { fs.lstatSync(path.join(L, p)); return true; } catch { return false; } });
}
somarPastasIA();
const ARQ = path.join(RAIZ, 'projetos', 'claude-escolha.json');
const MODELO_OK = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/; // vai na linha de comando: nada de espaço, aspas ou &|<>
const aspas = (t) => `"${String(t).replace(/"/g, '')}"`;  // argumento com espaço (spawn com shell: true)

// ---------------------------------------------------------------- programas instalados / opções que eles têm
const cacheVersao = new Map(), cacheAjuda = new Map(), cacheModelos = new Map();
function rodarCurto(cmd, args, timeout = 20_000) {
  const r = spawnSync(cmd, args, { shell: true, encoding: 'utf8', windowsHide: true, timeout });
  return { ok: r.status === 0, saida: `${r.stdout || ''}\n${r.stderr || ''}`.trim(), stdout: String(r.stdout || ''), demorou: r.error?.code === 'ETIMEDOUT' };
}
/** o mesmo, sem travar o programa enquanto espera (a tela Assistentes de IA pergunta às quatro de uma vez) */
function rodarCurtoAsync(cmd, args, timeout = 20_000) {
  return new Promise((ok) => {
    let out = '', err = '', feito = false;
    const p = spawn(cmd, args, { shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const fim = (certo, demorou = false) => { if (feito) return; feito = true; clearTimeout(t); ok({ ok: certo, saida: `${out}\n${err}`.trim(), stdout: out, demorou }); };
    const t = setTimeout(() => { pararIA(p); fim(false, true); }, timeout);
    p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { err += b; });
    p.on('error', () => fim(false)); p.on('close', (c) => fim(c === 0));
  });
}
/** os jeitos de perguntar a versão, em ordem: o comando normal e, se ele não responder direito, cada cópia instalada em outra pasta
 *  (uma instalação antiga quebrada na frente do PATH escondia a boa). A que responder passa para a frente. */
function* tentativasVersao(A) {
  const pastas = pastasCom(A.comando);
  if (process.platform === 'win32' && !pastas.length) return; // não existe em lugar nenhum (ou só o app Claude desktop, que nem é aberto)
  for (const args of A.versao) yield { cmd: A.comando, args };
  for (const pasta of pastas.slice(1, 5)) for (const args of A.versao) yield { cmd: aspas(path.join(pasta, A.comando)), args, pasta };
}
/** computador lento ou antivírus conferindo: o programa existe, só não respondeu a tempo = instalado (pergunta de novo em 1 min) */
const juntarVersao = (r, demorou) => (r.ok && r.saida ? r : demorou ? { ok: true, saida: '', lento: true } : { ok: false, saida: '' });
/** a IA está instalada? (cache: 10 min se achou, 1 min se não achou) → { ok, versao } */
export function versaoIA(id) {
  const A = ADAPTADORES[id]; if (!A) return { ok: false, versao: '' };
  const c = cacheVersao.get(id);
  if (c && Date.now() - c.em < (c.ok && !c.lento ? 600_000 : 60_000)) return c;
  let r = { ok: false, saida: '' }, demorou = false;
  for (const t of tentativasVersao(A)) { r = rodarCurto(t.cmd, t.args); demorou ||= r.demorou; if (r.ok && r.saida) { if (t.pasta) porNaFrente(t.pasta); break; } }
  return guardarVersao(id, juntarVersao(r, demorou));
}
function guardarVersao(id, r) {
  const v = { em: Date.now(), ok: r.ok && (!!r.saida || !!r.lento), lento: !!r.lento, versao: r.ok && r.saida ? (r.saida.match(/\d+\.\d+[\w.\-]*/)?.[0] || r.saida.split('\n')[0].slice(0, 60)) : '' };
  cacheVersao.set(id, v);
  return v;
}
export const iaInstalada = (id) => versaoIA(id).ok;
/** está conectada à conta? true / false / null (não dá para saber). Cache de 2 min (false: 20 s, para ver logo depois de entrar). */
const cacheConta = new Map();
export function conectadoIA(id, { semCache = false } = {}) {
  const A = ADAPTADORES[id]; if (!A?.lerConta || !iaInstalada(id)) return null;
  const c = cacheConta.get(id);
  if (!semCache && c && Date.now() - c.em < (c.v === false ? 20_000 : 120_000)) return c.v;
  let v = null; try { v = A.lerConta(A.statusConta ? rodarCurto(A.comando, A.statusConta) : null); } catch {}
  cacheConta.set(id, { em: Date.now(), v });
  return v;
}
/** pergunta de novo, sem travar: instalada? conectada? → { instalado, versao, conectado } (atualiza os caches de cima) */
export async function conferirIA(id, { soConta = false } = {}) {
  const A = ADAPTADORES[id];
  let v = cacheVersao.get(id);
  if (!soConta || !v?.ok) {
    let r = { ok: false, saida: '' }, demorou = false;
    for (const t of tentativasVersao(A)) { r = await rodarCurtoAsync(t.cmd, t.args); demorou ||= r.demorou; if (r.ok && r.saida) { if (t.pasta) porNaFrente(t.pasta); break; } }
    v = guardarVersao(id, juntarVersao(r, demorou));
  }
  let conectado = null;
  if (v.ok) { try { conectado = A.lerConta(A.statusConta ? await rodarCurtoAsync(A.comando, A.statusConta) : null); } catch {} cacheConta.set(id, { em: Date.now(), v: conectado }); }
  return { instalado: v.ok, versao: v.versao, conectado };
}
/** instalou, atualizou ou trocou de conta: esquece o que sabia dessa IA */
export function esquecerIA(id) {
  for (const c of [cacheVersao, cacheConta, cacheModelos, cacheCota]) c.delete(id);
  for (const k of [...cacheAjuda.keys()]) if (k.startsWith(`${id} `)) cacheAjuda.delete(k);
}
/** chave da API do Gemini guardada no cofre (interface\contas-ia.mjs): só o Gemini CLI recebe, nunca as outras IAs */
let chaveGemini = '';
export const usarChaveGemini = (chave) => { chaveGemini = String(chave || ''); cacheConta.delete('gemini'); };
export const temChaveGemini = () => !!chaveGemini;
const ambiente = (ia, modo = '') => {
  const e = { ...process.env, ...(ia === 'gemini' && chaveGemini ? { GEMINI_API_KEY: chaveGemini } : {}) };
  if (modo === 'imagem') { delete e.OPENAI_API_KEY; delete e.GEMINI_API_KEY; delete e.GOOGLE_API_KEY; } // desenha pela conta do usuário, nunca por API cobrada
  return e;
};
/** o comando que o usuário digita para entrar na conta (Claude Code antigo não tem "claude auth") */
export const comandoEntrar = (id) => { const A = adaptador(id); return A.temEntrar && iaInstalada(id) && !A.temEntrar() ? A.entrarAntigo : A.entrar; };
/** o "--help" do programa (ou de um subcomando dele) mostra essa opção? */
export function temOpcao(id, sub, opcao) {
  const A = ADAPTADORES[id]; if (!A) return false;
  const chave = `${id} ${sub.join(' ')}`;
  let c = cacheAjuda.get(chave);
  if (!c || (!c.ok && Date.now() - c.em > 60_000)) {
    const r = rodarCurto(A.comando, [...sub, '--help']);
    c = { em: Date.now(), ok: !!r.saida, texto: r.saida };
    cacheAjuda.set(chave, c);
  }
  return new RegExp(`(^|[\\s,])${opcao.replace(/[-]/g, '\\-')}\\b`).test(c.texto);
}

// ---------------------------------------------------------------- ferramentas de outras IAs → o jeito do Claude (a tela descreve igual)
function normalizarFerramenta(nome, p = {}) {
  const n = String(nome || '').toLowerCase();
  const cmd = p.command ?? p.CommandLine ?? p.commandLine ?? p.cmd;
  const arq = p.file_path ?? p.absolute_path ?? p.path ?? p.Path ?? p.TargetFile ?? p.AbsolutePath ?? p.filePath ?? '';
  if (cmd && /shell|command|terminal|exec|bash|powershell/.test(n || 'shell'))
    return { nome: 'Bash', input: { command: Array.isArray(cmd) ? cmd.join(' ') : String(cmd), description: p.description || p.Description || '' } };
  if (/write|create/.test(n)) return { nome: 'Write', input: { file_path: String(arq) } };
  if (/edit|replace|patch/.test(n)) return { nome: 'Edit', input: { file_path: String(arq) } };
  if (/read|view/.test(n)) return { nome: 'Read', input: { file_path: String(arq) } };
  if (/glob|grep|search|find|list/.test(n)) return { nome: 'Glob', input: {} };
  return { nome: nome || 'ferramenta', input: p };
}

// ---------------------------------------------------------------- tokens (mesma conta para todas as IAs)
// entrada = o que a IA leu de novo · cache = o que ela releu do cache (barato) · saida = o que ela escreveu (inclui o "pensar")
const tk = (entrada = 0, saida = 0, cache = 0) => { const e = Math.max(0, +entrada || 0), s = Math.max(0, +saida || 0), c = Math.max(0, +cache || 0); return { entrada: e, saida: s, cache: c, total: e + s + c }; };
const somarTk = (a, b) => tk((a?.entrada || 0) + (b?.entrada || 0), (a?.saida || 0) + (b?.saida || 0), (a?.cache || 0) + (b?.cache || 0));

// ---------------------------------------------------------------- os adaptadores
// Claude Code: o "agente" só lê/escreve arquivos e roda node (lista fechada de ferramentas, sem --dangerously-skip-permissions)
const FERRAMENTAS_CLAUDE = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill',
  'PowerShell(node:*)', 'PowerShell(Get-ChildItem:*)', 'PowerShell(Get-Content:*)',
  'Bash(node:*)', 'Bash(ls:*)', 'Bash(cat:*)'];

// Outras IAs não leem o CLAUDE.md nem têm a ferramenta "Skill": o pedido começa explicando onde estão as regras
const PREAMBULO_OUTRAS = (nome) => [
  `Você é o ${nome}, trabalhando no VolktraEditor. As regras do projeto estão no arquivo CLAUDE.md da pasta principal (escrito para o Claude Code,`,
  'mas vale igual para você): LEIA O CLAUDE.md INTEIRO ANTES DE TUDO e siga. Onde ele ou as skills dizem "o Claude", entenda "você".',
  'SKILLS: não existe ferramenta "Skill" para você. "Use a skill X" = leia .claude\\skills\\X\\SKILL.md (e o referencia.md da mesma pasta quando ela mandar).',
  'Arquivos de área citados no CLAUDE.md (.claude\\docs\\*.md, premium\\docs\\kit.md): leia quando for mexer naquela área.',
  'Comandos: só "node" (os scripts do motor). Não use git nem npm e não apague nada fora da pasta do projeto que está editando.',
  '',
].join('\n');

const ADAPTADORES = {
  claude: {
    nome: 'Claude Code', curto: 'Claude', empresa: 'Anthropic', comando: 'claude', versao: [['--version']],
    conta: 'conta Claude com assinatura Pro ou Max',
    instalar: 'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex"',
    entrar: 'claude auth login', // Claude Code antigo (sem "auth"): só "claude", que pede para entrar ao abrir (ver comandoEntrar)
    entrarAntigo: 'claude',
    temEntrar: () => temOpcao('claude', [], 'auth'),
    statusConta: ['auth', 'status'], sair: 'auth logout', atualizar: 'claude update', pedeCodigo: true,
    lerConta: (r) => { return /"loggedIn"\s*:\s*true/.test(r.saida) ? true : /"loggedIn"\s*:\s*false/.test(r.saida) ? false : null; },
    modelos: { '': 'Padrão da conta', fable: 'Fable', opus: 'Opus — mais caprichado', sonnet: 'Sonnet — equilíbrio', haiku: 'Haiku — mais rápido, gasta menos' },
    esforcos: { '': 'Padrão do modelo', low: 'Baixo — mais rápido, gasta menos', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo — pensa mais, demora e gasta mais' },
    esforcoOk: () => temOpcao('claude', [], '--effort'),
    // sessao = id da conversa de uma tarefa que parou no meio (limite de uso, programa fechado...): --resume continua nela
    retoma: true,
    args(modo, { modelo, esforco, sessao }) {
      const m = [...(modelo ? ['--model', modelo] : []), ...(esforco && this.esforcoOk() ? ['--effort', esforco] : [])];
      // imagem: escreve a cena na pasta temporária e só pode rodar o desenhista (desenhar.mjs, que ele não pode mudar)
      if (modo === 'imagem') return ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--permission-mode', 'acceptEdits', ...m, '--tools', aspas('Read,Write,Edit,Bash'),
        '--allowedTools', aspas('Bash(node desenhar.mjs)'), '--disallowedTools', aspas('Edit(desenhar.mjs)'), aspas('Write(desenhar.mjs)')];
      return modo === 'agente'
        ? ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', ...m, ...(sessao && /^[\w-]+$/.test(sessao) ? ['--resume', sessao] : []), '--allowedTools', ...FERRAMENTAS_CLAUDE.map(aspas)]
        : ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--tools', '""', '--no-session-persistence', ...m];
    },
    ler(j, s) {
      const ev = [];
      if (j.type === 'system' && j.subtype === 'init') ev.push({ tipo: 'init', modelo: j.model || '', sessao: j.session_id || '' });
      if (j.type === 'stream_event') {
        const x = j.event || {};
        if (x.type === 'content_block_start' && x.content_block?.type === 'thinking') ev.push({ tipo: 'pensando' });
        if (x.type === 'content_block_delta' && x.delta?.type === 'text_delta') { s.viuDelta = true; ev.push({ tipo: 'delta', texto: x.delta.text }); }
      }
      if (j.type === 'assistant' && j.message?.usage && j.message.id && !(s.msgs ||= new Set()).has(j.message.id)) {
        s.msgs.add(j.message.id); const u = j.message.usage;
        ev.push({ tipo: 'tokens', ...tk(u.input_tokens, u.output_tokens, (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0)) });
      }
      if (j.type === 'rate_limit_event' && j.rate_limit_info?.unifiedWindows) {
        const nomes = { five_hour: 'Janela de 5 horas', seven_day: 'Semana', seven_day_opus: 'Semana (Opus)', seven_day_sonnet: 'Semana (Sonnet)' };
        ev.push({ tipo: 'limite', janelas: Object.entries(j.rate_limit_info.unifiedWindows).map(([id, w]) => ({ id, nome: nomes[id] || id,
          usado: Math.max(0, Math.min(1, +w.utilization || 0)), renova: w.resetsAt ? w.resetsAt * 1000 : null, bloqueado: !!w.status && !/^allowed/.test(w.status) })) });
      }
      if (j.type === 'assistant') for (const c of j.message?.content || []) {
        if (c.type === 'text' && c.text.trim() && !s.viuDelta) ev.push({ tipo: 'mensagem', texto: c.text.trim() });
        if (c.type === 'tool_use') ev.push({ tipo: 'ferramenta', nome: c.name, input: c.input || {} });
      }
      if (j.type === 'result') ev.push({ tipo: 'fim', ok: !j.is_error && j.subtype === 'success', texto: j.result || '', custo: j.total_cost_usd ?? null, turnos: j.num_turns ?? null,
        tokens: j.modelUsage ? Object.values(j.modelUsage).reduce((a, m) => somarTk(a, tk(m.inputTokens, m.outputTokens, (m.cacheReadInputTokens || 0) + (m.cacheCreationInputTokens || 0))), tk()) : null,
        negados: (j.permission_denials || []).map((d) => d.tool_name + (d.tool_input?.command ? `: ${d.tool_input.command}` : '')).slice(0, 10) });
      return ev;
    },
  },

  // Codex CLI (OpenAI): codex exec --json, pedido pela entrada ("-"). Agente = sandbox workspace-write (só escreve na pasta do
  // VolktraEditor) com rede liberada para o motor (o navegador do render fala com 127.0.0.1). Lê AGENTS.md, não o CLAUDE.md.
  codex: {
    nome: 'Codex', curto: 'Codex', empresa: 'OpenAI', comando: 'codex', versao: [['--version']],
    conta: 'conta ChatGPT (Plus, Pro, Business...) ou chave da API da OpenAI',
    instalar: 'npm.cmd install -g @openai/codex',
    entrar: 'codex login',
    statusConta: ['login', 'status'], lerConta: (r) => r.ok, // 0 = tem credencial guardada
    sair: 'logout', atualizar: 'npm.cmd install -g @openai/codex@latest', emTeste: true,
    modelos: { '': 'Padrão da conta' },
    modelosDoPrograma: () => listarModelos('codex', ['debug', 'models']),
    esforcos: { '': 'Padrão do modelo', low: 'Baixo — mais rápido, gasta menos', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto' },
    esforcoOk: () => true, // vai como configuração (-c), não como opção
    args(modo, { modelo, esforco, imagens = [] }) {
      return ['exec', '--json', ...imagens.flatMap((n) => ['--image', n]), '--skip-git-repo-check',
        ...(modo === 'agente' ? ['--sandbox', 'workspace-write', '-c', 'sandbox_workspace_write.network_access=true']
          : ['--sandbox', 'read-only', ...(temOpcao('codex', ['exec'], '--ephemeral') ? ['--ephemeral'] : [])]),
        ...(modelo ? ['-m', modelo] : []), ...(esforco ? ['-c', `model_reasoning_effort=${esforco}`] : []), '-'];
    },
    preambulo: true,
    ler(j, s) {
      const ev = [], it = j.item || {};
      if (j.type === 'thread.started') ev.push({ tipo: 'init', modelo: '', conversa: j.thread_id || '' });
      if (j.type === 'item.started' && it.type === 'command_execution') ev.push({ tipo: 'ferramenta', ...normalizarFerramenta('shell', { command: it.command }) });
      if (j.type === 'item.completed') {
        if (it.type === 'agent_message' && String(it.text || '').trim()) ev.push({ tipo: 'mensagem', texto: String(it.text).trim() });
        if (it.type === 'reasoning') ev.push({ tipo: 'pensando' });
        if (it.saved_path || it.savedPath) ev.push({ tipo: 'arquivo', caminho: String(it.saved_path || it.savedPath) }); // imagem criada
        if (it.type === 'file_change') for (const c of it.changes || []) ev.push({ tipo: 'ferramenta', nome: c.kind === 'add' ? 'Write' : 'Edit', input: { file_path: c.path || '' } });
        if (it.type === 'mcp_tool_call') ev.push({ tipo: 'ferramenta', nome: it.tool || 'ferramenta', input: {} });
        if (it.type === 'web_search') ev.push({ tipo: 'ferramenta', nome: 'Pesquisa', input: { command: ' ', description: 'Pesquisando na internet' } });
        if (it.type === 'error' && it.message) ev.push({ tipo: 'erro', texto: it.message });
      }
      if (j.type === 'turn.completed') { s.turnos = (s.turnos || 0) + 1; const u = j.usage || {};
        ev.push({ tipo: 'tokens', ...tk((u.input_tokens || 0) - (u.cached_input_tokens || 0), u.output_tokens, u.cached_input_tokens) }); }
      if (j.type === 'turn.failed') { s.falhou = true; ev.push({ tipo: 'erro', texto: j.error?.message || 'O Codex parou com erro.' }); }
      if (j.type === 'error' && j.message) ev.push({ tipo: 'erro', texto: j.message });
      return ev;
    },
  },

  // Antigravity CLI (Google, comando "agy"): pedido pela entrada em stream-json ({"event":"user",...}), andamento em stream-json.
  // Agente = --dangerously-skip-permissions (no modo sem janela o agy pula toda ação que pediria aprovação e ninguém aprova).
  antigravity: {
    nome: 'Antigravity', curto: 'Antigravity', empresa: 'Google', comando: 'agy', versao: [['--version'], ['help']],
    conta: 'conta Google (plano do Antigravity) ou chave da API do Gemini',
    instalar: 'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://antigravity.google/cli/install.ps1 | iex"',
    entrar: 'agy login',
    statusConta: ['login', '--status'], lerConta: (r) => r.ok, // 0 = conectado, 1 = não
    sair: 'logout', atualizar: 'agy update', entrarComCodigo: 'agy login --no-browser',
    modelos: { '': 'Padrão da conta' },
    modelosDoPrograma: () => listarModelos('antigravity', ['models']),
    esforcos: { '': 'Padrão do modelo', low: 'Baixo — mais rápido, gasta menos', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo — pensa mais, demora e gasta mais' },
    esforcoOk: () => temOpcao('antigravity', [], '--effort'),
    args(modo, { modelo, esforco }) {
      return ['--input-format', 'stream-json', '--output-format', 'stream-json',
        ...(modo === 'agente' ? ['--dangerously-skip-permissions'] : []),
        // imagem: a ferramenta de desenhar já vem liberada; comando de terminal fica proibido
        ...(modo === 'imagem' && temOpcao('antigravity', [], '--settings') ? ['--settings', 'permissoes.json'] : []),
        ...(modelo ? ['--model', modelo] : []), ...(esforco && this.esforcoOk() ? ['--effort', esforco] : [])];
    },
    entrada: (prompt) => JSON.stringify({ event: 'user', message: { content: prompt } }) + '\n',
    respostaJuntaTudo: true, // o "response" do resultado traz o texto da conversa inteira: o resumo é só a última mensagem
    preambulo: true,
    ler(j, s) {
      const ev = [];
      if (j.event === 'init') ev.push({ tipo: 'init', modelo: j.init?.model || '', conversa: j.conversation_id || '' });
      if (j.event === 'step_update') {
        const p = j.step_update || {};
        if (p.step_type === 'agent_response' && p.text_delta) ev.push({ tipo: 'delta', texto: p.text_delta });
        if (p.step_type === 'agent_response' && p.state === 'DONE') ev.push({ tipo: 'soltar' }); // fim desta mensagem
        if (p.state === 'DONE' && p.usage) ev.push({ tipo: 'tokens', ...tk(p.usage.input_tokens, p.usage.output_tokens, p.usage.cache_read_tokens) });
        if (p.step_type === 'tool' && (p.tool_info || p.tool_name)) {
          s.passos = s.passos || new Set();
          if (!s.passos.has(p.step_index)) { s.passos.add(p.step_index); ev.push({ tipo: 'ferramenta', ...normalizarFerramenta(p.tool_info?.name || p.tool_name, p.tool_info?.parameters || {}) }); }
        }
      }
      if (j.event === 'result') {
        const r = j.result || {};
        if (r.error) ev.push({ tipo: 'erro', texto: r.error.message || String(r.error) });
        ev.push({ tipo: 'fim', ok: r.status === 'SUCCESS', texto: r.response || '', custo: null, turnos: r.num_turns ?? null,
          tokens: r.usage ? tk(r.usage.input_tokens, r.usage.output_tokens, r.usage.cache_read_tokens) : null });
      }
      return ev;
    },
  },

  // Gemini CLI (Google): pedido pela entrada + "-p" curto (o -p é somado ao que vem pela entrada), andamento em stream-json.
  // Agente = --approval-mode yolo (sem janela, o "default" recusa todo comando). Lê GEMINI.md, não o CLAUDE.md.
  gemini: {
    nome: 'Gemini CLI', curto: 'Gemini', empresa: 'Google', comando: 'gemini', versao: [['--version']],
    conta: 'conta Google ou chave da API do Gemini',
    instalar: 'npm.cmd install -g @google/gemini-cli',
    entrar: 'gemini', // não tem comando de login: abre e pede para entrar (depois /quit)
    // sem comando de status: login do Google guardado em %USERPROFILE%\.gemini\oauth_creds.json, ou chave da API no ambiente
    lerConta: () => temChaveGemini() || !!process.env.GEMINI_API_KEY || fs.existsSync(path.join(os.homedir(), '.gemini', 'oauth_creds.json')) || null,
    atualizar: 'npm.cmd install -g @google/gemini-cli@latest', porChave: true, emTeste: true,
    modelos: { '': 'Automático (padrão)', pro: 'Pro — mais caprichado', flash: 'Flash — mais rápido', 'flash-lite': 'Flash-Lite — o mais rápido, gasta menos' },
    esforcos: { '': 'Padrão do modelo' },
    esforcoOk: () => false,
    args(modo, { modelo }) {
      return ['--output-format', 'stream-json', '--approval-mode', modo === 'agente' ? 'yolo' : 'default',
        ...(temOpcao('gemini', [], '--skip-trust') ? ['--skip-trust'] : []),
        ...(modelo ? ['-m', modelo] : []), '-p', aspas('Siga o pedido acima.')]; // ASCII: passa pelo cmd do Windows

    },
    preambulo: true,
    ler(j) {
      const ev = [];
      if (j.type === 'init') ev.push({ tipo: 'init', modelo: j.model || '' });
      if (j.type === 'message' && j.role === 'assistant' && j.content) ev.push(j.delta ? { tipo: 'delta', texto: j.content } : { tipo: 'mensagem', texto: String(j.content).trim() });
      if (j.type === 'tool_use') ev.push({ tipo: 'ferramenta', ...normalizarFerramenta(j.tool_name, j.parameters || {}) });
      if (j.type === 'error') ev.push({ tipo: 'erro', texto: j.message || '' });
      if (j.type === 'result') {
        if (j.error) ev.push({ tipo: 'erro', texto: j.error.message || String(j.error) });
        const st = j.stats || {};
        ev.push({ tipo: 'fim', ok: j.status === 'success', texto: '', custo: null, turnos: null,
          tokens: st.input_tokens != null || st.output_tokens != null || st.total_tokens != null
            ? tk(st.input_tokens ?? st.input ?? Math.max(0, (st.total_tokens || 0) - (st.output_tokens || 0)), st.output_tokens ?? st.output, st.cached ?? st.cached_tokens) : null });
      }
      return ev;
    },
  },
};
export const IAS = Object.keys(ADAPTADORES);
export const adaptador = (id) => ADAPTADORES[id] || ADAPTADORES.claude;

/** modelos que o próprio programa lista (codex debug models / agy models). Formato sem garantia: pega o que parece nome de modelo. */
function listarModelos(id, args) {
  const c = cacheModelos.get(id);
  if (c && Date.now() - c.em < 600_000) return c.lista;
  let lista = {};
  if (iaInstalada(id)) {
    const r = rodarCurto(ADAPTADORES[id].comando, args);
    const nomes = new Set(), rotulos = {};
    if (r.ok) {
      try { // JSON: qualquer slug/id/model que pareça nome de modelo
        const andar = (x) => { if (Array.isArray(x)) x.forEach(andar); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (/^(slug|id|model)$/.test(k) && typeof v === 'string' && MODELO_OK.test(v)) nomes.add(v); else andar(v); } };
        andar(JSON.parse(r.stdout));
      } catch { // texto: a 1ª palavra de cada linha é o modelo; o resto, se tiver, é o nome (agy models: "gemini-helium-high<TAB>Gemini Helium (High)")
        for (const l of r.stdout.split(/\r?\n/)) { const [w, ...resto] = l.trim().replace(/^[-*•]\s*/, '').split(/\s+/); if (w && MODELO_OK.test(w) && /\d|-/.test(w)) { nomes.add(w); if (resto.length) rotulos[w] = resto.join(' ').slice(0, 60); } }
      }
    }
    lista = Object.fromEntries([...nomes].slice(0, 40).map((n) => [n, rotulos[n] || n]));
  }
  cacheModelos.set(id, { em: Date.now(), lista });
  return lista;
}
export const modelosDe = (id) => ({ ...adaptador(id).modelos, ...(adaptador(id).modelosDoPrograma?.() || {}) });
export const esforcosDe = (id) => ({ ...adaptador(id).esforcos });

// ---------------------------------------------------------------- a escolha do usuário (IA + modelo + esforço)
const limpar = (d = {}) => {
  const ia = IAS.includes(String(d.ia || '')) ? String(d.ia) : 'claude';
  const m = String(d.modelo ?? ''), e = String(d.esforco ?? '');
  return {
    ia,
    // modelo listado pelo programa só é conferido pelo formato (a lista dele pode ainda não ter carregado)
    modelo: Object.hasOwn(adaptador(ia).modelos, m) || (adaptador(ia).modelosDoPrograma && MODELO_OK.test(m)) ? m : '',
    esforco: Object.hasOwn(adaptador(ia).esforcos, e) ? e : '',
  };
};
let atual = null;
export function escolha() {
  if (!atual) { try { atual = limpar(JSON.parse(fs.readFileSync(ARQ, 'utf8'))); } catch { atual = limpar(); } }
  return { ...atual };
}
export function salvarEscolha(d = {}) {
  const antes = escolha();
  // trocou de IA sem dizer modelo/esforço: volta para o padrão (o modelo de uma não existe na outra)
  const base = d.ia && d.ia !== antes.ia ? { ia: d.ia, modelo: '', esforco: '' } : antes;
  atual = limpar({ ...base, ...d });
  try { fs.mkdirSync(path.dirname(ARQ), { recursive: true }); fs.writeFileSync(ARQ, JSON.stringify(atual, null, 1), 'utf8'); } catch {}
  return escolha();
}
/** IA, modelo e esforço que valem para um pedido: o que veio no pedido (se servir para a IA escolhida) ou, se vazio, a escolha guardada */
export function resolver(modelo = '', esforco = '') {
  const g = escolha();
  // aqui só vale modelo que a IA escolhida conhece (uma tela antiga pode mandar "opus" com o Codex escolhido)
  const m = modelo && Object.hasOwn(modelosDe(g.ia), String(modelo)) ? String(modelo) : g.modelo;
  const e = esforco && Object.hasOwn(esforcosDe(g.ia), String(esforco)) ? String(esforco) : g.esforco;
  return { ia: g.ia, modelo: m, esforco: e };
}
/** nome curto da IA em uso (Claude, Codex, Antigravity, Gemini), para as mensagens da tela */
export const nomeIA = () => adaptador(escolha().ia).curto;
export const nomeModelo = (ia, m) => String(modelosDe(ia)[m] || m || 'Padrão').split(' — ')[0];
export const nomeEsforco = (ia, e) => String(esforcosDe(ia)[e] || 'Padrão do modelo').split(' — ')[0];

/** tudo que a tela precisa para os seletores (GET /api/claude) */
export function infoIA() {
  const g = escolha(), A = adaptador(g.ia), v = versaoIA(g.ia);
  const ias = Object.fromEntries(IAS.map((id) => { const x = ADAPTADORES[id], vi = versaoIA(id);
    return [id, { nome: x.nome, curto: x.curto, empresa: x.empresa, instalado: vi.ok, versao: vi.versao, soDesktop: id === 'claude' && !vi.ok && temClaudeDesktop(), conta: x.conta, instalar: x.instalar, entrar: comandoEntrar(id) }]; }));
  return { ia: g.ia, nome: A.nome, curto: A.curto, instalado: v.ok, versao: v.versao, conectado: v.ok ? conectadoIA(g.ia) : null, entrar: comandoEntrar(g.ia), modelos: modelosDe(g.ia), esforcos: esforcosDe(g.ia),
    esforcoSuportado: v.ok && Object.keys(A.esforcos).length > 1 && A.esforcoOk(), ias, escolha: g };
}

/** erro do programa → frase para o usuário */
export function traduzirErroIA(ia, txt) {
  const A = adaptador(ia), t = String(txt || '');
  // Antigravity grátis: o Google pede para confirmar a conta (telefone/idade) antes de liberar o plano pessoal
  if (/verification is required|verify your account/i.test(t))
    return `O Google pediu para confirmar a sua conta antes de liberar o ${A.nome}. Abra um terminal, digite  ${comandoEntrar(ia)} , abra o link de confirmação que aparecer (ou entre em myaccount.google.com), confirme e rode o comando de novo. Se não der, use outra conta Google pessoal.`;
  if (A.porChave && /auth method|api.?key|\b40[013]\b/i.test(t))
    return `O ${A.nome} não aceitou a chave da API (falta, está errada ou foi apagada no Google). Abra o menu "Assistentes de IA", apague a chave guardada e cole uma nova.`;
  if (/not logged in|\/login|authenticat|unauthori[sz]ed|invalid api key|oauth|sign ?in|login required|\b401\b/i.test(t))
    return `O ${A.nome} não está conectado à sua conta. Abra o menu "Assistentes de IA", clique em "Entrar na conta" e entre com a sua ${A.conta}. Depois tente de novo.`;
  if (/usage limit|rate limit|limit reached|hit your (\w+ )?limit|limit[^\n]{0,40}resets|out of (extra )?usage|credit balance is too low|quota|overloaded|resource.?exhausted|\b429\b/i.test(t))
    return `O limite de uso da sua conta (${A.nome}) acabou por agora, ou o serviço está ocupado. Espere um pouco e tente de novo.`;
  if (/ENOENT|not recognized|não é reconhecido/i.test(t) && ia === 'claude' && temClaudeDesktop())
    return 'Você tem o app Claude neste computador, mas o VolktraEditor usa o Claude Code, que é outro programa (a conta é a mesma). Abra o menu "Assistentes de IA" e clique em "Instalar" no Claude Code.';
  if (/ENOENT|not recognized|não é reconhecido/i.test(t))
    return `Não encontrei o ${A.nome} neste computador. Abra o menu "Assistentes de IA" e clique em "Instalar" (ou use outra IA).`;
  return t.slice(0, 600);
}

// ---------------------------------------------------------------- USO: tokens gastos e quanto sobra da conta (mostrador do menu lateral)
// projetos\uso-ia.json = { dias: { 'AAAA-MM-DD': { <ia>: { tokens, tarefas } } }, limites: { <ia>: { janelas, em } } }
// Quanto sobra da conta, AO VIVO (o mesmo número do app do Claude, contando o que foi gasto fora do VolktraEditor):
// Claude = "claude -p /usage" (o Claude Code responde sozinho, sem chamar o modelo: custo 0, 0 tokens) + o rate_limit_event de cada
// tarefa; Antigravity = agy usage --json. Codex e Gemini CLI não informam (fica só o que o VolktraEditor gastou).
const ARQ_USO = path.join(RAIZ, 'projetos', 'uso-ia.json');
const dia = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lerUso = () => { try { const u = JSON.parse(fs.readFileSync(ARQ_USO, 'utf8')); return { dias: u.dias || {}, limites: u.limites || {} }; } catch { return { dias: {}, limites: {} }; } };
const gravarUso = (u) => {
  const dias = Object.keys(u.dias).sort().slice(-90); // 90 dias bastam
  u.dias = Object.fromEntries(dias.map((d) => [d, u.dias[d]]));
  try { fs.mkdirSync(path.dirname(ARQ_USO), { recursive: true }); fs.writeFileSync(ARQ_USO, JSON.stringify(u)); } catch {}
};
function registrarUso(ia, t) {
  if (!t?.total) return;
  const u = lerUso(), d = (u.dias[dia()] ||= {}), x = (d[ia] ||= { tokens: 0, tarefas: 0 });
  x.tokens += t.total; x.tarefas += 1;
  gravarUso(u);
}
function guardarLimites(ia, janelas) {
  if (!Array.isArray(janelas) || !janelas.length) return;
  const u = lerUso(); u.limites[ia] = { janelas, em: Date.now() }; gravarUso(u);
  cacheCota.set(ia, { em: Date.now(), v: { janelas, em: Date.now(), agora: true } });
}
// Quanto sobra da conta a qualquer hora, sem gastar nada. Cache de 2 min; uma busca por vez para cada IA.
const cacheCota = new Map(), buscando = new Map();
function contaAgora(ia) {
  if (!['claude', 'antigravity'].includes(ia) || !iaInstalada(ia)) return Promise.resolve(null);
  const c = cacheCota.get(ia); if (c && Date.now() - c.em < 120_000) return Promise.resolve(c.v);
  if (!buscando.has(ia)) buscando.set(ia, (ia === 'claude' ? usoClaudeAgora() : Promise.resolve(usoAntigravityAgora())).then((janelas) => {
    let v = null;
    if (janelas?.length) { guardarLimites(ia, janelas); v = cacheCota.get(ia).v; }
    else cacheCota.set(ia, { em: Date.now(), v: null });
    return v;
  }).catch(() => null).finally(() => buscando.delete(ia)));
  return buscando.get(ia);
}
function usoAntigravityAgora() {
  const r = rodarCurto('agy', ['usage', '--json']);
  try {
    const grupos = JSON.parse(r.stdout).command?.data?.groups || [];
    return grupos.flatMap((g) => (g.buckets || []).map((b) => ({ id: `${g.name}|${b.id}`,
      nome: `${b.window === 'weekly' ? 'Semana' : b.window === 'daily' ? 'Hoje' : b.name}${grupos.length > 1 ? ` (${g.name})` : ''}`,
      usado: Math.max(0, Math.min(1, 1 - (+b.remaining_fraction || 0))), renova: b.reset_time ? Date.parse(b.reset_time) : null })));
  } catch { return null; }
}
// Claude: "claude -p /usage". Só segue se o Claude Code tiver o comando /usage (lista slash_commands do init); se não tiver, para
// antes de o texto ir para o modelo (Claude Code antigo trataria "/usage" como pergunta e gastaria cota).
function usoClaudeAgora() {
  return new Promise((ok) => {
    let proc, resto = '', feito = false;
    const fim = (v) => { if (feito) return; feito = true; clearTimeout(limite); if (proc && proc.exitCode === null) pararIA(proc); ok(v); };
    try {
      proc = spawn('claude', ['-p', '/usage', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--model', 'haiku', '--tools', '""'],
        { cwd: os.tmpdir(), shell: true, windowsHide: true, detached: process.platform !== 'win32', env: { ...process.env } });
    } catch { return ok(null); }
    const limite = setTimeout(() => fim(null), 20_000);
    proc.stdin.on('error', () => {}); proc.stdin.end();
    proc.stdout.on('data', (b) => {
      resto += b.toString('utf8');
      const linhas = resto.split('\n'); resto = linhas.pop();
      for (const l of linhas) {
        let j; try { j = JSON.parse(l); } catch { continue; }
        if (j.type === 'system' && j.subtype === 'init' && Array.isArray(j.slash_commands) && !j.slash_commands.includes('usage')) return fim(null);
        if (j.type === 'result') return fim(lerUsoClaude(j.result));
      }
    });
    proc.on('error', () => fim(null));
    proc.on('close', () => fim(null));
  });
}
const MESES = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/** "Dec 20, 11:40am" · "Dec 20, 5pm" · "11:40am" (hoje) → ms, na hora deste computador (o /usage escreve no fuso do usuário) */
function horaDoTexto(txt) {
  const m = String(txt).match(/^(?:([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i);
  if (!m || (m[1] && !(m[1].toLowerCase() in MESES))) return null;
  let h = +m[3]; const ap = m[5]?.[0].toLowerCase(); if (ap) h = (h % 12) + (ap === 'p' ? 12 : 0);
  const agora = new Date();
  const d = m[1] ? new Date(agora.getFullYear(), MESES[m[1].toLowerCase()], +m[2], h, +(m[4] || 0)) : new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), h, +(m[4] || 0));
  if (m[1] && d.getTime() < agora.getTime() - 180 * 86_400_000) d.setFullYear(d.getFullYear() + 1); // em dezembro, renova em janeiro
  if (!m[1] && d.getTime() < agora.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** texto do "claude -p /usage" → janelas no formato do mostrador ("Current session: 20% used · ... · resets Dec 20, 11:40am (Fuso)") */
export function lerUsoClaude(texto) {
  const janelas = [];
  for (const l of String(texto || '').split(/\r?\n/)) {
    const m = l.match(/^\s*Current (session|week)(?:\s*\(([^)]+)\))?:\s*(\d+(?:[.,]\d+)?)%\s*used(?:.*?resets\s+(.+?))?\s*(?:\([^)]*\))?\s*$/i);
    if (!m) continue;
    const sessao = /session/i.test(m[1]), escopo = (m[2] || '').trim(), todos = !escopo || /all models/i.test(escopo), pct = +m[3].replace(',', '.');
    janelas.push({ id: sessao ? 'five_hour' : todos ? 'seven_day' : `seven_day_${escopo.toLowerCase().replace(/\W+/g, '_')}`,
      nome: sessao ? 'Janela de 5 horas' : todos ? 'Semana' : `Semana (${escopo.replace(/\s*only$/i, '')})`,
      usado: Math.max(0, Math.min(1, pct / 100)), renova: m[4] ? horaDoTexto(m[4]) : null, bloqueado: pct >= 100 });
  }
  return janelas;
}
/** para o mostrador: quanto sobra da conta (se a IA informa) + tokens que o VolktraEditor gastou hoje e nos últimos 7 dias */
export async function usoIA(ia = escolha().ia) {
  const u = lerUso(), hoje = dia(), semana = new Set(Array.from({ length: 7 }, (_, i) => dia(Date.now() - i * 86_400_000)));
  const somar = (filtro) => Object.entries(u.dias).filter(([d]) => filtro(d)).reduce((a, [, x]) => ({ tokens: a.tokens + (x[ia]?.tokens || 0), tarefas: a.tarefas + (x[ia]?.tarefas || 0) }), { tokens: 0, tarefas: 0 });
  let conta = (await contaAgora(ia)) || (u.limites[ia] ? { ...u.limites[ia], agora: false } : null);
  // janela que já renovou desde a medição: o número velho não vale mais
  if (conta) conta = { ...conta, janelas: conta.janelas.map((j) => (j.renova && j.renova < Date.now() ? { ...j, usado: null, renovou: true } : j)) };
  return { ia, nome: adaptador(ia).nome, conta, informa: ia === 'claude' || ia === 'antigravity', hoje: somar((d) => d === hoje), semana: somar((d) => semana.has(d)) };
}

// ---------------------------------------------------------------- rodar
/**
 * Chama a IA. modo 'agente' (pasta principal: lê/escreve arquivos e roda o motor) ou 'pergunta' (só texto, sem ferramentas).
 * aoEvento recebe os eventos normalizados (ver o topo). Mensagens que chegam em pedaços ('delta') também saem inteiras
 * como 'mensagem' (com deDeltas: true) antes de cada ferramenta e no fim.
 */
export function rodarIA({ ia, modo = 'pergunta', prompt, cwd, modelo = '', esforco = '', sessao = '', imagens = [], aoEvento = () => {} }) {
  const A = adaptador(ia);
  const texto = (A.preambulo && modo === 'agente' && !sessao ? PREAMBULO_OUTRAS(A.nome) : '') + prompt;
  const proc = spawn(A.comando, A.args(modo, { modelo, esforco, imagens, sessao: A.retoma ? sessao : '' }), { cwd, shell: true, windowsHide: true, env: ambiente(ia, modo) });
  const s = {};
  let resto = '', stderr = '', buffer = '', ultimo = '', final = null, tokens = tk();
  const erros = [];
  const soltar = () => { const t = buffer.trim(); buffer = ''; if (t) { ultimo = t; aoEvento({ tipo: 'mensagem', texto: t, deDeltas: true }); } };
  const tratar = (ev) => {
    if (ev.tipo === 'delta') { buffer += ev.texto; aoEvento(ev); return; }
    if (ev.tipo === 'mensagem') { buffer = ''; ultimo = ev.texto; aoEvento(ev); return; }
    if (ev.tipo === 'ferramenta') { soltar(); aoEvento(ev); return; }
    if (ev.tipo === 'erro') { if (ev.texto) erros.push(ev.texto); aoEvento(ev); return; }
    if (ev.tipo === 'soltar') { soltar(); return; }
    if (ev.tipo === 'fim') { soltar(); final = ev; return; }
    if (ev.tipo === 'tokens') { tokens = somarTk(tokens, ev); aoEvento({ tipo: 'tokens', ...tokens }); return; }
    if (ev.tipo === 'limite') {
      guardarLimites(ia, ev.janelas);
      const trava = ev.janelas.filter((j) => j.bloqueado); s.limite = trava.length ? { renova: Math.max(...trava.map((j) => j.renova || 0)) || null } : null;
      aoEvento(ev); return;
    }
    if (ev.tipo === 'init' && ev.sessao) s.sessao = ev.sessao;
    aoEvento(ev);
  };
  proc.stdout.on('data', (b) => {
    resto += b.toString('utf8');
    const linhas = resto.split('\n'); resto = linhas.pop();
    for (const l of linhas) { let j; try { j = JSON.parse(l); } catch { continue; } for (const ev of A.ler(j, s)) tratar(ev); }
  });
  proc.stderr.on('data', (b) => { stderr += b.toString('utf8'); if (stderr.length > 20000) stderr = stderr.slice(-20000); });
  proc.stdin.on('error', () => {});
  proc.stdin.end(texto && A.entrada ? A.entrada(texto) : texto);
  const fim = new Promise((ok) => {
    let feito = false;
    const acabar = (codigo, extra = '') => {
      if (feito) return; feito = true;
      if (resto.trim()) { try { for (const ev of A.ler(JSON.parse(resto), s)) tratar(ev); } catch {} }
      soltar();
      const okFinal = codigo === 0 && !s.falhou && (final ? final.ok !== false : true);
      // links markdown para arquivos ([x](file:///...)) viram só o nome: a tela mostra texto simples
      const limpo = (x) => String(x || '').replace(/\[([^\]]+)\]\(file:\/\/\/[^)]*\)/g, '$1').trim();
      // tokens: o total que a IA manda no fim vale mais que a soma ao vivo (que pode não ter tudo)
      const totalTk = final?.tokens?.total ? final.tokens : tokens;
      registrarUso(ia, totalTk);
      ok({ codigo, ok: okFinal, texto: limpo(A.respostaJuntaTudo ? (ultimo || final?.texto) : (final?.texto || ultimo)), custo: final?.custo ?? null, turnos: final?.turnos ?? s.turnos ?? null,
        tokens: totalTk.total ? totalTk : null, negados: final?.negados || [], erros, stderr: (stderr + extra).trim(),
        sessao: s.sessao || null, limite: s.limite || null });
    };
    proc.on('close', (codigo) => acabar(codigo));
    proc.on('error', (err) => acabar(-1, '\n' + err.message));
  });
  return { proc, fim };
}

/** mata a IA e tudo que ela abriu (ffmpeg, navegador...) */
export function pararIA(proc) {
  if (!proc?.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
  else proc.kill('SIGTERM');
}
