// Aparência: 6 tamanhos de letra e 3 cantos no programa inteiro, botão apagado legível, nome da IA em uso e "1 vídeo" no lugar de "1 vídeo(s)".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirPrograma, abrirTela, api, gravar, RAIZ, video } from './apoio.mjs';

const PUBLICO = path.join(RAIZ, 'interface', 'publico'), ler = (f) => fs.readFileSync(path.join(PUBLICO, f), 'utf8');
const css = () => [...fs.readdirSync(PUBLICO).filter((f) => f.endsWith('.css')).map((f) => [f, ler(f)]), ...[...ler('index.html').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => ['index.html', m[1]])];
// desenho de prévia (de legenda, de estilo, de layout), a contagem da gravação e a letra do logo recolhido têm o tamanho deles
const PREVIA = /\.m-(padrao|cinetico|pixel|foto|livre|caderno|neon|noticia)\b|\.leg-|\.tema-op \.mini|\.fonte-op \.aa|\.paleta \.amostra|\.gr-contagem|\.gr-rec|\.logo::after|\.opcao \.forma|\.lx\b|\.rv-legenda-linha i/;

let prog, tela;
before(async () => {
  prog = await abrirPrograma();
  for (const [id, videos] of [['um', ['a.mp4']], ['dois', ['a.mp4', 'b.mp4']]]) for (const v of videos) video(path.join(prog.projetos, 'video-' + id, v), { seg: 1 }), gravar(path.join(prog.projetos, 'video-' + id, 'pedido.json'), { titulo: id, id, formato: 'somente-video', videos, status: 'aguardando', criadoEm: new Date().toISOString() });
  assert.equal((await api(prog, '/api/claude/escolha', { ia: 'antigravity' })).status, 200);
  tela = await abrirTela(prog);
});
after(async () => { await tela?.nav.close(); await prog?.fechar(); });

test('letra e canto só pelos tamanhos do programa (--letra-*, --canto-*)', () => {
  const soltos = [];
  for (const [f, t] of css()) for (const [, seletor, corpo] of t.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (PREVIA.test(seletor)) continue;
    for (const [d] of corpo.matchAll(/(?:font-size|font|border(?:-[a-z]+)*-radius)\s*:[^;]+/g)) {
      const resto = d.replace(/\b(99px|0px|1px)\b/g, '').replace(/line-height.*/, '');
      if (/[\d.]+px|[\d.]+rem|\b1\.[1-9]\d*em/.test(resto)) soltos.push(`${f}: ${seletor.trim().slice(-60)} { ${d.trim()} }`);
    }
  }
  for (const f of fs.readdirSync(PUBLICO).filter((n) => /\.(js|html)$/.test(n))) for (const [, s] of ler(f).matchAll(/style="([^"]*)"/g)) if (/(font-size|radius)\s*:\s*[\d.]+(px|rem)/.test(s) && !/99px/.test(s)) soltos.push(`${f}: style="${s}"`);
  assert.deepEqual(soltos, []);
  // a página da oficina (atualizar/consertar) só carrega o programa.css: os tamanhos têm que morar nele
  for (const v of ['pp', 'p', 'n', 'm', 'g', 'gg'].map((x) => '--letra-' + x).concat(['p', 'm', 'g'].map((x) => '--canto-' + x))) assert.match(ler('programa.css'), new RegExp(v + ': \\d+px'));
});

test('nada de "vídeo(s)" na tela nem nas mensagens', () => {
  const pastas = [PUBLICO, path.join(RAIZ, 'interface'), path.join(RAIZ, 'interface', 'youtube')], achou = [];
  for (const p of pastas) for (const f of fs.readdirSync(p).filter((n) => /\.(js|mjs|html)$/.test(n))) for (const l of fs.readFileSync(path.join(p, f), 'utf8').split('\n')) if (/(\}|\+ '|\d) +[a-zà-ú]{3,}\((s|es)\)/.test(l) && !/^\s*['`].*cada um começando/.test(l)) achou.push(f + ': ' + l.trim().slice(0, 120));
  assert.deepEqual(achou, []);
});

test('quem usa nomeIA() importa nomeIA', () => {
  for (const p of ['interface', 'interface/youtube']) for (const f of fs.readdirSync(path.join(RAIZ, p)).filter((n) => n.endsWith('.mjs'))) {
    const t = fs.readFileSync(path.join(RAIZ, p, f), 'utf8');
    if (/\bnomeIA\(\)/.test(t)) assert.match(t, /import \{[^}]*\bnomeIA\b[^}]*\}|export const nomeIA/, f);
  }
});

test('com o Antigravity escolhido, a tela fala Antigravity', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag, erros } = tela;
  await pag.waitForFunction(() => nomeIA() === 'Antigravity');
  const achou = await pag.evaluate(() => {
    const l = [], and = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = and.nextNode());) if (!n.parentElement.closest('script, style') && /\{IA\}|\b[Oo] Claude (escolhe|decide|monta|edita|escreve|lê|usa|cria|avisa|faz)/.test(n.data)) l.push(n.data.trim().slice(0, 120));
    for (const e of document.querySelectorAll('[title], [placeholder], [aria-label]')) for (const a of ['title', 'placeholder', 'aria-label']) if (/\{IA\}/.test(e.getAttribute(a) || '')) l.push(a + ': ' + e.getAttribute(a));
    return l;
  });
  assert.deepEqual(achou, []);
  assert.ok(await pag.evaluate(() => /Antigravity (escolhe|decide)/.test(document.body.textContent)));
  assert.deepEqual(erros, []);
});

test('1 vídeo, 2 vídeos', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const { pag } = tela;
  await pag.evaluate(() => irPara('lista')); await pag.waitForSelector('#grade .cartao');
  const texto = await pag.evaluate(() => document.querySelector('#tela-lista').innerText);
  assert.match(texto, /1 vídeo\b(?!s)/); assert.match(texto, /2 vídeos\b/);
});

test('botão apagado dá para ler (contraste de 4,5 ou mais) e ainda parece desligado', async (t) => {
  if (!tela) return t.skip('sem Edge/Chrome');
  const medidas = await tela.pag.evaluate(() => {
    const num = (c) => (c.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const fundo = (e) => { const pilha = []; for (let x = e; x; x = x.parentElement) { const c = num(getComputedStyle(x).backgroundColor); const a = c[3] ?? 1; if (c.length && a > 0) { pilha.push([c, a]); if (a === 1) break; } } let f = [0, 0, 0]; for (const [c, a] of pilha.reverse()) f = f.map((v, i) => v * (1 - a) + c[i] * a); return f; };
    const razao = (e) => { const s = getComputedStyle(e), o = +s.opacity, f = fundo(e), c = num(s.color).slice(0, 3).map((v, i) => v * o + f[i] * (1 - o)), [a, b] = [lum(c), lum(f)].sort((x, y) => y - x); return +((a + 0.05) / (b + 0.05)).toFixed(2); };
    const cartao = document.querySelector('.cartao'), l = {};
    for (const cl of ['botao', 'botao botao-fantasma', 'botao travado']) { const b = document.createElement('button'); b.className = cl; b.textContent = 'Enviar'; b.disabled = !cl.includes('travado'); cartao.append(b); l[cl] = razao(b); b.remove(); }
    return l;
  });
  for (const [c, r] of Object.entries(medidas)) assert.ok(r >= 4.5 && r < 9, `${c}: ${r}`);
});
