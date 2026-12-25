// =====================================================================================
// VolktraEditor — ROSTO SEMPRE ENQUADRADO: no corte 9:16 de um vídeo deitado (podcast, conversa, vlog), o recorte
// SEGUE o rosto de quem fala, quadro a quadro. Tudo local e grátis: detector de rosto UltraFace (motor\modelos\rosto-rfb640.onnx,
// licença MIT) no onnxruntime-node (já vem com o Whisper) + ffmpeg. Sem IA paga, sem Python.
//
// Como funciona:
//   1. lê o trecho a 10 quadros/s em 640 px e acha os rostos 5x por segundo (~6 s de conta por minuto de corte);
//   2. liga os rostos de um quadro ao outro (trilhas = pessoas). Só vale pessoa que aparece em boa parte do trecho e com rosto
//      grande (≥ 10% da altura): rosto pequeno no canto = webcam de live (use um layout) e rosto que aparece e some = personagem de jogo;
//   3. quem fala = a pessoa cuja BOCA mexe mais enquanto há fala no palavras.json (o movimento da cabeça inteira é descontado);
//   4. câmera: segue a pessoa com suavidade (zona morta: não treme com qualquer movimento); troca de quem fala = corte seco para
//      a outra pessoa (como numa edição de podcast); duas pessoas que cabem juntas no 9:16 = enquadra as duas.
// Devolve a posição x do recorte em cada quadro de saída; o cortes.mjs aplica com sendcmd + crop no mesmo passo do recorte.
//
// Teste no terminal:  node motor\rosto.mjs --pasta video-X --de 120 --ate 160   (mostra pessoas, trocas e onde ficou o recorte)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RAIZ } from './dependencias.mjs';

export const MODELO_ROSTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'modelos', 'rosto-rfb640.onnx');
const MW = 640, MH = 480;      // entrada do detector
const QPS = 10;                // quadros por segundo lidos (a boca é medida em todos; rostos em metade deles)
const LIMIAR = 0.7;            // confiança mínima de um rosto
const ALTURA_MIN = 0.10;       // rosto menor que isso (fração da altura do vídeo) não é seguido
const PRESENCA_MIN = 0.3;      // a pessoa precisa aparecer em 30% do trecho

let SESSAO = null;
async function carregar() {
  if (SESSAO) return SESSAO;
  if (!fs.existsSync(MODELO_ROSTO)) return null;
  const ort = createRequire(path.join(RAIZ, 'package.json'))('onnxruntime-node');
  SESSAO = { ort, s: await ort.InferenceSession.create(MODELO_ROSTO, { logSeverityLevel: 3 }), buf: new Float32Array(3 * MW * MH) };
  return SESSAO;
}

const iou = (a, b) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return 0;
  const i = w * h; return i / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i);
};

/** rostos de um quadro rgb (dw x dh, encaixado no canto da entrada 640x480). Caixas em frações do quadro do vídeo. */
async function detectar(S, rgb, dw, dh) {
  const P = MW * MH, d = S.buf; // o que sobra da entrada fica 0 (= cinza médio)
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const i = (y * dw + x) * 3, j = y * MW + x;
    d[j] = (rgb[i] - 127) / 128; d[P + j] = (rgb[i + 1] - 127) / 128; d[2 * P + j] = (rgb[i + 2] - 127) / 128;
  }
  const out = await S.s.run({ [S.s.inputNames[0]]: new S.ort.Tensor('float32', d, [1, 3, MH, MW]) });
  const sc = out.scores.data, bx = out.boxes.data, cand = [];
  for (let i = 0; i < sc.length / 2; i++) {
    const p = sc[i * 2 + 1]; if (p < LIMIAR) continue;
    cand.push({ p, x0: bx[i * 4] * MW / dw, y0: bx[i * 4 + 1] * MH / dh, x1: bx[i * 4 + 2] * MW / dw, y1: bx[i * 4 + 3] * MH / dh });
  }
  const finais = [];
  for (const c of cand.sort((a, b) => b.p - a.p)) if (finais.every((f) => iou(f, c) < 0.3)) finais.push(c);
  return finais.map((f) => ({ cx: (f.x0 + f.x1) / 2, cy: (f.y0 + f.y1) / 2, w: f.x1 - f.x0, h: f.y1 - f.y0, p: f.p })).filter((f) => f.h >= 0.03 && f.cx > 0 && f.cx < 1);
}

/** rostos de uma imagem parada (rgb de no máximo 640x480), para o recorte.mjs; sem o detector = nenhum */
export async function detectarRostos(rgb, w, h) { const S = await carregar(); return S ? detectar(S, rgb, w, h) : []; }

/** volume da voz em dB, 10 vezes por segundo (o mesmo trecho) */
function envelopeVoz(ffmpeg, video, ini, dur) {
  return new Promise((ok) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', ini.toFixed(3), '-i', video, '-t', dur.toFixed(3), '-vn', '-ac', '1', '-ar', '8000', '-af', 'highpass=f=120,lowpass=f=3500', '-f', 's16le', '-'], { windowsHide: true });
    const partes = []; p.stdout.on('data', (b) => partes.push(b)); p.stderr.resume();
    p.on('error', () => ok(null));
    p.on('close', () => {
      const b = Buffer.concat(partes), N = 800, out = [];
      for (let o = 0; o + N * 2 <= b.length; o += N * 2) { let s = 0; for (let i = 0; i < N; i++) { const v = b.readInt16LE(o + i * 2) / 32768; s += v * v; } out.push(10 * Math.log10(s / N + 1e-9)); }
      ok(out.length ? out : null);
    });
  });
}

/** movimento médio (0–255) de uma região do rosto entre dois quadros cinza */
function mexeu(a, b, dw, dh, x0, y0, x1, y1) {
  const X0 = Math.max(0, Math.floor(x0 * dw)), X1 = Math.min(dw, Math.ceil(x1 * dw));
  const Y0 = Math.max(0, Math.floor(y0 * dh)), Y1 = Math.min(dh, Math.ceil(y1 * dh));
  let s = 0, q = 0;
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { s += Math.abs(a[y * dw + x] - b[y * dw + x]); q++; }
  return q ? s / q : 0;
}
const mediana = (v) => { const o = [...v].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; };

/**
 * caminho do recorte que segue o rosto de quem fala.
 *   video, ini, dur   trecho do vídeo (segundos)
 *   VW, VH            tamanho do vídeo; W, H, FPS = saída (1080x1920, 30)
 *   falas             [{ t0, t1 }] no tempo do trecho (palavras faladas)
 * Devolve { cw, ch, xs (x do recorte por quadro de saída), info } ou { motivo } quando não dá para seguir.
 */
export async function caminhoRosto({ ffmpeg, video, ini, dur, VW, VH, W = 1080, H = 1920, FPS = 30, falas = [] }) {
  if (!(VW / VH > (W / H) * 1.15)) return { motivo: 'o vídeo já é em pé (não precisa seguir)' };
  const S = await carregar();
  if (!S) return { motivo: 'falta o detector de rosto (motor\\modelos\\rosto-rfb640.onnx)' };
  const cw = Math.min(VW - (VW % 2), Math.round(VH * W / H / 2) * 2), ch = VH - (VH % 2);
  const esc = Math.min(MW / VW, MH / VH), dw = Math.round(VW * esc / 2) * 2, dh = Math.round(VH * esc / 2) * 2;

  // ---- 1) lê o trecho e acha os rostos; 2) liga em trilhas; boca × testa a cada quadro
  const proc = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-ss', ini.toFixed(3), '-i', video, '-t', dur.toFixed(3), '-an', '-sn',
    '-vf', `fps=${QPS},scale=${dw}:${dh}:flags=bilinear,format=rgb24`, '-f', 'rawvideo', '-'], { windowsHide: true });
  proc.stderr.resume();
  const TAM = dw * dh * 3, trilhas = [];
  let resto = Buffer.alloc(0), k = 0, cinzaAnt = null, nDet = 0;
  const associar = (faces) => {
    const livres = new Set(trilhas.filter((t) => k - t.ultimo <= QPS * 1.5));
    for (const f of faces.sort((a, b) => b.h - a.h)) {
      let melhor = null, dm = Infinity;
      for (const t of livres) {
        const u = t.ult, dist = Math.hypot((f.cx - u.cx) * VW, (f.cy - u.cy) * VH), lim = 0.9 * Math.max(f.h, u.h) * VH;
        if (dist < lim && f.h / u.h > 0.5 && f.h / u.h < 2 && dist < dm) { dm = dist; melhor = t; }
      }
      if (!melhor) { melhor = { id: trilhas.length, pts: new Map(), boca: new Map(), ultimo: k, ult: f }; trilhas.push(melhor); }
      livres.delete(melhor);
      melhor.pts.set(k, f); melhor.ult = f; melhor.ultimo = k;
    }
  };
  const umQuadro = async (rgb) => {
    const cinza = new Uint8Array(dw * dh);
    for (let i = 0; i < dw * dh; i++) cinza[i] = (rgb[i * 3] * 77 + rgb[i * 3 + 1] * 150 + rgb[i * 3 + 2] * 29) >> 8;
    if (k % 2 === 0) { associar(await detectar(S, rgb, dw, dh)); nDet++; }
    if (cinzaAnt) for (const t of trilhas) {
      if (k - t.ultimo > 2) continue;
      const f = t.ult;
      const boca = mexeu(cinza, cinzaAnt, dw, dh, f.cx - f.w * 0.3, f.cy + f.h * 0.12, f.cx + f.w * 0.3, f.cy + f.h * 0.45);
      const testa = mexeu(cinza, cinzaAnt, dw, dh, f.cx - f.w * 0.3, f.cy - f.h * 0.4, f.cx + f.w * 0.3, f.cy - f.h * 0.08);
      t.boca.set(k, Math.max(0, boca - testa * 0.8));
    }
    cinzaAnt = cinza; k++;
  };
  const voz = envelopeVoz(ffmpeg, video, ini, dur);
  for await (const pedaco of proc.stdout) {
    resto = resto.length ? Buffer.concat([resto, pedaco]) : pedaco;
    let o = 0;
    for (; o + TAM <= resto.length; o += TAM) await umQuadro(resto.subarray(o, o + TAM));
    resto = Buffer.from(resto.subarray(o));
  }
  await new Promise((ok) => (proc.exitCode !== null ? ok() : proc.on('close', ok)));
  const K = k;
  const VOZ = await voz;
  if (!K) return { motivo: 'não consegui ler o trecho do vídeo' };

  // ---- pessoas que valem (presentes, rosto grande, fora do canto)
  const emCanto = (cx, cy) => (cx < 0.22 || cx > 0.78) && (cy < 0.32 || cy > 0.68);
  const pessoas = trilhas.map((t) => {
    const caixas = [...t.pts.values()];
    return { t, presenca: t.pts.size / Math.max(1, nDet), h: mediana(caixas.map((f) => f.h)), cx: mediana(caixas.map((f) => f.cx)), cy: mediana(caixas.map((f) => f.cy)) };
  });
  const validas = pessoas.filter((p) => p.presenca >= PRESENCA_MIN && p.h >= ALTURA_MIN && !(p.h < 0.16 && emCanto(p.cx, p.cy)));
  if (!validas.length) {
    const peq = pessoas.some((p) => p.presenca >= PRESENCA_MIN);
    return { motivo: peq ? 'só rostos pequenos ou no canto (webcam? use um layout de live)' : 'nenhum rosto fixo no trecho' };
  }

  // posição de cada pessoa em cada quadro lido (interpola entre as detecções; buraco > 1,5 s = não está na tela)
  for (const p of validas) {
    const ks = [...p.t.pts.keys()].sort((a, b) => a - b);
    p.x = new Array(K).fill(null); p.box = new Array(K).fill(null);
    for (let j = 0; j < ks.length; j++) {
      const a = ks[j], b = ks[j + 1], fa = p.t.pts.get(a);
      p.x[a] = fa.cx; p.box[a] = fa;
      if (b !== undefined && b - a <= QPS * 1.5) {
        const fb = p.t.pts.get(b);
        for (let q = a + 1; q < b; q++) { const u = (q - a) / (b - a); p.x[q] = fa.cx + (fb.cx - fa.cx) * u; p.box[q] = { ...fa, cx: p.x[q] }; }
      } else for (let q = a + 1; q < Math.min(K, a + 3); q++) { p.x[q] = fa.cx; p.box[q] = fa; }
    }
    // boca levemente suavizada (0,3 s)
    const bruto = Array.from({ length: K }, (_, q) => p.t.boca.get(q) ?? 0);
    p.boca = bruto.map((_, q) => (bruto[Math.max(0, q - 1)] + bruto[q] + bruto[Math.min(K - 1, q + 1)]) / 3);
  }
  // quanto a boca de cada pessoa ACOMPANHA a voz (correlação em ±3 s). Quem mastiga, ri calado ou mexe a cabeça não acompanha.
  // Sem áudio: usa só o quanto a boca mexe.
  const J = QPS * 3;
  const corr = (a, b, q) => {
    const i0 = Math.max(0, q - J), i1 = Math.min(K - 1, q + J), n = i1 - i0 + 1;
    let ma = 0, mb = 0; for (let i = i0; i <= i1; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    let sab = 0, saa = 0, sbb = 0; for (let i = i0; i <= i1; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return saa > 1e-6 && sbb > 1e-6 ? sab / Math.sqrt(saa * sbb) : 0;
  };
  const temVoz = VOZ && VOZ.length >= K * 0.8 && Math.max(...VOZ) - Math.min(...VOZ) > 6;
  for (const p of validas) {
    p.nota = new Float32Array(K);
    for (let q = 0; q < K; q++) p.nota[q] = p.x[q] === null ? -9 : temVoz ? corr(p.boca, VOZ, q) : p.boca[q];
  }

  if (process.env.ROSTO_DEBUG) for (const p of validas) { const l = []; for (let a = 0; a < K; a += QPS * 3) { const j = p.nota.slice(a, a + QPS * 3); l.push((j.reduce((s, x) => s + x, 0) / j.length).toFixed(2)); } console.log('nota', p.cx.toFixed(2), l.join(' ')); }
  // ---- 3) quem fala
  const falando = new Uint8Array(K);
  for (const w of falas) for (let q = Math.max(0, Math.floor((w.t0 - 0.1) * QPS)); q <= Math.min(K - 1, Math.ceil((w.t1 + 0.1) * QPS)); q++) falando[q] = 1;
  validas.sort((a, b) => b.presenca - a.presenca);
  const q0 = Math.max(0, falando.indexOf(1));
  let atual = validas.reduce((m, p) => (p.x[q0] !== null && p.nota[Math.min(K - 1, q0 + J)] > (m.x[q0] !== null ? m.nota[Math.min(K - 1, q0 + J)] : -9) ? p : m), validas[0]), cand = null, candDesde = 0, desde = -99, trocas = 0, grupo = 0;
  const alvo = new Array(K).fill(null), corte = new Uint8Array(K);
  for (let q = 0; q < K; q++) {
    const vis = validas.filter((p) => p.x[q] !== null);
    if (!vis.length) { alvo[q] = q ? alvo[q - 1] : null; continue; }
    if (!vis.includes(atual)) { // quem estava some: vai para quem está na tela (sem contar como troca de fala)
      const ultimaVez = atual.x.slice(0, q).findLastIndex((x) => x !== null);
      if (q - ultimaVez > QPS) { atual = vis[0]; corte[q] = 1; desde = q; }
    }
    if (falando[q] && vis.length > 1 && vis.includes(atual)) {
      const lider = vis.reduce((m, p) => (p.nota[q] > m.nota[q] ? p : m));
      if (lider !== atual && (temVoz ? lider.nota[q] > atual.nota[q] + 0.15 && lider.nota[q] > 0.2 : lider.nota[q] > atual.nota[q] * 1.4 + 0.3)) {
        if (cand !== lider) { cand = lider; candDesde = q; }
        if (q - candDesde >= QPS * 0.8 && q - desde >= QPS * 1.5) { atual = lider; desde = q; trocas++; corte[q] = 1; cand = null; }
      } else cand = null;
    }
    // todos os que estão na tela cabem juntos no 9:16? enquadra o grupo
    const x0 = Math.min(...vis.map((p) => (p.box[q].cx - p.box[q].w * 0.75) * VW)), x1 = Math.max(...vis.map((p) => (p.box[q].cx + p.box[q].w * 0.75) * VW));
    if (vis.length > 1 && x1 - x0 <= cw * 0.92) { alvo[q] = (x0 + x1) / 2; grupo++; corte[q] = 0; }
    else alvo[q] = (atual.x[q] ?? vis[0].x[q]) * VW;
  }
  const primeiro = alvo.find((x) => x !== null) ?? VW / 2;
  for (let q = 0; q < K; q++) if (alvo[q] === null) alvo[q] = primeiro;

  // ---- 4) câmera a 30 quadros/s: segue com suavidade, corte seco na troca de quem fala
  const F = Math.max(1, Math.round(dur * FPS)), meio = cw / 2, zona = cw * 0.06;
  const prender = (x) => Math.min(VW - meio, Math.max(meio, x));
  const xs = new Int32Array(F);
  let cam = prender(alvo[0]), qAnt = -1;
  for (let f = 0; f < F; f++) {
    const q = Math.min(K - 1, Math.floor(f / FPS * QPS));
    const t = prender(alvo[q]);
    if (q !== qAnt && corte[q]) cam = t;
    else { const dif = t - cam; if (Math.abs(dif) > zona) cam += (dif - Math.sign(dif) * zona) * 0.08; }
    qAnt = q;
    xs[f] = Math.round(cam - meio);
  }
  return {
    cw, ch, xs,
    info: { pessoas: validas.length, trocas, grupo: +(grupo / K).toFixed(2), presenca: validas.map((p) => +p.presenca.toFixed(2)), rostoAltura: validas.map((p) => +p.h.toFixed(2)) },
  };
}

/** arquivo do sendcmd do ffmpeg (só as mudanças de x) */
export function comandosCrop(xs, FPS = 30) {
  let s = '', ant = null;
  for (let f = 0; f < xs.length; f++) if (xs[f] !== ant) { s += `${(f / FPS).toFixed(4)} crop x ${xs[f]};\n`; ant = xs[f]; }
  return s;
}

// ------------------------------------------------------------------ terminal (teste)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { exigirFfmpeg, resolverPasta } = await import('./dependencias.mjs');
  const { spawnSync } = await import('node:child_process');
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const PASTA = resolverPasta(arg('pasta', '.'));
  let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(PASTA, 'edicao.json'), 'utf8')); } catch {}
  const video = path.join(PASTA, arg('video', CFG.video || 'original.mp4'));
  const FF = exigirFfmpeg();
  const m = String(spawnSync(FF, ['-hide_banner', '-i', video], { windowsHide: true }).stderr).match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
  if (!m) { console.log('Não consegui ler o vídeo ' + video); process.exit(1); }
  const de = +arg('de', 0), ate = +arg('ate', de + 30);
  let falas = []; try { falas = JSON.parse(fs.readFileSync(path.join(PASTA, 'palavras.json'), 'utf8')).palavras.filter((p) => p.t0 >= de && p.t1 <= ate).map((p) => ({ t0: p.t0 - de, t1: p.t1 - de })); } catch {}
  const t0 = Date.now();
  const r = await caminhoRosto({ ffmpeg: FF, video, ini: de, dur: ate - de, VW: +m[1], VH: +m[2], falas });
  if (r.motivo) { console.log('Sem seguir o rosto: ' + r.motivo); process.exit(0); }
  console.log(`Recorte ${r.cw}x${r.ch} · ${JSON.stringify(r.info)} · ${((Date.now() - t0) / 1000).toFixed(1)} s de conta`);
  for (let s = 0; s < r.xs.length; s += 30 * 2) console.log(`  ${(s / 30).toFixed(0).padStart(4)} s  x=${r.xs[s]}`);
}
