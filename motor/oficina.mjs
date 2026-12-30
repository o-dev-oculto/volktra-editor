// =====================================================================================
// VolktraEditor — OFICINA: o que só dá para fazer com o programa FECHADO (atualizar, voltar de versão, consertar, reabrir)
//   node motor\oficina.mjs --fazer atualizar|voltar|consertar|reabrir [--esperar PID] [--janela]
//   node motor\oficina.mjs --se-precisar --janela     (o "Abrir VolktraEditor.bat" roda antes de abrir: sai com 0 se não há nada a
//                                                       fazer; com 10 se fez alguma coisa e já abriu o programa)
// Enquanto trabalha, responde no MESMO endereço do programa (127.0.0.1:4600) só com o andamento: a janela que já estava aberta
// mostra as etapas e recarrega quando o programa volta. O trabalho roda em outro processo, que avisa com "@@ETAPA id" e
// "@@FALHA texto" (bibliotecas.mjs). Só Node puro. Registro em %APPDATA%\VolktraEditor\oficina.log.
// =====================================================================================
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ, faltamBibliotecas } from './bibliotecas.mjs';
import { PASTA_APP, PASTA_ATU } from './atualizar.mjs';
import { abrirJanela } from '../interface/janela.mjs';

const PORTA = Number(process.env.PORTA || 4600);
const tem = (n) => process.argv.includes('--' + n);
const valor = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

const TRABALHOS = {
  atualizar: { titulo: 'Atualizando o VolktraEditor', args: ['motor/atualizar.mjs', '--aplicar'],
    etapas: [['fechar', 'Fechando o programa'], ['arquivos', 'Trocando os arquivos'], ['bibliotecas', 'Instalando as bibliotecas'], ['conferir', 'Conferindo a instalação'], ['abrir', 'Abrindo de novo']] },
  voltar: { titulo: 'Voltando para a versão anterior', args: ['motor/atualizar.mjs', '--voltar'],
    etapas: [['fechar', 'Fechando o programa'], ['arquivos', 'Devolvendo os arquivos'], ['bibliotecas', 'Instalando as bibliotecas'], ['conferir', 'Conferindo a instalação'], ['abrir', 'Abrindo de novo']] },
  consertar: { titulo: 'Consertando o VolktraEditor', args: ['motor/consertar.mjs'],
    etapas: [['fechar', 'Fechando o programa'], ['bibliotecas', 'Reinstalando as bibliotecas'], ['conferir', 'Conferindo a instalação'], ['abrir', 'Abrindo de novo']] },
  reabrir: { titulo: 'Reabrindo o VolktraEditor', args: null, // nada a fazer: só fecha e abre (ex.: Kit Premium instalado com o programa aberto)
    etapas: [['fechar', 'Fechando o programa'], ['abrir', 'Abrindo de novo']] },
};

let fazer = valor('fazer');
if (tem('se-precisar')) {
  const pendente = ['aplicar.json', 'aplicando.json'].some((f) => fs.existsSync(path.join(PASTA_ATU, f)));
  fazer = pendente ? 'atualizar' : faltamBibliotecas().length ? 'consertar' : null;
  if (!fazer) process.exit(0);
}
const T = TRABALHOS[fazer];
if (!T) { console.log('Uso: node motor\\oficina.mjs --fazer atualizar|voltar|consertar|reabrir [--janela]'); process.exit(1); }

fs.mkdirSync(PASTA_APP, { recursive: true });
const ARQ_LOG = path.join(PASTA_APP, 'oficina.log');
try { if (fs.statSync(ARQ_LOG).size > 2_000_000) fs.truncateSync(ARQ_LOG, 0); } catch {}
const registrar = (t) => { try { fs.appendFileSync(ARQ_LOG, t + '\n'); } catch {} };
registrar(`\n===== ${new Date().toLocaleString('pt-BR')} — ${fazer} =====`);

const estado = { oficina: true, fazer, titulo: T.titulo, etapas: T.etapas.map(([id, nome]) => ({ id, nome, estado: 'espera' })), linha: '', erro: null, fim: false, inicio: Date.now() };
/** começa uma etapa: as de antes ficam feitas (ou "puladas", se nunca começaram) */
function irPara(id) {
  const i = estado.etapas.findIndex((e) => e.id === id); if (i < 0) return;
  estado.etapas.forEach((e, k) => { if (k < i) e.estado = e.estado === 'espera' ? 'pulada' : e.estado === 'agora' ? 'feita' : e.estado; });
  estado.etapas[i].estado = 'agora'; estado.linha = '';
}

// ------------------------------------------------------------------ a tela enquanto o programa está fechado
let vistoEm = 0; // última vez que uma janela perguntou o andamento
const PAGINA = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>VolktraEditor</title><link rel="stylesheet" href="/programa.css">
<style>body{margin:0;background:#050605;color:#e8ece8;font-family:"Exo 2",system-ui,sans-serif}</style></head><body>
<div class="of-cobertura" id="of-cobertura"></div><script src="/oficina.js"></script><script>OFICINA.acompanhar()</script></body></html>`;
const ESTATICOS = { '/programa.css': 'text/css; charset=utf-8', '/oficina.js': 'text/javascript; charset=utf-8' };
const servidor = http.createServer((req, res) => {
  const host = String(req.headers.host || '').toLowerCase();
  if (![`localhost:${PORTA}`, `127.0.0.1:${PORTA}`].includes(host)) { res.writeHead(403); return res.end(); }
  const rota = req.url.split('?')[0];
  const json = (c, d) => { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(d)); };
  if (rota === '/api/oficina') { vistoEm = Date.now(); return json(200, estado); }
  if (rota === '/api/janela/sinal' || rota === '/api/janela/saiu') { res.writeHead(204); return res.end(); }
  if (rota === '/' || rota === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(PAGINA); }
  if (ESTATICOS[rota]) {
    try { const b = fs.readFileSync(path.join(RAIZ, 'interface', 'publico', rota.slice(1))); res.writeHead(200, { 'Content-Type': ESTATICOS[rota], 'Cache-Control': 'no-store' }); return res.end(b); } catch {}
  }
  json(503, { erro: `${T.titulo}: espere terminar.` });
});
const escutar = () => new Promise((ok) => {
  const erro = () => { servidor.off('listening', certo); ok(false); };
  const certo = () => { servidor.off('error', erro); ok(true); };
  servidor.once('error', erro); servidor.once('listening', certo); servidor.listen(PORTA, '127.0.0.1');
});

// ------------------------------------------------------------------ o trabalho
function trabalhar() {
  return new Promise((ok) => {
    let recado = '', resto = '';
    const p = spawn(process.execPath, T.args, { cwd: RAIZ, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, VOLKTRA_OFICINA: '1' } });
    const linha = (l) => {
      l = l.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trim(); if (!l) return;
      registrar(l);
      let m;
      if ((m = l.match(/^@@ETAPA (\S+)/))) irPara(m[1]);
      else if ((m = l.match(/^@@FALHA (.+)/))) recado = m[1];
      else estado.linha = l.slice(0, 200);
    };
    const ler = (b) => { resto += b; const ls = resto.split(/\r?\n|\r/); resto = ls.pop(); ls.forEach(linha); };
    for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', ler); }
    p.on('error', (e) => ok({ codigo: -1, recado: e.message }));
    p.on('close', (codigo) => { linha(resto); ok({ codigo, recado }); });
  });
}

irPara('fechar');
const pid = Number(valor('esperar'));
if (pid) for (let i = 0; i < 120 && vivo(pid); i++) await dorme(250);
let ouvindo = false;
for (let i = 0; i < 40 && !(ouvindo = await escutar()); i++) await dorme(500);
if (!ouvindo) { // outro VolktraEditor continua aberto: mexer nos arquivos agora estragaria o que ele está usando
  console.log('\n O VolktraEditor já está aberto. Feche a janela dele, espere uns 30 segundos e tente de novo.\n');
  registrar('A porta continua ocupada: nada foi feito.');
  process.exit(1);
}
const semTela = process.env.VOLKTRA_SEM_NAVEGADOR === '1';
if (tem('janela') && !semTela) abrirJanela(`http://localhost:${PORTA}/?janela=1`);
console.log(` ${T.titulo}... (o andamento aparece na janela do programa)`);

const r = T.args ? await trabalhar() : { codigo: 0 };
if (r.codigo !== 0) estado.erro = r.recado || 'Não terminou. O programa vai abrir com o botão de consertar.';
registrar(estado.erro ? `FALHOU: ${estado.erro}` : 'Terminou certo.');
if (T.args) try { fs.writeFileSync(path.join(PASTA_APP, 'oficina.json'), JSON.stringify({ fazer, ok: !estado.erro, mensagem: estado.erro || '', em: new Date().toISOString() })); } catch {}
irPara('abrir');
if (estado.erro) await dorme(2500); // dá tempo de ler; a mensagem aparece de novo no programa
estado.fim = true;
// sem trabalho no meio é rápido demais: espera a janela que pediu aparecer aqui, senão abriria uma segunda
if (!T.args) for (let i = 0; i < 40 && !vistoEm; i++) await dorme(250);
await dorme(1200);
// tem janela olhando? ela recarrega sozinha; senão o programa abre uma
const comJanela = Date.now() - vistoEm < 8000;
servidor.closeAllConnections?.();
await new Promise((ok) => servidor.close(ok));
if (!tem('sem-abrir')) {
  const args = [path.join(RAIZ, 'interface', 'servidor.mjs'), '--janela', ...(comJanela ? ['--sem-navegador'] : [])];
  spawn(process.execPath, args, { cwd: RAIZ, detached: true, stdio: 'ignore', windowsHide: true }).unref();
  await dorme(500);
}
process.exit(tem('se-precisar') ? 10 : estado.erro ? 1 : 0);
