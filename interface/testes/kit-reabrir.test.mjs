// Kit Premium instalado (ou trocado) com o programa ABERTO: a tela avisa, o botão reabre de verdade e o conteúdo entra nos menus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirPrograma, abrirTela, api, espera, gravar } from './apoio.mjs';

// o kit de mentira chega como o instalador faz: a pasta inteira de uma vez, já com o kit.json
function instalarKit(prog, versao) {
  const destino = path.join(prog.raiz, 'premium'), temp = destino + '.novo';
  gravar(path.join(temp, 'kit.json'), { nome: 'Kit de teste', versao });
  fs.writeFileSync(path.join(temp, 'temas.mjs'), `export const TEMAS = { 'do-kit': { nome: 'Do kit ${versao}', estilo: 'cor', cor: '#FFFFFF', destaque: '#22F23C', contorno: '#000000' } };\n`);
  fs.rmSync(destino, { recursive: true, force: true }); fs.renameSync(temp, destino);
}
const temaDoKit = async (prog) => (await api(prog, '/api/temas')).d.temas['do-kit']?.nome;

test('kit instalado com o programa aberto: avisa, reabre e o conteúdo aparece', async (t) => {
  const prog = await abrirPrograma({ kit: 'depois' });
  let tela = null;
  try {
    tela = await abrirTela(prog);
    if (!tela) return t.skip('sem Edge/Chrome neste computador');
    const { pag } = tela;
    assert.equal((await api(prog, '/api/premium')).d.reabrir, false, 'sem kit não pede para reabrir');
    assert.equal(await pag.locator('#kit-faixa').count(), 0);
    instalarKit(prog, '1.0.0');
    const antes = (await api(prog, '/api/premium')).d;
    assert.deepEqual([antes.instalado, antes.reabrir], [true, true]);
    assert.equal(await temaDoKit(prog), undefined, 'o programa que já estava aberto não tem o conteúdo');
    await pag.evaluate(() => dispatchEvent(new Event('focus'))); // a pessoa volta para a janela do programa
    await pag.waitForSelector('#kit-faixa');
    assert.match(await pag.locator('#kit-faixa').innerText(), /Kit de teste 1\.0\.0 instalado\. Falta reabrir/);
    assert.match(await pag.locator('#kit-status').evaluate((e) => e.textContent), /falta reabrir/);
    // "Depois": a faixa sai e não insiste, mas o botão continua na tela Atualizações
    await pag.click('#kit-faixa [data-depois]');
    await pag.evaluate(() => dispatchEvent(new Event('focus'))); await espera(600);
    assert.equal(await pag.locator('#kit-faixa').count(), 0);
    const desde = (await api(prog, '/api/oficina')).d.desde;
    await pag.evaluate(() => document.querySelector('#kit-status .btn-reabrir').click());
    await pag.click('.aviso-app .botao:not(.fantasma)');
    let novo = null;
    for (let i = 0; i < 90 && !novo; i++) { await espera(500); try { const d = (await api(prog, '/api/oficina')).d; if (d?.aberto && d.desde !== desde) novo = d; } catch {} }
    assert.ok(novo, 'o programa voltou sozinho, e é outro (não o que estava aberto)');
    assert.equal(await temaDoKit(prog), 'Do kit 1.0.0', 'agora o conteúdo do kit está nos menus');
    assert.equal((await api(prog, '/api/premium')).d.reabrir, false);
    await pag.waitForFunction(() => window.KIT_PRONTO, null, { timeout: 30_000 }); // a mesma janela recarregou
    assert.match(await pag.locator('#kit-status').evaluate((e) => e.textContent), /já estão nos menus/);
    assert.equal(await pag.locator('#kit-faixa').count(), 0);
    // trocar o kit por outra versão com o programa aberto: a mesma coisa
    instalarKit(prog, '1.1.0');
    await pag.evaluate(() => dispatchEvent(new Event('focus')));
    await pag.waitForSelector('#kit-faixa');
    assert.match(await pag.locator('#kit-faixa').innerText(), /1\.1\.0 instalado/);
    assert.deepEqual(tela.erros, []); assert.deepEqual(tela.caixas, []);
  } finally {
    await tela?.nav.close();
    // o programa reaberto é outro processo: fecha do jeito dele (janela fechada) antes de apagar a cópia
    try { await fetch(prog.url + '/api/janela/saiu', { method: 'POST' }); } catch {}
    for (let i = 0; i < 40; i++) { try { await fetch(prog.url + '/api/oficina'); await espera(500); } catch { break; } }
    await prog.fechar();
  }
});

test('reabrir pede a sessão da tela', async () => {
  const prog = await abrirPrograma();
  try { assert.equal((await api(prog, '/api/saude/reabrir', {})).status, 403); } finally { await prog.fechar(); }
});
