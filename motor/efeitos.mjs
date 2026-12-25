// =====================================================================================
// VolktraEditor — EFEITOS SONOROS (gerados por código + os importados pelo usuário na biblioteca sons\)
// Usado pelo editar.mjs (acabamento de todos os vídeos). Cada som varia um pouco a cada vez (tom, volume, lado);
// o sorteio é fixo por nome + tempo, então refazer o vídeo dá o mesmo áudio.
//
// Uso pelo terminal (na pasta principal do VolktraEditor):
//   node motor\efeitos.mjs                 lista os efeitos (do programa e os seus)
//   node motor\efeitos.mjs --amostras      gera as amostras de ouvir da tela (premium\publico\efeitos\<nome>.mp3)
//   node motor\efeitos.mjs --tocar boom    grava efeito-boom.wav na pasta atual
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerBiblioteca, lerAudioEfeito } from './sons.mjs';
import { carregarPremium } from './premium.mjs';
import { sonsDosPacotes } from './estilos.mjs';

// descrição de cada efeito do programa (a tela "Sons e músicas" e o 🎬 Editor usam esta lista)
// descrição de cada efeito do programa (a tela "Sons e músicas" e o 🎬 Editor usam esta lista).
// Os efeitos prontos vêm do KIT PREMIUM (premium\efeitos.mjs); sem ele a lista fica vazia e valem os sons que o usuário
// importa na biblioteca sons\ (ou efeitos novos que ele cria aqui com o Claude, em EFEITOS e em SONS_DO_PROGRAMA).
export const EFEITOS = {};
const KIT = await carregarPremium('efeitos.mjs');
if (KIT) Object.assign(EFEITOS, KIT.EFEITOS || {});

// mesa de efeitos: cria os canais L/R do tamanho do vídeo e devolve tocar(nome, t)
//   dur em s · sr · volume = volume dos efeitos (0,55 do áudio original) · variar = false: cada som sai sempre igual
export function criarMesa({ dur, sr = 48000, volume = 0.55, variar = true } = {}) {
  const SR = sr, N = Math.ceil((dur + 1) * SR), VOL_EFEITOS = volume;
  const L = new Float32Array(N), R = new Float32Array(N);
  let semente = 7; const ruido = () => { semente = (semente * 16807) % 2147483647; return semente / 1073741823.5 - 1; };
  // VARIACAO: velocidade (tom e duração juntos), volume e lado. Sorteio pelo nome + tempo do som.
  let VAR = { k: 1, g: 1, p: 0 }, GANHO = 1; // GANHO = "vol" do som avulso (tocar(nome, t, vol))
  const por = (t, fn, dur, pan = 0) => {
    const { k, g, p } = VAR, pn = Math.max(-0.45, Math.min(0.45, pan + p)), i0 = Math.floor(t * SR);
    for (let i = 0; i < (dur / k) * SR && i0 + i < N; i++) { if (i0 + i < 0) continue; const v = fn((i / SR) * k) * VOL_EFEITOS * g * GANHO; L[i0 + i] += v * (1 - pn); R[i0 + i] += v * (1 + pn); }
  };
  const sinoFn = (f, d = 0.7) => (t) => Math.exp(-t * 6 / d) * Math.min(1, t * 400) * (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 2.01 * t) * 0.22 + Math.sin(2 * Math.PI * f * 3 * t) * 0.08);
  const SONS = {}; // efeitos do programa: os do Kit Premium (criarSons) + os criados aqui (SONS_DO_PROGRAMA)
  if (KIT?.criarSons) Object.assign(SONS, KIT.criarSons({ por, ruido, sinoFn, SONS, SR }));
  Object.assign(SONS, SONS_DO_PROGRAMA({ por, ruido, sinoFn, SONS, SR }));

  // efeitos importados pelo usuário (biblioteca sons\efeitos): WAV já normalizado na importação; começa exatamente em t0
  const BIB = [...lerBiblioteca(), ...sonsDosPacotes()]; // + os que vêm com os estilos importados
  const cacheAudio = new Map();
  for (const s of BIB.filter((x) => x.tipo === 'efeito')) {
    if (SONS[s.id]) continue;
    SONS[s.id] = (t0) => {
      if (!cacheAudio.has(s.id)) { try { cacheAudio.set(s.id, lerAudioEfeito(s, SR)); } catch (e) { console.log(`Aviso: não consegui ler o som "${s.id}" (${e.message})`); cacheAudio.set(s.id, null); } }
      const a = cacheAudio.get(s.id); if (!a) return;
      const { k, g, p } = VAR, pn = Math.max(-0.45, Math.min(0.45, p)), ganho = VOL_EFEITOS * g * (s.volume ?? 100) / 100, i0 = Math.floor(t0 * SR);
      const tam = Math.floor(a.L.length / k);
      for (let i = 0; i < tam && i0 + i < N; i++) {
        if (i0 + i < 0) continue;
        const x = i * k, j = Math.floor(x), f = x - j, j2 = Math.min(a.L.length - 1, j + 1);
        L[i0 + i] += (a.L[j] * (1 - f) + a.L[j2] * f) * ganho * (1 - pn);
        R[i0 + i] += (a.R[j] * (1 - f) + a.R[j2] * f) * ganho * (1 + pn);
      }
    };
  }
  // ganho de cada som novo (medido em LUFS/pico para ficar no mesmo nível dos antigos)
  const AJUSTE = KIT?.AJUSTE || {};
  // embrulha cada som com a variação (som chamado dentro de outro, como o ding3 do boom, ganha a dele e devolve a de fora)
  const sorteio = (nome, t0) => { let h = 2166136261; for (const ch of `${nome}@${Math.round(t0 * 1000)}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>> 0) % 100000) / 100000; }; };
  for (const [nome, fn] of Object.entries(SONS)) {
    // tique/tecla em sequência (contador, digitação) variam menos: o ritmo tem que continuar regular
    const forte = ['tique', 'tecla', 'bipe'].includes(nome) ? 0.4 : 1;
    SONS[nome] = (t0) => {
      const antes = VAR;
      if (variar) { const r = sorteio(nome, t0); VAR = { k: 1 + (r() - 0.5) * 0.12 * forte, g: 10 ** (((r() - 0.6) * 3 * forte) / 20), p: (r() - 0.5) * 0.3 * forte }; }
      if (AJUSTE[nome]) VAR = { ...VAR, g: VAR.g * AJUSTE[nome] };
      try { fn(t0); } finally { VAR = antes; }
    };
  }
  return { L, R, N, sr: SR, nomes: Object.keys(SONS), existe: (nome) => !!SONS[nome], tocar: (nome, t, vol) => { if (!SONS[nome]) return false; const antes = GANHO; GANHO = Number.isFinite(+vol) && vol !== null ? Math.max(0, +vol) : 1; try { SONS[nome](t); } finally { GANHO = antes; } return true; } };
}

// ---------- AMBIENTE: som contínuo de fundo do lugar (o editar.mjs mistura numa faixa própria, que abaixa um pouco na fala) ----------
// lista = [{ de, ate, tipo, vol }] (segundos do vídeo; vol 0–2, padrão 1). Entra e sai com fade de ~1,2 s.
// AMBIENTES: { tipo: { desc, criar(rnd, sr) → (t, ruídoE, ruídoD, saída) } } — os prontos vêm do Kit Premium
export const AMBIENTES = { ...(KIT?.AMBIENTES || {}) };
export function gerarAmbiente(lista, { dur, sr = 48000 } = {}) {
  const N = Math.ceil((dur + 1) * sr), L = new Float32Array(N), R = new Float32Array(N);
  let sem = 99991; const rnd = () => { sem = (sem * 16807) % 2147483647; return sem / 1073741823.5 - 1; };
  for (const a of lista || []) {
    const de = Math.max(0, +a.de || 0), ate = Math.min(dur, +a.ate || dur), vol = Number.isFinite(+a.vol) ? +a.vol : 1, F = 1.2;
    if (!(ate - de > 0.3) || !AMBIENTES[a.tipo]) continue;
    const i0 = Math.floor(de * sr), i1 = Math.floor(ate * sr);
    const amostra = AMBIENTES[a.tipo].criar(rnd, sr), o = { l: 0, r: 0 };
    for (let i = i0; i < i1 && i < N; i++) {
      const t = i / sr, env = Math.min(1, (t - de) / F, (ate - t) / F) * vol;
      amostra(t, rnd(), rnd(), o); const vl = o.l, vr = o.r;
      L[i] += vl * env * 0.5; R[i] += vr * env * 0.5;
    }
  }
  return { L, R };
}

// ---------- ECO: reverberação nos trechos (caverna, subsolo, túnel). trechos = [{ de, ate, forca (0–1, padrão 0,35) }] ----------
// Reverb de Schroeder (4 pentes + 2 passa-tudo) calculado só onde precisa (trecho + 2,5 s de cauda); o som seco continua.
export function aplicarEco(L, R, sr, trechos) {
  const pentes = [1557, 1617, 1491, 1422].map((n) => Math.round(n * sr / 44100)), passa = [225, 556].map((n) => Math.round(n * sr / 44100));
  for (const tr of trechos || []) {
    const de = Math.max(0, +tr.de || 0), ate = +tr.ate || 0, forca = Math.min(1, Math.max(0, tr.forca ?? 0.35));
    if (!(ate > de) || !forca) continue;
    const i0 = Math.floor(de * sr), i1 = Math.min(L.length, Math.floor((ate + 2.5) * sr)), iF = Math.floor(ate * sr);
    for (const [X, lado] of [[L, 0], [R, 1]]) {
      const cb = pentes.map((n) => ({ b: new Float32Array(n + lado * 23), k: 0, f: 0 })), ap = passa.map((n) => ({ b: new Float32Array(n), k: 0 }));
      const molhado = new Float32Array(i1 - i0);
      for (let i = i0; i < i1; i++) {
        const entra = i < iF ? X[i] * Math.min(1, (i - i0) / (0.3 * sr) + 0.0001) : 0; // depois do trecho só sai a cauda
        let y = 0;
        for (const c of cb) { const s = c.b[c.k]; c.f = s * 0.8 + c.f * 0.2; c.b[c.k] = entra + c.f * 0.84; c.k = (c.k + 1) % c.b.length; y += s; }
        y *= 0.25;
        for (const a of ap) { const s = a.b[a.k], o = -y + s; a.b[a.k] = y + s * 0.5; a.k = (a.k + 1) % a.b.length; y = o; }
        molhado[i - i0] = y;
      }
      for (let i = i0; i < i1; i++) X[i] += molhado[i - i0] * forca * 1.3;
    }
  }
}

// ---------- terminal ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, p) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : p; };
  const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { exigirFfmpeg } = await import('./dependencias.mjs');
  const { gravarWav } = await import('./musica.mjs');
  const { spawnSync } = await import('node:child_process');
  // um efeito sozinho num trecho curto (a subida termina no tempo marcado: toca em 1,4 s)
  const sozinho = (nome) => {
    const t = nome === 'subida' ? 1.4 : nome === 'rufar' ? 1.6 : 0.06, mesa = criarMesa({ dur: 4.8, volume: 1, variar: false });
    mesa.tocar(nome, t);
    let fim = 0; for (let i = 0; i < mesa.N; i++) if (Math.abs(mesa.L[i]) > 0.002 || Math.abs(mesa.R[i]) > 0.002) fim = i;
    const n = Math.min(mesa.N, fim + Math.round(0.15 * mesa.sr));
    return { L: mesa.L.subarray(0, n), R: mesa.R.subarray(0, n) };
  };
  if (process.argv.includes('--amostras')) {
    const ff = exigirFfmpeg(), dir = path.join(RAIZ, 'premium', 'publico', 'efeitos'); // amostras dos efeitos do Kit Premium
    fs.mkdirSync(dir, { recursive: true });
    for (const nome of Object.keys(EFEITOS)) {
      const { L, R } = sozinho(nome), wav = path.join(dir, `${nome}.wav`);
      gravarWav(wav, L, R);
      spawnSync(ff, ['-v', 'error', '-y', '-i', wav, '-b:a', '160k', path.join(dir, `${nome}.mp3`)], { windowsHide: true });
      fs.unlinkSync(wav);
      console.log(`${nome.padEnd(14)} ${(L.length / 48000).toFixed(2)} s`);
    }
    console.log(`Amostras em ${dir}`);
  } else if (arg('--tocar')) {
    const nome = arg('--tocar'), { L, R } = sozinho(nome), saida = path.resolve(arg('--saida', `efeito-${nome}.wav`));
    if (!L.length) { console.log(`Efeito "${nome}" não existe.`); process.exit(1); }
    gravarWav(saida, L, R); console.log('Gravado:', saida);
  } else {
    console.log('Efeitos do programa:'); for (const [n, d] of Object.entries(EFEITOS)) console.log(`  ${n.padEnd(14)} ${d}`);
    const meus = lerBiblioteca().filter((s) => s.tipo === 'efeito');
    console.log(meus.length ? 'Seus efeitos (sons\\efeitos):' : 'Seus efeitos: nenhum ainda (importe na tela Sons e músicas).');
    for (const s of meus) console.log(`  ${s.id.padEnd(14)} ${s.nome} · ${s.duracao.toFixed(1)} s`);
  }
}

// efeitos criados pelo usuário com o Claude (somam aos do kit; mesmo jeito: SONS_DO_PROGRAMA = ({ por, ruido, sinoFn, SONS, SR }) => ({ nome: (t0) => ... }))
function SONS_DO_PROGRAMA() { return {}; }
