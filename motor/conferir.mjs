// =====================================================================================
// VolktraEditor — CONFERIR (serve para todos os vídeos e narrações)
// O Claude não ouve nem assiste: este script mede o que dá para medir e avisa o que está fora do padrão.
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\conferir.mjs --pasta video-NOME                 confere o vídeo pronto (video_editado.mp4)
//   node motor\conferir.mjs --pasta video-NOME --de ARQUIVO    confere outro arquivo (original, narração...)
//   node motor\conferir.mjs --pasta video-NOME --palavras      lista as palavras do palavras.json com o número
//                                                              (o número é o usado em "correcoes" do edicao.json)
//   node motor\conferir.mjs --pasta voz-NOME                   confere a voz aprimorada (voz_aprimorada.wav) ou, sem ela, a gerada (voz_gerada.wav)
//
// Mede: resolução, proporção, fps, codecs, duração, volume (LUFS integrado), pico (dBTP), silêncios longos e o RITMO
// (trechos parados e planos longos: motor\ritmo.mjs; --sem-ritmo pula essa parte).
// Padrão do projeto: 1080x1920 (ou 1920x1080 horizontal), 30 fps, H.264 + AAC, -14 LUFS, pico até -1,5 dB.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, exigirFfmpeg, resolverPasta } from './dependencias.mjs';
import { medirRitmo, relatorioRitmo } from './ritmo.mjs';

const FFMPEG = exigirFfmpeg();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const tem = (n) => process.argv.includes('--' + n);
const PASTA = resolverPasta(arg('pasta', '.'));
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const CFG = lerJson(path.join(PASTA, 'edicao.json')) || {};
const avisos = [];

// ------------------------------------------------------------------ lista de palavras (para as correções)
if (tem('palavras')) {
  const dados = lerJson(path.join(PASTA, 'palavras.json'));
  if (!dados) { console.log('Não achei palavras.json (rode antes: node motor\\transcrever.mjs --pasta ...)'); process.exit(1); }
  const cor = CFG.correcoes || {};
  console.log(`${dados.palavras.length} palavras, ${dados.duracao?.toFixed(1)} s. Tempos do palavras.json (sem o narracaoInicio).`);
  console.log('nº    início   fim    palavra          correção');
  dados.palavras.forEach((p, i) => {
    const c = cor[i];
    const txtCor = c === undefined ? '' : c === '' ? '(apagada)' : typeof c === 'string' ? `→ ${c}` : `→ ${c.w ?? p.w} ${c.t0 ?? ''}${c.t1 !== undefined ? '-' + c.t1 : ''}`;
    const dur = p.t1 - p.t0;
    const suspeita = dur > 0.9 ? '  [longa: tempo duvidoso]' : dur < 0.06 ? '  [curtíssima]' : '';
    const pausa = i > 0 && p.t0 - dados.palavras[i - 1].t1 > 1.2 ? `  [pausa de ${(p.t0 - dados.palavras[i - 1].t1).toFixed(1)} s antes]` : '';
    console.log(`${String(i).padEnd(5)} ${p.t0.toFixed(2).padStart(6)} ${p.t1.toFixed(2).padStart(6)}   ${dados.personagens && p.q !== dados.palavras[i - 1]?.q ? `${dados.personagens[p.q]?.nome || p.q}: ` : ''}${p.w.padEnd(16)} ${txtCor}${suspeita}${pausa}`);
  });
  process.exit(0);
}

// ------------------------------------------------------------------ qual arquivo conferir
const ehVoz = path.basename(PASTA).startsWith('voz-');
const padrao = ehVoz ? (!fs.existsSync(path.join(PASTA, 'voz_aprimorada.wav')) && fs.existsSync(path.join(PASTA, 'voz_gerada.wav')) ? 'voz_gerada.wav' : 'voz_aprimorada.wav') : (CFG.saida || 'video_editado.mp4');
const ARQ = path.resolve(PASTA, arg('de', padrao));
if (!fs.existsSync(ARQ)) { console.log('Não achei', ARQ); process.exit(1); }
const conferindoSaida = !arg('de') && !ehVoz;

// ------------------------------------------------------------------ informações + volume + silêncios (uma passada)
const r = spawnSync(FFMPEG, ['-hide_banner', '-nostats', '-i', ARQ, '-vn',
  '-af', 'silencedetect=n=-40dB:d=1.2,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const log = r.stderr || '';
const md = log.match(/Duration: (\d+):(\d+):([\d.]+)/);
const DUR = md ? +md[1] * 3600 + +md[2] * 60 + +md[3] : 0;
const lv = log.match(/Stream #.*Video: (\w+).*?, (\d{2,5})x(\d{2,5}).*?(?:([\d.]+) fps)?/);
const la = log.match(/Stream #.*Audio: (\w+)/);
const fpsM = log.match(/Stream #.*Video:.*?([\d.]+) fps/);

console.log('Arquivo:', path.relative(RAIZ, ARQ));
console.log('Duração:', DUR.toFixed(2), 's');
if (lv) {
  const [, cod, w, h] = lv; const fps = fpsM ? +fpsM[1] : null;
  const horizontal = CFG.orientacao === 'horizontal';
  console.log(`Vídeo: ${cod} ${w}x${h}${fps ? ` ${fps} fps` : ''}`);
  if (conferindoSaida) {
    const [ew, eh] = horizontal ? [1920, 1080] : [1080, 1920];
    if (+w !== ew || +h !== eh) avisos.push(`resolução ${w}x${h} (o padrão é ${ew}x${eh})`);
    if (fps && Math.abs(fps - 30) > 0.05) avisos.push(`${fps} fps (o padrão é 30)`);
    if (cod !== 'h264') avisos.push(`vídeo em ${cod} (o padrão é H.264)`);
  } else if (!ehVoz) {
    if (Math.min(+w, +h) < 720) avisos.push(`original de baixa resolução (${w}x${h}): vai ficar borrado — avisar o usuário`);
  }
} else if (!ehVoz) avisos.push('não achei imagem nesse arquivo');

if (la) {
  console.log('Áudio:', la[1]);
  if (conferindoSaida && la[1] !== 'aac') avisos.push(`áudio em ${la[1]} (o padrão é AAC)`);
  const js = log.slice(log.lastIndexOf('{')).match(/\{[\s\S]*?\}/);
  const ln = js ? lerJsonTexto(js[0]) : null;
  if (ln) {
    const I = +ln.input_i, TP = +ln.input_tp;
    console.log(`Volume: ${I.toFixed(1)} LUFS · pico ${TP.toFixed(1)} dBTP · variação ${(+ln.input_lra).toFixed(1)} LU`);
    if (conferindoSaida || ehVoz) {
      if (Math.abs(I + 14) > 1) avisos.push(`volume ${I.toFixed(1)} LUFS (o padrão é -14)`);
      if (TP > -1) avisos.push(`pico ${TP.toFixed(1)} dBTP (passa de -1: pode distorcer na plataforma)`);
    } else if (I < -35) avisos.push(`áudio muito baixo (${I.toFixed(1)} LUFS): o Whisper pode perder fala`);
  }
  const silencios = [];
  const re = /silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g; let m;
  while ((m = re.exec(log))) silencios.push([+m[1], +m[2]]);
  if (silencios.length) {
    console.log('Silêncios de mais de 1,2 s:', silencios.map(([a, b]) => `${a.toFixed(1)}–${b.toFixed(1)} s`).join(', '));
    const meio = silencios.filter(([a, b]) => a > 0.5 && b < DUR - 0.5 && b - a > 2);
    if (meio.length && (conferindoSaida || ehVoz)) avisos.push(`silêncio longo no meio (${meio.map(([a, b]) => `${a.toFixed(1)}–${b.toFixed(1)} s`).join(', ')}): em vídeo curto isso perde a atenção — considerar cortar ou acelerar`);
  } else console.log('Silêncios de mais de 1,2 s: nenhum');
} else avisos.push('arquivo sem áudio');

// ------------------------------------------------------------------ conferências do edicao.json
if (conferindoSaida && CFG.carimbos) {
  const c = CFG.carimbos;
  for (let i = 1; i < c.length; i++) if (c[i].t < (c[i - 1].ate ?? c[i - 1].t + 1.5)) avisos.push(`texto que pula "${c[i].txt}" (${c[i].t} s) entra antes do anterior sair`);
  if (c.length && !c.some((x) => x.final)) avisos.push('nenhum texto que pula com "final": true (falta o fechamento dourado)');
  if (DUR && c.length && DUR / c.length < 2.5) avisos.push(`${c.length} textos que pulam em ${DUR.toFixed(0)} s: está carregado demais (o bom é 1 a cada 3–6 s)`);
  for (const x of c) if (x.t > DUR) avisos.push(`texto que pula "${x.txt}" em ${x.t} s passa do fim do vídeo (${DUR.toFixed(1)} s)`);
}
const srt = path.join(PASTA, 'legenda.srt');
if (conferindoSaida && !fs.existsSync(srt)) avisos.push('falta o legenda.srt');

// ------------------------------------------------------------------ ritmo: trechos parados (onde a pessoa sai do vídeo)
if (!ehVoz && lv && !tem('sem-ritmo') && (conferindoSaida || /\.(mp4|mov|webm)$/i.test(ARQ))) {
  try {
    const rt = await medirRitmo(ARQ, { pasta: PASTA });
    console.log('\n' + relatorioRitmo(rt));
    if (rt.parados.length) avisos.push(`${rt.parados.length} trecho(s) parado(s) (${rt.parados.map((p) => `${p.de}–${p.ate} s`).join(', ')}): sem corte, movimento, fala nem som — pôr ação, texto, zoom ou cortar`);
    if (rt.planos.length) avisos.push(`${rt.planos.length} plano(s) longo(s) com pouco movimento (o 1º em ${rt.planos[0].de} s): considerar um corte, zoom ou texto no meio`);
  } catch (e) { console.log('Ritmo: não consegui medir (' + e.message + ')'); }
}

console.log('');
if (avisos.length) { console.log('AVISOS:'); for (const a of avisos) console.log(' -', a); }
else console.log('Tudo dentro do padrão.');

function lerJsonTexto(t) { try { return JSON.parse(t); } catch { return null; } }
