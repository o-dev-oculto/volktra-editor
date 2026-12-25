// Importar estilo pronto (.zip): entra, aparece na lista, troca, sai; .zip errado ou perigoso não entra.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { abrirPrograma, api } from './apoio.mjs';

let prog;
before(async () => { prog = await abrirPrograma(); });
after(() => prog?.fechar());

// .zip mínimo: { 'pasta/arquivo': texto ou Buffer }
function zip(arquivos) {
  const locais = [], centrais = []; let pos = 0, n = 0;
  for (const [nome0, txt] of Object.entries(arquivos)) {
    const nome = Buffer.from(nome0), dados = Buffer.from(txt), corpo = zlib.deflateRawSync(dados), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(0x800, 6); l.writeUInt16LE(8, 8); l.writeUInt32LE(corpo.length, 18); l.writeUInt32LE(dados.length, 22); l.writeUInt16LE(nome.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(corpo.length, 20); c.writeUInt32LE(dados.length, 24); c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(pos, 42);
    locais.push(l, nome, corpo); centrais.push(c, nome); pos += 30 + nome.length + corpo.length; n++;
  }
  const cen = Buffer.concat(centrais), fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(n, 8); fim.writeUInt16LE(n, 10); fim.writeUInt32LE(cen.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, cen, fim]);
}
const ficha = (o = {}) => JSON.stringify({ volktraEstilo: 1, id: 'teste-bolha', versao: '1.0.0', nome: 'Bolha', desc: 'de teste', autor: 'Alguém', guia: 'GUIA.md', cenas: { 'cena-bolha': 'mundo' }, previas: 'previas',
  estilo: { paleta: 'teste-bolha' }, cores: { nome: 'Bolha', fundo: ['#112233', '#223344'], acento: '#FF8800' }, ...o });
const pacote = (o, extra = {}) => zip({ 'bolha/estilo.json': ficha(o), 'bolha/GUIA.md': 'guia', 'bolha/mundo/cena.json': JSON.stringify({ nome: 'Bolha', durMin: 2 }), 'bolha/mundo/cena.js': 'export function desenhar(api, c, t) { api.g.fillRect(0, 0, 10, 10); }',
  'bolha/previas/capa.jpg': 'jpg', 'bolha/previas/vertical.mp4': 'mp4', ...extra });
const mandar = async (corpo, q = '') => { const r = await fetch(`${prog.url}/api/estilos/importar-pacote${q}`, { method: 'POST', body: corpo }); return { status: r.status, d: await r.json() }; };
const pasta = (...p) => path.join(prog.raiz, 'estilos', ...p);
const sobras = () => fs.readdirSync(pasta()).filter((n) => n.startsWith('.'));

test('importa, aparece nas listas, pergunta antes de trocar e sai', async () => {
  let r = await mandar(pacote({}, { 'bolha/motor/gerar.mjs': 'process.exit()', 'bolha/instalar.bat': 'x', 'bolha/node_modules/a.js': 'x' }));
  assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.id, 'teste-bolha');
  assert.ok(fs.existsSync(pasta('teste-bolha', 'mundo', 'cena.js')));
  for (const n of ['motor', 'instalar.bat', 'node_modules']) assert.ok(!fs.existsSync(pasta('teste-bolha', n)), n + ' não pode entrar');
  const vis = (await api(prog, '/api/visuais')).d;
  assert.equal(vis.estilos['teste-bolha'].nome, 'Bolha'); assert.equal(vis.paletas['teste-bolha'].acento, '#FF8800');
  const x = (await api(prog, '/api/estilos/biblioteca')).d.find((e) => e.id === 'teste-bolha');
  assert.deepEqual([x.origem, x.pacote.versao, x.miniatura, x.previa.vertical > 0, x.previa.horizontal], ['pacote', '1.0.0', true, true, 0]);
  assert.equal((await fetch(prog.url + '/estilos/teste-bolha.jpg')).status, 200);
  assert.equal((await fetch(prog.url + '/estilos/previas/teste-bolha-vertical.mp4')).status, 200);
  assert.equal((await fetch(prog.url + '/estilos/nao-existe.jpg')).status, 404);

  r = await mandar(pacote({ versao: '1.1.0', nome: 'Bolha nova' }));
  assert.equal(r.status, 409); assert.deepEqual([r.d.existe.antes, r.d.existe.versao], ['1.0.0', '1.1.0']);
  r = await mandar(pacote({ versao: '1.1.0', nome: 'Bolha nova' }), '?trocar=1');
  assert.equal(r.status, 200, JSON.stringify(r.d));
  assert.equal((await api(prog, '/api/visuais')).d.estilos['teste-bolha'].nome, 'Bolha nova');

  r = await api(prog, '/api/estilos/biblioteca/teste-bolha', undefined, 'DELETE');
  assert.equal(r.status, 200, JSON.stringify(r.d)); assert.ok(!fs.existsSync(pasta('teste-bolha')));
  assert.ok(!(await api(prog, '/api/visuais')).d.estilos['teste-bolha']);
  r = await mandar(pacote()); // volta importando de novo, sem ficar escondido
  assert.equal(r.status, 200); const v2 = (await api(prog, '/api/visuais')).d; assert.ok(v2.estilos['teste-bolha']); assert.ok(!v2.excluidos.includes('teste-bolha'));
  assert.deepEqual(sobras(), []);
});

test('.zip errado ou perigoso não entra e não deixa sobra', async () => {
  const casos = [
    [Buffer.from('isto não é zip'), /zip válido/], [zip({ 'a/leia.txt': 'oi' }), /não é um estilo/], [zip({ 'x/SKILL.md': 'oi' }), /skill/], [zip({ 'premium/kit.json': '{}' }), /Kit Premium/],
    [pacote({ id: 'Outro Id' }), /inválido/], [pacote({ id: '../fora' }), /inválido/], [pacote({ volktraEstilo: 2, id: 'novo' }), /versão mais nova/], [pacote({ id: 'padrao', cenas: { 'cena-x': 'mundo' } }), /estilo do programa/],
    [pacote({ id: 'outro' }), /mesma cena/], [pacote({ id: 'outro', cenas: { titulo: 'mundo' } }), /já é do programa/], [pacote({ id: 'outro', cenas: { 'cena-x': '../../motor' } }), /inválida/],
    [pacote({ id: 'outro', cenas: { 'cena-x': 'mundo' } }, { 'bolha/../../fora.txt': 'x' }), /caminho inválido/],
  ];
  for (const [corpo, msg] of casos) { const r = await mandar(corpo); assert.equal(r.status, 400, String(msg) + JSON.stringify(r.d)); assert.match(r.d.erro, msg); }
  assert.ok(!fs.existsSync(path.join(prog.raiz, 'fora.txt'))); assert.deepEqual(sobras(), []); assert.deepEqual(fs.readdirSync(pasta()), ['teste-bolha']);
});

test('um pedido com o estilo importado é aceito e a atualização do programa não mexe na pasta', async () => {
  const { regrasDoPacote } = await import(new URL('file:///' + path.join(prog.raiz, 'motor', 'estilos.mjs').split(path.sep).join('/')).href);
  const regras = regrasDoPacote('teste-bolha').join('\n');
  assert.match(regras, /GUIA\.md/); assert.match(regras, /"cena-bolha"/); assert.deepEqual(regrasDoPacote('padrao'), []);
  const { protegido } = await import('../../motor/atualizar.mjs'); assert.ok(protegido('estilos/teste-bolha/estilo.json'));
});
