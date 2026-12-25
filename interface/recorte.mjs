// =====================================================================================
// VolktraEditor — Thumbnail: recorte da pessoa e rostos dos quadros (motor\recorte.mjs, tudo no computador, sem IA paga).
//   GET  /api/recorte/estado          { pronto }           o modelo já está no computador? (falso = a 1ª vez baixa ~25 MB)
//   POST /api/recorte/rostos          { imagens: [base64 JPG/PNG] } → { rostos: [[{cx,cy,w,h,p}]] }
//   POST /api/recorte/pessoa          (corpo = a imagem)   → { png: base64, caixa, toca, rosto, area }   · 422 = não há pessoa na foto
// Cada pedido roda num processo separado (o programa não trava) numa pasta temporária; sair da tela para o trabalho.
// =====================================================================================
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { temRecorte } from '../motor/recorte.mjs';

const MAX_JUNTOS = 2, MAX_ESPERA = 5 * 60_000; // a 1ª vez pode estar baixando o modelo
const ehImagem = (b) => b.length > 100 && (b.subarray(1, 4).toString('latin1') === 'PNG' || (b[0] === 0xff && b[1] === 0xd8));

export function criarRecorte({ RAIZ, log = () => {} }) {
  let rodando = 0; const fila = [];
  /** roda o motor\recorte.mjs → o objeto do FIM */
  async function rodar(args, res) {
    if (rodando >= MAX_JUNTOS) await new Promise((ok) => fila.push(ok)); // quem sai passa a vez (o "rodando" não muda)
    else rodando++;
    try {
      if (res.destroyed) throw new Error('Cancelado.');
      return await new Promise((ok, falha) => {
        const p = spawn(process.execPath, [path.join(RAIZ, 'motor', 'recorte.mjs'), ...args], { windowsHide: true, cwd: RAIZ });
        let saida = '', erro = ''; p.stdout.on('data', (d) => { saida += d; }); p.stderr.on('data', (d) => { erro += d; });
        const parar = () => p.kill(), limite = setTimeout(parar, MAX_ESPERA); res.on('close', parar);
        p.on('error', falha);
        p.on('close', (c) => {
          clearTimeout(limite); res.off('close', parar);
          const fim = saida.match(/^FIM (.*)$/m);
          if (c === 0 && fim) return ok(JSON.parse(fim[1]));
          const texto = erro.trim().split('\n').pop().slice(0, 300); if (c !== 3) log('Recorte da pessoa: ' + (texto || 'parou com código ' + c));
          falha(Object.assign(new Error(c === 3 ? 'Não achei uma pessoa nesta imagem.' : /fetch failed|servidor respondeu|ENOTFOUND|ECONN/i.test(erro) ? 'Não consegui baixar o recorte (25 MB, só na 1ª vez). Confira a internet e tente de novo.' : 'Não consegui recortar esta imagem. ' + texto), { status: c === 3 ? 422 : 500 }));
        });
      });
    } finally { const prox = fila.shift(); if (prox) prox(); else rodando--; }
  }
  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!rota.startsWith('/api/recorte/')) return false;
    if (rota === '/api/recorte/estado' && req.method === 'GET') { json(res, 200, { pronto: temRecorte() }); return true; }
    const rostos = rota === '/api/recorte/rostos'; if (req.method !== 'POST' || !(rostos || rota === '/api/recorte/pessoa')) return false;
    let pasta = null;
    try {
      const corpo = await lerCorpo(req, 40_000_000, true).catch(() => { throw Object.assign(new Error('Imagem grande demais.'), { status: 413 }); });
      let imagens; try { imagens = rostos ? JSON.parse(corpo).imagens.slice(0, 16).map((x) => Buffer.from(String(x).replace(/^data:[^,]*,/, ''), 'base64')) : [corpo]; } catch { imagens = []; }
      if (!imagens.length || !imagens.every(ehImagem)) throw Object.assign(new Error('Imagem inválida.'), { status: 400 });
      pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'volktra-recorte-'));
      const arqs = imagens.map((_, i) => path.join(pasta, `q${i}`)); await Promise.all(arqs.map((a, i) => fsp.writeFile(a, imagens[i])));
      if (rostos) json(res, 200, await rodar(['--rostos', ...arqs], res));
      else { const saida = path.join(pasta, 'pessoa.png'), r = await rodar(['--pessoa', arqs[0], '--saida', saida], res); json(res, 200, { ...r, png: (await fsp.readFile(saida)).toString('base64') }); }
    } catch (e) { if (!res.headersSent && !res.destroyed) json(res, e.status || 500, { erro: e.message }); }
    finally { if (pasta) await fsp.rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); }
    return true;
  }
  return { rotas };
}
