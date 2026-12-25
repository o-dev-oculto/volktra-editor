// VolktraEditor — tela "Assistentes de IA" (rotas /api/ias*): instalar, atualizar, entrar na conta, sair e testar cada IA sem terminal.
// Uma tarefa por IA de cada vez; a tela pergunta o andamento em GET /api/ias. Os comandos são fixos (interface\ias.mjs): nada do que
// vem da tela entra numa linha de comando. O código de login vai pela entrada do programa da IA e nunca é registrado.
// Login: o programa da IA roda escondido, abre a página oficial no navegador do usuário e recebe a resposta sozinho; aqui só se
// pergunta de tempos em tempos se já conectou. Gemini CLI não tem login assim: usa uma chave da API, guardada no cofre do Windows.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { IAS, adaptador, conferirIA, esquecerIA, somarPastasIA, escolha, pararIA, rodarIA, traduzirErroIA, usarChaveGemini, temChaveGemini, temClaudeDesktop } from './ias.mjs';
import { criarCofre } from './youtube/cofre.mjs';
import { PASTA_APP } from './janela.mjs';

// instalador oficial (script) e o mesmo programa no winget, para quando o antivírus barra o script
const OFICIAL = {
  claude: { script: 'https://claude.ai/install.ps1', winget: 'Anthropic.ClaudeCode' },
  antigravity: { script: 'https://antigravity.google/cli/install.ps1', winget: 'Google.AntigravityCLI' },
};
const PLANO = {
  claude: 'Precisa do plano Claude Pro ou Max.',
  codex: 'Precisa de um plano do ChatGPT (Plus, Pro ou Business).',
  antigravity: 'Tem plano grátis com limite semanal: basta uma conta Google pessoal.',
  gemini: 'Usa uma chave da API do Gemini, criada de graça no Google AI Studio (poucos pedidos por dia).',
};
const limparTexto = (t) => String(t).replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

export function criarContasIA({ lerCorpo, json, sessaoOk, trabalhoRodando, log = console.log }) {
  const tarefas = new Map(); // ia → { tipo, estado: 'rodando'|'ok'|'erro', texto, linha, url, pedeCodigo, inicio, proc }
  const situacao = new Map(); // ia → { instalado, versao, conectado }
  let conferindo = null;

  // ---------------------------------------------------------------- chave do Gemini (cofre do Windows)
  const pastaCofre = path.join(PASTA_APP, 'ias'), arqCofre = path.join(pastaCofre, 'cofre.dat');
  const cofre = criarCofre({ arquivo: arqCofre, area: 'Assistentes de IA', entropia: 'VolktraEditor-IAs-v1' });
  const pronto = (async () => {
    if (!fs.existsSync(arqCofre)) return;
    try { usarChaveGemini(await cofre.ler('gemini')); } catch (e) { log(`[ias] ${e.message}`); }
  })();

  // ---------------------------------------------------------------- situação de cada uma
  function conferirTodas() {
    return (conferindo ||= pronto.then(() => Promise.all(IAS.map(async (id) => situacao.set(id, await conferirIA(id))))).finally(() => { conferindo = null; }));
  }
  const publica = ({ proc, ...t } = {}) => (t.tipo ? t : null);
  function estado() {
    const atual = escolha().ia;
    return { escolhida: atual, conferindo: !!conferindo, ias: IAS.map((id) => {
      const A = adaptador(id), s = situacao.get(id) || {};
      return { id, nome: A.nome, empresa: A.empresa, conta: A.conta, plano: PLANO[id], emTeste: !!A.emTeste, porChave: !!A.porChave, temChave: id === 'gemini' && temChaveGemini(),
        podeSair: !!A.sair, temCodigo: !!A.entrarComCodigo, instalado: !!s.instalado, soDesktop: id === 'claude' && !s.instalado && temClaudeDesktop(), versao: s.versao || '', conectado: s.conectado ?? null, escolhida: id === atual, tarefa: publica(tarefas.get(id)) };
    }) };
  }
  async function reconferir(id) { somarPastasIA(); esquecerIA(id); const s = await conferirIA(id); situacao.set(id, s); return s; }

  // ---------------------------------------------------------------- rodar um programa mostrando a última linha
  function rodar(t, cmd, args = [], { limite = 15 * 60_000 } = {}) {
    return new Promise((ok) => {
      const p = spawn(cmd, args, { cwd: os.tmpdir(), shell: !args.length, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      t.proc = p;
      let fim = ''; const timer = setTimeout(() => pararIA(p), limite);
      const ler = (b) => { const l = limparTexto(b).split(/[\r\n]+/).map((x) => x.trim()).filter(Boolean); if (l.length) { t.linha = l.at(-1).slice(0, 160); fim = (fim + '\n' + l.join('\n')).slice(-3000); } };
      for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', ler); }
      p.on('error', (e) => { clearTimeout(timer); ok({ codigo: -1, fim: e.message }); });
      p.on('close', (codigo) => { clearTimeout(timer); ok({ codigo, fim: fim.trim() }); });
    });
  }
  /** começa uma tarefa; fazer(t) devolve o texto de sucesso ou lança o erro */
  function comecar(id, tipo, texto, fazer) {
    if (tarefas.get(id)?.estado === 'rodando') throw new Error(`Espere: o ${adaptador(id).nome} já está ocupado.`);
    const t = { tipo, estado: 'rodando', texto, linha: '', inicio: Date.now() };
    tarefas.set(id, t);
    fazer(t).then((r) => { if (t.estado === 'rodando') Object.assign(t, { estado: 'ok', texto: r }); },
      (e) => { if (t.estado === 'rodando') { Object.assign(t, { estado: 'erro', texto: e.message }); log(`[ias] ${tipo} ${id}: ${e.message}`); } })
      .finally(() => { t.linha = ''; t.url = null; t.pedeCodigo = false; t.proc = null; });
  }

  const instalada = (A) => (A.porChave ? 'Instalado. Agora cole a chave da API.' : 'Instalado. Agora entre na sua conta.');
  async function instalar(id, t) {
    const A = adaptador(id), O = OFICIAL[id];
    if (!O) {
      const r = await rodar(t, `${A.instalar} --no-audit --no-fund --loglevel=error`);
      if ((await reconferir(id)).instalado) return instalada(A);
      throw new Error(`Não consegui instalar o ${A.nome}. Confira a internet e tente de novo.${r.fim ? ` (${r.fim.split('\n').at(-1).slice(0, 160)})` : ''}`);
    }
    // baixa para um arquivo e só depois roda: baixar e rodar numa linha só é barrado por alguns antivírus
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'VolktraEditor-ia-'));
    try {
      const arq = path.join(pasta, 'instalar-ia.ps1');
      t.texto = 'Baixando o instalador oficial…';
      const r = await fetch(O.script, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
      if (r?.ok) { fs.writeFileSync(arq, Buffer.from(await r.arrayBuffer())); t.texto = 'Instalando…'; await rodar(t, 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', arq]); }
    } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
    if (t.estado !== 'rodando') return '';
    if ((await reconferir(id)).instalado) return instalada(A);
    t.texto = 'Não deu por esse caminho. Tentando pelo instalador de programas do Windows (winget)…';
    await rodar(t, 'winget', ['install', '-e', '--id', O.winget, '--source', 'winget', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity']);
    if ((await reconferir(id)).instalado) return instalada(A);
    throw new Error(`O ${A.nome} não foi instalado. Confira a internet. Se o antivírus bloqueou, veja em Segurança do Windows › Histórico de proteção e tente de novo (não precisa desligar a proteção).`);
  }

  async function entrar(id, t, comCodigo) {
    const A = adaptador(id);
    const p = spawn(comCodigo ? A.entrarComCodigo : A.entrar, { cwd: os.tmpdir(), shell: true, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    t.proc = p; p.stdin.on('error', () => {});
    let saida = '', acabou = false;
    const ler = (b) => {
      saida = (saida + limparTexto(b)).slice(-8000);
      const u = saida.match(/https:\/\/\S+(?=\s)/)?.[0]; // só depois do endereço inteiro (termina em espaço ou linha)
      if (u && !t.url) { t.url = u; t.texto = comCodigo ? 'Abra a página, entre na conta e cole aqui o código que ela mostrar.' : 'A página de login abriu no seu navegador. Entre na conta e autorize: aqui atualiza sozinho.'; t.pedeCodigo = !!(A.pedeCodigo || comCodigo); }
    };
    for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', ler); }
    p.on('error', () => { acabou = true; }); p.on('close', () => { acabou = true; });
    const limite = Date.now() + 10 * 60_000;
    try {
      while (t.estado === 'rodando' && Date.now() < limite) {
        for (let i = 0; i < 6 && !acabou; i++) await new Promise((ok) => setTimeout(ok, 500));
        const s = await conferirIA(id, { soConta: true });
        if (s.conectado) { esquecerIA(id); situacao.set(id, await conferirIA(id)); return 'Conta conectada. Pode usar!'; }
        if (acabou) throw new Error(/verification is required|verify your account/i.test(saida) ? traduzirErroIA(id, saida)
          : `O login do ${A.nome} terminou sem conectar. ${t.codigoEnviado ? 'O código pode estar errado ou vencido. ' : ''}Tente de novo.`);
      }
    } finally { if (!acabou) pararIA(p); }
    if (t.estado === 'rodando') throw new Error('Passaram 10 minutos sem terminar o login. Tente de novo.');
    return '';
  }

  async function testar(id, t) {
    const r = rodarIA({ ia: id, modo: 'pergunta', prompt: 'Responda somente com a palavra: pronto', cwd: os.tmpdir(), modelo: id === 'claude' ? 'haiku' : '' });
    t.proc = r.proc;
    const timer = setTimeout(() => pararIA(r.proc), 120_000);
    const f = await r.fim; clearTimeout(timer);
    if (f.ok && f.texto) return `Respondeu em ${Math.max(1, Math.round((Date.now() - t.inicio) / 1000))} s. Está funcionando!`;
    throw new Error(traduzirErroIA(id, [...f.erros, f.stderr, f.texto].filter(Boolean).join('\n')) || 'Não respondeu. Tente de novo em alguns minutos.');
  }

  function parar(t) { t.estado = 'erro'; t.texto = 'Cancelado.'; t.url = null; t.pedeCodigo = false; if (t.proc) pararIA(t.proc); }
  process.on('exit', () => { for (const t of tarefas.values()) if (t.estado === 'rodando' && t.proc) pararIA(t.proc); });

  async function tratar(req, res, url) {
    const rota = url.pathname;
    if (rota !== '/api/ias' && !rota.startsWith('/api/ias/')) return false;
    if (rota === '/api/ias' && req.method === 'GET') {
      // ?conferir = a tela abriu: pergunta de novo a cada programa (a 1ª vez espera a resposta)
      if (!situacao.size) await conferirTodas(); else if (url.searchParams.has('conferir')) conferirTodas().catch(() => {});
      json(res, 200, estado()); return true;
    }
    if (req.method !== 'POST' || !sessaoOk(req)) { json(res, 403, { erro: 'Acesso negado.' }); return true; }
    try {
      const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}'), id = String(d.ia || '');
      if (!IAS.includes(id)) throw new Error('IA desconhecida.');
      const A = adaptador(id), acao = rota.slice('/api/ias/'.length), t = tarefas.get(id);
      const livre = () => { const o = trabalhoRodando(); if (o) throw new Error(`Agora não dá: ${o}. Espere terminar e tente de novo.`); };
      if (acao === 'instalar') comecar(id, 'instalar', 'Instalando…', (x) => instalar(id, x));
      else if (acao === 'atualizar') {
        livre();
        comecar(id, 'atualizar', 'Procurando versão nova…', async (x) => {
          const antes = situacao.get(id)?.versao, r = await rodar(x, A.atualizar), s = await reconferir(id);
          if (r.codigo !== 0) throw new Error(`Não consegui atualizar o ${A.nome}. Tente de novo mais tarde.`);
          return s.versao !== antes ? `Atualizado para a versão ${s.versao}.` : 'Já está na versão mais nova.';
        });
      } else if (acao === 'entrar') {
        if (A.porChave) throw new Error(`O ${A.nome} usa a chave da API.`);
        if (d.codigo && !A.entrarComCodigo) throw new Error('Essa IA não entra por código.');
        comecar(id, 'entrar', 'Abrindo a página de login…', (x) => entrar(id, x, !!d.codigo));
      } else if (acao === 'codigo') {
        const c = String(d.codigo || '').trim();
        if (!c || c.length > 4000 || /[\r\n\x00-\x1f]/.test(c)) throw new Error('Cole o código que apareceu na página.');
        if (t?.estado !== 'rodando' || !t.pedeCodigo || !t.proc) throw new Error('O login não está esperando um código. Clique em "Entrar na conta" de novo.');
        t.codigoEnviado = true; t.texto = 'Conferindo o código…'; t.proc.stdin.write(c + '\n');
      } else if (acao === 'cancelar') { if (t?.estado === 'rodando') parar(t); }
      else if (acao === 'sair') {
        livre();
        if (d.confirmado !== true) throw new Error('Confirme a saída da conta.');
        if (id === 'gemini') { if (fs.existsSync(arqCofre)) await cofre.apagar('gemini'); usarChaveGemini(''); await reconferir(id); tarefas.delete(id); }
        else comecar(id, 'sair', 'Saindo da conta…', async (x) => { const r = await rodar(x, `${A.comando} ${A.sair}`, [], { limite: 60_000 }); const s = await reconferir(id); if (s.conectado) throw new Error(`Não consegui sair da conta. ${r.fim.slice(-160)}`); return 'Você saiu da conta.'; });
      } else if (acao === 'chave') {
        const c = String(d.chave || '').trim();
        if (id !== 'gemini') throw new Error('Só o Gemini CLI usa chave.');
        if (!/^[\w.-]{20,200}$/.test(c)) throw new Error('Essa chave não parece certa. Copie de novo no Google AI Studio.');
        fs.mkdirSync(pastaCofre, { recursive: true }); await cofre.gravar('gemini', c); usarChaveGemini(c); await reconferir(id);
        tarefas.set(id, { tipo: 'chave', estado: 'ok', texto: 'Chave guardada. Clique em "Testar" para conferir.', inicio: Date.now() });
      } else if (acao === 'testar') comecar(id, 'testar', 'Fazendo uma pergunta curta…', (x) => testar(id, x));
      else { json(res, 404, { erro: 'Rota não encontrada.' }); return true; }
      json(res, 200, estado());
    } catch (e) { json(res, 400, { erro: e.message }); }
    return true;
  }
  // instalar/atualizar no meio: a janela pode fechar, mas o programa espera terminar
  return { tratar, ocupado: () => [...tarefas.values()].some((t) => t.estado === 'rodando' && ['instalar', 'atualizar'].includes(t.tipo)) };
}
