// =====================================================================================
// VolktraEditor — REVISÃO VISUAL DOS CORTES (antes de gerar, ou depois para ajustar sem o Claude)
//   GET  /api/projetos/<id>/revisao          vídeo longo, duração, cortes sugeridos (nota, motivo, gerado/mudou), palavras,
//                                            volume por segundo e chat por segundo (para a linha do tempo)
//   PUT  /api/projetos/<id>/revisao          { cortes: [{ n, titulo, inicio, fim, trechos, descartado }], novos: [{ titulo, inicio, fim }] }
//                                            → grava no edicao.json (só esses campos; o resto do corte fica como estava)
//   POST /api/projetos/<id>/revisao/gerar    { so: [n...] } → roda o cortes.mjs --so N1,N2 (sem IA) em segundo plano
//   GET  /api/projetos/<id>/revisao/gerar    andamento ({ rodando, feitos, total, atual, erro })
// Os números dos cortes não mudam: descartar = "descartado": true (o cortes.mjs apaga o vídeo dele).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { avisarWindows, tituloDo } from './avisos-windows.mjs';
import { lerChat, sinaisChat } from '../motor/chat.mjs';

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };

export function criarRevisao({ RAIZ, pastaDoProjeto, ffmpeg, log = () => {} }) {
  const jobs = new Map(); // id → { proc, rodando, feitos, total, atual, erro, so }

  function dados(id) {
    const P = pastaDoProjeto(id);
    const cfg = lerJson(path.join(P, 'edicao.json'));
    if (!cfg?.cortes) throw Object.assign(new Error('Esse projeto ainda não tem cortes escolhidos.'), { status: 404 });
    const video = cfg.video || 'original.mp4';
    const arqVideo = path.join(P, video);
    const info = String(spawnSync(ffmpeg(), ['-hide_banner', '-i', arqVideo], { windowsHide: true }).stderr);
    const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const duracao = md ? +md[1] * 3600 + +md[2] * 60 + +md[3] : 0;
    const gerados = new Map((lerJson(path.join(P, 'cortes', 'cortes.json'))?.cortes || []).map((c) => [c.n, c]));
    // melhores momentos: "trechos" = vários pedaços juntos num corte (inicio/fim = do 1º ao último, só para a lista e a linha do tempo)
    const trechosDe = (x) => (Array.isArray(x?.trechos) && x.trechos.length ? x.trechos.map((q) => ({ inicio: +q.inicio, fim: +q.fim })) : null);
    const mesmos = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
    const cortes = cfg.cortes.map((c, i) => {
      const n = i + 1, g = gerados.get(n), tr = trechosDe(c);
      return {
        n, titulo: c.titulo || `Corte ${n}`, inicio: tr ? Math.min(...tr.map((q) => q.inicio)) : +c.inicio, fim: tr ? Math.max(...tr.map((q) => q.fim)) : +c.fim,
        ...(tr ? { trechos: tr } : {}), nota: c.nota ?? null, motivo: c.motivo || '',
        descartado: !!c.descartado, gerado: !!g && fs.existsSync(path.join(P, g.arquivo)), arquivo: g?.arquivo || null,
        mudou: !!g && ((g.titulo || '') !== (c.titulo || '')
          || (tr ? !mesmos(trechosDe(g), tr) : !!g.trechos || Math.abs(g.inicio - c.inicio) > 0.05 || Math.abs(g.fim - c.fim) > 0.05)),
      };
    });
    // palavras (com as correções) para o texto do trecho e para "começar/terminar nesta palavra"
    const pal = lerJson(path.join(P, 'palavras.json'))?.palavras || [];
    const cor = cfg.correcoes || {};
    const palavras = pal.map((w, i) => { let c = cor[i]; if (typeof c === 'string') c = { w: c }; return [c?.w ?? w.w, +(c?.t0 ?? w.t0), +(c?.t1 ?? w.t1)]; }).filter((w) => w[0]);
    // volume por segundo (cache do cortes.mjs --texto) e chat por segundo
    const energia = lerJson(path.join(P, 'trabalho', 'energia.json'))?.rms || [];
    const chat = lerChat(P), sc = sinaisChat(chat, duracao);
    const chatSeg = sc ? Array.from(sc.msgs, (v, i) => v + sc.risadas[i] * 2 + sc.clipe[i] * 2 + sc.espanto[i]) : [];
    return { video, duracao, cortes, palavras, energia, chat: chatSeg, temChat: !!chat, job: estadoJob(id) };
  }

  function salvar(id, { cortes = [], novos = [] }) {
    const P = pastaDoProjeto(id), arq = path.join(P, 'edicao.json');
    const cfg = lerJson(arq);
    if (!cfg?.cortes) throw new Error('Esse projeto ainda não tem cortes escolhidos.');
    if (jobs.get(id)?.rodando) throw new Error('Espere terminar de gerar os cortes.');
    const ped = lerJson(path.join(P, 'pedido.json')) || {};
    for (const m of cortes) {
      const c = cfg.cortes[+m.n - 1]; if (!c) continue;
      if (m.titulo !== undefined) c.titulo = String(m.titulo).slice(0, 90);
      if (Array.isArray(m.trechos) && Array.isArray(c.trechos)) {
        // melhores momentos: a lista de trechos inteira (na ordem da tela); texto que pula fora de todos sai
        const tr = m.trechos.map((q) => ({ inicio: +(+q.inicio).toFixed(2), fim: +(+q.fim).toFixed(2) })).filter((q) => Number.isFinite(q.inicio) && q.fim - q.inicio >= 0.5);
        if (tr.length) {
          c.trechos = tr;
          const dentro = (t) => tr.some((q) => t >= q.inicio && t <= q.fim);
          if (Array.isArray(c.carimbos)) c.carimbos = c.carimbos.filter((cb) => dentro(cb.t));
          if (Array.isArray(c.sons)) c.sons = c.sons.filter((x) => dentro(x.t));
        }
      } else if (Number.isFinite(+m.inicio) && Number.isFinite(+m.fim) && +m.fim - +m.inicio > 1) {
        // texto que pula fora do trecho novo seria ignorado pelo cortes.mjs: os que ficaram de fora saem
        c.inicio = +(+m.inicio).toFixed(2); c.fim = +(+m.fim).toFixed(2);
        if (Array.isArray(c.carimbos)) c.carimbos = c.carimbos.filter((cb) => cb.t >= c.inicio && cb.t <= c.fim);
      }
      if (m.descartado !== undefined) { if (m.descartado) c.descartado = true; else delete c.descartado; }
    }
    // corte novo criado na tela: chamada e hashtags iguais às dos outros
    const modelo = cfg.cortes.find((c) => !c.descartado) || {};
    for (const n of novos) {
      if (!(+n.fim - +n.inicio > 1)) continue;
      cfg.cortes.push({ titulo: String(n.titulo || 'Novo corte').slice(0, 90), inicio: +(+n.inicio).toFixed(2), fim: +(+n.fim).toFixed(2), carimbos: [],
        chamada: modelo.chamada || ped.chamadaFinal || '', legendaPost: '', hashtags: modelo.hashtags || [], motivo: 'criado na revisão' });
    }
    fs.writeFileSync(arq, JSON.stringify(cfg, null, 2));
    return dados(id);
  }

  function estadoJob(id) { const j = jobs.get(id); return j ? { rodando: j.rodando, feitos: j.feitos, total: j.total, atual: j.atual, erro: j.erro, so: j.so } : null; }

  function gerar(id, { so = [] }) {
    if (jobs.get(id)?.rodando) throw new Error('Já estou gerando os cortes desse projeto.');
    const nums = [...new Set(so.map(Number).filter((x) => x > 0))];
    if (!nums.length) throw new Error('Escolha pelo menos um corte para gerar.');
    const P = pastaDoProjeto(id);
    const j = { rodando: true, feitos: 0, total: nums.length, atual: null, erro: null, so: nums };
    jobs.set(id, j);
    const proc = spawn(process.execPath, [path.join(RAIZ, 'motor', 'cortes.mjs'), '--pasta', P, '--so', nums.join(',')], { cwd: RAIZ, windowsHide: true });
    j.proc = proc;
    let resto = '', saida = '';
    const ler = (b) => {
      resto += b.toString('utf8'); const ls = resto.split(/\r?\n/); resto = ls.pop();
      for (const l of ls) {
        saida = (saida + l + '\n').slice(-3000);
        const m = /^=== Corte (\d+)\/\d+: (.*?) \(/.exec(l); if (m) j.atual = `Corte ${m[1]}: ${m[2]}`;
        if (/^\s+Pronto: cortes/.test(l)) j.feitos++;
      }
    };
    proc.stdout.on('data', ler); proc.stderr.on('data', ler);
    proc.on('close', (c) => {
      j.rodando = false; j.atual = null; j.proc = null;
      const falhas = saida.match(/falhou[^\n]*/g);
      if (c !== 0 || falhas) j.erro = (falhas?.join(' · ') || saida.trim().split('\n').slice(-2).join(' ')).slice(0, 400);
      avisarWindows(j.erro ? `Cortes com problema: ${tituloDo(P)}` : `Cortes prontos: ${tituloDo(P)}`, j.erro || `${j.feitos} ${j.feitos === 1 ? 'corte gerado' : 'cortes gerados'}.`);
      log(`Revisão ${id}: gerou ${j.feitos} de ${j.total}${j.erro ? ' · ' + j.erro : ''}`);
    });
    return estadoJob(id);
  }

  async function rotas(req, res, rota, { json, lerCorpo, slug }) {
    const m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/revisao(\/gerar)?$/);
    if (!m) return false;
    const id = slug(m[1]);
    try {
      if (!m[2] && req.method === 'GET') { json(res, 200, dados(id)); return true; }
      if (!m[2] && req.method === 'PUT') { json(res, 200, salvar(id, JSON.parse((await lerCorpo(req)) || '{}'))); return true; }
      if (m[2] && req.method === 'POST') { json(res, 200, gerar(id, JSON.parse((await lerCorpo(req)) || '{}'))); return true; }
      if (m[2] && req.method === 'GET') { json(res, 200, estadoJob(id) || { rodando: false }); return true; }
    } catch (e) { json(res, e.status || 400, { erro: e.message }); return true; }
    return false;
  }
  return { rotas, ocupado: () => [...jobs.values()].some((j) => j.rodando), rodandoEm: (id) => !!jobs.get(id)?.rodando, dados };
}
