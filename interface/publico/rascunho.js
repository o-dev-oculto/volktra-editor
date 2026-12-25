// VolktraEditor — RASCUNHO dos formulários: o que o usuário já preencheu volta sozinho se o programa fechar antes de enviar.
// Guardado neste computador (localStorage "volktra-rascunho-<tela>") enquanto ele preenche; apagado quando o pedido é enviado ou o
// formulário é limpo. Arquivo anexado não dá para guardar: o aviso no topo lista os nomes para anexar de novo.
// Formulário novo: pôr a tela em TELAS. Estado que não está em campo/chip com id: gancho lerRascunho()/porRascunho(x) no módulo dela.
const RASC = (() => {
  const TELAS = {
    novo: { limpar: () => N.limpar() }, tutorial: { limpar: () => T.limpar(), mod: () => T }, animado: { limpar: () => AN.limpar(), mod: () => AN },
    cortes: { limpar: () => CT.limpar() }, carrossel: { limpar: () => KR.limpar() },
    roteiro: { limpar() { for (const c of $$('#tela-roteiro .formulario input.campo[id], #r-ideia')) { c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); } } },
  };
  const FORA = /^(n-recorte|n-quadro|c-altura|r-saida)/; // dependem do vídeo anexado
  const chave = (t) => 'volktra-rascunho-' + t, formDe = (t) => $(`#tela-${t} .formulario`);
  const campos = (f) => $$('input.campo[id], textarea.campo[id], input[type="checkbox"][id]', f).filter((c) => !FORA.test(c.id) && !c.readOnly && c.type !== 'file');
  const grupos = (f, cls) => $$(cls, f).filter((g) => g.id && !FORA.test(g.id));
  let voltando = false;

  function ler(t) {
    const f = formDe(t), d = { em: Date.now(), campos: {}, opcoes: {}, chips: {}, multi: {} };
    for (const c of campos(f)) d.campos[c.id] = c.type === 'checkbox' ? c.checked : c.value;
    for (const g of grupos(f, '.opcoes')) d.opcoes[g.id] = $('.opcao.sel', g)?.dataset.v ?? null;
    for (const g of grupos(f, '.atalhos.unico')) d.chips[g.id] = valorUnico(g);
    for (const g of grupos(f, '.atalhos.multi')) d.multi[g.id] = valoresMulti(g);
    d.paletas = grupos(f, '.paletas').map((g) => [g.id, $('.paleta.sel', g)?.dataset.p]);
    d.perfil = $('.sel-perfil', f)?.value || '';
    const m = $('.sel-marca', f); if (m?.dataset.mexeu) d.marca = m.value;
    const lg = $('.leg-resumo', f)?.parentElement?._leg; if (lg) d.legenda = lg.valor();
    d.extra = TELAS[t].mod?.().lerRascunho?.();
    d.arquivos = $$('.arq-nome', f).map((x) => x.textContent.trim()).filter(Boolean).slice(0, 30);
    return d;
  }
  // só vale a pena guardar se ele escreveu ou anexou alguma coisa
  const temAlgo = (d) => Object.values(d.campos).some((v) => typeof v === 'string' && v.trim()) || d.arquivos.length || d.extra?.escrito;
  function guardar(t) {
    if (voltando) return;
    try { const d = ler(t); if (temAlgo(d)) localStorage.setItem(chave(t), JSON.stringify(d)); else localStorage.removeItem(chave(t)); } catch {}
  }
  function apagar(t) { clearTimeout(TELAS[t]?.timer); try { localStorage.removeItem(chave(t)); } catch {} $(`#tela-${t} .rasc-aviso`)?.remove(); }

  const clicar = (g, sel, v) => { const b = [...$$(sel, g)].find((x) => (x.dataset.v ?? x.dataset.p) === v); if (b && !b.classList.contains('sel')) b.click(); return !!b; };
  const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function voltar(t, d) {
    const f = formDe(t);
    // o perfil vem antes: ele muda o formulário inteiro (e lê o perfil no servidor)
    const sp = $('.sel-perfil', f);
    if (d.perfil && sp && [...sp.options].some((o) => o.value === d.perfil)) {
      const antes = f._doPerfil; sp.value = d.perfil; sp.dispatchEvent(new Event('change'));
      for (let i = 0; i < 20 && f._doPerfil === antes; i++) await pausa(100);
    }
    for (const [id, v] of Object.entries(d.opcoes || {})) { const g = document.getElementById(id); if (g && v != null) clicar(g, '.opcao', v); }
    TELAS[t].mod?.().porRascunho?.(d.extra || {});
    // "modelo" primeiro: escolher um modelo troca outras opções
    for (const [id, v] of Object.entries(d.chips || {}).sort(([a], [b]) => /-modelo$/.test(b) - /-modelo$/.test(a))) {
      const g = document.getElementById(id); if (!g) continue;
      if (v && !clicar(g, '.chip', v) && /-musica$/.test(id)) g.dataset.quer = v; else if (!v && valorUnico(g)) { if (!clicar(g, '.chip', '')) escolherUnico(g, ''); }
    }
    for (const [id, vs] of Object.entries(d.multi || {})) { const g = document.getElementById(id); if (g) $$('.chip', g).forEach((c) => c.classList.toggle('sel', vs.includes(c.dataset.v))); }
    for (const [id, v] of d.paletas || []) { const g = document.getElementById(id); if (g && v) clicar(g, '.paleta', v); }
    if (d.legenda) $('.leg-resumo', f)?.parentElement?._leg?.aplicar(d.legenda);
    if (d.marca !== undefined) { const m = $('.sel-marca', f); if (m && [...m.options].some((o) => o.value === d.marca)) { m.value = d.marca; m.dataset.mexeu = '1'; } }
    for (const [id, v] of Object.entries(d.campos || {})) {
      const c = document.getElementById(id); if (!c || !f.contains(c)) continue;
      if (c.type === 'checkbox') { if (c.checked !== v) { c.checked = v; c.dispatchEvent(new Event('change', { bubbles: true })); } }
      else if (c.value !== v) { c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    aviso(t, d);
  }
  function aviso(t, d) {
    const f = formDe(t), quando = new Date(d.em), hoje = quando.toDateString() === new Date().toDateString();
    const el = document.createElement('div'); el.className = 'rasc-aviso';
    el.innerHTML = `<div><b>📝 Voltei o que você estava preenchendo</b> <span>${hoje ? 'hoje' : 'em ' + quando.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.</span>
      ${d.arquivos?.length ? `<small>Anexe os arquivos de novo: ${d.arquivos.map(esc).join(', ')}</small>` : ''}</div>
      <button class="botao fantasma" type="button">Começar do zero</button><button class="remover" type="button" title="Fechar este aviso">✕</button>`;
    $('.rasc-aviso', f)?.remove(); ($(':scope > .sub', f) || $('h1', f)).after(el);
    $('.botao', el).onclick = () => { TELAS[t].limpar(); apagar(t); };
    $('.remover', el).onclick = () => el.remove();
  }

  // guarda enquanto ele mexe (0,7 s depois da última mudança) e na hora de fechar
  for (const [t, x] of Object.entries(TELAS)) {
    const f = formDe(t); if (!f) continue;
    const marca = (e) => { if (e.isTrusted) x.mexeu = true; if (!x.mexeu) return; clearTimeout(x.timer); x.timer = setTimeout(() => guardar(t), 700); };
    for (const ev of ['input', 'change', 'click', 'drop']) f.addEventListener(ev, marca);
  }
  addEventListener('pagehide', () => { for (const [t, x] of Object.entries(TELAS)) if (x.mexeu && x.timer) guardar(t); });

  (async () => {
    const guardados = Object.keys(TELAS).map((t) => { try { return [t, JSON.parse(localStorage.getItem(chave(t)))]; } catch { return [t, null]; } }).filter(([t, d]) => d && formDe(t));
    if (!guardados.length) return;
    // espera as listas da tela (fontes, cores, perfis, kit); sem elas as escolhas não teriam onde entrar
    for (let i = 0; i < 50 && !(FONTES.length && window.KIT_CONFERIDO && $('#a-visual .paleta')); i++) await pausa(100);
    await pausa(300);
    voltando = true;
    for (const [t, d] of guardados) if (!TELAS[t].mexeu) { try { await voltar(t, d); } catch {} } // já começou outra coisa: não mexe
    voltando = false;
  })();
  return { apagar(t) { if (TELAS[t]) { TELAS[t].mexeu = false; apagar(t); } } };
})();
