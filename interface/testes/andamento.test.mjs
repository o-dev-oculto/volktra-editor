// Andamento da edição: etapas, porcentagem medida (motor) e a geral estimada, com uma IA de mentira que roda o motor de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { abrirPrograma, abrirTela, api, espera, gravar, projetoDoEditor } from './apoio.mjs';
import { etapasDaEdicao, porcentagemGeral } from '../andamento.mjs';
import { arquivoAndamento, lerAndamento } from '../../motor/andamento.mjs';

const agora = (l) => l.find((x) => x.estado === 'agora').nome;

test('etapas: a atual acesa, conferência e escolha de cortes com menos passos', () => {
  assert.deepEqual(etapasDaEdicao('gerar').map((x) => x.estado), ['feita', 'feita', 'agora', 'depois']);
  assert.equal(agora(etapasDaEdicao('ia', 'ajuste')), 'IA ajustando');
  assert.equal(agora(etapasDaEdicao('gerar', 'edicao', 'cortes')), 'Gerar os cortes');
  assert.equal(agora(etapasDaEdicao('gerar', 'conferencia')), 'IA conferindo');
  assert.equal(etapasDaEdicao('ia', 'revisao', 'cortes').length, 2);
});

test('geral: sem histórico não aparece, nunca volta e nunca chega a 100 antes do fim', () => {
  assert.equal(porcentagemGeral({ gasto: 50, costuma: 0, fase: 'ia' }), null);
  assert.equal(porcentagemGeral({ gasto: 50, costuma: 200, fase: 'ia' }), 25);
  assert.equal(porcentagemGeral({ gasto: 20, costuma: 200, fase: 'ia', antes: 60 }), 60);
  assert.ok(porcentagemGeral({ gasto: 1e6, costuma: 200, fase: 'ia' }) <= 97);
  // falta muito render: a medida puxa a estimativa para baixo, mesmo já tendo passado do tempo de costume
  assert.ok(porcentagemGeral({ gasto: 200, costuma: 200, fase: 'gerar', falta: 600 }) < 30);
  let antes = 0;
  for (let g = 0; g < 2000; g += 10) { const p = porcentagemGeral({ gasto: g, costuma: 300, fase: 'ia', antes }); assert.ok(p >= antes); antes = p; }
});

test('arquivo do motor: processo morto, arquivo antigo ou quebrado não vale', () => {
  const P = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-andamento-')), arq = arquivoAndamento(P), d = { texto: 'x', pct: 5, pid: process.pid, t: Date.now() };
  try {
    assert.equal(lerAndamento(P), null);
    gravar(arq, d); assert.equal(lerAndamento(P).pct, 5);
    assert.equal(lerAndamento(P, Date.now() + 1000), null);
    gravar(arq, { ...d, pid: 2 ** 30 }); assert.equal(lerAndamento(P), null);
    fs.writeFileSync(arq, '{"texto":'); assert.equal(lerAndamento(P), null);
  } finally { fs.rmSync(P, { recursive: true, force: true }); }
});

let prog, tela, pastaIA, pathAntes;
before(async () => {
  if (process.platform !== 'win32') return;
  // "claude" de mentira na frente do PATH: espera, roda o editar.mjs do vídeo pedido, espera e termina
  pastaIA = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-ia-')); pathAntes = process.env.PATH;
  fs.writeFileSync(path.join(pastaIA, 'ia.mjs'), `
    import { spawnSync } from 'node:child_process';
    if (!process.argv.includes('-p')) { console.log('9.9.9 (Claude Code)'); process.exit(0); }
    let pedido = ''; for await (const b of process.stdin) pedido += b;
    const id = pedido.match(/projetos.(video-[a-z0-9-]+)/)[1], diz = (o) => console.log(JSON.stringify(o)), espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
    diz({ type: 'system', subtype: 'init', model: 'teste', session_id: 'abc' }); await espera(2500);
    diz({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'node motor/editar.mjs --pasta ' + id } }] } });
    const r = spawnSync(process.execPath, ['motor/editar.mjs', '--pasta', id], { encoding: 'utf8' }); await espera(2500);
    diz({ type: 'result', subtype: r.status === 0 ? 'success' : 'error', is_error: r.status !== 0, result: r.status === 0 ? 'Pronto.' : r.stdout + r.stderr });`);
  fs.writeFileSync(path.join(pastaIA, 'claude.cmd'), `@"${process.execPath}" "%~dp0ia.mjs" %*\r\n`);
  process.env.PATH = pastaIA + ';' + pathAntes;
  prog = await abrirPrograma(); tela = await abrirTela(prog);
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); if (pathAntes) process.env.PATH = pathAntes; if (pastaIA) fs.rmSync(pastaIA, { recursive: true, force: true }); });

test('Editar agora: passa pelas etapas, mede a gravação e mostra na janela e no cartão', async (t) => {
  if (!prog) return t.skip('só no Windows');
  projetoDoEditor(prog, 'medido', 20);
  gravar(path.join(prog.projetos, 'video-medido', 'edicao.json'), { video: 'a.mp4', carimbos: [{ t: 1, ate: 3, txt: 'OI', cor: 'branco' }] });
  gravar(path.join(prog.projetos, 'historico-claude.json'), [{ tipo: 'somente-video', ajuste: false, ok: true, segundos: 20, ia: 'claude' }]);
  const { status, d } = await api(prog, '/api/projetos/medido/editar', {}); assert.equal(status, 200, JSON.stringify(d));
  if (tela) await tela.pag.evaluate(() => { irPara('lista'); return carregarLista().then(() => abrirEdicao('medido')); });
  const vistos = []; let e, naTela = null, noCartao = null;
  for (const fim = Date.now() + 45_000; Date.now() < fim; await espera(120)) {
    e = (await api(prog, '/api/projetos/medido/edicao')).d; if (!['na-fila', 'editando'].includes(e.status)) break;
    if (e.andamento) vistos.push(e.andamento);
    if (tela && e.andamento?.medido?.pct > 0) {
      const x = await tela.pag.evaluate(() => ({ passo: document.querySelector('#pe-passos .agora')?.textContent, medido: document.querySelector('#pe-medido').textContent, geral: document.querySelector('#pe-geral').textContent, barra: document.querySelector('#pe-barra').className, cartao: document.querySelector('#grade .andamento')?.textContent }));
      if (/\d%/.test(x.medido)) naTela = x; if (/\d%/.test(x.cartao || '')) noCartao = x.cartao;
    }
  }
  assert.equal(e.status, 'pronto', `${e.erro || 'não terminou a tempo'}: ${JSON.stringify(vistos.at(-1))}`); assert.equal(e.andamento, null);
  const passos = [...new Set(vistos.map((a) => agora(a.etapas)))];
  assert.deepEqual(passos.filter((p) => p !== 'Preparar'), ['IA montando', 'Gerar o vídeo', 'Conferir']);
  const pcts = vistos.filter((a) => a.medido?.texto === 'Gravando com som e legenda').map((a) => a.medido.pct);
  assert.ok(pcts.length > 1 && pcts.every((p, i) => !i || p >= pcts[i - 1]), 'medido: ' + pcts);
  const gerais = vistos.map((a) => a.geral); assert.ok(gerais.every((p, i) => p >= 1 && p <= 97 && (!i || p >= gerais[i - 1])), 'geral: ' + gerais);
  assert.ok(!fs.existsSync(arquivoAndamento(path.join(prog.projetos, 'video-medido'))), 'o arquivo do andamento sobrou');
  if (!tela) return;
  assert.equal(naTela?.passo, 'Gerar o vídeo'); assert.match(naTela.medido, /^Gravando com som e legenda: \d+%/); assert.match(naTela.geral, /^~\d+%$/); assert.match(naTela.barra, /certa/);
  assert.match(noCartao || '', /~\d+%/);
  await tela.pag.waitForFunction(() => document.querySelector('#pe-barra').classList.contains('parada'));
  assert.equal(await tela.pag.evaluate(() => document.querySelector('#pe-barra div').getBoundingClientRect().width === document.querySelector('#pe-barra').getBoundingClientRect().width && document.querySelector('#pe-andamento').classList.contains('escondido')), true);
  assert.deepEqual(tela.erros, []);
});
