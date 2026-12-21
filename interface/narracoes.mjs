import { mkdtemp, open, rm, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ffmpeg } from '../motor/dependencias.mjs';

const executar = promisify(execFile);

// O navegador concatena os dois arquivos em um Blob. A divisão pode cair no meio de um bloco.
async function receber(req, video, voz, divisao) {
  const v = await open(video, 'wx');
  try {
    const a = await open(voz, 'wx');
    try {
      for await (const bloco of req) {
        const n = Math.min(divisao, bloco.length);
        if (n) await v.writeFile(bloco.subarray(0, n));
        if (n < bloco.length) await a.writeFile(bloco.subarray(n));
        divisao -= n;
      }
    } finally { await a.close(); }
  } finally { await v.close(); }
}

export async function exportarNarracao(req, res, json) {
  const total = Number(req.headers['content-length']);
  const divisao = Number(req.headers['x-video-bytes']);
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(divisao) || divisao <= 0 || divisao >= total)
    return json(res, 400, { erro: 'Escolha um vídeo e uma narração válidos.' });
  if (total > 2 ** 31) return json(res, 413, { erro: 'O vídeo e a narração juntos devem ter até 2 GB.' });

  const pasta = await mkdtemp(join(tmpdir(), 'volktra-voz-'));
  const video = join(pasta, 'video.mp4'), voz = join(pasta, 'voz'), saida = join(pasta, 'saida.mp4');
  const controle = new AbortController();
  const cancelar = () => controle.abort();
  res.once('close', cancelar);
  try {
    await receber(req, video, voz, divisao);
    if (res.destroyed) return;
    await executar(ffmpeg(), [
      '-nostdin', '-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov', '-i', video,
      '-protocol_whitelist', 'file', '-format_whitelist', 'mov,mp3,wav,flac,ogg', '-i', voz,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
      '-af', 'apad=packet_size=1024', '-shortest', '-movflags', '+faststart', saida,
    ], { windowsHide: true, signal: controle.signal });
    const { size } = await stat(saida);
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': size, 'Cache-Control': 'no-store' });
    await pipeline(createReadStream(saida), res);
  } catch (e) {
    if (!res.destroyed && !res.headersSent) {
      console.error('Falha ao exportar narração', e.message);
      json(res, 422, { erro: 'Não foi possível exportar. Confira os formatos e o espaço livre em disco.' });
    }
  } finally {
    res.off('close', cancelar);
    await rm(pasta, { recursive: true, force: true, maxRetries: 3 }).catch(e => console.error(e.message));
  }
}
