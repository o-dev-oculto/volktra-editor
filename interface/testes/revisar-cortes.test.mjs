// Tela "Revisar cortes": abre sem erro com cortes separados e com "melhores momentos" (trechos), ajusta o começo e troca de trecho.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { abrirPrograma, abrirTela, gravar, video } from './apoio.mjs';

let prog, tela;
const projeto = (id, cortes) => {
  const P = path.join(prog.projetos, 'video-' + id);
  video(path.join(P, 'longo.mp4'), { seg: 20, tam: '480x270' });
  gravar(path.join(P, 'pedido.json'), { titulo: id, id, tipo: 'cortes', formato: 'cortes', videos: ['longo.mp4'], revisar: true, status: 'aguardando', criadoEm: new Date().toISOString() });
  gravar(path.join(P, 'palavras.json'), { duracao: 20, palavras: Array.from({ length: 36 }, (_, i) => ({ w: 'fala' + i, t0: i * 0.5 + 0.5, t1: i * 0.5 + 0.9 })) });
  gravar(path.join(P, 'edicao.json'), { tipo: 'cortes', video: 'longo.mp4', cortes });
};
before(async () => {
  prog = await abrirPrograma();
  projeto('separados', [{ n: 1, titulo: 'Primeiro corte', inicio: 2, fim: 8, nota: 9, motivo: 'gancho forte' }, { n: 2, titulo: 'Segundo corte', inicio: 10, fim: 16 }]);
  projeto('momentos', [{ n: 1, titulo: 'Melhores momentos', inicio: 1, fim: 15, trechos: [{ inicio: 1, fim: 4 }, { inicio: 6, fim: 9 }, { inicio: 12, fim: 15 }] }]);
  tela = await abrirTela(prog);
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); });

test('cortes separados: abre completa, com lista, botões e linha do tempo funcionando', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => RV.abrir('separados'));
  assert.equal(await pag.locator('#rv-lista .rv-item').count(), 2);
  assert.equal(await pag.textContent('#rv-gerar'), 'Gerar 2 cortes'); // é o último passo do desenho: só muda se nada quebrou antes
  const tempo = () => pag.textContent('#rv-editor .rv-tempo b');
  assert.equal(await tempo(), '0:02.0');
  await pag.click('#rv-editor [data-aj="inicio"][data-d="1"]');
  assert.equal(await tempo(), '0:03.0');
  assert.equal(await pag.isEnabled('#rv-salvar'), true);
  await pag.click('#rv-salvar'); await pag.waitForFunction(() => document.querySelector('#rv-salvar').disabled);
  await pag.click('#rv-fechar'); await pag.waitForSelector('#m-revisar', { state: 'hidden' });
  assert.deepEqual(erros, []);
});

test('melhores momentos: as abas dos trechos trocam o trecho que está sendo ajustado', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => RV.abrir('momentos'));
  assert.equal(await pag.locator('#rv-editor [data-tr]').count(), 3);
  await pag.click('#rv-editor [data-tr="1"]');
  assert.match(await pag.getAttribute('#rv-editor [data-tr="1"]', 'class'), /\bsel\b/);
  assert.equal(await pag.textContent('#rv-editor .rv-tempo b'), '0:06.0');
  await pag.click('#rv-fechar');
  assert.deepEqual(erros, []);
});

test('nada fica por cima do texto e dos botões, em janela alta e baixa', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => RV.abrir('momentos'));
  for (const h of [930, 810, 700]) {
    await pag.setViewportSize({ width: 1500, height: h });
    const r = await pag.evaluate(() => {
      const c = (s) => document.querySelector(s).getBoundingClientRect(), area = document.querySelector('.rv-principal');
      area.scrollTop = area.scrollHeight; // janela muito baixa: o miolo rola, e o texto tem que aparecer inteiro
      return { texto: c('#rv-texto').bottom, area: c('.rv-principal').bottom, linha: c('#rv-linha').top, video: document.querySelector('.rv-player').offsetHeight };
    });
    assert.ok(r.texto <= r.area + 1 && r.area <= r.linha + 1, `janela de ${h}px: a linha do tempo cobre o texto ${JSON.stringify(r)}`);
    assert.ok(r.video >= 149, `janela de ${h}px: vídeo com ${r.video}px`);
  }
  await pag.setViewportSize({ width: 1500, height: 930 });
  await pag.click('#rv-fechar');
  assert.deepEqual(erros, []);
});
