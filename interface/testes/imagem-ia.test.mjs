// Thumbnail "Criar com IA": achar a imagem que a IA gravou e o caminho inteiro pela tela, com um Antigravity DE MENTIRA (não gasta cota).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { abrirPrograma, abrirTela, api, ffmpeg } from './apoio.mjs';
import { acharImagem, montarPrompt, tipoDaImagem } from '../imagem-ia.mjs';

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-ia-')), casa = path.join(T, 'casa'), bin = path.join(T, 'bin');
const cerebro = path.join(casa, '.gemini', 'antigravity-cli', 'brain'), foto = path.join(T, 'foto.png'), registro = path.join(T, 'registro.json');
let prog, tela;

// o de mentira: responde versão, conta e modelos; no pedido, grava uma imagem na pasta da conversa e diz o caminho
const FALSO = `import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), T = ${JSON.stringify(T)};
if (a[0] === '--version') { console.log('9.9.9'); process.exit(0); }
if (a.includes('--help') || a[0] === 'help') { console.log('  --settings  x\\n  --effort  x\\n  --model  x'); process.exit(0); }
if (a[0] === 'login') { console.log('ok'); process.exit(0); }
if (a[0] === 'models') { console.log('modelo-high\\tAlto\\nmodelo-low\\tBaixo'); process.exit(0); }
if (a[0] === 'usage') { console.log('{}'); process.exit(0); }
let t = ''; for await (const b of process.stdin) t += b;
const pedido = JSON.parse(t).message.content, id = 'conversa-' + Date.now(), P = path.join(${JSON.stringify(cerebro)}, id);
fs.writeFileSync(path.join(T, 'registro.json'), JSON.stringify({ a, pedido, arquivos: fs.readdirSync('.').sort(), permissoes: JSON.parse(fs.readFileSync('permissoes.json', 'utf8')) }));
const diz = (o) => console.log(JSON.stringify(o));
diz({ event: 'init', conversation_id: id, init: { model: 'modelo-low' } });
if (pedido.includes('DEMORE')) await new Promise((ok) => setTimeout(ok, 60000));
let r = 'Não posso criar essa imagem.';
if (!pedido.includes('RECUSE')) { fs.mkdirSync(P, { recursive: true }); const f = path.join(P, 'img_' + Date.now() + '.png'); fs.writeFileSync(f, fs.readFileSync(path.join(T, 'foto.png'))); r = f; }
diz({ event: 'result', result: { status: 'SUCCESS', response: r } });`;

// Claude de mentira: escreve a página e roda o desenhista DE VERDADE (motor\desenhar-imagem.mjs)
const FALSO_CLAUDE = `import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const a = process.argv.slice(2), diz = (o) => console.log(JSON.stringify(o));
if (a[0] === '--version') { console.log('9.9.9'); process.exit(0); }
if (a.includes('--help')) { console.log('  --effort  x\\n  auth  x'); process.exit(0); }
if (a[0] === 'auth') { console.log('{"loggedIn": true}'); process.exit(0); }
if (a.includes('/usage')) { diz({ type: 'result', subtype: 'success', result: '' }); process.exit(0); }
let pedido = ''; for await (const b of process.stdin) pedido += b;
const antes = fs.readdirSync('.').sort(), tinha = fs.existsSync('imagem.html');
fs.writeFileSync('imagem.html', tinha ? fs.readFileSync('imagem.html', 'utf8').replace('#ff0000', '#0000ff')
  : '<body style="margin:0;background:#ff0000"><img src="apoio-1.png"><img src="http://example.com/x.png"><img src="/../../x.png"><script type="module">import * as T from "/three/build/three.module.js"; window.PRONTO = !!T.Scene;</script>');
diz({ type: 'system', subtype: 'init', model: 'opus' });
diz({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'node desenhar.mjs' } }] } });
const r = spawnSync(process.execPath, ['desenhar.mjs'], { encoding: 'utf8', windowsHide: true });
fs.writeFileSync(path.join(${JSON.stringify(T)}, 'claude.json'), JSON.stringify({ a, pedido, antes, saida: r.stdout + r.stderr }));
diz({ type: 'result', subtype: 'success', result: 'PRONTO' });`;

before(async () => {
  for (const d of [cerebro, bin]) fs.mkdirSync(d, { recursive: true });
  spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360', '-frames:v', '1', foto], { windowsHide: true });
  fs.writeFileSync(path.join(bin, 'falso.mjs'), FALSO);
  fs.writeFileSync(path.join(bin, 'agy.cmd'), `@"${process.execPath}" "${path.join(bin, 'falso.mjs')}" %*\r\n`);
  fs.writeFileSync(path.join(bin, 'claude.mjs'), FALSO_CLAUDE);
  fs.writeFileSync(path.join(bin, 'claude.cmd'), `@"${process.execPath}" "${path.join(bin, 'claude.mjs')}" %*\r\n`);
  for (const [n, js] of [['agy', 'falso'], ['claude', 'claude']]) fs.writeFileSync(path.join(bin, n), `#!/bin/sh\nexec "${process.execPath}" "${path.join(bin, js + '.mjs')}" "$@"\n`, { mode: 0o755 }); // Mac/Linux
  const antes = { PATH: process.env.PATH, USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
  process.env.PATH = `${bin}${path.delimiter}${antes.PATH}`; process.env.USERPROFILE = casa; process.env.HOME = casa;
  try { prog = await abrirPrograma(); } finally { for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  tela = await abrirTela(prog);
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); fs.rmSync(T, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });

test('só vale imagem nova e de dentro da pasta da IA', () => {
  const raiz = path.join(T, 'raiz'), conv = path.join(raiz, 'abcdefgh-1'); fs.mkdirSync(conv, { recursive: true });
  const boa = path.join(conv, 'a b.png'), fora = path.join(T, 'fora.png'); fs.copyFileSync(foto, boa); fs.copyFileSync(foto, fora);
  const real = fs.realpathSync(boa);
  assert.equal(acharImagem({ raiz, texto: `Pronto:\n${boa}` }), real);
  assert.equal(acharImagem({ raiz, texto: 'file:///' + boa.replace(/\\/g, '/').replace(/ /g, '%20') }), real);
  assert.equal(acharImagem({ raiz, texto: 'feito', conversa: 'abcdefgh-1' }), real);
  assert.equal(acharImagem({ raiz, texto: fora }), null);
  assert.equal(acharImagem({ raiz, texto: path.join(conv, '..', '..', 'fora.png') }), null);
  assert.equal(acharImagem({ raiz, texto: boa, desde: Date.now() + 60_000 }), null);
  assert.equal(acharImagem({ raiz, conversa: '..' }), null);
  assert.equal(tipoDaImagem(fs.readFileSync(foto)), '.png'); assert.equal(tipoDaImagem(Buffer.from('MZ isto nao e imagem')), null);
  assert.match(montarPrompt({ ferramenta: 'x', pedido: 'gato', formato: '9x16' }), /9:16/);
});

test('pela tela: anexa apoio, cria, entra de fundo, muda um detalhe, põe por cima e apaga', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => irPara('thumb')); await pag.click('#th-origem [data-v="ia"]');
  await pag.waitForFunction(() => /Descreva/.test(document.querySelector('#th-ia-criar').title));
  assert.equal(await pag.inputValue('#th-ia-qual'), 'claude'); await pag.selectOption('#th-ia-qual', 'antigravity'); // a escolhida no programa vem marcada
  await pag.setInputFiles('#th-ia-soltar + input[type=file]', foto); await pag.waitForSelector('#th-ia-apoios img');
  await pag.fill('#th-ia-pedido', 'um gato & um "robô"'); await pag.click('#th-ia-criar');
  await pag.waitForSelector('.th-ia-item.sel', { timeout: 30_000 });
  let r = JSON.parse(fs.readFileSync(registro, 'utf8'));
  assert.deepEqual(r.arquivos, ['apoio-1.png', 'permissoes.json']); assert.deepEqual(r.permissoes.permissions.deny, ['command(*)']);
  assert.ok(!r.a.includes('--dangerously-skip-permissions')); assert.ok(r.a.includes('permissoes.json') && r.a.includes('modelo-low'));
  assert.match(r.pedido, /um gato & um "robô"/); assert.match(r.pedido, /16:9/);
  // a imagem está na thumbnail: o meio não é mais o fundo escuro vazio
  assert.ok(await pag.evaluate(() => { const c = document.querySelector('#th-canvas'), d = c.getContext('2d').getImageData(600, 100, 200, 200).data; return Math.max(...d.filter((_, i) => i % 4 !== 3)) > 150; }));
  await pag.click('#th-formato [data-v="9x16"]'); await pag.check('#th-ia-base'); await pag.fill('#th-ia-pedido', 'troque a cor'); await pag.click('#th-ia-criar');
  await pag.waitForFunction(() => document.querySelectorAll('.th-ia-item').length === 2, null, { timeout: 30_000 });
  r = JSON.parse(fs.readFileSync(registro, 'utf8')); assert.deepEqual(r.arquivos, ['apoio-1.png', 'partida.png', 'permissoes.json']); assert.match(r.pedido, /9:16/);
  await pag.click('.th-ia-item [data-a="cima"]'); await pag.waitForSelector('#th-camadas .th-camada-item');
  const l = (await api(prog, '/api/imagem-ia/lista')).d; assert.equal(l.length, 2); assert.equal(l[0].pedido, 'troque a cor');
  assert.equal((await api(prog, l[0].url, undefined, 'DELETE')).status, 200); assert.equal((await api(prog, '/api/imagem-ia/lista')).d.length, 1);
  assert.deepEqual(erros, []);
});

test('recusa da IA vira aviso, cancelar para na hora e nome estranho não sai da pasta', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag } = tela;
  await pag.uncheck('#th-ia-base'); // a imagem de partida foi apagada no teste de cima
  await pag.fill('#th-ia-pedido', 'RECUSE'); await pag.click('#th-ia-criar');
  await pag.waitForFunction(() => /Não posso criar/.test(document.querySelector('#th-ia-msg').textContent), null, { timeout: 30_000 });
  await pag.fill('#th-ia-pedido', 'DEMORE'); await pag.click('#th-ia-criar');
  await pag.waitForFunction(() => /Desenhando/.test(document.querySelector('#th-ia-msg').textContent), null, { timeout: 30_000 });
  await pag.click('#th-ia-cancelar'); await pag.waitForFunction(() => document.querySelector('#th-ia-msg').textContent === 'Cancelado.');
  await pag.waitForTimeout(2500); // o programa da IA morre e libera o próximo pedido
  await pag.fill('#th-ia-pedido', 'outra'); await pag.click('#th-ia-criar');
  await pag.waitForFunction(() => /^Pronta/.test(document.querySelector('#th-ia-msg').textContent), null, { timeout: 30_000 });
  for (const n of ['..%2f..%2f..%2fpackage.json', 'x.json', '%E0%A4%A']) assert.equal((await fetch(`${prog.url}/api/imagem-ia/arq/${n}`)).status, 404, n);
});

test('Claude desenha por código: gera, guarda o código, muda a partir dele e apaga tudo junto', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, dir = path.join(prog.projetos, 'thumbs', 'ia'), lido = () => JSON.parse(fs.readFileSync(path.join(T, 'claude.json'), 'utf8'));
  const cor = (f) => [...spawnSync(ffmpeg, ['-loglevel', 'error', '-i', f, '-vf', 'crop=2:2:1000:1000,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true }).stdout];
  const criar = async (p) => { await pag.fill('#th-ia-pedido', p); await pag.click('#th-ia-criar'); await pag.waitForFunction(() => !document.querySelector('#th-ia-criar').disabled, null, { timeout: 60_000 });
    assert.match(await pag.textContent('#th-ia-msg'), /^Pronta/); return (await api(prog, '/api/imagem-ia/lista')).d[0]; };
  await pag.selectOption('#th-ia-qual', 'claude'); await pag.click('#th-formato [data-v="16x9"]'); await pag.uncheck('#th-ia-base');
  const um = await criar('quadrado vermelho'); let r = lido();
  assert.deepEqual(r.antes, ['apoio-1.png', 'desenhar.mjs']); assert.ok(r.a.includes('Bash(node desenhar.mjs)') && r.a.includes('Write(desenhar.mjs)') && !r.a.includes('--dangerously-skip-permissions'));
  assert.match(r.saida, /imagem\.png pronta \(1920x1080\)/); assert.match(r.saida, /não carregou: http:\/\/example\.com/); assert.doesNotMatch(r.saida, /PRONTO não virou/);
  assert.ok(cor(path.join(dir, um.nome))[0] > 240);
  const fonte = path.join(dir, um.nome.replace('.png', '-fonte')); assert.deepEqual(fs.readdirSync(fonte).sort(), ['apoio-1.png', 'imagem.html']);
  await pag.check('#th-ia-base'); const dois = await criar('agora azul'); r = lido();
  assert.ok(r.antes.includes('imagem.html') && r.antes.includes('apoio-2.png') && !r.antes.some((n) => /^partida/.test(n))); assert.match(r.pedido, /código da imagem atual/);
  assert.ok(cor(path.join(dir, dois.nome))[2] > 240);
  assert.equal((await api(prog, um.url, undefined, 'DELETE')).status, 200); assert.ok(!fs.existsSync(fonte));
  assert.deepEqual(erros, []);
});
