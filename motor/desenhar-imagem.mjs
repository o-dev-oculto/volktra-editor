// =====================================================================================
// VolktraEditor — DESENHAR IMAGEM POR CÓDIGO (Thumbnail, "Criar com IA" com o Claude: interface\imagem-ia.mjs)
// O Claude escreve imagem.html (SVG, Canvas ou three.js) e este script transforma em imagem.png.
// Uso: node motor\desenhar-imagem.mjs --formato 16x9|9x16   (na pasta que tem o imagem.html)
// A página só enxerga: os arquivos desta pasta, /three/ (three.js) e /fontes/ (biblioteca de fontes). Sem internet.
// Fica pronta quando fizer window.PRONTO = true (ou 3 s depois de carregar, se nunca fizer).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { playwright, RAIZ } from './dependencias.mjs';

const i = process.argv.indexOf('--formato'), vertical = i > 0 && process.argv[i + 1] === '9x16';
const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
const PASTA = fs.realpathSync(process.cwd());
if (!fs.existsSync(path.join(PASTA, 'imagem.html'))) { console.log('ERRO: não achei o imagem.html nesta pasta.'); process.exit(1); }
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const ENDERECO = 'http://desenho.local';
function arquivoDe(url) {
  let u; try { u = decodeURIComponent(new URL(url).pathname); } catch { return null; }
  const [base, rel] = u.startsWith('/three/') ? [path.join(RAIZ, 'node_modules', 'three'), u.slice(7)] : u.startsWith('/fontes/') ? [path.join(RAIZ, 'fontes'), u.slice(8)] : [PASTA, u.slice(1)];
  try { const b = fs.realpathSync(base), f = fs.realpathSync(path.join(b, rel)); return f.startsWith(b + path.sep) && fs.statSync(f).isFile() ? f : null; } catch { return null; }
}

const pw = playwright(), GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
let nav = null;
for (const args of [GPU, ['--enable-unsafe-swiftshader']]) for (const channel of ['msedge', 'chrome', undefined]) { if (!nav) try { nav = await pw.chromium.launch({ channel, headless: true, args }); } catch {} }
if (!nav) { console.log('ERRO: não consegui abrir o navegador (Edge/Chrome).'); process.exit(1); }
const erros = [];
try {
  const ctx = await nav.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => {
    const url = r.request().url(), f = url.startsWith(ENDERECO + '/') ? arquivoDe(url) : null;
    if (!f) { if (!/favicon/.test(url)) erros.push('não carregou: ' + url.slice(0, 160)); return r.abort(); }
    return r.fulfill({ body: fs.readFileSync(f), contentType: TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' });
  });
  const pag = await ctx.newPage();
  pag.on('pageerror', (e) => erros.push(e.message)); pag.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) erros.push(m.text()); });
  await pag.goto(ENDERECO + '/imagem.html', { waitUntil: 'load', timeout: 45_000 });
  const usa = /PRONTO/.test(fs.readFileSync(path.join(PASTA, 'imagem.html'), 'utf8'));
  if (usa) await pag.waitForFunction(() => window.PRONTO === true, null, { timeout: 45_000 }).catch(() => erros.push('window.PRONTO não virou true em 45 s')); else await pag.waitForTimeout(3000);
  await pag.evaluate(() => document.fonts.ready);
  await pag.screenshot({ path: path.join(PASTA, 'imagem.png'), timeout: 60_000 });
  console.log(`imagem.png pronta (${W}x${H})`);
} catch (e) { erros.push(e.message.split('\n')[0]); process.exitCode = 1; } finally { await nav.close(); }
if (erros.length) console.log('PROBLEMAS NA PÁGINA:\n- ' + [...new Set(erros)].slice(0, 12).join('\n- '));
