// =====================================================================================
// VolktraEditor — menu GERAR VOZ (motor\gerar-voz.mjs: Supertonic 3 no próprio computador, sem API)
//   GET  /api/gerar-voz/estado              { pronto, baixando: { pct }|null, erro, vozes, padrao, velocidade, pronuncias }
//   POST /api/gerar-voz/baixar              baixa o modelo (~400 MB, 1 vez) · POST /api/gerar-voz/baixar/parar
//   POST /api/gerar-voz                     { titulo, texto, modo, voz, personagens, velocidade, id? } → { id }   (com id = gera de novo na mesma pasta)
//   GET  /api/gerar-voz/<id>                { fala (fala.json), andamento: { texto, feitas, total }|null, erro }
//   POST /api/gerar-voz/<id>/fala/<n>       { txt? } → muda o texto da frase ou, sem texto novo, gera outra versão dela
//   POST /api/gerar-voz/<id>/parar          para (o que já ficou pronto é aproveitado)
//   PUT  /api/gerar-voz/pronuncias          { palavra: 'como se fala' }
// O áudio sai em /vozes/<id>/voz_gerada.mp3 (rota do Aprimorar voz, que abre a mesma pasta projetos\voz-<id>).
// Um processo ajudante fica com o modelo carregado e fecha sozinho depois de OCIOSO sem uso (libera a memória da placa).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { VOZES, VOZ_PADRAO, VELOCIDADE, temModeloVoz, lerFala, gravarFala, prepararFala, criarPastaDeVoz, lerPronuncias, salvarPronuncias } from '../motor/gerar-voz.mjs';

const OCIOSO = 3 * 60_000;

export function criarGerarVoz({ RAIZ, pastaDaVoz, log = () => {} }) {
  const SCRIPT = path.join(RAIZ, 'motor', 'gerar-voz.mjs');
  let baixa = null, erroBaixa = null, ajudante = null, fecharEm = null;
  const fila = [], estados = new Map(); // id → { andamento, erro }
  let atual = null;

  /** linhas "TAG {json}" da saída de um processo */
  const linhas = (p, ao) => { let resto = ''; p.stdout.on('data', (b) => { resto += b; const l = resto.split('\n'); resto = l.pop(); for (const x of l) { const m = x.match(/^(PROGRESSO|FIM|ERRO) (\{.*\})\s*$/); if (m) ao(m[1], JSON.parse(m[2])); } }); };
  const rodar = (args) => { const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, cwd: RAIZ }); p.erro = ''; p.stderr.on('data', (b) => { p.erro = (p.erro + b).slice(-1500); }); p.stdin.on('error', () => {}); return p; };

  function baixar() {
    if (baixa || temModeloVoz()) return;
    erroBaixa = null; const p = rodar(['--baixar']); baixa = { p, pct: 0 };
    linhas(p, (tag, d) => { if (tag === 'PROGRESSO' && baixa) baixa.pct = d.pct; });
    const fim = (c) => { if (baixa?.p !== p) return; const parou = baixa.parou; baixa = null; if (c !== 0 && !parou) { log('Baixar o modelo de voz: ' + p.erro.trim()); erroBaixa = /ENOSPC/.test(p.erro) ? 'Faltou espaço no disco (o modelo ocupa 400 MB).' : 'O download parou. Confira a internet e clique de novo: os arquivos que já chegaram ficam.'; } };
    p.on('error', () => fim(1)); p.on('close', fim);
  }

  function matarAjudante() { clearTimeout(fecharEm); const p = ajudante; ajudante = null; p?.kill(); }
  function abrirAjudante() {
    if (ajudante) return ajudante;
    const p = ajudante = rodar(['--servir']);
    linhas(p, (tag, d) => {
      if (!atual || ajudante !== p) return;
      const e = estados.get(atual);
      if (tag === 'PROGRESSO') { e.andamento = d; return; }
      if (tag === 'ERRO') { e.erro = d.erro; log('Gerar voz: ' + d.erro); }
      acabou();
    });
    const caiu = () => { if (ajudante !== p) return; ajudante = null; if (atual) { log('Gerar voz: ' + p.erro.trim()); estados.get(atual).erro = 'A geração parou no meio. Clique em gerar de novo: o que já ficou pronto é aproveitado.'; acabou(); } };
    p.on('error', caiu); p.on('close', caiu);
    return p;
  }
  function acabou() { estados.get(atual).andamento = null; atual = null; proximo(); }
  function proximo() {
    clearTimeout(fecharEm);
    if (atual) return;
    if (!fila.length) { fecharEm = setTimeout(matarAjudante, OCIOSO); fecharEm.unref?.(); return; }
    atual = fila.shift(); abrirAjudante().stdin.write(JSON.stringify({ pasta: pastaDaVoz(atual) }) + '\n');
  }
  function gerar(id) { estados.set(id, { andamento: { texto: atual ? 'Esperando a outra narração' : 'Começando', feitas: 0, total: 0 }, erro: null }); fila.push(id); proximo(); }
  const ocupada = (id) => atual === id || fila.includes(id);

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!/^\/api\/gerar-voz(\/|$)/.test(rota)) return false;
    const erro = (status, texto) => { json(res, status, { erro: texto }); return true; }, ok = (d = { ok: true }, status = 200) => { json(res, status, d); return true; };
    const corpo = async () => { const t = await lerCorpo(req); try { return JSON.parse(t || '{}'); } catch { return {}; } };
    try {
      if (rota === '/api/gerar-voz/estado' && req.method === 'GET') return ok({ pronto: temModeloVoz(), baixando: baixa && { pct: baixa.pct }, erro: erroBaixa, vozes: Object.entries(VOZES).map(([id, v]) => ({ id, ...v })), padrao: VOZ_PADRAO, velocidade: VELOCIDADE, pronuncias: lerPronuncias() });
      if (rota === '/api/gerar-voz/baixar' && req.method === 'POST') { baixar(); return ok(); }
      if (rota === '/api/gerar-voz/baixar/parar' && req.method === 'POST') { if (baixa) { baixa.parou = true; baixa.p.kill(); } return ok(); }
      if (rota === '/api/gerar-voz/pronuncias' && req.method === 'PUT') return ok({ pronuncias: salvarPronuncias(await corpo()) });
      if (rota === '/api/gerar-voz' && req.method === 'POST') {
        if (!temModeloVoz()) return erro(409, 'Baixe as vozes primeiro.');
        const o = await corpo(); if (!String(o.texto || '').trim()) return erro(400, 'Escreva o texto da narração.');
        let id = /^[a-z0-9-]+$/.test(o.id || '') ? o.id : null; const antes = id && lerFala(pastaDaVoz(id));
        if (id && !antes) id = null;
        if (id && ocupada(id)) return erro(409, 'Essa narração ainda está sendo gerada.');
        let d; try { d = prepararFala(o, antes); } catch (e) { return erro(400, e.message); }
        if (id) gravarFala(pastaDaVoz(id), { ...d, duracao: antes.duracao, feitoEm: antes.feitoEm }); else id = criarPastaDeVoz(d);
        gerar(id); return ok({ id }, 201);
      }
      const m = rota.match(/^\/api\/gerar-voz\/([a-z0-9-]+)(?:\/(parar|fala\/(\d+)))?$/); if (!m) return false;
      const id = m[1], pasta = pastaDaVoz(id), fala = pasta && fs.existsSync(pasta) ? lerFala(pasta) : null;
      if (!fala) return erro(404, 'Narração não encontrada.');
      if (!m[2] && req.method === 'GET') { const e = estados.get(id); return ok({ id, fala, andamento: e?.andamento || null, erro: e?.erro || null }); }
      if (m[2] === 'parar' && req.method === 'POST') {
        if (fila.includes(id)) { fila.splice(fila.indexOf(id), 1); estados.delete(id); } else if (atual === id) { matarAjudante(); estados.delete(id); atual = null; proximo(); }
        return ok();
      }
      if (m[3] && req.method === 'POST') {
        if (!temModeloVoz()) return erro(409, 'Baixe as vozes primeiro.');
        if (ocupada(id)) return erro(409, 'Essa narração ainda está sendo gerada.');
        const f = fala.falas.find((x) => x.n === +m[3]); if (!f) return erro(404, 'Frase não encontrada.');
        const txt = String((await corpo()).txt ?? f.txt).replace(/\s+/g, ' ').trim().slice(0, 600);
        if (!/[\p{L}\d]/u.test(txt)) return erro(400, 'Escreva o texto da frase.');
        if (txt === f.txt) f.semente++; else f.txt = txt;
        gravarFala(pasta, fala); gerar(id); return ok();
      }
      return false;
    } catch (e) { if (!res.headersSent) return erro(e.status || 500, e.message); return true; }
  }
  return { rotas, ocupado: () => !!atual || fila.length > 0 || !!baixa, rodandoEm: ocupada, fechar() { matarAjudante(); baixa?.p.kill(); } };
}
