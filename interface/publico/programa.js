// VolktraEditor — telas "Assistentes de IA" (/api/ias*), "Saúde do programa" (/api/saude*) e as boas-vindas da primeira abertura.
// Usa $, $$, esc, irPara, montarModelos (index.html) e OFICINA (oficina.js).
const PROG = (() => {
  const SES = document.querySelector('meta[name="volktra-sessao"]')?.content || '';
  async function chamar(url, corpo) {
    const r = await fetch(url, corpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'X-Volktra-Sessao': SES, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Não deu certo. Tente de novo.');
    return j;
  }
  return { chamar, abrirLink: (url) => chamar('/api/abrir-link', { url }) };
})();

/* ================= ASSISTENTES DE IA ================= */
const CI = (() => {
  let dados = null, timer = null, lugar = null, aoMudar = null;
  const chaveDe = (x) => JSON.stringify({ ...x, tarefa: x.tarefa && { ...x.tarefa, linha: '' } });
  function cartao(x) {
    const t = x.tarefa, rodando = t?.estado === 'rodando';
    const [cls, sit] = !x.instalado ? ['nao', 'Não instalada'] : x.conectado === true ? ['ok', x.porChave ? 'Pronta (chave guardada)' : 'Pronta para usar']
      : x.conectado === false || x.porChave ? ['falta', x.porChave ? 'Falta a chave' : 'Falta entrar na conta'] : ['nao', 'Não sei se a conta está conectada'];
    const b = (acao, nome, forte) => `<button class="botao${forte ? '' : ' fantasma'}" data-acao="${acao}">${nome}</button>`;
    const l = (acao, nome) => `<button class="ci-link" data-acao="${acao}">${nome}</button>`;
    const botoes = [], links = [];
    if (rodando) { if (t.tipo !== 'sair') botoes.push(b('cancelar', 'Cancelar')); }
    else if (!x.instalado) botoes.push(b('instalar', 'Instalar', true));
    else {
      if (x.conectado !== true && !x.porChave) botoes.push(b('entrar', 'Entrar na conta', true));
      if (!x.escolhida) botoes.push(b('usar', 'Usar esta', x.conectado === true));
      if (x.conectado !== false) botoes.push(b('testar', 'Testar'));
      links.push(l('atualizar', 'Procurar atualização'));
      if (x.temCodigo && x.conectado !== true) links.push(l('entrar-codigo', 'Entrar com código'));
      if (x.podeSair && x.conectado === true) links.push(l('trocar', 'Trocar de conta'), l('sair', 'Sair da conta'));
      if (x.temChave) links.push(l('sair', 'Apagar a chave'));
    }
    const pedeChave = x.porChave && x.instalado && x.conectado !== true && !rodando;
    return `<div class="ci-topo"><b>${esc(x.nome)}</b><small>${esc(x.empresa)}${x.versao ? ` · ${esc(x.versao)}` : ''}</small></div>`
      + `<div class="ci-situacao ${cls}">${sit}${x.escolhida ? ' · em uso' : ''}</div>`
      + `<p class="ci-plano">${esc(x.plano)}${x.emTeste ? ' No VolktraEditor, ainda está em teste.' : ''}</p>`
      + (x.soDesktop ? '<p class="ci-plano">Você tem o app Claude, mas aqui quem trabalha é o <b>Claude Code</b>, que é outro programa. A conta é a mesma: clique em Instalar e depois entre com ela.</p>' : '')
      + (t ? `<div class="ci-tarefa ${t.estado}">${esc(t.texto)}<span class="ci-linha">${esc(t.linha || '')}</span></div>` : '')
      + (rodando && t.url ? `<div class="ci-links">${l('abrir', 'Abrir a página de login de novo')}</div>` : '')
      + (rodando && t.pedeCodigo ? '<div class="ci-codigo"><input class="campo" data-campo="codigo" autocomplete="off" placeholder="Se a página mostrar um código, cole aqui"><button class="botao" data-acao="codigo">Enviar</button></div>' : '')
      + (pedeChave ? `<div class="ci-codigo"><input class="campo" type="password" data-campo="chave" autocomplete="off" placeholder="Cole a chave da API"><button class="botao" data-acao="chave">Guardar</button></div><div class="ci-links">${l('criar-chave', 'Criar a chave no Google AI Studio')}</div>` : '')
      + `<div class="ci-acoes">${botoes.join('')}</div>${links.length ? `<div class="ci-links">${links.join('')}</div>` : ''}`;
  }
  function desenhar() {
    if (!lugar || !dados) return;
    for (const x of dados.ias) {
      let c = lugar.querySelector(`[data-ia="${x.id}"]`);
      if (!c) { c = document.createElement('div'); c.dataset.ia = x.id; lugar.appendChild(c); }
      c.className = `ci-cartao${x.escolhida ? ' escolhida' : ''}`;
      const k = chaveDe(x);
      if (c.dataset.k !== k) { // só redesenha o que mudou, e o que estava sendo digitado fica
        const antes = c.querySelector('[data-campo]'), v = antes?.value, foco = document.activeElement === antes;
        c.dataset.k = k; c.innerHTML = cartao(x);
        const agora = antes && c.querySelector(`[data-campo="${antes.dataset.campo}"]`);
        if (agora) { agora.value = v; if (foco) agora.focus(); }
      } else if (x.tarefa) { const l = c.querySelector('.ci-linha'); if (l) l.textContent = x.tarefa.linha || ''; }
    }
    aoMudar?.(dados);
  }
  let conectadas = null;
  async function carregar(conferir = false) {
    clearTimeout(timer);
    if (!lugar) return;
    try {
      dados = await PROG.chamar(`/api/ias${conferir ? '?conferir=1' : ''}`); desenhar();
      // instalou, entrou ou saiu: o menu lateral (modelos, avisos, uso) acompanha
      const agora = JSON.stringify(dados.ias.map((x) => [x.id, x.instalado, x.conectado, x.versao, x.escolhida]));
      if (conectadas !== null && conectadas !== agora) { INFO_CLAUDE = null; montarModelos(); }
      conectadas = agora;
    } catch (e) { if (!dados) lugar.textContent = e.message; }
    const ativo = dados?.conferindo || dados?.ias.some((x) => x.tarefa?.estado === 'rodando');
    timer = setTimeout(carregar, ativo ? 1200 : 15_000);
  }
  async function agir(id, acao, c) {
    const x = dados.ias.find((i) => i.id === id), corpo = { ia: id };
    if (acao === 'abrir') return PROG.abrirLink(x.tarefa.url);
    if (acao === 'criar-chave') return PROG.abrirLink('https://aistudio.google.com/apikey');
    if (acao === 'usar') { await PROG.chamar('/api/claude/escolha', { ia: id }); INFO_CLAUDE = null; await montarModelos(); return carregar(); }
    if (acao === 'sair' && !await confirmar(x.porChave ? 'Apagar a chave guardada?' : `Sair da conta no ${x.nome}?\n\nVale para este computador inteiro, não só para o VolktraEditor.`)) return;
    if (acao === 'trocar') {
      if (!await confirmar(`Trocar a conta do ${x.nome}?\n\nVocê sai da conta atual (neste computador inteiro) e a página de login abre para entrar com outra.`)) return;
      dados = await PROG.chamar('/api/ias/sair', { ...corpo, confirmado: true }); desenhar();
      for (let i = 0; i < 60; i++) { // espera sair para abrir o login
        await new Promise((ok) => setTimeout(ok, 700)); dados = await PROG.chamar('/api/ias'); desenhar();
        const t = dados.ias.find((i2) => i2.id === id).tarefa; if (t?.estado === 'erro') return; if (t?.estado !== 'rodando') break;
      }
      acao = 'entrar';
    }
    if (acao === 'sair') corpo.confirmado = true;
    if (acao === 'entrar-codigo') { acao = 'entrar'; corpo.codigo = true; }
    if (acao === 'codigo' || acao === 'chave') { const campo = c.querySelector(`[data-campo="${acao}"]`); corpo[acao] = campo.value; }
    dados = await PROG.chamar(`/api/ias/${acao}`, corpo);
    const campo = c.querySelector('[data-campo]'); if (campo && ['codigo', 'chave'].includes(acao)) campo.value = '';
    desenhar(); carregar();
  }
  /** mostra os cartões dentro de um elemento (a tela do menu ou as boas-vindas) */
  function mostrar(el, mudou = null) {
    parar(); lugar = el; aoMudar = mudou; el.innerHTML = '';
    el.onclick = async (ev) => {
      const b = ev.target.closest('[data-acao]'); if (!b) return;
      const c = b.closest('[data-ia]'); b.disabled = true;
      try { await agir(c.dataset.ia, b.dataset.acao, c); } catch (e) { avisar(e.message); }
      b.disabled = false;
    };
    el.onkeydown = (ev) => { if (ev.key === 'Enter' && ev.target.dataset.campo) ev.target.parentElement.querySelector('[data-acao]').click(); };
    carregar(true);
  }
  function parar() { clearTimeout(timer); lugar = null; aoMudar = null; }
  // instalar as que faltam, uma depois da outra (opcional)
  $('#ci-todas').onclick = async () => {
    const faltam = (dados?.ias || []).filter((x) => !x.instalado && x.tarefa?.estado !== 'rodando');
    if (!faltam.length) return void avisar('As quatro já estão instaladas.');
    if (!await confirmar(`Instalar ${faltam.map((x) => x.nome).join(', ')}?\n\nCada uma ainda precisa da conta dela para funcionar. Você só precisa de uma.`)) return;
    const b = $('#ci-todas'); b.disabled = true;
    try {
      for (const x of faltam) {
        await PROG.chamar('/api/ias/instalar', { ia: x.id }); carregar();
        do { await new Promise((ok) => setTimeout(ok, 1500)); } while ((await PROG.chamar('/api/ias')).ias.find((i) => i.id === x.id).tarefa?.estado === 'rodando');
      }
    } catch (e) { avisar(e.message); }
    b.disabled = false; carregar();
  };
  return { abrir: () => mostrar($('#ci-grade')), mostrar, parar };
})();

/* ================= SAÚDE DO PROGRAMA ================= */
const SD = (() => {
  let d = null, timer = null;
  const SINAL = { ok: '✅', aviso: '⚠️', erro: '❌' };
  async function consertar() {
    if (!await confirmar('Consertar o VolktraEditor?\n\nO programa fecha, reinstala as bibliotecas, confere tudo e abre de novo sozinho. Precisa de internet e leva alguns minutos. Seus vídeos, projetos e contas não são mexidos.')) return;
    try { const r = await PROG.chamar('/api/saude/consertar', { confirmado: true }); OFICINA.acompanhar(r.desde, 'Consertando o VolktraEditor'); }
    catch (e) { avisar(e.message); }
  }
  const linha = (i) => {
    const c = d.correcoes[i.id], roda = c?.estado === 'rodando';
    return `<li><span class="sd-sinal">${roda ? '⏳' : SINAL[i.estado]}</span><div class="sd-txt"><b>${esc(i.nome)}</b><small>${esc(roda || c?.estado === 'erro' ? c.texto : i.texto)}</small>${roda && c.pct != null ? `<div class="sd-barra"><i style="width:${c.pct}%"></i></div>` : ''}</div>`
      + (roda ? '' : i.acao === 'corrigir' ? `<button class="botao" data-corrigir="${esc(i.id)}">${i.id === 'modelos' ? 'Baixar' : 'Corrigir'}</button>` : i.acao === 'consertar' ? '<button class="botao" data-consertar>Consertar</button>' : '') + '</li>';
  };
  async function carregar(conferir = false) {
    clearTimeout(timer);
    try { d = await PROG.chamar(`/api/saude${conferir ? '?conferir=1' : ''}`); } catch (e) { $('#sd-resumo').textContent = e.message; return; }
    const erros = d.itens.filter((i) => i.estado === 'erro').length, avisos = d.itens.filter((i) => i.estado === 'aviso').length;
    $('#sd-resumo').textContent = erros ? `${erros === 1 ? '1 problema para resolver' : `${erros} problemas para resolver`}.` : avisos ? `Funcionando, com ${avisos === 1 ? '1 aviso' : `${avisos} avisos`}.` : 'Tudo certo.';
    $('#sd-lista').innerHTML = d.itens.map(linha).join('');
    marcar(erros);
    if (Object.values(d.correcoes).some((c) => c.estado === 'rodando')) timer = setTimeout(carregar, 1000);
  }
  const marcar = (n) => document.querySelector('.menu-item[data-tela="saude"]')?.classList.toggle('com-alerta', !!n);
  $('#sd-lista').onclick = async (ev) => {
    if (ev.target.closest('[data-consertar]')) return consertar();
    const b = ev.target.closest('[data-corrigir]'); if (!b) return;
    b.disabled = true;
    try { await PROG.chamar('/api/saude/corrigir', { id: b.dataset.corrigir }); carregar(); } catch (e) { avisar(e.message); b.disabled = false; }
  };
  $$('.btn-consertar').forEach((b) => { b.onclick = consertar; });
  $('#sd-conferir').onclick = async () => { const b = $('#sd-conferir'); b.disabled = true; $('#sd-resumo').textContent = 'Conferindo…'; await carregar(true); b.disabled = false; };
  $('#sd-atalho').onclick = async () => {
    try {
      await PROG.chamar('/api/saude/corrigir', { id: 'atalho' });
      for (let i = 0; i < 40; i++) { await new Promise((ok) => setTimeout(ok, 500)); const c = (await PROG.chamar('/api/saude')).correcoes.atalho; if (c.estado !== 'rodando') return void avisar(c.texto); }
    } catch (e) { avisar(e.message); }
  };
  $('#sd-relatorio').onclick = async () => {
    const b = $('#sd-relatorio'), txt = $('#sd-relatorio-txt'), aviso = $('#sd-copiado'); b.disabled = true; aviso.textContent = 'Montando…';
    try {
      txt.value = (await PROG.chamar('/api/saude/relatorio')).texto; txt.classList.remove('escondido');
      let copiou = true; try { await navigator.clipboard.writeText(txt.value); } catch { txt.select(); copiou = document.execCommand('copy'); }
      aviso.textContent = copiou ? 'Copiado! Dê uma olhada abaixo antes de colar.' : 'Selecione o texto abaixo e copie.';
    } catch (e) { aviso.textContent = e.message; }
    b.disabled = false;
  };
  // ao abrir o programa: conserto/atualização que falhou ou peça faltando vira uma faixa no alto da tela
  async function aoAbrir() {
    try { d = await PROG.chamar('/api/saude'); } catch { return; }
    const erros = d.itens.filter((i) => i.estado === 'erro'), u = d.ultima, visto = localStorage.getItem('volktra-oficina-vista');
    marcar(erros.length);
    const falhou = u && !u.ok && u.em !== visto && Date.now() - Date.parse(u.em) < 86_400_000;
    if (!falhou && !erros.length) return;
    const f = document.createElement('div'); f.className = 'sd-faixa'; f.id = 'sd-faixa';
    f.innerHTML = `<span>⚠ ${esc(falhou ? u.mensagem : `Tem algo para consertar: ${erros.map((i) => i.nome).join(', ')}.`)}</span><button class="botao" data-ver>Ver e consertar</button><button class="botao fantasma" data-fechar>Fechar</button>`;
    f.onclick = (ev) => {
      if (!ev.target.closest('button')) return;
      if (falhou) try { localStorage.setItem('volktra-oficina-vista', u.em); } catch {}
      f.remove(); if (ev.target.closest('[data-ver]')) irPara('saude');
    };
    $('main').prepend(f);
  }
  setTimeout(aoAbrir, 1500);
  return { abrir: () => { $('#sd-resumo').textContent = 'Conferindo…'; carregar(true); }, parar: () => clearTimeout(timer) };
})();

/* ================= KIT PREMIUM INSTALADO COM O PROGRAMA ABERTO: avisa e reabre ================= */
(() => {
  let adiado = null; // versão em que clicaram "Depois" (o botão continua na tela Atualizações)
  async function reabrir() {
    if (!await confirmar('Reabrir o VolktraEditor?\n\nO programa fecha e volta sozinho em alguns segundos, já com o Kit Premium nos menus. Seus vídeos e projetos não são mexidos.', { ok: 'Reabrir' })) return;
    try { const r = await PROG.chamar('/api/saude/reabrir', {}); OFICINA.acompanhar(r.desde, 'Reabrindo o VolktraEditor'); }
    catch (e) { avisar(e.message); }
  }
  async function conferir() {
    if (window.VOLKTRA_OFICINA || document.hidden) return;
    let d; try { d = await PROG.chamar('/api/premium'); } catch { return; }
    const f = $('#kit-faixa'), versao = d.kit?.versao || '';
    if (!d.reabrir) return void f?.remove();
    if (f?.dataset.versao === versao || adiado === versao) return;
    f?.remove(); KIT.situacao(d);
    const n = document.createElement('div'); n.className = 'sd-faixa boa'; n.id = 'kit-faixa'; n.dataset.versao = versao;
    n.innerHTML = `<span>⭐ ${esc(d.kit?.nome || 'Kit Premium')} ${esc(versao)} instalado. Falta reabrir o programa para os estilos, músicas e efeitos aparecerem nos menus.</span><button class="botao btn-reabrir">Reabrir agora</button><button class="botao fantasma" data-depois>Depois</button>`;
    n.querySelector('[data-depois]').onclick = () => { adiado = versao; n.remove(); };
    $('main').prepend(n);
  }
  document.addEventListener('click', (ev) => { if (ev.target.closest('.btn-reabrir')) reabrir(); });
  // quem instala o kit está em outra janela: confere ao voltar para cá e, por garantia, de tempos em tempos
  addEventListener('focus', conferir); document.addEventListener('visibilitychange', conferir);
  setInterval(conferir, 10_000); conferir();
})();

/* ================= BOAS-VINDAS (primeira abertura) ================= */
const BV = (() => {
  const caixa = $('#bv-cobertura');
  let passo = 1, timer = null;
  const passos = ['Escolha a sua IA', 'Reconhecimento de fala', 'Pronto'];
  const moldura = (titulo, texto, corpo, rodape) => {
    caixa.innerHTML = `<div class="bv-caixa"><ol class="bv-passos">${passos.map((p, i) => `<li class="${i + 1 === passo ? 'agora' : ''}">${i + 1}. ${p}</li>`).join('')}</ol><h1>${titulo}</h1><p>${texto}</p>${corpo}<div class="bv-rodape">${rodape}</div></div>`;
  };
  function mostrar() {
    clearTimeout(timer); CI.parar(); caixa.classList.remove('escondido');
    if (passo === 1) {
      moldura('Bem-vindo ao <em>VolktraEditor</em>', 'A IA é quem monta a edição dos seus vídeos. Escolha uma, instale e entre na sua conta. Uma já basta.',
        '<div class="ci-grade" id="bv-ias">Procurando as IAs deste computador…</div>', '<button class="ci-link" data-ir="fim">Pular e configurar depois</button><button class="botao" data-ir="2" id="bv-seguir">Continuar sem IA</button>');
      CI.mostrar($('#bv-ias'), (dd) => {
        // a pronta vira a escolhida sozinha, se a atual não estiver
        const boa = dd.ias.find((x) => x.escolhida && x.conectado) || dd.ias.find((x) => x.conectado);
        const b = $('#bv-seguir'); if (b) b.textContent = boa ? `Continuar com ${boa.nome}` : 'Continuar sem IA';
        if (boa && !boa.escolhida && !mostrar.trocou) { mostrar.trocou = true; PROG.chamar('/api/claude/escolha', { ia: boa.id }).then(() => { INFO_CLAUDE = null; montarModelos(); if (passo === 1) mostrar(); }).catch(() => {}); }
      });
    } else if (passo === 2) {
      moldura('Legenda automática', 'Para transformar a sua fala em legenda, o programa baixa o reconhecimento de fala uma vez só. Depois funciona sem internet, neste computador.',
        '<ul class="sd-lista" id="bv-modelos"></ul>', '<button class="ci-link" data-ir="1">Voltar</button><button class="botao" data-ir="3" id="bv-seguir">Continuar</button>');
      const olhar = async () => {
        if (passo !== 2) return;
        try {
          const s = await PROG.chamar('/api/saude'), i = s.itens.find((x) => x.id === 'modelos'), c = s.correcoes.modelos, roda = c?.estado === 'rodando';
          $('#bv-modelos').innerHTML = `<li><span class="sd-sinal">${roda ? '⏳' : i.estado === 'ok' ? '✅' : '⬇️'}</span><div class="sd-txt"><b>${esc(i.nome)}</b><small>${esc(roda || c?.estado === 'erro' ? c.texto : i.texto)}</small>${roda && c.pct != null ? `<div class="sd-barra"><i style="width:${c.pct}%"></i></div>` : ''}</div>${!roda && i.estado !== 'ok' ? '<button class="botao" data-baixar>Baixar agora</button>' : ''}</li>`;
          $('#bv-seguir').textContent = roda ? 'Continuar (baixa enquanto isso)' : i.estado === 'ok' ? 'Continuar' : 'Baixar depois';
        } catch {}
        timer = setTimeout(olhar, 1200);
      };
      olhar();
    } else moldura('Tudo pronto', 'Comece por "Editar um vídeo" se já tem uma gravação, ou por "Criar do zero" se só tem a ideia. Se algo der errado, abra Configurações → Saúde do programa.',
      '', '<button class="ci-link" data-ir="2">Voltar</button><button class="botao" data-ir="fim">Começar a usar</button>');
  }
  caixa.onclick = async (ev) => {
    if (ev.target.closest('[data-baixar]')) { ev.target.disabled = true; await PROG.chamar('/api/saude/corrigir', { id: 'modelos' }).catch((e) => avisar(e.message)); return; }
    const b = ev.target.closest('[data-ir]'); if (!b) return;
    if (b.dataset.ir === 'fim') { clearTimeout(timer); CI.parar(); passo = 0; caixa.classList.add('escondido'); PROG.chamar('/api/boas-vindas', {}).catch(() => {}); return; }
    passo = +b.dataset.ir; mostrar();
  };
  PROG.chamar('/api/boas-vindas').then((r) => { if (r.mostrar) mostrar(); }).catch(() => {});
  return { mostrar: () => { passo = 1; mostrar(); } };
})();
