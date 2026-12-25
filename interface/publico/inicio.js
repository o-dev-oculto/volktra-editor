// VolktraEditor — tela INÍCIO ("O que você quer fazer?" + últimos vídeos) e o "Mais opções" dos formulários.
// Carregado depois das telas e antes do tema.js: usa $, $$, esc, irPara, trocarHtml, valorUnico, assistir, abrirEdicao, abrirPecas, RV.

/* ================= INÍCIO ================= */
const IN = (() => {
  const QUANTOS = 4;
  let timer = null;
  const ocupado = (p) => p.status === 'editando' || p.status === 'na-fila' || p.enviandoAgora;
  function desenhar() {
    const vistos = [...PROJETOS].sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''))).slice(0, QUANTOS);
    $('#ini-topo').classList.toggle('escondido', !vistos.length);
    trocarHtml($('#ini-ultimos'), vistos.map((p) => `<button class="ini-video" type="button" data-id="${esc(p.id)}">
      <span class="ini-mini"><i>${ICONE_FORMATO[p.formato] || '🎬'}</i>${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>
      <b>${esc(p.titulo)}</b><small class="${esc(p.enviandoAgora ? 'editando' : p.status)}">${esc(p.enviandoAgora ? 'Enviando agora' : NOME_STATUS[p.status] || p.status)}</small></button>`).join(''));
  }
  async function abrir() {
    clearTimeout(timer);
    try { PROJETOS = await (await fetch('/api/projetos')).json(); $('#contador').textContent = PROJETOS.length; desenhar(); } catch {}
    if (PROJETOS.some(ocupado) && $('#tela-inicio').classList.contains('ativa')) timer = setTimeout(abrir, 4000);
  }
  // pronto = assiste (ou vê os cortes/slides); em andamento = acompanha; o resto se resolve em Meus vídeos
  function abrirVideo(p) {
    if (p.status === 'editando' || p.status === 'na-fila') return abrirEdicao(p.id);
    if (p.status === 'revisar') return RV.abrir(p.id);
    if (p.editado) return temPecas(p) ? abrirPecas(p.id) : assistir(p.id, p.orientacao);
    irPara('lista');
  }
  $('#tela-inicio').addEventListener('click', (e) => {
    const ir = e.target.closest('[data-ir]'); if (ir) return irPara(ir.dataset.ir);
    const p = PROJETOS.find((x) => x.id === e.target.closest('.ini-video')?.dataset.id); if (p) abrirVideo(p);
  });
  return { abrir, parar: () => clearTimeout(timer) };
})();
IN.abrir();

/* ================= "MAIS OPÇÕES" DOS FORMULÁRIOS =================
   No formulário aparece só o essencial; o que tem a classe "so-mais" fica fechado. O botão diz o que está escolhido lá dentro, e
   aberto/fechado fica lembrado em cada tela. Formulário novo: botão .mais-opcoes na .form-grade + uma linha em RESUMOS. */
(() => {
  const limpo = (el) => (el?.textContent || '').replace(/[▶✓]/g, '').trim();
  const chip = (g) => limpo($('.chip.sel', $(g))).toLowerCase();
  const musica = (g) => `Música: ${chip(g) || 'nenhuma'}`;
  const chamada = (c) => `Chamada no final: ${$(c).value.trim() ? `"${$(c).value.trim()}"` : 'a IA escolhe'}`;
  const postar = (g) => { const v = $$('.chip.sel', $(g)).map(limpo); return v.length ? `Postar em: ${v.join(', ')}` : ''; };
  const webcam = (g) => `Webcam: ${$('.arquivo', $(g)) ? 'sim' : 'não'}`;
  const RESUMOS = {
    novo: () => [musica('#n-musica'), $('#n-bloco-modelo').classList.contains('escondido') ? '' : `Modelo pronto: ${chip('#n-modelo') || 'nenhum'}`,
      $('#n-bloco-enxugar').classList.contains('escondido') ? '' : `Pausas: ${valorUnico($('#n-enxugar')) === 'nao' ? 'manter' : 'cortar'}`, `Recorte: ${$('#n-recorte-usar').checked ? 'sim' : 'não'}`,
      `Trocar fundo ou esconder rosto: ${valorUnico($('#n-fundo')) || valorUnico($('#n-rosto')) ? 'sim' : 'não'}`, webcam('#n-webcam'), postar('#n-plataformas')],
    animado: () => [`Transição: ${chip('#a-transicao') || 'a do estilo'}`, $('#a-bloco-cores').classList.contains('escondido') ? '' : `Cores: ${$('#a-visual .paleta.sel small')?.textContent || 'padrão'}`,
      `Duração: ${chip('#a-duracao')}`, musica('#a-musica'), `3D: ${chip('#a-tres')}`, $('#a-lista-ap').children.length ? 'com personagem' : '', webcam('#a-webcam'), postar('#a-plataformas')],
    cortes: () => [`Layout: ${limpo($('#c-layouts .c-layout.sel')).toLowerCase()}`, `Pausas: ${limpo($('#c-enxugar .opcao.sel b')).toLowerCase()}`,
      `Seu pedido: ${$('#c-roteiro').value.trim() ? 'escrito' : 'nenhum'}`, musica('#c-musica'), chamada('#c-chamada')],
    tutorial: () => { const t = $$('#t-efeitos .chip'), s = t.filter((c) => c.classList.contains('sel')); return [`Efeitos: ${s.length === t.length ? 'todos' : s.length ? `${s.length} de ${t.length}` : 'nenhum'}`, musica('#t-musica'), chamada('#t-chamada'), webcam('#t-webcam'), postar('#t-plataformas')]; },
    carrossel: () => [$('#k-bloco-modelo').classList.contains('escondido') ? '' : `Modelo pronto: ${chip('#k-modelo') || 'nenhum'}`, `Cores: ${$('#k-visual .paleta.sel small')?.textContent || 'padrão'}`,
      `Slides: ${chip('#k-slides')}`, `Imagens: ${$('#k-lista').children.length || 'nenhuma'}`, chamada('#k-chamada')],
  };
  for (const [tela, resumo] of Object.entries(RESUMOS)) {
    const form = $(`#tela-${tela} .formulario`), b = $('.mais-opcoes', form), txt = $('small', b), chave = `volktra-${tela}-mais`;
    let timer = null;
    // só troca o texto quando ele muda: o observador abaixo também vê este botão
    const escrever = () => { const t = form.classList.contains('mais') ? 'Clique para esconder' : resumo().filter(Boolean).join(' · '); if (txt.textContent !== t) txt.textContent = t; };
    const depois = () => { clearTimeout(timer); timer = setTimeout(escrever, 80); };
    const abrir = (sim) => { form.classList.toggle('mais', sim); b.setAttribute('aria-expanded', sim); try { localStorage.setItem(chave, sim ? '1' : '0'); } catch {} escrever(); };
    b.onclick = () => abrir(!form.classList.contains('mais'));
    let aberto = false; try { aberto = localStorage.getItem(chave) === '1'; } catch {}
    abrir(aberto);
    new MutationObserver(depois).observe($('.form-grade', form), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    for (const ev of ['input', 'change']) form.addEventListener(ev, depois);
  }
})();
