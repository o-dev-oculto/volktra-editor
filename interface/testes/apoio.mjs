// Apoio dos testes automáticos: uma CÓPIA do programa numa pasta temporária, com projetos, porta e %APPDATA% próprios.
// Nada do que o teste faz encosta nos vídeos, nas contas nem na Lixeira do usuário.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(RAIZ, 'package.json'));
export const ffmpeg = require('ffmpeg-static');
export const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const portaLivre = () => new Promise((ok, falha) => { const s = net.createServer(); s.on('error', falha); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** kit: true = com o Kit Premium deste computador (o padrão é testar como a versão grátis); 'depois' = abre sem kit e o teste instala um */
export async function abrirPrograma({ kit = false } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-teste-')), raiz = path.join(pasta, 'VolktraEditor'), appdata = path.join(pasta, 'dados');
  const nao = /[\\/](testes|node_modules|instalacao\.json)$/;
  for (const p of ['interface', 'motor', 'package.json', 'fontes', path.join('exemplos', 'somente-video'), ...(kit === true ? ['premium'] : [])]) fs.cpSync(path.join(RAIZ, p), path.join(raiz, p), { recursive: true, filter: (f) => !nao.test(f) });
  fs.mkdirSync(path.join(raiz, 'projetos')); fs.mkdirSync(appdata);
  fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(raiz, 'node_modules'), 'junction');
  const porta = await portaLivre();
  const env = { ...process.env, PORTA: String(porta), APPDATA: appdata, VOLKTRA_SEM_ATALHO: '1', VOLKTRA_SEM_AVISOS: '1', VOLKTRA_SEM_LIXEIRA: '1', VOLKTRA_SEM_PREMIUM: kit ? '' : '1' };
  const proc = spawn(process.execPath, [path.join(raiz, 'interface', 'servidor.mjs'), '--sem-navegador'], { cwd: raiz, env, windowsHide: true });
  let saida = ''; proc.stdout.on('data', (b) => { saida += b; }); proc.stderr.on('data', (b) => { saida += b; });
  const url = `http://127.0.0.1:${porta}`;
  const prog = {
    url, raiz, projetos: path.join(raiz, 'projetos'), saida: () => saida,
    async fechar() {
      const fim = new Promise((ok) => proc.once('exit', ok));
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true }); else proc.kill();
      await Promise.race([fim, espera(5000)]);
      // primeiro só o ATALHO do node_modules: apagar por dentro dele levaria as bibliotecas de verdade
      const nm = path.join(raiz, 'node_modules');
      try { fs.rmdirSync(nm); } catch { try { fs.unlinkSync(nm); } catch {} }
      if (!fs.existsSync(nm)) try { fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
    },
  };
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(url + '/api/info')).ok) return prog; } catch {}
    if (proc.exitCode !== null) break;
    await espera(200);
  }
  await prog.fechar();
  throw new Error('O programa não abriu:\n' + saida.slice(-2000));
}
export async function api(prog, rota, corpo, metodo = corpo === undefined ? 'GET' : 'POST') {
  const r = await fetch(prog.url + rota, { method: metodo, headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { status: r.status, d: await r.json().catch(() => null) };
}
export const lerJson = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
export const gravar = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(o, null, 1)); };
/** vídeo curto de teste (barras coloridas + um apito) */
export function video(arq, { seg = 2, tam = '270x480' } = {}) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=s=${tam}:r=30:d=${seg}`, '-f', 'lavfi', '-i', `sine=f=300:d=${seg}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', arq], { windowsHide: true });
  if (r.status !== 0) throw new Error(String(r.stderr));
  return arq;
}
/** projeto de "somente vídeo" pronto para o Editor */
export function projetoDoEditor(prog, id, seg = 4) {
  const P = path.join(prog.projetos, 'video-' + id);
  video(path.join(P, 'a.mp4'), { seg });
  gravar(path.join(P, 'pedido.json'), { titulo: id, id, formato: 'somente-video', orientacao: 'vertical', videos: ['a.mp4'], status: 'aguardando', criadoEm: new Date().toISOString() });
  gravar(path.join(P, 'palavras.json'), { duracao: seg, palavras: [{ w: 'Olá', t0: 0.5, t1: 0.9 }, { w: 'mundo', t0: 1, t1: 1.5 }] });
  gravar(path.join(P, 'edicao.json'), { video: 'a.mp4', carimbos: [{ t: 1, ate: 3, txt: 'ORIGINAL', cor: 'branco' }], sons: [{ t: 2, som: 'ding', vol: 0.15, nota: 'fica' }] });
  return P;
}
/** abre a tela num Edge/Chrome escondido; null = este computador não tem nenhum dos dois */
export async function abrirTela(prog, { largura = 1500, altura = 930 } = {}) {
  const { chromium } = require('playwright');
  let nav = null;
  for (const channel of ['msedge', 'chrome']) { try { nav = await chromium.launch({ channel, headless: true }); break; } catch {} }
  if (!nav) return null;
  const pag = await nav.newPage({ viewport: { width: largura, height: altura } }), erros = [], caixas = [];
  pag.setDefaultTimeout(8000);
  pag.on('pageerror', (e) => erros.push(e.message)); pag.on('dialog', (d) => { caixas.push(d.message()); d.accept().catch(() => {}); });
  // boas-vindas da 1ª abertura: fora do caminho (vale também depois de recarregar)
  await pag.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#bv-cobertura { display: none !important }'; document.head.append(s); }));
  try { await pag.goto(prog.url); await pag.waitForFunction(() => window.KIT_CONFERIDO && FONTES.length); }
  catch (e) { await nav.close(); throw new Error('A tela não abriu: ' + [...erros, e.message].join(' | ')); }
  return { nav, pag, erros, caixas };
}
