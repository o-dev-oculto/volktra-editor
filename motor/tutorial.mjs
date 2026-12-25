// =====================================================================================
// VolktraEditor — editor de VÍDEO TUTORIAL (serve para todos os tutoriais)
// Pega gravações de tela e monta um vídeo 9:16 (ou 16:9 com "orientacao": "horizontal") estilo tutorial: janela com a tela, câmera com
// zoom que segue a ação, setas, cliques, destaques, "PASSO N", legenda da narração, música e sons.
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\tutorial.mjs --pasta video-NOME [--paralelo 3] [--ate tela|render]
//   node motor\folha.mjs   --pasta video-NOME            (folha com grade p/ achar coordenadas)
//
// Etapas (cada uma é pulada se já estiver pronta — dá para interromper e continuar):
//   1. trabalho\tela.mp4      junta os trechos das gravações (cortes + aceleração), 30 fps
//   2. trabalho\quadros\      quadros da tela em JPG
//   3. palavras.json          fala reconhecida (roda o transcrever.mjs se ainda não existir)
//   4. trabalho\render\       quadros 1080x1920 (ou 1920x1080) desenhados no navegador (pedaços de 5 s, em paralelo)
//   5. trabalho\base.mp4      quadros + som da tela
//   6. video_editado.mp4      legenda, textos que pulam, narração, música e sons (via editar.mjs)
//
// video-NOME\edicao.json (tipo "tutorial"):
//   tipo        "tutorial"
//   orientacao  "vertical" (padrão, 1080x1920) | "horizontal" (1920x1080, YouTube longo)
//   titulo      "COMO CLONAR|SUA VOZ"  (aparece no começo; "|" quebra a linha, a última fica verde)
//   selo        texto do selinho acima do título (padrão "TUTORIAL")
//   barra       texto no meio da barra da janela (opcional)
//   trechos     [ { video, de, ate, vel } ]  partes das gravações, na ordem (vel 2 = 2x mais rápido)
//   narracao, narracaoInicio, correcoes      iguais ao editar.mjs
//   legenda     { fonte, y, tamanho, ativa, tema, cores... } igual ao editar.mjs (padrão y 1500; horizontal 1000)
//   somTela     volume do som da gravação (padrão 0 com narração, 1 sem)
//   musica      uma das 8 do motor/musica.mjs ou false (padrão "alegre");  musicaVolume { normal, narrando }
//   duracao     (opcional) duração total; se a narração for mais longa, a última imagem congela
//   --- tempos abaixo em segundos do vídeo final; x/y em pixels da tela (1920x1080 ou 1080x1920) ---
//   passos      [ { t, txt } ]                        "PASSO N" no topo (com whoosh)
//   camera      [ { t, zoom, x, y, dur } ]            zoom 1 = tela inteira; x,y = centro do zoom
//   setas       [ { t, ate, x, y, de, txt } ]         de: baixo|cima|esquerda|direita (som pop)
//   cliques     [ { t, x, y } ]                       anéis verdes + som de clique
//   destaques   [ { t, ate, x, y, w, h } ]            escurece o resto e contorna a área
//   borrar      [ { t, ate, x, y, w, h, bloco } ]     pixeliza e-mail/senha/dado pessoal (sem t/ate = o vídeo todo)
//   carimbos    textos que pulam (iguais ao editar.mjs); carimboY padrão 1180
//   sons        [ { t, som } ] sons avulsos (lista completa no topo do motoreditar.mjs: ding, whoosh, subida, brilho, notificacao...)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, playwright, resolverPasta } from './dependencias.mjs';
import { andar, passarAdiante, ffmpegAndando, restanteDe } from './andamento.mjs';

const MOTOR = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(MOTOR, '..');
const FFMPEG = exigirFfmpeg();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASTA = resolverPasta(arg('pasta', '.'));
const CFG = JSON.parse(fs.readFileSync(path.join(PASTA, 'edicao.json'), 'utf8').replace(/^﻿/, ''));
const TRAB = path.join(PASTA, 'trabalho');
fs.mkdirSync(TRAB, { recursive: true });
const FPS = 30, PEDACO = 5 * FPS;
const PARALELO = +arg('paralelo', CFG.paralelo ?? 3);
const log = (...a) => console.log(new Date().toLocaleTimeString('pt-BR'), ...a);
const hash = (o) => crypto.createHash('md5').update(JSON.stringify(o)).digest('hex').slice(0, 12);
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function ffmpeg(args, opcoes = {}) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'], ...opcoes });
  return r.status === 0;
}
function sondar(arq) {
  const info = String(spawnSync(FFMPEG, ['-hide_banner', '-i', arq]).stderr);
  const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const rs = info.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
  const rot = /rotate\s*:\s*(90|270|-90)/.test(info) || /rotation of -?90/.test(info);
  let w = rs ? +rs[1] : 0, h = rs ? +rs[2] : 0;
  if (rot) [w, h] = [h, w];
  return { dur: md ? +md[1] * 3600 + +md[2] * 60 + +md[3] : 0, temAudio: /Stream #.*Audio:/.test(info), w, h };
}
// codificação: placa de vídeo primeiro, x264 se nenhuma funcionar
const CODECS = [['h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '16', '-b:v', '0'], ['h264_qsv', '-global_quality', '17'], ['h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', '16', '-qp_p', '17'], ['libx264', '-preset', 'veryfast', '-crf', '16']];
async function codificar(antes, depois, saida, dur, aoAndar) { // dur/aoAndar = porcentagem para a tela (motor/andamento.mjs)
  for (const [cod, ...op] of CODECS) {
    if (await ffmpegAndando(FFMPEG, ['-y', ...antes, '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', ...depois, saida], { dur, aoAndar }) === 0) return cod;
  }
  throw new Error('não consegui codificar ' + saida);
}

// ------------------------------------------------------------------ 1. tela.mp4 (trechos juntados)
const trechos = (CFG.trechos || (CFG.videos || []).map((v) => ({ video: v }))).map((t) => ({ ...t, info: sondar(path.join(PASTA, t.video)) }));
if (!trechos.length) { console.log('edicao.json sem "trechos".'); process.exit(1); }
for (const t of trechos) if (!t.info.dur) { console.log('Não consegui ler o vídeo', t.video); process.exit(1); }
const VERTICAL = trechos[0].info.h > trechos[0].info.w;
const TW = VERTICAL ? 1080 : 1920, TH = VERTICAL ? 1920 : 1080;
const ARQ_TELA = path.join(TRAB, 'tela.mp4');
const hTela = hash({ v: 1, TW, TH, trechos: trechos.map(({ video, de, ate, vel, info }) => ({ video, de, ate, vel, dur: info.dur })) });
if (lerJson(path.join(TRAB, 'tela.json'))?.hash !== hTela || !fs.existsSync(ARQ_TELA)) {
  log('1/6 Juntando as gravações de tela...');
  const entradas = [], filtro = [], pares = [];
  trechos.forEach((t, i) => {
    const de = t.de ?? 0, ate = Math.min(t.ate ?? t.info.dur, t.info.dur), vel = t.vel ?? 1;
    const dur = (ate - de) / vel;
    entradas.push('-ss', String(de), '-to', String(ate), '-i', path.join(PASTA, t.video));
    filtro.push(`[${i}:v]setpts=(PTS-STARTPTS)/${vel},fps=${FPS},scale=${TW}:${TH}:force_original_aspect_ratio=decrease:flags=lanczos,`
      + `pad=${TW}:${TH}:(ow-iw)/2:(oh-ih)/2:color=0x0b0d0b,setsar=1,format=yuv420p,trim=0:${dur.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`);
    if (t.info.temAudio) {
      let tempo = []; for (let v = vel; v > 1.001;) { const p = Math.min(2, v); tempo.push(`atempo=${p.toFixed(4)}`); v /= p; }
      for (let v = vel; v < 0.999;) { const p = Math.max(0.5, v); tempo.push(`atempo=${p.toFixed(4)}`); v /= p; }
      filtro.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS${tempo.length ? ',' + tempo.join(',') : ''},apad,atrim=0:${dur.toFixed(3)}[a${i}]`);
    } else filtro.push(`anullsrc=r=48000:cl=stereo,atrim=0:${dur.toFixed(3)}[a${i}]`);
    pares.push(`[v${i}][a${i}]`);
  });
  filtro.push(`${pares.join('')}concat=n=${trechos.length}:v=1:a=1[v][a]`);
  fs.writeFileSync(path.join(TRAB, 'filtro-tela.txt'), filtro.join(';\n'));
  const durTela = trechos.reduce((s, t) => s + (Math.min(t.ate ?? t.info.dur, t.info.dur) - (t.de ?? 0)) / (t.vel ?? 1), 0);
  await codificar([...entradas, '-filter_complex_script', path.join(TRAB, 'filtro-tela.txt'), '-map', '[v]', '-map', '[a]'], ['-g', '30', '-c:a', 'aac', '-b:a', '192k', '-r', String(FPS)], ARQ_TELA,
    durTela, (pct, restante) => andar('Juntando as gravações de tela', pct, { pasta: PASTA, restante, depois: null, tipo: 'preparo' }));
  fs.writeFileSync(path.join(TRAB, 'tela.json'), JSON.stringify({ hash: hTela }));
}
const TELA = sondar(ARQ_TELA);

// ------------------------------------------------------------------ 2. quadros da tela
const DIR_Q = path.join(TRAB, 'quadros');
let marcaQ = lerJson(path.join(TRAB, 'quadros.json'));
if (marcaQ?.hash !== hTela) {
  log('2/6 Separando os quadros da tela...');
  fs.rmSync(DIR_Q, { recursive: true, force: true }); fs.mkdirSync(DIR_Q, { recursive: true });
  if (!ffmpeg(['-i', ARQ_TELA, '-q:v', '2', '-start_number', '0', path.join(DIR_Q, '%06d.jpg')])) process.exit(1);
  marcaQ = { hash: hTela, n: fs.readdirSync(DIR_Q).filter((f) => f.endsWith('.jpg')).length };
  fs.writeFileSync(path.join(TRAB, 'quadros.json'), JSON.stringify(marcaQ));
}
const N_TELA = marcaQ.n;
if (arg('ate') === 'tela') { log(`Tela pronta: ${(N_TELA / FPS).toFixed(1)} s, ${TW}x${TH}. Rode o folha.mjs para ver as coordenadas.`); process.exit(0); }

// ------------------------------------------------------------------ 3. fala reconhecida
if (!fs.existsSync(path.join(PASTA, 'palavras.json'))) {
  log('3/6 Reconhecendo a fala (Whisper)...');
  passarAdiante({ pasta: PASTA, depois: null });
  const r = spawnSync(process.execPath, [path.join(MOTOR, 'transcrever.mjs'), '--pasta', PASTA], { stdio: 'inherit' });
  if (r.status !== 0) { console.log('Falhou o reconhecimento da fala.'); process.exit(1); }
}

// ------------------------------------------------------------------ duração final
const NARR = CFG.narracao || null, NARR_INI = NARR ? (CFG.narracaoInicio ?? 0.25) : 0;
let DUR = N_TELA / FPS;
if (NARR) DUR = Math.max(DUR, NARR_INI + sondar(path.join(PASTA, NARR)).dur + 0.8);
for (const c of CFG.carimbos || []) if (c.final) DUR = Math.max(DUR, c.t + 3);
if (CFG.duracao) DUR = CFG.duracao;
const N_FINAL = Math.round(DUR * FPS);

// ------------------------------------------------------------------ 4. render no navegador
const HORIZONTAL = CFG.orientacao === 'horizontal';  // saída 1920x1080 (YouTube longo); padrão vertical 1080x1920
const OW = HORIZONTAL ? 1920 : 1080, OH = HORIZONTAL ? 1080 : 1920;
const cfgRender = {
  fps: FPS, TW, TH, nTela: N_TELA, orientacao: HORIZONTAL ? 'horizontal' : 'vertical',
  titulo: CFG.titulo || '', selo: CFG.selo, barra: CFG.barra || '',
  passos: CFG.passos || [], camera: CFG.camera || [], setas: CFG.setas || [], cliques: CFG.cliques || [], destaques: CFG.destaques || [],
  borrar: (CFG.borrar || []).map((b) => ({ ...b, t: b.t ?? -1 })),
};
const HTML = fs.readFileSync(path.join(MOTOR, 'tutorial.html'), 'utf8');
const hRender = hash({ cfgRender, hTela, HTML });
const DIR_R = path.join(TRAB, 'render');
fs.mkdirSync(DIR_R, { recursive: true });
const pedacos = [];
for (let ini = 0; ini < N_FINAL; ini += PEDACO) pedacos.push({ k: pedacos.length, ini, fim: Math.min(N_FINAL, ini + PEDACO) });
const marca = (p) => path.join(DIR_R, `pedaco-${String(p.k).padStart(3, '0')}.ok`);
const faltam = pedacos.filter((p) => !fs.existsSync(marca(p)) || fs.readFileSync(marca(p), 'utf8') !== `${hRender}:${p.ini}-${p.fim}`);

if (faltam.length) {
  log(`4/6 Desenhando ${faltam.length} de ${pedacos.length} pedaços de 5 s (${PARALELO} em paralelo)...`);
  const pw = playwright();
  const browser = await abrirNavegador(pw);
  const fila = [...faltam];
  let feitos = 0, desenhados = 0;
  const t0 = Date.now(), aDesenhar = faltam.reduce((s, p) => s + p.fim - p.ini, 0);
  await Promise.all(Array.from({ length: Math.min(PARALELO, fila.length) }, async () => {
    const ctx = await browser.newContext({ viewport: { width: OW, height: OH }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('[erro na página]', e.message); process.exit(2); });
    await page.route('http://local/**', (route) => {
      const u = decodeURIComponent(new URL(route.request().url()).pathname);
      let f = null, tipo = 'application/octet-stream';
      if (u === '/tutorial.html') return route.fulfill({ status: 200, body: HTML, headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (u === '/cfg.json') return route.fulfill({ status: 200, body: JSON.stringify(cfgRender), headers: { 'content-type': 'application/json' } });
      if (u.startsWith('/quadros/')) { f = path.join(DIR_Q, path.basename(u)); tipo = 'image/jpeg'; }
      if (u.startsWith('/fontes/')) { f = path.join(RAIZ, 'fontes', path.basename(u)); tipo = 'font/ttf'; }
      if (!f || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'não achei ' + u });
      route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': tipo } });
    });
    await page.goto('http://local/tutorial.html');
    await page.waitForFunction(() => window.PRONTO === true, null, { timeout: 120000 });
    while (fila.length) {
      const p = fila.shift();
      for (let n = p.ini; n < p.fim; n++) {
        const url = await page.evaluate((n) => window.desenhar(n), n);
        fs.writeFileSync(path.join(DIR_R, String(n).padStart(6, '0') + '.jpg'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
        const pct = ++desenhados / aDesenhar * 100;
        andar('Desenhando o vídeo', pct, { pasta: PASTA, restante: restanteDe(t0, pct), depois: 37 * DUR / 60 }); // depois: juntar os quadros + som e legenda
      }
      fs.writeFileSync(marca(p), `${hRender}:${p.ini}-${p.fim}`);
      feitos++;
      const seg = (Date.now() - t0) / 1000;
      log(`   pedaço ${p.k + 1}/${pedacos.length} pronto (${feitos}/${faltam.length}, ${seg.toFixed(0)} s, faltam ~${(seg / feitos * (faltam.length - feitos)).toFixed(0)} s)`);
    }
    await ctx.close();
  }));
  await browser.close();
}
if (arg('ate') === 'render') { log('Quadros desenhados em', DIR_R); process.exit(0); }

// ------------------------------------------------------------------ 5. base.mp4 (quadros + som da tela)
const ARQ_BASE = path.join(TRAB, 'base.mp4');
const hBase = hash({ hRender, N_FINAL });
if (lerJson(path.join(TRAB, 'base.json'))?.hash !== hBase || !fs.existsSync(ARQ_BASE)) {
  log('5/6 Montando o vídeo base...');
  andar('Juntando os quadros', null, { pasta: PASTA });
  const cod = await codificar(['-framerate', String(FPS), '-i', path.join(DIR_R, '%06d.jpg'), '-i', ARQ_TELA,
    '-filter_complex', `[1:a]apad,atrim=0:${DUR.toFixed(3)}[a]`, '-map', '0:v', '-map', '[a]', '-frames:v', String(N_FINAL)],
    ['-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-t', DUR.toFixed(3)], ARQ_BASE,
    DUR, (pct, restante) => andar('Juntando os quadros', pct, { pasta: PASTA, restante, depois: 25 * DUR / 60 }));
  log('   codificado com', cod);
  fs.writeFileSync(path.join(TRAB, 'base.json'), JSON.stringify({ hash: hBase }));
}

// ------------------------------------------------------------------ 6. acabamento (editar.mjs)
const somTela = CFG.somTela ?? (NARR ? 0 : 1);
const sons = [...(CFG.sons || [])];
(CFG.passos || []).forEach((p) => { if (p.t > 0.3) sons.push({ t: p.t, som: 'whoosh' }); });
(CFG.cliques || []).forEach((c) => sons.push({ t: c.t, som: 'clique' }));
(CFG.setas || []).forEach((s) => sons.push({ t: s.t, som: 'pop' }));
const final = {
  video: 'trabalho/base.mp4',
  marca: CFG.marca || undefined, // logo e vinhetas da marca (motormarca.mjs)
  orientacao: HORIZONTAL ? 'horizontal' : 'vertical',
  saida: CFG.saida || 'video_editado.mp4',
  narracao: NARR || undefined,
  narracaoInicio: NARR_INI,
  correcoes: CFG.correcoes || {},
  fundo: { normal: somTela, narrando: +(somTela * (NARR ? 0.3 : 1)).toFixed(3) },
  musica: CFG.musica ?? 'alegre',
  musicaSemente: CFG.musicaSemente, // outra versão da música (sem o campo: sorteio pela pasta do vídeo)
  musicaInicio: CFG.musicaInicio, // música da biblioteca do usuário: de que segundo começar
  musicaVolume: CFG.musicaVolume || { normal: 0.22, narrando: 0.08 },
  carimbos: CFG.carimbos || [],
  carimboY: CFG.carimboY ?? (HORIZONTAL ? 560 : 1180),
  legenda: CFG.legenda === false ? false : { y: HORIZONTAL ? 1000 : 1500, ...(CFG.legenda || {}) }, // { fonte, y, ativa }
  sons,
  zoomInicio: false,
  whooshInicio: CFG.whooshInicio,
};
// webcam por cima (editar.mjs): "acompanhar" = a webcam foi gravada junto com as gravações de tela (na ordem, uma depois da outra)
// e é cortada/acelerada igual aos trechos; "loop" = clipe curto repetindo
final.webcam = (() => {
  let w = CFG.webcam;
  if (w === undefined) w = lerJson(path.join(PASTA, 'pedido.json'))?.webcam;
  if (!w || !w.arquivo || w.modo === 'loop' || w.trechos) return w || undefined;
  const ordem = [...new Set([...(CFG.videos || []), ...trechos.map((t) => t.video)])], ini = {};
  let soma = 0; for (const v of ordem) { ini[v] = soma; soma += trechos.find((t) => t.video === v)?.info.dur || sondar(path.join(PASTA, v)).dur || 0; }
  return { ...w, trechos: trechos.map((t) => ({ de: ini[t.video] + (t.de || 0), ate: ini[t.video] + (t.ate ?? t.info.dur), vel: t.vel || 1 })) };
})();
fs.writeFileSync(path.join(TRAB, 'edicao-final.json'), JSON.stringify(final, null, 1));
log('6/6 Legenda, narração, música e sons...');
passarAdiante({ pasta: PASTA }); // o editar.mjs continua a porcentagem no mesmo arquivo
const r = spawnSync(process.execPath, [path.join(MOTOR, 'editar.mjs'), '--pasta', PASTA, '--config', 'trabalho/edicao-final.json'], { stdio: 'inherit' });
process.exit(r.status ?? 1);

// ------------------------------------------------------------------ navegador com placa de vídeo (Edge -> Chrome -> Chromium -> CPU)
async function abrirNavegador(pw) {
  const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  const COMUNS = ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio'];
  const CANAIS = ['msedge', 'chrome', undefined];
  const tentativas = CANAIS.map((channel) => ({ channel, args: [...GPU, ...COMUNS] }));
  // sem placa de vídeo (só o SwiftShader): o Canvas 2D desenha direto no processador, ~10x mais rápido do que imitar uma placa
  // com o SwiftShader (que fica só para o WebGL das cenas 3D). Tenta os mesmos navegadores: o Chromium do Playwright pode não estar baixado.
  // VOLKTRA_SEM_PLACA=1 pula a placa (para testar como fica num PC sem placa de vídeo).
  if (process.env.VOLKTRA_SEM_PLACA) tentativas.length = 0;
  for (const channel of CANAIS) tentativas.push({ channel, args: ['--disable-gpu', '--disable-accelerated-2d-canvas', '--enable-unsafe-swiftshader', ...COMUNS], cpu: true });
  for (const t of tentativas) {
    let b;
    try {
      b = await pw.chromium.launch({ channel: t.channel, headless: true, args: t.args });
      const pg = await b.newPage();
      const placa = await pg.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'sem webgl'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); });
      await pg.close();
      if (t.cpu || !/swiftshader|llvmpipe|software|basic render|sem webgl/i.test(placa)) { log('   navegador:', t.channel || 'chromium', '|', t.cpu ? 'sem placa de vídeo: desenhando no processador' : placa); return b; }
      await b.close();
    } catch { try { await b?.close(); } catch { } }
  }
  throw new Error('não consegui abrir nenhum navegador');
}
