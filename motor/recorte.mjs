// =====================================================================================
// VolktraEditor — RECORTE DA PESSOA NUMA FOTO (menu Thumbnail): tira o fundo e devolve um PNG transparente. Tudo local e grátis,
// sem IA paga e sem Python.
//   - pessoa: MODNet (o mesmo modelo do fundo.mjs: Xenova/modnet, ~25 MB, baixado 1x para modelos-voz\), aqui no tamanho em que ele
//     foi treinado (lado menor = 512), porque é uma foto só e a borda aparece grande;
//   - rostos: UltraFace (motor\modelos\rosto-rfb640.onnx, vem com o programa).
// Uso:
//   node motor\recorte.mjs --rostos a.jpg b.jpg ...            → FIM {"rostos":[[{cx,cy,w,h,p}],...]}   (frações da imagem)
//   node motor\recorte.mjs --pessoa foto.png --saida pessoa.png → FIM {"caixa":{x,y,w,h},"toca":{esq,dir,topo,base},"rosto":{...}|null}
//   node motor\recorte.mjs --baixar                             → só baixa o modelo
// "caixa" = o pedaço da foto que ficou no PNG; "toca" = lados da foto que cortam a pessoa; "rosto" = dentro do PNG.
// Sem pessoa na foto = código de saída 3. O fim de verdade é o código de saída.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RAIZ, PASTA_MODELOS_VOZ, baixarModelo, comModeloSaudavel } from './dependencias.mjs';
import { detectarRostos } from './rosto.mjs';

const req = createRequire(path.join(RAIZ, 'package.json'));
const MODELO = 'Xenova/modnet', ARQUIVOS = ['config.json', 'preprocessor_config.json', 'onnx/model.onnx'];
const ARQ_MODELO = path.join(PASTA_MODELOS_VOZ, 'Xenova', 'modnet', 'onnx', 'model.onnx');
const LADO_MAX = 1920;
export const temRecorte = () => { try { return fs.statSync(ARQ_MODELO).size > 0; } catch { return false; } };

/** rostos de uma imagem, do maior para o menor (frações da imagem) */
async function rostosDe(entrada) {
  const { data, info } = await req('sharp')(entrada).flatten({ background: '#808080' }).resize(640, 480, { fit: 'inside' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  return (await detectarRostos(data, info.width, info.height)).filter((f) => f.p > 0.85).sort((a, b) => b.h - a.h); // capacete e estampa passam perto de 0,75
}

/** máscara 0–1 da pessoa, no tamanho mw x mh */
async function mascara(entrada, W, H) {
  const ort = req('onnxruntime-node'), sharp = req('sharp');
  const baixar = () => baixarModelo(MODELO, ARQUIVOS);
  await baixar();
  const S = await comModeloSaudavel(MODELO, () => ort.InferenceSession.create(ARQ_MODELO, { logSeverityLevel: 3 }), undefined, baixar);
  const k = Math.min(512 / Math.min(W, H), 1024 / Math.max(W, H)), par = (n) => Math.max(32, Math.round((n * k) / 32) * 32);
  const mw = par(W), mh = par(H), P = mw * mh;
  const rgb = await sharp(entrada).flatten({ background: '#808080' }).resize(mw, mh, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const x = new Float32Array(3 * P);
  for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) x[c * P + i] = rgb[i * 3 + c] / 127.5 - 1;
  const out = await S.run({ [S.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, mh, mw]) });
  return { m: Float32Array.from(out[S.outputNames[0]].data), mw, mh };
}
/** só ficam os pedaços do tamanho de uma pessoa: resto solto do fundo sai */
function soPessoas(m, mw) {
  const dono = new Int32Array(m.length), pilha = new Int32Array(m.length), areas = [0];
  for (let s = 0; s < m.length; s++) {
    if (dono[s] || m[s] < 0.25) continue;
    const id = areas.length; let topo = 0, area = 0; pilha[topo++] = s; dono[s] = id;
    while (topo) {
      const p = pilha[--topo], x = p % mw; area++;
      for (const q of [x > 0 ? p - 1 : -1, x < mw - 1 ? p + 1 : -1, p - mw, p + mw]) if (q >= 0 && q < m.length && !dono[q] && m[q] >= 0.25) { dono[q] = id; pilha[topo++] = q; }
    }
    areas.push(area);
  }
  const maior = Math.max(...areas);
  for (let i = 0; i < m.length; i++) if (dono[i] && areas[dono[i]] < maior * 0.15) m[i] = 0;
}
/** média em volta (janela de 2r+1), nas duas direções */
function borrar(v, W, H, r) {
  const t = new Float32Array(v.length);
  for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = -r; x < W; x++) { if (x + r < W) s += v[o + x + r]; if (x - r - 1 >= 0) s -= v[o + x - r - 1]; if (x >= 0) t[o + x] = s; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { if (y + r < H) s += t[(y + r) * W + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * W + x]; if (y >= 0) v[y * W + x] = s; } }
  return v;
}

export async function recortarPessoa(entrada, saida) {
  const sharp = req('sharp');
  const { data: px, info } = await sharp(entrada).rotate().resize(LADO_MAX, LADO_MAX, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, P = W * H, png = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
  const [{ m, mw, mh }, rostos] = [await mascara(png, W, H), await rostosDe(png)];
  soPessoas(m, mw);
  // o meio transparente fica mais firme (menos fundo vazando) e a máscara vai para o tamanho da foto
  const peq = Buffer.alloc(m.length); for (let i = 0; i < m.length; i++) peq[i] = Math.round(Math.min(1, Math.max(0, (m[i] - 0.1) / 0.82)) * 255);
  const { data: a, info: ia } = await sharp(peq, { raw: { width: mw, height: mh, channels: 1 } }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const alfa = new Uint8Array(P); let x0 = W, y0 = H, x1 = -1, y1 = -1, area = 0;
  for (let i = 0; i < P; i++) {
    const v = alfa[i] = Math.min(a[i * ia.channels], px[i * 4 + 3]); if (v < 24) continue;
    const x = i % W, y = (i / W) | 0; area += v / 255; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (area < P * 0.01) return null;
  // borda: a cor do fundo antigo que ficou misturada (halo) é trocada pela cor da pessoa ali perto
  const r = Math.max(3, Math.round(Math.max(W, H) * 0.006)), peso = new Float32Array(P), cor = [0, 1, 2].map(() => new Float32Array(P));
  for (let i = 0; i < P; i++) if (alfa[i] > 247) { peso[i] = 1; for (let c = 0; c < 3; c++) cor[c][i] = px[i * 4 + c]; }
  borrar(peso, W, H, r); borrar(peso, W, H, r); for (const c of cor) { borrar(c, W, H, r); borrar(c, W, H, r); }
  for (let i = 0; i < P; i++) {
    const al = alfa[i]; px[i * 4 + 3] = al; if (!al || al > 247 || peso[i] < 0.5) continue;
    const t = Math.min(1, (1 - al / 255) * 1.6); for (let c = 0; c < 3; c++) px[i * 4 + c] = px[i * 4 + c] * (1 - t) + (cor[c][i] / peso[i]) * t;
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, folga = Math.max(2, Math.round(Math.min(W, H) * 0.006));
  await sharp(px, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: cw, height: ch }).png({ compressionLevel: 6 }).toFile(saida);
  const rosto = rostos.find((f) => f.cx * W > x0 && f.cx * W < x1 && f.cy * H > y0 && f.cy * H < y1 && alfa[Math.round(f.cy * H) * W + Math.round(f.cx * W)] > 128);
  return {
    caixa: { x: x0 / W, y: y0 / H, w: cw / W, h: ch / H }, area: area / P,
    toca: { esq: x0 <= folga, dir: x1 >= W - 1 - folga, topo: y0 <= folga, base: y1 >= H - 1 - folga },
    rosto: rosto ? { cx: (rosto.cx * W - x0) / cw, cy: (rosto.cy * H - y0) / ch, w: rosto.w * W / cw, h: rosto.h * H / ch } : null,
  };
}

// ------------------------------------------------------------------ terminal
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
  try {
    if (process.argv.includes('--baixar')) { await baixarModelo(MODELO, ARQUIVOS); console.log('FIM {}'); }
    else if (process.argv.includes('--rostos')) {
      const rostos = []; for (const f of process.argv.slice(process.argv.indexOf('--rostos') + 1)) rostos.push(await rostosDe(f));
      console.log('FIM ' + JSON.stringify({ rostos }));
    } else if (arg('pessoa') && arg('saida')) {
      const r = await recortarPessoa(arg('pessoa'), arg('saida'));
      if (!r) { console.error('Não achei uma pessoa nesta imagem.'); process.exit(3); }
      console.log('FIM ' + JSON.stringify(r));
    } else { console.error('Uso: node motor\\recorte.mjs --pessoa foto.png --saida pessoa.png'); process.exit(1); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
