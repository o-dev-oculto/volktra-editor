// =====================================================================================
// VolktraEditor — KIT PREMIUM (pasta premium\ na pasta principal)
//
// O VolktraEditor grátis vem com o MOTOR e os menus, e as bibliotecas vazias: o usuário cria os estilos
// (Importar biblioteca), importa sons e músicas, baixa fontes. O Kit Premium é uma pasta premium\ que já traz
// tudo pronto. O motor carrega o kit sozinho quando a pasta existe; sem ela tudo continua funcionando.
//
//   premium\kit.json            nome e versão do kit (é ele que diz "o kit está instalado")
//   premium\visuais.mjs         estilos de vídeo, paletas e transições (+ ajustes do estilo básico)
//   premium\musicas.mjs         receitas das músicas geradas por código (+ timbres extras)
//   premium\efeitos.mjs         efeitos sonoros e sons de ambiente gerados por código
//   premium\temas.mjs           temas da legenda
//   premium\legenda.mjs         jeitos extras de destacar a palavra falada (palavra gigante, emoji, colorida, tremer)
//   premium\elementos.mjs       elementos por cima do vídeo (inscreva-se, barra de progresso, nome na tela, molduras...)
//   premium\filtros.mjs         filtros de cor do vídeo (cinema, quente, frio, P&B, vintage...)
//   premium\modelos\*.json      modelos de edição por área (podcast, receita, academia...)
//   premium\carrossel\*.json    modelos prontos de carrossel/post e de thumbnail
//   premium\ganchos.json        banco de ganchos e chamadas finais (menu Roteiro)
//   premium\fontes\             fontes do kit (copiadas para fontes\ ao abrir o programa)
//   premium\motor\              código das cenas de motion design e 3D e das transições/fundos dos estilos
//   premium\exemplos\           modelos de exemplo de cada estilo (animado-*)
//   premium\publico\            miniaturas, prévias e amostras que a tela mostra (estilos, transições, músicas, efeitos)
//   premium\docs\               o "como usar" de cada coisa do kit (o Claude lê)
//
// Terminal:
//   node motor\premium.mjs             mostra se o kit está instalado e o que ele traz
//   node motor\premium.mjs --fontes    copia as fontes do kit para fontes\
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pacoteDoEstilo } from './estilos.mjs';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_PREMIUM = path.join(RAIZ, 'premium');

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };

/** { nome, versao } do kit instalado, ou null */
// VOLKTRA_SEM_PREMIUM=1 faz o programa agir como a versão grátis (para testar sem o kit)
export const infoKit = () => (process.env.VOLKTRA_SEM_PREMIUM ? null : lerJson(path.join(PASTA_PREMIUM, 'kit.json')));
export const temPremium = () => !!infoKit();
// Estilos, transições, músicas, efeitos e temas do kit são lidos UMA vez, quando o programa abre. Kit instalado (ou trocado por outra
// versão) com o programa aberto só entra nos menus depois de reabrir: a tela avisa e oferece o botão.
const versaoKit = (k) => (k ? String(k.versao || 'sem versão') : null);
const KIT_AO_ABRIR = versaoKit(infoKit());
export const faltaReabrir = () => { const v = versaoKit(infoKit()); return !!v && v !== KIT_AO_ABRIR; };

/** importa premium\<nome> (ex.: "musicas.mjs"); sem o kit (ou com erro) devolve null e o motor segue sem ele */
const cacheMod = new Map();
export async function carregarPremium(nome) {
  if (cacheMod.has(nome)) return cacheMod.get(nome);
  const f = path.join(PASTA_PREMIUM, nome);
  let mod = null;
  if (temPremium() && fs.existsSync(f)) {
    try { mod = await import(pathToFileURL(f).href); }
    catch (e) { console.log(`Aviso: não consegui carregar o Kit Premium (${nome}): ${e.message}`); }
  }
  cacheMod.set(nome, mod);
  return mod;
}

/** caminho de um arquivo que pode estar no programa ou no kit (o do programa vale primeiro) */
export function arquivoComKit(relProg, relKit = relProg) {
  const a = path.join(RAIZ, relProg);
  if (fs.existsSync(a)) return a;
  const b = path.join(PASTA_PREMIUM, relKit);
  return fs.existsSync(b) ? b : a;
}

/** pasta de um modelo de exemplos\ (ex.: "animado-quiz"): exemplos\<nome> ou premium\exemplos\<nome> */
export function pastaExemplo(nome) {
  const a = path.join(RAIZ, 'exemplos', nome), b = path.join(PASTA_PREMIUM, 'exemplos', nome);
  if (fs.existsSync(a)) return a;
  if (fs.existsSync(b)) return b;
  return (nome.startsWith('animado-') && pacoteDoEstilo(nome.slice(8))?.modelo) || a; // estilo importado (.zip): o modelo dele vem no pacote
}
/** o mesmo, como texto relativo à pasta principal (para mensagens e prompts: "exemplos\\x" ou "premium\\exemplos\\x") */
export const pastaExemploRel = (nome) => path.relative(RAIZ, pastaExemplo(nome));

/** lista os .json de uma pasta do kit (modelos, carrossel...) → [{ id, ...conteúdo }] */
export function listarJsonKit(pasta) {
  const dir = path.join(PASTA_PREMIUM, pasta);
  if (!temPremium() || !fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ id: f.replace(/\.json$/, ''), ...lerJson(path.join(dir, f)) })).filter((x) => x.nome);
}
export const lerJsonKit = (rel) => (temPremium() ? lerJson(path.join(PASTA_PREMIUM, rel)) : null);

/** fontes do programa (vêm no VolktraEditor grátis): Arial Black e Impact (o instalador copia do Windows) + as do carrossel */
export const FONTES_DO_PROGRAMA = ['ariblk.ttf', 'impact.ttf', 'montserrat-900.ttf', 'poppins-500.ttf', 'instrument-serif-400i.ttf'];

/** catálogo das fontes do kit (premium\fontes\fontes.json: origem e licença de cada uma) */
export const catalogoFontesKit = () => (temPremium() ? lerJson(path.join(PASTA_PREMIUM, 'fontes', 'fontes.json')) || {} : {});

/** copia para fontes\ as fontes do kit (premium\fontes) que ainda não estão lá (a legenda e as páginas leem só de fontes\).
 *  Roda ao abrir o programa e no instalador. Devolve quantas copiou. */
export function sincronizarFontes() {
  const origem = path.join(PASTA_PREMIUM, 'fontes');
  if (!temPremium() || !fs.existsSync(origem)) return 0;
  const destino = path.join(RAIZ, 'fontes');
  fs.mkdirSync(destino, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(origem)) {
    if (!/\.(ttf|otf)$/i.test(f) || fs.existsSync(path.join(destino, f))) continue;
    try { fs.copyFileSync(path.join(origem, f), path.join(destino, f)); n++; } catch (e) { console.log(`Aviso: não consegui copiar a fonte ${f} do kit (${e.message}).`); }
  }
  return n;
}

// ---------- terminal ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const kit = infoKit();
  if (!kit) {
    console.log('Kit Premium: não instalado (falta a pasta premium\\ com o kit.json).');
    console.log('O VolktraEditor funciona sem ele: crie seus estilos, importe sons e músicas e baixe fontes pelos menus.');
    process.exit(0);
  }
  if (process.argv.includes('--fontes')) { console.log(`Fontes copiadas: ${sincronizarFontes()}`); process.exit(0); }
  console.log(`Kit Premium instalado: ${kit.nome} ${kit.versao || ''}`);
  const v = await carregarPremium('visuais.mjs'), m = await carregarPremium('musicas.mjs'), e = await carregarPremium('efeitos.mjs');
  const t = await carregarPremium('temas.mjs'), fl = await carregarPremium('filtros.mjs'), el = await carregarPremium('elementos.mjs');
  const q = (o) => Object.keys(o || {}).length;
  console.log(`  estilos ${q(v?.ESTILOS)} · paletas ${q(v?.PALETAS)} · transições ${q(v?.TRANSICOES)} · músicas ${q(m?.MUSICAS)} · efeitos ${q(e?.EFEITOS)}`
    + ` · ambientes ${q(e?.AMBIENTES)} · temas ${q(t?.TEMAS)} · filtros ${q(fl?.FILTROS)} · elementos ${q(el?.ELEMENTOS)}`);
  console.log(`  modelos de edição ${listarJsonKit('modelos').length} · modelos de carrossel/thumbnail ${listarJsonKit('carrossel').length}`);
  const fontes = fs.existsSync(path.join(PASTA_PREMIUM, 'fontes')) ? fs.readdirSync(path.join(PASTA_PREMIUM, 'fontes')).filter((f) => /\.(ttf|otf)$/i.test(f)).length : 0;
  console.log(`  fontes ${fontes}`);
}
