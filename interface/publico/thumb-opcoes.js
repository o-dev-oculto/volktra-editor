// =====================================================================================
// VolktraEditor — Thumbnail: "⚡ Gerar opções" e "✂ Recortar a pessoa" (sem IA paga; servidor: interface\recorte.mjs)
// Gerar opções: olha o vídeo inteiro (num vídeo escondido), fica com os quadros mais nítidos e diferentes entre si, dá preferência aos que
// têm rosto, recorta a pessoa dos melhores e monta 6 thumbnails. Cada opção é um "retrato" do editor (TH.retratar, ferramentas.js): escolher
// uma põe tudo nos controles, dá para mexer em tudo e o Ctrl+Z volta. Receita nova = uma linha em FOTO ou PESSOA.
// =====================================================================================
const TO = window.TO = (() => {
  const botao = $('#th-gerar'), caixa = $('#th-opcoes-lista'), LADO = 1280, QUANTAS = 6;
  const msg = (t, erro = false) => { const m = $('#th-gerar-msg'); m.textContent = t; m.style.color = erro ? 'var(--vermelho)' : ''; };
  let fonte = null, lista = [], rodada = 0, vez = 0, gerando = false;
  const prontas = new Set(), pronta = (l) => { prontas.add(l.join('|')); return l; }; // textos que o programa pôs (não foi o usuário): trocam junto com o vídeo

  // ---------- receitas ----------
  const CORES = [
    { a: '#FFE500', b: '#FF8A00', f1: '#FF8A00', f2: '#2A0A00' }, { a: '#00E5FF', b: '#0077FF', f1: '#0077FF', f2: '#020A1C' }, { a: '#FF2D2D', b: '#FF2D2D', f1: '#D4111C', f2: '#1A0204' },
    { a: '#22F23C', b: '#22F23C', f1: '#12A32A', f2: '#031006' }, { a: '#FF2BD6', b: '#8A1CFF', f1: '#8A1CFF', f2: '#12021F' },
  ];
  const FOTO = [
    { modelo: 'impacto', est: '3d', fonte: 'anton', look: 'vivido', nitidez: 55, vinheta: 45 },
    { modelo: 'dividido', est: 'classico', fonte: 'anton', look: 'vivido', nitidez: 45, vinheta: 0 },
    { modelo: 'centro', est: 'metal', fonte: 'bebas-neue', look: 'cinema', nitidez: 30, vinheta: 50, grao: 25, giro: 0 },
    { modelo: 'faixa', est: 'classico', fonte: 'montserrat-900', look: 'frio', nitidez: 45, vinheta: 35, luzes: ['borda'] },
    { modelo: 'limpo', est: 'etiqueta', fonte: 'montserrat-900', look: 'quente', nitidez: 40, vinheta: 30 },
    { modelo: 'impacto', est: 'neon', fonte: 'russo-one', look: 'dramatico', nitidez: 40, vinheta: 70 },
    { modelo: 'centro', est: 'duplo', fonte: 'anton', look: 'vivido', nitidez: 60, vinheta: 35 },
    { modelo: 'faixa', est: 'classico', fonte: 'anton', look: 'pb', nitidez: 50, vinheta: 50 },
  ];
  const PESSOA = [
    { modelo: 'impacto', est: '3d', fonte: 'anton', fundo: 'raios', luzes: ['brilhoTras'], contorno: true },
    { modelo: 'faixa', est: 'classico', fonte: 'montserrat-900', fundo: 'aurora', luzes: [], brilho: true },
    { modelo: 'impacto', est: 'duplo', fonte: 'archivo-black', fundo: 'synth', luzes: ['raios'], contorno: true },
    { modelo: 'impacto', est: 'classico', fonte: 'bebas-neue', fundo: 'pontos', luzes: ['luz'], contorno: true },
  ];

  // ---------- texto: o que está no bloco 4 ou o nome do vídeo, em duas linhas ----------
  const FRACAS = new Set('a o as os e é de da do das dos em no na nos nas um uma uns umas que com por pra para ao à se eu meu minha seu sua the of and to in on is my'.split(' '));
  function frase() {
    const l1 = $('#th-linha1').value.trim(), l2 = $('#th-linha2').value.trim();
    if ((l1 || l2) && !prontas.has(l1 + '|' + l2)) return [l1, l2];
    let t = String(fonte?.titulo || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[\p{Extended_Pictographic}\uFE0F*]/gu, '').replace(/_+/g, ' ').replace(/^\S+$/, (s) => s.replace(/-+/g, ' ')).split(/\s[|–—-]\s|[:;]/)[0].replace(/\s+/g, ' ').trim();
    // nome de câmera ou de aplicativo não é título
    if (!/\p{L}{3}/u.test(t) || (t.match(/\d/g) || []).length > 5 || /^(whatsapp|vid|video|vídeo|mov|img|screen|gravação de tela|obs|c0|dji|gopr)\b[\s\d]*/i.test(t) && t.split(' ').length < 4) return pronta(['SEU', '*TÍTULO*']);
    let ps = t.split(' '); const inteira = ps.length; while (ps.length > 2 && ps.join(' ').length > 42) ps.pop();
    while (ps.length > 1 && ps.length < inteira && (FRACAS.has(ps.at(-1).toLowerCase()) || /^\d+$/.test(ps.at(-1)))) ps.pop(); // cortou: não acaba em "de" nem em "em 30"
    const forte = (l) => { let k = -1; l.forEach((p, i) => { if (!FRACAS.has(p.toLowerCase()) && (k < 0 || p.length >= l[k].length)) k = i; }); return l.map((p, i) => (i === k ? `*${p}*` : p)).join(' ').slice(0, 40); };
    if (ps.length < 2) return pronta([forte(ps), '']);
    let corte = 1, menor = Infinity; // o corte que deixa as duas linhas mais parecidas, sem acabar a primeira em "de", "no"...
    for (let i = 1; i < ps.length; i++) { const a = ps.slice(0, i).join(' ').length, b = ps.slice(i).join(' ').length, d = Math.abs(a - b) + (FRACAS.has(ps[i - 1].toLowerCase()) ? 6 : 0); if (d < menor) { menor = d; corte = i; } }
    return pronta([ps.slice(0, corte).join(' ').slice(0, 40), forte(ps.slice(corte))]);
  }
  function familia(nome) { const f = FONTES.find((x) => x.arquivo.startsWith(nome)) || FONTES.find((x) => x.arquivo === 'montserrat-900.ttf') || fontePadrao(); return f ? familiaCss(f.arquivo) : ''; }

  // ---------- quadros do vídeo ----------
  const tela = (img, lado) => { const w = img.videoWidth || img.naturalWidth || img.width, h = img.videoHeight || img.naturalHeight || img.height, k = Math.min(1, lado / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d', { willReadFrequently: lado < 200 }).drawImage(img, 0, 0, c.width, c.height); return c; };
  const irPara = (v, t) => new Promise((ok) => {
    let fim = false; const pronto = () => { if (!fim) { fim = true; clearTimeout(limite); ok(); } }, limite = setTimeout(pronto, 4000);
    v.onseeked = () => { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(pronto); setTimeout(pronto, 90); }; // o "seeked" pode vir antes do quadro
    v.currentTime = TH.exato(t);
  });
  /** nitidez, luz, contraste e cor de um quadro + o resumo 8x8 que diz se dois quadros são a mesma cena */
  function medir(c) {
    const p = tela(c, 160), w = p.width, h = p.height, d = p.getContext('2d').getImageData(0, 0, w, h).data, g = new Float32Array(w * h); let soma = 0, cor = 0;
    if (!d[3]) return null; // o quadro ainda não existia
    for (let i = 0; i < g.length; i++) { const r = d[i * 4], v = d[i * 4 + 1], b = d[i * 4 + 2]; g[i] = r * 0.3 + v * 0.59 + b * 0.11; soma += g[i]; cor += Math.max(r, v, b) - Math.min(r, v, b); }
    const luz = soma / g.length; let vari = 0, bordas = 0; for (const x of g) vari += (x - luz) ** 2;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; bordas += (4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]) ** 2; }
    const m = tela(c, 160), q = document.createElement('canvas'); q.width = q.height = 8; const qx = q.getContext('2d'); qx.drawImage(m, 0, 0, 8, 8);
    const e = qx.getImageData(0, 0, 8, 8).data, resumo = []; for (let i = 0; i < 64; i++) resumo.push(e[i * 4] * 0.3 + e[i * 4 + 1] * 0.59 + e[i * 4 + 2] * 0.11);
    const contraste = Math.sqrt(vari / g.length);
    return { luz, contraste, resumo, vazio: contraste < 9, nota: Math.min(1.2, Math.log10(1 + bordas / g.length) / 3) + Math.min(1, contraste / 60) + Math.min(0.6, cor / g.length / 110) - (luz < 45 ? (45 - luz) / 30 : luz > 215 ? (luz - 215) / 25 : 0) };
  }
  const distancia = (a, b) => a.resumo.reduce((s, x, i) => s + Math.abs(x - b.resumo[i]), 0) / 64;
  async function escolherQuadros(valendo) {
    if (fonte.tipo === 'foto') return [{ foto: fonte.foto, t: null }];
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = fonte.src;
    try {
      await new Promise((ok, falha) => { v.onloadeddata = ok; v.onerror = () => falha(new Error('Não consegui abrir esse vídeo. Tente com outro arquivo ou use uma foto.')); });
      const dur = isFinite(v.duration) ? v.duration : 0, n = Math.round(Math.min(24, Math.max(8, dur * 2))), todos = [];
      for (let i = 0; i < n; i++) {
        if (!valendo()) return [];
        msg(`Olhando o vídeo: ${i + 1} de ${n} quadros…`);
        const t = Math.round(Math.max(0, Math.min(dur - 0.1, dur * (0.03 + (0.94 * (i + 0.5)) / n))) * 100) / 100;
        await irPara(v, t); let foto = tela(v, LADO), m = medir(foto);
        for (let k = 0; !m && k < 10; k++) { await new Promise((ok) => setTimeout(ok, 60)); foto = tela(v, LADO); m = medir(foto); }
        if (m) todos.push({ foto, t, ...m });
      }
      const bons = [], uteis = todos.filter((q) => !q.vazio);
      for (const q of (uteis.length ? uteis : todos).sort((a, b) => b.nota - a.nota)) if (bons.length < 12 && !bons.some((b) => distancia(b, q) < 14)) bons.push(q);
      return bons;
    } finally { v.removeAttribute('src'); v.load(); }
  }

  // ---------- rostos e recorte (no computador) ----------
  async function pedir(rota, corpo) {
    const r = await fetch('/api/recorte/' + rota, { method: 'POST', body: corpo }), d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erro || 'Não consegui recortar esta imagem.'), { semPessoa: r.status === 422 });
    return d;
  }
  /** só a pessoa da imagem → { img, caixa, toca, rosto, area } */
  async function recortar(img, avisar = () => {}) {
    const pronto = await fetch('/api/recorte/estado').then((r) => r.json()).then((d) => d.pronto, () => true);
    avisar(pronto ? 'Recortando a pessoa…' : 'Baixando o recorte de pessoa (25 MB, só na 1ª vez) e recortando…');
    const d = await pedir('pessoa', await new Promise((ok) => tela(img, 1920).toBlob(ok, 'image/png')));
    const i = new Image(); i.src = 'data:image/png;base64,' + d.png; await i.decode(); return { ...d, png: null, img: i };
  }
  async function corteDe(q) { // o recorte serve para a thumbnail? (rosto dentro, sem estar cortado dos dois lados); fica guardado no quadro
    if (q.corte !== undefined) return q.corte;
    q.corte = null;
    const r = await recortar(q.foto, msg).catch((e) => { if (e.semPessoa) return null; throw e; });
    if (!r?.rosto || r.area < 0.04 || r.area > 0.85 || (r.toca.esq && r.toca.dir)) return null;
    const c = document.createElement('canvas'); c.width = r.img.width; c.height = r.img.height; const x = c.getContext('2d'); // as imagens por cima não têm look: a cor viva vai aqui
    x.filter = 'contrast(1.1) saturate(1.2) brightness(1.04)'; x.drawImage(r.img, 0, 0); return (q.corte = { ...r, img: c });
  }

  // ---------- montar uma opção ----------
  /** o detector marca da testa ao queixo: aqui entra o cabelo e uma folga */
  const caixaRosto = (x, y, w, h) => ({ x0: x - w * 0.68, x1: x + w * 0.68, y0: y - h * 0.8, y1: y + h * 0.58 });
  /** zoom e posição da foto que deixam o rosto fora do texto */
  function enquadrar(q, modelo, W, H) {
    const deitado = W > H, area = modelo !== 'dividido' ? [0, 0, W, H] : deitado ? [W * 0.4, 0, W * 0.6, H] : [0, H * 0.36, W, H * 0.64], [ax, ay, aw, ah] = area;
    const f = q.rostos?.[0]; if (!f) return { zoom: 1, fx: 0.5, fy: 0.5, foco: null, rosto: null };
    const w = q.foto.naturalWidth || q.foto.width, h = q.foto.naturalHeight || q.foto.height, base = Math.max(aw / w, ah / h);
    const alvo = modelo === 'dividido' ? [ax + aw * 0.52, ay + ah * 0.42] : !deitado ? [W * 0.5, H * 0.33] : ['centro', 'limpo'].includes(modelo) ? [W * 0.5, H * 0.36] : [W * 0.8, H * 0.42];
    let melhor = null;
    for (let z = 1; z <= 1.7; z += 0.05) {
      if (z > 1 && f.h * h * base * z > H * 0.62) break; // rosto já enorme
      const dw = w * base * z, dh = h * base * z;
      const dx = Math.min(ax, Math.max(ax + aw - dw, alvo[0] - f.cx * dw)), dy = Math.min(ay, Math.max(ay + ah - dh, alvo[1] - f.cy * dh));
      const px = dx + f.cx * dw, py = dy + f.cy * dh, custo = Math.hypot((px - alvo[0]) / W, (py - alvo[1]) / H) + (z - 1) * 0.16;
      if (!melhor || custo < melhor.custo - 1e-6) melhor = { custo, zoom: z, fx: (ax + aw / 2 - dx) / dw, fy: (ay + ah / 2 - dy) / dh, foco: { x: px / W, y: py / H }, rosto: caixaRosto(px, py, f.w * dw, f.h * dh) };
    }
    return melhor;
  }
  /** tamanho e lugar da pessoa recortada: rosto grande do lado livre do texto, corpo saindo por baixo, lado cortado encostado na borda */
  function porPessoa(c, W, H) {
    const deitado = W > H, iw = c.img.width, ih = c.img.height, r = c.rosto, cabe = (H * (deitado ? 0.96 : 0.74)) / ih, ideal = (H * (deitado ? 0.38 : 0.22)) / (r.h * ih);
    let s = ideal > cabe ? Math.min(ideal, cabe * 2) : cabe; const solto = !c.toca.base; // solto = corpo inteiro, com os pés na foto
    s = Math.min(s, (W * (deitado ? 0.72 : 1.15)) / iw, (TH.alturaCheia() * 2) / ih);
    const larg = iw * s, alt = ih * s, espelhar = c.toca.esq && !c.toca.dir, fx = espelhar ? 1 - r.cx : r.cx, corta = c.toca.dir || espelhar;
    let x = W * (deitado ? 0.8 : 0.5) - (fx - 0.5) * larg; if (corta) x = deitado || larg < W ? W - larg / 2 : x; 
    const topo = c.toca.topo ? 0 : H * (deitado ? 0.04 : 0.2), y = alt + topo > H ? topo + alt / 2 : H - alt / 2 - (solto ? H * 0.02 : 0);
    const px = x + (fx - 0.5) * larg, py = y + (r.cy - 0.5) * alt;
    return { rosto: caixaRosto(px, py, r.w * larg, r.h * alt), x: x / W, y: y / H, tam: Math.min(200, Math.max(10, (alt / TH.alturaCheia()) * 100)), espelhar, foco: { x: px / W, y: py / H } };
  }
  const regua = document.createElement('canvas').getContext('2d');
  /** tamanho e lugar do texto principal: o maior que cabe SEM encostar no rosto (ao lado dele; se não der, embaixo ou em cima) */
  function porTexto(R, linhas, fam, rosto, W, H) {
    const deitado = W > H, base = deitado ? 128 : 150, ls = linhas.map((l) => l.replace(/\*/g, '').toUpperCase()).filter(Boolean), n = ls.length;
    regua.font = `100px "${fam}"`; const larg = Math.max(...ls.map((l, i) => (regua.measureText(l).width / 100 + 0.2) * (i ? 1.08 : 1))), altLinha = R.modelo === 'faixa' || R.est === 'etiqueta' ? 1.24 : 1.06;
    const tam = (px) => Math.min(170, Math.max(50, (px / base) * 100)), esquerda = deitado && ['impacto', 'faixa'].includes(R.modelo);
    if (R.modelo === 'dividido') return { tam: tam((deitado ? W * 0.36 : W * 0.86) / larg), pos: null };
    const chao = deitado ? H * 0.95 : H * 0.8, teto = deitado ? H * 0.05 : H * 0.14;
    if (esquerda) { // ao lado do rosto
      const livre = Math.min(W * 0.6, (rosto ? rosto.x0 : W) - W * 0.06), px = Math.min(livre / larg, (H * 0.62) / (n * altLinha), base * 1.55);
      if (px >= 66 || !rosto) return { tam: tam(px), pos: { x: 0.05, y: R.modelo === 'faixa' ? 0.62 : 0.54 } };
    }
    const baixo = rosto ? chao - rosto.y1 : H, cima = rosto ? rosto.y0 - teto : 0, emBaixo = baixo >= cima, sobra = Math.max(H * 0.1, emBaixo ? baixo : cima);
    const px = Math.min((W * (deitado ? 0.8 : 0.86)) / larg, sobra / (n * altLinha), base * 1.2), total = px * n * altLinha;
    const y = !rosto ? (deitado ? 0.8 * H : 0.62 * H) : emBaixo ? chao - total / 2 - Math.max(0, Math.min(sobra - total, H * 0.04)) : teto + total / 2;
    return { tam: tam(px), pos: { x: esquerda ? 0.05 : 0.5, y: Math.min(chao - total / 2, y) / H }, reto: true };
  }

  function montar(o, base, linhas) {
    const [W, H] = TH.tamanho(), R = o.receita, cor = o.cor, q = o.quadro, pessoa = !!R.fundo;
    const lugar = pessoa ? porPessoa(q.corte, W, H) : enquadrar(q, R.modelo, W, H), texto = porTexto(R, linhas, o.familia, lugar.rosto, W, H), fundos = TH.fundos();
    const pos = { ...(lugar.foco && { ['foco' + base.fmt]: lugar.foco }), ...(texto.pos && { ['texto' + base.fmt + R.modelo]: texto.pos }) };
    return { ...base, modelo: R.modelo, pos, fx: pessoa ? 0.5 : lugar.fx, fy: pessoa ? 0.5 : lugar.fy, textos: [], borroes: [], extras: [], look: R.look || '', luzes: R.luzes || [],
      fundo: { tipo: fundos.includes(R.fundo) ? R.fundo : 'degrade', semente: o.semente },
      camadas: pessoa ? [{ img: q.corte.img, x: lugar.x, y: lugar.y, tam: lugar.tam, giro: 0, contorno: !!R.contorno, sombra: true, brilho: !!R.brilho, espelhar: lugar.espelhar }] : [],
      principal: { fonte: o.familia, est: R.est, tam: Math.round(texto.tam), giro: R.giro ?? (R.modelo === 'dividido' ? 0 : texto.reto ? -1 : -3), cor: '#FFFFFF', dest: cor.a, contorno: '#000000' },
      controles: { ...TH.padroes(), linha1: linhas[0], linha2: linhas[1], zoom: pessoa ? 1 : Math.round(lugar.zoom * 100) / 100, nitidez: R.nitidez ?? 0, vinheta: R.vinheta ?? 30, grao: R.grao ?? 0, foco: 0, 'cor-painel': cor.a, 'cor-fx': cor.b, 'fundo-c1': cor.f1, 'fundo-c2': cor.f2 },
      projeto: fonte.projeto, arquivo: pessoa ? '' : fonte.arquivo, nomeVideo: pessoa ? '' : fonte.nomeVideo,
      ...(pessoa ? { origem: 'fundo', src: '', tempo: 0, quadro: false, foto: null } : fonte.tipo === 'foto' ? { origem: fonte.origem, src: fonte.src, tempo: fonte.tempo, quadro: false, foto: fonte.foto } : { origem: fonte.origem, src: fonte.src, tempo: q.t, quadro: true, foto: null }) };
  }
  let desenho = 0;
  async function mostrar() { // (re)desenha as opções no formato e com o texto de agora; uma por vez, para a tela não travar
    const minha = ++desenho, linhas = frase(), feitas = [];
    await Promise.all([...new Set(lista.map((o) => o.familia))].map((f) => document.fonts.load(`100px "${f}"`).catch(() => {})));
    for (const [i, o] of lista.entries()) {
      await new Promise((ok) => setTimeout(ok)); if (minha !== desenho) return;
      const r = montar(o, TH.retratar(), linhas), b = document.createElement('button');
      b.type = 'button'; b.className = 'th-opcao' + (o.escolhida ? ' sel' : ''); b.title = 'Usar esta opção'; b.setAttribute('aria-label', `Usar a opção ${i + 1}`); b.append(TH.pintar(r, o.quadro.foto, 480));
      b.onclick = () => { // monta de novo na hora: o texto ou o formato podem ter mudado
        const antes = b.getBoundingClientRect().top;
        for (const x of lista) x.escolhida = x === o; $$('.th-opcao', caixa).forEach((x) => x.classList.toggle('sel', x === b));
        TH.aplicarRetrato(montar(o, TH.retratar(), frase())); msg('Está na thumbnail: mude o texto (bloco 4) e o que quiser. Ctrl+Z volta para o que estava antes.');
        let rolo = caixa.parentElement; while (rolo && !(rolo.scrollHeight > rolo.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(rolo).overflowY))) rolo = rolo.parentElement;
        (rolo || document.scrollingElement).scrollBy({ top: b.getBoundingClientRect().top - antes, behavior: 'instant' }); // o bloco de cima muda de altura: a lista fica parada embaixo do mouse
      };
      feitas.push(b);
    }
    caixa.classList.toggle('em-pe', TH.formato() === '9x16'); caixa.replaceChildren(...feitas);
  }
  const repintar = (ms) => { if (lista.length && !gerando) { clearTimeout(repintar.t); repintar.t = setTimeout(mostrar, ms); } };
  $('#th-formato').addEventListener('click', () => repintar(30));
  for (const s of ['#th-linha1', '#th-linha2']) $(s).addEventListener('input', () => repintar(450));

  // ---------- gerar ----------
  function limpar() { vez++; desenho++; fonte = null; lista = []; rodada = 0; caixa.replaceChildren(); botao.textContent = '⚡ Gerar opções'; }
  function acharFonte() { // o vídeo ou a foto da thumbnail; com uma opção de fundo pronto na tela, continua valendo o vídeo de onde ela saiu
    const r = TH.retratar(), nova = r.src && r.quadro ? { tipo: 'video', chave: r.src } : r.foto ? { tipo: 'foto', chave: r.foto, foto: r.foto, tempo: r.tempo } : null;
    if (!nova) return r.origem === 'fundo' && fonte && fonte.projeto === r.projeto ? fonte : null;
    if (fonte?.chave === nova.chave) return fonte;
    const p = PROJETOS.find((x) => x.id === r.projeto);
    return { ...nova, origem: r.origem, projeto: r.projeto, arquivo: r.arquivo, src: r.src, nomeVideo: r.nomeVideo, titulo: p?.titulo || r.nomeVideo.replace(/^·\s*/, ''), quadros: null };
  }
  botao.onclick = async () => {
    if (gerando) return;
    const f = acharFonte(); if (!f) return msg('Escolha antes um vídeo ou uma foto (acima).', true);
    if (f !== fonte) { limpar(); fonte = f; }
    const minha = ++vez, valendo = () => minha === vez; let aviso = '';
    gerando = true; botao.disabled = true;
    try {
      if (!f.quadros) {
        const qs = await escolherQuadros(valendo); if (!valendo()) return;
        if (!qs.length) throw new Error('Não achei nenhum quadro para usar nesse vídeo.');
        msg('Procurando rostos…');
        try { const { rostos } = await pedir('rostos', JSON.stringify({ imagens: qs.map((q) => tela(q.foto, 640).toDataURL('image/jpeg', 0.9)) })); qs.forEach((q, i) => { q.rostos = rostos[i] || []; }); } catch {}
        if (!valendo()) return;
        // rosto de bom tamanho vale mais que nitidez; rosto cortado pela borda, menos
        for (const q of qs) { const r = q.rostos?.[0]; q.temRosto = !!r && r.h > 0.1; if (q.temRosto) q.nota = (q.nota || 0) + 0.8 + Math.min(0.35, r.h) * 2 - (r.cx - r.w / 2 < 0.02 || r.cx + r.w / 2 > 0.98 || r.cy - r.h / 2 < 0 ? 0.8 : 0); }
        // o melhor primeiro; depois, o que junta nota boa e cena diferente das que já entraram
        f.quadros = []; const falta = [...qs], valor = (q) => (q.nota || 0) + (q.resumo && f.quadros.length ? Math.min(1, Math.min(...f.quadros.map((e) => distancia(e, q))) / 45) : 0);
        while (falta.length && f.quadros.length < 9) { falta.sort((a, b) => valor(b) - valor(a)); f.quadros.push(falta.shift()); }
      }
      // até 2 pessoas recortadas por rodada, de quadros diferentes
      const comRosto = f.quadros.filter((q) => q.temRosto), cortes = [];
      for (let i = 0; i < comRosto.length && i < 4 && cortes.length < 2 && !aviso; i += 2) { // de dois em dois, ao mesmo tempo
        const dupla = [...new Set([0, 1].map((k) => comRosto[(rodada * 2 + i + k) % comRosto.length]))];
        await Promise.all(dupla.map(async (q) => { try { if (await corteDe(q) && !cortes.includes(q)) cortes.push(q); } catch (e) { q.corte = undefined; aviso = ' Sem o recorte da pessoa: ' + e.message; } }));
        if (!valendo()) return;
      }
      msg('Montando as opções…');
      const nova = [], por = cortes.length ? 3 : 0; let k = 0;
      for (let i = 0; i < QUANTAS; i++) {
        const pessoa = por && i % 2 === 0, n = rodada * (pessoa ? por : QUANTAS - por) + (pessoa ? i / 2 : k++), l = pessoa ? PESSOA : FOTO, receita = l[n % l.length];
        nova.push({ receita, quadro: pessoa ? cortes[(i / 2) % cortes.length] : f.quadros[n % f.quadros.length], cor: CORES[(i + rodada * 2 + Math.floor(rodada / 5)) % CORES.length], semente: rodada * 6 + i + 1, familia: familia(receita.fonte) });
      }
      lista = nova; await mostrar(); if (!valendo()) return;
      rodada++; botao.textContent = '⚡ Gerar outras 6'; msg(`Clique na que você mais gostou. Escolher uma troca o que está na thumbnail (Ctrl+Z volta).${aviso}`);
    } catch (e) { if (valendo()) msg(e.message, true); }
    finally { gerando = false; botao.disabled = false; }
  };
  // outro vídeo ou outra foto: as opções antigas não valem mais
  $('#th-video').addEventListener('loadstart', () => { const s = $('#th-video').getAttribute('src'); if (s && fonte && s !== fonte.src) { limpar(); msg(''); } });

  // ---------- recortar a pessoa (bloco 6) ----------
  const avisoCorte = (t, erro = false) => { const m = $('#th-recortar-msg'); m.textContent = t; m.classList.toggle('escondido', !t); m.style.color = erro ? 'var(--vermelho)' : ''; };
  async function comBotao(b, fazer) { b.disabled = true; try { await fazer(); } catch (e) { avisoCorte(e.message, true); } finally { b.disabled = false; } }
  $('#th-recortar').onclick = () => comBotao($('#th-recortar'), async () => {
    const f = TH.fotoNaTela(); if (!f) return avisoCorte('Escolha antes um vídeo ou uma foto (bloco 1).', true);
    const r = await recortar(f.img, avisoCorte), b = r.caixa, [W, H] = TH.tamanho();
    TH.novaCamada(r.img, { x: (f.dx + (b.x + b.w / 2) * f.dw) / W, y: (f.dy + (b.y + b.h / 2) * f.dh) / H }, { tam: Math.min(200, Math.max(10, ((b.h * f.dh) / TH.alturaCheia()) * 100)) });
    avisoCorte('Pronto: a pessoa está por cima, no mesmo lugar. Agora dá para trocar o fundo (bloco 1 > Fundo pronto), mudar o tamanho e arrastar.');
  });
  $('#th-camada-fundo').onclick = () => comBotao($('#th-camada-fundo'), async () => {
    const c = TH.camadaEscolhida(); if (!c) return;
    const r = await recortar(c.img, avisoCorte), b = r.caixa, [W, H] = TH.tamanho(), alt = (TH.alturaCheia() * c.tam) / 100, larg = (alt * c.img.width) / c.img.height, a = (c.giro * Math.PI) / 180;
    const dx = (b.x + b.w / 2 - 0.5) * larg * (c.espelhar ? -1 : 1), dy = (b.y + b.h / 2 - 0.5) * alt; // a pessoa fica onde estava
    Object.assign(c, { img: r.img, x: c.x + (dx * Math.cos(a) - dy * Math.sin(a)) / W, y: c.y + (dx * Math.sin(a) + dy * Math.cos(a)) / H, tam: Math.max(10, c.tam * b.h) });
    TH.camadaMudou(); avisoCorte('Pronto: ficou só a pessoa desta imagem.');
  });
  return { outraImagem() { if (fonte) { limpar(); msg(''); } } };
})();
