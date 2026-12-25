// =====================================================================================
// VolktraEditor — CRIAR IMAGEM COM IA (menu Thumbnail, "✨ Criar com IA"; tela: interface\publico\thumb-ia.js)
// Quem desenha é a IA do próprio usuário, pela CONTA dele (interface\ias.mjs, modo 'imagem'), sem API paga:
//   Antigravity (ferramenta generate_image; plano grátis serve) e Codex (ferramenta image_gen; precisa de plano pago do ChatGPT).
//   Claude Code: não tem gerador de imagem, mas DESENHA POR CÓDIGO: escreve imagem.html (three.js, SVG, Canvas), o motor\desenhar-imagem.mjs
//   transforma em PNG, ele olha e corrige (até 3 rodadas). O código fica em <nome>-fonte\: é dele que sai o "Mudar só um detalhe".
//   Gemini CLI não cria imagem.
//   GET    /api/imagem-ia/ias          IAs que criam imagem: { id, nome, instalado, conectado, aviso }
//   GET    /api/imagem-ia/lista        imagens já criadas (as mais novas primeiro)
//   POST   /api/imagem-ia              { pedido, formato: 16x9|9x16, ia, apoios: [{ nome, dados: dataURL }], base? } → NDJSON (etapa / fim / erro)
//   GET    /api/imagem-ia/arq/<nome>   a imagem
//   DELETE /api/imagem-ia/arq/<nome>   manda para a Lixeira
// A IA roda numa pasta temporária só com as imagens de apoio, sem poder rodar comandos. Ela grava a imagem na pasta DELA
// (~\.gemini\antigravity-cli\brain ou ~\.codex\generated_images); o programa copia para projetos\thumbs\ia\ (+ .json com o pedido).
// =====================================================================================
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { adaptador, conferirIA, escolha, modelosDe, pararIA, rodarIA, traduzirErroIA } from './ias.mjs';

const MAX_APOIOS = 4, MAX_ESPERA = 6 * 60_000, MAX_ESPERA_CODIGO = 15 * 60_000;
const DESENHISTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'motor', 'desenhar-imagem.mjs');
const DESENHAM = {
  claude: { codigo: true, faz: '3D, ilustração e arte gráfica',
    aviso: 'Desenha por código: ótimo para 3D, ilustração e objetos, com a sua logo intacta. Não faz foto realista de pessoa. Leva de 2 a 5 minutos e gasta a cota da sua conta Claude.' },
  antigravity: { faz: 'foto e ilustração', raiz: () => path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain'), ferramenta: 'generate_image',
    aviso: 'Usa a cota semanal da sua conta Google (no plano grátis, perto de 4% por imagem).' },
  codex: { faz: 'foto e ilustração', raiz: () => path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'generated_images'), ferramenta: 'image_gen',
    aviso: 'Precisa de plano pago do ChatGPT e gasta o limite dele. Se você entrou com chave da API, a OpenAI cobra por imagem.' },
};
const FORMATOS = { '16x9': '16:9, horizontal (thumbnail do YouTube)', '9x16': '9:16, vertical (capa de Reels/TikTok)' };

/** tipo de verdade do arquivo, pelos primeiros bytes (o nome pode mentir) */
export function tipoDaImagem(b) {
  if (b?.length > 12) {
    if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return '.png';
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  }
  return null;
}

export function montarPrompt({ ferramenta, pedido, formato, apoios = [], base = null }) {
  return [
    `Crie UMA imagem com a sua ferramenta de gerar imagem (${ferramenta}). Não escreva código, não rode comandos de terminal e não use chave de API: se a ferramenta não estiver disponível, diga isso e pare.`,
    '',
    base ? `IMAGEM DE PARTIDA: ${base}\nFaça nela SÓ a mudança pedida abaixo; o resto (pessoas, cenário, enquadramento, cores) continua igual.` : '',
    apoios.length ? `IMAGENS DE APOIO (entregue à ferramenta como referência; o pedido diz o que fazer com elas):\n${apoios.map((a, i) => `${i + 1}. ${a}`).join('\n')}` : '',
    '',
    `PEDIDO DO USUÁRIO: «${pedido}»`,
    '',
    `Proporção: ${FORMATOS[formato]}.`,
    'É a imagem de uma thumbnail: assunto principal grande e nítido, contraste forte, fácil de entender em tamanho pequeno, com um espaço livre para o título.',
    'NÃO escreva texto, letras, números nem marca-d\'água na imagem (o título é posto depois, no editor), a não ser que o pedido peça um texto ou uma imagem de apoio já tenha.',
    'Se o pedido não disser o estilo, use foto realista com luz de cinema.',
    '',
    'No fim responda só com o caminho completo do arquivo gerado. Se não puder criar a imagem, responda em português, numa frase, o motivo.',
  ].filter((l, i, t) => l || t[i - 1]).join('\n');
}

/** pedido para quem desenha por código (Claude): escreve a página, roda o desenhista, olha e corrige */
export function montarPromptCodigo({ pedido, formato, apoios = [], base = null, fonte = false }) {
  const [w, h] = formato === '9x16' ? [1080, 1920] : [1920, 1080];
  return [
    'Crie a imagem de uma THUMBNAIL desenhando por código. Trabalhe só nesta pasta.',
    fonte ? '1. O imagem.html desta pasta é o código da imagem atual. Leia e mude nele SÓ o que o pedido manda; o resto (assunto, enquadramento, cores, luz) continua igual.'
      : `1. Escreva imagem.html: uma página que ocupa exatamente ${w}x${h} px (body sem margem e sem rolagem).`,
    '   Escolha a técnica que der o resultado mais bonito: three.js com luz, sombra e materiais PBR para objetos e cenários; SVG ou Canvas bem trabalhado para personagem, ilustração e gráfico.',
    '   Disponível (não há internet): three.js r170 em /three/build/three.module.js (importmap: "three" e "three/addons/" → /three/examples/jsm/) e os arquivos desta pasta. Imagem parada: um quadro só. Faça window.PRONTO = true quando a cena estiver desenhada.',
    '2. Rode exatamente este comando, sozinho (é o único permitido):  node desenhar.mjs   → gera imagem.png e mostra os erros da página.',
    '3. OLHE a imagem.png com a ferramenta Read e critique como diretor de arte (composição, proporção, luz, acabamento, algo cortado). Corrija com Edit e rode de novo: no máximo 3 rodadas.',
    '',
    base && !fonte ? `IMAGEM DE PARTIDA: ${base}. Olhe com Read, use o arquivo como fundo da página e faça SÓ a mudança pedida por cima dela.` : '',
    apoios.length ? `IMAGENS DE APOIO (olhe antes com Read; quando o pedido quiser uma delas na cena, use o próprio arquivo dentro da página): ${apoios.map((a, i) => `${i + 1} = ${a}`).join(', ')}` : '',
    '',
    `PEDIDO DO USUÁRIO: «${pedido}»`,
    '',
    'Assunto principal grande e nítido, contraste forte, fácil de entender em tamanho pequeno, com um espaço livre para o título.',
    'NÃO escreva texto, letras nem números na imagem (o título é posto depois, no editor), a não ser que o pedido peça ou a imagem de apoio já tenha.',
    'No fim responda só: PRONTO. Se não puder fazer, responda em português, numa frase, o motivo.',
  ].filter((l, i, t) => l || t[i - 1]).join('\n');
}

/** a imagem que a IA gravou: o caminho que ela informou ou, sem ele, a mais nova da pasta dessa conversa. Só vale dentro da pasta da IA. */
export function acharImagem({ raiz, texto = '', caminhos = [], conversa = '', desde = 0 }) {
  let base; try { base = fs.realpathSync(raiz); } catch { return null; }
  const serve = (c) => {
    try {
      const real = fs.realpathSync(c), st = fs.statSync(real);
      const dentro = real.toLowerCase().startsWith(base.toLowerCase() + path.sep);
      return dentro && st.isFile() && st.size > 1000 && st.mtimeMs >= desde - 2000 && !/[\\/]\.user_uploaded[\\/]/.test(real) ? { arq: real, em: st.mtimeMs } : null;
    } catch { return null; }
  };
  const noTexto = String(texto).replace(/file:\/\/\/(?=[A-Za-z]:)/gi, "").match(/(?:[A-Za-z]:[\\/]|\/)[^\n"'<>|*?`]+?\.(?:png|jpe?g|webp)/gi) || [];
  for (const c of [...caminhos, ...noTexto.reverse()]) { let d = c; try { d = decodeURIComponent(c); } catch {} const ok = serve(d) || serve(c); if (ok) return ok.arq; }
  if (!/^[\w-]{8,}$/.test(conversa)) return null;
  let nomes = []; try { nomes = fs.readdirSync(path.join(base, conversa)); } catch {}
  return nomes.filter((n) => /\.(png|jpe?g|webp)$/i.test(n)).map((n) => serve(path.join(base, conversa, n))).filter(Boolean).sort((a, b) => b.em - a.em)[0]?.arq || null;
}

export function criarImagemIA({ PROJETOS, slug, enviarArquivo, paraLixeira, log = () => {} }) {
  const PASTA = path.join(PROJETOS, 'thumbs', 'ia');
  const daPasta = (nome) => { const n = decodeURIComponent(nome); return /^[a-z0-9-]+\.(png|jpg|webp)$/.test(n) ? path.join(PASTA, n) : null; };
  const ficha = (arq) => arq.replace(/\.\w+$/, '.json'), fonteDe = (arq) => arq.replace(/\.\w+$/, '-fonte');
  let rodando = null;

  function listar() {
    let nomes = []; try { nomes = fs.readdirSync(PASTA); } catch {}
    return nomes.filter((n) => /^[a-z0-9-]+\.(png|jpg|webp)$/.test(n)).map((nome) => {
      let f = {}; try { f = JSON.parse(fs.readFileSync(ficha(path.join(PASTA, nome)), 'utf8')); } catch {}
      let em = 0; try { em = fs.statSync(path.join(PASTA, nome)).mtimeMs; } catch {}
      return { nome, url: `/api/imagem-ia/arq/${nome}`, pedido: f.pedido || '', formato: f.formato || '', em };
    }).sort((a, b) => b.em - a.em).slice(0, 60);
  }

  async function criar(d, aoEvento, aoCancelar) {
    const pedido = String(d.pedido || '').trim().slice(0, 3000);
    if (!pedido) throw new Error('Descreva a imagem que você quer.');
    const ia = Object.hasOwn(DESENHAM, String(d.ia)) ? String(d.ia) : null;
    if (!ia) throw new Error('Escolha uma IA que cria imagens (Claude Code, Antigravity ou Codex).');
    if (rodando) throw new Error('Já estou criando uma imagem. Espere terminar.');
    const A = adaptador(ia), D = DESENHAM[ia], formato = FORMATOS[d.formato] ? d.formato : '16x9';
    const trava = rodando = {};
    let pasta = null, proc = null, cancelado = false, limite = null;
    aoCancelar(() => { cancelado = true; if (proc) pararIA(proc); });
    try {
      pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'volktra-imagem-'));
      const de = d.base ? daPasta(String(d.base)) : null;
      if (d.base && (!de || !fs.existsSync(de))) throw new Error('A imagem de partida não existe mais. Desmarque "Mudar só um detalhe".');
      // desenhada por código e quem muda também desenha assim: continua do código (e dos apoios dele), não da imagem
      const fonte = !!(D.codigo && de && fs.existsSync(path.join(fonteDe(de), 'imagem.html')));
      if (fonte) await fsp.cp(fonteDe(de), pasta, { recursive: true });
      const apoios = [];
      for (const [i, a] of (Array.isArray(d.apoios) ? d.apoios : []).slice(0, MAX_APOIOS).entries()) {
        const b = Buffer.from(String(a?.dados || '').replace(/^data:[^,]*,/, ''), 'base64'), ext = tipoDaImagem(b);
        if (!ext) throw new Error(`Não consegui ler a imagem de apoio ${i + 1}.`);
        let n = i + 1; while (fs.readdirSync(pasta).some((x) => x.startsWith(`apoio-${n}.`))) n++; // a fonte já traz os apoios dela
        const nome = `apoio-${n}${ext}`; await fsp.writeFile(path.join(pasta, nome), b); apoios.push(nome);
      }
      let base = null;
      if (de && !fonte) {
        base = 'partida' + path.extname(de); await fsp.copyFile(de, path.join(pasta, base));
      }
      const cheio = (n) => path.join(pasta, n).split(path.sep).join('/');
      const imagens = [...(base ? [base] : []), ...apoios];
      if (D.codigo) await fsp.writeFile(path.join(pasta, 'desenhar.mjs'), `process.argv.push('--formato', '${formato}');\nawait import(${JSON.stringify(pathToFileURL(DESENHISTA).href)});\n`);
      // Antigravity: só lê e escreve nesta pasta temporária e não roda comandos (o ias.mjs passa este arquivo no --settings)
      const aqui = pasta.split(path.sep).join('/');
      if (!D.codigo) await fsp.writeFile(path.join(pasta, 'permissoes.json'), JSON.stringify({ permissions: { allow: [`read_file(${aqui})`, `write_file(${aqui})`], deny: ['command(*)'] } }));
      aoEvento({ tipo: 'etapa', txt: `Chamando o ${A.nome}...` });
      const inicio = Date.now(), caminhos = [];
      let conversa = '', demorou = false;
      if (cancelado) throw new Error('Cancelado.');
      // o modelo que conversa só repassa o pedido: usa o mais econômico (quem desenha é outro modelo, da própria ferramenta)
      const g = escolha(), minha = g.ia === ia, leve = (!D.codigo && Object.keys(modelosDe(ia)).find((m) => /-low$/.test(m))) || '';
      let rodada = 0;
      const r0 = rodarIA({ ia, modo: 'imagem', cwd: pasta, modelo: leve || (minha && g.modelo) || (D.codigo ? 'opus' : ''), esforco: D.codigo && minha ? g.esforco : '', imagens,
        prompt: D.codigo ? montarPromptCodigo({ pedido, formato, apoios, base, fonte }) : montarPrompt({ ferramenta: D.ferramenta, pedido, formato, apoios: apoios.map(cheio), base: base && cheio(base) }),
        aoEvento(ev) {
          if (ev.tipo === 'init') { if (ev.conversa) conversa = ev.conversa; aoEvento({ tipo: 'etapa', txt: `${A.nome} conectado. ${D.codigo ? 'Montando a cena (costuma levar uns 5 min)...' : 'Desenhando (costuma levar de 40 s a 2 min)...'}` }); }
          if (D.codigo && ev.tipo === 'ferramenta') {
            if (ev.nome === 'Bash' && /desenhar\.mjs/.test(ev.input?.command || '')) aoEvento({ tipo: 'etapa', txt: `Desenhando a versão ${++rodada}...` });
            else if (ev.nome === 'Read' && /imagem\.png$/.test(ev.input?.file_path || '')) aoEvento({ tipo: 'etapa', txt: `Olhando a versão ${rodada} para corrigir...` });
          }
          if (ev.tipo === 'arquivo') caminhos.push(ev.caminho);
        } });
      proc = r0.proc;
      limite = setTimeout(() => { demorou = true; pararIA(proc); }, D.codigo ? MAX_ESPERA_CODIGO : MAX_ESPERA);
      const r = await r0.fim;
      if (cancelado) throw new Error('Cancelado.');
      const achada = D.codigo ? [path.join(pasta, 'imagem.png')].find((c) => fs.existsSync(c)) : acharImagem({ raiz: D.raiz(), texto: r.texto, caminhos, conversa, desde: inicio });
      if (!achada) {
        if (demorou) throw new Error(`O ${A.curto} demorou demais para desenhar. Tente de novo.`);
        const t = [r.stderr, ...r.erros].filter(Boolean).join('\n');
        if (!r.ok) throw new Error(traduzirErroIA(ia, t || r.texto) || `O ${A.curto} parou sem criar a imagem (código ${r.codigo}).`);
        throw new Error(`O ${A.curto} não criou a imagem.${r.texto ? ` Ele respondeu: ${r.texto.slice(0, 400)}` : ' Tente de novo ou mude o pedido.'}`);
      }
      const dados = await fsp.readFile(achada), ext = tipoDaImagem(dados);
      if (!ext) throw new Error('A IA devolveu um arquivo que não é imagem. Tente de novo.');
      await fsp.mkdir(PASTA, { recursive: true });
      const nome = `${(slug(pedido) || 'imagem').slice(0, 40).replace(/-+$/, '')}-${Date.now().toString(36)}${ext}`, destino = path.join(PASTA, nome);
      await fsp.writeFile(destino, dados);
      if (D.codigo) await fsp.cp(pasta, fonteDe(destino), { recursive: true, filter: (f) => !['desenhar.mjs', 'imagem.png'].includes(path.basename(f)) });
      await fsp.writeFile(ficha(destino), JSON.stringify({ pedido, formato, ia, apoios: apoios.length, base: d.base || null, criadaEm: new Date().toISOString() }, null, 1), 'utf8');
      log(`Imagem criada com IA (${A.nome}, ${Math.round((Date.now() - inicio) / 1000)} s): projetos\\thumbs\\ia\\${nome}`);
      return { nome, url: `/api/imagem-ia/arq/${nome}`, pedido, formato };
    } finally {
      clearTimeout(limite);
      if (rodando === trava) rodando = null;
      if (pasta) await fsp.rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    }
  }

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (rota !== '/api/imagem-ia' && !rota.startsWith('/api/imagem-ia/')) return false;
    if (rota === '/api/imagem-ia/ias' && req.method === 'GET') {
      const ias = await Promise.all(Object.keys(DESENHAM).map(async (id) => {
        const c = await conferirIA(id); return { id, nome: adaptador(id).nome, instalado: c.instalado, conectado: c.conectado === true, faz: DESENHAM[id].faz, aviso: DESENHAM[id].aviso };
      }));
      json(res, 200, { ias, escolhida: escolha().ia }); return true;
    }
    if (rota === '/api/imagem-ia/lista' && req.method === 'GET') { json(res, 200, listar()); return true; }
    const m = rota.match(/^\/api\/imagem-ia\/arq\/([^/]+)$/);
    if (m && (req.method === 'GET' || req.method === 'DELETE')) {
      let arq = null; try { arq = daPasta(m[1]); } catch {}
      if (!arq || !fs.existsSync(arq)) { json(res, 404, { erro: 'Essa imagem não existe mais.' }); return true; }
      if (req.method === 'GET') { await enviarArquivo(req, res, arq); return true; }
      try { await paraLixeira([arq, ficha(arq), fonteDe(arq)].filter((c) => fs.existsSync(c))); json(res, 200, { ok: true }); } catch (e) { json(res, 409, { erro: e.message }); }
      return true;
    }
    if (rota === '/api/imagem-ia' && req.method === 'POST') {
      let d; try { d = JSON.parse(await lerCorpo(req, 40_000_000)); } catch { json(res, 400, { erro: 'Imagens de apoio grandes demais. Use menos imagens.' }); return true; }
      let matar = null, respondeu = false;
      res.on('close', () => { if (!respondeu) matar?.(); }); // cancelou ou fechou a tela = para a IA
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
      const enviar = (ev) => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(ev) + '\n'); };
      try { const imagem = await criar(d, enviar, (f) => { matar = f; }); respondeu = true; enviar({ tipo: 'fim', imagem }); }
      catch (e) { respondeu = true; enviar({ tipo: 'erro', erro: e.message }); }
      res.end(); return true;
    }
    return false;
  }
  return { rotas };
}
