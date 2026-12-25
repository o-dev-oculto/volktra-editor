// =====================================================================================
// VolktraEditor — CARROSSEL / POST: slides em imagem (PNG) para Instagram, TikTok (modo foto), LinkedIn...
// Feito por código (HTML desenhado no navegador do Playwright), com as paletas, ícones e fontes do VolktraEditor.
//
// Uso (na pasta principal):
//   node motor\carrossel.mjs --pasta video-NOME            gera carrossel\01.png, 02.png... + folha de conferência
//   node motor\carrossel.mjs --pasta video-NOME --so 3     refaz só o slide 3
//
// edicao.json (modelo: exemplos\carrossel\edicao.json):
//   tipo "carrossel"
//   formato     "feed" (1080x1350, 4:5 — padrão do feed) | "stories" (1080x1920, 9:16 — Stories, TikTok foto)
//   paleta      nome da paleta (motor\visuais.mjs: volktra, azul, dinheiro, roxo, fogo, claro, papel, neon...) + "cores" por cima
//   fonteTitulo / fonteTexto   arquivos da biblioteca fontes\ (padrão montserrat-900.ttf / poppins-500.ttf)
//   perfil      "@seuperfil" (aparece no topo de cada slide e no final)
//   numerar     true (padrão) = "2/7" no canto
//   slides: [ { tipo, ... } ]   tipos e campos:
//     capa        etiqueta, titulo, subtitulo, icone, imagem (fundo)
//     texto       titulo, texto, icone
//     lista       titulo, itens [..], marcador ("check" | "numero" | "x" | nome de ícone)
//     passos      titulo, itens [..]                         (números grandes ligados por uma linha)
//     numero      numero ("73%", "R$ 5 mil"), titulo, texto
//     citacao     texto, autor
//     comparacao  titulo, esquerda { titulo, itens }, direita { titulo, itens }   (esquerda = ruim/antes, direita = bom/depois)
//     imagem      imagem ("materiais/print.png"), titulo, texto
//     final       titulo, texto, botao ("Segue para mais") — com ícones de curtir/comentar/salvar/compartilhar
//   Em todo texto: | quebra a linha · *palavra* cor de destaque · {palavra} marca-texto · ~palavra~ itálico serifado.
//   icone = nome de ícone (node motor\visuais.mjs lista), emoji ou "materiais/arquivo.png".
//   legendaPost, hashtags   texto para postar junto (vai em carrossel\legenda-post.txt)
// Saída: carrossel\01.png... + carrossel\carrossel.json + carrossel\legenda-post.txt; folha em trabalho\carrossel-folha.jpg
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { RAIZ, exigirFfmpeg, playwright, resolverPasta } from './dependencias.mjs';
import { resolverPaleta, ICONES, ehArquivoIcone, ehNomeIcone } from './visuais.mjs';
import { aplicarMarca } from './marca.mjs';
import { andar } from './andamento.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASTA = resolverPasta(arg('pasta', '.'));
const CFG = JSON.parse(fs.readFileSync(path.join(PASTA, 'edicao.json'), 'utf8').replace(/^﻿/, ''));
aplicarMarca(CFG); // cores, fontes e @ da marca (motor/marca.mjs) viram o padrão
const SLIDES = CFG.slides || [];
if (!SLIDES.length) { console.log('O edicao.json não tem "slides".'); process.exit(1); }
const STORIES = CFG.formato === 'stories';
const W = 1080, H = STORIES ? 1920 : 1350;
// área segura: no stories o topo/base ficam com a interface do app (mesmas safe zones dos vídeos)
const TOPO = STORIES ? 250 : 70, BASE = STORIES ? 350 : 70, LADO = 84;
const P = resolverPaleta(CFG.paleta || 'volktra', CFG.cores);
const TRAB = path.join(PASTA, 'trabalho'), SAIDA = path.join(PASTA, 'carrossel');
fs.mkdirSync(TRAB, { recursive: true }); fs.mkdirSync(SAIDA, { recursive: true });
const fonteUrl = (f) => pathToFileURL(path.join(RAIZ, 'fontes', path.basename(f))).href;
const FT = CFG.fonteTitulo && fs.existsSync(path.join(RAIZ, 'fontes', path.basename(CFG.fonteTitulo))) ? CFG.fonteTitulo : 'montserrat-900.ttf';
const FX = CFG.fonteTexto && fs.existsSync(path.join(RAIZ, 'fontes', path.basename(CFG.fonteTexto))) ? CFG.fonteTexto : 'poppins-500.ttf';
const PERFIL = String(CFG.perfil || '').trim();

// ------------------------------------------------------------------ texto com marcações
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const marcar = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="d">$1</b>').replace(/\{([^}]+)\}/g, '<mark>$1</mark>').replace(/~([^~]+)~/g, '<i class="s">$1</i>').replace(/\s*\|\s*/g, '<br>');
const arquivo = (rel) => { const f = path.resolve(PASTA, rel); return f.startsWith(PASTA + path.sep) && fs.existsSync(f) ? pathToFileURL(f).href : null; };
function icone(nome, cls = 'ic') {
  if (!nome) return '';
  if (ehArquivoIcone(nome)) { const u = arquivo(nome); return u ? `<img class="${cls} img" src="${u}">` : ''; }
  if (ehNomeIcone(nome) && ICONES[nome]) return `<svg class="${cls}" viewBox="0 0 24 24"><path d="${ICONES[nome]}"/></svg>`;
  return `<span class="${cls} emoji">${esc(nome)}</span>`;
}
const marcador = (m, i) => m === 'numero' ? `<span class="num">${i + 1}</span>` : icone(m === 'x' ? 'x' : m && m !== 'check' ? m : 'check', 'mk' + (m === 'x' ? ' ruim' : ''));

// ------------------------------------------------------------------ cada tipo de slide
function corpo(s, i) {
  const t = s.titulo ? `<h2 class="fit-t">${marcar(s.titulo)}</h2>` : '';
  switch (s.tipo) {
    case 'capa': {
      const fundo = s.imagem && arquivo(s.imagem);
      return `${fundo ? `<div class="foto" style="background-image:url('${fundo}')"></div><div class="veu"></div>` : ''}
        <div class="meio capa">${s.icone ? icone(s.icone, 'ic grande') : ''}${s.etiqueta ? `<span class="etiqueta">${marcar(s.etiqueta)}</span>` : ''}
        <h1>${marcar(s.titulo)}</h1>${s.subtitulo ? `<p class="sub">${marcar(s.subtitulo)}</p>` : ''}</div>`;
    }
    case 'texto': return `<div class="meio">${s.icone ? icone(s.icone, 'ic grande') : ''}${t}${s.texto ? `<p class="txt">${marcar(s.texto)}</p>` : ''}</div>`;
    case 'lista': return `<div class="meio">${t}<ul class="lista">${(s.itens || []).map((x, k) => `<li>${marcador(s.marcador, k)}<span>${marcar(x)}</span></li>`).join('')}</ul></div>`;
    case 'passos': return `<div class="meio">${t}<ol class="passos">${(s.itens || []).map((x, k) => `<li><span class="bola">${k + 1}</span><span>${marcar(x)}</span></li>`).join('')}</ol></div>`;
    case 'numero': return `<div class="meio centro"><div class="numero">${marcar(s.numero)}</div>${t}${s.texto ? `<p class="txt">${marcar(s.texto)}</p>` : ''}</div>`;
    case 'citacao': return `<div class="meio"><div class="aspas">“</div><p class="citacao">${marcar(s.texto)}</p>${s.autor ? `<p class="autor">— ${marcar(s.autor)}</p>` : ''}</div>`;
    case 'comparacao': {
      const lado = (l, bom) => `<div class="lado ${bom ? 'bom' : 'ruim'}"><h3>${icone(bom ? 'check' : 'x', 'mk')}${marcar(l?.titulo || (bom ? 'Faça' : 'Evite'))}</h3><ul>${(l?.itens || []).map((x) => `<li>${marcar(x)}</li>`).join('')}</ul></div>`;
      return `<div class="meio">${t}<div class="comparacao">${lado(s.esquerda, false)}${lado(s.direita, true)}</div></div>`;
    }
    case 'imagem': {
      const u = s.imagem && arquivo(s.imagem);
      return `<div class="meio">${t}${u ? `<div class="quadro"><img src="${u}"></div>` : ''}${s.texto ? `<p class="txt">${marcar(s.texto)}</p>` : ''}</div>`;
    }
    case 'final': {
      const acoes = [['coracao', 'Curte'], ['chat', 'Comenta'], ['marcador', 'Salva'], ['enviar', 'Envia']].map(([ic, r]) => `<div class="acao">${ICONES[ic] ? icone(ic, 'ic') : ''}<span>${r}</span></div>`).join('');
      return `<div class="meio centro final"><h1>${marcar(s.titulo || 'Gostou?')}</h1>${s.texto ? `<p class="sub">${marcar(s.texto)}</p>` : ''}
        <div class="acoes">${acoes}</div>${PERFIL || s.botao ? `<div class="botao">${marcar(s.botao || 'Segue ' + PERFIL)}</div>` : ''}</div>`;
    }
    default: return `<div class="meio">${t}${s.texto ? `<p class="txt">${marcar(s.texto)}</p>` : ''}</div>`;
  }
}
function slide(s, i) {
  const n = SLIDES.length, ultimo = i === n - 1;
  const topo = `<div class="topo">${PERFIL ? `<span class="perfil"><i>${esc(PERFIL.replace(/^@/, '').slice(0, 1).toUpperCase())}</i>${esc(PERFIL)}</span>` : '<span></span>'}${CFG.numerar !== false ? `<span class="pag">${i + 1}/${n}</span>` : ''}</div>`;
  const base = `<div class="base"><div class="pontos">${SLIDES.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>${!ultimo ? `<span class="arrasta">${i === 0 ? 'Arrasta' : ''}<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>` : ''}</div>`;
  return `<section class="slide t-${esc(s.tipo || 'texto')}" id="s${i}">${topo}<div class="area">${corpo(s, i)}</div>${base}</section>`;
}

// ------------------------------------------------------------------ página
const claro = !!P.claro;
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: T; src: url('${fonteUrl(FT)}'); }
@font-face { font-family: X; src: url('${fonteUrl(FX)}'); }
@font-face { font-family: S; src: url('${fonteUrl('instrument-serif-400i.ttf')}'); }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #222; }
.slide { --k: 1; width: ${W}px; height: ${H}px; position: relative; overflow: hidden; color: ${P.texto}; font-family: X, sans-serif;
  background: radial-gradient(900px 700px at 100% 0%, ${P.acento}2e, transparent 70%), radial-gradient(700px 600px at 0% 100%, ${P.acento2}1f, transparent 70%),
  linear-gradient(160deg, ${P.fundo[0]}, ${P.fundo[1]}); display: flex; flex-direction: column; padding: ${TOPO}px ${LADO}px ${BASE}px; margin-bottom: 20px; }
.slide::before { content: ''; position: absolute; inset: 0; background-image: linear-gradient(${P.grade} 2px, transparent 2px), linear-gradient(90deg, ${P.grade} 2px, transparent 2px); background-size: 90px 90px; pointer-events: none; }
.slide > * { position: relative; z-index: 2; }
.topo { display: flex; justify-content: space-between; align-items: center; height: 72px; flex: none; }
.perfil { display: flex; align-items: center; gap: 14px; font: 600 30px X; color: ${P.texto}; opacity: .92; }
.perfil i { width: 56px; height: 56px; border-radius: 50%; background: ${P.acento}; color: ${claro ? '#fff' : '#000'}; display: grid; place-items: center; font: 900 28px T; font-style: normal; }
.pag { font: 700 28px X; color: ${P.fraco}; border: 2px solid ${P.borda}; border-radius: 99px; padding: 6px 20px; }
.area { flex: 1; display: flex; min-height: 0; padding: 30px 0; }
.meio { margin: auto 0; width: 100%; display: flex; flex-direction: column; gap: calc(34px * var(--k)); }
.centro { align-items: center; text-align: center; }
.base { height: 64px; flex: none; display: flex; justify-content: space-between; align-items: center; }
.pontos { display: flex; gap: 10px; } .pontos i { width: 14px; height: 14px; border-radius: 99px; background: ${P.fraco}; opacity: .35; } .pontos i.on { width: 44px; background: ${P.acento}; opacity: 1; }
.arrasta { display: flex; align-items: center; gap: 12px; font: 700 30px X; color: ${claro ? '#fff' : '#000'}; background: ${P.acento}; border-radius: 99px; padding: 12px 22px 12px 30px; }
.arrasta svg { width: 34px; height: 34px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
h1 { font-family: T; font-weight: 400; font-size: calc(${STORIES ? 150 : 132}px * var(--k)); line-height: 1.02; letter-spacing: -.01em; text-transform: uppercase; }
h2 { font-family: T; font-weight: 400; font-size: calc(84px * var(--k)); line-height: 1.06; text-transform: uppercase; }
h3 { font-family: T; font-weight: 400; font-size: calc(46px * var(--k)); line-height: 1.1; text-transform: uppercase; display: flex; gap: 14px; align-items: center; }
.sub { font-size: calc(46px * var(--k)); line-height: 1.35; color: ${P.fraco}; font-weight: 500; }
.txt { font-size: calc(48px * var(--k)); line-height: 1.42; }
b.d { color: ${P.acento}; font-weight: inherit; }
mark { background: ${P.acento2}; color: ${claro ? '#fff' : '#000'}; padding: 0 .18em; border-radius: .12em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
i.s { font-family: S; font-style: normal; text-transform: none; color: ${P.acento2}; }
.etiqueta { align-self: flex-start; font: 700 30px X; text-transform: uppercase; letter-spacing: .12em; color: ${P.acento}; border: 3px solid ${P.acento}; border-radius: 99px; padding: 10px 26px; }
.ic { width: calc(64px * var(--k)); height: calc(64px * var(--k)); fill: none; stroke: ${P.acento}; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.ic.grande { width: calc(150px * var(--k)); height: calc(150px * var(--k)); padding: calc(28px * var(--k)); border-radius: 32px; background: ${P.card}; border: 3px solid ${P.borda}; }
.ic.emoji { font-size: calc(90px * var(--k)); line-height: 1; display: grid; place-items: center; stroke: none; }
.ic.img { object-fit: contain; stroke: none; }
.lista, .passos { list-style: none; display: flex; flex-direction: column; gap: calc(26px * var(--k)); }
.lista li { display: flex; gap: 26px; align-items: flex-start; font-size: calc(46px * var(--k)); line-height: 1.3; background: ${P.card}; border: 2px solid ${P.borda}; border-radius: 26px; padding: calc(26px * var(--k)) 30px; }
.mk { width: calc(52px * var(--k)); height: calc(52px * var(--k)); fill: none; stroke: ${P.acento}; stroke-width: 2.8; stroke-linecap: round; stroke-linejoin: round; flex: none; margin-top: 4px; }
.mk.ruim, .ruim .mk { stroke: #FF4D4D; }
.num { flex: none; min-width: calc(58px * var(--k)); height: calc(58px * var(--k)); border-radius: 16px; background: ${P.acento}; color: ${claro ? '#fff' : '#000'}; display: grid; place-items: center; font: 400 calc(34px * var(--k)) T; }
.passos li { display: flex; gap: 30px; align-items: center; font-size: calc(46px * var(--k)); line-height: 1.3; position: relative; }
.passos li:not(:last-child)::after { content: ''; position: absolute; left: calc(43px * var(--k)); top: calc(92px * var(--k)); height: calc(26px * var(--k)); width: 4px; background: ${P.borda}; }
.bola { flex: none; width: calc(90px * var(--k)); height: calc(90px * var(--k)); border-radius: 50%; border: 4px solid ${P.acento}; color: ${P.acento}; display: grid; place-items: center; font: 400 calc(48px * var(--k)) T; }
.numero { white-space: nowrap; font-family: T; font-size: calc(${STORIES ? 300 : 260}px * var(--k)); line-height: .95; color: ${P.acento}; text-shadow: 0 0 60px ${P.acento}55; }
.aspas { font: 400 260px/0.7 S; color: ${P.acento}; height: 150px; }
.citacao { font-family: T; font-size: calc(76px * var(--k)); line-height: 1.15; text-transform: uppercase; }
.autor { font-size: calc(40px * var(--k)); color: ${P.fraco}; }
.comparacao { display: grid; grid-template-columns: 1fr 1fr; gap: 26px; }
.lado { border-radius: 28px; padding: calc(34px * var(--k)) 30px; background: ${P.card}; border: 3px solid; display: flex; flex-direction: column; gap: 22px; }
.lado.ruim { border-color: #FF4D4D99; } .lado.bom { border-color: ${P.acento}; }
.lado ul { list-style: none; display: flex; flex-direction: column; gap: 18px; font-size: calc(38px * var(--k)); line-height: 1.3; }
.lado li { padding-left: 30px; position: relative; } .lado li::before { content: ''; position: absolute; left: 0; top: .55em; width: 14px; height: 14px; border-radius: 50%; background: currentColor; opacity: .5; }
.quadro { border-radius: 30px; overflow: hidden; border: 3px solid ${P.borda}; box-shadow: 0 30px 80px #0008; max-height: calc(${Math.round((H - TOPO - BASE) * 0.55)}px * var(--k)); display: flex; justify-content: center; background: ${P.card}; }
.quadro img { max-width: 100%; max-height: calc(${Math.round((H - TOPO - BASE) * 0.55)}px * var(--k)); object-fit: contain; display: block; }
.foto { position: absolute !important; inset: 0; background-size: cover; background-position: center; z-index: 0 !important; }
.veu { position: absolute !important; inset: 0; z-index: 1 !important; background: linear-gradient(180deg, ${P.fundo[0]}88 0%, ${P.fundo[0]}cc 45%, ${P.fundo[1]}f2 100%); }
.final .acoes { display: flex; gap: 22px; }
.acao { width: calc(170px * var(--k)); padding: calc(26px * var(--k)) 0; border-radius: 26px; background: ${P.card}; border: 2px solid ${P.borda}; display: flex; flex-direction: column; align-items: center; gap: 12px; font: 600 calc(30px * var(--k)) X; }
.final .botao { font: 400 calc(48px * var(--k)) T; text-transform: uppercase; background: ${P.acento}; color: ${claro ? '#fff' : '#000'}; padding: calc(26px * var(--k)) 54px; border-radius: 99px; box-shadow: 0 0 60px ${P.acento}66; }
</style></head><body>
${SLIDES.map(slide).join('\n')}
<script>
// diminui o texto de cada slide até caber (nada sai da área segura)
document.fonts.ready.then(() => {
  for (const s of document.querySelectorAll('.slide')) {
    const area = s.querySelector('.area'), meio = s.querySelector('.meio');
    let k = 1.35; s.style.setProperty('--k', k); // começa maior: slide com pouco texto fica cheio
    const cabe = () => meio.scrollHeight <= area.clientHeight - 60 && meio.scrollWidth <= area.clientWidth + 1 && [...meio.querySelectorAll('h1,h2,.numero')].every((e) => e.scrollWidth <= e.clientWidth + 2);
    while (!cabe() && k > 0.45) { k -= 0.03; s.style.setProperty('--k', k.toFixed(2)); }
    s.dataset.k = k.toFixed(2);
  }
  window.PRONTO = true;
});
</script></body></html>`;
const ARQ_HTML = path.join(TRAB, 'carrossel.html');
fs.writeFileSync(ARQ_HTML, HTML);

// ------------------------------------------------------------------ desenha cada slide
const pw = playwright();
let nav = null;
for (const channel of ['msedge', 'chrome', undefined]) { try { nav = await pw.chromium.launch({ channel, headless: true }); break; } catch {} }
if (!nav) { console.log('Não consegui abrir o navegador (Edge/Chrome).'); process.exit(1); }
const so = arg('so') ? +arg('so') : null;
const arquivos = [];
try {
  const page = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(ARQ_HTML).href);
  await page.waitForFunction(() => window.PRONTO === true, null, { timeout: 60000 });
  const ks = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((s) => +s.dataset.k));
  for (let i = 0; i < SLIDES.length; i++) {
    const nome = String(i + 1).padStart(2, '0') + '.png';
    arquivos.push(`carrossel/${nome}`);
    if (so && so !== i + 1) continue;
    andar(`Desenhando o slide ${i + 1} de ${SLIDES.length}`, i / SLIDES.length * 100, { pasta: PASTA });
    await page.locator('#s' + i).screenshot({ path: path.join(SAIDA, nome) });
    if (ks[i] < 0.7) console.log(`  Aviso: o texto do slide ${i + 1} ficou pequeno para caber (${Math.round(ks[i] * 100)}%). Encurte o texto ou divida em 2 slides.`);
  }
} finally { await nav.close(); }
// tira slides antigos que sobraram (o carrossel ficou menor)
for (const f of fs.readdirSync(SAIDA)) if (/^\d\d\.png$/.test(f) && !arquivos.includes('carrossel/' + f)) fs.rmSync(path.join(SAIDA, f));

// ------------------------------------------------------------------ texto do post + lista + folha de conferência
const post = [CFG.legendaPost || '', (CFG.hashtags || []).map((h) => (String(h).startsWith('#') ? h : '#' + h)).join(' ')].filter(Boolean).join('\n\n');
fs.writeFileSync(path.join(SAIDA, 'legenda-post.txt'), post + '\n', 'utf8');
fs.writeFileSync(path.join(SAIDA, 'carrossel.json'), JSON.stringify({ formato: STORIES ? 'stories' : 'feed', largura: W, altura: H, slides: arquivos, legendaPost: CFG.legendaPost || '', hashtags: CFG.hashtags || [], geradoEm: new Date().toISOString() }, null, 1));
const FF = exigirFfmpeg();
const cols = Math.min(5, arquivos.length), lin = Math.ceil(arquivos.length / cols);
const ent = arquivos.flatMap((a) => ['-i', path.join(PASTA, a)]);
const esc2 = (i) => `[${i}:v]scale=${W / 3}:${H / 3}[e${i}]`;
const filtro = arquivos.map((_, i) => esc2(i)).join(';') + ';' + arquivos.map((_, i) => `[e${i}]`).join('') + `xstack=inputs=${arquivos.length}:layout=${arquivos.map((_, i) => `${(i % cols) * W / 3 + (i % cols) * 12}_${Math.floor(i / cols) * H / 3 + Math.floor(i / cols) * 12}`).join('|')}:fill=0x111111`;
const r = arquivos.length > 1 ? spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...ent, '-filter_complex', filtro, '-frames:v', '1', '-q:v', '3', path.join(TRAB, 'carrossel-folha.jpg')]) : { status: 1 };
console.log(`Pronto: ${arquivos.length} slide(s) ${W}x${H} em ${SAIDA}`);
if (r.status === 0) console.log('Folha para conferir:', path.join(TRAB, 'carrossel-folha.jpg'), `(${cols}x${lin})`);
