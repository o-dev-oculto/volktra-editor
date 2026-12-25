// =====================================================================================
// VolktraEditor — BIBLIOTECA DE SONS (efeitos e músicas do USUÁRIO; serve para todos os vídeos)
// Fica na pasta sons\ (como a biblioteca de fontes): sons\efeitos\ e sons\musicas\ + o catálogo sons\sons.json
// (nome, de onde veio, licença, volume). Os efeitos e músicas do programa continuam gerados por código
// (motor\efeitos.mjs e motor\musica.mjs); estes são os que o usuário importa (dele ou livres de direitos).
//
// Ao importar, o áudio é preparado para entrar no vídeo sem susto de volume:
//   efeito → WAV 48 kHz estéreo, sem o silêncio do começo (toca exatamente no tempo marcado), pico igual para todos
//   música → MP3 48 kHz 192k, volume igualado ao das músicas geradas (-18 LUFS, pico -1,5 dB)
// Arquivo posto direto na pasta (sem passar pela tela) também vale, só que sem esse preparo.
//
// Nos vídeos (edicao.json): efeito pelo id em "som"/"sons" (igual aos do programa) e música em "musica": "<id>".
//
// Uso pelo terminal (na pasta principal do VolktraEditor):
//   node motor\sons.mjs                                         lista a biblioteca
//   node motor\sons.mjs --importar "C:\caminho\som.mp3" [--tipo efeito|musica] [--nome "Meu whoosh"]
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg } from './dependencias.mjs';
import { MUSICAS, gravarWav } from './musica.mjs';
import { EFEITOS } from './efeitos.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_SONS = path.join(RAIZ, 'sons');
const ARQ_CATALOGO = path.join(PASTA_SONS, 'sons.json');
export const EXT_AUDIO = ['.mp3', '.wav', '.ogg', '.oga', '.m4a', '.aac', '.flac', '.opus', '.webm', '.wma', '.aif', '.aiff'];
const SUB = { efeito: 'efeitos', musica: 'musicas' };
export const LIMITES = { efeitoMax: 30, efeitoAuto: 15, musicaMin: 5, musicaMax: 20 * 60 };
const LUFS_MUSICA = -18; // as músicas geradas ficam entre -17 e -20 LUFS: o "musicaVolume" vale igual para as duas

const lerCatalogo = () => { try { return JSON.parse(fs.readFileSync(ARQ_CATALOGO, 'utf8')); } catch { return {}; } };
const gravarCatalogo = (c) => { fs.mkdirSync(PASTA_SONS, { recursive: true }); fs.writeFileSync(ARQ_CATALOGO, JSON.stringify(c, null, 1)); };
export const slugSom = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\.[a-z0-9]{2,5}$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'som';
// nomes que já são do programa (efeitos e músicas geradas): um som do usuário nunca pode ter o mesmo id
const reservados = () => new Set([...Object.keys(EFEITOS), ...Object.keys(MUSICAS), 'false', 'nenhuma']);

// lista: o catálogo + arquivos de áudio postos direto em sons\efeitos ou sons\musicas
export function lerBiblioteca() {
  const cat = lerCatalogo(), lista = [], vistos = new Set();
  for (const [id, s] of Object.entries(cat)) {
    const arq = path.join(PASTA_SONS, s.arquivo || '');
    if (!s.arquivo || !fs.existsSync(arq)) continue;
    vistos.add(path.normalize(s.arquivo).toLowerCase());
    lista.push({ ...s, id, volume: s.volume ?? 100 });
  }
  const ids = new Set([...lista.map((s) => s.id), ...reservados()]);
  for (const [tipo, sub] of Object.entries(SUB)) {
    let arqs = []; try { arqs = fs.readdirSync(path.join(PASTA_SONS, sub)); } catch {}
    for (const a of arqs.sort()) {
      const rel = `${sub}/${a}`;
      if (!EXT_AUDIO.includes(path.extname(a).toLowerCase()) || vistos.has(path.normalize(rel).toLowerCase())) continue;
      let id = slugSom(a), n = 2; while (ids.has(id)) id = `${slugSom(a)}-${n++}`;
      ids.add(id);
      lista.push({ id, tipo, nome: a.replace(/\.[^.]+$/, ''), arquivo: rel, origem: 'Posto na pasta', licenca: 'confira se você pode usar em vídeo', volume: 100, solto: true });
    }
  }
  return lista;
}
export const somDoUsuario = (id) => lerBiblioteca().find((s) => s.id === id) || null;
export const caminhoSom = (s) => s.caminho || path.join(PASTA_SONS, s.arquivo); // caminho = som de um estilo importado

// duração (s) e se tem áudio, pelo ffmpeg
function sondar(arq) {
  const info = String(spawnSync(exigirFfmpeg(), ['-hide_banner', '-i', arq], { windowsHide: true }).stderr);
  const m = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return { audio: /Stream #.*Audio:/.test(info), dur: m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0 };
}
// roda o ffmpeg sem travar o servidor; devolve { codigo, saida (Buffer), erro (texto) }
function ffmpeg(args) {
  return new Promise((ok) => {
    const p = spawn(exigirFfmpeg(), args, { windowsHide: true });
    const out = [], err = [];
    p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => err.push(d));
    p.on('error', (e) => ok({ codigo: -1, saida: Buffer.alloc(0), erro: e.message }));
    p.on('close', (c) => ok({ codigo: c, saida: Buffer.concat(out), erro: Buffer.concat(err).toString() }));
  });
}
const paraEstereo = (buf) => {
  const f = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 8) * 2), n = f.length / 2;
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; }
  return { L, R };
};

// efeito → amostras L/R (para a mesa de efeitos do editar.mjs)
export function lerAudioEfeito(s, sr = 48000) {
  const r = spawnSync(exigirFfmpeg(), ['-v', 'error', '-i', caminhoSom(s), '-t', String(LIMITES.efeitoMax), '-f', 'f32le', '-ac', '2', '-ar', String(sr), '-'],
    { windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(String(r.stderr).trim().split('\n').pop() || 'ffmpeg falhou');
  return paraEstereo(r.stdout);
}

// importa um arquivo de áudio para a biblioteca. tipo: auto | efeito | musica. Devolve o item do catálogo.
export async function importarSom(origem, { nomeOriginal, tipo = 'auto', nome, licenca } = {}) {
  const { audio, dur } = sondar(origem);
  if (!audio || !dur) throw new Error('Esse arquivo não tem áudio que eu consiga ler.');
  if (tipo !== 'efeito' && tipo !== 'musica') tipo = dur <= LIMITES.efeitoAuto ? 'efeito' : 'musica';
  if (tipo === 'efeito' && dur > LIMITES.efeitoMax) throw new Error(`Efeito sonoro tem que ter até ${LIMITES.efeitoMax} s (esse tem ${Math.round(dur)} s). Importe como música.`);
  if (tipo === 'musica' && dur < LIMITES.musicaMin) throw new Error(`Música tem que ter pelo menos ${LIMITES.musicaMin} s. Importe como efeito sonoro.`);
  if (tipo === 'musica' && dur > LIMITES.musicaMax) throw new Error(`Música tem que ter até ${LIMITES.musicaMax / 60} min.`);
  const base = nome || String(nomeOriginal || path.basename(origem)).replace(/\.[^.]+$/, '');
  const ocupados = new Set([...lerBiblioteca().map((s) => s.id), ...reservados()]);
  let id = slugSom(base), n = 2; while (ocupados.has(id)) id = `${slugSom(base)}-${n++}`;
  const dir = path.join(PASTA_SONS, SUB[tipo]); fs.mkdirSync(dir, { recursive: true });
  let arquivo, duracao;
  if (tipo === 'efeito') {
    const r = await ffmpeg(['-v', 'error', '-i', origem, '-t', String(LIMITES.efeitoMax), '-f', 'f32le', '-ac', '2', '-ar', '48000', '-']);
    if (r.codigo !== 0) throw new Error('Não consegui ler o áudio: ' + r.erro.trim().split('\n').pop());
    const { L, R } = paraEstereo(r.saida);
    // corta o silêncio das pontas (o som tem que bater no tempo marcado) e iguala o pico (0,8) com os outros efeitos
    const alto = (i) => Math.abs(L[i]) > 0.004 || Math.abs(R[i]) > 0.004;
    let a = 0, b = L.length - 1; while (a < L.length && !alto(a)) a++; while (b > a && !alto(b)) b--;
    if (a >= b) throw new Error('O áudio está mudo.');
    a = Math.max(0, a - 96); b = Math.min(L.length - 1, b + 2400);
    const l = L.slice(a, b + 1), rr = R.slice(a, b + 1);
    let pico = 1e-9; for (let i = 0; i < l.length; i++) pico = Math.max(pico, Math.abs(l[i]), Math.abs(rr[i]));
    const g = 0.8 / pico, fi = 96, fo = 480;
    for (let i = 0; i < l.length; i++) { const env = Math.min(1, i / fi, (l.length - 1 - i) / fo); l[i] *= g * env; rr[i] *= g * env; }
    arquivo = `${SUB.efeito}/${id}.wav`;
    gravarWav(path.join(PASTA_SONS, arquivo), l, rr, 48000);
    duracao = l.length / 48000;
  } else {
    // música: volume igual ao das geradas (loudnorm em 2 passadas: mede e depois aplica)
    const m = await ffmpeg(['-hide_banner', '-i', origem, '-af', `loudnorm=I=${LUFS_MUSICA}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']);
    const j = m.erro.match(/\{[\s\S]*?\}/g)?.pop();
    let medido = null; try { medido = JSON.parse(j); } catch {}
    const ln = medido && isFinite(+medido.input_i)
      ? `loudnorm=I=${LUFS_MUSICA}:TP=-1.5:LRA=11:measured_I=${medido.input_i}:measured_TP=${medido.input_tp}:measured_LRA=${medido.input_lra}:measured_thresh=${medido.input_thresh}:offset=${medido.target_offset}:linear=true`
      : `loudnorm=I=${LUFS_MUSICA}:TP=-1.5:LRA=11`;
    arquivo = `${SUB.musica}/${id}.mp3`;
    const destino = path.join(PASTA_SONS, arquivo), temp = destino + '.parcial.mp3';
    const r = await ffmpeg(['-v', 'error', '-y', '-i', origem, '-vn', '-map_metadata', '-1', '-af', `${ln},aresample=48000`, '-ac', '2', '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '192k', temp]);
    if (r.codigo !== 0) { fs.rmSync(temp, { force: true }); throw new Error('Não consegui converter a música: ' + r.erro.trim().split('\n').pop()); }
    fs.renameSync(temp, destino);
    duracao = sondar(destino).dur || dur;
  }
  const item = {
    tipo, nome: String(base).slice(0, 60), arquivo, original: nomeOriginal || path.basename(origem), duracao: +duracao.toFixed(2),
    origem: 'Enviado por você', licenca: licenca || 'confira se você pode usar em vídeo (direitos autorais)', volume: 100, enviadoEm: new Date().toISOString(),
  };
  const c = lerCatalogo(); c[id] = item; gravarCatalogo(c);
  return { id, ...item };
}

// muda nome, volume (%) ou licença de um som do usuário (o id não muda: os vídeos usam o id)
export function atualizarSom(id, { nome, volume, licenca } = {}) {
  const s = somDoUsuario(id); if (!s) throw new Error('Esse som não está na biblioteca.');
  const c = lerCatalogo();
  const atual = c[id] || { tipo: s.tipo, nome: s.nome, arquivo: s.arquivo, origem: s.origem, licenca: s.licenca, duracao: s.duracao ?? (sondar(caminhoSom(s)).dur || 0) };
  if (nome !== undefined) atual.nome = String(nome).trim().slice(0, 60) || atual.nome;
  if (volume !== undefined) atual.volume = Math.max(10, Math.min(300, Math.round(+volume) || 100));
  if (licenca !== undefined) atual.licenca = String(licenca).trim().slice(0, 200);
  c[id] = atual; gravarCatalogo(c);
  return { id, ...atual };
}
// tira do catálogo e devolve o caminho do arquivo (quem chama manda para a Lixeira)
export function tirarDoCatalogo(id) {
  const s = somDoUsuario(id); if (!s) throw new Error('Esse som não está na biblioteca.');
  const c = lerCatalogo(); delete c[id]; gravarCatalogo(c);
  return caminhoSom(s);
}

// ---------- terminal ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, p) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : p; };
  if (arg('--importar')) {
    try {
      const s = await importarSom(path.resolve(arg('--importar')), { tipo: arg('--tipo', 'auto'), nome: arg('--nome') });
      console.log(`Importado: ${s.id} (${s.tipo === 'efeito' ? 'efeito sonoro' : 'música'}, ${s.duracao.toFixed(1)} s) → sons\\${s.arquivo}`);
      console.log(s.tipo === 'efeito' ? `Use no edicao.json: "som": "${s.id}"` : `Use no edicao.json: "musica": "${s.id}"`);
    } catch (e) { console.log('Erro:', e.message); process.exit(1); }
  } else {
    const lista = lerBiblioteca();
    if (!lista.length) console.log(`Biblioteca de sons vazia. Importe pela tela "Sons e músicas" ou: node motor\\sons.mjs --importar ARQUIVO`);
    for (const tipo of ['musica', 'efeito']) {
      const l = lista.filter((s) => s.tipo === tipo); if (!l.length) continue;
      console.log(tipo === 'musica' ? 'Suas músicas ("musica": "<id>"):' : 'Seus efeitos ("som": "<id>"):');
      for (const s of l) console.log(`  ${s.id.padEnd(24)} ${s.nome}${s.duracao ? ` · ${(+s.duracao).toFixed(1)} s` : ''}${s.volume !== 100 ? ` · volume ${s.volume}%` : ''} · ${s.origem}`);
    }
  }
}
