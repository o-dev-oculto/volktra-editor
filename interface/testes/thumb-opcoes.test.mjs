// Thumbnail: "Gerar opções" (6 opções do vídeo e da foto, texto, desfazer, trocar de vídeo) e "Recortar a pessoa". O recorte é simulado
// aqui (o modelo tem 25 MB e pode não estar neste computador); a rota de verdade só é conferida se ele já estiver baixado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, abrirPrograma, abrirTela, ffmpeg, gravar, video } from './apoio.mjs';

let prog, tela, foto, pedidos = [], semPessoa = false;
const MODELO = path.join('modelos-voz', 'Xenova', 'modnet'), temModelo = fs.existsSync(path.join(RAIZ, MODELO, 'onnx', 'model.onnx'));
before(async () => {
  prog = await abrirPrograma();
  if (temModelo) fs.cpSync(path.join(RAIZ, MODELO), path.join(prog.raiz, MODELO), { recursive: true });
  for (const [id, titulo] of [['viagem', 'Minha viagem para o deserto'], ['receita', 'Como fazer pão em 30 minutos | Canal']]) {
    const P = path.join(prog.projetos, 'video-' + id);
    gravar(path.join(P, 'pedido.json'), { titulo, id, formato: 'somente-video', videos: [], status: 'aguardando', criadoEm: new Date().toISOString() });
    video(path.join(P, 'video_editado.mp4'), { seg: 4, tam: '640x360' });
  }
  foto = path.join(prog.projetos, 'foto.png');
  spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'mandelbrot=s=800x600', '-frames:v', '1', foto], { windowsHide: true });
  tela = await abrirTela(prog); if (!tela) return;
  const { pag } = tela, png = fs.readFileSync(foto).toString('base64');
  await pag.route('**/api/recorte/*', (r) => {
    const rota = r.request().url().split('/').pop(); pedidos.push(rota); const dar = (status, d) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(d) });
    if (rota === 'estado') return dar(200, { pronto: true });
    if (rota === 'rostos') return dar(200, { rostos: r.request().postDataJSON().imagens.map(() => [{ cx: 0.5, cy: 0.35, w: 0.18, h: 0.3, p: 0.99 }]) });
    if (semPessoa) return dar(422, { erro: 'Não achei uma pessoa nesta imagem.' });
    return dar(200, { png, caixa: { x: 0.2, y: 0.1, w: 0.5, h: 0.9 }, toca: { esq: false, dir: false, topo: false, base: true }, rosto: { cx: 0.5, cy: 0.25, w: 0.3, h: 0.3 }, area: 0.4 });
  });
  await pag.evaluate(() => irPara('thumb'));
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); });

const gerar = async () => { await tela.pag.click('#th-gerar'); await tela.pag.waitForFunction(() => !document.querySelector('#th-gerar').disabled, null, { timeout: 40000 }); return tela.pag.textContent('#th-gerar-msg'); };
const quantas = () => tela.pag.$$eval('.th-opcao', (l) => l.length);
const texto = () => tela.pag.evaluate(() => [document.querySelector('#th-linha1').value, document.querySelector('#th-linha2').value]);
const assentar = () => tela.pag.waitForFunction(() => { const v = document.querySelector('#th-video'); return !TH.guardando() && (!v.getAttribute('src') || (v.readyState >= 2 && !v.seeking)); });
const escolherProjeto = async (titulo) => { await tela.pag.click('#th-origem [data-v=projeto]'); await tela.pag.selectOption('#th-projeto', { label: titulo }); await tela.pag.waitForTimeout(150); await assentar(); };

test('gerar opções de um vídeo: 6 diferentes, sem mexer na thumbnail; escolher e desfazer são um passo só', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  assert.match(await gerar(), /Escolha antes/); assert.equal(await quantas(), 0);
  await escolherProjeto('Minha viagem para o deserto');
  const chave = () => pag.evaluate(() => TH.retratar().chave), antes = await chave();
  await gerar(); assert.equal(await quantas(), 6);
  await assentar(); assert.equal(await chave(), antes, 'gerar não muda a thumbnail');
  assert.equal(new Set(await pag.$$eval('.th-opcao canvas', (l) => l.map((c) => c.toDataURL()))).size, 6);
  for (const n of [0, 1]) { // 0 = pessoa recortada num fundo pronto; 1 = quadro do vídeo
    await pag.click(`.th-opcao >> nth=${n}`); await assentar(); const r = await pag.evaluate(() => { const x = TH.retratar(); return { origem: x.origem, camadas: x.camadas.length, src: !!x.src, projeto: x.projeto, chave: x.chave }; });
    assert.deepEqual([r.origem, r.camadas, r.src, r.projeto], n ? ['projeto', 0, true, 'viagem'] : ['fundo', 1, false, 'viagem']);
    assert.deepEqual(await texto(), ['Minha viagem', 'para o *deserto*']);
    await pag.evaluate(() => document.activeElement.blur()); await pag.keyboard.press('Control+z'); await assentar(); assert.equal(await chave(), antes, 'um Ctrl+Z volta tudo');
    await pag.keyboard.press('Control+y'); await assentar(); assert.equal(await chave(), r.chave, 'refazer volta para a opção');
    await pag.keyboard.press('Control+z'); await assentar();
  }
  assert.deepEqual(erros, []);
});

test('gerar outras, formato em pé, texto do usuário e troca de vídeo', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, imagens = () => pag.$$eval('.th-opcao canvas', (l) => l.map((c) => c.toDataURL()));
  const uma = await imagens(); await pag.click('.th-opcao >> nth=0'); await assentar();
  await gerar(); const duas = await imagens(); assert.equal(duas.length, 6); assert.ok(duas.every((x) => !uma.includes(x)), 'outras de verdade (com uma opção de fundo na tela, vale o vídeo de onde ela saiu)');
  await pag.click('#th-formato [data-v="9x16"]'); await pag.waitForFunction(() => [...document.querySelectorAll('.th-opcao canvas')].every((c) => c.height > c.width));
  await pag.click('#th-formato [data-v="16x9"]'); await pag.waitForFunction(() => [...document.querySelectorAll('.th-opcao canvas')].every((c) => c.height < c.width));
  // o texto que o programa pôs muda com o vídeo; o que o usuário escreveu fica
  await escolherProjeto('Como fazer pão em 30 minutos | Canal'); assert.equal(await quantas(), 0, 'as opções do outro vídeo saem');
  await gerar(); await pag.click('.th-opcao >> nth=3'); await assentar(); assert.deepEqual(await texto(), ['Como fazer pão', 'em 30 *minutos*']);
  await pag.fill('#th-linha1', 'PÃO'); await pag.fill('#th-linha2', '*RÁPIDO*'); await escolherProjeto('Minha viagem para o deserto'); await gerar(); await pag.click('.th-opcao >> nth=1'); await assentar(); assert.deepEqual(await texto(), ['PÃO', '*RÁPIDO*']);
  assert.deepEqual(erros, []);
});

test('foto anexada; sem pessoa na imagem ainda saem 6 opções', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela; semPessoa = true;
  try {
    await pag.click('#th-origem [data-v=imagem]'); await pag.setInputFiles('#th-soltar + input', foto); await pag.waitForFunction(() => TH.fotoNaTela()?.img.width === 800); assert.equal(await quantas(), 0);
    await gerar(); assert.equal(await quantas(), 6); await pag.click('.th-opcao >> nth=0'); await assentar();
    assert.deepEqual(await pag.evaluate(() => { const r = TH.retratar(); return [r.origem, r.camadas.length, !!r.foto]; }), ['imagem', 0, true]);
    await pag.click('#th-recortar'); await pag.waitForFunction(() => /Não achei uma pessoa/.test(document.querySelector('#th-recortar-msg').textContent));
  } finally { semPessoa = false; }
  assert.deepEqual(erros, []);
});

test('recortar a pessoa: entra por cima no mesmo lugar; tirar o fundo de uma imagem por cima', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, pronto = () => pag.waitForFunction(() => /^Pronto/.test(document.querySelector('#th-recortar-msg').textContent) && !document.querySelector('#th-recortar').disabled && !document.querySelector('#th-camada-fundo').disabled);
  await pag.click('#th-recortar'); await pronto(); await assentar();
  const d = await pag.evaluate(() => { const f = TH.fotoNaTela(), c = TH.camadaEscolhida(), [W, H] = TH.tamanho(); return { x: c.x * W - (f.dx + 0.45 * f.dw), y: c.y * H - (f.dy + 0.55 * f.dh), alt: (TH.alturaCheia() * c.tam) / 100 / f.dh }; });
  assert.ok(Math.abs(d.x) < 1 && Math.abs(d.y) < 1 && Math.abs(d.alt - 0.9) < 0.01, JSON.stringify(d));
  const tam = await pag.evaluate(() => TH.camadaEscolhida().tam); await pag.evaluate(() => { document.querySelector('#th-recortar-msg').textContent = ''; }); await pag.click('#th-camada-fundo'); await pronto(); await assentar();
  assert.ok(Math.abs(await pag.evaluate(() => TH.camadaEscolhida().tam) - tam * 0.9) < 0.01);
  await pag.evaluate(() => document.activeElement.blur()); await pag.keyboard.press('Control+z'); await assentar(); assert.equal(await pag.evaluate(() => TH.retratar().camadas[0].tam), tam);
  await pag.keyboard.press('Control+z'); await assentar(); assert.equal(await pag.evaluate(() => TH.retratar().camadas.length), 0);
  assert.deepEqual(erros, []);
});

test('rotas do recorte: imagem inválida, rostos e foto sem pessoa', async () => {
  const mandar = async (rota, corpo) => { const r = await fetch(prog.url + '/api/recorte/' + rota, { method: 'POST', body: corpo }); return { status: r.status, d: await r.json() }; };
  assert.equal((await mandar('pessoa', 'isto não é imagem')).status, 400); assert.equal((await mandar('rostos', '{}')).status, 400);
  assert.deepEqual((await mandar('rostos', JSON.stringify({ imagens: [fs.readFileSync(foto).toString('base64')] }))).d, { rostos: [[]] });
  assert.equal((await (await fetch(prog.url + '/api/recorte/estado')).json()).pronto, temModelo);
  if (temModelo) { // cor chapada: não tem ninguém
    const liso = path.join(prog.projetos, 'liso.png'); spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x3366aa:s=640x360', '-frames:v', '1', liso], { windowsHide: true });
    const r = await mandar('pessoa', fs.readFileSync(liso)); assert.equal(r.status, 422, JSON.stringify(r.d).slice(0, 200));
  }
});
