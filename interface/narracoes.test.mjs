import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ffmpeg } from '../motor/dependencias.mjs';
import { exportarNarracao } from './narracoes.mjs';

function servidor(t) {
  const s = createServer((req, res) => exportarNarracao(req, res, (r, status) => r.writeHead(status).end()));
  s.listen(0, '127.0.0.1');
  t.after(() => s.close());
  return async (body, n) => {
    if (!s.listening) await new Promise(resolve => s.once('listening', resolve));
    return fetch('http://127.0.0.1:' + s.address().port, {
      method: 'POST', headers: { 'X-Video-Bytes': String(n) }, body,
    });
  };
}

test('recusa divisão inválida e arquivo vazio', async t => {
  const enviar = servidor(t);
  for (const n of [0, 1.5, 3, 4]) assert.equal((await enviar('abc', n)).status, 400);
});

const rodar = (...args) => execFileSync(ffmpeg(), ['-v', 'error', ...args], { windowsHide: true });
const imagem = arq => rodar('-i', arq, '-map', '0:v', '-c:v', 'copy', '-f', 'hash', '-');

for (const duracao of [0.5, 3]) {
  test('copia o vídeo de 2 s e ajusta a voz de ' + duracao + ' s', async t => {
    const enviar = servidor(t);
    const pasta = await mkdtemp(join(tmpdir(), 'teste-narracao-'));
    t.after(() => rm(pasta, { recursive: true, force: true }));
    const entrada = join(pasta, 'video.mp4'), saida = join(pasta, 'novo.mp4');
    rodar('-f', 'lavfi', '-i', 'testsrc2=s=160x90:d=2', '-f', 'lavfi', '-i', 'anullsrc=d=2', '-c:v', 'libx264', entrada);
    const video = await readFile(entrada);
    const voz = rodar('-f', 'lavfi', '-i', 'sine=d=' + duracao, '-f', 'wav', '-');
    const r = await enviar(Buffer.concat([video, voz]), video.length);
    assert.equal(r.status, 200);
    await writeFile(saida, Buffer.from(await r.arrayBuffer()));
    assert.deepEqual(imagem(saida), imagem(entrada));
    const pcm = rodar('-i', saida, '-ar', '8000', '-ac', '1', '-f', 's16le', '-');
    assert.ok(Math.abs(pcm.length / 16000 - 2) < 0.1);
    assert.ok(pcm.subarray(0, 4000).some(Boolean));
    assert.equal(pcm.subarray(24000).some(Boolean), duracao > 2);
  });
}
