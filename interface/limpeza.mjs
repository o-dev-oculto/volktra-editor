// Limpar arquivos temporários (Meus vídeos → "🧹 Limpar arquivos temporários").
// Apaga só o que o motor refaz sozinho: o que fica dentro de trabalho\ de cada projeto (projetos\*) e dos exemplos
// (exemplos\*) — quadros e pedaços de gravação, prévias, folhas de conferência, áudios e vídeos intermediários — e envios
// que pararam no meio (*.parcial com mais de 6 h). Nunca apaga o vídeo pronto, o original, a narração, os cortes nem os .json.
//
// Fica SEMPRE (mesmo dentro de trabalho\):
//   - arquivo citado no edicao.json/pedido.json do projeto (ex.: "trabalho/fundo.mp4", "trabalho/base.mov");
//   - fundo* (pessoa na câmera, feito pelo programa) e enxuto* (vídeo sem pausas que o editor e o Editor da tela usam);
//   - .json/.jsonl/.txt/.srt/.md/.mjs/.cmd (andamento, histórico do Claude, chat da live: pequenos e às vezes sem volta);
//   - pastas que não estão na lista do que se refaz (aovivo-fala, chat-ao-vivo, testes do usuário…);
//   - audio16k.f32 enquanto houver transcrição pela metade (transcricao-parcial.json) para retomar.
// Pula o projeto inteiro se ele estiver ocupado (editando, gravando live, baixando, gerando cortes…) ou se algo dentro
// do trabalho\ mudou nos últimos 20 min (gravação rodando por fora do programa, pelo Claude Code ou por um .bat).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const PASTAS_REFAZ = new Set(['render-animado', 'render', 'quadros', 'previa', 'cortes', 'folha-quadros', 'falas']);
const EXT_REFAZ = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.ts', '.wav', '.mp3', '.m4a', '.aac', '.ogg', '.flac',
  '.jpg', '.jpeg', '.png', '.webp', '.ass', '.log', '.f32', '.raw', '.parcial', '.html']);
const RECENTE_MS = 20 * 60_000;
const PARCIAL_VELHO_MS = 6 * 3600_000;

// tamanho e última mudança de um arquivo ou pasta (recursivo; vários ao mesmo tempo: pasta de quadros tem milhares de arquivos)
async function medir(alvo, ehPasta) {
  if (!ehPasta) { const st = await fsp.lstat(alvo).catch(() => null); return { bytes: st?.size || 0, mudou: st?.mtimeMs || 0 }; }
  let bytes = 0, mudou = (await fsp.lstat(alvo).catch(() => null))?.mtimeMs || 0;
  const itens = await fsp.readdir(alvo, { withFileTypes: true }).catch(() => []);
  for (let k = 0; k < itens.length; k += 64) {
    for (const r of await Promise.all(itens.slice(k, k + 64).map((d) => medir(path.join(alvo, d.name), d.isDirectory())))) { bytes += r.bytes; mudou = Math.max(mudou, r.mudou); }
  }
  return { bytes, mudou };
}

// nomes de dentro de trabalho\ que o edicao.json/pedido.json do projeto usam como entrada
function citadosNoProjeto(pasta) {
  const nomes = new Set();
  for (const arq of ['edicao.json', 'pedido.json']) {
    let txt = ''; try { txt = fs.readFileSync(path.join(pasta, arq), 'utf8'); } catch { continue; }
    for (const m of txt.matchAll(/trabalho(?:\/|\\\\)+([^"\\/]+)/gi)) nomes.add(m[1].toLowerCase());
  }
  return nomes;
}

function seRefaz(nome, ehPasta, citados, temParcialTranscricao) {
  const n = nome.toLowerCase();
  if (citados.has(n) || n.startsWith('fundo') || n.startsWith('enxuto')) return false;
  if (ehPasta) return PASTAS_REFAZ.has(n);
  const ext = path.extname(n);
  if (ext === '.f32' && temParcialTranscricao) return false;
  return EXT_REFAZ.has(ext);
}

/** o que dá para apagar de UM projeto: { itens: [{ caminho, bytes }], bytes } ou { motivo } (em uso) */
async function planejarPasta(pasta, ocupado, agora) {
  const trab = path.join(pasta, 'trabalho'), itens = [];
  // envios que pararam no meio, soltos na pasta do projeto (e em materiais\)
  for (const sub of ['', 'materiais']) {
    for (const a of await fsp.readdir(path.join(pasta, sub), { withFileTypes: true }).catch(() => [])) {
      if (!a.isFile() || !a.name.endsWith('.parcial')) continue;
      const st = await fsp.stat(path.join(pasta, sub, a.name)).catch(() => null);
      if (st && agora - st.mtimeMs > PARCIAL_VELHO_MS) itens.push({ caminho: path.join(pasta, sub, a.name), bytes: st.size });
    }
  }
  const dentro = await fsp.readdir(trab, { withFileTypes: true }).catch(() => []);
  if (dentro.length) {
    const motivo = ocupado(pasta); if (motivo) return { motivo };
    const citados = citadosNoProjeto(pasta), parcial = fs.existsSync(path.join(trab, 'transcricao-parcial.json'));
    let mudou = (await fsp.stat(trab).catch(() => null))?.mtimeMs || 0;
    for (const e of dentro) {
      const caminho = path.join(trab, e.name), r = await medir(caminho, e.isDirectory());
      mudou = Math.max(mudou, r.mudou);
      if (seRefaz(e.name, e.isDirectory(), citados, parcial)) itens.push({ caminho, bytes: r.bytes });
    }
    if (agora - mudou < RECENTE_MS) return { motivo: 'mudou há menos de 20 minutos (pode estar gravando)' };
  }
  return { itens, bytes: itens.reduce((s, i) => s + i.bytes, 0) };
}

/**
 * Lista o que dá para apagar.
 * @param {{ raizes: string[], ocupado: (pasta: string) => string|null, agora?: number, aoAndar?: (a: object) => void }} o
 *   raizes = pastas que contêm projetos (projetos\, exemplos\); ocupado(pasta) = motivo para não mexer agora, ou null;
 *   aoAndar({ feitos, total, nome, bytes }) = andamento para a tela
 */
export async function planejarLimpeza({ raizes, ocupado, agora = Date.now(), aoAndar = () => {} }) {
  const projetos = [], pulados = [], pastas = [];
  for (const raiz of raizes) for (const d of await fsp.readdir(raiz, { withFileTypes: true }).catch(() => [])) if (d.isDirectory()) pastas.push({ raiz, nome: d.name });
  let feitos = 0, bytes = 0;
  for (const { raiz, nome } of pastas) {
    aoAndar({ feitos, total: pastas.length, nome, bytes });
    const r = await planejarPasta(path.join(raiz, nome), ocupado, agora);
    if (r.motivo) pulados.push({ nome, motivo: r.motivo });
    else if (r.itens.length) { projetos.push({ nome, origem: path.basename(raiz), pasta: path.join(raiz, nome), bytes: r.bytes, itens: r.itens }); bytes += r.bytes; }
    feitos++;
  }
  aoAndar({ feitos, total: pastas.length, nome: '', bytes });
  projetos.sort((a, b) => b.bytes - a.bytes);
  return { bytes, projetos, pulados };
}

/** Apaga de vez (não vai para a Lixeira: são arquivos que o motor refaz). Devolve o que liberou e o que não deu.
 *  "plano" (de planejarLimpeza) = só as pastas que o usuário viu na tela; cada uma é conferida de novo antes de apagar. */
export async function limpar(o) {
  const plano = o.plano || await planejarLimpeza(o);
  const aoAndar = o.aoAndar || (() => {}), falhas = [], pulados = [...plano.pulados];
  let liberados = 0, apagados = 0, feitos = 0;
  for (const p of plano.projetos) {
    aoAndar({ feitos, total: plano.projetos.length, nome: p.nome, bytes: liberados });
    const r = o.plano ? await planejarPasta(p.pasta, o.ocupado, o.agora || Date.now()) : p;
    if (r.motivo) pulados.push({ nome: p.nome, motivo: r.motivo });
    for (const i of r.itens || []) {
      try { await fsp.rm(i.caminho, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); liberados += i.bytes; apagados++; }
      catch { falhas.push(`${p.nome}\\${path.relative(p.pasta, i.caminho)}`); }
      aoAndar({ feitos, total: plano.projetos.length, nome: p.nome, bytes: liberados });
    }
    feitos++;
  }
  return { liberados, apagados, falhas, pulados };
}

/** a limpeza da tela, com andamento: medir → (o usuário confirma) → limpar. Um trabalho por vez, rodando no servidor. */
export function criarLimpeza(opcoes) {
  let j = null, plano = null;
  const publico = () => (j ? { fase: j.fase, rodando: j.rodando, erro: j.erro, andamento: j.andamento, resultado: j.resultado } : { fase: null, rodando: false });
  function rodar(fase, faz) {
    j = { fase, rodando: true, erro: null, andamento: { feitos: 0, total: 0, nome: '', bytes: 0 }, resultado: null };
    const meu = j;
    faz((a) => { meu.andamento = a; }).then((r) => { meu.resultado = r; }).catch((e) => { meu.erro = e.message; }).finally(() => { meu.rodando = false; });
    return publico();
  }
  return {
    andamento: publico,
    ocupado: () => !!j?.rodando && j.fase === 'limpar',
    medir() {
      if (j?.rodando) return publico(); // já medindo (ou limpando): a tela acompanha o que está rodando
      plano = null;
      return rodar('medir', async (aoAndar) => {
        const p = plano = await planejarLimpeza({ ...opcoes(), aoAndar });
        return { bytes: p.bytes, projetos: p.projetos.map(({ nome, origem, bytes }) => ({ nome, origem, bytes })), pulados: p.pulados };
      });
    },
    limpar() {
      if (j?.rodando) throw new Error('A limpeza já está rodando. Espere terminar.');
      if (!plano) throw new Error('Meça o espaço de novo antes de limpar.');
      const p = plano; plano = null;
      return rodar('limpar', (aoAndar) => limpar({ ...opcoes(), plano: p, aoAndar }));
    },
  };
}
