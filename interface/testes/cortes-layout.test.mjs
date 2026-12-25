// Cortes de live: formato (reto, cantos redondos, quadrado, redondo) e borda da webcam no quadro 9:16 (motor\layout.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { ffmpeg } from './apoio.mjs';
import { filtroLayout, normalizarLayout, TIPOS_LAYOUT, FORMATOS_CAM } from '../../motor/layout.mjs';

const VW = 1280, VH = 720, LADO = 240, cam = { x: 40 / VW, y: 440 / VH, w: LADO / VW, h: LADO / VH };
let pasta, origem;
before(() => { // jogo azul + webcam redonda vermelha no canto de baixo
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-layout-')); origem = path.join(pasta, 'live.mp4');
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0x1040E0:s=${VW}x${VH}:r=30:d=1`, '-f', 'lavfi', '-i', `color=c=0xE02020:s=${LADO}x${LADO}:r=30:d=1`,
    '-filter_complex', `[1:v]format=yuva420p,geq=lum=p(X\\,Y):cb=p(X\\,Y):cr=p(X\\,Y):a=if(lte(hypot(X-119.5\\,Y-119.5)\\,120)\\,255\\,0)[c];[0:v][c]overlay=40:440`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', origem], { windowsHide: true });
  assert.equal(r.status, 0, String(r.stderr));
});
after(() => fs.rmSync(pasta, { recursive: true, force: true }));

/** monta o quadro como o cortes.mjs (com -t maior que o vídeo: tem que acabar junto com ele) → { quadros, cor(x, y) } */
function montar(layout) {
  const L = filtroLayout(layout, VW, VH);
  const r = spawnSync(ffmpeg, ['-loglevel', 'error', '-i', origem, '-t', '3', '-filter_complex', `${L.filtro};[v]scale=270:480:flags=area,format=rgb24[s]`, '-map', '[s]', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28, windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, String(r.stderr)); const q = 270 * 480 * 3, n = r.stdout.length / q, meio = Math.floor(n / 2) * q;
  return { L, quadros: n, cor(x, y) { const i = meio + (Math.min(479, Math.floor(y / 4)) * 270 + Math.min(269, Math.floor(x / 4))) * 3; const [R, G, B] = r.stdout.subarray(i, i + 3); return R > 150 && G < 90 ? 'cam' : G > 170 && R < 100 ? 'verde' : R > 150 && G > 150 ? 'clara' : B > R ? 'jogo' : 'outra'; } };
}

test('todos os layouts gravam em todos os formatos e acabam junto com o vídeo', async () => {
  const fila = TIPOS_LAYOUT.filter((t) => t !== 'normal').flatMap((tipo) => FORMATOS_CAM.flatMap((formatoCam) => [true, false].map((borda) => ({ tipo, cam, formatoCam, borda }))));
  const quadros = (l) => new Promise((ok, falha) => execFile(ffmpeg, ['-loglevel', 'error', '-i', origem, '-t', '3', '-filter_complex', filtroLayout(l, VW, VH).filtro, '-map', '[v]', '-f', 'framecrc', '-'], { windowsHide: true, timeout: 60000 },
    (e, saida) => (e ? falha(e) : ok(saida.split('\n').filter((x) => /^0,/.test(x)).length))));
  await Promise.all([1, 2, 3, 4].map(async () => { for (let l; (l = fila.shift());) assert.equal(await quadros(l), 30, JSON.stringify(l)); })); // 4 por vez
});

test('webcam redonda: o canto mostra o jogo, com a borda da cor escolhida ou sem borda', () => {
  const canto = (x) => montar({ tipo: 'jogo-cam-canto', cam, ...x }); // caixa de 454 px em x 586–1040, y 270–724
  let m = canto({ formatoCam: 'circulo' });
  assert.deepEqual([m.cor(813, 497), m.cor(600, 284), m.cor(1026, 710), m.cor(813, 273)], ['cam', 'jogo', 'jogo', 'verde']);
  m = canto({ formatoCam: 'circulo', corBorda: '#FFFFFF' }); assert.equal(m.cor(813, 273), 'clara');
  m = canto({ formatoCam: 'circulo', borda: false }); assert.equal(m.cor(813, 290), 'cam'); assert.equal(m.cor(600, 284), 'jogo');
  // na faixa: solta no meio, com o jogo borrado dos lados
  m = montar({ tipo: 'cam-jogo', cam, formatoCam: 'circulo', proporcaoCam: 0.38 });
  assert.deepEqual([m.cor(540, 365), m.cor(60, 365), m.cor(1020, 365), m.cor(540, 1300)], ['cam', 'jogo', 'jogo', 'jogo']);
});

test('layout antigo (sem formato) continua igual e valor estranho não entra no filtro', () => {
  const n = normalizarLayout({ tipo: 'cam', cam }); assert.deepEqual([n.formatoCam, n.borda, n.corBorda], ['reto', true, '#22F23C']);
  const x = normalizarLayout({ tipo: 'cam', cam, formatoCam: 'estrela', corBorda: 'red[v];movie=x' }); assert.deepEqual([x.formatoCam, x.corBorda], ['reto', '#22F23C']);
  const f = filtroLayout({ tipo: 'cam-jogo', cam }, VW, VH).filtro; assert.match(f, /^\[0:v\]fps=30,split=2\[c0\]\[j0\];/); assert.match(f, /drawbox=x=0:y=727:w=iw:h=6:color=0x22F23C@0\.95:t=fill\[v\]$/);
});
