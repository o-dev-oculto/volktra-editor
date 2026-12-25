// =====================================================================================
// VolktraEditor — transcreve a fala de um vídeo com o Whisper local (tempo de cada palavra)
// Uso (na pasta principal do VolktraEditor):
//   node motor\transcrever.mjs --pasta video-NOME [--video ARQUIVO.mp4] [--modelo Xenova/whisper-small] [--janela 10|20]
//                              [--paralelo N] [--saida ARQ.json]   (--saida: grava ali e não mexe no palavras.json; usado pelo personagens.mjs)
// O vídeo vem do --video ou do "video"/"narracao" do edicao.json (ou do pedido.json). Gera video-NOME\palavras.json
// Modelos do Whisper ficam em modelos-voz\ (o instalador baixa; senão baixa no primeiro uso).
//
// - RETOMA de onde parou: o áudio extraído (trabalho\audio16k.f32) e o andamento (trabalho\transcricao-parcial.json)
//   ficam guardados; rodar de novo continua (mesmo vídeo, modelo e janela). No fim grava trabalho\transcricao.json
//   (de que arquivo saiu) — o servidor usa para não transcrever de novo.
// - Pedaços de 10 s (+2 s de sobra de cada lado; vídeo de mais de 10 min: 20 s): em pedaços longos com som de jogo/música
//   o Whisper perde fala.
// - Pedaço em silêncio (volume muito baixo) é pulado sem passar pelo Whisper.
// - Vários pedaços ao mesmo tempo (--paralelo; padrão = núcleos ÷ 4, até 4), cada um num processo "ajudante".
//   Placa de vídeo (DirectML) não serve: o decodificador do Whisper sai vazio nela e só o codificador lá não acelera.
// - Saída para máquinas: linhas "PROGRESSO {json}" e, no fim, "FIM {json}". O fim de verdade é o CÓDIGO DE SAÍDA
//   (0 = ok); nunca procurar "erro" no texto (a fala pode ter "errou", "erro"...).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync, spawn } from 'node:child_process';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, transformers, resolverPasta, carregarWhisper, temWhisper, apagarModelo, ERRO_MODELO_QUEBRADO } from './dependencias.mjs';
import { limpar } from './fala.mjs';
import { andar } from './andamento.mjs';

const SR = 16000;
const MODELO_PADRAO = 'Xenova/whisper-small';

/* ---------------- ajudante (processo separado): um Whisper carregado, recebe pedaços pela entrada ----------------
   (processos e não threads: o onnxruntime-node quebra com vários Whisper em threads do mesmo processo) */
if (process.argv.includes('--ajudante')) {
  const arg = (n) => process.argv[process.argv.indexOf('--' + n) + 1];
  const b = fs.readFileSync(arg('audio'));
  const audio = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
  const responder = (o) => process.stdout.write('R ' + JSON.stringify(o) + '\n');
  const tr = await transformers();
  let asr;
  try { // sem consertar aqui: se o modelo estiver estragado, quem apaga e baixa de novo é o processo principal (1 só)
    asr = await tr.pipeline('automatic-speech-recognition', arg('modelo'), {
      device: 'cpu', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
      session_options: { intraOpNumThreads: +arg('threads') || 1, interOpNumThreads: 1 },
    });
  } catch (e) { responder({ tipo: 'falhou', erro: String(e?.message || e) }); process.exit(1); }
  responder({ tipo: 'pronto' });
  // um pedaço por vez (a fila do readline espera o anterior)
  const rl = readline.createInterface({ input: process.stdin });
  for await (const l of rl) {
    if (!l.trim()) continue;
    const { ini, a, z } = JSON.parse(l);
    try {
      const out = await asr(audio.slice(Math.floor(a * SR), Math.floor(z * SR)), { language: 'portuguese', task: 'transcribe', return_timestamps: 'word' });
      responder({ tipo: 'feito', ini, a, chunks: (out.chunks || []).map((c) => ({ text: c.text, timestamp: c.timestamp })), texto: out.text });
    } catch (e) { responder({ tipo: 'erro', ini, erro: String(e?.message || e) }); }
  }
  process.exit(0);
} else {
  await principal();
}

async function principal() {
  const FFMPEG = exigirFfmpeg();
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
  const PASTA = resolverPasta(arg('pasta', '.'));
  const TRAB = path.join(PASTA, 'trabalho');
  fs.mkdirSync(TRAB, { recursive: true });
  const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return {}; } };
  const cfg = lerJson(path.join(PASTA, 'edicao.json'));
  const pedido = lerJson(path.join(PASTA, 'pedido.json'));
  // se o vídeo tiver narração separada, a legenda sai da narração
  // tutorial sem narração: a fala sai da gravação de tela já montada (trabalho\tela.mp4, feita pelo tutorial.mjs)
  const fonteRel = arg('video', cfg.narracao || cfg.video || (cfg.tipo === 'tutorial' ? 'trabalho/tela.mp4' : '')
    || pedido.narracao || (pedido.videos?.length > 1 ? 'juntado.mp4' : pedido.videos?.[0]) || '');
  // várias vozes (motor\personagens.mjs): o palavras.json já diz quem fala cada palavra; transcrever por cima apagaria isso
  if (arg('video') === undefined && lerJson(path.join(PASTA, 'palavras.json')).origem === 'personagens' && (!cfg.narracao || cfg.narracao === lerJson(path.join(PASTA, 'falas.json')).narracao)) {
    console.log('A fala deste vídeo já foi reconhecida, com quem fala cada parte (motor\\personagens.mjs). Não precisa transcrever: use o palavras.json e o falas.json. Mudou um áudio? Rode o personagens.mjs de novo.');
    process.exit(0);
  }
  const SAIDA = arg('saida');
  const VIDEO = path.resolve(PASTA, fonteRel);
  if (!fonteRel || !fs.existsSync(VIDEO)) { console.log('Não achei o vídeo/áudio para transcrever:', VIDEO); process.exit(2); }
  const MODELO = arg('modelo', MODELO_PADRAO);
  const st = fs.statSync(VIDEO);

  // vídeo sem faixa de som (gravação de tela muda, animação): não há fala. Grava o palavras.json vazio e segue: o vídeo sai sem legenda
  const infoFonte = String(spawnSync(FFMPEG, ['-hide_banner', '-i', VIDEO], { windowsHide: true }).stderr);
  if (/Stream #.*Video:/.test(infoFonte) && !/Stream #.*Audio:/.test(infoFonte)) {
    const d = infoFonte.match(/Duration: (\d+):(\d+):([\d.]+)/), duracao = d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0;
    fs.writeFileSync(SAIDA || path.join(PASTA, 'palavras.json'), JSON.stringify({ duracao, semSom: true, texto: '', palavras: [] }, null, 1));
    if (!SAIDA) fs.writeFileSync(path.join(TRAB, 'transcricao.json'), JSON.stringify({ chave: [path.basename(VIDEO), st.size, Math.round(st.mtimeMs), MODELO, 0].join('|'), fonte: fonteRel, modelo: MODELO, palavras: 0, duracao, em: new Date().toISOString() }, null, 1));
    console.log('Este vídeo não tem som: não há fala para reconhecer. Ele sai sem legenda.');
    console.log('FIM ' + JSON.stringify({ palavras: 0, duracao, semSom: true }));
    process.exit(0);
  }

  // ---- áudio 16 kHz mono float (guardado para retomar) ----
  const audioArq = path.join(TRAB, 'audio16k.f32'), audioInfo = path.join(TRAB, 'audio16k.json');
  const chaveAudio = [path.basename(VIDEO), st.size, Math.round(st.mtimeMs)].join('|');
  if (!(fs.existsSync(audioArq) && lerJson(audioInfo).chave === chaveAudio)) {
    console.log('Extraindo o áudio...');
    const tmp = audioArq + '.parcial';
    const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', VIDEO, '-vn', '-ac', '1', '-ar', String(SR), '-f', 'f32le', tmp], { maxBuffer: 1 << 24 });
    if (r.status !== 0) { console.log(String(r.stderr)); process.exit(1); }
    fs.renameSync(tmp, audioArq);
    fs.writeFileSync(audioInfo, JSON.stringify({ chave: chaveAudio }));
  }
  const b = fs.readFileSync(audioArq);
  const audio = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
  const DUR = audio.length / SR;
  // pedaços: 10 s em vídeo curto (com som de jogo/música o Whisper perde fala em pedaço longo); vídeo de mais de 10 min
  // (live, podcast) usa 20 s: ~1,5x mais rápido e, medido numa live de jogo, achou a mesma fala (ou mais)
  const JANELA = +arg('janela', 0) || (DUR > 600 ? 20 : 10);
  const CHAVE = [path.basename(VIDEO), st.size, Math.round(st.mtimeMs), MODELO, JANELA].join('|');

  // ---- andamento salvo ----
  const parcialArq = path.join(TRAB, 'transcricao-parcial.json');
  let parcial = lerJson(parcialArq);
  if (parcial.chave !== CHAVE) parcial = { chave: CHAVE, feitos: {} };
  const inicios = []; for (let ini = 0; ini < DUR; ini += JANELA) inicios.push(ini);
  const faltam = inicios.filter((ini) => !parcial.feitos[ini]);
  if (faltam.length < inicios.length) console.log(`Retomando: ${inicios.length - faltam.length} de ${inicios.length} pedaços já estavam prontos.`);

  // silêncio: RMS do miolo do pedaço abaixo de ~-50 dBFS = nada a reconhecer
  const rms = (a0, a1) => { let s = 0, n = 0; for (let i = a0; i < a1; i += 4) { s += audio[i] * audio[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
  let pulados = 0;
  let fila = faltam.filter((ini) => {
    if (rms(Math.floor(ini * SR), Math.floor(Math.min(DUR, ini + JANELA) * SR)) < 0.003) { parcial.feitos[ini] = { p: [] }; pulados++; return false; }
    return true;
  });
  if (pulados) console.log(`${pulados} pedaço(s) em silêncio pulados.`);

  // ---- trabalhadores ----
  const nucleos = os.availableParallelism?.() || os.cpus().length;
  const PARALELO = Math.max(1, Math.min(8, +arg('paralelo', 0) || PARALELO_AUTO(nucleos)));
  const threads = Math.max(1, +arg('threads', 0) || (PARALELO > 1 ? 2 : Math.min(8, nucleos)));
  console.log(`Reconhecendo com ${MODELO} (${PARALELO} pedaço(s) ao mesmo tempo, ${threads} núcleo(s) cada) — ${(DUR / 60).toFixed(1)} min de áudio`);

  let gravadoEm = Date.now(), feitosAgora = 0;
  const t0 = Date.now(), totalFila = fila.length;
  const gravar = () => { fs.writeFileSync(parcialArq, JSON.stringify(parcial)); gravadoEm = Date.now(); };
  const progresso = () => {
    const feitos = Object.keys(parcial.feitos).length, seg = (Date.now() - t0) / 1000;
    const restante = feitosAgora ? Math.round(seg / feitosAgora * (totalFila - feitosAgora)) : null;
    console.log('PROGRESSO ' + JSON.stringify({ feitos, total: inicios.length, segundosVideo: Math.min(DUR, feitos * JANELA), duracao: +DUR.toFixed(1), restante }));
    andar('Reconhecendo a fala', feitos / Math.max(1, inicios.length) * 100, { pasta: PASTA, restante, tipo: 'preparo' });
  };
  progresso();

  if (fila.length) {
    const ARQ = fileURLToPath(import.meta.url);
    let prox = 0;
    const filhos = [];
    const parar = () => filhos.forEach((f) => { try { f.kill(); } catch {} });
    process.on('SIGINT', () => { parar(); gravar(); process.exit(130); });
    process.on('SIGTERM', () => { parar(); gravar(); process.exit(143); });
    // modelo faltando: baixa aqui, 1 vez (os ajudantes rodam juntos e baixariam ao mesmo tempo no mesmo arquivo)
    if (!temWhisper(MODELO)) {
      console.log(`Baixando ${MODELO} (só na primeira vez)...`);
      try { await (await carregarWhisper(MODELO, { device: 'cpu' })).dispose?.(); }
      catch (e) { console.log('Não consegui baixar o modelo do Whisper:', e.message, '— confira a internet e rode de novo.'); process.exit(1); }
    }
    const rodarAjudantes = () => {
      prox = 0; fila = fila.filter((i0) => !parcial.feitos[i0]);
      return new Promise((ok, falha) => {
        let vivos = PARALELO, erroFatal = null;
        for (let w = 0; w < PARALELO; w++) {
          const f = spawn(process.execPath, [ARQ, '--ajudante', '--audio', audioArq, '--modelo', MODELO, '--threads', String(threads)], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
          filhos.push(f);
          let errTxt = '';
          f.stderr.on('data', (d) => { errTxt = (errTxt + d).slice(-2000); });
          const mandar = () => {
            if (erroFatal || prox >= fila.length) { f.stdin.end(); return; }
            const i0 = fila[prox++];
            f.stdin.write(JSON.stringify({ ini: i0, a: Math.max(0, i0 - 2), z: Math.min(DUR, i0 + JANELA + 2) }) + '\n');
          };
          readline.createInterface({ input: f.stdout }).on('line', (l) => {
            if (!l.startsWith('R ')) return;
            const m = JSON.parse(l.slice(2));
            if (m.tipo === 'pronto') return mandar();
            if (m.tipo === 'falhou' || m.tipo === 'erro') { erroFatal = erroFatal || (m.ini !== undefined ? `pedaço ${m.ini} s: ` : '') + m.erro; parar(); return; }
            // guarda só as palavras do miolo do pedaço
            const p = [];
            for (const c of m.chunks) {
              const ta = m.a + c.timestamp[0], tb = m.a + (c.timestamp[1] ?? c.timestamp[0] + 0.3), meio = (ta + tb) / 2;
              if (meio >= m.ini && meio < m.ini + JANELA && c.text.trim()) p.push({ w: c.text.trim(), t0: +ta.toFixed(3), t1: +Math.min(tb, DUR).toFixed(3) });
            }
            parcial.feitos[m.ini] = { p };
            feitosAgora++;
            console.log(`  ${m.ini.toFixed(0)}-${Math.min(DUR, m.ini + JANELA).toFixed(0)} s: ${String(m.texto || '').trim()}`);
            progresso();
            if (Date.now() - gravadoEm > 10000) gravar();
            mandar();
          });
          f.on('close', (codigo) => {
            if (codigo && !erroFatal && prox < fila.length + PARALELO) erroFatal = erroFatal || `um ajudante fechou (código ${codigo}) ${errTxt.split('\n').filter((x) => x.trim() && !/Warning/.test(x)).slice(-2).join(' ')}`;
            if (--vivos === 0) { gravar(); erroFatal ? falha(new Error(erroFatal)) : ok(); }
          });
        }
      });
    };
    try {
      try { await rodarAjudantes(); } catch (e) {
        // arquivo do modelo estragado (download interrompido antes): apaga, baixa de novo aqui e tenta mais 1 vez
        if (!ERRO_MODELO_QUEBRADO.test(e.message)) throw e;
        console.log(`O modelo ${MODELO} estava com arquivo estragado (download interrompido). Apagando e baixando de novo...`);
        apagarModelo(MODELO);
        await (await carregarWhisper(MODELO, { device: 'cpu' })).dispose?.();
        await rodarAjudantes();
      }
    } catch (e) { console.log('O reconhecimento parou:', e.message); process.exit(1); }
    // algum pedaço ficou sem resposta (ajudante caiu no fim)? não grava resultado incompleto
    if (inicios.some((i0) => !parcial.feitos[i0])) { console.log('O reconhecimento parou antes do fim. Rode de novo: continua de onde parou.'); process.exit(1); }
  }

  // sem [Música], (risos)... e sem os laços de alucinação ("e aí e aí e aí…") — motor\fala.mjs
  const brutas = inicios.flatMap((ini) => parcial.feitos[ini]?.p || []);
  const palavras = limpar(brutas);
  if (brutas.length - palavras.length) console.log(`Limpeza: ${brutas.length - palavras.length} palavra(s) tiradas (marcações de som e repetições do Whisper).`);
  fs.writeFileSync(SAIDA || path.join(PASTA, 'palavras.json'), JSON.stringify({ duracao: DUR, texto: palavras.map((p) => p.w).join(' '), palavras }, null, 1));
  if (!SAIDA) fs.writeFileSync(path.join(TRAB, 'transcricao.json'), JSON.stringify({ chave: CHAVE, fonte: fonteRel, modelo: MODELO, palavras: palavras.length, duracao: DUR, em: new Date().toISOString() }, null, 1));
  fs.rmSync(parcialArq, { force: true });
  fs.rmSync(audioArq, { force: true }); fs.rmSync(audioInfo, { force: true });
  console.log(palavras.length, 'palavras ->', SAIDA || path.join(PASTA, 'palavras.json'));
  console.log('FIM ' + JSON.stringify({ palavras: palavras.length, duracao: +DUR.toFixed(1), segundos: Math.round((Date.now() - t0) / 1000) }));
  process.exit(0);
}

// quantos pedaços ao mesmo tempo (medido num i5 de 16 núcleos: 3 processos x 2 núcleos = 5,3x o tempo real; 1 x 8 = 4,3x;
// 4 x 2 = 3,7x; 6 x 1 = 0,7x — mais processos disputam a memória e ficam bem mais lentos)
function PARALELO_AUTO(nucleos) { return Math.max(1, Math.min(3, Math.floor(nucleos / 5))); }
