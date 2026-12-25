// =====================================================================================
// VolktraEditor — Thumbnail: "✨ Criar com IA" (servidor: interface\imagem-ia.mjs)
// O usuário descreve a imagem, pode anexar imagens de apoio, e a IA dele desenha. A imagem entra de fundo na thumbnail (TH, ferramentas.js).
// =====================================================================================
const TI = window.TI = (() => {
  const MAX = 4, el = (id) => $('#th-ia-' + id);
  let apoios = [], ias = null, atual = null, pedindo = null, relogio = null; // atual = imagem criada que está de fundo ({ nome, url })

  const msg = (t, erro = false) => { el('msg').textContent = t; el('msg').style.color = erro ? 'var(--vermelho)' : ''; };
  const abrirImagem = async (url) => { const img = new Image(); img.src = url; await img.decode(); return img; };

  // ---------- imagens de apoio ----------
  const dadosDe = (img) => { // vai reduzida (carregarImagem: até 1600 px); PNG mantém o fundo transparente do recorte
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    const png = c.toDataURL('image/png'); return png.length < 6_000_000 ? png : c.toDataURL('image/jpeg', 0.9);
  };
  async function anexar(arqs) {
    for (const f of arqs) {
      if (apoios.length >= MAX) { msg(`São no máximo ${MAX} imagens de apoio.`, true); break; }
      try { apoios.push({ nome: f.name, dados: dadosDe(await TH.carregarImagem(f)) }); } catch { msg(`Não consegui abrir ${f.name}.`, true); }
    }
    listarApoios();
  }
  function listarApoios() {
    el('apoios').innerHTML = apoios.map((a, i) => `<button type="button" class="th-camada-item" data-i="${i}" title="${esc(a.nome)} (clique para tirar)" aria-label="Tirar a imagem de apoio ${i + 1}"><img src="${a.dados}" alt=""><small>${i + 1}</small><i>✕</i></button>`).join('');
  }
  el('apoios').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { apoios.splice(+b.dataset.i, 1); listarApoios(); } });
  ligarSoltar(el('soltar'), ehImagem, true, anexar);
  el('pedido').addEventListener('paste', (e) => { // colar um print no pedido = imagem de apoio
    const arqs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (arqs.length) { e.preventDefault(); anexar(arqs); }
  });

  // ---------- quem desenha ----------
  const escolhida = () => ias?.find((x) => x.id === el('qual').value);
  function conferir() {
    if (pedindo) return;
    const ia = escolhida();
    el('aviso').textContent = ia?.aviso || '';
    travarBotao(el('criar'), !ias ? 'Conferindo as suas IAs…'
      : !ia?.instalado ? `O ${ia?.nome || 'Antigravity'} não está instalado. Instale em Configurações > Assistentes de IA (o Antigravity tem plano grátis).`
        : !ia.conectado ? `Entre na sua conta do ${ia.nome} em Configurações > Assistentes de IA.`
          : !el('pedido').value.trim() ? 'Descreva a imagem que você quer.' : null);
  }
  async function carregarIAs() {
    try {
      const d = await (await fetch('/api/imagem-ia/ias')).json(), antes = el('qual').value;
      ias = d.ias;
      el('qual').innerHTML = ias.map((x) => `<option value="${esc(x.id)}">${esc(x.nome)} — ${esc(x.faz)}${!x.instalado ? ' (não instalado)' : !x.conectado ? ' (sem conta conectada)' : ''}</option>`).join('');
      const pronta = (id) => ias.some((x) => x.id === id && x.instalado && x.conectado);
      el('qual').value = [antes, d.escolhida, ...ias.map((x) => x.id)].find(pronta) || ias[0].id;
    } catch { msg('Não consegui conferir as suas IAs. Feche e abra o programa.', true); }
    conferir();
  }
  el('qual').addEventListener('change', conferir);
  el('pedido').addEventListener('input', conferir);

  // ---------- imagens já criadas ----------
  async function listar() {
    let l = []; try { l = await (await fetch('/api/imagem-ia/lista')).json(); } catch {}
    el('galeria').classList.toggle('escondido', !l.length);
    el('lista').innerHTML = l.map((x) => `<div class="th-ia-item${atual?.nome === x.nome ? ' sel' : ''}" data-nome="${esc(x.nome)}" data-url="${esc(x.url)}">
      <button type="button" class="th-ia-foto" data-a="fundo" title="${esc(x.pedido || 'Usar de fundo')}" aria-label="Usar de fundo: ${esc(x.pedido)}"><img src="${esc(x.url)}" alt="" loading="lazy"></button>
      <div><button type="button" class="chip" data-a="cima" title="Entra como imagem por cima do fundo atual">＋ Por cima</button><button type="button" class="chip" data-a="apagar" title="Mandar para a Lixeira" aria-label="Apagar">🗑</button></div></div>`).join('');
  }
  async function usarDeFundo(x) {
    const img = await abrirImagem(x.url); img.criada = x; // marcada: o desfazer da thumbnail sabe que é uma imagem da IA
    TH.usarFoto(img); lembrarAtual(x);
  }
  function lembrarAtual(x) {
    atual = x; el('base-linha').classList.remove('escondido');
    $$('.th-ia-item', el('lista')).forEach((d) => d.classList.toggle('sel', d.dataset.nome === x.nome));
  }
  function esquecerAtual() { atual = null; el('base').checked = false; el('base-linha').classList.add('escondido'); }
  el('lista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'), item = b?.closest('.th-ia-item'); if (!item) return;
    const x = { nome: item.dataset.nome, url: item.dataset.url };
    try {
      if (b.dataset.a === 'fundo') await usarDeFundo(x);
      if (b.dataset.a === 'cima') TH.novaCamada(await abrirImagem(x.url), null, { contorno: false });
      if (b.dataset.a === 'apagar') {
        if (!await confirmar('Apagar esta imagem?\n\nEla vai para a Lixeira. As thumbnails já salvas não mudam.')) return;
        const r = await fetch(x.url, { method: 'DELETE' });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui apagar.');
        if (atual?.nome === x.nome) esquecerAtual();
        await listar();
      }
    } catch (er) { msg(er.message || 'Não consegui abrir essa imagem.', true); }
  });

  // ---------- criar ----------
  function ocupar(sim) {
    clearInterval(relogio); el('criar').disabled = sim; el('cancelar').classList.toggle('escondido', !sim);
    el('criar').textContent = sim ? 'Criando…' : '✨ Criar imagem';
  }
  el('cancelar').onclick = () => pedindo?.abort();
  el('criar').onclick = async () => {
    if (pedindo || el('criar').classList.contains('travado')) return;
    pedindo = new AbortController(); ocupar(true);
    const inicio = Date.now(); let etapa = 'Chamando a IA...', imagem = null, erro = null;
    const mostrar = () => msg(`${etapa} ${Math.round((Date.now() - inicio) / 1000)} s`);
    mostrar(); relogio = setInterval(mostrar, 1000);
    try {
      const r = await fetch('/api/imagem-ia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: pedindo.signal,
        body: JSON.stringify({ pedido: el('pedido').value.trim(), formato: TH.formato(), ia: el('qual').value, apoios, base: atual && el('base').checked ? atual.nome : undefined }) });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui criar a imagem.');
      const leitor = r.body.getReader(), dec = new TextDecoder(); let resto = '';
      for (;;) {
        const { value, done } = await leitor.read(); if (done) break;
        resto += dec.decode(value, { stream: true });
        const linhas = resto.split('\n'); resto = linhas.pop();
        for (const l of linhas) {
          let ev; try { ev = JSON.parse(l); } catch { continue; }
          if (ev.tipo === 'etapa') { etapa = ev.txt; mostrar(); }
          if (ev.tipo === 'fim') imagem = ev.imagem;
          if (ev.tipo === 'erro') erro = ev.erro;
        }
      }
      if (erro) throw new Error(erro);
      if (!imagem) throw new Error('A conexão com o programa caiu antes de a imagem ficar pronta. Tente de novo.');
      clearInterval(relogio);
      await usarDeFundo(imagem); await listar();
      msg(`Pronta em ${Math.round((Date.now() - inicio) / 1000)} s e já está de fundo. Agora ponha o texto (bloco 4) e salve.`);
    } catch (e) {
      clearInterval(relogio);
      if (e.name === 'AbortError') msg('Cancelado.'); else msg(e.message, true);
    } finally { pedindo = null; ocupar(false); conferir(); }
  };

  // outra foto entrou no lugar (vídeo, anexo, fundo pronto): não há mais "imagem atual" para mudar
  $('#th-origem').addEventListener('click', (e) => { const b = e.target.closest('.th-origem'); if (b && b.dataset.v !== 'ia') esquecerAtual(); });
  // desfazer/refazer da thumbnail: "mudar só um detalhe" vale para a imagem que voltou
  const aoVoltar = (foto) => { if (foto?.criada) lembrarAtual(foto.criada); else esquecerAtual(); };
  return { aoVoltar, abrir() { conferir(); listar(); carregarIAs(); } };
})();
