// =====================================================================================
// VolktraEditor — PESSOA NA CÂMERA: trocar o fundo e esconder o rosto. Tudo local e grátis, sem Python e sem IA paga.
//   - recorte da pessoa: MODNet (Xenova/modnet, ~25 MB, baixado 1x para modelos-voz\), chamado direto no onnxruntime-node
//     numa cópia pequena (384x224) do vídeo, a cada 2 quadros (~30 ms cada) → máscara em trabalho\fundo\mascara.mkv;
//   - rosto: detector UltraFace (motor\modelos\rosto-rfb640.onnx, o mesmo do rosto.mjs), 5x por segundo, suavizado;
//   - a montagem (pessoa por cima do fundo novo + mosaico/borrão no rosto, que segue a pessoa) é toda no ffmpeg
//     (maskedmerge + sendcmd). Vídeo de 36 s ≈ 30–40 s no total (antes, em JavaScript puro, levava ~20 min).
// Sai trabalho\fundo.mp4 (30 fps, tamanho da saída, já com o "recorte" aplicado, com o som do original); o editar.mjs usa como
// "video" (no edicao.json: "video": "trabalho/fundo.mp4" e "recorte": false). Se nada mudou, não refaz (trabalho\fundo\chave.json).
//
// Uso:
//   node motor\fundo.mjs --pasta video-X [--de original.mp4] [--fundo volktra|preto|desfocado|nenhum] [--rosto mosaico|borrao|nenhum]
//                        [--previa 12.5]   (só um quadro: trabalho\fundo-previa.jpg)   [--forcar]
// Opções (nesta ordem): linha de comando > edicao.json "fundoNovo" > pedido.json "fundoNovo":
//   { "tipo": "volktra"|"preto"|"desfocado"|false, "rosto": "mosaico"|"borrao"|false, "margem": 1.5, "bloco": 0 (auto),
//     "marca": false (fundo volktra sem logo e sem o nome VOLKTRA; terminal: --sem-marca),
//     "limpeza": 0.45 (0–0.7; tira pedaços do fundo real que vazam ao lado da pessoa: corta o meio transparente da máscara
//                 e apaga pedaços soltos, longe do corpo; 0 = desligado) }
//   ("mosaico": false, do formato antigo, = sem esconder o rosto)
// Lê "recorte" {x,y,w,h} (área usada) e "orientacao" (horizontal = 1920x1080) do edicao.json ou do pedido.json.
// Saída para máquina: PROGRESSO {json} e FIM {json}; o fim de verdade é o código de saída.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { exigirFfmpeg, resolverPasta, RAIZ } from './dependencias.mjs';
import { MODELO_ROSTO } from './rosto.mjs';
import { andar } from './andamento.mjs';

const FFMPEG = exigirFfmpeg();
const req = createRequire(path.join(RAIZ, 'package.json'));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const tem = (n) => process.argv.includes('--' + n);
const PASTA = resolverPasta(arg('pasta', '.'));
const TRAB = path.join(PASTA, 'trabalho'), DIR = path.join(TRAB, 'fundo');
fs.mkdirSync(DIR, { recursive: true });
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(PASTA, f), 'utf8').replace(/^﻿/, '')); } catch { return {}; } };
const CFG = lerJson('edicao.json'), PED = lerJson('pedido.json');
const OPC = { ...(PED.fundoNovo || {}), ...(CFG.fundoNovo || {}) };
const videoCfg = CFG.video && !/^trabalho/.test(CFG.video) ? CFG.video : null;
const ENTRADA = arg('de', videoCfg || (PED.videos?.length > 1 ? 'juntado.mp4' : PED.videos?.[0]) || 'original.mp4');
const SAIDA = path.join(PASTA, arg('saida', 'trabalho/fundo.mp4'));
const HORIZ = (CFG.orientacao || PED.orientacao) === 'horizontal';
const W = HORIZ ? 1920 : 1080, H = HORIZ ? 1080 : 1920, FPS = 30;
const norm = (v, lista, padrao) => (v === false || v === 'nenhum' || v === 'nao' ? false : lista.includes(v) ? v : padrao);
const TIPO = norm(arg('fundo', OPC.tipo), ['volktra', 'preto', 'desfocado'], 'volktra');
const ROSTO = norm(arg('rosto', OPC.rosto ?? (OPC.mosaico === false ? false : 'mosaico')), ['mosaico', 'borrao'], 'mosaico');
const PREVIA = arg('previa', null);
// "marca": false = fundo volktra sem a logo e sem o nome VOLKTRA nos textos do HUD (só o visual futurista preto e verde)
const MARCA = !tem('sem-marca') && OPC.marca !== false;
if (!TIPO && !ROSTO) { console.log('Nada a fazer (sem troca de fundo e sem esconder o rosto).'); process.exit(0); }

// ------------------------------------------------------------------ vídeo de entrada e recorte
const ARQ = path.join(PASTA, ENTRADA);
if (!fs.existsSync(ARQ)) { console.error('Não achei o vídeo: ' + ENTRADA); process.exit(1); }
const info = String(spawnSync(FFMPEG, ['-hide_banner', '-i', ARQ], { windowsHide: true }).stderr);
const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
if (!md) { console.error('Não consegui ler o vídeo: ' + ENTRADA); process.exit(1); }
const DUR = +md[1] * 3600 + +md[2] * 60 + +md[3];
const res = info.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
let VW = +res[1], VH = +res[2];
if (/rotate\s*:\s*(90|270|-90)/.test(info) || /rotation of -?90/.test(info)) [VW, VH] = [VH, VW];
const TEM_AUDIO = /Stream #.*Audio:/.test(info);
// "recorte": false no edicao.json quer dizer "o editar.mjs não recorta de novo" (este script já recortou): a área vem do pedido
const rec = CFG.recorte && typeof CFG.recorte === 'object' ? CFG.recorte : PED.recorte;
let crop = '';
if (rec && typeof rec === 'object') {
  const par = (n) => Math.max(16, Math.floor(n / 2) * 2);
  const cw = par(VW * rec.w), ch = par(VH * rec.h);
  const cx = Math.max(0, Math.min(VW - cw, Math.round(VW * rec.x))), cy = Math.max(0, Math.min(VH - ch, Math.round(VH * rec.y)));
  crop = `crop=${cw}:${ch}:${cx}:${cy},`;
  console.log(`Área usada: ${cw}x${ch} em (${cx}, ${cy}) do vídeo ${VW}x${VH}.`);
  if (Math.min(cw, ch) < Math.min(W, H) * 0.75) console.log(`Aviso: a área tem só ${cw}x${ch} e vai ser ampliada para ${W}x${H} (fica menos nítida).`);
}
// a imagem da saída: área (ou vídeo inteiro) preenchendo W x H
const ENQ = `${crop}fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1`;
// cópia pequena para o recorte da pessoa e o rosto; máscara do MODNet (múltiplos de 32)
const SW = HORIZ ? 640 : 360, SH = HORIZ ? 360 : 640;
const MW = HORIZ ? 384 : 224, MH = HORIZ ? 224 : 384;
const t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000);
const progresso = (d) => {
  console.log('PROGRESSO ' + JSON.stringify({ ...d, segundos: seg() }));
  andar(d.etapa === 'analise' ? 'Recortando a pessoa' : 'Montando o fundo novo', d.pct, { pasta: PASTA, restante: d.restante, depois: d.etapa === 'analise' ? null : 0, tipo: 'preparo' });
};

// ------------------------------------------------------------------ não refaz o que já está pronto
const CHAVE = JSON.stringify({ v: 3, ENTRADA, crop, W, H, TIPO, ROSTO, MARCA, limpeza: +OPC.limpeza || 0, margem: OPC.margem ?? 1.5, bloco: OPC.bloco || 0, tam: fs.statSync(ARQ).size, mt: Math.round(fs.statSync(ARQ).mtimeMs) });
const ARQ_CHAVE = path.join(DIR, 'chave.json');
if (!PREVIA && !tem('forcar') && fs.existsSync(SAIDA) && fs.existsSync(ARQ_CHAVE) && fs.readFileSync(ARQ_CHAVE, 'utf8') === CHAVE) {
  console.log(`Já pronto: ${path.relative(RAIZ, SAIDA)} (nada mudou).`);
  console.log('FIM ' + JSON.stringify({ saida: path.relative(PASTA, SAIDA), refeito: false }));
  process.exit(0);
}

// ------------------------------------------------------------------ leitura de quadros (rgb24) por um ffmpeg
function lerQuadros(vf, w, h, extra = []) {
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...extra, '-i', ARQ, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true });
  p.stderr.resume();
  const T = w * h * 3; let partes = [], tam = 0, fim = false, espera = null;
  p.stdout.on('data', (b) => { partes.push(b); tam += b.length; if (tam >= T * 8) p.stdout.pause(); if (espera) { const e = espera; espera = null; e(); } });
  p.stdout.on('end', () => { fim = true; if (espera) { const e = espera; espera = null; e(); } });
  return {
    async proximo() {
      while (tam < T && !fim) await new Promise((ok) => { espera = ok; });
      if (tam < T) return null;
      const b = partes.length === 1 ? partes[0] : Buffer.concat(partes);
      const q = Buffer.from(b.subarray(0, T)), resto = b.subarray(T);
      partes = resto.length ? [resto] : []; tam = resto.length;
      if (tam < T * 8) p.stdout.resume();
      return q;
    },
    parar() { try { p.kill(); } catch {} },
  };
}

// ------------------------------------------------------------------ modelos
const ort = req('onnxruntime-node');
let SEG = null, DET = null;
async function carregarModelos() {
  if (TIPO) {
    const arq = path.join(RAIZ, 'modelos-voz', 'Xenova', 'modnet', 'onnx', 'model.onnx');
    const { baixarModelo, comModeloSaudavel } = await import('./dependencias.mjs');
    // 1ª vez: baixa para a mesma pasta dos modelos do Whisper (gravação segura: arquivo pela metade nunca fica)
    const baixar = async () => {
      if (!fs.existsSync(arq)) console.log('Baixando o modelo de recorte de pessoa (MODNet, ~25 MB, só na 1ª vez)...');
      await baixarModelo('Xenova/modnet', ['config.json', 'preprocessor_config.json', 'onnx/model.onnx']);
    };
    await baixar();
    // arquivo estragado → apaga e baixa de novo
    SEG = await comModeloSaudavel('Xenova/modnet', () => ort.InferenceSession.create(arq, { logSeverityLevel: 3 }), undefined, baixar);
  }
  if (ROSTO) DET = await ort.InferenceSession.create(MODELO_ROSTO, { logSeverityLevel: 3 });
}
// MODNet: pequena (SW x SH) → (MW x MH) bilinear, normalizada para -1..1; devolve a máscara 0–1 (MW x MH)
const entradaSeg = new Float32Array(3 * MW * MH);
async function mascara(peq) {
  const P = MW * MH, fx = SW / MW, fy = SH / MH;
  for (let y = 0; y < MH; y++) {
    const sy = Math.min(SH - 1, (y + 0.5) * fy - 0.5), y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(SH - 1, y0 + 1), ay = sy - y0;
    for (let x = 0; x < MW; x++) {
      const sx = Math.min(SW - 1, (x + 0.5) * fx - 0.5), x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(SW - 1, x0 + 1), ax = sx - x0;
      const a = (y0 * SW + x0) * 3, b = (y0 * SW + x1) * 3, c = (y1 * SW + x0) * 3, d = (y1 * SW + x1) * 3, j = y * MW + x;
      for (let k = 0; k < 3; k++) {
        const v = (peq[a + k] * (1 - ax) + peq[b + k] * ax) * (1 - ay) + (peq[c + k] * (1 - ax) + peq[d + k] * ax) * ay;
        entradaSeg[k * P + j] = v / 127.5 - 1;
      }
    }
  }
  const out = await SEG.run({ [SEG.inputNames[0]]: new ort.Tensor('float32', entradaSeg, [1, 3, MH, MW]) });
  return Float32Array.from(out[SEG.outputNames[0]].data);
}
// UltraFace: a cópia pequena encaixada em 640x480 (sem esticar); devolve o melhor rosto em fração do quadro
const FW = 640, FH = 480, kF = Math.min(FW / SW, FH / SH), dw = Math.round(SW * kF), dh = Math.round(SH * kF);
const entradaDet = new Float32Array(3 * FW * FH);
async function rosto(peq) {
  const P = FW * FH, d = entradaDet; d.fill(0);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(SH - 1, Math.floor(y / kF));
    for (let x = 0; x < dw; x++) {
      const i = (sy * SW + Math.min(SW - 1, Math.floor(x / kF))) * 3, j = y * FW + x;
      d[j] = (peq[i] - 127) / 128; d[P + j] = (peq[i + 1] - 127) / 128; d[2 * P + j] = (peq[i + 2] - 127) / 128;
    }
  }
  const out = await DET.run({ [DET.inputNames[0]]: new ort.Tensor('float32', d, [1, 3, FH, FW]) });
  const sc = out.scores.data, bx = out.boxes.data; let m = null;
  for (let i = 0; i < sc.length / 2; i++) {
    const p = sc[i * 2 + 1]; if (p < 0.6 || (m && p <= m.p)) continue;
    m = { p, x0: bx[i * 4] * FW / dw, y0: bx[i * 4 + 1] * FH / dh, x1: bx[i * 4 + 2] * FW / dw, y1: bx[i * 4 + 3] * FH / dh };
  }
  return m ? { cx: (m.x0 + m.x1) / 2, cy: (m.y0 + m.y1) / 2, w: m.x1 - m.x0, h: m.y1 - m.y0 } : null;
}
/** rostos achados de tempos em tempos → um por quadro (interpola, segura nas pontas, suaviza; o tamanho só cresce depressa) */
function rostosPorQuadro(achados, total) {
  const pts = achados.filter((a) => a.r);
  if (!pts.length) return null;
  const v = new Array(total);
  for (let n = 0, k = 0; n < total; n++) {
    while (k < pts.length - 1 && pts[k + 1].n <= n) k++;
    const a = pts[k], b = pts[Math.min(k + 1, pts.length - 1)];
    if (n <= a.n || a === b) { v[n] = { ...a.r }; continue; }
    const f = (n - a.n) / Math.max(1, b.n - a.n);
    v[n] = { cx: a.r.cx + (b.r.cx - a.r.cx) * f, cy: a.r.cy + (b.r.cy - a.r.cy) * f, w: Math.max(a.r.w, b.r.w), h: Math.max(a.r.h, b.r.h) };
  }
  const o = v.map((r, i) => {
    let cx = 0, cy = 0, q = 0, mw = 0, mh = 0;
    for (let j = Math.max(0, i - 6); j <= Math.min(total - 1, i + 6); j++) { cx += v[j].cx; cy += v[j].cy; q++; mw = Math.max(mw, v[j].w); mh = Math.max(mh, v[j].h); }
    return { cx: cx / q, cy: cy / q, w: mw, h: mh };
  });
  return o;
}

// ------------------------------------------------------------------ fundo novo (imagem) e faixa de luz
async function montarFundo() {
  if (TIPO !== 'volktra' && TIPO !== 'preto') return null;
  const sharp = req('sharp');
  const arq = path.join(DIR, `fundo-${TIPO}-${W}x${H}.png`);
  if (TIPO === 'preto') { await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } }).png().toFile(arq); return arq; }
  const g = '#22F23C', cx = W / 2, hz = Math.round(H * 0.62);
  let chao = '';
  for (let i = -14; i <= 14; i++) chao += `<line x1="${cx}" y1="${hz}" x2="${cx + i * W * 0.11}" y2="${H}" stroke="${g}" stroke-opacity="0.28" stroke-width="2"/>`;
  for (let k = 1; k <= 9; k++) { const y = hz + (H - hz) * Math.pow(k / 9, 1.9); chao += `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="${g}" stroke-opacity="${(0.12 + 0.25 * k / 9).toFixed(2)}" stroke-width="2"/>`; }
  const circuito = (lado) => {
    const s = lado < 0 ? 1 : -1, x0 = lado < 0 ? 0 : W; let t = '';
    [[0.18, 140, 60], [0.30, 220, -40], [0.42, 120, 80], [0.50, 260, 0]].forEach(([fy, a, b]) => {
      const y = H * fy, xa = x0 + s * a, xb = xa + s * 60;
      t += `<polyline points="${x0},${y} ${xa},${y} ${xb},${y + b} ${xb + s * 90},${y + b}" fill="none" stroke="${g}" stroke-opacity="0.45" stroke-width="3"/><circle cx="${xb + s * 90}" cy="${y + b}" r="7" fill="none" stroke="${g}" stroke-width="3" stroke-opacity="0.7"/>`;
    });
    return t;
  };
  const m = 36, L = 90, canto = (x, y, sx, sy) => `<polyline points="${x + sx * L},${y} ${x},${y} ${x},${y + sy * L}" fill="none" stroke="${g}" stroke-width="6"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <radialGradient id="brilho" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="${g}" stop-opacity="0.30"/><stop offset="0.55" stop-color="${g}" stop-opacity="0.07"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <pattern id="grade" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="${g}" stroke-opacity="0.09" stroke-width="1.5"/></pattern>
    <linearGradient id="chaoF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="1"/><stop offset="0.35" stop-color="#000" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="#030805"/>
  <rect width="100%" height="${hz}" fill="url(#grade)"/>
  <rect width="100%" height="100%" fill="url(#brilho)"/>
  ${chao}
  <rect y="${hz}" width="100%" height="${H - hz}" fill="url(#chaoF)"/>
  <circle cx="${cx}" cy="${H * 0.46}" r="${Math.min(W, H) * 0.36}" fill="none" stroke="${g}" stroke-opacity="0.35" stroke-width="4" stroke-dasharray="40 18"/>
  <circle cx="${cx}" cy="${H * 0.46}" r="${Math.min(W, H) * 0.41}" fill="none" stroke="${g}" stroke-opacity="0.18" stroke-width="2"/>
  ${circuito(-1)}${circuito(1)}
  ${canto(m, m, 1, 1)}${canto(W - m, m, -1, 1)}${canto(m, H - m, 1, -1)}${canto(W - m, H - m, -1, -1)}
  <g font-family="Consolas, 'Courier New', monospace" font-size="${Math.round(Math.min(W, H) * 0.026)}" fill="${g}" fill-opacity="0.85">
    <text x="${W - 70}" y="${H * 0.10}" text-anchor="end">${MARCA ? 'SYS://VOLKTRA_EDITOR' : 'SYS://CAM_FEED'}</text>
    <text x="${W - 70}" y="${H * 0.10 + Math.min(W, H) * 0.036}" text-anchor="end">STATUS: ONLINE ●</text>
    <text x="70" y="${H - 70}">CAM_01 // ${HORIZ ? '1080P' : '9:16'}</text>
    <text x="${W - 70}" y="${H - 70}" text-anchor="end">${MARCA ? 'VOLKTRA // ' : ''}REC ●</text>
  </g>
</svg>`;
  const camadas = [];
  const logo = MARCA && ['logo.png', 'logo.jpg', 'logo.jpeg', 'logo.webp'].map((f) => path.join(RAIZ, 'interface', f)).find((f) => fs.existsSync(f));
  if (logo) {
    const lw = Math.round(W * (HORIZ ? 0.22 : 0.42));
    const img = await sharp(logo).trim({ background: '#000000', threshold: 30 }).resize({ width: lw }).png().toBuffer(); // só o letreiro
    camadas.push({ input: img, left: 70, top: Math.round(H * (HORIZ ? 0.07 : 0.06)), blend: 'screen' });
  }
  await sharp(Buffer.from(svg)).composite(camadas).removeAlpha().png().toFile(arq);
  // faixa de luz verde que desce pelo fundo (o ffmpeg move com overlay y=f(t))
  const faixa = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="120"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${g}" stop-opacity="0"/><stop offset="0.5" stop-color="${g}" stop-opacity="0.32"/><stop offset="1" stop-color="${g}" stop-opacity="0"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#f)"/></svg>`;
  await sharp(Buffer.from(faixa)).png().toFile(path.join(DIR, `faixa-${W}.png`));
  return arq;
}

// ------------------------------------------------------------------ 1ª passada: máscara da pessoa + rosto (na cópia pequena)
async function analisar({ ss = 0, quadros = Math.max(1, Math.round(DUR * FPS)), arqMascara }) {
  const L = lerQuadros(`${ENQ},scale=${SW}:${SH}:flags=area`, SW, SH, ss ? ['-ss', ss.toFixed(3)] : []);
  const enc = TIPO ? spawn(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${MW}x${MH}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'ffv1', arqMascara], { windowsHide: true }) : null;
  let erroEnc = ''; enc?.stderr.on('data', (b) => { erroEnc += b; });
  const fimEnc = enc ? new Promise((ok) => enc.on('close', ok)) : null;
  const escrever = (b) => new Promise((ok) => { if (enc.stdin.write(b)) ok(); else enc.stdin.once('drain', ok); });
  const PASSO_ROSTO = 6; // 5 vezes por segundo
  const achados = []; let anterior = null, pendente = null, n = 0, ultimoPct = -1;
  const LIMPEZA = Math.max(0, Math.min(0.7, +OPC.limpeza || 0));
  // com "limpeza": só ficam as partes da máscara ligadas à pessoa (pedaço solto = móvel/objeto do fundo real que o MODNet pegou)
  const rot = new Int32Array(MW * MH), pilha = new Int32Array(MW * MH);
  const soPessoa = (m) => {
    rot.fill(0); const areas = [0];
    for (let s = 0; s < m.length; s++) {
      if (rot[s] || m[s] < 0.25) continue;
      const id = areas.length; let topo = 0, area = 0; pilha[topo++] = s; rot[s] = id;
      while (topo) {
        const p = pilha[--topo]; area++; const x = p % MW;
        for (const q of [p - 1, p + 1, p - MW, p + MW]) {
          if (q < 0 || q >= m.length || (q === p - 1 && x === 0) || (q === p + 1 && x === MW - 1) || rot[q] || m[q] < 0.25) continue;
          rot[q] = id; pilha[topo++] = q;
        }
      }
      areas.push(area);
    }
    const maior = Math.max(0, ...areas), manter = areas.map((a) => a >= maior * 0.15);
    const o = Float32Array.from(m);
    for (let i = 0; i < o.length; i++) if (rot[i] && !manter[rot[i]]) o[i] = 0;
    return o;
  };
  // com "limpeza" e câmera parada: "foto do fundo real" (média das cores onde a máscara diz que não tem pessoa, 2 quadros/s)
  // → depois, o que a máscara pegou mas é igual a essa foto (mesa, fio, cadeira encostados no corpo) sai
  const P = MW * MH; let placa = null;
  if (LIMPEZA && TIPO && quadros > 30) {
    const soma = new Float32Array(3 * P), cont = new Uint16Array(P); let amostras = 0;
    const LP = lerQuadros(`${ENQ},fps=2,scale=${SW}:${SH}:flags=area`, SW, SH, ss ? ['-ss', ss.toFixed(3)] : []);
    let qp;
    while ((qp = await LP.proximo())) {
      const m = await mascara(qp); amostras++;
      for (let i = 0; i < P; i++) if (m[i] < 0.05) { cont[i]++; for (let k = 0; k < 3; k++) soma[k * P + i] += entradaSeg[k * P + i]; }
    }
    LP.parar();
    placa = { cor: soma, ok: new Uint8Array(P) };
    for (let i = 0; i < P; i++) if (cont[i] >= Math.max(3, amostras * 0.25)) { placa.ok[i] = 1; for (let k = 0; k < 3; k++) soma[k * P + i] /= cont[i]; }
  }
  const tirarFundoReal = (m) => {
    if (!placa) return m;
    for (let i = 0; i < P; i++) {
      if (!placa.ok[i] || m[i] <= 0) continue;
      let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(entradaSeg[k * P + i] - placa.cor[k * P + i]));
      d *= 127.5; // em 0–255
      if (d < 26) m[i] *= Math.max(0, (d - 14) / 12);
    }
    return m;
  };
  const paraBytes = (m0) => { const m = LIMPEZA ? soPessoa(m0) : m0; const o = Buffer.alloc(m.length); for (let i = 0; i < m.length; i++) { let a = (m[i] - 0.08) / 0.84; o[i] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255); } return o; };
  let q;
  while (n < quadros && (q = await L.proximo())) {
    if (ROSTO && n % PASSO_ROSTO === 0) achados.push({ n, r: await rosto(q) });
    if (TIPO) {
      if (n % 2 === 1 && n < quadros - 1) pendente = n; // o do meio é a média dos vizinhos
      else {
        let m = tirarFundoReal(await mascara(q));
        if (anterior) for (let i = 0; i < m.length; i++) m[i] = m[i] * 0.75 + anterior[i] * 0.25; // menos tremido na borda
        if (pendente !== null) { const meio = new Float32Array(m.length); for (let i = 0; i < m.length; i++) meio[i] = (m[i] + (anterior ? anterior[i] : m[i])) / 2; await escrever(paraBytes(meio)); pendente = null; }
        await escrever(paraBytes(m)); anterior = m;
      }
    }
    n++;
    const pct = Math.floor((n / quadros) * 100);
    if (!PREVIA && pct >= ultimoPct + 5) { ultimoPct = pct; progresso({ etapa: 'analise', pct, restante: Math.round(((Date.now() - t0) / n) * (quadros - n) / 1000) }); }
  }
  L.parar();
  if (enc) { if (pendente !== null && anterior) await escrever(paraBytes(anterior)); enc.stdin.end(); const c = await fimEnc; if (c !== 0) throw new Error('Falha ao gravar a máscara: ' + erroEnc.slice(-300)); }
  return { quadros: n, rostos: ROSTO ? rostosPorQuadro(achados, n) : null, achados: achados.filter((a) => a.r).length, procurados: achados.length };
}

// ------------------------------------------------------------------ 2ª passada: montagem no ffmpeg
function montarComandos(rs) { // rosto que anda: crop@r e overlay@r mudam de lugar (sendcmd)
  const margem = OPC.margem ?? 1.5;
  const maxW = Math.max(...rs.map((r) => r.w)) * W, maxH = Math.max(...rs.map((r) => r.h)) * H;
  const medW = rs.map((r) => r.w).sort((a, b) => a - b)[Math.floor(rs.length / 2)] * W;
  const B = OPC.bloco || Math.max(12, Math.round(medW / 8));
  const bw = Math.min(W, Math.ceil((maxW * margem) / B) * B), bh = Math.min(H, Math.ceil((maxH * (margem + 0.15)) / B) * B);
  const pos = rs.map((r) => [Math.round(Math.max(0, Math.min(W - bw, r.cx * W - bw / 2)) / 2) * 2, Math.round(Math.max(0, Math.min(H - bh, r.cy * H - bh / 2 - maxH * 0.06)) / 2) * 2]);
  let cmd = '', ant = '';
  pos.forEach(([x, y], f) => { const k = `${x},${y}`; if (k !== ant) { cmd += `${(f / FPS).toFixed(4)} crop@r x ${x}, crop@r y ${y}, overlay@r x ${x}, overlay@r y ${y};\n`; ant = k; } });
  return { cmd, bw, bh, B, x0: pos[0][0], y0: pos[0][1] };
}
async function montar({ ss = 0, quadros, arqMascara, rs, destino, umQuadro = false }) {
  const imgFundo = await montarFundo();
  const entradas = ['-ss', ss.toFixed(3), '-i', ARQ];
  // o fundo desfocado sai do próprio vídeo: só aí a imagem é dividida em duas
  const partes = [TIPO === 'desfocado' ? `[0:v]${ENQ},split=2[fg0][fgb]` : `[0:v]${ENQ}[fg0]`];
  let atual = '[fg0]';
  if (TIPO) {
    let bg;
    if (TIPO === 'desfocado') { partes.push(`[fgb]scale=${W / 8}:${H / 8},gblur=sigma=6,eq=brightness=-0.12:saturation=1.15,scale=${W}:${H}:flags=bicubic,format=gbrp[bg]`); bg = '[bg]'; }
    else {
      entradas.push('-loop', '1', '-framerate', String(FPS), '-i', imgFundo);
      const faixa = path.join(DIR, `faixa-${W}.png`);
      if (TIPO === 'volktra' && fs.existsSync(faixa)) {
        entradas.push('-loop', '1', '-framerate', String(FPS), '-i', faixa);
        partes.push(`[1:v][2:v]overlay=x=0:y='mod((t+${ss.toFixed(3)})*${Math.round(H / 4)},${H + 120})-120':shortest=1,format=gbrp[bg]`);
      } else partes.push('[1:v]format=gbrp[bg]');
      bg = '[bg]';
    }
    entradas.push('-i', arqMascara);
    const im = TIPO === 'desfocado' ? 1 : TIPO === 'volktra' && fs.existsSync(path.join(DIR, `faixa-${W}.png`)) ? 3 : 2;
    // "limpeza" (0–0.7): corta o que a máscara deixou meio transparente (pedaço do fundo real ao lado da pessoa: fio, cadeira)
    // e encolhe 1 px da máscara pequena (~5 px na saída) para sumir com linhas finas
    const lp = Math.max(0, Math.min(0.7, +OPC.limpeza || 0));
    const limpar = lp ? `lut=c0='clip((val-${Math.round(lp * 255)})*255/${Math.round(255 * 0.95 - lp * 255)},0,255)',erosion,` : '';
    partes.push(`[${im}:v]${limpar}scale=${W}:${H}:flags=bicubic,gblur=sigma=1.5,format=gbrp[mk]`, `[fg0]format=gbrp[fgp]`, `${bg}[fgp][mk]maskedmerge[comp]`);
    atual = '[comp]';
  }
  let cmdArq = null;
  if (rs) {
    const c = montarComandos(rs);
    cmdArq = 'fundo-rosto.cmd'; fs.writeFileSync(path.join(DIR, cmdArq), c.cmd);
    const esconder = ROSTO === 'borrao' ? `gblur=sigma=${Math.max(8, Math.round(c.bw / 9))}` : `scale=${Math.max(1, Math.round(c.bw / c.B))}:${Math.max(1, Math.round(c.bh / c.B))}:flags=area,scale=${c.bw}:${c.bh}:flags=neighbor`;
    partes.push(`${atual}sendcmd=f=${cmdArq},split=2[ra][rb]`, `[rb]crop@r=w=${c.bw}:h=${c.bh}:x=${c.x0}:y=${c.y0},${esconder}[rf]`, `[ra][rf]overlay@r=x=${c.x0}:y=${c.y0}[comp2]`);
    atual = '[comp2]';
  }
  partes.push(`${atual}format=yuv420p[v]`);
  const grafo = partes.join(';');
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', ...entradas, '-filter_complex', grafo, '-map', '[v]',
    ...(umQuadro ? ['-frames:v', '1', '-q:v', '3'] : ['-frames:v', String(quadros), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p',
      ...(TEM_AUDIO ? ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', '192k'] : []), '-t', DUR.toFixed(3), '-movflags', '+faststart']), destino];
  await new Promise((ok, falha) => {
    const p = spawn(FFMPEG, args, { cwd: DIR, windowsHide: true }); // cwd = pasta do .cmd (caminho com "E:" quebra o sendcmd)
    let err = '', ultimo = -1, resto = '';
    p.stderr.on('data', (b) => { err += b; });
    p.stdout.on('data', (b) => {
      resto += b; const ls = resto.split('\n'); resto = ls.pop();
      for (const l of ls) { const m = l.match(/^out_time_us=(\d+)/); if (!m || umQuadro) continue; const pct = Math.min(100, Math.floor((+m[1] / 1e6 / Math.max(0.1, DUR)) * 100)); if (pct >= ultimo + 10) { ultimo = pct; progresso({ etapa: 'montagem', pct }); } }
    });
    p.on('close', (c) => (c === 0 ? ok() : falha(new Error('Falha na montagem: ' + err.slice(-600)))));
  });
}

// ------------------------------------------------------------------ principal
await carregarModelos();
console.log(`Pessoa na câmera: fundo ${TIPO || 'original'} · rosto ${ROSTO || 'à mostra'} · saída ${W}x${H}`);
try {
  if (PREVIA) {
    const ss = Math.max(0, Math.min(DUR - 0.05, +PREVIA));
    const arqMascara = path.join(DIR, 'mascara-previa.mkv');
    const a = await analisar({ ss, quadros: 1, arqMascara });
    const destino = path.join(TRAB, 'fundo-previa.jpg');
    await montar({ ss, quadros: 1, arqMascara, rs: a.rostos, destino, umQuadro: true });
    console.log(`Pronto: ${path.relative(RAIZ, destino)}${ROSTO && !a.rostos ? ' (sem rosto nesse quadro)' : ''}.`);
    process.exit(0);
  }
  console.log('Analisando o vídeo (recorte da pessoa e rosto)...');
  const arqMascara = path.join(DIR, 'mascara.mkv');
  const a = await analisar({ arqMascara });
  if (ROSTO) console.log(a.rostos ? `Rosto achado em ${a.achados} de ${a.procurados} checagens.` : 'Aviso: nenhum rosto encontrado — o rosto não foi escondido.');
  console.log(`Análise pronta em ${seg()} s. Montando o vídeo...`);
  const tmp = SAIDA.replace(/\.mp4$/, '-parcial.mp4');
  await montar({ quadros: a.quadros, arqMascara, rs: a.rostos, destino: tmp });
  fs.renameSync(tmp, SAIDA);
  if (!arg('saida', null)) fs.writeFileSync(ARQ_CHAVE, CHAVE); // a chave vale só para a saída padrão (trabalhoundo.mp4)
  console.log(`Pronto: ${path.relative(RAIZ, SAIDA)} (${a.quadros} quadros, ${seg()} s).`);
  console.log('FIM ' + JSON.stringify({ saida: path.relative(PASTA, SAIDA), refeito: true, segundos: seg(), rosto: !!a.rostos }));
} catch (e) { console.error(e.message); process.exit(1); }
