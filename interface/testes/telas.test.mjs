// Telas: todas abrem sem erro, sem as caixas do navegador, rascunho, filtros, envio pela tela e o básico do Vídeo animado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirPrograma, abrirTela, api, gravar, lerJson, RAIZ, video } from './apoio.mjs';

let prog, tela;
before(async () => {
  prog = await abrirPrograma();
  const nomes = [['receita-de-bolo', 'Receita de bolo', 'animado', true], ['aula-de-ingles', 'Aula de Inglês', 'somente-video', false], ['viagem', 'Viagem', 'somente-video', true]];
  for (const [i, [id, titulo, formato, pronto]] of nomes.entries()) {
    const P = path.join(prog.projetos, 'video-' + id);
    gravar(path.join(P, 'pedido.json'), { titulo, id, formato, videos: [], status: 'aguardando', criadoEm: new Date(Date.UTC(2026, 0, i + 1)).toISOString() });
    if (pronto) video(path.join(P, 'video_editado.mp4'), { seg: 1 });
  }
  tela = await abrirTela(prog);
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); });

test('nenhuma tela usa as caixas do navegador (alert, confirm, prompt)', () => {
  const dir = path.join(RAIZ, 'interface', 'publico');
  for (const f of fs.readdirSync(dir).filter((n) => /\.(js|html)$/.test(n) && n !== 'avisos.js')) {
    const achou = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => /(^|[^\w.$'"])(alert|confirm|prompt)\(/.test(l));
    assert.deepEqual(achou, [], f);
    // confirmar/perguntar sem "await" vale sempre "sim"
    const sem = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => /(?<!await )\b(confirmar|perguntar)\(/.test(l) && !/passa por confirmar\(\)/.test(l));
    assert.deepEqual(sem, [], f + ': falta o await');
  }
});

test('todas as telas do menu abrem sem erro, em janela grande e pequena', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros, caixas } = tela, telas = await pag.$$eval('.menu-item[data-tela]', (bs) => bs.map((b) => b.dataset.tela));
  assert.ok(telas.length > 15);
  for (const [w, h] of [[1500, 930], [1000, 700]]) {
    await pag.setViewportSize({ width: w, height: h });
    for (const x of telas) {
      await pag.evaluate((q) => irPara(q), x); await pag.waitForTimeout(120);
      const sobra = await pag.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
      assert.ok(sobra <= 2, `${x} em ${w}px passa ${sobra}px para o lado`);
    }
  }
  await pag.setViewportSize({ width: 1500, height: 930 });
  assert.deepEqual(erros, []); assert.deepEqual(caixas, []);
});

test('Início: abre primeiro, os cartões levam às telas e mostra os últimos vídeos', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.reload(); await pag.waitForFunction(() => window.KIT_CONFERIDO && FONTES.length);
  assert.equal(await pag.evaluate(() => document.querySelector('.tela.ativa').id), 'tela-inicio');
  await pag.waitForSelector('.ini-video');
  assert.deepEqual(await pag.$$eval('.ini-video b', (bs) => bs.map((b) => b.textContent)), ['Viagem', 'Aula de Inglês', 'Receita de bolo']);
  for (const x of await pag.$$eval('.ini-cartao', (bs) => bs.map((b) => b.dataset.ir))) {
    await pag.evaluate(() => irPara('inicio')); await pag.click(`.ini-cartao[data-ir="${x}"]`);
    assert.equal(await pag.evaluate(() => document.querySelector('.tela.ativa').id), 'tela-' + x);
  }
  assert.deepEqual(erros, []);
});

test('menu: 7 itens, um grupo aberto por vez e a tela atual abre o grupo dela', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag } = tela, visiveis = () => pag.$$eval('#lateral-nav .menu-item', (bs) => bs.filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label')));
  const abertos = () => pag.$$eval('.menu-grupo[aria-expanded="true"]', (bs) => bs.map((b) => b.dataset.grupo));
  await pag.evaluate(() => irPara('inicio'));
  assert.deepEqual(await visiveis(), ['Início', 'Criar', 'Meus vídeos', 'Áudio', 'Biblioteca', 'Meu canal', 'Configurações']);
  await pag.click('.menu-grupo[data-grupo="audio"]'); assert.deepEqual(await abertos(), ['audio']); assert.equal((await visiveis()).length, 11);
  await pag.click('.menu-grupo[data-grupo="config"]'); assert.deepEqual(await abertos(), ['config']);
  await pag.evaluate(() => irPara('fontes')); assert.deepEqual(await abertos(), ['biblioteca']);
  // toda tela (menos a de Pedido salvo) tem o seu item no menu
  assert.deepEqual(await pag.evaluate(() => [...document.querySelectorAll('.tela')].map((x) => x.id.replace('tela-', '')).filter((x) => x !== 'sucesso' && !document.querySelector(`.menu-item[data-tela="${x}"]`))), []);
});

test('formulários: só o essencial aparece, o rodapé lista o que falta e leva até o campo', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, vis = (s) => pag.evaluate((q) => !!document.querySelector(q).getClientRects().length, s);
  for (const [x, dentro] of [['novo', '#n-musica'], ['animado', '#a-musica'], ['cortes', '#c-layouts'], ['tutorial', '#t-efeitos'], ['carrossel', '#k-visual']]) {
    await pag.evaluate((q) => irPara(q), x); const mais = `#tela-${x} .mais-opcoes`;
    assert.equal(await vis(dentro), false, x + ': aberto de início'); assert.notEqual(await pag.textContent(mais + ' small'), '', x + ': sem resumo');
    await pag.click(mais); assert.equal(await vis(dentro), true, x + ': não abriu'); await pag.click(mais); assert.equal(await vis(dentro), false);
    // o botão de enviar fica na tela mesmo com o formulário no começo
    const r = await pag.evaluate((q) => { document.querySelector('main').scrollTo({ top: 0, behavior: 'instant' }); const b = document.querySelector(`#tela-${q} .enviar`).getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }, x);
    assert.ok(r, x + ': botão de enviar fora da tela');
  }
  await pag.evaluate(() => irPara('novo')); const falta = () => pag.$$eval('#tela-novo .falta-item', (bs) => bs.map((b) => b.textContent));
  assert.deepEqual(await falta(), ['nome', 'formato', 'vídeo', 'roteiro']);
  await pag.click('#tela-novo .falta-item:has-text("roteiro")'); assert.equal(await pag.evaluate(() => document.activeElement.id), 'n-roteiro');
  await pag.keyboard.type('Corta o começo'); await pag.click('#n-formato .opcao[data-v="video-narracao"]');
  assert.deepEqual(await falta(), ['nome', 'vídeo', 'narração']);
  await pag.evaluate(() => { N.limpar(); RASC.apagar('novo'); });
  assert.deepEqual(erros, []);
});

test('legenda: resumo no formulário, ajuste na janela e o rascunho guarda', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, jan = '.leg-janela:not(.escondido)';
  await pag.evaluate(() => irPara('novo')); await pag.fill('#n-titulo', 'Com legenda');
  assert.equal(await pag.$(jan), null); await pag.click('#n-legenda .leg-abrir'); await pag.waitForSelector(jan);
  await pag.click(jan + ' .leg-pos .chip:has-text("Meio")'); await pag.keyboard.press('Escape');
  assert.equal(await pag.$(jan), null); assert.match(await pag.textContent('#n-legenda .leg-resumo-txt small'), /Posição: meio/);
  await pag.waitForTimeout(900);
  assert.equal(await pag.evaluate(() => JSON.parse(localStorage.getItem('volktra-rascunho-novo')).legenda.y), 960);
  await pag.click('#n-legenda .leg-abrir'); await pag.click(jan + ' .leg-ativa .chip[data-v="nao"]'); await pag.click(jan + ' .leg-pronto');
  assert.equal(await pag.textContent('#n-legenda .leg-resumo-txt b'), 'Sem legenda');
  await pag.evaluate(() => { N.limpar(); RASC.apagar('novo'); });
  assert.deepEqual(erros, []);
});

test('Cortes: formato e borda da webcam vão no pedido', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, vis = (q) => pag.evaluate((x) => !!document.querySelector(x).getClientRects().length, q);
  await pag.evaluate(() => irPara('cortes')); await pag.fill('#c-titulo', 'Cam redonda');
  await pag.setInputFiles('#c-soltar + input', video(path.join(prog.raiz, 'live.mp4'), { seg: 2, tam: '640x360' }));
  await pag.click('#tela-cortes .mais-opcoes'); await pag.click('.c-layout[data-v="jogo"]'); assert.equal(await vis('#c-formato-bloco'), false);
  await pag.click('.c-layout[data-v="jogo-cam-canto"]'); assert.equal(await vis('#c-forma'), false);
  await pag.click('#c-formato-cam .chip[data-v="circulo"]'); await pag.waitForFunction(() => document.querySelector('#c-forma').getClientRects().length);
  const f = await pag.evaluate(() => { const b = document.querySelector('#c-forma').getBoundingClientRect(); return b.width / b.height; }); assert.ok(Math.abs(f - 1) < 0.05, 'a marca do redondo tem que ser um círculo: ' + f);
  await pag.uncheck('#c-borda'); await pag.fill('#c-cor-borda', '#ff0000');
  await pag.click('#tela-cortes .enviar'); await pag.waitForSelector('#tela-sucesso.ativa');
  const l = lerJson(prog.projetos, 'video-cam-redonda', 'pedido.json').layout;
  assert.deepEqual([l.tipo, l.formatoCam, l.borda, l.corBorda], ['jogo-cam-canto', 'circulo', false, '#FF0000']);
  fs.rmSync(path.join(prog.projetos, 'video-cam-redonda'), { recursive: true, force: true });
  assert.deepEqual(erros, []);
});

test('Meus vídeos: busca sem acento, filtro, ordem e miniatura', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag } = tela, nomes = () => pag.$$eval('#grade .cartao h3', (hs) => hs.map((h) => h.textContent));
  await pag.evaluate(() => irPara('lista')); await pag.waitForSelector('#grade .cartao');
  assert.deepEqual(await nomes(), ['Viagem', 'Aula de Inglês', 'Receita de bolo']);
  await pag.selectOption('#mv-ordem', 'nome'); assert.deepEqual(await nomes(), ['Aula de Inglês', 'Receita de bolo', 'Viagem']);
  await pag.fill('#mv-busca', 'ingles'); assert.deepEqual(await nomes(), ['Aula de Inglês']);
  await pag.fill('#mv-busca', ''); await pag.selectOption('#mv-status', 'pronto'); assert.deepEqual(await nomes(), ['Receita de bolo', 'Viagem']);
  await pag.selectOption('#mv-tipo', 'animado'); assert.deepEqual(await nomes(), ['Receita de bolo']);
  await pag.waitForFunction(() => document.querySelector('#grade .cartao-mini img')?.naturalWidth > 0);
  await pag.selectOption('#mv-status', 'erro'); await pag.click('#grade .ver-tr'); assert.equal((await nomes()).length, 3);
});

test('rascunho: volta depois de fechar e some depois de enviar', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => irPara('animado'));
  await pag.fill('#a-titulo', 'Meu rascunho'); await pag.fill('#a-roteiro', 'Assunto: rascunho de teste');
  await pag.click('#a-orientacao .opcao[data-v="horizontal"]'); await pag.click('#a-mais'); await pag.click('#a-duracao .chip[data-v="60"]');
  await pag.waitForTimeout(900); await pag.reload();
  await pag.waitForSelector('#tela-animado .rasc-aviso', { state: 'attached', timeout: 10_000 }); await pag.evaluate(() => irPara('animado'));
  assert.equal(await pag.inputValue('#a-titulo'), 'Meu rascunho'); assert.equal(await pag.inputValue('#a-roteiro'), 'Assunto: rascunho de teste');
  assert.equal(await pag.getAttribute('#a-orientacao .opcao.sel', 'data-v'), 'horizontal'); assert.equal(await pag.getAttribute('#a-duracao .chip.sel', 'data-v'), '60');
  await pag.click('#tela-animado .enviar'); await pag.waitForSelector('#tela-sucesso.ativa');
  const ped = lerJson(prog.projetos, 'video-meu-rascunho', 'pedido.json');
  assert.equal(ped.status, 'aguardando'); assert.equal(ped.duracao, '60'); assert.equal(ped.arquivos, undefined);
  assert.equal(await pag.evaluate(() => localStorage.getItem('volktra-rascunho-animado')), null);
  assert.deepEqual(erros, []);
});

test('Continuar envio: escolhe só o que falta', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, A = Buffer.alloc(2000, 'a'), B = Buffer.alloc(2500, 'b');
  const { d } = await api(prog, '/api/projetos', { titulo: 'Parado', formato: 'somente-video', roteiro: 'x', arquivos: [{ tipo: 'video', nome: 'um.mp4', tamanho: 2000 }, { tipo: 'video', nome: 'dois.mp4', tamanho: 2500 }] });
  await fetch(`${prog.url}/api/projetos/${d.id}/arquivo?tipo=video&nome=um.mp4`, { method: 'PUT', body: A });
  await pag.evaluate(() => { irPara('lista'); limparFiltros(); return carregarLista(); });
  await pag.click('#grade .botao:has-text("Continuar envio")'); await pag.waitForSelector('.ev-lista li');
  assert.match(await pag.textContent('#ev-corpo'), /1 de 2 arquivos já chegaram/);
  await pag.setInputFiles('#ev-arquivos', { name: 'outro.mp4', mimeType: 'video/mp4', buffer: A }); assert.match(await pag.textContent('#ev-erro'), /outro\.mp4/);
  await pag.setInputFiles('#ev-arquivos', { name: 'dois.mp4', mimeType: 'video/mp4', buffer: B }); await pag.click('#ev-enviar');
  await pag.waitForSelector('#m-envio', { state: 'hidden' });
  assert.deepEqual([lerJson(prog.projetos, 'video-parado', 'pedido.json')].map((p) => [p.status, p.videos])[0], ['aguardando', ['um.mp4', 'dois.mp4']]);
  assert.deepEqual(erros, []);
});

test('avisos: Esc cancela, o botão leva o verbo e quem apaga fica vermelho', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag } = tela, abrir = (f) => pag.evaluate((x) => { window._r = 'esperando'; (0, eval)(x).then((r) => { window._r = r; }); }, f);
  await abrir('confirmar("Apagar tudo?\\n\\nNão dá para desfazer.")'); await pag.waitForSelector('.aviso-app');
  assert.equal(await pag.textContent('.aviso-app .botao.perigo'), 'Apagar'); await pag.keyboard.press('Escape');
  assert.equal(await pag.evaluate(() => window._r), false);
  await abrir('perguntar("Nome?", "a")'); await pag.fill('.aviso-app .campo', 'novo'); await pag.keyboard.press('Enter');
  assert.equal(await pag.evaluate(() => window._r), 'novo');
});
