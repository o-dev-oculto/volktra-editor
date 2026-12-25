// Achar o Claude Code certo, vídeo sem som, erro no preparo sem fechar o programa e link de perfil que falha
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { RAIZ, abrirPrograma, api, espera, ffmpeg, gravar, lerJson } from './apoio.mjs';

const WIN = process.platform === 'win32';
/** roda o ias.mjs num processo com o PATH e as pastas do usuário inventados → conferirIA('claude') */
function detectar({ antes = [], local = null, desktop = false }) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-ia-teste-'));
  try {
    const cmd = (dir, corpo) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, WIN ? 'claude.cmd' : 'claude'), WIN ? `@echo off\r\n${corpo}\r\n` : `#!/bin/sh\n${corpo.replace('exit /b', 'exit').replace(/^echo (.*)$/, "echo '$1'")}\n`, { mode: 0o755 }); return dir; };
    const L = path.join(T, 'Local'), apps = path.join(L, 'Microsoft', 'WindowsApps'); fs.mkdirSync(apps, { recursive: true });
    if (desktop) { cmd(apps, `echo abriu> "${path.join(T, 'abriu.txt')}"`); fs.writeFileSync(path.join(apps, 'claude.exe'), ''); }
    const dirs = antes.map((c, i) => cmd(path.join(T, `pasta ${i}`), c));
    if (local) { cmd(path.join(T, 'bom'), local); dirs.push(path.join(T, 'bom')); }
    const sis = WIN ? `${process.env.SystemRoot}\\System32` : '/usr/bin:/bin';
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(pathToFileURL(path.join(RAIZ, 'interface', 'ias.mjs')).href)}); const a = await m.conferirIA('claude'); m.esquecerIA('claude'); console.log(JSON.stringify({ ...a, sinc: m.versaoIA('claude').versao, desktop: m.temClaudeDesktop() }));`],
      { encoding: 'utf8', env: { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, TEMP: T, USERPROFILE: T, HOME: T, LOCALAPPDATA: L, APPDATA: path.join(T, 'Roaming'), PATH: [apps, ...dirs, sis].join(path.delimiter) } });
    return { ...JSON.parse(r.stdout.trim().split('\n').pop()), abriuDesktop: fs.existsSync(path.join(T, 'abriu.txt')) };
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
}
test('Claude: o app desktop na frente não esconde o Claude Code', { skip: !WIN }, () => {
  const r = detectar({ desktop: true, local: 'echo 2.1.358 (Claude Code)' });
  assert.equal(r.instalado, true); assert.equal(r.versao, '2.1.358'); assert.equal(r.sinc, '2.1.358'); assert.equal(r.abriuDesktop, false);
});
test('Claude: uma instalação quebrada na frente não esconde a boa', () => {
  const r = detectar({ antes: ['exit /b 1', 'exit /b 0'], local: 'echo 2.1.358 (Claude Code)' });
  assert.equal(r.instalado, true); assert.equal(r.versao, '2.1.358');
});
test('Claude: só o app desktop = não instalado, com o aviso certo e sem abrir o app', { skip: !WIN }, () => {
  const r = detectar({ desktop: true });
  assert.deepEqual([r.instalado, r.desktop, r.abriuDesktop], [false, true, false]);
  assert.equal(detectar({}).desktop, false);
});

test('Vídeo sem som, erro de arquivo no preparo e link de perfil que falha', { concurrency: 3 }, async (t0) => {
  const prog = await abrirPrograma();
  try {
    const partes = [t0.test('vídeo sem som é editado, sem legenda', async () => {
    // vídeo sem som: o reconhecimento termina bem, com o palavras.json vazio
    const M = path.join(prog.projetos, 'video-mudo'); fs.mkdirSync(M, { recursive: true });
    assert.equal(spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=270x480:r=30:d=2', '-pix_fmt', 'yuv420p', path.join(M, 'a.mp4')]).status, 0);
    const t = spawnSync(process.execPath, [path.join(prog.raiz, 'motor', 'transcrever.mjs'), '--pasta', M, '--video', 'a.mp4'], { encoding: 'utf8' });
    assert.equal(t.status, 0, t.stdout + t.stderr); assert.match(t.stdout, /não tem som/);
    const pal = lerJson(M, 'palavras.json'); assert.equal(pal.semSom, true); assert.deepEqual(pal.palavras, []);
    gravar(path.join(M, 'edicao.json'), { video: 'a.mp4', carimbos: [], sons: [] });
    const ed = spawnSync(process.execPath, [path.join(prog.raiz, 'motor', 'editar.mjs'), '--pasta', M], { encoding: 'utf8' });
    assert.equal(ed.status, 0, ed.stdout + ed.stderr);
    assert.ok(fs.existsSync(path.join(M, 'video_editado.mp4')));
    }), t0.test('erro de arquivo no preparo não fecha o programa', async () => {
    // falas.json que não dá para apagar (aqui: uma pasta): a edição para com aviso e o programa continua aberto
    if ((await api(prog, '/api/claude')).d.instalado) {
      const Q = path.join(prog.projetos, 'video-q'); fs.mkdirSync(path.join(Q, 'falas.json'), { recursive: true });
      gravar(path.join(Q, 'pedido.json'), { nome: 'q', tipo: 'animado', formato: 'animado', personagens: { lista: [{ nome: 'A' }] } });
      assert.equal((await api(prog, '/api/projetos/q/editar', {})).status, 200); await espera(800);
      const e = (await api(prog, '/api/projetos/q/edicao')).d; assert.equal(e.status, 'erro'); assert.match(e.erro, /erro no computador/);
    }
    }), t0.test('link de perfil que falha mostra o erro e não prende o programa', async () => {
    // perfil com link: o download falha → mostra o erro e o programa não fica "ocupado"
    const { criarPerfis } = await import(pathToFileURL(path.join(prog.raiz, 'interface', 'perfis.mjs')).href);
    const criador = { status: () => null, estado: () => null, ocupado: () => false, cancelar: () => false, iniciar: () => ({ status: 'na-fila' }) };
    const pf = criarPerfis({ PROJETOS: prog.projetos, criarEditor: () => criador, baixarLink: async () => { throw new Error('vídeo privado'); }, log() {} });
    const chama = async (metodo, rota, corpo = {}) => { let r; await pf.rotas({ method: metodo }, {}, rota, new URL('http://x' + rota), { json: (_, s, d) => { r = { s, d }; }, lerCorpo: async () => JSON.stringify(corpo) }); return r; };
    const { d: { id } } = await chama('POST', '/api/perfis/criar', { nome: 'Canal X', comoSao: 'x', link: 'https://youtu.be/abc' });
    assert.equal((await chama('POST', `/api/perfis/${id}/gerar`)).d.status, 'baixando'); await espera(50);
    assert.equal(pf.ocupado(), false);
    const ed = (await chama('GET', `/api/perfis/${id}/edicao`)).d; assert.equal(ed.status, 'erro'); assert.match(ed.erro, /vídeo privado/);
    assert.equal((await chama('GET', '/api/perfis')).d.find((p) => p.id === id).criando, false);
    const inteiro = (await chama('GET', `/api/perfis/${id}`)).d; assert.equal(inteiro.baixando, null); assert.equal(inteiro.tarefa.status, 'erro');
    })];
    await Promise.all(partes);
  } finally { await prog.fechar(); }
});
