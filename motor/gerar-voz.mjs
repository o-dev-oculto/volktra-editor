// =====================================================================================
// VolktraEditor — GERAR VOZ: texto → narração, tudo no computador, sem API e sem Python (menu Gerar voz)
// Modelo: Supertonic 3 (Supertone; pesos com licença OpenRAIL-M, ver licencas\supertonic-3.txt), ~400 MB baixados 1x para
// modelos-voz\Supertone\supertonic-3, na versão exata REVISAO e com a assinatura de cada arquivo conferida.
// Roda no onnxruntime-node que já vem com o Whisper: na placa de vídeo (DirectML, Windows) ou no processador, o que for mais rápido.
//
// Cada narração é uma pasta projetos\voz-<nome>\ (a mesma do Aprimorar voz, que abre ela direto):
//   fala.json          { titulo, texto, modo: "uma"|"personagens", voz, personagens: [{ id, nome, voz }], velocidade,
//                        falas: [{ n, quem, voz, txt, pausa, semente, t0, t1 }], duracao, feitoEm }
//   voz_gerada.wav     a narração inteira (44,1 kHz) · voz_gerada.mp3 para baixar/postar
//   trabalho\falas\    um pedaço por frase; pode apagar: a mesma frase com a mesma semente sai igual
//
// Uso:
//   node motor\gerar-voz.mjs --texto roteiro.txt --nome "Minha narração" [--voz M1] [--velocidade 1.05]     cria a pasta e gera
//   node motor\gerar-voz.mjs --pasta voz-NOME [--refazer 3,7]   gera o que falta (ou de novo as frases 3 e 7, noutra versão)
//   node motor\gerar-voz.mjs --vozes | --baixar | --servir (o programa: um pedido em JSON por linha, o modelo fica carregado)
// No texto: (pausa) ou (pausa 2s) = silêncio · (risos), (respira), (suspiro) = som. Número, preço, data e sigla: motor\falado.mjs.
// Saída para máquina: PROGRESSO {json} e FIM {json}; o fim de verdade é o código de saída.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RAIZ, PROJETOS, PASTA_MODELOS_VOZ, baixarModelo, comModeloSaudavel, exigirFfmpeg, idLivre, resolverPasta } from './dependencias.mjs';
import { falado } from './falado.mjs';
import { lerDialogo } from './personagens.mjs';

const MODELO = 'Supertone/supertonic-3', REVISAO = '3cadd1ee6394adea1bd021217a0e650ede09a323';
// a Supertone encerrou o projeto e guardou os mesmos arquivos neste outro endereço: é a reserva, se o de cima sair do ar
const RESERVA = { modelo: 'supertone-oss-archive/supertonic-3', revisao: 'aafc6e32416a594460b32413efc49d7fe4ce6d46' };
const PASTA_MODELO = path.join(PASTA_MODELOS_VOZ, ...MODELO.split('/'));
const SHA = {
  'onnx/tts.json': '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09',
  'onnx/unicode_indexer.json': '9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f',
  'voice_styles/M1.json': 'e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b',
  'voice_styles/M2.json': 'b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50',
  'voice_styles/M3.json': 'ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b',
  'voice_styles/M4.json': 'ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303',
  'voice_styles/M5.json': 'dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2',
  'voice_styles/F1.json': 'bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2',
  'voice_styles/F2.json': '7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6',
  'voice_styles/F3.json': '12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab',
  'voice_styles/F4.json': 'c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b',
  'voice_styles/F5.json': '45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d',
  'onnx/duration_predictor.onnx': 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db',
  'onnx/text_encoder.onnx': 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff',
  'onnx/vocoder.onnx': '085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba',
  'onnx/vector_estimator.onnx': '883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c',
};
export const TAMANHO_MODELO = 401_300_000; // bytes, para a porcentagem do download
export const temModeloVoz = () => Object.keys(SHA).every((a) => fs.existsSync(path.join(PASTA_MODELO, ...a.split('/'))));
export const baixarModeloVoz = (avisar, aoProgresso) => baixarModelo(MODELO, Object.keys(SHA), avisar, aoProgresso, { revisao: REVISAO, sha256: SHA, reserva: RESERVA });

export const VOZES = {
  // descrição medida nas amostras (tom médio, variação do tom e ritmo), não é opinião
  M1: { nome: 'Masculina 1', desc: 'a mais aguda, bem expressiva' }, M2: { nome: 'Masculina 2', desc: 'grave' }, M3: { nome: 'Masculina 3', desc: 'tom médio, fala rápida' }, M4: { nome: 'Masculina 4', desc: 'aguda, expressiva' }, M5: { nome: 'Masculina 5', desc: 'a mais grave' },
  M6: { nome: 'Caio', desc: 'tom médio, fala calma', mistura: ['M1', 'M5'] }, // mistura = a média dessas vozes, feita na hora com os arquivos já baixados
  F1: { nome: 'Feminina 1', desc: 'tom médio' }, F2: { nome: 'Feminina 2', desc: 'a mais aguda, bem expressiva' }, F3: { nome: 'Feminina 3', desc: 'tom médio, expressiva e calma' }, F4: { nome: 'Feminina 4', desc: 'tom médio, fala rápida' }, F5: { nome: 'Feminina 5', desc: 'a mais grave, tom constante' },
  F6: { nome: 'Lívia', desc: 'grave, expressiva', mistura: ['F2', 'F5'] },
};
export const VOZ_PADRAO = 'M1', VELOCIDADE = { min: 0.8, max: 1.3, padrao: 1.05 };
const PASSOS = 8;
const PAUSA = { frase: 0.26, paragrafo: 0.5, troca: 0.3 }; // s de silêncio entre as falas
const MAX_FRASE = 220, MIN_FRASE = 18;                     // letras: frase muito curta sozinha sai instável, muito comprida se perde
const PRONUNCIAS = path.join(PROJETOS, 'vozes', 'pronuncias.json');
export const lerPronuncias = () => { try { return JSON.parse(fs.readFileSync(PRONUNCIAS, 'utf8')); } catch { return {}; } };
export function salvarPronuncias(d) {
  const limpo = Object.fromEntries(Object.entries(d || {}).map(([k, v]) => [String(k).trim().slice(0, 60), String(v).trim().slice(0, 120)]).filter(([k, v]) => k && v).slice(0, 300));
  fs.mkdirSync(path.dirname(PRONUNCIAS), { recursive: true }); fs.writeFileSync(PRONUNCIAS, JSON.stringify(limpo, null, 1)); return limpo;
}

// ------------------------------------------------------------------ texto → falas
const SOM = [[/\((?:risos?|rindo|risada)\)/gi, '<laugh>'], [/\((?:respira(?:ndo)?|respiração|respiro)\)/gi, '<breath>'], [/\((?:suspiros?|suspirando)\)/gi, '<sigh>']];
const comSons = (t) => SOM.reduce((s, [rx, por]) => s.replace(rx, por), t); // (risos) → o código do modelo; na tela e no fala.json fica "(risos)"
const semCodigo = (t) => t.replace(/<laugh>/g, '(risos)').replace(/<breath>/g, '(respira)').replace(/<sigh>/g, '(suspiro)');
const pausaDe = (s) => { const m = s.match(/\d+(?:[.,]\d+)?/); return m ? Math.min(10, +m[0].replace(',', '.')) : 1; };
/** só a fala: sai "Na tela:", tempos, títulos e marcação (a mesma regra do Gravar narração) */
function soFala(texto) {
  return String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => {
    if (/^\s*(na tela|tela|cena|visual|b-?roll|legenda( do post)?|hashtags?|t[ií]tulo|dura[çc][ãa]o|formato|cta)\s*[:：]/i.test(l) || /^\s*#+\s/.test(l) || /^\s*[-=_*]{3,}\s*$/.test(l)) return null;
    return comSons(l).replace(/\((?:pausa|sil[êe]ncio)([^)]*)\)/gi, ' \u0001$1\u0002 ').replace(/\[[^\]]*\]/g, '').replace(/^\s*\(?\d{1,2}:\d{2}(\s*[–-]\s*\d{1,2}:\d{2})?\)?\s*[-–:]?\s+/, '')
      .replace(/^\s*(fala|narra[çc][ãa]o|locu[çc][ãa]o|voz|voc[êe])\s*[:：]\s*/i, '').replace(/^\s*([-•*>]|\d+[.)])\s+/, '').replace(/\*\*|__/g, '').trim();
  }).filter((l) => l !== null);
}
/** um parágrafo em frases de um tamanho bom para o modelo */
function frases(t) {
  const brutas = t.match(/[^.!?…]+(?:[.!?…]+["')\]]*(?=\s|$)|$)|[.!?…]+(?=\S)[^.!?…]*/g) || [t], v = [];
  for (const b of brutas) { // "2.3", "sr.jose": ponto sem espaço depois não fecha a frase
    const f = b.trim(); if (!f) continue;
    if (v.length && !/[.!?…]["')\]]*$/.test(v.at(-1))) v[v.length - 1] += (b.startsWith(' ') ? ' ' : '') + f; else v.push(f);
  }
  const saida = [];
  for (let f of v) {
    while (f.length > MAX_FRASE) { // corta na vírgula (ou no espaço) mais perto do meio
      const meio = Math.min(MAX_FRASE, Math.max(f.length / 2, f.length - MAX_FRASE)), cortes = [...f.matchAll(/[,;:–—]\s|\s(?=(?:e|mas|porque|que|quando|para|então)\s)/g)].map((m) => m.index + 1).filter((i) => i > 30 && i <= MAX_FRASE && f.length - i > 30);
      const i = cortes.length ? cortes.reduce((a, b) => (Math.abs(b - meio) < Math.abs(a - meio) ? b : a)) : f.lastIndexOf(' ', MAX_FRASE) > 30 ? f.lastIndexOf(' ', MAX_FRASE) : MAX_FRASE;
      saida.push(f.slice(0, i).trim()); f = f.slice(i).trim();
    }
    saida.push(f);
  }
  return saida.reduce((l, f) => { if (l.length && (l.at(-1).length < MIN_FRASE || f.length < MIN_FRASE) && l.at(-1).length + f.length < MAX_FRASE) l[l.length - 1] += ' ' + f; else l.push(f); return l; }, []);
}
const temLetra = (t) => /[\p{L}\d]/u.test(t);
/** texto → [{ n, quem, voz, txt, pausa }]; pausa = silêncio ANTES da fala. personagens = [{ id, nome, voz }] ("NOME: fala") */
export function dividir(texto, { voz = VOZ_PADRAO, personagens = null } = {}) {
  const falas = []; let pausa = 0;
  const por = (t, quem, v, antes) => {
    let primeira = true;
    for (const p of t.split(/(\u0001[^\u0002]*\u0002)/)) {
      if (p.startsWith('\u0001')) { pausa += pausaDe(p); continue; }
      if (!temLetra(p)) continue;
      for (const f of frases(p.replace(/\s+/g, ' ').trim())) {
        falas.push({ n: falas.length + 1, quem, voz: v, txt: semCodigo(f), pausa: +(pausa || (falas.length ? (primeira ? antes : PAUSA.frase) : 0)).toFixed(2), semente: 1 });
        pausa = 0; primeira = false;
      }
    }
  };
  if (personagens?.length) {
    // linha sem nome antes = narrador; sem narrador na lista, quem estava falando continua (e no começo, o primeiro da lista)
    const narrador = personagens.find((p) => /^(narrador|narradora|narracao|voz-em-off|off)$/.test(p.id)), lista = narrador ? personagens : [...personagens, { id: 'narrador', nome: 'Narrador' }];
    let antes = null;
    for (const f of lerDialogo(comSons(texto), lista)) {
      const id = f.fraca && !narrador ? f.candidatos.find((c) => c !== 'narrador') || personagens[0].id : f.quem, p = personagens.find((x) => x.id === id) || personagens[0];
      if (f.pausa) pausa += f.pausa;
      por(f.txt, p.id, p.voz || voz, antes === p.id ? PAUSA.frase : PAUSA.troca); antes = p.id;
    }
  } else {
    const blocos = []; let novo = true;
    for (const l of soFala(texto)) { if (!l) { novo = true; continue; } if (novo) blocos.push(l); else blocos[blocos.length - 1] += (/[.!?…:;,]["')\]]*$/.test(blocos.at(-1)) ? ' ' : '. ') + l; novo = false; }
    for (const b of blocos) por(b, null, voz, PAUSA.paragrafo);
  }
  return falas;
}

// ------------------------------------------------------------------ o modelo
const lerJson = (...p) => JSON.parse(fs.readFileSync(path.join(PASTA_MODELO, ...p), 'utf8'));
/** gerador de números com semente: a mesma frase com a mesma semente sai igual */
function sorteio(semente) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sementeDe = (s) => crypto.createHash('md5').update(s).digest().readUInt32LE(0);

/** lento = abaixo de quantas vezes o tempo real a placa é comparada com o processador (placa fraca ou sem placa de verdade perde para ele) */
export async function abrirModelo({ placa = process.platform === 'win32' && process.env.VOLKTRA_SEM_PLACA !== '1', lento = 1.5 } = {}) {
  const ort = createRequire(path.join(RAIZ, 'package.json'))('onnxruntime-node');
  const cfg = lerJson('onnx', 'tts.json'), indice = lerJson('onnx', 'unicode_indexer.json');
  const SR = cfg.ae.sample_rate, BLOCO = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, DIM = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor;
  const f32 = (a, d) => new ort.Tensor('float32', a instanceof Float32Array ? a : Float32Array.from(a), d);
  const abrir = async (naPlaca) => {
    const nomes = ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder'];
    return Promise.all(nomes.map((n) => ort.InferenceSession.create(path.join(PASTA_MODELO, 'onnx', n + '.onnx'), { logSeverityLevel: 3, ...(naPlaca && n !== 'duration_predictor' ? { executionProviders: [{ name: 'dml' }, 'cpu'] } : { executionProviders: ['cpu'] }) })));
  };
  const saudavel = (naPlaca) => comModeloSaudavel(MODELO, () => abrir(naPlaca), undefined, () => baixarModeloVoz());
  let naPlaca = placa, S, comparar = placa, feitas = 0;
  if (naPlaca) { try { S = await abrir(true); } catch { naPlaca = false; } }
  if (!S) S = await saudavel(false);
  const estilos = new Map();
  const estilo = (v) => {
    if (!estilos.has(v)) {
      const js = (VOZES[v]?.mistura || [v]).map((x) => lerJson('voice_styles', x + '.json'));
      estilos.set(v, ['style_ttl', 'style_dp'].map((k) => { const ds = js.map((j) => j[k].data.flat(Infinity)); return f32(ds[0].map((_, i) => ds.reduce((s, d) => s + d[i], 0) / ds.length), js[0][k].dims); }));
    }
    return estilos.get(v);
  };
  async function rodar([dp, te, ve, vo], naPlaca, t, voz, velocidade, passos, semente) {
    const [ttl, sdp] = estilo(voz), ids = [...t].map((c) => indice[c.codePointAt(0)]).filter((i) => i >= 0); // letra que o modelo não conhece sai
    // a placa recompila o modelo a cada tamanho novo (~1 s): os tamanhos são arredondados e a sobra fica fora pela máscara
    const cheio = (n, passo) => (naPlaca ? Math.ceil(n / passo) * passo : n), mascara = (n, total) => f32(new Float32Array(total).fill(1, 0, n), [1, 1, total]);
    const L = cheio(ids.length, 48), idsCheios = new BigInt64Array(L); ids.forEach((x, i) => { idsCheios[i] = BigInt(x); });
    const text_ids = new ort.Tensor('int64', idsCheios, [1, L]), text_mask = mascara(ids.length, L);
    const dur = (await dp.run({ text_ids, style_dp: sdp, text_mask })).duration.data[0] / velocidade;
    const text_emb = (await te.run({ text_ids, style_ttl: ttl, text_mask })).text_emb;
    const n = Math.ceil(dur * SR / BLOCO), T = cheio(n, 32), r = sorteio(semente), ruido = new Float32Array(DIM * T);
    for (let d = 0; d < DIM; d++) for (let i = 0; i < n; i++) ruido[d * T + i] = Math.sqrt(-2 * Math.log(r() || 1e-10)) * Math.cos(2 * Math.PI * r());
    let lat = f32(ruido, [1, DIM, T]); const latent_mask = mascara(n, T), total_step = f32([passos], [1]);
    for (let p = 0; p < passos; p++) lat = (await ve.run({ noisy_latent: lat, text_emb, style_ttl: ttl, text_mask, latent_mask, total_step, current_step: f32([p], [1]) })).denoised_latent;
    return Float32Array.from((await vo.run({ latent: lat })).wav_tts.data.slice(0, Math.floor(dur * SR)));
  }
  return {
    SR, get placa() { return naPlaca; },
    /** texto já "falado" → amostras (mono, SR) */
    async falar(txt, voz = VOZ_PADRAO, { velocidade = VELOCIDADE.padrao, passos = PASSOS, semente = 1 } = {}) {
      let t = txt.normalize('NFKD').replace(/[–—‑]/g, '-').replace(/["*_|~\\[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!/[.!?;:,'")…]$/.test(t)) t += '.';
      t = `<pt>${t}</pt>`; const sem = sementeDe(`${t}|${voz}|${semente}`);
      const uma = async () => { const a = await rodar(S, naPlaca, t, voz, velocidade, passos, sem); for (let i = 0; i < a.length; i += 97) if (!Number.isFinite(a[i])) throw new Error('a placa devolveu som inválido'); return a; };
      let a; const t0 = Date.now();
      try { a = await uma(); } catch (e) { if (!naPlaca) throw e; naPlaca = false; S = await saudavel(false); return uma(); } // a placa falhou no meio: continua no processador
      const gasto = Date.now() - t0;
      if (naPlaca && comparar && ++feitas > 2 && a.length / SR / (gasto / 1000) < lento) { // as primeiras não contam: a placa ainda está compilando
        comparar = false; const cpu = await saudavel(false), t1 = Date.now(); await rodar(cpu, false, t, voz, velocidade, passos, sem);
        if (Date.now() - t1 < gasto) { naPlaca = false; S = cpu; }
      }
      return a;
    },
  };
}

// ------------------------------------------------------------------ juntar as falas
const rms = (a, i, n) => { let s = 0; const f = Math.min(a.length, i + n); for (let k = i; k < f; k++) s += a[k] * a[k]; return Math.sqrt(s / Math.max(1, f - i)); };
/** tira o silêncio das pontas (sobram 30 ms) */
function aparar(a, SR) {
  const j = Math.round(SR * 0.01), folga = Math.round(SR * 0.03); let topo = 0; for (let i = 0; i < a.length; i += j) topo = Math.max(topo, rms(a, i, j));
  const corte = Math.max(0.002, topo * 0.02); let i = 0, f = a.length;
  while (i < f && rms(a, i, j) < corte) i += j; while (f > i && rms(a, Math.max(i, f - j), j) < corte) f -= j;
  const s = a.slice(Math.max(0, i - folga), Math.min(a.length, f + folga * 2)), n = Math.min(s.length >> 1, Math.round(SR * 0.006));
  for (let k = 0; k < n; k++) { s[k] *= k / n; s[s.length - 1 - k] *= k / n; } return s;
}
/** volume da voz sem contar as pausas */
function volume(pedacos, SR) {
  const j = Math.round(SR * 0.05), v = []; for (const a of pedacos) for (let i = 0; i + j <= a.length; i += j) v.push(rms(a, i, j) ** 2);
  const alto = v.filter((x) => x > 1e-6), media = alto.reduce((s, x) => s + x, 0) / (alto.length || 1), fala = alto.filter((x) => x > media * 0.1);
  return Math.sqrt(fala.reduce((s, x) => s + x, 0) / (fala.length || 1)) || 1;
}
const ALVO = 0.1; // -20 dBFS: todas as vozes no mesmo volume (o vídeo inteiro vai a -14 LUFS no editar.mjs)

export const lerFala = (pasta) => { try { return JSON.parse(fs.readFileSync(path.join(pasta, 'fala.json'), 'utf8')); } catch { return null; } };
export const gravarFala = (pasta, d) => { const a = path.join(pasta, 'fala.json'); fs.writeFileSync(a + '.novo', JSON.stringify(d, null, 1)); fs.renameSync(a + '.novo', a); };

const dentro = (v, lista, padrao) => (lista.includes(v) ? v : padrao);
/** escolhas da tela (ou do terminal) → fala.json. Com "antes" e o mesmo texto, as frases já corrigidas continuam (só muda voz e velocidade) */
export function prepararFala(o, antes = null) {
  const voz = dentro(o.voz, Object.keys(VOZES), VOZ_PADRAO), texto = String(o.texto || '').slice(0, 60_000);
  const personagens = o.modo === 'personagens' && Array.isArray(o.personagens) ? o.personagens.slice(0, 12).map((p) => ({ id: String(p.id || ''), nome: String(p.nome || p.id || '').slice(0, 40), voz: dentro(p.voz, Object.keys(VOZES), voz) })).filter((p) => p.id) : [];
  const d = { titulo: String(o.titulo || '').trim().slice(0, 80) || 'Narração', texto, modo: personagens.length ? 'personagens' : 'uma', voz, personagens,
    velocidade: Math.min(VELOCIDADE.max, Math.max(VELOCIDADE.min, +o.velocidade || VELOCIDADE.padrao)) };
  const mesma = antes && antes.texto === texto && antes.modo === d.modo && antes.personagens.map((p) => p.id).join() === personagens.map((p) => p.id).join();
  d.falas = mesma ? antes.falas.map((f) => ({ ...f, voz: personagens.find((p) => p.id === f.quem)?.voz || voz })) : dividir(texto, { voz, personagens });
  if (!d.falas.length) throw new Error('Não achei nenhuma fala nesse texto.');
  return d;
}
/** cria projetos\voz-<nome>\ com o fala.json e o voz.json (o Aprimorar voz abre a mesma pasta) → id */
export function criarPastaDeVoz(d) {
  const id = idLivre((slug(d.titulo) || 'narracao').slice(0, 50), (x) => fs.existsSync(path.join(PROJETOS, 'voz-' + x))), pasta = path.join(PROJETOS, 'voz-' + id);
  fs.mkdirSync(path.join(pasta, 'trabalho'), { recursive: true }); gravarFala(pasta, d);
  fs.writeFileSync(path.join(pasta, 'voz.json'), JSON.stringify({ titulo: d.titulo, id, original: null, gerada: true, status: 'aguardando', criadoEm: new Date().toISOString() }, null, 1));
  return id;
}
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** gera as falas que faltam e monta voz_gerada.wav/.mp3. modelo = função que devolve o modelo aberto (só é chamada se faltar alguma) */
/** grava o .wav em -14 LUFS com pico até -1,5 dB: ganho exato + limitador, como o voz.mjs (o loudnorm erra em áudio curto) */
function gravarNoVolume(wav, a, SR, tmp) {
  fs.writeFileSync(tmp, Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  const ff = (args) => { const r = spawnSync(exigirFfmpeg(), ['-y', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', tmp, ...args], { windowsHide: true, maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error('Não consegui gravar o áudio: ' + String(r.stderr).trim().slice(-200)); return String(r.stderr); };
  const filtro = (dB) => `volume=${dB.toFixed(2)}dB,alimiter=limit=0.8414:attack=2:release=60:level=false`;
  const medir = (dB) => { const m = [...ff(['-af', filtro(dB) + ',ebur128=framelog=quiet', '-f', 'null', '-']).matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop(); return m ? +m[1] : NaN; };
  let dB = 0; for (let i = 0; i < 4; i++) { const l = medir(dB); if (!(l > -60) || Math.abs(-14 - l) < 0.2) break; dB = Math.min(30, dB + (-14 - l)); } // o limitador segura um pouco: mede de novo e completa
  try { ff(['-af', filtro(dB), '-c:a', 'pcm_s16le', wav]); } finally { fs.rmSync(tmp, { force: true }); }
}

export async function montar(pasta, { modelo = abrirModelo, aoAndar = () => {} } = {}) {
  const d = lerFala(pasta); if (!d?.falas?.length) throw new Error('Essa pasta não tem uma fala para gerar.');
  const dir = path.join(pasta, 'trabalho', 'falas'), pron = lerPronuncias(); fs.mkdirSync(dir, { recursive: true });
  const itens = d.falas.map((f) => { const dito = falado(comSons(f.txt), pron); return { f, dito, arq: path.join(dir, crypto.createHash('md5').update([REVISAO, PASSOS, f.voz, d.velocidade, f.semente, dito].join('|')).digest('hex') + '.f32') }; });
  const faltam = itens.filter((x, i) => !fs.existsSync(x.arq) && itens.findIndex((y) => y.arq === x.arq) === i), total = faltam.length;
  let SR = 44100, feitas = 0;
  if (total) {
    aoAndar({ texto: 'Abrindo o modelo de voz', feitas, total });
    const m = await modelo(); SR = m.SR;
    for (const x of faltam) {
      aoAndar({ texto: 'Gerando a fala', feitas, total });
      const a = aparar(await m.falar(x.dito, x.f.voz, { velocidade: d.velocidade, semente: x.f.semente }), SR);
      fs.writeFileSync(x.arq + '.parcial', Buffer.from(a.buffer, a.byteOffset, a.byteLength)); fs.renameSync(x.arq + '.parcial', x.arq); feitas++;
    }
  }
  aoAndar({ texto: 'Juntando', feitas, total });
  for (const x of itens) { const b = fs.readFileSync(x.arq); x.a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  const ganho = Object.fromEntries([...new Set(itens.map((x) => x.f.voz))].map((v) => [v, ALVO / volume(itens.filter((x) => x.f.voz === v).map((x) => x.a), SR)]));
  let t = 0; for (const x of itens) { t += Math.round((x.f.pausa || 0) * SR); x.i = t; t += x.a.length; x.f.t0 = +(x.i / SR).toFixed(3); x.f.t1 = +(t / SR).toFixed(3); }
  const tudo = new Float32Array(t + Math.round(SR * 0.15));
  for (const x of itens) for (let k = 0; k < x.a.length; k++) tudo[x.i + k] = x.a[k] * ganho[x.f.voz];
  gravarNoVolume(path.join(pasta, 'voz_gerada.wav'), tudo, SR, path.join(pasta, 'trabalho', 'voz.f32'));
  const r = spawnSync(exigirFfmpeg(), ['-y', '-loglevel', 'error', '-i', path.join(pasta, 'voz_gerada.wav'), '-b:a', '192k', path.join(pasta, 'voz_gerada.mp3')], { windowsHide: true });
  if (r.status !== 0) throw new Error('Não consegui gravar o MP3: ' + String(r.stderr).trim().slice(-200));
  const usados = new Set(itens.map((x) => path.basename(x.arq))); for (const f of fs.readdirSync(dir)) if (!usados.has(f)) fs.rmSync(path.join(dir, f), { force: true });
  Object.assign(d, { duracao: +(tudo.length / SR).toFixed(2), feitoEm: new Date().toISOString() }); gravarFala(pasta, d);
  const arqVoz = path.join(pasta, 'voz.json'); let info = {}; try { info = JSON.parse(fs.readFileSync(arqVoz, 'utf8')); } catch {}
  fs.writeFileSync(arqVoz, JSON.stringify({ ...info, original: 'voz_gerada.wav', gerada: true }, null, 1));
  return d;
}

// ------------------------------------------------------------------ terminal
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; }, tem = (n) => process.argv.includes('--' + n);
  const dizer = (tag, o) => process.stdout.write(`${tag} ${JSON.stringify(o)}\n`);
  let aberto = null; const modelo = () => (aberto ||= (async () => { if (!temModeloVoz()) await baixarModeloVoz(); return abrirModelo(); })());
  try {
    if (tem('servir')) { // um pedido por linha { pasta }: o modelo fica carregado entre um e outro; o programa fecha este processo quando para de usar
      let fila = Promise.resolve(), resto = '';
      process.stdin.on('data', (b) => { resto += b; const l = resto.split('\n'); resto = l.pop(); for (const x of l.filter((s) => s.trim())) fila = fila.then(async () => {
        const { pasta } = JSON.parse(x);
        try { const d = await montar(pasta, { modelo, aoAndar: (o) => dizer('PROGRESSO', o) }); dizer('FIM', { duracao: d.duracao }); } catch (e) { aberto = null; dizer('ERRO', { erro: e.message }); }
      }); });
      process.stdin.on('end', () => fila.then(() => process.exit(0)));
    } else if (tem('baixar')) {
      let antes = -1; await baixarModeloVoz(() => {}, (b) => { const pct = Math.min(99, Math.floor((b / TAMANHO_MODELO) * 100)); if (pct !== antes) dizer('PROGRESSO', { pct: antes = pct }); }); dizer('FIM', {});
    } else if (tem('vozes')) { for (const [id, v] of Object.entries(VOZES)) console.log(id.padEnd(4), v.nome + (v.desc ? ' — ' + v.desc : '')); }
    else {
      let pasta = arg('pasta') && resolverPasta(arg('pasta'));
      if (arg('texto')) pasta = path.join(PROJETOS, 'voz-' + criarPastaDeVoz(prepararFala({ titulo: arg('nome') || path.basename(arg('texto')).replace(/\.[^.]+$/, ''), texto: fs.readFileSync(arg('texto'), 'utf8'), voz: arg('voz'), velocidade: arg('velocidade') })));
      if (!pasta) { console.log('Uso: node motor\\gerar-voz.mjs --texto roteiro.txt --nome "Minha narração" [--voz M1] [--velocidade 1.05]\n     node motor\\gerar-voz.mjs --pasta voz-NOME [--refazer 3,7]   ·   --vozes   ·   --baixar'); process.exit(1); }
      if (arg('refazer')) { const d = lerFala(pasta), ns = arg('refazer').split(',').map(Number); for (const f of d.falas) if (ns.includes(f.n)) f.semente++; gravarFala(pasta, d); }
      if (!temModeloVoz()) console.log('Baixando o modelo de voz (400 MB, só na 1ª vez)...');
      const d = await montar(pasta, { modelo, aoAndar: (o) => dizer('PROGRESSO', o) });
      for (const f of d.falas) console.log(`${String(f.n).padStart(3)}  ${f.t0.toFixed(1).padStart(6)}s  ${f.voz}  ${f.txt}`);
      dizer('FIM', { pasta: path.relative(RAIZ, pasta), duracao: d.duracao }); process.exit(0);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
