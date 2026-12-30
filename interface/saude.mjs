// VolktraEditor — tela "Saúde do programa" (rotas /api/saude*), o botão "Consertar" e as boas-vindas da primeira abertura.
//   GET  /api/saude                   o que está certo e o que falta (?conferir = mede de novo; senão usa o último resultado)
//   POST /api/saude/corrigir { id }   conserta uma coisa com o programa aberto: 'fontes', 'modelos', 'atalho'
//   POST /api/saude/consertar         fecha o programa e conserta tudo (motor\oficina.mjs --fazer consertar)
//   POST /api/saude/reabrir           fecha e abre de novo, sem mexer em nada (o kit instalado com o programa aberto entra nos menus)
//   GET  /api/saude/relatorio         texto para o suporte, sem nome de usuário, e-mail, chave nem token
//   GET/POST /api/boas-vindas         primeira abertura: falta mostrar? / já mostrou
// GET /api/oficina = "o programa está aberto" (com o programa fechado, quem responde essa rota é a oficina).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ffmpeg, temWhisper, baixarModelo, ARQUIVOS_WHISPER } from '../motor/dependencias.mjs';
import { faltamBibliotecas } from '../motor/bibliotecas.mjs';
import { versaoDe } from '../motor/atualizar.mjs';
import { acharNavegador, garantirIcone, criarAtalho, PASTA_APP } from './janela.mjs';

const MODELOS = [['Xenova/whisper-small', 250e6], ['Xenova/whisper-base', 80e6]]; // tamanho aproximado: só para a barra
const FONTES_WIN = [['ariblk.ttf', 'Arial Black', true], ['impact.ttf', 'Impact', false]];
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const roda = (cmd, args, limite = 20_000) => new Promise((ok) => {
  let p; try { p = spawn(cmd, args, { windowsHide: true, stdio: 'ignore' }); } catch { return ok(false); }
  const t = setTimeout(() => p.kill(), limite);
  p.on('error', () => { clearTimeout(t); ok(false); }); p.on('close', (c) => { clearTimeout(t); ok(c === 0); });
});

/** fecha este servidor e deixa a oficina trabalhar (o andamento aparece na mesma janela) */
export function chamarOficina(RAIZ, fazer) {
  const p = spawn(process.execPath, [path.join(RAIZ, 'motor', 'oficina.mjs'), '--fazer', fazer, '--esperar', String(process.pid)], { cwd: RAIZ, detached: true, stdio: 'ignore', windowsHide: true });
  p.unref();
  setTimeout(() => process.exit(0), 800);
}

export function limparRelatorio(texto) {
  let t = String(texto);
  const casa = os.homedir(), usuario = path.basename(casa);
  for (const c of [casa, casa.replace(/\\/g, '/'), casa.replace(/\\/g, '\\\\')]) t = t.split(c).join('<pasta do usuário>');
  if (usuario.length > 2) t = t.replace(new RegExp(`(?<![\\w])${usuario.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'gi'), '<usuário>');
  return t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<e-mail>')
    .replace(/https?:\/\/[^\s"'<>]*\?[^\s"'<>]*/g, (u) => u.split('?')[0] + '?…')
    .replace(/\b(AIza|sk-|ya29\.|ghp_|GOCSPX-)[\w.-]+/g, '<chave>')
    .replace(/((?:token|secret|senha|password|key|chave)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1<oculto>')
    .replace(/\b(video|voz|estilo)-[a-z0-9-]{2,}/gi, '$1-…'); // nome de projeto diz o assunto do vídeo
}

export function criarSaude({ RAIZ, PROJETOS, lerCorpo, json, sessaoOk, trabalhoRodando, log = console.log }) {
  const desde = Date.now();
  let itens = null, medindo = null, codificador = null;
  const correcoes = new Map(); // id → { estado, texto, pct }

  async function medir() {
    const l = [];
    const por = (id, nome, estado, texto, acao = null) => l.push({ id, nome, estado, texto, acao });
    const [maior, menor] = process.versions.node.split('.').map(Number);
    const novo = maior > 22 || (maior === 22 && menor >= 13);
    por('node', 'Node.js', maior < 20 ? 'erro' : novo ? 'ok' : 'aviso', novo ? `Versão ${process.versions.node}` : `Versão ${process.versions.node}: ${maior < 20 ? 'antiga demais' : 'a área YouTube precisa da 22.13 ou mais nova'}. Baixe a LTS em nodejs.org.`);
    const faltam = faltamBibliotecas(RAIZ);
    por('bibliotecas', 'Bibliotecas do programa', faltam.length ? 'erro' : 'ok', faltam.length ? `Falta ou está na versão errada: ${faltam.join(', ')}.` : 'Todas instaladas', faltam.length ? 'consertar' : null);
    let ff = null; try { ff = ffmpeg(); } catch {}
    const abre = ff && await roda(ff, ['-version']);
    por('ffmpeg', 'ffmpeg (monta os vídeos)', abre ? 'ok' : 'erro', abre ? 'Funcionando' : 'Não abriu: os vídeos não podem ser gerados.', abre ? null : 'consertar');
    if (abre && codificador === null) {
      const placas = [['h264_nvenc', 'NVIDIA'], ['h264_qsv', 'Intel'], ['h264_amf', 'AMD']];
      codificador = '';
      for (const [c, nome] of placas) if (await roda(ff, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=0.2:r=30', '-c:v', c, '-f', 'null', '-'])) { codificador = nome; break; }
    }
    if (abre) por('placa', 'Placa de vídeo', codificador ? 'ok' : 'aviso', codificador ? `Os vídeos são gravados pela placa ${codificador}` : 'Nenhuma compatível: os vídeos saem pelo processador. Funciona, só é mais lento.');
    const nav = acharNavegador();
    por('navegador', 'Edge ou Chrome', nav ? 'ok' : 'erro', nav ? (/msedge/i.test(nav) ? 'Microsoft Edge' : 'Google Chrome') : 'Não encontrei. Instale um dos dois: ele desenha os vídeos animados e tutoriais.');
    const semFonte = FONTES_WIN.filter(([a]) => !fs.existsSync(path.join(RAIZ, 'fontes', a)));
    por('fontes', 'Fontes da legenda', semFonte.some((f) => f[2]) ? 'erro' : semFonte.length ? 'aviso' : 'ok', semFonte.length ? `Falta: ${semFonte.map((f) => f[1]).join(', ')}.` : 'Arial Black e Impact prontas', semFonte.length ? 'corrigir' : null);
    const semModelo = MODELOS.filter(([m]) => !temWhisper(m));
    por('modelos', 'Reconhecimento de fala', semModelo.length ? 'aviso' : 'ok', semModelo.length ? `Falta baixar ${semModelo.length === 2 ? 'os modelos' : 'um modelo'} (~${Math.round(semModelo.reduce((a, m) => a + m[1], 0) / 1e6)} MB). Sem ele não tem legenda automática.` : 'Modelos baixados', semModelo.length ? 'corrigir' : null);
    try {
      const d = await fs.promises.statfs(PROJETOS), gb = d.bavail * d.bsize / 1e9;
      por('disco', 'Espaço no disco', gb < 2 ? 'erro' : gb < 10 ? 'aviso' : 'ok', `${gb.toFixed(gb < 10 ? 1 : 0).replace('.', ',')} GB livres${gb < 10 ? '. Use "Limpar arquivos temporários" em Meus vídeos.' : ''}`);
    } catch {}
    itens = l;
    return l;
  }
  const conferir = () => (medindo ||= medir().finally(() => { medindo = null; }));

  function corrigir(id) {
    if (correcoes.get(id)?.estado === 'rodando') return;
    const c = { estado: 'rodando', texto: 'Corrigindo…', pct: null }; correcoes.set(id, c);
    (async () => {
      if (id === 'fontes') {
        for (const [a, nome, precisa] of FONTES_WIN) {
          const destino = path.join(RAIZ, 'fontes', a), origem = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', a);
          if (fs.existsSync(destino)) continue;
          if (fs.existsSync(origem)) fs.copyFileSync(origem, destino); else if (precisa) throw new Error(`A fonte ${nome} não está neste Windows.`);
        }
      } else if (id === 'modelos') {
        const total = MODELOS.reduce((a, m) => a + m[1], 0);
        let antes = 0;
        for (const [m, tam] of MODELOS) {
          await baixarModelo(m, ARQUIVOS_WHISPER, () => {}, (feito) => { c.pct = Math.min(99, Math.round(100 * (antes + Math.min(feito, tam)) / total)); c.texto = `Baixando… ${c.pct}%`; });
          antes += tam;
        }
      } else if (id === 'atalho') {
        const icone = garantirIcone({ RAIZ, ffmpeg: ffmpeg() });
        if (!criarAtalho({ RAIZ, ico: icone?.ico })) throw new Error('Não consegui criar o atalho.');
      }
      await conferir();
      Object.assign(c, { estado: 'ok', texto: id === 'atalho' ? 'Atalho criado na Área de Trabalho.' : 'Corrigido.', pct: 100 });
    })().catch((e) => { Object.assign(c, { estado: 'erro', texto: e.message }); log(`[saúde] ${id}: ${e.message}`); });
  }

  async function relatorio() {
    const l = await conferir();
    const fim = (arq, n, filtro) => { try { return fs.readFileSync(arq, 'utf8').split(/\r?\n/).filter((x) => x.trim() && !/DeprecationWarning|trace-deprecation/.test(x) && (!filtro || filtro.test(x))).slice(-n).join('\n') || '(nada)'; } catch { return '(nada)'; } };
    return limparRelatorio([
      `VolktraEditor ${versaoDe(RAIZ)} · ${os.type()} ${os.release()} · Node ${process.versions.node} · ${Math.round(os.totalmem() / 2 ** 30)} GB de memória`,
      '', ...l.map((i) => `${{ ok: '[OK]', aviso: '[AVISO]', erro: '[ERRO]' }[i.estado]} ${i.nome}: ${i.texto}`),
      '', '--- erros do programa', fim(path.join(PASTA_APP, 'servidor.log'), 30, /erro|error|falh|exception|^\s+at |não consegui/i),
      '', '--- última atualização ou conserto', fim(path.join(PASTA_APP, 'oficina.log'), 25),
    ].join('\n'));
  }

  // ---------------------------------------------------------------- boas-vindas: só para quem nunca usou o programa
  const arqBoas = path.join(PROJETOS, 'boas-vindas.json');
  if (!fs.existsSync(arqBoas)) {
    let jaUsava = fs.existsSync(path.join(PROJETOS, 'claude-escolha.json'));
    try { jaUsava ||= fs.readdirSync(PROJETOS).some((n) => /^(video|voz)-/.test(n)); } catch {}
    if (jaUsava) try { fs.writeFileSync(arqBoas, JSON.stringify({ em: new Date().toISOString(), motivo: 'já usava' })); } catch {}
  }

  async function tratar(req, res, url) {
    const rota = url.pathname;
    if (rota === '/api/oficina' && req.method === 'GET') { json(res, 200, { aberto: true, desde }); return true; }
    const boas = rota === '/api/boas-vindas';
    if (!boas && rota !== '/api/saude' && !rota.startsWith('/api/saude/')) return false;
    if (req.method !== 'GET' && !sessaoOk(req)) { json(res, 403, { erro: 'Acesso negado.' }); return true; }
    try {
      if (boas) {
        if (req.method === 'POST') fs.writeFileSync(arqBoas, JSON.stringify({ em: new Date().toISOString() }));
        json(res, 200, { mostrar: !fs.existsSync(arqBoas) }); return true;
      }
      if (rota === '/api/saude' && req.method === 'GET') {
        if (!itens || url.searchParams.has('conferir')) await conferir();
        const u = lerJson(path.join(PASTA_APP, 'oficina.json'));
        json(res, 200, { itens, correcoes: Object.fromEntries(correcoes), ultima: u }); return true;
      }
      if (rota === '/api/saude/relatorio' && req.method === 'GET') { json(res, 200, { texto: await relatorio() }); return true; }
      if (rota === '/api/saude/corrigir' && req.method === 'POST') {
        const id = String(JSON.parse((await lerCorpo(req, 10_000)) || '{}').id || '');
        if (!['fontes', 'modelos', 'atalho'].includes(id)) { json(res, 400, { erro: 'Isso só dá para corrigir com o botão "Consertar o VolktraEditor".' }); return true; }
        corrigir(id); json(res, 200, { ok: true }); return true;
      }
      if (rota === '/api/saude/consertar' && req.method === 'POST') {
        if (JSON.parse((await lerCorpo(req, 10_000)) || '{}').confirmado !== true) { json(res, 400, { erro: 'Confirme o conserto.' }); return true; }
        const ocupado = trabalhoRodando();
        if (ocupado) { json(res, 409, { erro: `Agora não dá: ${ocupado}. Espere terminar e tente de novo.` }); return true; }
        log('Conserto confirmado: fechando para consertar.');
        json(res, 200, { ok: true, desde }); chamarOficina(RAIZ, 'consertar'); return true;
      }
      if (rota === '/api/saude/reabrir' && req.method === 'POST') {
        const ocupado = trabalhoRodando();
        if (ocupado) { json(res, 409, { erro: `Agora não dá para reabrir: ${ocupado}. Espere terminar e clique de novo.` }); return true; }
        log('Reabrindo o programa a pedido do usuário.');
        json(res, 200, { ok: true, desde }); chamarOficina(RAIZ, 'reabrir'); return true;
      }
      json(res, 404, { erro: 'Rota não encontrada.' });
    } catch (e) { json(res, 500, { erro: e.message }); }
    return true;
  }
  return { tratar, ocupado: () => [...correcoes.values()].some((c) => c.estado === 'rodando') };
}
