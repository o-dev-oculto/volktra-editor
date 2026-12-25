// =====================================================================================
// VolktraEditor — EDITOR DE CENAS (linha do tempo do VÍDEO ANIMADO, sem o Claude)
// O vídeo animado é uma lista de cenas no edicao.json. Esta tela mostra as cenas numa linha do tempo e deixa mudar textos,
// duração, transição e a ordem, apagar/dividir/duplicar, e ver como fica ANTES de gerar (um quadro ou 10 s). "Aplicar e gerar"
// grava no edicao.json e roda o animado.mjs, que só desenha de novo os pedaços de 5 s cujas cenas mudaram (render incremental).
//   GET  /api/projetos/<id>/cenas                 estado: cenas, carimbos, sons, tempos, palavras, transições, job
//   POST /api/projetos/<id>/cenas/estimar          { cenas, carimbos, sons } → tempos de cada cena + quantos pedaços mudam + segundos
//   POST /api/projetos/<id>/cenas/quadro           { cenas, ..., t } → um quadro (trabalho\quadro-<t>.jpg) desenhado com as mudanças
//   POST /api/projetos/<id>/cenas/previa           { cenas, ..., de } → 10 s desenhados (sem legenda/música; com a narração) — job
//   POST /api/projetos/<id>/cenas/aplicar          { cenas, carimbos, sons } → grava e gera o vídeo — job
//   GET  /api/projetos/<id>/cenas/job              andamento ({ tipo, rodando, etapa, erro, pronto, arquivo })
//   GET  /api/projetos/<id>/cenas/arquivo?n=...    imagem/vídeo de prévia (só de trabalho\, só quadro-*.jpg e previa-10s.mp4)
//   POST /api/projetos/<id>/cenas/cancelar         para a prévia ou a geração
// Geração que falhou ou foi cancelada = o edicao.json volta ao que era (interface\reserva.mjs); a tela continua com as mudanças.
// As mudanças ficam em trabalho\edicao-editor.json (o animado.mjs aceita --config) até o usuário aplicar.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { avisarWindows, tituloDo } from './avisos-windows.mjs';
import { nomeIA } from './ias.mjs';
import { prenderNasFalas } from '../motor/personagens.mjs';
import { guardar, marcar, voltar, descartar, encerrar } from './reserva.mjs';

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const ARQ_RASCUNHO = 'trabalho/edicao-editor.json';

export function criarEditorCenas({ RAIZ, pastaDoProjeto, ffmpeg, enviarArquivo, editorClaude, log = () => {} }) {
  const jobs = new Map();
  const MOTOR = path.join(RAIZ, 'motor', 'animado.mjs');

  function abrir(id) {
    const P = pastaDoProjeto(id);
    const cfg = lerJson(path.join(P, 'edicao.json'));
    if (!cfg) throw Object.assign(new Error('Esse vídeo ainda não foi montado.'), { status: 404 });
    if (cfg.tipo !== 'animado' || !Array.isArray(cfg.cenas)) throw Object.assign(new Error('O Editor de cenas serve para vídeos animados.'), { status: 400 });
    // cena presa a uma fala ("naFala", várias vozes): a tela trabalha com o tempo dela
    const falas = cfg.cenas.some((c) => c?.naFala != null) && lerJson(path.join(P, 'falas.json'));
    if (falas && falas.narracao === cfg.narracao) prenderNasFalas(cfg.cenas, falas.falas, cfg.narracaoInicio ?? 0.25);
    return { P, cfg };
  }
  const ocupadoPeloClaude = (id) => ['editando', 'na-fila'].includes(editorClaude.status(id));

  // roda o animado.mjs e devolve { codigo, saida }; aoLer recebe cada linha (andamento)
  function rodar(P, args, aoLer = () => {}, guardar = null) {
    return new Promise((ok) => {
      const p = spawn(process.execPath, [MOTOR, '--pasta', P, ...args], { cwd: RAIZ, windowsHide: true });
      if (guardar) guardar(p);
      let saida = '', resto = '';
      const ler = (b) => { saida = (saida + b).slice(-20000); resto += b; const ls = resto.split(/\r?\n/); resto = ls.pop(); ls.forEach(aoLer); };
      p.stdout.on('data', ler); p.stderr.on('data', ler);
      p.on('close', (codigo) => ok({ codigo, saida }));
      p.on('error', (e) => ok({ codigo: -1, saida: e.message }));
    });
  }
  const erroDe = (saida) => saida.trim().split('\n').filter((l) => l.trim() && !/Warning|^\s*at /.test(l)).slice(-3).join(' ').slice(0, 400) || 'falhou';

  /** cfg com as mudanças da tela (só cenas, carimbos e sons mudam aqui) */
  function comMudancas(cfg, d) {
    const novo = { ...cfg };
    if (Array.isArray(d?.cenas)) {
      if (!d.cenas.length) throw new Error('O vídeo precisa de pelo menos uma cena.');
      novo.cenas = d.cenas.map((c) => {
        if (!c || typeof c !== 'object' || !c.tipo) throw new Error('Tem uma cena sem "tipo".');
        const { _id, ...resto } = c; // _id = só da tela
        return resto;
      });
    }
    if (Array.isArray(d?.carimbos)) novo.carimbos = d.carimbos;
    if (Array.isArray(d?.sons)) novo.sons = d.sons;
    return novo;
  }
  function gravarRascunho(P, cfg, d) {
    const novo = comMudancas(cfg, d);
    fs.mkdirSync(path.join(P, 'trabalho'), { recursive: true });
    fs.writeFileSync(path.join(P, ARQ_RASCUNHO), JSON.stringify(novo, null, 1));
    return novo;
  }
  async function estimativa(P, args = []) {
    const r = await rodar(P, [...args, '--estimar']);
    const linha = r.saida.split(/\r?\n/).find((l) => l.startsWith('ESTIMATIVA '));
    if (r.codigo !== 0 || !linha) throw new Error(erroDe(r.saida));
    return JSON.parse(linha.slice(11));
  }

  async function estado(id) {
    const { P, cfg } = abrir(id);
    const saida = path.join(P, 'video_editado.mp4');
    let est = null, erroEst = null;
    try { est = await estimativa(P); } catch (e) { erroEst = e.message; }
    const narrIni = cfg.narracao ? (cfg.narracaoInicio ?? 0.25) : 0;
    const palavras = cfg.narracao ? (lerJson(path.join(P, cfg.palavras || 'palavras.json'))?.palavras || []).map((w, i) => {
      let c = (cfg.correcoes || {})[i]; if (typeof c === 'string') c = { w: c };
      return { w: c?.w ?? w.w, t0: +((c?.t0 ?? w.t0) + narrIni).toFixed(3), t1: +((c?.t1 ?? w.t1 ?? w.t0 + 0.3) + narrIni).toFixed(3) };
    }).filter((w) => w.w) : [];
    const materiais = (() => { try { return fs.readdirSync(path.join(P, 'materiais')).filter((f) => /\.(png|jpe?g|webp|gif|svg|mp4|mov|webm|m4v)$/i.test(f)).map((f) => 'materiais/' + f); } catch { return []; } })();
    return {
      cenas: cfg.cenas, carimbos: cfg.carimbos || [], sons: cfg.sons || [], estilo: cfg.estilo || 'padrao', transicaoGeral: cfg.transicao || null,
      horizontal: cfg.orientacao === 'horizontal', narracao: !!cfg.narracao, progresso: !!cfg.progresso,
      estimativa: est, erroEstimativa: erroEst, palavras, materiais,
      video: fs.existsSync(saida) ? `/projetos/${id}/video_editado.mp4?v=${Math.round(fs.statSync(saida).mtimeMs)}` : null,
      job: estadoJob(id),
    };
  }

  function travar(id) {
    if (jobs.get(id)?.rodando) throw new Error('Já estou gerando esse vídeo (ou uma prévia dele). Espere terminar.');
    if (ocupadoPeloClaude(id)) throw new Error(`O ${nomeIA()} está editando esse vídeo agora. Espere terminar.`);
  }
  function novoJob(id, tipo) {
    const j = { tipo, rodando: true, etapa: 'Começando…', erro: null, pronto: false, arquivo: null, proc: null, cancelado: false, inicio: Date.now() };
    jobs.set(id, j);
    return j;
  }
  // linhas do animado.mjs → frase curta para a tela
  function andamento(j, l) {
    let m;
    if ((m = l.match(/Desenhando (\d+) de (\d+) pedaços/))) j.etapa = `Desenhando ${m[1]} de ${m[2]} pedaços de 5 s (o resto não mudou)`;
    else if ((m = l.match(/pedaço \d+\/\d+ pronto \((\d+)\/(\d+), .*faltam ~(\d+) s/))) j.etapa = `Desenhando: ${m[1]} de ${m[2]} pedaços · falta ~${m[3]} s`;
    else if (/conferência achou diferença/.test(l)) j.etapa = 'A conferência achou diferença: desenhando o vídeo todo';
    else if (/2\/3 Montando/.test(l)) j.etapa = 'Montando o vídeo';
    else if (/3\/3/.test(l)) j.etapa = 'Música, efeitos, narração e legenda';
    else if ((m = l.match(/Trecho .*: (\d+) quadros(?: \((\d+) aproveitados)?/))) j.etapa = m[2] ? `Desenhando a prévia (${m[2]} de ${m[1]} quadros já estavam prontos)` : `Desenhando a prévia (${m[1]} quadros)`;
    else if (/Tirando os quadros/.test(l)) j.etapa = 'Lendo o vídeo de uma cena';
  }

  async function quadro(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    gravarRascunho(P, cfg, d);
    const t = Math.max(0, +(+d.t || 0).toFixed(2));
    const j = novoJob(id, 'quadro'); j.etapa = 'Desenhando o quadro';
    const r = await rodar(P, ['--config', ARQ_RASCUNHO, '--t', String(t)], () => {}, (p) => (j.proc = p));
    j.rodando = false; j.proc = null;
    const arq = `quadro-${t}.jpg`;
    if (r.codigo !== 0 || !fs.existsSync(path.join(P, 'trabalho', arq))) { j.erro = j.cancelado ? 'Cancelado' : erroDe(r.saida); throw new Error(j.erro); }
    j.pronto = true; j.arquivo = arq;
    return { arquivo: `/api/projetos/${id}/cenas/arquivo?n=${encodeURIComponent(arq)}&v=${Date.now()}` };
  }

  function previa(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    const novo = gravarRascunho(P, cfg, d);
    const de = Math.max(0, +(+d.de || 0).toFixed(2)), ate = +(de + 10).toFixed(2);
    const j = novoJob(id, 'previa'); j.etapa = 'Preparando a prévia';
    const mudo = path.join(P, 'trabalho', 'previa-10s-mudo.mp4'), final = path.join(P, 'trabalho', 'previa-10s.mp4');
    (async () => {
      const r = await rodar(P, ['--config', ARQ_RASCUNHO, '--trecho', `${de}-${ate}`, '--saida', 'trabalho/previa-10s-mudo.mp4'], (l) => andamento(j, l), (p) => (j.proc = p));
      j.proc = null;
      if (j.cancelado || r.codigo !== 0 || !fs.existsSync(mudo)) { j.rodando = false; j.erro = j.cancelado ? 'Cancelado' : erroDe(r.saida); return; }
      // a narração junto (a música e os efeitos só entram no vídeo de verdade)
      const narr = novo.narracao && path.join(P, novo.narracao), ini = novo.narracao ? (novo.narracaoInicio ?? 0.25) : 0;
      try { fs.rmSync(final, { force: true }); } catch { }
      if (narr && fs.existsSync(narr)) {
        const desloc = de - ini; // narração começa em "ini" no vídeo
        const entrada = desloc >= 0 ? ['-ss', String(desloc), '-i', narr] : ['-i', narr];
        const filtro = desloc < 0 ? ['-af', `adelay=${Math.round(-desloc * 1000)}:all=1`] : [];
        await new Promise((ok) => { const p = spawn(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', mudo, ...entrada, '-map', '0:v', '-map', '1:a', ...filtro, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', '10', final], { windowsHide: true }); p.on('close', ok); p.on('error', ok); });
      }
      if (!fs.existsSync(final)) fs.copyFileSync(mudo, final);
      j.rodando = false; j.pronto = true; j.etapa = 'Prévia pronta'; j.arquivo = 'previa-10s.mp4';
    })().catch((e) => { j.rodando = false; j.proc = null; j.erro = 'Não deu para montar a prévia: ' + e.message; });
    return estadoJob(id);
  }

  function aplicar(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    const novo = comMudancas(cfg, d);
    // guarda a versão de antes (dá para voltar à mão) e grava
    try { fs.mkdirSync(path.join(P, 'trabalho'), { recursive: true }); fs.writeFileSync(path.join(P, 'trabalho', 'edicao-antes-do-editor.json'), JSON.stringify(cfg, null, 1)); } catch { }
    guardar(P, ['edicao.json', 'legenda.srt', 'trabalho/edicao-final.json']);
    fs.writeFileSync(path.join(P, 'edicao.json'), JSON.stringify(novo, null, 1));
    marcar(P);
    const j = novoJob(id, 'aplicar');
    (async () => {
      const r = await rodar(P, [], (l) => andamento(j, l), (p) => (j.proc = p));
      j.proc = null;
      if (r.codigo !== 0) { voltar(P); j.erro = j.cancelado ? 'Cancelado' : erroDe(r.saida); j.rodando = false; if (!j.cancelado) avisarWindows(`Não deu para gerar: ${tituloDo(P)}`, j.erro); log(`Editor de cenas ${id}: ${j.cancelado ? 'cancelado' : 'falhou'}`); return; }
      descartar(P); j.cancelado = false; j.rodando = false; j.pronto = true; j.etapa = `Pronto em ${Math.round((Date.now() - j.inicio) / 1000)} s`; avisarWindows(`Vídeo pronto: ${tituloDo(P)}`, 'As mudanças do Editor de cenas foram aplicadas.'); log(`Editor de cenas ${id}: vídeo gerado`);
    })().catch((e) => { try { voltar(P); } catch {} j.rodando = false; j.proc = null; j.erro = 'Não deu para gerar o vídeo: ' + e.message; });
    return estadoJob(id);
  }
  function cancelar(id) {
    const j = jobs.get(id);
    if (!j?.rodando || !j.proc) return { ok: false };
    // "rodando" só acaba quando o programa fechou de verdade (aí o edicao.json já voltou): quem decide é o fim do processo
    j.cancelado = true; j.etapa = 'Cancelando'; encerrar(j.proc, spawn); return { ok: true };
  }
  function estadoJob(id) {
    const j = jobs.get(id);
    return j ? { tipo: j.tipo, rodando: j.rodando, etapa: j.etapa, erro: j.erro, pronto: j.pronto, cancelado: j.cancelado, segundos: Math.round((Date.now() - j.inicio) / 1000),
      arquivo: j.arquivo ? `/api/projetos/${id}/cenas/arquivo?n=${encodeURIComponent(j.arquivo)}&v=${j.inicio}` : null } : null;
  }

  async function rotas(req, res, rota, url, { json, lerCorpo, slug }) {
    const m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/cenas(?:\/(estimar|quadro|previa|aplicar|job|cancelar|arquivo))?$/);
    if (!m) return false;
    const id = slug(m[1]);
    const corpo = async () => JSON.parse((await lerCorpo(req, 20_000_000)) || '{}');
    try {
      if (!m[2] && req.method === 'GET') { json(res, 200, await estado(id)); return true; }
      if (m[2] === 'estimar' && req.method === 'POST') {
        const { P, cfg } = abrir(id); gravarRascunho(P, cfg, await corpo());
        json(res, 200, await estimativa(P, ['--config', ARQ_RASCUNHO])); return true;
      }
      if (m[2] === 'quadro' && req.method === 'POST') { json(res, 200, await quadro(id, await corpo())); return true; }
      if (m[2] === 'previa' && req.method === 'POST') { json(res, 200, previa(id, await corpo())); return true; }
      if (m[2] === 'aplicar' && req.method === 'POST') { json(res, 200, aplicar(id, await corpo())); return true; }
      if (m[2] === 'cancelar' && req.method === 'POST') { json(res, 200, cancelar(id)); return true; }
      if (m[2] === 'job' && req.method === 'GET') { json(res, 200, estadoJob(id) || { rodando: false }); return true; }
      if (m[2] === 'arquivo' && req.method === 'GET') {
        const n = path.basename(String(url.searchParams.get('n') || ''));
        if (!/^(quadro-[\d.]+\.jpg|previa-10s\.mp4)$/.test(n)) { json(res, 404, { erro: 'não achei' }); return true; }
        const f = path.join(pastaDoProjeto(id), 'trabalho', n);
        if (!fs.existsSync(f)) { json(res, 404, { erro: 'não achei' }); return true; }
        await enviarArquivo(req, res, f); return true;
      }
    } catch (e) { json(res, e.status || 400, { erro: e.message }); return true; }
    return false;
  }
  return { rotas, ocupado: () => [...jobs.values()].some((j) => j.rodando && j.tipo === 'aplicar'), rodandoEm: (id) => !!jobs.get(id)?.rodando };
}
