// VolktraEditor — tela "Atualizações" (rotas /api/atualizacao/*). O trabalho pesado fica no motor\atualizar.mjs.
//
// Fluxo: conferir no GitHub (1x por dia sozinho, ou no botão; ver motor\atualizar.mjs) ou escolher o .zip → "preparar" (extrai e confere, nada muda)
// → "Atualizar agora": o servidor chama a oficina (motor\oficina.mjs --fazer atualizar) e FECHA; ela mostra as etapas na mesma
// janela, aplica, instala as bibliotecas se mudaram e abre o programa de novo.
// Arquivos que este computador tinha mudado (estilos criados pelo usuário) → projetos\atualizacao-<id>\ e o botão
// "Trazer minhas mudanças de volta" chama o Claude (mesmo motor do "Editar agora", prefixo atualizacao-).
import fs from 'node:fs';
import path from 'node:path';
import * as AT from '../motor/atualizar.mjs';
import { criarEditor } from './edicao-claude.mjs';
import { nomeIA } from './ias.mjs';
import { chamarOficina } from './saude.mjs';

const UM_DIA = 24 * 3600_000;

export function promptMescla(RAIZ, versao) { // versao = id da pasta (versão ou versão-commit)
  const pasta = `projetos\\atualizacao-${versao}`;
  let p = {}; try { p = JSON.parse(fs.readFileSync(path.join(RAIZ, 'projetos', `atualizacao-${versao}`, 'pedido.json'), 'utf8')); } catch {}
  const lista = (p.conflitos || []).map((r) => {
    const w = r.split('/').join('\\');
    const temOriginal = fs.existsSync(path.join(RAIZ, 'projetos', `atualizacao-${versao}`, 'original', ...r.split('/')));
    return `- ${w}  (seu: ${pasta}\\seu\\${w}${temOriginal ? ` · original: ${pasta}\\original\\${w}` : ' · sem original'})`;
  });
  return [
    'Você está rodando SOZINHO, chamado pela tela "Atualizações" do VolktraEditor. Não há ninguém para responder: nunca pergunte nada,',
    'decida da melhor forma e anote as dúvidas. Antes de cada etapa, escreva UMA frase curta em português dizendo o que vai fazer;',
    'a descrição de cada comando também em português, curta. Para comandos use só "node".',
    '',
    `O VolktraEditor foi atualizado da versão ${p.de} para a ${p.para}. Os arquivos abaixo tinham mudanças feitas NESTE computador`,
    '(quase sempre estilos de vídeo criados ou ajustados pelo usuário com o Claude, nos menus "Importar biblioteca" e "Estilos de vídeo").',
    'A versão nova já está no lugar de cada arquivo; a versão deste computador ficou guardada em "seu"; "original" (quando existe) é como',
    'o arquivo veio na versão antiga, sem as mudanças deste computador.',
    '',
    ...lista,
    '',
    'Para cada arquivo:',
    '1. Descubra o que foi acrescentado ou mudado neste computador: compare "seu" com "original". Sem "original", compare "seu" com o',
    '   arquivo novo e use bom senso: o que fala de estilos/coisas do usuário (ids de estilos que existem em projetos\\estilo-*, exemplos\\animado-*,',
    '   interface\\publico\\estilos\\*.jpg) é do usuário; o resto é o programa que mudou na versão nova.',
    '2. Traga para o arquivo NOVO só essas mudanças do usuário, sem desfazer nada da versão nova. Se a versão nova já tiver algo igual, não duplique.',
    '3. Não mexa em outros arquivos do programa (os arquivos dos estilos do usuário fora da lista continuam onde estavam).',
    'Depois: rode "node --check" em cada .mjs/.js que mudou e "node motor\\visuais.mjs" (lista os estilos: os do usuário têm que aparecer).',
    `No fim escreva ${pasta}\\mesclado.md (curto: o que voltou, arquivo por arquivo, e o que não deu e por quê).`,
    'A última mensagem é o que o usuário lê: resumo curto em português, sem jargão.',
  ].join('\n');
}

export function criarAtualizacoes({ RAIZ, lerCorpo, json, sessaoOk, trabalhoRodando, log = console.log }) {
  const mescla = criarEditor(RAIZ, path.join(RAIZ, 'projetos'), {
    prefixo: 'atualizacao-', saida: 'mesclado.md', textoPronto: 'Suas mudanças voltaram!',
    prompt: (id) => promptMescla(RAIZ, id),
  });
  let baixando = null; // { baixado, total, erro }
  let verificando = null;

  async function verificar() {
    if (!verificando) verificando = AT.verificarOnline().finally(() => { verificando = null; });
    return verificando;
  }
  // confere sozinho 1x por dia (15 s depois de abrir; sem internet não incomoda)
  setTimeout(() => {
    const v = AT.ultimaVerificacao();
    if (!v || Date.now() - Date.parse(v.conferidoEm) > UM_DIA) verificar().catch((e) => log(`[atualização] ${e.message}`));
  }, 15_000).unref?.();

  function estado() {
    const instalada = AT.versaoDe(RAIZ);
    let online = AT.ultimaVerificacao();
    if (online) online = { ...online, disponivel: AT.aindaDisponivel(online, RAIZ) };
    const ultima = AT.ultima();
    const versaoMescla = ultima?.pastaMescla && ultima.para === instalada ? (ultima.idMescla || ultima.para) : null;
    const ed = versaoMescla ? mescla.estado(versaoMescla) : null;
    const relatorio = versaoMescla ? (() => { try { return fs.readFileSync(path.join(RAIZ, ultima.pastaMescla, 'mesclado.md'), 'utf8'); } catch { return null; } })() : null;
    return { instalada, voltar: AT.podeVoltar(RAIZ), online, preparada: AT.preparada(), baixando, ultima, mescla: versaoMescla ? { versao: versaoMescla, estado: ed, relatorio } : null };
  }

  async function tratar(req, res, url) {
    const rota = url.pathname;
    if (!rota.startsWith('/api/atualizacao')) return false;
    if (req.method !== 'GET' && !sessaoOk(req)) { json(res, 403, { erro: 'Acesso negado.' }); return true; }
    try {
      if (rota === '/api/atualizacao' && req.method === 'GET') { json(res, 200, estado()); return true; }

      if (rota === '/api/atualizacao/verificar' && req.method === 'POST') {
        try { await verificar(); } catch (e) { json(res, 200, { ...estado(), erro: e.message }); return true; }
        json(res, 200, estado()); return true;
      }

      // baixa da internet e prepara (andamento pelo GET)
      if (rota === '/api/atualizacao/baixar' && req.method === 'POST') {
        const v = AT.ultimaVerificacao();
        if (!AT.aindaDisponivel(v, RAIZ)) { json(res, 400, { erro: 'Não há versão nova para baixar. Confira de novo.' }); return true; }
        if (baixando && !baixando.erro && !baixando.fim) { json(res, 200, estado()); return true; }
        baixando = { baixado: 0, total: v.tamanho || 0 };
        AT.baixarEPreparar(v, (p) => Object.assign(baixando, p))
          .then(() => { baixando = null; })
          .catch((e) => { baixando = { ...baixando, erro: e.message }; log(`[atualização] ${e.message}`); });
        json(res, 200, estado()); return true;
      }

      // .zip escolhido pelo usuário na tela (corpo = arquivo)
      if (rota === '/api/atualizacao/zip' && req.method === 'PUT') {
        const corpo = Buffer.from(await lerCorpo(req, 600_000_000, true));
        fs.mkdirSync(AT.PASTA_ATU, { recursive: true });
        const temp = path.join(AT.PASTA_ATU, 'escolhido.zip');
        fs.writeFileSync(temp, corpo);
        try { AT.preparar({ zip: temp, origem: 'arquivo' }); }
        catch (e) { json(res, 400, { erro: e.message }); return true; }
        finally { fs.rmSync(temp, { force: true }); }
        json(res, 200, estado()); return true;
      }

      if (rota === '/api/atualizacao/descartar' && req.method === 'POST') { AT.descartar(); json(res, 200, estado()); return true; }

      // aplicar: precisa fechar o programa. Abre a janela do atualizador (visível, com o andamento) e fecha este servidor.
      if (rota === '/api/atualizacao/aplicar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
        if (d.confirmado !== true) { json(res, 400, { erro: 'Confirme a atualização.' }); return true; }
        const ocupado = trabalhoRodando() || (mescla.ocupado() ? `o ${nomeIA()} está trazendo suas mudanças de volta` : null);
        if (ocupado) { json(res, 409, { erro: `Agora não dá: ${ocupado}. Espere terminar e tente de novo.` }); return true; }
        AT.marcarParaAplicar();
        log('Atualização confirmada: fechando para aplicar.');
        json(res, 200, { ok: true });
        chamarOficina(RAIZ, 'atualizar');
        return true;
      }

      // voltar para a versão de antes da última atualização (rota própria: servidor antigo responde 404)
      if (rota === '/api/atualizacao/voltar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
        if (d.confirmado !== true) { json(res, 400, { erro: 'Confirme a volta.' }); return true; }
        if (!AT.podeVoltar(RAIZ)) { json(res, 400, { erro: 'Não dá para voltar: a cópia da versão anterior não está mais neste computador.' }); return true; }
        const ocupado = trabalhoRodando() || (mescla.ocupado() ? `o ${nomeIA()} está trazendo suas mudanças de volta` : null);
        if (ocupado) { json(res, 409, { erro: `Agora não dá: ${ocupado}. Espere terminar e tente de novo.` }); return true; }
        log('Volta de versão confirmada: fechando.');
        json(res, 200, { ok: true });
        chamarOficina(RAIZ, 'voltar');
        return true;
      }

      // Claude traz de volta as mudanças deste computador (estilos do usuário) para os arquivos novos
      if (rota === '/api/atualizacao/mesclar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
        const u = AT.ultima();
        if (!u?.pastaMescla) { json(res, 400, { erro: 'Não há mudanças para trazer de volta.' }); return true; }
        try { mescla.iniciar(u.idMescla || u.para, '', String(d.modelo || '')); } catch (e) { json(res, 400, { erro: e.message }); return true; }
        json(res, 200, estado()); return true;
      }
      if (rota === '/api/atualizacao/mesclar/cancelar' && req.method === 'POST') {
        const u = AT.ultima(); if (u?.para) mescla.cancelar(u.idMescla || u.para);
        json(res, 200, estado()); return true;
      }
      json(res, 404, { erro: 'Rota não encontrada.' }); return true;
    } catch (e) {
      json(res, 500, { erro: e.message }); return true;
    }
  }

  return { tratar, ocupado: () => mescla.ocupado() || !!(baixando && !baixando.erro) };
}
