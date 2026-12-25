// =====================================================================================
// VolktraEditor — LAYOUT DE LIVE para os cortes 9:16 (gameplay com webcam).
// O vídeo original (16:9, com a webcam em algum canto) vira 1080x1920 com a cam e o jogo separados:
//   tipo  "cam-jogo"        webcam em cima, jogo embaixo (o clássico)
//         "jogo-cam"        jogo em cima, webcam embaixo
//         "jogo-cam-canto"  jogo na tela toda + webcam pequena num canto (canto: "esq" | "dir")
//         "jogo"            só o jogo (cortado para 9:16)
//         "cam"             só a webcam
//         "normal"          sem layout (corte comum, com focoX)
//   cam / jogo   { x, y, w, h } em frações do quadro original (0–1) — marcados pelo usuário na tela
//   proporcaoCam  altura da faixa da webcam (0.25–0.5 da tela; padrão 0.38)
//   legenda       "meio" (na emenda cam/jogo) | "baixo" | "cima"
//   focoX         centro do corte do jogo na horizontal (0–1)
//   formatoCam    "reto" (padrão: a webcam preenche a faixa) | "arredondado" (cantos redondos) | "quadrado" | "circulo".
//                 Fora do "reto" a webcam fica solta: em cima do jogo (canto) ou de um fundo com o jogo borrado (faixa e "cam").
//                 "quadrado" e "circulo" usam o quadrado do meio da área marcada.
//   borda         false = sem borda nem linha na emenda · corBorda "#RRGGBB" (padrão verde)
// Devolve o filtro do ffmpeg + a altura sugerida da legenda e dos textos que pulam.
// =====================================================================================
const par = (n) => Math.max(2, Math.round(n / 2) * 2);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
export const TIPOS_LAYOUT = ['cam-jogo', 'jogo-cam', 'jogo-cam-canto', 'jogo', 'cam', 'normal'];
export const FORMATOS_CAM = ['reto', 'arredondado', 'quadrado', 'circulo'];

/** retângulo em px do original (sempre dentro do quadro e com tamanho par) */
function regiao(r, VW, VH) {
  const q = { x: 0, y: 0, w: 1, h: 1, ...(r || {}) };
  const x = limitar(+q.x || 0, 0, 0.98), y = limitar(+q.y || 0, 0, 0.98);
  const w = limitar(+q.w || 1, 0.02, 1 - x), h = limitar(+q.h || 1, 0.02, 1 - y);
  const px = Math.floor(x * VW / 2) * 2, py = Math.floor(y * VH / 2) * 2;
  return { x: px, y: py, w: Math.min(par(w * VW), Math.floor((VW - px) / 2) * 2), h: Math.min(par(h * VH), Math.floor((VH - py) / 2) * 2) };
}

/** confere e completa o layout vindo da tela/edicao.json */
export function normalizarLayout(l) {
  if (!l || !TIPOS_LAYOUT.includes(l.tipo) || l.tipo === 'normal') return null;
  if (['cam-jogo', 'jogo-cam', 'jogo-cam-canto', 'cam'].includes(l.tipo) && !(l.cam && l.cam.w > 0 && l.cam.h > 0)) throw new Error('O layout com webcam precisa da área da webcam marcada.');
  return {
    tipo: l.tipo, cam: l.cam || null, jogo: l.jogo || { x: 0, y: 0, w: 1, h: 1 },
    proporcaoCam: limitar(+l.proporcaoCam || 0.38, 0.25, 0.5), legenda: ['meio', 'baixo', 'cima'].includes(l.legenda) ? l.legenda : 'meio',
    canto: l.canto === 'esq' ? 'esq' : 'dir', focoX: limitar(l.focoX ?? 0.5, 0, 1),
    formatoCam: FORMATOS_CAM.includes(l.formatoCam) ? l.formatoCam : 'reto', borda: l.borda !== false,
    corBorda: /^#?[0-9a-f]{6}$/i.test(l.corBorda || '') ? '#' + l.corBorda.replace('#', '').toUpperCase() : '#22F23C',
  };
}

/**
 * filtro do ffmpeg que monta o quadro 9:16. Entrada [0:v]; saída [v].
 * Devolve { filtro, legendaY, carimboY, faixas } (faixas = onde fica cada parte, para a prévia/conferência)
 */
export function filtroLayout(layout, VW, VH, { W = 1080, H = 1920, FPS = 30 } = {}) {
  const L = normalizarLayout(layout);
  if (!L) return null;
  const cam = L.cam ? regiao(L.cam, VW, VH) : null;
  const jogo = regiao(L.jogo, VW, VH);
  const fx = L.focoX.toFixed(3);
  const crop = (r) => `crop=${r.w}:${r.h}:${r.x}:${r.y}`;
  const preencher = (w, h, foco = '0.5') => `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}:(iw-${w})*${foco}:(ih-${h})/2,setsar=1`;
  const cor = '0x' + L.corBorda.slice(1);
  const EMENDA = `drawbox=x=0:y=%Y%:w=iw:h=6:color=${cor}@0.95:t=fill`;
  const solta = L.formatoCam !== 'reto' && !!cam;
  // tamanho da webcam solta que cabe em maxW x maxH
  const caber = (maxW, maxH) => { const p = L.formatoCam === 'arredondado' ? cam.w / cam.h : 1, w = Math.min(maxW, maxH * p); return { w: par(w), h: par(w / p) }; };
  // máscara da forma (distância até a borda, com 1 px de suavização). É 1 quadro só: o ffmpeg repete o último, e o geq por quadro seria lento
  const forma = (w, h, r) => `clip(${r}-hypot(max(abs(X-${(w - 1) / 2})-${w / 2 - r}\\,0)\\,max(abs(Y-${(h - 1) / 2})-${h / 2 - r}\\,0))+0.5\\,0\\,1)*255`;
  const raio = (w, h) => (L.formatoCam === 'circulo' ? Math.min(w, h) / 2 : Math.round(Math.min(w, h) * 0.09));
  /** [c0] recortada na forma, com a borda, em cima de [base] → [v] */
  const soltar = (base, x, y, w, h) => {
    const b = L.borda ? 8 : 0, iw = w - 2 * b, ih = h - 2 * b, R = raio(w, h);
    const quadro = (c, ww, hh) => `color=c=${c}:s=${ww}x${hh}:r=${FPS},trim=end_frame=1`;
    return `[c0]${crop(cam)},${preencher(iw, ih)},format=yuva420p[camr];${quadro('black', iw, ih)},format=gray,geq=lum=${forma(iw, ih, R - b)}[camm];[camr][camm]alphamerge[cami];`
      + (b ? `${quadro(cor, w, h)},format=yuva420p,geq=lum=p(X\\,Y):cb=p(X\\,Y):cr=p(X\\,Y):a=${forma(w, h, R)}[camb];[${base}][camb]overlay=${x}:${y}[combase];` : `[${base}]null[combase];`)
      + `[combase][cami]overlay=${x + b}:${y + b}[v]`;
  };
  // fundo da webcam solta: o jogo borrado e escurecido (borra pequeno e amplia: rápido; lutyuv porque o drawbox deixa a cor cinza)
  const borrado = (w, h) => `${crop(jogo)},${preencher(par(w / 6), par(h / 6))},gblur=sigma=5,lutyuv=y=16+(val-16)*0.65:u=128+(val-128)*0.65:v=128+(val-128)*0.65,scale=${w}:${h}:flags=bicubic,setsar=1`;
  let filtro, legendaY, carimboY, faixas;
  if (L.tipo === 'cam-jogo' || L.tipo === 'jogo-cam') {
    const Hc = par(H * L.proporcaoCam), Hg = H - Hc;
    const camF = `[c0]${crop(cam)},${preencher(W, Hc)}[cam]`;
    const jogoF = `[j0]${crop(jogo)},${preencher(W, Hg, fx)}[jogo]`;
    const camEmCima = L.tipo === 'cam-jogo';
    const emenda = camEmCima ? Hc : Hg;
    const pilha = `${camEmCima ? '[cam][jogo]' : '[jogo][cam]'}vstack=inputs=2${L.borda ? ',' + EMENDA.replace('%Y%', emenda - 3) : ''}`;
    if (solta) {
      const q = caber(W - 80, Hc - 48);
      filtro = `[0:v]fps=${FPS},split=3[c0][j0][f0];[f0]${borrado(W, Hc)}[cam];${jogoF};${pilha}[pilha];`
        + soltar('pilha', par((W - q.w) / 2), (camEmCima ? 0 : Hg) + par((Hc - q.h) / 2), q.w, q.h);
    } else filtro = `[0:v]fps=${FPS},split=2[c0][j0];${camF};${jogoF};${pilha}[v]`;
    legendaY = L.legenda === 'meio' ? emenda : L.legenda === 'cima' ? 330 : 1440;
    carimboY = camEmCima ? Math.round(Hc + Hg * 0.32) : Math.max(330, Math.round(Hg * 0.42));
    faixas = camEmCima ? { cam: [0, Hc], jogo: [Hc, H] } : { jogo: [0, Hg], cam: [Hg, H] };
  } else if (L.tipo === 'jogo-cam-canto') {
    const Wc = par(W * 0.42), hc = solta ? caber(Wc, H).h : par(Wc * cam.h / cam.w), borda = L.borda ? 6 : 0;
    const x = L.canto === 'esq' ? 40 : W - Wc - 40, y = 270;
    filtro = `[0:v]fps=${FPS},split=2[c0][j0];[j0]${crop(jogo)},${preencher(W, H, fx)}[fundo];`
      + (solta ? soltar('fundo', x, y, Wc, hc) : `[c0]${crop(cam)},scale=${Wc - borda * 2}:${hc - borda * 2}:flags=lanczos,setsar=1,pad=${Wc}:${hc}:${borda}:${borda}:color=${cor}[cam];`
      + `[fundo][cam]overlay=${x}:${y}[v]`);
    legendaY = L.legenda === 'meio' ? 980 : L.legenda === 'cima' ? Math.min(1300, y + hc + 120) : 1440;
    carimboY = Math.min(1180, y + hc + 230);
    faixas = { jogo: [0, H], cam: [y, y + hc] };
  } else if (L.tipo === 'cam' && solta) { // só a webcam, solta no meio da área livre (longe do topo e da base do app)
    const q = caber(W - 80, H - 600), y = 250 + par((H - 600 - q.h) / 2);
    filtro = `[0:v]fps=${FPS},split=2[c0][f0];[f0]${borrado(W, H)}[fundo];` + soltar('fundo', par((W - q.w) / 2), y, q.w, q.h);
    legendaY = L.legenda === 'meio' ? 960 : L.legenda === 'cima' ? 330 : 1440;
    carimboY = Math.max(330, y - 90);
    faixas = { cam: [y, y + q.h] };
  } else {
    const r = L.tipo === 'cam' ? cam : jogo;
    filtro = `[0:v]fps=${FPS},${crop(r)},${preencher(W, H, L.tipo === 'jogo' ? fx : '0.5')}[v]`;
    legendaY = L.legenda === 'meio' ? 960 : L.legenda === 'cima' ? 330 : 1440;
    carimboY = 720;
    faixas = { [L.tipo]: [0, H] };
  }
  return { filtro, legendaY, carimboY, faixas, layout: L };
}
