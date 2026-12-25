// =====================================================================================
// VolktraEditor — tela GERAR VOZ: texto → narração no próprio computador (servidor: interface\gerar-voz.mjs, motor\gerar-voz.mjs)
// Carregado depois do script principal: usa $, $$, esc, tempo, slug, irPara, valorUnico, escolherUnico, travarBotao, N, T, AN e V.
// =====================================================================================
const GV = window.GV = (() => {
  const el = (id) => $('#gv-' + id), CHAVE = 'volktra-gerar-voz', LETRAS_POR_S = 15;
  let est = null, voz = '', personagens = [], id = null, dados = null, relogio = null, destino = null, tocandoAmostra = null, ateOnde = null;
  const naTela = () => $('#tela-gerarvoz').classList.contains('ativa');
  const pedir = async (rota, metodo = 'GET', corpo) => {
    let r; try { r = await fetch('/api/gerar-voz' + rota, { method: metodo, ...(corpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}) }); } catch { throw new Error('Sem conexão com o VolktraEditor. Feche esta janela, espere uns 30 segundos e abra de novo.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || (r.status === 404 ? 'O programa aberto é de antes desta novidade. Feche, espere uns 30 segundos e abra de novo.' : 'Não deu certo. Tente de novo.'));
    return d;
  };
  const erro = (t = '') => { el('erro').textContent = t; };
  const modo = () => valorUnico(el('modo')) || 'uma';
  const nomeVoz = (v) => est?.vozes.find((x) => x.id === v)?.nome || v;

  // ---------- amostras (vêm com o programa: dá para ouvir antes de baixar as vozes) ----------
  const amostra = new Audio(); amostra.onended = () => pararAmostra();
  function pararAmostra() { amostra.pause(); tocandoAmostra = null; $$('#tela-gerarvoz .gv-ouvir').forEach((b) => { b.textContent = '▶'; }); }
  function ouvir(v) {
    const era = tocandoAmostra === v; pararAmostra(); if (era) return;
    el('audio').pause(); tocandoAmostra = v; amostra.src = `/vozes-ia/${v}.mp3`; amostra.play().catch(() => pararAmostra());
    $$(`#tela-gerarvoz .gv-ouvir[data-ouvir="${v}"]`).forEach((b) => { b.textContent = '■'; });
  }

  // ---------- quem fala ----------
  function desenharVozes() {
    el('vozes').innerHTML = (est?.vozes || []).map((v) => `<div class="gv-voz ${v.id === voz ? 'sel' : ''}"><button type="button" class="gv-escolher" data-voz="${v.id}" aria-pressed="${v.id === voz}"><b>${esc(v.nome)}</b><small>${esc(v.desc || '')}</small></button><button type="button" class="gv-ouvir" data-ouvir="${v.id}" title="Ouvir a voz ${esc(v.nome)}" aria-label="Ouvir a voz ${esc(v.nome)}">▶</button></div>`).join('');
  }
  function desenharPersonagens() {
    el('personagens').innerHTML = personagens.length ? personagens.map((p, i) => `<div class="gv-pers"><b>${esc(p.nome)}</b><small>${p.falas} ${p.falas === 1 ? 'fala' : 'falas'}</small><select class="campo" data-i="${i}" aria-label="Voz de ${esc(p.nome)}">${est.vozes.map((v) => `<option value="${v.id}" ${v.id === p.voz ? 'selected' : ''}>${esc(v.nome)} · ${esc(v.desc || '')}</option>`).join('')}</select><button type="button" class="gv-ouvir" data-ouvir="${p.voz}" title="Ouvir esta voz" aria-label="Ouvir a voz de ${esc(p.nome)}">▶</button></div>`).join('')
      : '<p class="dica">Escreva o nome de quem fala antes de cada fala: <b>MARIA: Você ouviu isso?</b></p>';
  }
  let achando = null;
  async function acharPersonagens() {
    clearTimeout(achando); if (modo() !== 'personagens' || !est) return;
    let l = []; try { const r = await fetch('/api/personagens/roteiro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roteiro: el('texto').value }) }); l = (await r.json()).personagens || []; } catch {}
    const livres = est.vozes.map((v) => v.id), jaTem = new Map(personagens.map((p) => [p.id, p.voz])), feminino = /a$/i;
    personagens = l.map((p) => {
      let v = jaTem.get(p.id); // quem já tinha voz fica com ela; nome novo ganha uma que ninguém está usando (terminado em "a" = feminina, é só um palpite)
      if (!v) { const usadas = new Set(jaTem.values()), tipo = feminino.test(p.nome.trim()) ? 'F' : 'M'; v = livres.find((x) => x[0] === tipo && !usadas.has(x)) || livres.find((x) => !usadas.has(x)) || est.padrao; }
      jaTem.set(p.id, v); return { ...p, voz: v };
    });
    desenharPersonagens(); conferir();
  }
  function mostrarModo() { const p = modo() === 'personagens'; el('vozes').classList.toggle('escondido', p); el('personagens').classList.toggle('escondido', !p); if (p) acharPersonagens(); conferir(); }

  // ---------- formulário ----------
  const texto = () => el('texto').value;
  function conferir() {
    const n = texto().trim().length, seg = n / LETRAS_POR_S / (+el('vel').value / 1.05);
    el('conta').textContent = n ? `Mais ou menos ${seg < 60 ? Math.max(1, Math.round(seg)) + ' s' : tempo(seg) + ' min'} de fala` : '';
    el('vel-txt').textContent = (+el('vel').value).toFixed(2).replace('.', ',') + '×';
    if (dados?.andamento) return;
    travarBotao(el('gerar'), !est ? 'Abrindo…' : !est.pronto ? 'Baixe as vozes primeiro, no alto desta tela.' : !n ? 'Escreva o texto da narração.' : modo() === 'personagens' && !personagens.length ? 'Ponha o nome de quem fala antes de cada fala.' : null);
  }
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify({ voz, vel: el('vel').value, texto: texto().slice(0, 60000), nome: el('nome').value })); } catch {} }
  const lerPron = () => Object.fromEntries(el('pron').value.split('\n').map((l) => l.split('=').map((x) => x.trim())).filter(([a, b]) => a && b));
  async function salvarPron() { try { est.pronuncias = (await pedir('/pronuncias', 'PUT', lerPron())).pronuncias; el('pron-msg').textContent = '✓ Guardado: vale a partir da próxima vez que gerar'; } catch (e) { el('pron-msg').textContent = e.message; } }

  // ---------- baixar as vozes ----------
  function desenharBaixa() {
    el('baixar-bloco').classList.toggle('escondido', !est || est.pronto);
    if (!est || est.pronto) return;
    el('baixar').classList.toggle('escondido', !!est.baixando); el('baixa-parar').classList.toggle('escondido', !est.baixando); el('baixa-barra').classList.toggle('escondido', !est.baixando);
    if (est.baixando) $('i', el('baixa-barra')).style.width = est.baixando.pct + '%';
    el('baixa-msg').textContent = est.baixando ? `Baixando: ${est.baixando.pct}%. Pode usar o resto do programa enquanto isso.` : est.erro || '';
  }
  async function carregar() {
    clearTimeout(relogio);
    try { est = await pedir('/estado'); } catch (e) { return erro(e.message); }
    if (!est.vozes.some((v) => v.id === voz)) voz = est.padrao;
    desenharBaixa(); desenharVozes(); if (modo() === 'personagens') desenharPersonagens(); conferir();
    if (document.activeElement !== el('pron')) el('pron').value = Object.entries(est.pronuncias).map(([a, b]) => `${a} = ${b}`).join('\n');
    if (est.baixando && naTela()) relogio = setTimeout(carregar, 1000);
  }
  el('baixar').onclick = async () => { try { await pedir('/baixar', 'POST'); } catch (e) { return erro(e.message); } carregar(); };
  el('baixa-parar').onclick = async () => { await pedir('/baixar/parar', 'POST').catch(() => {}); setTimeout(carregar, 400); };

  // ---------- gerar e acompanhar ----------
  const linkAudio = (ext, baixar = false) => `/vozes/${id}/voz_gerada.${ext}?${baixar ? 'baixar&' : ''}v=${encodeURIComponent(dados?.fala.feitoEm || '')}`;
  function andamento(a) {
    el('andamento').classList.toggle('escondido', !a); el('gerar').disabled = !!a; $('span', el('gerar')).textContent = a ? 'Gerando…' : id ? 'Gerar de novo' : 'Gerar voz';
    if (!a) return conferir();
    $('i', el('andamento')).style.width = a.total ? Math.max(3, (a.feitas / a.total) * 100) + '%' : '3%';
    $('small', el('andamento')).textContent = a.texto + (a.total > 1 && a.feitas ? ` · ${a.feitas} de ${a.total} frases` : '…');
  }
  async function acompanhar() {
    clearTimeout(acompanhar.t); if (!id) return;
    const meu = id; let d; try { d = await pedir('/' + id); } catch (e) { andamento(null); return erro(e.message); }
    if (meu !== id) return;
    const antes = dados; dados = d; andamento(d.andamento); erro(d.erro || '');
    $$('#gv-falas .gv-nova').forEach((b) => { b.disabled = !!d.andamento; });
    if (d.andamento) { acompanhar.t = setTimeout(acompanhar, 500); return; }
    if (d.fala.feitoEm && (antes?.fala.feitoEm !== d.fala.feitoEm || antes?.id !== d.id || el('resultado').classList.contains('escondido'))) mostrar(antes?.id === d.id && !el('resultado').classList.contains('escondido'));
    listar();
  }
  async function gerar() {
    erro(); pararAmostra(); el('audio').pause();
    const nome = el('nome').value.trim() || texto().trim().split(/\s+/).slice(0, 5).join(' ').replace(/[.,!?:;]+$/, '');
    try {
      const d = await pedir('', 'POST', { id, titulo: nome, texto: texto(), modo: modo(), voz, personagens: modo() === 'personagens' ? personagens.map(({ id: i, nome: n, voz: v }) => ({ id: i, nome: n, voz: v })) : [], velocidade: +el('vel').value });
      if (!el('nome').value.trim()) el('nome').value = nome;
      if (d.id !== id) { id = d.id; dados = null; el('resultado').classList.add('escondido'); }
      guardar(); acompanhar();
    } catch (e) { erro(e.message); }
  }
  el('gerar').onclick = () => { if (!el('gerar').classList.contains('travado')) gerar(); };
  el('parar').onclick = async () => { if (!id) return; await pedir(`/${id}/parar`, 'POST').catch(() => {}); acompanhar(); };

  // ---------- resultado ----------
  function mostrar(aqui) {
    const f = dados.fala, a = el('audio'), onde = aqui ? a.currentTime : 0;
    el('resultado').classList.remove('escondido'); a.src = linkAudio('mp3'); a.currentTime = onde;
    el('info').textContent = `${tempo(f.duracao)} · ${f.falas.length} ${f.falas.length === 1 ? 'frase' : 'frases'} · ${f.modo === 'personagens' ? f.personagens.map((p) => `${p.nome}: ${nomeVoz(p.voz)}`).join(', ') : nomeVoz(f.voz)}`;
    el('mp3').href = linkAudio('mp3', true); el('wav').href = linkAudio('wav', true);
    el('falas').innerHTML = f.falas.map((x) => `<div class="gv-fala" data-n="${x.n}"><button type="button" class="gv-tocar" title="Ouvir só esta frase" aria-label="Ouvir a frase ${x.n}">▶</button><div class="gv-fala-txt">${f.modo === 'personagens' ? `<small>${esc(f.personagens.find((p) => p.id === x.quem)?.nome || '')}</small>` : ''}<textarea class="campo" rows="1" maxlength="600" aria-label="Texto da frase ${x.n}">${esc(x.txt)}</textarea></div><button type="button" class="botao fantasma gv-nova">↻ Outra versão</button></div>`).join('');
    $$('#gv-falas textarea').forEach(ajustarAltura);
    const principal = { animado: 'Usar no vídeo animado', novo: 'Usar no vídeo + narração', tutorial: 'Usar no tutorial' };
    for (const [d, b] of Object.entries({ animado: el('usar-animado'), novo: el('usar-novo'), tutorial: el('usar-tutorial') })) { b.classList.toggle('fantasma', (destino || 'animado') !== d); b.textContent = principal[d] + ' →'; }
    if (!aqui) el('resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const ajustarAltura = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  const falaDe = (alvo) => { const l = alvo.closest('.gv-fala'); return { l, f: dados.fala.falas.find((x) => x.n === +l.dataset.n), txt: $('textarea', l).value.trim() }; };
  el('falas').addEventListener('input', (e) => { ajustarAltura(e.target); const { l, f, txt } = falaDe(e.target); $('.gv-nova', l).textContent = txt !== f.txt ? '✓ Gerar com este texto' : '↻ Outra versão'; });
  el('falas').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const { l, f, txt } = falaDe(b), a = el('audio');
    if (b.classList.contains('gv-tocar')) { pararAmostra(); if (!a.paused && ateOnde === f.t1) { a.pause(); return; } a.currentTime = Math.max(0, f.t0 - 0.03); ateOnde = f.t1; a.play().catch(() => {}); return; }
    a.pause(); l.classList.add('gerando');
    try { await pedir(`/${id}/fala/${f.n}`, 'POST', { txt }); acompanhar(); } catch (x) { l.classList.remove('gerando'); erro(x.message); }
  });
  el('audio').addEventListener('timeupdate', () => {
    const a = el('audio'); if (ateOnde && a.currentTime >= ateOnde) { a.pause(); ateOnde = null; }
    for (const l of $$('#gv-falas .gv-fala')) { const f = dados?.fala.falas.find((x) => x.n === +l.dataset.n); l.classList.toggle('agora', !a.paused && !!f && a.currentTime >= f.t0 - 0.05 && a.currentTime < f.t1); }
  });
  el('audio').addEventListener('seeking', () => { const a = el('audio'); if (ateOnde && a.currentTime > ateOnde) ateOnde = null; });
  el('audio').addEventListener('pause', () => $$('#gv-falas .agora').forEach((l) => l.classList.remove('agora')));

  /** leva a narração para um formulário de vídeo, como se o usuário tivesse anexado o arquivo */
  async function usar(tela) {
    const f = dados.fala; el('audio').pause();
    let b; try { const r = await fetch(linkAudio('mp3')); if (!r.ok) throw 0; b = await r.blob(); } catch { return erro('Não achei o áudio. Clique em "Gerar de novo".'); }
    const arquivo = new File([b], `voz-gerada-${id}.mp3`, { type: 'audio/mpeg' }); // o começo do nome conta ao pedido que a voz é gerada (vozGerada)
    irPara(tela); ({ animado: AN, novo: N, tutorial: T })[tela].receberNarracao(arquivo, { texto: f.texto, titulo: f.titulo, personagens: f.modo === 'personagens' ? f.personagens : null });
  }
  el('usar-animado').onclick = () => usar('animado'); el('usar-novo').onclick = () => usar('novo'); el('usar-tutorial').onclick = () => usar('tutorial');
  el('aprimorar').onclick = async () => { const meu = id; el('audio').pause(); irPara('voz'); await V.carregarVozes(); $(`#v-lista [data-abrir="${meu}"]`)?.click(); };
  el('abrir').onclick = () => fetch(`/api/vozes/${id}/abrir`, { method: 'POST' });

  // ---------- já geradas ----------
  async function listar() {
    let l = []; try { l = (await (await fetch('/api/vozes')).json()).filter((x) => x.gerada && x.original); } catch {}
    trocarHtml(el('lista'), l.length ? l.map((p) => `<div class="voz-item"><div class="arq-info"><div class="arq-nome">${esc(p.titulo)}</div><div class="arq-meta">${new Date(p.criadoEm).toLocaleDateString('pt-BR')}</div></div><audio controls preload="none" src="/vozes/${p.id}/voz_gerada.mp3"></audio><button class="botao" data-id="${esc(p.id)}">Abrir</button></div>`).join('') : '<div class="vazio" style="padding:30px">Nenhuma voz gerada ainda.</div>');
  }
  el('lista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    let d; try { d = await pedir('/' + b.dataset.id); } catch (x) { return erro(x.message); }
    id = b.dataset.id; dados = null; el('resultado').classList.add('escondido'); porFala(d.fala); acompanhar();
  });
  function porFala(f) {
    el('nome').value = f.titulo; el('texto').value = f.texto; voz = f.voz; el('vel').value = f.velocidade;
    personagens = f.personagens.map((p) => ({ ...p, falas: f.falas.filter((x) => x.quem === p.id).length }));
    escolherUnico(el('modo'), f.modo); desenharVozes(); mostrarModo();
  }
  function nova({ texto: t = '', titulo = '' } = {}) {
    id = null; dados = null; personagens = []; el('audio').pause(); el('resultado').classList.add('escondido'); el('nome').value = titulo; el('texto').value = t; erro(); andamento(null); mostrarModo();
  }
  el('nova').onclick = () => { nova(); destino = null; $('main').scrollTo(0, 0); el('texto').focus(); };

  // ---------- eventos do formulário ----------
  $('#tela-gerarvoz').addEventListener('click', (e) => {
    const o = e.target.closest('.gv-ouvir'); if (o) return ouvir(o.dataset.ouvir);
    const v = e.target.closest('.gv-escolher'); if (v) { voz = v.dataset.voz; $$('#gv-vozes .gv-voz').forEach((x) => { const s = $('.gv-escolher', x).dataset.voz === voz; x.classList.toggle('sel', s); $('.gv-escolher', x).setAttribute('aria-pressed', s); }); guardar(); }
    const p = e.target.closest('[data-por]'); if (p) { const t = el('texto'), i = t.selectionStart ?? t.value.length; t.setRangeText(p.dataset.por, i, t.selectionEnd ?? i, 'end'); t.focus(); t.dispatchEvent(new Event('input')); }
  });
  $$('.chip', el('modo')).forEach((c) => c.addEventListener('click', () => { escolherUnico(el('modo'), c.dataset.v); mostrarModo(); }));
  el('personagens').addEventListener('change', (e) => { if (e.target.dataset.i !== undefined) { personagens[+e.target.dataset.i].voz = e.target.value; desenharPersonagens(); } });
  el('texto').addEventListener('input', () => { conferir(); guardar(); clearTimeout(achando); achando = setTimeout(acharPersonagens, 500); });
  el('nome').addEventListener('input', guardar); el('vel').addEventListener('input', () => { conferir(); guardar(); });
  el('pron').addEventListener('change', salvarPron); el('pron').addEventListener('input', () => { el('pron-msg').textContent = ''; });
  el('projeto').onchange = async () => { const p = el('projeto').value; if (!p) return; try { const d = await (await fetch(`/api/projetos/${p}/roteiro`)).json(); el('texto').value = d.roteiro || ''; el('texto').dispatchEvent(new Event('input')); } catch {} };
  try { const g = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (g) { voz = g.voz || ''; el('vel').value = g.vel || 1.05; el('texto').value = g.texto || ''; el('nome').value = g.nome || ''; } } catch {}

  return {
    async abrir() {
      carregar(); listar(); if (id) acompanhar();
      try { PROJETOS = await (await fetch('/api/projetos')).json(); } catch {}
      const atual = el('projeto').value; el('projeto').innerHTML = '<option value="">— escolher —</option>' + PROJETOS.map((p) => `<option value="${esc(p.id)}">${esc(p.titulo)}</option>`).join(''); el('projeto').value = atual;
    },
    parar() { clearTimeout(relogio); clearTimeout(acompanhar.t); pararAmostra(); el('audio').pause(); },
    /** vindo de um formulário de vídeo ("Gerar a voz pelo texto"): já abre com o roteiro dele e a volta marcada */
    comecar({ texto: t = '', titulo = '', para = null, personagens: p = false }) { destino = para; if (t.trim() || !texto().trim()) { escolherUnico(el('modo'), p ? 'personagens' : 'uma'); nova({ texto: t, titulo }); } irPara('gerarvoz'); $('main').scrollTo(0, 0); },
  };
})();
