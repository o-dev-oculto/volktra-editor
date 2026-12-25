// =====================================================================================
// VolktraEditor — EDITOR DE LINHA DO TEMPO NA TELA (ajuste pequeno sem o Claude)
// Para vídeos editados pelo editar.mjs ("somente vídeo" e "vídeo + narração"). A tela mostra uma PRÉVIA NA HORA (o navegador
// desenha legenda, textos que pulam e zoom por cima do vídeo-fonte) e só renderiza quando o usuário clica em "Aplicar".
//   GET  /api/projetos/<id>/editor            estado: fonte, duração, tamanho, legenda (tema resolvido), textos, sons, palavras
//   GET  /api/projetos/<id>/editor/fonte      o vídeo-fonte (original, ou trabalho\enxuto.mp4 se tem pausas/trechos cortados)
//   POST /api/projetos/<id>/editor/aplicar    { carimbos, sons, correcoes, zoomInicio, legenda: { y, tamanho }, cortar: [[x, y]] }
//                                             → grava no edicao.json, roda o enxugar.mjs (se precisar) e o editar.mjs
//   GET  /api/projetos/<id>/editor/aplicar    andamento ({ rodando, etapa, erro, pronto, cancelado })
//   POST /api/projetos/<id>/editor/cancelar   para a geração
// Falhou ou cancelou = o edicao.json (e o vídeo sem pausas) volta ao que era (interface\reserva.mjs).
// Tempos: tudo na linha do tempo do VÍDEO-FONTE (é a mesma dos carimbos no edicao.json). "cortar" vem nesse tempo e vira
// "remover" (tempo do original) usando os trechos do trabalho\enxugar.json; textos e sons depois do corte andam para trás.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { resolverTema } from '../motor/temas.mjs';
import { lerMarca } from '../motor/marca.mjs';
import { tamanhoVisto } from '../motor/dependencias.mjs';
import { avisarWindows, tituloDo } from './avisos-windows.mjs';
import { nomeIA } from './ias.mjs';
import { guardar, marcar, voltar, descartar, encerrar } from './reserva.mjs';

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
export const FORMATOS_EDITOR = ['somente-video', 'video-narracao'];

export function criarEditorTela({ RAIZ, pastaDoProjeto, ffmpeg, enviarArquivo, editorClaude, log = () => {} }) {
  const jobs = new Map();
  const durDe = (f) => { const m = String(spawnSync(ffmpeg(), ['-hide_banner', '-i', f], { windowsHide: true }).stderr).match(/Duration: (\d+):(\d+):([\d.]+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
  const usaEnxuto = (cfg) => (cfg.enxugar && cfg.enxugar.ativo !== false) || (Array.isArray(cfg.remover) && cfg.remover.length > 0);

  function abrir(id) {
    const P = pastaDoProjeto(id);
    const cfg = lerJson(path.join(P, 'edicao.json')), ped = lerJson(path.join(P, 'pedido.json')) || {};
    if (!cfg) throw Object.assign(new Error('Esse vídeo ainda não foi editado.'), { status: 404 });
    const formato = ped.formato || (cfg.narracao ? 'video-narracao' : 'somente-video');
    if (!FORMATOS_EDITOR.includes(formato) || ped.tipo === 'cortes') throw Object.assign(new Error('O editor da tela serve para vídeos editados ("somente vídeo" e "vídeo + narração").'), { status: 400 });
    return { P, cfg, ped };
  }
  function fonteDe(P, cfg) {
    const enx = path.join(P, 'trabalho', 'enxuto.mp4');
    return usaEnxuto(cfg) && fs.existsSync(enx) ? enx : path.join(P, cfg.video);
  }

  function estado(id) {
    const { P, cfg, ped } = abrir(id);
    const fonte = fonteDe(P, cfg), enxuto = fonte.endsWith('enxuto.mp4');
    const info = String(spawnSync(ffmpeg(), ['-hide_banner', '-i', fonte], { windowsHide: true }).stderr);
    const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/), visto = tamanhoVisto(info); // celular em pé: tamanho já girado
    const horizontal = cfg.orientacao === 'horizontal', W = horizontal ? 1920 : 1080, H = horizontal ? 1080 : 1920;
    // palavras na linha do tempo da fonte, com o índice do palavras.json (é por ele que a correção é gravada)
    const cor = cfg.correcoes || {};
    let palavras;
    const pe = enxuto ? lerJson(path.join(P, 'palavras_enxuto.json')) : null;
    if (enxuto) palavras = (pe?.palavras || []).map((w) => ({ i: w.i ?? null, w: w.w, t0: w.t0, t1: w.t1 }));
    else palavras = (lerJson(path.join(P, cfg.palavras || 'palavras.json'))?.palavras || []).map((w, i) => {
      let c = cor[i]; if (typeof c === 'string') c = { w: c };
      return { i, w: c?.w ?? w.w, t0: c?.t0 ?? w.t0, t1: c?.t1 ?? w.t1 };
    }).filter((w) => w.w);
    const narrIni = cfg.narracao && pe?.tempo !== 'video' ? (cfg.narracaoInicio ?? 0.25) : 0; // enxuto: as palavras já vêm no tempo do vídeo
    const m = lerMarca(cfg.marca);
    return {
      fonte: `/api/projetos/${id}/editor/fonte?v=${Math.round(fs.statSync(fonte).mtimeMs)}`, duracao: md ? +md[1] * 3600 + +md[2] * 60 + +md[3] : 0,
      fonteW: visto?.[0] ?? W, fonteH: visto?.[1] ?? H, W, H, horizontal, encaixe: cfg.encaixe || (cfg.recorte === undefined && ped.recorte?.encaixe) || 'auto', focoX: cfg.focoX ?? 0.5, focoY: cfg.focoY ?? 0.5,
      // área recortada (igual ao editar.mjs: a do edicao.json ou, se ele não falar, a marcada no pedido)
      recorte: cfg.recorte !== undefined ? cfg.recorte || null : ['somente-video', 'video-narracao'].includes(ped.formato) ? ped.recorte || null : null,
      legenda: { ativa: cfg.legenda !== false && cfg.legenda?.ativa !== false, y: cfg.legenda?.y ?? (horizontal ? 870 : 1440), tamanho: cfg.legenda?.tamanho ?? 100, fonte: cfg.legenda?.fonte || 'ariblk.ttf', ...resolverTema(cfg.legenda || {}) },
      carimboY: cfg.carimboY ?? (horizontal ? 330 : 720), carimbos: cfg.carimbos || [], sons: cfg.sons || [], zoomInicio: cfg.zoomInicio !== false,
      palavras: palavras.map((w) => ({ ...w, t0: +(w.t0 + narrIni).toFixed(3), t1: +(w.t1 + narrIni).toFixed(3) })), editavel: palavras.every((w) => w.i !== null),
      remover: cfg.remover || [], enxuto, logo: m?.marcaDagua && m.logo ? `/api/marcas/${m.id}/arquivo/logo` : null, logoPos: m?.logoPos, logoTam: m?.logoTam, logoOpac: m?.logoOpac,
      temVideo: fs.existsSync(path.join(P, cfg.saida || 'video_editado.mp4')), job: estadoJob(id),
    };
  }

  /** tempo da fonte (enxuto) → trechos do ORIGINAL (um corte na fonte pode cair em vários trechos do original) */
  function paraOriginal(P, cfg, x, y) {
    const rel = lerJson(path.join(P, 'trabalho', 'enxugar.json'));
    if (!usaEnxuto(cfg) || !rel?.trechos) return [[x, y]];
    const out = [];
    for (const tr of rel.trechos) {
      const len = tr.ate - tr.de, a = Math.max(x, tr.novo), b = Math.min(y, tr.novo + len);
      if (b > a) out.push([+(tr.de + (a - tr.novo)).toFixed(3), +(tr.de + (b - tr.novo)).toFixed(3)]);
    }
    return out;
  }

  function aplicar(id, d) {
    if (jobs.get(id)?.rodando) throw new Error('Já estou gerando esse vídeo.');
    if (editorClaude.status(id) === 'editando' || editorClaude.status(id) === 'na-fila') throw new Error(`O ${nomeIA()} está editando esse vídeo agora. Espere terminar.`);
    const { P, cfg } = abrir(id);
    const arq = path.join(P, 'edicao.json');
    // textos que pulam, sons e ajustes simples
    const num = (v) => +(+v).toFixed(3);
    if (Array.isArray(d.carimbos)) cfg.carimbos = d.carimbos.filter((c) => c && String(c.txt || '').trim() && Number.isFinite(+c.t)).map((c) => ({
      ...c, t: num(c.t), ...(c.ate !== undefined && c.ate !== null ? { ate: num(c.ate) } : {}), txt: String(c.txt).slice(0, 80),
      cor: ['verde', 'vermelho', 'branco', 'ouro'].includes(c.cor) ? c.cor : 'branco', ...(c.zoom ? { zoom: Math.min(0.3, Math.max(0, +c.zoom)) } : { zoom: undefined }),
    }));
    if (Array.isArray(d.sons)) cfg.sons = d.sons.filter((s) => Number.isFinite(+s.t) && s.som).map((s) => ({ ...s, t: num(s.t), som: String(s.som), vol: Number.isFinite(+s.vol) && s.vol !== null ? Math.min(2, Math.max(0, +(+s.vol).toFixed(2))) : undefined }));
    if (d.zoomInicio !== undefined) { if (d.zoomInicio) delete cfg.zoomInicio; else cfg.zoomInicio = false; }
    if (d.legenda && typeof d.legenda === 'object') {
      cfg.legenda = typeof cfg.legenda === 'object' && cfg.legenda ? cfg.legenda : {};
      if (Number.isFinite(+d.legenda.y)) cfg.legenda.y = Math.round(+d.legenda.y);
      if (Number.isFinite(+d.legenda.tamanho)) cfg.legenda.tamanho = Math.round(Math.min(150, Math.max(60, +d.legenda.tamanho)));
    }
    // palavras da legenda: correções por índice do palavras.json ("" = apagar a palavra)
    if (d.correcoes && typeof d.correcoes === 'object') {
      cfg.correcoes = cfg.correcoes || {};
      for (const [i, w] of Object.entries(d.correcoes)) if (/^\d+$/.test(i)) {
        const atual = cfg.correcoes[i];
        cfg.correcoes[i] = typeof atual === 'object' && atual ? { ...atual, w: String(w) } : String(w);
      }
    }
    // cortes: tempo da fonte → "remover" no tempo do original; textos/sons depois do corte andam para trás
    const cortes = (Array.isArray(d.cortar) ? d.cortar : []).map(([x, y]) => [+x, +y]).filter(([x, y]) => y - x > 0.1).sort((a, b) => b[0] - a[0]);
    for (const [x, y] of cortes) { // do fim para o começo: cada corte não mexe no tempo dos anteriores
      cfg.remover = [...(cfg.remover || []), ...paraOriginal(P, cfg, x, y)];
      const anda = (t) => (t >= y ? +(t - (y - x)).toFixed(3) : t);
      cfg.carimbos = (cfg.carimbos || []).filter((c) => !(c.t > x && c.t < y)).map((c) => ({ ...c, t: anda(c.t), ...(c.ate !== undefined ? { ate: Math.max(anda(c.t) + 0.3, c.ate > x && c.ate < y ? x : anda(c.ate)) } : {}) }));
      cfg.sons = (cfg.sons || []).filter((s) => !(s.t > x && s.t < y)).map((s) => ({ ...s, t: anda(s.t) }));
    }
    guardar(P, ['edicao.json', 'legenda.srt', 'palavras_enxuto.json', 'trabalho/enxugar.json', 'trabalho/enxuto.mp4', 'trabalho/enxuto-narracao.wav']);
    fs.writeFileSync(arq, JSON.stringify(cfg, null, 2));
    marcar(P);
    // roda (sem IA): enxugar (se tem pausas/trechos cortados) → editar
    const j = { rodando: true, etapa: 'Começando…', erro: null, pronto: false, cancelado: false, proc: null };
    jobs.set(id, j);
    const parou = (erro) => { voltar(P); j.proc = null; j.erro = erro; j.rodando = false; if (!j.cancelado) avisarWindows(`Não deu para gerar: ${tituloDo(P)}`, erro); log(`Editor da tela ${id}: ${erro}`); };
    const passos = [...(usaEnxuto(cfg) ? [['enxugar.mjs', cortes.length ? 'Cortando os trechos' : 'Preparando o vídeo']] : []), ['editar.mjs', 'Gerando o vídeo (legenda, textos, zoom, sons)']];
    const rodar = (i) => {
      if (j.cancelado) return parou('Cancelado');
      if (i >= passos.length) { descartar(P); j.proc = null; j.rodando = false; j.pronto = true; j.etapa = 'Pronto'; avisarWindows(`Vídeo pronto: ${tituloDo(P)}`, 'As mudanças do Editor foram aplicadas.'); log(`Editor da tela ${id}: vídeo gerado`); return; }
      const [script, rot] = passos[i]; j.etapa = rot;
      const p = spawn(process.execPath, [path.join(RAIZ, 'motor', script), '--pasta', P], { cwd: RAIZ, windowsHide: true });
      j.proc = p;
      let saida = ''; const ler = (b) => { saida = (saida + b).slice(-2000); };
      p.stdout.on('data', ler); p.stderr.on('data', ler);
      p.on('close', (c) => {
        // cancelado no último instante, com o vídeo novo já no lugar: vale como pronto
        if (c === 0 && i === passos.length - 1) j.cancelado = false;
        if (j.cancelado) return parou('Cancelado');
        if (c !== 0) return parou(saida.trim().split('\n').filter((l) => !/Warning/.test(l)).slice(-2).join(' ').slice(0, 300) || 'falhou');
        rodar(i + 1);
      });
    };
    rodar(0);
    return estadoJob(id);
  }
  function estadoJob(id) { const j = jobs.get(id); return j ? { rodando: j.rodando, etapa: j.etapa, erro: j.erro, pronto: j.pronto, cancelado: j.cancelado } : null; }
  function cancelar(id) {
    const j = jobs.get(id); if (!j?.rodando) return { ok: false };
    j.cancelado = true; j.etapa = 'Cancelando'; encerrar(j.proc, spawn); return { ok: true };
  }

  async function rotas(req, res, rota, { json, lerCorpo, slug }) {
    const m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/editor(?:\/(fonte|aplicar|cancelar))?$/);
    if (!m) return false;
    const id = slug(m[1]);
    try {
      if (!m[2] && req.method === 'GET') { json(res, 200, estado(id)); return true; }
      if (m[2] === 'fonte' && req.method === 'GET') { const { P, cfg } = abrir(id); await enviarArquivo(req, res, fonteDe(P, cfg)); return true; }
      if (m[2] === 'aplicar' && req.method === 'POST') { json(res, 200, aplicar(id, JSON.parse((await lerCorpo(req)) || '{}'))); return true; }
      if (m[2] === 'cancelar' && req.method === 'POST') { json(res, 200, cancelar(id)); return true; }
      if (m[2] === 'aplicar' && req.method === 'GET') { json(res, 200, estadoJob(id) || { rodando: false }); return true; }
    } catch (e) { json(res, e.status || 400, { erro: e.message }); return true; }
    return false;
  }
  return { rotas, ocupado: () => [...jobs.values()].some((j) => j.rodando), rodandoEm: (id) => !!jobs.get(id)?.rodando };
}
