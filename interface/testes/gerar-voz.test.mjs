// Gerar voz: texto escrito → falado, divisão em frases, download conferido e a tela inteira. A geração de verdade só roda se o modelo
// (400 MB) já estiver neste computador; sem ele, confere o que a tela mostra para quem ainda não baixou.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { RAIZ, abrirPrograma, abrirTela, api, lerJson } from './apoio.mjs';
import { falado } from '../../motor/falado.mjs';

const MODELOS = path.join(RAIZ, 'modelos-voz'), temModelo = fs.existsSync(path.join(MODELOS, 'Supertone', 'supertonic-3', 'onnx', 'vector_estimator.onnx'));
const vazia = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-modelos-'));
process.env.VOLKTRA_MODELOS_VOZ = vazia; // este processo: pasta vazia (o teste do download escreve nela)
const { dividir, prepararFala, VOZES } = await import('../../motor/gerar-voz.mjs'), { baixarModelo } = await import('../../motor/dependencias.mjs');

let sem, com, tela;
before(async () => {
  sem = await abrirPrograma();
  if (temModelo) { process.env.VOLKTRA_MODELOS_VOZ = MODELOS; com = await abrirPrograma(); process.env.VOLKTRA_MODELOS_VOZ = vazia; }
  tela = await abrirTela(com || sem);
});
after(async () => { await tela?.nav.close(); await sem?.fechar(); await com?.fechar(); fs.rmSync(vazia, { recursive: true, force: true }); });

test('números, preços, datas, horas, medidas e siglas viram palavras', () => {
  for (const [a, b] of [
    ['O kit custa R$ 19,90 e sai em 23/12/2026.', 'O kit custa dezenove reais e noventa centavos e sai em vinte e três de dezembro de dois mil e vinte e seis.'],
    ['R$ 1, R$ 0,50, R$ 1.500 e US$ 2 milhões', 'um real, cinquenta centavos, mil e quinhentos reais e dois milhões de dólares'],
    ['Às 14h30, às 8h e às 10:30', 'Às catorze horas e trinta, às oito horas e às dez e trinta'],
    ['2 pessoas, 2 vídeos, 1 semana, 200 vagas, 2 dias', 'duas pessoas, dois vídeos, uma semana, duzentas vagas, dois dias'],
    ['Em 2022 a empresa cresceu 2,5%', 'Em dois mil e vinte e dois a empresa cresceu dois vírgula cinco por cento'],
    ['Versão 2.3.0, vídeo 9:16 em 1080p e 4K', 'Versão dois ponto três ponto zero, vídeo nove por dezesseis em mil e oitenta pê e quatro cá'],
    ['1º lugar, 2ª parte, 3x mais, 10 km', 'primeiro lugar, segunda parte, três vezes mais, dez quilômetros'],
    ['Ligue (11) 98765-4321', 'Ligue um um, nove oito sete seis cinco, quatro três dois um'],
    ['O CPF e a IA, etc. Fim.', 'O cê pê éfe e a i á, etcétera. Fim.'],
    ['PARE DE FAZER ISSO', 'pare de fazer isso'], ['1/2 xícara', 'meia xícara'], ['Oi 🚀 gente', 'Oi gente'],
    ['YouTube e Shorts', 'YouTube e Shorts'],
  ]) assert.equal(falado(a), b);
  assert.equal(falado('A Volktra tem 2 anos', { volktra: 'Vólquitra 100%' }), 'A Vólquitra 100% tem dois anos'); // o que o usuário escreveu não é mexido
});

test('texto vira frases com pausas; "Na tela:" e títulos ficam de fora; personagens com a voz de cada um', () => {
  const f = dividir('# Título\nNa tela: logo\nPrimeira frase inteira aqui. Segunda frase inteira aqui!\n\nOutro parágrafo com texto. (pausa 2s) Depois da pausa vem isto.\nHashtags: #a');
  assert.deepEqual(f.map((x) => [x.txt, x.pausa]), [['Primeira frase inteira aqui.', 0], ['Segunda frase inteira aqui!', 0.26], ['Outro parágrafo com texto.', 0.5], ['Depois da pausa vem isto.', 2]]);
  const longa = dividir('palavra '.repeat(120).trim()); assert.ok(longa.length > 3 && longa.every((x) => x.txt.length <= 220)); assert.equal(longa.map((x) => x.txt).join(' '), 'palavra '.repeat(120).trim());
  assert.equal(dividir('Ele caiu de novo! (risos) Que susto enorme.').map((x) => x.txt).join(' '), 'Ele caiu de novo! (risos) Que susto enorme.');
  const p = [{ id: 'maria', nome: 'Maria', voz: 'F1' }, { id: 'joao', nome: 'João', voz: 'M2' }];
  assert.deepEqual(dividir('MARIA: Você ouviu isso agora?\nJOÃO: Ouvi, parece que vem do porão!\n\nMARIA: Então vai lá ver.', { personagens: p }).map((x) => [x.quem, x.voz]), [['maria', 'F1'], ['joao', 'M2'], ['maria', 'F1']]);
  const a = prepararFala({ titulo: 'x', texto: 'Uma frase qualquer aqui.', voz: 'M1' }); a.falas[0].txt = 'Frase corrigida na mão.';
  assert.equal(prepararFala({ titulo: 'x', texto: 'Uma frase qualquer aqui.', voz: 'F2' }, a).falas[0].txt, 'Frase corrigida na mão.'); // trocar só a voz guarda as correções
  assert.throws(() => prepararFala({ texto: '# só título' }), /nenhuma fala/);
});

test('download: conteúdo diferente do original não fica no computador', async () => {
  const antes = globalThis.fetch, certo = 'conteudo certo'; let corpo = 'outra coisa x', urls = [];
  globalThis.fetch = async (u) => { urls.push(String(u)); return new Response(corpo, { headers: { 'content-length': String(corpo.length) } }); };
  try {
    const op = { revisao: 'abc123', sha256: { 'a.bin': createHash('sha256').update(certo).digest('hex') } }, destino = path.join(vazia, 'Teste', 'modelo', 'a.bin');
    const t = setTimeout; globalThis.setTimeout = (f) => t(f, 1); try { await assert.rejects(baixarModelo('Teste/modelo', ['a.bin'], () => {}, null, op), /diferente do original/); } finally { globalThis.setTimeout = t; }
    assert.equal(fs.existsSync(destino), false); assert.match(urls[0], /\/resolve\/abc123\/a\.bin$/);
    corpo = certo; await baixarModelo('Teste/modelo', ['a.bin'], () => {}, null, op); assert.equal(fs.readFileSync(destino, 'utf8'), certo);
  } finally { globalThis.fetch = antes; }
});

test('download: se o endereço principal sair do ar, vem do endereço de reserva (e conferido igual)', async () => {
  const antes = globalThis.fetch, t = setTimeout, certo = 'conteudo certo', urls = []; let corpo = 'outra coisa x';
  globalThis.fetch = async (u) => { urls.push(String(u)); return String(u).includes('/Teste/fora/') ? new Response('sumiu', { status: 404 }) : new Response(corpo, { headers: { 'content-length': String(corpo.length) } }); };
  globalThis.setTimeout = (f) => t(f, 1);
  try {
    const sha = createHash('sha256').update(certo).digest('hex'), op = { revisao: 'r1', sha256: { 'a.bin': sha, 'b.bin': sha }, reserva: { modelo: 'Outro/lugar', revisao: 'r2' } }, em = (f) => path.join(vazia, 'Teste', 'fora', f);
    await assert.rejects(baixarModelo('Teste/fora', ['a.bin'], () => {}, null, op), /não consegui baixar/); assert.equal(fs.existsSync(em('a.bin')), false); // a reserva também não passa com conteúdo trocado
    corpo = certo; urls.length = 0; await baixarModelo('Teste/fora', ['a.bin', 'b.bin'], () => {}, null, op);
    assert.deepEqual(urls.map((u) => u.replace('https://huggingface.co/', '')), ['Teste/fora/resolve/r1/a.bin', 'Outro/lugar/resolve/r2/a.bin', 'Outro/lugar/resolve/r2/b.bin']); // achou a reserva: segue nela
    assert.equal(fs.readFileSync(em('b.bin'), 'utf8'), certo); // gravado na pasta de sempre
  } finally { globalThis.fetch = antes; globalThis.setTimeout = t; }
});

test('sem as vozes baixadas: a tela mostra o download, dá para ouvir as amostras e gerar fica travado', async () => {
  const e = await api(sem, '/api/gerar-voz/estado'); assert.equal(e.d.pronto, false); assert.equal(e.d.vozes.length, 12);
  for (const [id, v] of Object.entries(VOZES)) for (const x of v.mistura || []) assert.ok(VOZES[x] && !VOZES[x].mistura && x[0] === id[0], `${id}: mistura de vozes que existem`);
  assert.equal((await api(sem, '/api/gerar-voz', { texto: 'Oi, tudo bem?' })).status, 409);
  for (const v of Object.keys(VOZES)) { const r = await fetch(`${sem.url}/vozes-ia/${v}.mp3`); assert.equal(r.status, 200, v); assert.ok((await r.arrayBuffer()).byteLength > 30000, v); }
  assert.equal((await api(sem, '/api/gerar-voz/nao-existe')).status, 404);
  const t = await abrirTela(sem); if (!t) return;
  try {
    await t.pag.evaluate(() => irPara('gerarvoz')); await t.pag.waitForSelector('#gv-baixar-bloco:not(.escondido)'); await t.pag.fill('#gv-texto', 'Oi, tudo bem?');
    assert.equal(await t.pag.getAttribute('#gv-gerar', 'aria-disabled'), 'true'); assert.deepEqual(t.erros, []);
  } finally { await t.nav.close(); }
});

const pronto = (pag) => pag.waitForFunction(() => document.querySelector('#gv-andamento').classList.contains('escondido') && !document.querySelector('#gv-resultado').classList.contains('escondido') && !document.querySelector('.gv-fala.gerando'), null, { timeout: 60000 });
test('gera pela tela, refaz só uma frase e leva para o vídeo animado com o aviso de voz de IA', { skip: !temModelo && 'as vozes não estão baixadas neste computador' }, async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela, P = path.join(com.projetos, 'voz-minha-fala');
  await pag.evaluate(() => irPara('gerarvoz')); await pag.waitForSelector('.gv-voz.sel');
  await pag.fill('#gv-nome', 'Minha fala'); await pag.fill('#gv-texto', 'Esta é a primeira frase do teste. E esta é a segunda frase, com R$ 19,90.'); await pag.click('[data-voz="F1"]');
  await pag.click('#gv-gerar'); await pronto(pag);
  const a = lerJson(P, 'fala.json'); assert.equal(a.falas.length, 2); assert.ok(a.duracao > 4 && a.duracao < 12, 'duração ' + a.duracao); assert.deepEqual(a.falas.map((f) => f.voz), ['F1', 'F1']);
  const med = spawnSync(process.execPath, [path.join(RAIZ, 'motor', 'conferir.mjs'), '--pasta', P], { encoding: 'utf8', windowsHide: true }).stdout, lufs = +/Volume: (-[\d.]+) LUFS/.exec(med)?.[1]; assert.ok(Math.abs(lufs + 14) < 1, 'volume no padrão: ' + med);
  const pedacos = () => fs.readdirSync(path.join(P, 'trabalho', 'falas')).sort(), antes = pedacos(); assert.equal(antes.length, 2);
  await pag.fill('.gv-fala[data-n="2"] textarea', 'E esta é a segunda frase, agora diferente.'); assert.match(await pag.textContent('.gv-fala[data-n="2"] .gv-nova'), /este texto/);
  await pag.click('.gv-fala[data-n="2"] .gv-nova'); await pag.waitForSelector('.gv-fala.gerando'); await pronto(pag);
  assert.equal(pedacos().filter((x) => antes.includes(x)).length, 1, 'a frase 1 foi aproveitada'); assert.equal(lerJson(P, 'fala.json').falas[1].txt, 'E esta é a segunda frase, agora diferente.');
  assert.ok((await api(com, '/api/vozes')).d.find((v) => v.id === 'minha-fala').gerada);
  await pag.click('#gv-usar-animado'); await pag.waitForSelector('#a-lista-audio .arq-nome');
  assert.equal(await pag.textContent('#a-lista-audio .arq-nome'), 'voz-gerada-minha-fala.mp3'); assert.match(await pag.inputValue('#a-roteiro'), /primeira frase/); assert.equal(await pag.inputValue('#a-titulo'), 'Minha fala');
  await pag.click('#tela-animado .enviar'); await pag.waitForSelector('#tela-sucesso.ativa', { timeout: 20000 });
  const ped = lerJson(com.projetos, 'video-minha-fala', 'pedido.json'); assert.equal(ped.vozGerada, true); assert.equal(ped.fala, 'narracao'); assert.equal(ped.narracao, 'voz-gerada-minha-fala.mp3');
  assert.deepEqual(erros, []);
});

test('personagens: uma voz para cada um, atalho do vídeo animado e pronúncia guardada', { skip: !temModelo && 'as vozes não estão baixadas neste computador' }, async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.evaluate(() => { AN.limpar(); irPara('animado'); }); await pag.fill('#a-titulo', 'Porão'); await pag.fill('#a-roteiro', 'MARIA: Você ouviu isso agora?\nJOÃO: Ouvi, parece que vem do porão!\nMARIA: Então vai lá ver.');
  await pag.click('#a-fala [data-v="personagens"]'); await pag.click('#a-vozes-modo [data-v="juntas"]'); await pag.click('#a-bloco-narracao .gv-atalho button');
  await pag.waitForFunction(() => document.querySelectorAll('.gv-pers').length === 2);
  const vozes = await pag.$$eval('.gv-pers select', (l) => l.map((x) => x.value)); assert.equal(vozes[0][0], 'F'); assert.equal(vozes[1][0], 'M');
  await pag.selectOption('.gv-pers select[data-i="1"]', 'M6'); vozes[1] = 'M6'; // Caio: voz misturada, não tem arquivo próprio
  await pag.fill('#gv-pron', 'porão = porãum'); await pag.locator('#gv-pron').blur(); await pag.waitForFunction(() => /Guardado/.test(document.querySelector('#gv-pron-msg').textContent));
  assert.deepEqual(lerJson(com.projetos, 'vozes', 'pronuncias.json'), { 'porão': 'porãum' });
  await pag.click('#gv-gerar'); await pronto(pag);
  const f = lerJson(com.projetos, 'voz-porao', 'fala.json'); assert.deepEqual(f.falas.map((x) => x.voz), [vozes[0], vozes[1], vozes[0]]);
  await pag.click('#gv-usar-animado'); await pag.waitForSelector('#a-lista-audio .arq-nome');
  assert.deepEqual(await pag.$$eval('.vz-pers .vz-topo .campo', (l) => l.map((x) => x.value)), ['Maria', 'João'].map((x) => x.toUpperCase()).map((x, i) => (i ? 'JOÃO' : x)));
  assert.equal(await pag.getAttribute('#tela-animado .enviar', 'aria-disabled'), null, 'nada faltando no formulário');
  await pag.evaluate(() => irPara('voz')); await pag.waitForSelector('#v-lista [data-abrir="porao"]');
  assert.deepEqual(erros, []);
});
