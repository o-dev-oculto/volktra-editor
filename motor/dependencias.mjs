// =====================================================================================
// VolktraEditor — onde ficam as bibliotecas (serve para todos os scripts do motor)
// Tudo vem do node_modules da pasta principal (instalado pelo "Instalar VolktraEditor.bat").
// Nenhum script deve apontar para caminhos fixos de disco (E:\...): o VolktraEditor roda em qualquer pasta.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// modelos do Whisper (baixados 1x pelo instalador ou no primeiro uso)
export const PASTA_MODELOS_VOZ = process.env.VOLKTRA_MODELOS_VOZ || path.join(RAIZ, 'modelos-voz'); // a variável é só dos testes automáticos
// todos os vídeos (video-*) e narrações (voz-*) ficam juntos em projetos\
export const PROJETOS = path.join(RAIZ, 'projetos');

// Claude Code: o instalador oficial põe o claude.exe em %USERPROFILE%\.local\bin, mas às vezes não acrescenta essa pasta
// ao PATH ("claude não é reconhecido como comando"). Se o arquivo existe e a pasta não está no PATH, entra aqui
// (vale para este processo e para tudo que ele chamar: "Editar agora", roteiro, instalador). O conserto de vez fica no instalar.mjs.
export const PASTA_CLAUDE = process.env.USERPROFILE ? path.join(process.env.USERPROFILE, '.local', 'bin') : null;
if (process.platform === 'win32' && PASTA_CLAUDE && fs.existsSync(path.join(PASTA_CLAUDE, 'claude.exe'))) {
  const partes = (process.env.PATH || '').split(';').map((p) => path.resolve(p.trim() || '.').toLowerCase());
  if (!partes.includes(path.resolve(PASTA_CLAUDE).toLowerCase())) process.env.PATH = `${process.env.PATH || ''};${PASTA_CLAUDE}`;
}

// --pasta video-NOME (ou projetos\video-NOME, ou caminho completo) → caminho da pasta.
// Procura primeiro em projetos\; se não achar, usa a partir da pasta principal (ex.: interface\amostras-trabalho).
export function resolverPasta(nome = '.') {
  // normalizado: "C:/x/y" vira "C:\x\y" (quem compara caminhos com path.sep, ex.: as imagens do animado.mjs, precisa do mesmo jeito)
  if (path.isAbsolute(nome)) return path.resolve(nome);
  const emProjetos = path.resolve(PROJETOS, nome);
  const daRaiz = path.resolve(RAIZ, nome);
  if (fs.existsSync(emProjetos)) return emProjetos;
  if (fs.existsSync(daRaiz)) return daRaiz;
  // pasta nova (ainda não existe): video-*/voz-* nascem em projetos\
  return /^(video|voz)-/i.test(path.basename(nome)) && !nome.includes(path.sep) && !nome.includes('/') ? emProjetos : daRaiz;
}

/** nome de pasta que ainda não existe: base, base-2, base-3… O número entra DENTRO do limite de letras: se passasse, o slug
 *  cortava o "-2" fora, o nome nunca ficava livre e o programa travava procurando. existe(id) → true se já tem. */
export function idLivre(base, existe, max = 60) {
  let id = base;
  for (let n = 2; existe(id); n++) { const fim = `-${n}`; id = base.slice(0, max - fim.length).replace(/-+$/, '') + fim; }
  return id;
}

/** largura e altura do vídeo como ele APARECE, pelo texto do "ffmpeg -i" → [w, h] ou null. Celular em pé grava "deitado" com
 *  uma marca de rotação: o ffmpeg mostra o tamanho deitado, mas já entrega os quadros em pé. */
export function tamanhoVisto(info) {
  const r = String(info).match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
  if (!r) return null;
  const girado = /rotate\s*:\s*(90|270|-90)/.test(info) || /rotation of -?(90|270)/.test(info);
  return girado ? [+r[2], +r[1]] : [+r[1], +r[2]];
}

const req = createRequire(path.join(RAIZ, 'package.json'));
const INSTALAR = 'No programa, abra "Saúde do programa" e clique em "Consertar o VolktraEditor" (ou rode o "Instalar VolktraEditor.bat").';
// nos scripts de terminal: mostra a mensagem sem a "sujeira" do erro e fecha
const sair = (e) => { console.error(`\n${e.message}\n`); process.exit(1); };

function carregar(nome) {
  try { return req(nome); } catch (e) {
    if (e.code === 'MODULE_NOT_FOUND') throw new Error(`Falta a biblioteca "${nome}". ${INSTALAR}`);
    throw e;
  }
}

// caminho do ffmpeg.exe (ffmpeg-static) — dá erro claro se não estiver instalado
export function ffmpeg() {
  const p = carregar('ffmpeg-static');
  if (!p || !fs.existsSync(p)) throw new Error(`O ffmpeg não foi baixado. ${INSTALAR}`);
  return p;
}
export function exigirFfmpeg() { try { return ffmpeg(); } catch (e) { sair(e); } }
export function playwright() { try { return carregar('playwright'); } catch (e) { sair(e); } }

// @huggingface/transformers (Whisper local), já apontando para a pasta de modelos
export async function transformers() {
  let arq;
  try { arq = req.resolve('@huggingface/transformers'); } catch { sair(new Error(`Falta a biblioteca "@huggingface/transformers". ${INSTALAR}`)); }
  // o pacote expõe a versão Node em dist/transformers.node.mjs
  const mjs = path.join(arq.slice(0, arq.lastIndexOf(`${path.sep}dist${path.sep}`)), 'dist', 'transformers.node.mjs');
  const mod = await import(pathToFileURL(fs.existsSync(mjs) ? mjs : arq).href);
  const tr = mod.env ? mod : mod.default;
  tr.env.cacheDir = PASTA_MODELOS_VOZ;
  return tr;
}

// Modelo baixado pela metade (internet caiu, janela fechada no meio, antivírus) fica salvo QUEBRADO em modelos-voz\ e o
// transformers reaproveita o arquivo para sempre ("Protobuf parsing failed", "No graph", JSON cortado): rodar de novo não
// adiantava. Aqui, erro de arquivo estragado → apaga a pasta desse modelo e baixa de novo (1 vez).
export const ERRO_MODELO_QUEBRADO = /protobuf|no graph|does not have a graph|unexpected end of json|unexpected token|is not valid json|invalid model|corrupt/i;
export function apagarModelo(modelo) {
  const pasta = path.join(PASTA_MODELOS_VOZ, ...String(modelo).split('/'));
  if (pasta.startsWith(PASTA_MODELOS_VOZ + path.sep)) fs.rmSync(pasta, { recursive: true, force: true });
}
export async function comModeloSaudavel(modelo, carregar, avisar = (t) => console.log(t), baixar = null) {
  try { return await carregar(); } catch (e) {
    if (!ERRO_MODELO_QUEBRADO.test(String(e?.message || e))) throw e;
    avisar(`  O modelo ${modelo} estava com arquivo estragado (download interrompido). Apagando e baixando de novo...`);
    apagarModelo(modelo);
    if (baixar) await baixar();
    return await carregar();
  }
}

// Baixa os arquivos de um modelo para modelos-voz\ ANTES do transformers abrir. Motivo: no 1º uso o transformers grava o
// arquivo e já entrega o caminho ao onnxruntime sem esperar terminar de gravar → "system error number 13" (arquivo ainda
// aberto) ou "Protobuf parsing failed" (lido pela metade), e o processo que cai deixa o arquivo cortado para sempre.
// Aqui cada arquivo vai para .parcial, o tamanho é conferido e só então ganha o nome certo (arquivo pela metade nunca fica).
export const ARQUIVOS_WHISPER = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];
// revisao = versão exata no Hugging Face (o padrão é a mais nova); sha256 = { arquivo: assinatura } confere o conteúdo, não só o tamanho;
// reserva = { modelo, revisao } outro endereço com os mesmos arquivos: entra quando o primeiro falha (só com sha256, para nunca vir outra coisa)
export async function baixarModelo(modelo, arquivos, avisar = (t) => console.log(t), aoProgresso = null, { revisao = 'main', sha256 = {}, reserva = null } = {}) { // aoProgresso(bytes deste modelo já baixados)
  let anteriores = 0, vez = 0; const origens = [{ modelo, revisao }, ...(reserva ? [reserva] : [])], tentativas = reserva ? 4 : 3; // o endereço que funcionou continua nos próximos arquivos
  const { Readable, Transform } = await import('node:stream');
  const { pipeline } = await import('node:stream/promises');
  const { createHash } = await import('node:crypto');
  for (const rel of arquivos) {
    const destino = path.join(PASTA_MODELOS_VOZ, ...String(modelo).split('/'), ...rel.split('/'));
    if (fs.existsSync(destino) && fs.statSync(destino).size > 0) { anteriores += fs.statSync(destino).size; continue; }
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    const parcial = `${destino}.${process.pid}.parcial`; // um por processo: o instalador por trás e uma transcrição podem baixar juntos
    let ultimoErro = null;
    for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
      try {
        const de = origens[vez % origens.length], r = await fetch(`https://huggingface.co/${de.modelo}/resolve/${de.revisao}/${rel}`, { headers: { 'User-Agent': 'VolktraEditor' } });
        if (!r.ok || !r.body) throw new Error(`o servidor respondeu ${r.status}`);
        const total = +(r.headers.get('content-length') || 0);
        let feito = 0, proxAviso = 0.25; const soma = createHash('sha256');
        const contar = new Transform({ transform(pedaco, _c, cb) {
          feito += pedaco.length; soma.update(pedaco); aoProgresso?.(anteriores + feito);
          if (total > 20e6 && feito / total >= proxAviso) { avisar(`    ${rel}: ${Math.round(proxAviso * 100)}%`); proxAviso += 0.25; }
          cb(null, pedaco);
        } });
        await pipeline(Readable.fromWeb(r.body), contar, fs.createWriteStream(parcial)); // espera gravar e fechar
        const tam = fs.statSync(parcial).size;
        if (!tam || (total && tam !== total)) throw new Error(`veio incompleto (${tam} de ${total} bytes)`);
        if (sha256[rel] && soma.digest('hex') !== sha256[rel]) throw new Error('veio diferente do original');
        try { fs.renameSync(parcial, destino); } catch (e) {
          // outro processo terminou primeiro (e pode estar com o arquivo aberto): vale o dele, se estiver inteiro
          if (!(fs.existsSync(destino) && fs.statSync(destino).size === tam)) throw e;
          fs.rmSync(parcial, { force: true });
        }
        ultimoErro = null; anteriores += tam;
        break;
      } catch (e) {
        ultimoErro = e;
        fs.rmSync(parcial, { force: true }); vez++;
        if (tentativa < tentativas) { avisar(`    ${rel}: ${e.message}. Tentando de novo...`); await new Promise((ok) => setTimeout(ok, 2000 * tentativa)); }
      }
    }
    if (ultimoErro) throw new Error(`não consegui baixar ${modelo}/${rel} (${ultimoErro.message})`);
  }
}

// Whisper pronto para usar: baixa direito se faltar e, se o arquivo estiver estragado, apaga e baixa de novo
export async function carregarWhisper(modelo, opcoes = {}, avisar) {
  const tr = await transformers();
  const baixar = () => baixarModelo(modelo, ARQUIVOS_WHISPER, avisar);
  await baixar();
  return comModeloSaudavel(modelo, () => tr.pipeline('automatic-speech-recognition', modelo,
    { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, ...opcoes }), avisar, baixar);
}
export const temWhisper = (modelo) => ARQUIVOS_WHISPER.every((rel) =>
  fs.existsSync(path.join(PASTA_MODELOS_VOZ, ...String(modelo).split('/'), ...rel.split('/'))));
