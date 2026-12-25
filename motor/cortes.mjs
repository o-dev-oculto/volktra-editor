// =====================================================================================
// VolktraEditor — CORTES: um vídeo longo (live, podcast, aula, vídeo do YouTube) vira vários vídeos curtos 9:16
// com o padrão de edição (legenda palavra a palavra, textos que pulam, zoom, sons, -14 LUFS).
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\transcrever.mjs --pasta video-NOME            fala do vídeo longo inteiro → palavras.json
//   node motor\cortes.mjs --pasta video-NOME --texto         transcrição em parágrafos com tempo (para escolher os cortes)
//   node motor\cortes.mjs --pasta video-NOME                 gera todos os cortes
//   node motor\cortes.mjs --pasta video-NOME --so 3          refaz só o corte 3 (ou --so 7,8,9: só esses)
//
// edicao.json (modelo: exemplos\cortes\edicao.json):
//   tipo "cortes", video (o longo), correcoes (índices do palavras.json do vídeo longo)
//   tudo que vale para TODOS os cortes: legenda, encaixe ("cortar" = preenche a tela 9:16), focoX, musica,
//   enxugar (corta pausas/vícios de cada corte — ver enxugar.mjs), zoomInicio, carimboY...
//   cortes: [ { titulo, inicio, fim        (segundos do vídeo LONGO)
//               focoX                      (opcional: enquadramento só deste corte)
//               carimbos: [ { t, ate, txt, cor, som, zoom } ]   ← t e ate em segundos do vídeo LONGO
//               chamada: "PARTE 2 NO PERFIL"  (opcional: texto final dourado + boom nos últimos 2 s)
//               legendaPost, hashtags: [...]  (texto para postar junto: vai em cortes\NN-titulo.txt)
//               nota (1–10), motivo (por que esse trecho)  → aparecem na REVISÃO da tela
//               descartado: true  (a revisão tirou: não gera e apaga o que existia; o item fica para os números não mudarem)
//               trechos: [ { inicio, fim }, ... ]  (MELHORES MOMENTOS: vários pedaços do vídeo longo juntos, NESTA ORDEM, num corte
//                          só; substitui inicio/fim; carimbos e sons em qualquer trecho; cada emenda ganha whoosh curto + punch-in;
//                          somEmenda: "<som>" | false) } ]
//   --texto com pedido.modo "melhores" (ou --curtos) lista também os ⚡ pedaços curtos mais fortes do vídeo inteiro.
//   Os tempos (inicio/fim/carimbos) são sempre os do vídeo longo: o script converte para o tempo de cada corte,
//   inclusive depois de cortar as pausas.
//   layout (live com webcam): { tipo, cam, jogo, proporcaoCam, legenda, canto, focoX, formatoCam, borda, corBorda } — ver motor\layout.mjs.
//     Sem "layout" no edicao.json, usa o do pedido.json (marcado na tela). Monta cam + jogo em 9:16 no mesmo passo do recorte.
//   --texto também marca os trechos de ÁUDIO ALTO (🔊: gritos, risadas, empolgação) — bom sinal de momento forte em live —
//   e os MOMENTOS DE IMAGEM (🎬TELA: morte, vitória, susto, explosão na tela; motor\visual.mjs; --sem-imagem pula).
//   seguirRosto (padrão true): sem layout de live, o enquadramento 9:16 SEGUE o rosto de quem fala quadro a quadro (motor\rosto.mjs);
//     sem rosto achado usa o focoX. false (geral ou no corte) = enquadramento fixo pelo focoX.
// Saída: cortes\01-titulo.mp4 (+ .srt + .txt) e cortes\cortes.json (lista). Trabalho em trabalho\cortes\NN\.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, resolverPasta } from './dependencias.mjs';
import { descartar } from './fala.mjs';
import { lerChat, sinaisChat, forcaChat, picosChat } from './chat.mjs';
import { filtroLayout } from './layout.mjs';
import { medirVisual, momentosVisuais, TIPOS_VISUAL } from './visual.mjs';
import { caminhoRosto, comandosCrop } from './rosto.mjs';
import { origemAnimada, preparar as prepararAnimado, trechoVertical } from './cortes-animado.mjs';
import { andar, passarAdiante } from './andamento.mjs';

const MOTOR = path.dirname(fileURLToPath(import.meta.url));
const FFMPEG = exigirFfmpeg();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const tem = (n) => process.argv.includes('--' + n);
const PASTA = resolverPasta(arg('pasta', '.'));
const CFG = JSON.parse(fs.readFileSync(path.join(PASTA, 'edicao.json'), 'utf8').replace(/^﻿/, ''));
// vídeo ANIMADO horizontal ("animado": "video-<origem>"): cada corte é desenhado de novo em pé (motor\cortes-animado.mjs)
let ANIM = null;
try { ANIM = origemAnimada(PASTA); } catch (e) { console.log(e.message); process.exit(1); }
if (ANIM) { prepararAnimado(PASTA, () => {}); CFG.video = CFG.video || 'longo.mp4'; console.log(`Cortes em pé do vídeo animado ${ANIM.id} (desenhados de novo, sem fundo borrado).`); }
const mmss = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const slug = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// ------------------------------------------------------------------ palavras do vídeo longo (com as correções)
const arqPal = path.join(PASTA, 'palavras.json');
if (!fs.existsSync(arqPal)) { console.log('Falta o palavras.json: rode antes  node motor\\transcrever.mjs --pasta ' + path.basename(PASTA)); process.exit(1); }
const COR = CFG.correcoes || {};
// marcações de som e laços do Whisper saem aqui também (palavras.json antigo), mantendo os índices das "correcoes"
const BRUTAS = JSON.parse(fs.readFileSync(arqPal, 'utf8')).palavras;
const LIXO = descartar(BRUTAS);
const PAL = BRUTAS.map((p, i) => {
  let c = COR[i]; if (c === undefined) c = {}; if (typeof c === 'string') c = { w: c };
  return { i, w: c.w ?? p.w, t0: c.t0 ?? p.t0, t1: c.t1 ?? p.t1, lixo: LIXO.has(i) && COR[i] === undefined };
}).filter((p) => p.w && !p.lixo && !/^\[.*\]$|^♪+$/.test(p.w.trim()));

// ------------------------------------------------------------------ volume do áudio por segundo (picos = grito, risada, empolgação)
function energiaPorSegundo(arquivo) {
  const cache = path.join(PASTA, 'trabalho', 'energia.json');
  const st = fs.statSync(arquivo);
  try { const c = JSON.parse(fs.readFileSync(cache, 'utf8')); if (c.tam === st.size && c.mtime === st.mtimeMs) return c.rms; } catch {}
  const r = spawnSync(FFMPEG, ['-hide_banner', '-nostats', '-i', arquivo, '-vn', '-ac', '1', '-af',
    'aresample=8000,asetnsamples=n=8000:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-', '-f', 'null', '-'],
  { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const rms = [];
  for (const m of String(r.stdout).matchAll(/RMS_level=(-?[\d.]+|-inf)/g)) rms.push(m[1] === '-inf' ? -90 : Math.max(-90, +m[1]));
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.writeFileSync(cache, JSON.stringify({ tam: st.size, mtime: st.mtimeMs, rms }));
  return rms;
}

// ------------------------------------------------------------------ --texto: transcrição em parágrafos com tempo
if (tem('texto')) {
  const CHAT = lerChat(PASTA), CHAT_S = sinaisChat(CHAT, 0);
  let rms = [];
  try { rms = energiaPorSegundo(path.join(PASTA, CFG.video)); } catch {}
  const ordenado = [...rms].filter((v) => v > -70).sort((a, b) => a - b);
  const p90 = ordenado.length ? ordenado[Math.floor(ordenado.length * 0.9)] : 0;
  // momentos de imagem (motor\visual.mjs): mede 1x (live de 2 h ≈ 2–3 min; o "Editar agora" já mede antes) e guarda em trabalho\visual.json
  let VIS = [];
  if (!tem('sem-imagem')) {
    try {
      let ped = {}; try { ped = JSON.parse(fs.readFileSync(path.join(PASTA, 'pedido.json'), 'utf8')); } catch {}
      let ultimo = -10;
      const v = await medirVisual({ ffmpeg: FFMPEG, arquivo: path.join(PASTA, CFG.video), cache: path.join(PASTA, 'trabalho', 'visual.json'), layout: CFG.layout || ped.layout,
        aoProgresso: (p) => { if (p.pct >= ultimo + 10) { ultimo = p.pct; process.stderr.write(`Medindo a imagem do vídeo: ${p.pct}%\n`); } } });
      VIS = momentosVisuais(v, { rms, quantos: Math.max(15, Math.round(v.d.length / 60 / 3)) });
    } catch (e) { console.log('(Não consegui medir a imagem do vídeo: ' + e.message + ')'); }
  }
  const telaEm = (t0, t1) => VIS.filter((m) => m.t >= t0 - 1 && m.t <= t1 + 1);
  const pico = (t0, t1) => { let m = -90; for (let s = Math.floor(t0); s <= Math.ceil(t1) && s < rms.length; s++) m = Math.max(m, rms[s]); return m; };
  let par = [];
  const solta = () => {
    if (!par.length) return;
    const alto = (rms.length && pico(par[0].t0, par.at(-1).t1) >= p90 ? ' 🔊ALTO' : '') + (CHAT_S && forcaChat(CHAT_S, par[0].t0, par.at(-1).t1) >= 2 ? ' 💬CHAT' : '')
      + (telaEm(par[0].t0, par.at(-1).t1).length ? ' 🎬TELA' : '');
    console.log(`[${mmss(par[0].t0)}–${mmss(par.at(-1).t1)}]${alto} (#${par[0].i}–#${par.at(-1).i}) ${par.map((p) => p.w).join(' ')}`);
    par = [];
  };
  for (const p of PAL) {
    if (par.length && (p.t0 - par.at(-1).t1 > 0.7 || (par.length > 30 && /[.!?]$/.test(par.at(-1).w)) || par.length > 60)) solta();
    par.push(p);
  }
  solta();
  const dur = PAL.at(-1)?.t1 || 0;
  console.log(`\n${PAL.length} palavras · ${mmss(dur)} de fala. Tempos em minutos:segundos (no edicao.json use segundos: 2:05.4 = 125.4).`);
  if (rms.length) {
    // os 10 segundos mais altos (separados por pelo menos 20 s): candidatos a momento forte
    const picos = rms.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]).reduce((l, [i, v]) => (l.length < 10 && l.every(([j]) => Math.abs(j - i) > 20) ? [...l, [i, v]] : l), []);
    console.log('🔊 Picos de áudio (gritos/risadas/empolgação): ' + picos.sort((a, b) => a[0] - b[0]).map(([i]) => mmss(i)).join(' · '));
  }
  // chat da live (motorchat.mjs): o que o PÚBLICO achou forte. O chat reage uns segundos depois: o momento fica um pouco ANTES do pico
  if (CHAT) {
    console.log(`💬 Chat da live: ${CHAT.total} mensagens. Picos (o momento fica ~5–15 s ANTES; "x" = quantas vezes acima do ritmo normal do chat):`);
    for (const p of picosChat(CHAT, CHAT_S, 12)) console.log(`   ${mmss(Math.max(0, p.t - 8))}  ${p.nota.toFixed(1)}x  ${p.exemplos.map((x) => '«' + x + '»').join(' ')}`);
  }
  // momentos de imagem: o que aconteceu NA TELA (o momento já é o da imagem, sem atraso)
  if (VIS.length) {
    console.log('🎬 Momentos de imagem (mudança brusca na tela; 🗣 = a voz reagiu logo depois = sinal forte; mapa/menu/loading também aparecem: confira com folha.mjs --t):');
    for (const m of [...VIS].sort((a, b) => a.t - b.t)) console.log(`   ${mmss(m.t)}  ${TIPOS_VISUAL[m.tipo]}  nota ${m.nota}${m.reacao ? '  🗣 reação' : ''}`);
  }
  // ---- momentos candidatos: janelas de 45 s (a cada 15 s) com nota = fala (densidade) + volume alto + ! e ? ----
  // Só uma AJUDA para não esquecer nenhuma parte da live: a escolha continua sendo pela fala (gancho + ideia completa).
  const durTotal = Math.max(dur, rms.length);
  const JAN = 45, PASSO = 15, notas = [];
  for (let t = 0; t + 20 < durTotal; t += PASSO) {
    const ps = PAL.filter((p) => p.t0 >= t && p.t0 < t + JAN);
    if (ps.length < 25) continue; // pouca fala = não sustenta um corte
    const exclam = ps.filter((p) => /[!?]$/.test(p.w)).length;
    let altos = 0; for (let s = t; s < t + JAN && s < rms.length; s++) if (rms[s] >= p90) altos++;
    const chat = CHAT_S ? forcaChat(CHAT_S, t, t + JAN) : 0;
    const tela = telaEm(t, t + JAN).reduce((s, m) => s + m.nota * (m.reacao ? 1.5 : 0.6), 0);
    notas.push({ t, nota: ps.length / JAN * 10 + altos * 1.5 + exclam * 2 + Math.max(0, chat - 1) * 12 + tela, chat, tela, inicio: ps.slice(0, 10).map((p) => p.w).join(' ') });
  }
  const meta = Math.max(5, Math.round(durTotal / 60 / 6)); // ~1 corte a cada 6 min de vídeo
  const escolhidos = [];
  for (const n of [...notas].sort((a, b) => b.nota - a.nota)) {
    if (escolhidos.length >= meta * 2) break;
    if (escolhidos.every((e) => Math.abs(e.t - n.t) >= JAN)) escolhidos.push(n);
  }
  if (escolhidos.length) {
    console.log(`\n🎯 Momentos candidatos (os ${escolhidos.length} trechos de ${JAN} s com mais fala, empolgação, volume e ação na tela; em ordem de tempo):`);
    for (const e of escolhidos.sort((a, b) => a.t - b.t)) console.log(`   ${mmss(e.t)}–${mmss(e.t + JAN)}  nota ${e.nota.toFixed(0).padStart(3)}${e.chat >= 2 ? '  💬' + e.chat.toFixed(1) + 'x' : ''}${e.tela >= 4 ? '  🎬' : ''}  "${e.inicio}…"`);
  }
  // ---- MELHORES MOMENTOS (corte com "trechos"): janelas CURTAS de 10 s — os pedaços mais fortes para juntar num corte só ----
  let pedT = {}; try { pedT = JSON.parse(fs.readFileSync(path.join(PASTA, 'pedido.json'), 'utf8')); } catch {}
  const compilacao = pedT.modo === 'melhores' || tem('curtos');
  if (compilacao) {
    const J = 10, curtos = [];
    for (let t = 0; t + 4 < durTotal; t += 2.5) {
      const ps = PAL.filter((p) => p.t0 >= t && p.t0 < t + J);
      let altos = 0; for (let s = Math.floor(t); s < t + J && s < rms.length; s++) if (rms[s] >= p90) altos++;
      const exclam = ps.filter((p) => /[!?]$/.test(p.w)).length;
      const chat = CHAT_S ? forcaChat(CHAT_S, t, t + J) : 0;
      const tela = telaEm(t, t + J).reduce((s, m) => s + m.nota * (m.reacao ? 1.5 : 0.6), 0);
      // sem fala também vale (ação, música, efeito): o volume e a tela contam mais que a quantidade de palavras
      curtos.push({ t, nota: Math.min(ps.length, 30) / J * 6 + altos * 3 + exclam * 3 + Math.max(0, chat - 1) * 12 + tela * 1.5, chat, tela, inicio: ps.slice(0, 8).map((p) => p.w).join(' ') });
    }
    const quantos = Math.max(12, Math.min(40, Math.round(durTotal / 25))), melhores = [];
    for (const n of curtos.sort((a, b) => b.nota - a.nota)) {
      if (melhores.length >= quantos) break;
      if (melhores.every((e) => Math.abs(e.t - n.t) >= 15)) melhores.push(n);
    }
    console.log(`\n⚡ MELHORES MOMENTOS — os ${melhores.length} pedaços de ~${J} s mais fortes (para juntar em "trechos" de um corte só; em ordem de tempo):`);
    for (const e of melhores.sort((a, b) => a.t - b.t)) console.log(`   ${mmss(e.t)}–${mmss(e.t + J)}  nota ${e.nota.toFixed(0).padStart(3)}${e.chat >= 2 ? '  💬' + e.chat.toFixed(1) + 'x' : ''}${e.tela >= 4 ? '  🎬' : ''}${e.inicio ? `  "${e.inicio}…"` : '  (sem fala)'}`);
    console.log('Cada pedaço: comece e termine numa frase ou ação completa (ajuste os tempos pela transcrição acima); 4 a 10 pedaços de 3–15 s somando a duração pedida.');
  }
  console.log(`\nMeta com quantidade "auto": ~${compilacao ? '1 vídeo de melhores momentos' : meta + ' cortes (1 a cada ~6 min de vídeo'}; vídeo de ${Math.round(durTotal / 60)} min${compilacao ? '' : ')'}. Procure no vídeo INTEIRO, do começo ao fim.`);
  process.exit(0);
}

const CORTES = CFG.cortes || [];
if (!CORTES.length) { console.log('O edicao.json não tem "cortes". Use --texto para ver a transcrição e escolher os trechos.'); process.exit(1); }
const ORIGEM = path.join(PASTA, CFG.video);
const DIR_SAIDA = path.join(PASTA, 'cortes'), DIR_TRAB = path.join(PASTA, 'trabalho', 'cortes');
fs.mkdirSync(DIR_SAIDA, { recursive: true });
const ARQ_LISTA = path.join(DIR_SAIDA, 'cortes.json');
let lista = { origem: CFG.video, cortes: [] };
try { lista = JSON.parse(fs.readFileSync(ARQ_LISTA, 'utf8')); } catch {}
const so = arg('so') ? new Set(String(arg('so')).split(',').map(Number).filter((x) => x > 0)) : null; // --so 3  ou  --so 7,8,9
// campos do edicao.json que são de cada corte (o resto vale para todos)
const SO_DO_LONGO = ['tipo', 'video', 'correcoes', 'cortes', 'carimbos', 'sons', 'saida', 'palavras', 'narracao', 'narracaoInicio'];
// layout de live (webcam + jogo): do edicao.json ou, se não tiver, do pedido.json (marcado na tela)
let PEDIDO = {};
try { PEDIDO = JSON.parse(fs.readFileSync(path.join(PASTA, 'pedido.json'), 'utf8')); } catch {}
const infoOrigem = String(spawnSync(FFMPEG, ['-hide_banner', '-i', ORIGEM]).stderr);
const resOrigem = infoOrigem.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
const LAY = filtroLayout(CFG.layout || PEDIDO.layout, resOrigem ? +resOrigem[1] : 1920, resOrigem ? +resOrigem[2] : 1080);
if (LAY) console.log(`Layout de live: ${LAY.layout.tipo} (legenda ${LAY.layout.legenda}).`);
const codecs = [['h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '17', '-b:v', '0'], ['h264_qsv', '-global_quality', '18'], ['h264_amf', '-quality', 'quality'], ['libx264', '-preset', 'veryfast', '-crf', '16']];
const rodarNode = (script, pasta) => spawnSync(process.execPath, [path.join(MOTOR, script), '--pasta', pasta], { stdio: 'inherit' }).status === 0;
const falhas = [];
// para a tela: "Corte 2 de 5 · Gravando..." e quanto os outros devem levar (pela média dos que já saíram; no 1º ainda não dá para saber)
const aFazer = CORTES.filter((c, i) => !c.descartado && (!so || so.has(i + 1))).length, tCortes = Date.now(); let nCorte = 0;

for (const [k, c] of CORTES.entries()) {
  const n = k + 1;
  if (so && !so.has(n)) continue;
  const nn = String(n).padStart(2, '0');
  if (!c.descartado) {
    const prefixo = aFazer > 1 ? `Corte ${nCorte + 1} de ${aFazer}` : '', faltamCortes = aFazer - nCorte - 1;
    andar([prefixo, 'Separando o trecho'].filter(Boolean).join(' · '), null, { pasta: PASTA });
    passarAdiante({ pasta: PASTA, prefixo, depois: !faltamCortes ? 0 : nCorte ? (Date.now() - tCortes) / 1000 / nCorte * faltamCortes : null });
    nCorte++;
  }
  // descartado na revisão (tela): some da pasta cortes e da lista (o item fica no edicao.json, para os números não mudarem)
  if (c.descartado) {
    if (fs.existsSync(DIR_SAIDA)) for (const f of fs.readdirSync(DIR_SAIDA)) if (f.startsWith(nn + '-')) fs.rmSync(path.join(DIR_SAIDA, f), { force: true });
    lista.cortes = (lista.cortes || []).filter((x) => x.n !== n);
    continue;
  }
  // MELHORES MOMENTOS: "trechos": [{ inicio, fim }, ...] = vários pedaços do vídeo longo juntos, na ordem da lista, num corte só
  const partes = (Array.isArray(c.trechos) && c.trechos.length ? c.trechos : [{ inicio: c.inicio, fim: c.fim }])
    .map((q) => ({ de: +q.inicio, ate: +q.fim })).filter((q) => q.ate - q.de > 0.3);
  let acum = 0;
  for (const q of partes) { q.novo = acum; acum += q.ate - q.de; } // q.novo = onde o pedaço começa no corte
  const COMP = partes.length > 1;
  const ini = partes.length ? Math.min(...partes.map((q) => q.de)) : NaN, fim = partes.length ? Math.max(...partes.map((q) => q.ate)) : NaN, dur = acum;
  console.log(`\n=== Corte ${n}/${CORTES.length}: ${c.titulo || ''} (${COMP ? `melhores momentos: ${partes.length} trechos juntos` : `${mmss(ini)}–${mmss(fim)}`}, ${dur.toFixed(1)} s)`);
  if (!(dur > 1)) { falhas.push(`corte ${n}: início/fim inválidos`); continue; }
  if (dur > 180) console.log('  Aviso: mais de 3 min — o YouTube Shorts aceita até 3 min; Reels/TikTok ficam melhores com até 90 s.');
  // tempo do vídeo LONGO → tempo do corte (antes de cortar as pausas); fora de todos os trechos = -1
  const parteDe = (t) => partes.findIndex((q) => t >= q.de - 0.01 && t <= q.ate + 0.01);
  const noCorte = (t) => {
    let k = parteDe(t);
    if (k < 0) k = partes.reduce((m, q, i) => (Math.min(Math.abs(q.de - t), Math.abs(q.ate - t)) < Math.min(Math.abs(partes[m].de - t), Math.abs(partes[m].ate - t)) ? i : m), 0);
    const q = partes[k]; return q.novo + Math.min(q.ate - q.de, Math.max(0, t - q.de));
  };
  const dir = path.join(DIR_TRAB, nn);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'trabalho'), { recursive: true });

  // 0) layout normal + vídeo deitado: o recorte 9:16 segue o rosto de quem fala (motor\rosto.mjs). Sem rosto = focoX fixo.
  const encaixe = c.encaixe ?? CFG.encaixe ?? 'cortar';
  const focoFixo = c.focoX ?? CFG.focoX ?? 0.5;
  if (!ANIM && !LAY && resOrigem && encaixe === 'cortar' && (c.seguirRosto ?? CFG.seguirRosto ?? PEDIDO.seguirRosto) !== false) {
    for (const [k, q] of partes.entries()) {
      const falas = PAL.filter((p) => p.t1 > q.de && p.t0 < q.ate).map((p) => ({ t0: p.t0 - q.de, t1: p.t1 - q.de }));
      const quem = COMP ? `  Rosto (trecho ${k + 1})` : '  Rosto';
      try {
        const r = await caminhoRosto({ ffmpeg: FFMPEG, video: ORIGEM, ini: q.de, dur: q.ate - q.de, VW: +resOrigem[1], VH: +resOrigem[2], falas });
        if (r.motivo) console.log(`${quem}: ${r.motivo} → enquadramento fixo (focoX ${focoFixo}).`);
        else {
          q.rosto = r;
          fs.writeFileSync(path.join(dir, 'trabalho', `rosto${k}.cmd`), comandosCrop(r.xs));
          console.log(`${quem}: seguindo ${r.info.pessoas === 1 ? '1 pessoa' : r.info.pessoas + ' pessoas'}${r.info.trocas ? ` (${r.info.trocas} troca(s) de quem fala)` : ''}${r.info.grupo > 0.3 ? ' (juntas na tela quando cabem)' : ''}.`);
        }
      } catch (e) { console.log(`${quem}: não deu para seguir (${e.message}) → enquadramento fixo.`); }
    }
  }
  // na compilação todos os pedaços têm que sair do mesmo tamanho: se algum seguiu o rosto (9:16), os outros cortam fixo no focoX
  const rosto = partes.some((q) => q.rosto);

  // 1) recorta cada trecho do vídeo longo (com reencode: corte exato no quadro); animado: desenha o trecho de novo em pé
  let ok = true;
  const arqParte = (k) => (COMP ? path.join(dir, 'trabalho', `parte${k}.mp4`) : path.join(dir, 'original.mp4'));
  for (const [k, q] of partes.entries()) {
    let feito = false;
    if (ANIM) {
      try { trechoVertical(PASTA, q.de, q.ate, arqParte(k), { zoomVertical: c.zoomVertical ?? CFG.zoomVertical }); feito = true; }
      catch (e) { falhas.push(`corte ${n}: ${e.message}`); ok = false; break; }
    }
    for (const [cod, ...op] of feito ? [] : codecs) {
      const video = LAY ? ['-filter_complex', LAY.filtro, '-map', '[v]', '-r', '30']
        : q.rosto ? ['-filter_complex', `[0:v]fps=30,sendcmd=f=rosto${k}.cmd,crop=${q.rosto.cw}:${q.rosto.ch}:${q.rosto.xs[0]}:0,scale=1080:1920:flags=lanczos,setsar=1[v]`, '-map', '[v]', '-r', '30']
          : rosto ? ['-filter_complex', `[0:v]fps=30,crop=w='trunc(min(iw,ih*9/16)/2)*2':h='trunc(min(ih,iw*16/9)/2)*2':x='(iw-ow)*${focoFixo}':y='(ih-oh)/2',scale=1080:1920:flags=lanczos,setsar=1[v]`, '-map', '[v]', '-r', '30']
            : ['-map', '0:v:0', ...(COMP ? ['-vf', 'fps=30,setsar=1'] : [])];
      // o sendcmd lê o arquivo pela pasta de trabalho (caminho com "E:" quebra o filtro)
      const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', q.de.toFixed(3), '-i', ORIGEM, '-t', (q.ate - q.de).toFixed(3),
        ...video, '-map', '0:a:0?', '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', arqParte(k)], { cwd: path.join(dir, 'trabalho'), windowsHide: true });
      if (r.status === 0) { feito = true; break; }
    }
    if (!feito) { if (ok) falhas.push(`corte ${n}: não consegui recortar o vídeo${COMP ? ` (trecho ${k + 1})` : ''}`); ok = false; break; }
  }
  if (!ok) continue;
  // 1b) compilação: junta os pedaços em original.mp4 (som com um fade de 40 ms em cada emenda, para não estalar)
  if (COMP) {
    const temSom = /Audio:/.test(String(spawnSync(FFMPEG, ['-hide_banner', '-i', arqParte(0)], { windowsHide: true }).stderr));
    const filtros = [], ent = [];
    for (const [k, q] of partes.entries()) {
      const d = q.ate - q.de;
      filtros.push(`[${k}:v]fps=30,setsar=1,format=yuv420p[v${k}]`);
      if (temSom) filtros.push(`[${k}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${d.toFixed(3)},afade=t=in:d=0.04,afade=t=out:st=${Math.max(0, d - 0.04).toFixed(3)}:d=0.04[a${k}]`);
      ent.push(`[v${k}]` + (temSom ? `[a${k}]` : ''));
    }
    filtros.push(`${ent.join('')}concat=n=${partes.length}:v=1:a=${temSom ? 1 : 0}[v]${temSom ? '[a]' : ''}`);
    let juntou = false;
    for (const [cod, ...op] of codecs) {
      const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...partes.flatMap((_, k) => ['-i', arqParte(k)]), '-filter_complex', filtros.join(';'),
        '-map', '[v]', ...(temSom ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '256k'] : []), '-r', '30', '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, 'original.mp4')], { windowsHide: true });
      if (r.status === 0) { juntou = true; break; }
    }
    if (!juntou) { falhas.push(`corte ${n}: não consegui juntar os trechos`); continue; }
    for (const k of partes.keys()) fs.rmSync(arqParte(k), { force: true });
  }

  // 2) palavras de cada trecho, no tempo do corte (já corrigidas)
  const pal = partes.flatMap((q) => PAL.filter((p) => (p.t0 + p.t1) / 2 >= q.de && (p.t0 + p.t1) / 2 <= q.ate)
    .map((p) => ({ w: p.w, t0: +(q.novo + Math.max(0, p.t0 - q.de)).toFixed(3), t1: +(q.novo + Math.min(q.ate - q.de, p.t1 - q.de)).toFixed(3) })));
  fs.writeFileSync(path.join(dir, 'palavras.json'), JSON.stringify({ duracao: dur, corrigido: true, texto: pal.map((p) => p.w).join(' '), palavras: pal }, null, 1));

  // 3) ajustes do corte = os gerais + os dele
  const base = Object.fromEntries(Object.entries(CFG).filter(([chave]) => !SO_DO_LONGO.includes(chave)));
  const cfgCorte = { ...base, corte: true, video: 'original.mp4', focoX: c.focoX ?? CFG.focoX, encaixe, carimbos: [], sons: [] };
  delete cfgCorte.seguirRosto;
  // animado: o som do vídeo pronto já tem narração, música e efeitos (nada de música por cima); o quadro já sai em pé
  if (ANIM) { Object.assign(cfgCorte, { encaixe: 'cortar', focoX: 0.5, musica: false, fundo: { normal: 1, narrando: 1 } }); delete cfgCorte.animado; delete cfgCorte.zoomVertical; }
  if (rosto) Object.assign(cfgCorte, { encaixe: 'cortar', focoX: 0.5, focoY: 0.5 }); // o quadro já sai 9:16 enquadrado no rosto
  if (c.enxugar !== undefined) cfgCorte.enxugar = c.enxugar;
  // ajuste da legenda só deste corte (ex.: "trechos" no tempo do corte, para a legenda sumir onde a cena do animado já escreve a fala)
  if (c.legenda) cfgCorte.legenda = { ...(cfgCorte.legenda || {}), ...c.legenda };
  if (LAY) { // o quadro já sai montado em 9:16: legenda e textos que pulam na altura certa do layout
    Object.assign(cfgCorte, { encaixe: 'cortar', focoX: 0.5, carimboY: CFG.carimboY ?? LAY.carimboY });
    cfgCorte.legenda = { ...(CFG.legenda || {}), y: LAY.legendaY };
  }
  const gravarCfg = () => fs.writeFileSync(path.join(dir, 'edicao.json'), JSON.stringify(cfgCorte, null, 1));
  gravarCfg();

  // 4) cortar pausas (opcional): depois disso os tempos mudam — o mapa converte
  let mapaCorte = (x) => x, durFinal = dur; // tempo do corte antes → depois de cortar as pausas
  if (cfgCorte.enxugar && cfgCorte.enxugar.ativo !== false) {
    if (!rodarNode('enxugar.mjs', dir)) { falhas.push(`corte ${n}: falhou ao cortar as pausas`); continue; }
    const rel = JSON.parse(fs.readFileSync(path.join(dir, 'trabalho', 'enxugar.json'), 'utf8'));
    durFinal = rel.depois;
    mapaCorte = (x) => {
      const s = rel.trechos.find((q) => x >= q.de - 0.05 && x <= q.ate + 0.05) || rel.trechos.reduce((m, q) => (Math.abs(q.de - x) < Math.abs(m.de - x) ? q : m));
      return +(s.novo + Math.min(s.ate - s.de, Math.max(0, x - s.de))).toFixed(3);
    };
  }
  const mapa = (t) => +mapaCorte(noCorte(t)).toFixed(3); // tempo do vídeo LONGO → tempo final do corte

  // 5) textos que pulam (tempo do vídeo longo → tempo do corte) + chamada final
  for (const cb of c.carimbos || []) {
    const k = parteDe(cb.t);
    if (k < 0) { console.log(`  Aviso: carimbo "${cb.txt}" em ${cb.t}s fica fora do corte (${COMP ? 'de todos os trechos' : `${ini}–${fim}`}); ignorado.`); continue; }
    // "ate" não passa do fim do trecho dele (o trecho seguinte da compilação é outro momento do vídeo)
    const ate = cb.ate !== undefined ? mapa(Math.min(+cb.ate, partes[k].ate)) : Math.min(mapa(partes[k].ate), mapa(cb.t) + 2.2);
    cfgCorte.carimbos.push({ ...cb, t: Math.max(0.05, mapa(cb.t)), ate: Math.min(durFinal, ate) });
  }
  for (const s of c.sons || []) if (parteDe(s.t) >= 0) cfgCorte.sons.push({ ...s, t: mapa(s.t) });
  // compilação: cada emenda ganha um whoosh curto + um punch-in leve ("somEmenda": false desliga; ou outro som da lista)
  const somEmenda = c.somEmenda ?? CFG.somEmenda ?? 'whoosh-curto';
  if (COMP && somEmenda !== false) {
    cfgCorte.zooms = [];
    for (const q of partes.slice(1)) {
      const t = mapaCorte(q.novo + 0.01);
      cfgCorte.sons.push({ t: +Math.max(0, t - 0.08).toFixed(3), som: somEmenda, vol: 0.7 });
      cfgCorte.zooms.push({ t: +t.toFixed(3), zoom: 0.06 });
    }
  }
  if (c.chamada) cfgCorte.carimbos.push({ t: +Math.max(0.5, durFinal - 2.2).toFixed(2), txt: c.chamada, cor: 'ouro', som: 'boom', zoom: 0.08, final: true });
  gravarCfg();

  // 6) edita (legenda, carimbos, zoom, sons, música, -14 LUFS)
  if (!rodarNode('editar.mjs', dir)) { falhas.push(`corte ${n}: falhou ao editar`); continue; }

  // 7) entrega: cortes\NN-titulo.mp4 / .srt / .txt
  const nome = `${nn}-${slug(c.titulo) || 'corte'}`;
  for (const f of fs.readdirSync(DIR_SAIDA)) if (f.startsWith(nn + '-') && f !== 'cortes.json') fs.rmSync(path.join(DIR_SAIDA, f), { force: true });
  fs.copyFileSync(path.join(dir, 'video_editado.mp4'), path.join(DIR_SAIDA, nome + '.mp4'));
  if (fs.existsSync(path.join(dir, 'legenda.srt'))) fs.copyFileSync(path.join(dir, 'legenda.srt'), path.join(DIR_SAIDA, nome + '.srt'));
  const post = [c.titulo, '', c.legendaPost || '', '', (c.hashtags || []).map((h) => (String(h).startsWith('#') ? h : '#' + h)).join(' ')].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  fs.writeFileSync(path.join(DIR_SAIDA, nome + '.txt'), post + '\n', 'utf8');
  const item = { n, titulo: c.titulo || `Corte ${n}`, arquivo: `cortes/${nome}.mp4`, srt: `cortes/${nome}.srt`, txt: `cortes/${nome}.txt`, inicio: ini, fim, ...(COMP ? { trechos: partes.map((q) => ({ inicio: q.de, fim: q.ate })) } : {}), duracao: +duracaoDe(path.join(DIR_SAIDA, nome + '.mp4'), durFinal).toFixed(2), legendaPost: c.legendaPost || '', hashtags: c.hashtags || [] };
  lista.cortes = (lista.cortes || []).filter((x) => x.n !== n);
  lista.cortes.push(item);
  console.log(`  Pronto: cortes\\${nome}.mp4 (${durFinal.toFixed(1)} s)`);
}

// lista final (só os cortes que ainda existem no edicao.json)
lista.origem = CFG.video;
lista.cortes = (lista.cortes || []).filter((x) => x.n <= CORTES.length && fs.existsSync(path.join(PASTA, x.arquivo))).sort((a, b) => a.n - b.n);
lista.geradoEm = new Date().toISOString();
fs.writeFileSync(ARQ_LISTA, JSON.stringify(lista, null, 1));
console.log(`\n${lista.cortes.length} corte(s) em ${DIR_SAIDA}`);
if (falhas.length) { console.log('Problemas:\n- ' + falhas.join('\n- ')); process.exit(1); }

/** duração real do arquivo (com vinhetas da marca, se tiver) */
function duracaoDe(arq, padrao) {
  const m = String(spawnSync(FFMPEG, ['-hide_banner', '-i', arq], { windowsHide: true }).stderr).match(/Duration: (\d+):(\d+):([\d.]+)/);
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : padrao;
}
