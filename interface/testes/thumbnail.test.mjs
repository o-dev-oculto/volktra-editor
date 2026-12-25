// Thumbnail: desfazer/refazer (a imagem volta igual, comparada ponto a ponto), valor e padrão dos controles, quadro vazio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { abrirPrograma, abrirTela, ffmpeg, gravar, video } from './apoio.mjs';

let prog, tela, foto;
before(async () => {
  prog = await abrirPrograma();
  for (const [id, titulo, seg] of [['viagem', 'Viagem', 4], ['receita', 'Receita', 3]]) {
    const P = path.join(prog.projetos, 'video-' + id);
    gravar(path.join(P, 'pedido.json'), { titulo, id, formato: 'somente-video', videos: [], status: 'aguardando', criadoEm: new Date().toISOString() });
    video(path.join(P, 'video_editado.mp4'), { seg, tam: id === 'viagem' ? '640x360' : '270x480' });
  }
  foto = path.join(prog.projetos, 'foto.png');
  spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'mandelbrot=s=800x600', '-frames:v', '1', foto], { windowsHide: true });
  fs.mkdirSync(path.join(prog.projetos, 'thumbs', 'ia'), { recursive: true }); fs.copyFileSync(foto, path.join(prog.projetos, 'thumbs', 'ia', 'gato-astronauta.png'));
  tela = await abrirTela(prog);
  if (tela) await tela.pag.evaluate(() => irPara('thumb'));
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); });

const ver = (s) => tela.pag.evaluate((q) => !!document.querySelector(q).getClientRects().length, s);
/** espera a mudança assentar e guarda a imagem na página (sem as guias da tela) → o número dela */
const imagem = async () => {
  await tela.pag.waitForTimeout(100);
  await tela.pag.waitForFunction(() => { const v = document.querySelector('#th-video'); return !v.getAttribute('src') || (v.readyState >= 2 && !v.seeking); });
  await tela.pag.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  // na mesma leitura: nada esperando para entrar no desfazer (senão a próxima ação se juntaria com esta)
  const n = await tela.pag.evaluate(() => { if (TH.guardando()) return -1; const c = document.querySelector('#th-canvas'); return (window.FOTOS ||= []).push([c.width, c.getContext('2d').getImageData(0, 0, c.width, c.height).data]) - 1; });
  return n < 0 ? imagem() : n;
};
/** quantos pontos mudaram de verdade. O navegador troca o desenho da placa para o processador no meio: a mesma imagem sai com as bordas
 *  até 26 níveis (de 255) diferentes, por isso só conta acima de 40 */
const diferenca = (a, b) => tela.pag.evaluate(([i, j]) => { const [w, x] = FOTOS[i], [z, y] = FOTOS[j]; if (w !== z) return 1e9; let n = 0; for (let k = 0; k < x.length; k++) if (Math.abs(x[k] - y[k]) > 40) n++; return n; }, [a, b]);
const iguais = async (a, b) => (await diferenca(a, b)) < 60;
const conferir = async (a, b, nome) => { const d = await diferenca(a, b); assert.ok(d < 60, `${nome} (${d} pontos diferentes)`); };
const mudar = (s, valor) => tela.pag.evaluate(([q, x]) => { const e = document.querySelector(q); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, [s, valor]);

test('quadro vazio convida a começar e o convite não sai na imagem', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.uncheck('#th-guias'); await imagem();
  assert.equal(await ver('#th-comeco'), true); assert.equal(await pag.isDisabled('#th-desfazer'), true);
  assert.deepEqual(await pag.$$eval('#th-comeco [data-c]', (bs) => bs.map((b) => b.dataset.c)), ['projeto', 'imagem', 'fundo', 'ia']);
  for (const f of ['9x16', '16x9']) { // os botões cabem dentro da imagem nos dois formatos
    await pag.click(`#th-formato [data-v="${f}"]`); await imagem();
    assert.equal(await pag.evaluate(() => { const q = document.querySelector('#th-canvas').getBoundingClientRect(); return [...document.querySelectorAll('#th-comeco .botao')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom; }); }), true, f);
  }
  while (!await pag.isDisabled('#th-desfazer')) { await pag.click('#th-desfazer'); await imagem(); }
  // trocar de aba sem escolher nada não vira um passo
  await pag.click('#th-comeco [data-c=ia]'); assert.equal(await ver('#th-src-ia'), true); assert.equal(await pag.evaluate(() => document.activeElement.id), 'th-ia-pedido');
  await imagem(); assert.equal(await ver('#th-comeco'), true); assert.equal(await pag.isDisabled('#th-desfazer'), true);
  await pag.click('#th-origem [data-v=projeto]');
  assert.deepEqual(erros, []);
});

test('desfazer e refazer: cada passo volta igual, ponto a ponto', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, fotos = [await imagem()], nomes = ['vazio'];
  const passo = async (nome, fazer) => { await fazer(); let i, igual = true; for (let n = 0; n < 10 && igual; n++) { i = await imagem(); igual = await iguais(i, fotos.at(-1)); } assert.equal(igual, false, nome + ': a imagem não mudou'); fotos.push(i); nomes.push(nome); };
  const caixa = async () => { const b = await pag.locator('#th-canvas').boundingBox(); return (x, y) => [b.x + b.width * x, b.y + b.height * y]; };
  await passo('fundo pronto', () => pag.click('#th-comeco [data-c=fundo]'));
  assert.equal(await ver('#th-comeco'), false);
  await passo('texto', async () => { await pag.fill('#th-linha1', 'EU ERREI'); await pag.fill('#th-linha2', '*FEIO*'); });
  await passo('arrastar o texto', async () => { await pag.evaluate(() => { document.activeElement.blur(); document.querySelector('.th-palco').scrollIntoView(); }); const p = await caixa(); await pag.mouse.move(...p(0.12, 0.62)); await pag.mouse.down(); await pag.mouse.move(...p(0.3, 0.4), { steps: 5 }); await pag.mouse.up(); });
  await passo('estilo pronto', () => pag.click('#th-presets [data-v=choque]'));
  await passo('outro texto', () => pag.click('#th-textos [data-i=novo]'));
  await passo('tamanho do outro texto', () => mudar('#th-tamanho', 120));
  await passo('sair do fundo pronto', () => pag.click('#th-origem [data-v=projeto]'));
  await passo('vídeo do projeto', () => pag.selectOption('#th-projeto', { label: 'Viagem' }));
  await passo('outro quadro', () => mudar('#th-tempo', 3));
  await passo('zoom', () => mudar('#th-zoom', 1.8));
  await passo('arrastar a foto', async () => { const p = await caixa(); await pag.mouse.move(...p(0.85, 0.85)); await pag.mouse.down(); await pag.mouse.move(...p(0.7, 0.75), { steps: 5 }); await pag.mouse.up(); });
  await passo('outro projeto', () => pag.selectOption('#th-projeto', { label: 'Receita' }));
  await passo('borrão', () => pag.click('#th-borroes [data-i=novo]'));
  await passo('foto anexada', async () => { await pag.click('#th-origem [data-v=imagem]'); await pag.setInputFiles('#th-soltar + input', foto); });
  await passo('imagem por cima', () => pag.setInputFiles('#th-soltar-camada + input', foto));
  await passo('formato em pé', () => pag.click('#th-formato [data-v="9x16"]'));

  const ultimo = fotos.length - 1;
  await pag.evaluate(() => document.activeElement.blur());
  for (let i = ultimo - 1; i >= 0; i--) { await pag.keyboard.press('Control+z'); await conferir(await imagem(), fotos[i], `desfazer "${nomes[i + 1]}" não voltou para "${nomes[i]}"`); }
  assert.equal(await pag.isDisabled('#th-desfazer'), true); assert.equal(await ver('#th-comeco'), true);
  for (let i = 1; i <= ultimo; i++) { await pag.keyboard.press(i % 2 ? 'Control+y' : 'Control+Shift+z'); await conferir(await imagem(), fotos[i], `refazer "${nomes[i]}" ficou diferente`); }
  assert.equal(await pag.isDisabled('#th-refazer'), true);
  // apertando rápido, sem esperar cada vídeo abrir
  const alvo = nomes.indexOf('vídeo do projeto');
  for (let i = ultimo; i > alvo; i--) await pag.keyboard.press('Control+z');
  await conferir(await imagem(), fotos[alvo], 'desfazer rápido');
  assert.equal(await pag.evaluate(() => document.querySelector('#th-projeto').selectedOptions[0].textContent), 'Viagem');
  for (let i = alvo; i < ultimo; i++) await pag.keyboard.press('Control+y');
  await conferir(await imagem(), fotos[ultimo], 'refazer rápido'); assert.equal(await pag.isDisabled('#th-refazer'), true);
  for (let i = ultimo; i > alvo; i--) await pag.keyboard.press('Control+z');
  await conferir(await imagem(), fotos[alvo], 'desfazer rápido de novo'); assert.equal(await pag.isDisabled('#th-refazer'), false);
  // mudança nova depois de desfazer: não há mais o que refazer
  await mudar('#th-brilho', 150); await imagem(); assert.equal(await pag.isDisabled('#th-refazer'), true);
  assert.deepEqual(erros, []);
});

test('escrevendo num campo, Ctrl+Z é do campo; dois cliques no controle voltam ao padrão', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, valor = (id) => pag.evaluate((q) => { const e = document.querySelector(q); return [e.value, e.parentElement.querySelector('output').textContent, e.parentElement.querySelector('output').classList.contains('mudou')]; }, id);
  assert.deepEqual(await valor('#th-brilho'), ['150', '150%', true]);
  await pag.click('#th-linha1'); await pag.keyboard.press('Control+z'); await imagem();
  assert.equal((await valor('#th-brilho'))[0], '150');
  await pag.dblclick('#th-brilho'); await imagem(); assert.deepEqual(await valor('#th-brilho'), ['105', '105%', false]);
  await pag.keyboard.press('Control+z'); await imagem(); assert.deepEqual(await valor('#th-brilho'), ['150', '150%', true]); // o controle está com o foco: vale o da thumbnail
  await mudar('#th-zoom', 1.25); await imagem(); assert.equal((await valor('#th-zoom'))[1], '1,25×');
  assert.equal(await pag.$$eval('#tela-thumb .th-faixas input[type=range]', (l) => l.filter((e) => !e.parentElement.querySelector('output').textContent).length), 0);
  assert.deepEqual(erros, []);
});

test('desfazer com imagem da IA e com a foto do motor (vídeo animado)', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, base = () => ver('#th-ia-base-linha');
  await pag.route('**/api/animados/*/foto?*', (r) => r.fulfill({ contentType: 'image/png', body: fs.readFileSync(foto) }));
  await pag.click('#th-formato [data-v="16x9"]'); await pag.click('#th-origem [data-v=projeto]'); await pag.selectOption('#th-projeto', { label: 'Viagem' }); const quadro = await imagem();
  await pag.evaluate(() => document.querySelector('#th-motor-ir').click()); await pag.waitForFunction(() => !document.querySelector('#th-motor-ir').disabled); const motor = await imagem();
  assert.equal(await iguais(quadro, motor), false);
  await pag.click('#th-origem [data-v=ia]'); await mudar('#th-brilho', 80); await imagem(); await pag.click('.th-ia-item [data-a=fundo]'); await pag.waitForFunction(() => document.querySelector('.th-ia-item.sel')); const ia = await imagem();
  assert.equal(await base(), true);
  await pag.evaluate(() => document.activeElement.blur());
  const teclar = async (k, foto, nome) => { await pag.keyboard.press(k); await conferir(await imagem(), foto, nome); };
  await pag.keyboard.press('Control+z'); await imagem(); assert.equal(await base(), false, 'a imagem da IA não é mais a base');
  await teclar('Control+z', motor, 'volta para a foto do motor'); await teclar('Control+z', quadro, 'volta para o quadro do vídeo');
  await teclar('Control+y', motor, 'refaz a foto do motor'); await pag.keyboard.press('Control+y'); await imagem(); await teclar('Control+y', ia, 'refaz a imagem da IA');
  assert.equal(await pag.$$eval('.th-ia-item.sel', (l) => l.length), 1);
  assert.deepEqual(erros, []);
});
