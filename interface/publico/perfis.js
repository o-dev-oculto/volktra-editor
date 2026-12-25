// VolktraEditor — PERFIS DE CANAL (servidor: interface\perfis.mjs)
//   - tela "Perfis de canal": ver/editar o padrão de cada canal (formato, visual, som, arquivos fixos, regras, modelo aprovado);
//   - janela "✨ Criar perfil com a IA": descrição + vídeos de referência / link / um vídeo pronto → a IA escreve a proposta
//     (+ o vídeo piloto no vídeo animado), o usuário confere e salva;
//   - barra "Perfil do canal" no topo dos formulários de vídeo: escolher um perfil ajusta o formulário e vai no pedido (perfilCanal).
// Carregado depois do script principal do index.html: usa $, $$, esc, irPara, ehVideo, ehImagem, ehAudio, MODELO,
// abrirEdicao, escolherUnico, assistirUrl.
const PF = (() => {
  let perfis = [], atual = null, opcoes = null, ligado = false;
  const FORMATOS = { '': 'O programa decide', animado: 'Vídeo animado (feito do zero)', tutorial: 'Tutorial (gravação de tela)', 'somente-video': 'Somente vídeo (fala no vídeo)', 'video-narracao': 'Vídeo + narração', cortes: 'Cortes para Shorts' };
  const PAPEIS = { webcam: 'Webcam (em loop no canto)', mascote: 'Mascote / personagem', logo: 'Logo / selo', material: 'Imagem ou vídeo fixo', musica: 'Música do canal', vinheta: 'Vinheta', outro: 'Outro' };
  const POSICOES = { 'sup-dir': 'Em cima à direita', 'sup-esq': 'Em cima à esquerda', 'inf-dir': 'Embaixo à direita', 'inf-esq': 'Embaixo à esquerda' };
  const FORMAS = { retangulo: 'Retângulo', quadrado: 'Quadrado', circulo: 'Círculo', original: 'Original (quadro inteiro)' };
  const quando = (iso) => { try { return new Date(iso).toLocaleDateString('pt-BR'); } catch { return ''; } };
  async function lerJson(r) {
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { throw new Error(r.status === 404 ? 'O programa aberto é de antes desta atualização. Feche o VolktraEditor, espere uns segundos e abra de novo.' : (t.trim().slice(0, 200) || 'resposta inválida do programa')); }
    if (!r.ok) throw new Error(d.erro || 'Não deu certo.');
    return d;
  }
  const post = (url, corpo, metodo = 'POST') => fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }).then(lerJson);
  async function lista() { try { perfis = await lerJson(await fetch('/api/perfis', { cache: 'no-store' })); } catch { perfis = []; } atualizarSelects(); return perfis; }
  async function carregarOpcoes() {
    if (opcoes) return opcoes;
    const pega = (u) => fetch(u).then((r) => r.json()).catch(() => null);
    const [vis, marcas, sons] = await Promise.all([pega('/api/visuais'), pega('/api/marcas'), pega('/api/sons')]);
    opcoes = { estilos: vis?.estilos || {}, paletas: vis?.paletas || {}, transicoes: vis?.transicoes || {}, excluidos: vis?.excluidos || [], marcas: marcas || [], musicas: sons?.musicas || [] };
    return opcoes;
  }
  const sel = (id, mapa, atualV) => { const el = document.getElementById(id); el.innerHTML = Object.entries(mapa).map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join(''); el.value = atualV ?? ''; if (el.value !== (atualV ?? '')) { el.insertAdjacentHTML('beforeend', `<option value="${esc(atualV)}">${esc(atualV)} (não existe mais)</option>`); el.value = atualV; } };

  // ================= BARRA "Perfil do canal" NOS FORMULÁRIOS =================
  const TELAS_FORM = ['tela-novo', 'tela-tutorial', 'tela-animado', 'tela-cortes'];
  function atualizarSelects() {
    for (const tid of TELAS_FORM) {
      const form = document.querySelector(`#${tid} > .formulario`); if (!form) continue;
      let barra = form.querySelector('.pf-barra');
      if (!barra) {
        barra = document.createElement('div'); barra.className = 'pf-barra';
        barra.innerHTML = `<label><span>⭐ Perfil do canal</span><select class="campo sel-perfil"></select></label><small class="pf-barra-resumo"></small><a class="ver-tr pf-barra-ger">Perfis de canal</a>`;
        (form.querySelector(':scope > .sub') || form.querySelector('h1')).after(barra);
        barra.querySelector('.pf-barra-ger').onclick = () => { irPara('perfis'); };
        barra.querySelector('select').onchange = (ev) => escolherNoForm(form, ev.target.value);
      }
      const s = barra.querySelector('select'), antes = s.value;
      s.innerHTML = '<option value="">Nenhum (escolher tudo aqui)</option>' + perfis.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
      s.value = perfis.some((p) => p.id === antes) ? antes : '';
      resumoBarra(form);
    }
  }
  function resumoBarra(form) {
    const s = form.querySelector('.sel-perfil'), r = form.querySelector('.pf-barra-resumo'); if (!s || !r) return;
    const p = perfis.find((x) => x.id === s.value);
    if (!p) { r.textContent = perfis.length ? 'Escolha um perfil e o formulário se ajusta ao padrão do canal.' : 'Crie um perfil e cada vídeo do canal já sai no padrão dele.'; return; }
    const v = p.video || {};
    r.textContent = [FORMATOS[v.formato] && v.formato ? FORMATOS[v.formato] : '', v.orientacao === 'horizontal' ? '16:9' : v.orientacao === 'vertical' ? '9:16' : '',
      v.regras ? qtd(v.regras, 'regra') : '', v.webcam ? 'webcam do canal entra sozinha' : '', v.arquivos ? qtd(v.arquivos, 'arquivo fixo', 'arquivos fixos') : '', v.modelo ? 'modelo aprovado' : ''].filter(Boolean).join(' · ');
  }
  // Escolher um perfil = base nova do formulário: o que o perfil define entra; o que o perfil ANTERIOR tinha posto e este não define
  // volta ao padrão da tela (não fica "herança" do outro perfil). "Nenhum" desfaz o que o último perfil pôs.
  // Vídeo animado: perfil sem estilo deixa o estilo em LIVRE (o padrão do canal decide), nunca no Explicativo da tela.
  async function escolherNoForm(form, id) {
    resumoBarra(form);
    const antes = form._doPerfil || null;
    let v = null, nome = '', legModelo = null;
    if (id) { try { const p = await lerJson(await fetch(`/api/perfis/${encodeURIComponent(id)}`)); v = p.video || {}; nome = p.nome || ''; legModelo = p.modeloLegenda || null; } catch { return; } }
    if (form.querySelector('.sel-perfil')?.value !== id) return; // trocou de novo enquanto lia
    if (!v && !antes) return;
    const n = v || {}, a = antes || {};
    const ori = n.orientacao || (a.orientacao ? 'vertical' : '');
    if (ori) form.querySelector(`[id$="-orientacao"] .opcao[data-v="${ori}"]`)?.click();
    if (['somente-video', 'video-narracao'].includes(n.formato)) form.querySelector(`#n-formato .opcao[data-v="${n.formato}"]`)?.click();
    if (form.closest('#tela-animado') && typeof AN !== 'undefined') AN.aplicarPerfil?.(v, nome);
    const gm = form.querySelector('[id$="-musica"].atalhos');
    if (gm && n.musica) { const c = gm.querySelector(`.chip[data-v="${CSS.escape(n.musica === 'nenhuma' ? '' : n.musica)}"]`); if (c) { escolherUnico(gm, c.dataset.v); delete gm.dataset.quer; } else gm.dataset.quer = n.musica; }
    else if (gm && a.musica && !form.closest('#tela-animado')) { escolherUnico(gm, ''); delete gm.dataset.quer; } // no animado, a música volta com o estilo
    const ch = form.querySelector('[id$="-chamada"]');
    if (ch && (!ch.value.trim() || (a.chamadaFinal && ch.value.trim() === a.chamadaFinal))) ch.value = n.chamadaFinal || '';
    const sm = form.querySelector('.sel-marca');
    if (sm && n.marca && [...sm.options].some((o) => o.value === n.marca)) { sm.value = n.marca; sm.dataset.mexeu = '1'; }
    else if (sm && a.marca && sm.value === a.marca) { sm.value = [...sm.options].find((o) => / \(padrão\)$/.test(o.textContent))?.value || ''; delete sm.dataset.mexeu; }
    const lg = form.querySelector('.leg-resumo')?.parentElement?._leg; // legenda: a do modelo aprovado do perfil
    if (lg && legModelo) lg.aplicar(legModelo); else if (lg && form._legDoPerfil) lg.limpar();
    form._legDoPerfil = !!legModelo;
    form._doPerfil = v;
    form.querySelector('.enviar') && form.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ================= TELA "Perfis de canal" =================
  function montarTela() {
    $('#tela-perfis').innerHTML = `
      <h1>Perfis de <em>canal</em></h1>
      <p class="sub">O padrão de cada canal, num lugar só: formato, visual, música e volumes, webcam e arquivos fixos, as <b>regras de edição</b> e o vídeo modelo aprovado.
        Escolha o perfil no topo do formulário e o vídeo já sai no padrão do canal. Cada ajuste que você marcar como <b>⭐ Guardar no perfil</b> vira regra e os próximos vídeos já saem assim.
        O menu <b>Roteiro</b> usa os mesmos perfis.</p>
      <div class="pf-topo"><div class="pf-lista" id="pf-lista"></div>
        <button class="botao" id="pf-criar-ia">✨ Criar perfil com a IA</button><button class="botao fantasma" id="pf-novo">+ Criar à mão</button></div>
      <div class="vazio escondido" id="pf-escolha" style="padding:30px">Escolha um perfil acima para ver e mudar o padrão dele, ou crie um novo.</div>
      <div class="vazio escondido" id="pf-vazio" style="padding:30px">Nenhum perfil ainda. Clique em <b>✨ Criar perfil com a IA</b>: descreva o canal, anexe vídeos de referência (ou um link do YouTube) e a IA monta o padrão
        e um vídeo piloto. Também dá para criar a partir de um vídeo seu que ficou bom: <b>Meus vídeos → ⭐ Virar perfil</b>.</div>
      <div class="pf-corpo escondido" id="pf-corpo">
        <div class="pf-proposta escondido" id="pf-proposta"></div>
        <div class="form-grade">
          <div class="bloco largo">
            <h2><span class="num">1</span> O canal</h2>
            <div class="linha-2" style="margin-top:0"><div><label class="rotulo">Nome do perfil</label><input class="campo" id="pf-nome" maxlength="60" placeholder="Ex.: Meu canal de receitas"></div>
              <div><label class="rotulo">Sobre o canal <span class="opcional">assunto, público</span></label><input class="campo" id="pf-canal" maxlength="1500" placeholder="Ex.: receitas rápidas para o dia a dia, para quem está começando"></div></div>
            <label class="rotulo" style="margin-top:14px">Como os vídeos do canal são</label>
            <textarea class="campo" id="pf-descricao" maxlength="4000" style="min-height:80px" placeholder="Ex.: vertical, eu narrando enquanto mostro o preparo; uma troca a cada 3 s; texto que pula em cada ingrediente; música animada baixinha; logo no canto"></textarea>
          </div>
          <div class="bloco">
            <h2><span class="num">2</span> Formato e visual</h2>
            <div class="linha-2" style="margin-top:0"><div><label class="rotulo">Formato</label><select class="campo" id="pf-formato"></select></div><div><label class="rotulo">Proporção</label><select class="campo" id="pf-orientacao"></select></div></div>
            <div class="linha-2"><div><label class="rotulo">Estilo de edição <span class="opcional">animado</span></label><select class="campo" id="pf-estilo"></select></div><div><label class="rotulo">Paleta de cores</label><select class="campo" id="pf-visual"></select></div></div>
            <div class="linha-2"><div><label class="rotulo">Transição</label><select class="campo" id="pf-transicao"></select></div><div><label class="rotulo">Marca (Minha marca)</label><select class="campo" id="pf-marca"></select></div></div>
            <div class="linha-2"><div><label class="rotulo">Duração <span class="opcional">sem narração</span></label><select class="campo" id="pf-duracao"></select></div><div><label class="rotulo">Chamada no final</label><input class="campo" id="pf-chamada" maxlength="60" placeholder="vazio = a IA escolhe"></div></div>
            <label class="rotulo" style="margin-top:10px">Legenda <span class="opcional">jeito do canal</span></label><input class="campo" id="pf-legenda" maxlength="300" placeholder="Ex.: Arial Black, tema clássico; um pouco mais alta que o normal">
          </div>
          <div class="bloco">
            <h2><span class="num">3</span> Som e ritmo</h2>
            <label class="rotulo">Música de fundo</label><select class="campo" id="pf-musica"></select>
            <div class="linha-2"><div><label class="rotulo">Volume da música (%)</label><input class="campo" id="pf-musvol" type="number" min="0" max="100" step="1" placeholder="padrão"></div>
              <div><label class="rotulo">Volume dos efeitos (%)</label><input class="campo" id="pf-efvol" type="number" min="0" max="100" step="1" placeholder="padrão (55)"></div></div>
            <label class="ig-check"><input type="checkbox" id="pf-musfixa"> Música fixa nesse volume o vídeo todo (não abaixa quando a voz fala)</label>
            <label class="rotulo" style="margin-top:12px">Ritmo: uma cena/troca a cada quantos segundos</label><input class="campo" id="pf-ritmo" type="number" min="1" max="30" step="0.5" placeholder="a IA decide (3–6 s)">
          </div>
          <div class="bloco largo">
            <h2><span class="num">4</span> Regras de edição do canal</h2>
            <p class="dica" style="margin-left:0">O coração do perfil: a IA confere cada regra antes de entregar. Nascem da criação do perfil e de cada ajuste marcado como <b>⭐ Guardar no perfil</b>.</p>
            <div class="pf-regras" id="pf-regras"></div>
            <div class="pf-linha"><input class="campo" id="pf-regra-nova" maxlength="600" placeholder="Ex.: Logo no canto superior direito o vídeo todo"><button class="botao fantasma" id="pf-regra-add">+ Acrescentar regra</button></div>
          </div>
          <div class="bloco">
            <h2><span class="num">5</span> Arquivos fixos</h2>
            <p class="dica" style="margin-left:0">Entram em todo vídeo do canal: a webcam em loop, o mascote, a logo, uma vinheta… O programa copia para a pasta de cada vídeo.</p>
            <div class="arquivos" id="pf-arquivos"></div>
            <div class="pf-linha"><select class="campo" id="pf-arq-papel" style="max-width:220px"></select><input class="campo" id="pf-arq-desc" maxlength="200" placeholder="Para que serve (opcional)">
              <label class="botao fantasma" style="cursor:pointer">📎 Enviar<input type="file" id="pf-arq" hidden></label></div>
            <div class="pf-webcam escondido" id="pf-webcam">
              <div class="rotulo" style="margin-top:14px">Webcam do canal</div>
              <div class="linha-2" style="margin-top:4px"><div><label class="rotulo">Canto</label><select class="campo" id="pf-wc-pos"></select></div><div><label class="rotulo">Forma</label><select class="campo" id="pf-wc-forma"></select></div></div>
              <div class="linha-2"><div><label class="rotulo">Tamanho (% da largura)</label><input class="campo" id="pf-wc-tam" type="number" min="15" max="60"></div><div><label class="rotulo">Borda</label><input class="campo" id="pf-wc-borda" maxlength="7" placeholder="#FFFFFF ou vazio = sem borda"></div></div>
              <label class="ig-check"><input type="checkbox" id="pf-wc-loop" checked> Clipe curto repetindo (loop). Desmarcado: acompanha o vídeo no mesmo tempo</label>
            </div>
          </div>
          <div class="bloco">
            <h2><span class="num">6</span> Modelo aprovado</h2>
            <p class="dica" style="margin-left:0">Um vídeo do canal que ficou do jeito certo. A IA usa a configuração dele (legenda, volumes, webcam, transições, ritmo) como base dos próximos e troca só o conteúdo.</p>
            <div id="pf-modelo-txt" class="pf-modelo"></div>
            <div class="pf-linha"><select class="campo" id="pf-modelo-video"></select><button class="botao fantasma" id="pf-modelo-usar">Usar como modelo</button></div>
          </div>
          <div class="bloco largo">
            <h2><span class="num">7</span> Referências e roteiro</h2>
            <div id="pf-refs" class="pf-refs"></div>
            <label class="rotulo" style="margin-top:10px">O que a IA aprendeu com as referências <span class="opcional">pode editar</span></label>
            <textarea class="campo" id="pf-analise" maxlength="6000" style="min-height:70px" placeholder="(vazio)"></textarea>
            <label class="rotulo" style="margin-top:14px">Regras de roteiro (fala, gancho, bordões)</label>
            <textarea class="campo" id="pf-regras-roteiro" maxlength="4000" style="min-height:70px" placeholder="Ex.: frases curtas, em 1ª pessoa; gancho nos primeiros 3 s; termina pedindo para salvar a receita"></textarea>
            <p class="dica" style="margin:6px 0 0" id="pf-roteiro-info"></p>
          </div>
        </div>
        <div class="acoes" style="justify-content:space-between">
          <button class="botao fantasma" id="pf-apagar">🗑 Apagar perfil</button><span class="erro-msg" id="pf-msg"></span>
          <span><button class="botao fantasma" id="pf-usar">🎬 Fazer um vídeo com ele</button> <button class="botao" id="pf-salvar">Salvar perfil</button></span>
        </div>
      </div>`;
    $('#pf-criar-ia').onclick = () => abrirCriar();
    $('#pf-novo').onclick = () => preencher(null);
    $('#pf-lista').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) abrir(b.dataset.id); };
    $('#pf-salvar').onclick = salvar;
    $('#pf-apagar').onclick = apagar;
    $('#pf-regra-add').onclick = acrescentarRegra;
    $('#pf-regra-nova').onkeydown = (e) => { if (e.key === 'Enter') acrescentarRegra(); };
    $('#pf-regras').onclick = (e) => { const b = e.target.closest('[data-em]'); if (b) tirarRegra(b.dataset.em); };
    $('#pf-arq').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) enviarFixo(f); };
    $('#pf-arquivos').onclick = (e) => { const b = e.target.closest('[data-tirar]'); if (b) tirarFixo(b.dataset.tirar); const v = e.target.closest('[data-ver]'); if (v) window.open(v.dataset.ver, '_blank'); };
    $('#pf-modelo-usar').onclick = usarModelo;
    $('#pf-usar').onclick = () => { if (!atual?.id) return; const f = atual.video.formato; const tela = f === 'tutorial' ? 'tutorial' : f === 'cortes' ? 'cortes' : ['somente-video', 'video-narracao'].includes(f) ? 'novo' : 'animado'; irPara(tela); usarNoForm(tela, atual.id); };
  }

  function desenharLista() {
    $('#pf-lista').innerHTML = perfis.map((p) => `<button class="chip ${p.id === atual?.id ? 'sel' : ''}" data-id="${esc(p.id)}">${p.criando ? '⏳ ' : p.video?.temProposta ? '🟡 ' : '⭐ '}${esc(p.nome)}</button>`).join('');
    $('#pf-vazio').classList.toggle('escondido', !!perfis.length || !!atual);
    $('#pf-escolha').classList.toggle('escondido', !perfis.length || !!atual);
  }

  async function abrir(id) {
    if (!ligado) await iniciarTela();
    try { const p = await lerJson(await fetch(`/api/perfis/${encodeURIComponent(id)}`, { cache: 'no-store' })); preencher(p); }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }

  function preencher(p) {
    atual = p || { id: null, nome: '', canal: '', regras: '', modelos: [], video: { regras: [], arquivos: [] } };
    const v = atual.video || {}, o = opcoes;
    const prop = p?.proposta && !p.tarefa?.status?.match?.(/editando|na-fila/) ? p.proposta : null;
    const pv = prop?.video || {};
    const val = (k, d = '') => (pv[k] !== undefined && pv[k] !== null && pv[k] !== '' ? pv[k] : v[k] ?? d);
    $('#pf-corpo').classList.remove('escondido');
    $('#pf-nome').value = atual.nome || '';
    $('#pf-canal').value = prop?.canal || atual.canal || '';
    $('#pf-descricao').value = val('descricao');
    sel('pf-formato', FORMATOS, val('formato'));
    sel('pf-orientacao', { '': 'O programa decide', vertical: 'Vertical 9:16 (Shorts, Reels, TikTok)', horizontal: 'Horizontal 16:9 (YouTube longo)' }, val('orientacao'));
    const estilos = { '': 'O do formulário', livre: 'Livre (segue o roteiro)' };
    for (const [id, x] of Object.entries(o.estilos)) if (!o.excluidos.includes(id)) estilos[id] = x.nome || id;
    sel('pf-estilo', estilos, val('estilo'));
    sel('pf-visual', { '': 'A do estilo', ...Object.fromEntries(Object.entries(o.paletas).map(([id, x]) => [id, x.nome || id])) }, val('visual'));
    sel('pf-transicao', { '': 'A do estilo', ...Object.fromEntries(Object.entries(o.transicoes).map(([id, x]) => [id, x.nome || id])) }, val('transicao'));
    sel('pf-marca', { '': 'A do formulário', ...Object.fromEntries(o.marcas.map((m) => [m.id, m.nome])) }, val('marca'));
    sel('pf-duracao', { '': 'A do formulário', auto: 'Automática', 30: '~30 s', 60: '~1 min', 90: '~1 min 30', 180: '~3 min' }, String(val('duracao')));
    $('#pf-chamada').value = val('chamadaFinal');
    $('#pf-legenda').value = val('legenda');
    sel('pf-musica', { '': 'A do estilo / do formulário', nenhuma: 'Sem música', ...Object.fromEntries(o.musicas.map((m) => [m.id, m.nome + (m.programa ? '' : ' (sua)')])) }, val('musica'));
    const pctV = (x) => (x === null || x === undefined || x === '' ? '' : Math.round(x * 100));
    $('#pf-musvol').value = pctV(val('musicaVolume', null));
    $('#pf-efvol').value = pctV(val('volumeEfeitos', null));
    $('#pf-musfixa').checked = !!val('musicaFixa', false);
    $('#pf-ritmo').value = val('ritmo', null) ?? '';
    $('#pf-analise').value = val('analise');
    $('#pf-regras-roteiro').value = prop?.regrasRoteiro || atual.regras || '';
    $('#pf-roteiro-info').innerHTML = `${qtd((atual.modelos || []).length, 'roteiro-modelo', 'roteiros-modelo')}. Para anexar roteiros que são a cara do canal, use o menu <a class="ver-tr" onclick="irPara('roteiro')">Roteiro</a> (✎ Editar perfil).`;
    atual._regrasPropostas = prop && Array.isArray(pv.regras) ? pv.regras.map((r) => (typeof r === 'string' ? r : r?.texto)).filter(Boolean).filter((t) => !(v.regras || []).some((x) => x.texto === t)) : [];
    atual._webcamProposta = prop && pv.webcam ? pv.webcam : null;
    desenharRegras(); desenharArquivos(); desenharModelo(); desenharRefs(); desenharProposta(p);
    $('#pf-apagar').classList.toggle('escondido', !atual.id);
    $('#pf-usar').classList.toggle('escondido', !atual.id);
    $('#pf-msg').textContent = '';
    desenharLista();
  }

  function desenharProposta(p) {
    const caixa = $('#pf-proposta');
    const rodando = ['editando', 'na-fila'].includes(p?.tarefa?.status) || p?.baixando;
    const falhou = !rodando && p?.tarefa?.status === 'erro' && !p.proposta;
    if (!p || (!p.proposta && !rodando && !p.piloto && !falhou)) { caixa.classList.add('escondido'); return; }
    caixa.classList.remove('escondido');
    caixa.innerHTML = falhou ? `<b>⚠ A criação deste perfil parou.</b> <p class="pf-resumo-ia">${esc(p.tarefa.erro || '')}</p><button class="botao fantasma" id="pf-acompanhar">Ver e tentar de novo</button>`
      : rodando
      ? `<b>⏳ A IA está montando este perfil.</b> <button class="botao fantasma" id="pf-acompanhar">Acompanhar</button>`
      : `${p.proposta ? '<b>🟡 A IA preparou este perfil.</b> Confira os campos abaixo (as regras sugeridas estão marcadas) e clique em <b>Salvar perfil</b>.' : '<b>Vídeo piloto do perfil.</b>'}
         ${p.tarefa?.resumo ? `<p class="pf-resumo-ia">${esc(p.tarefa.resumo.replace(/\*\*/g, ''))}</p>` : ''}
         <div class="pf-linha">${p.piloto ? `<button class="botao fantasma" id="pf-ver-piloto">▶ Ver vídeo piloto</button>` : ''}
           ${p.pilotoVideo ? `<button class="botao fantasma" onclick="irPara('lista')" title="O piloto fica em Meus vídeos: dá para pedir ajustes e marcar ⭐ Guardar no perfil">Piloto em Meus vídeos</button>` : ''}
           <button class="botao fantasma" id="pf-pedir-ia">✎ Pedir mudança para a IA</button></div>`;
    $('#pf-acompanhar') && ($('#pf-acompanhar').onclick = () => abrirEdicao(p.id, 'perfil'));
    $('#pf-pedir-ia') && ($('#pf-pedir-ia').onclick = () => abrirEdicao(p.id, 'perfil'));
    $('#pf-ver-piloto') && ($('#pf-ver-piloto').onclick = () => assistirUrl(`/api/perfis/${p.id}/midia/piloto.mp4?v=${p.piloto}`, (p.proposta?.video?.orientacao || p.video.orientacao) === 'horizontal' ? 'horizontal' : 'vertical'));
  }

  function desenharRegras() {
    const rs = atual.video.regras || [], sug = atual._regrasPropostas || [];
    $('#pf-regras').innerHTML = (rs.length || sug.length) ? [
      ...rs.map((r, i) => `<div class="pf-regra"><b>${i + 1}.</b><span>${esc(r.texto)}<small>${quando(r.em)}${r.deVideo ? ` · do ajuste no vídeo ${esc(r.deVideo)}` : ''}</small></span><button class="remover" title="Tirar esta regra" data-em="${esc(r.em)}">✕</button></div>`),
      ...sug.map((t, i) => `<label class="pf-regra sugerida"><input type="checkbox" class="pf-sug" data-i="${i}" checked><span>${esc(t)}<small>sugerida pela IA · desmarque para não guardar</small></span></label>`),
    ].join('') : '<p class="dica" style="margin:0">Nenhuma regra ainda.</p>';
  }
  function desenharArquivos() {
    const as = (atual.video.arquivos || []).filter((a) => a.papel !== 'referencia');
    $('#pf-arq-papel').innerHTML = Object.entries(PAPEIS).map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
    $('#pf-arquivos').innerHTML = as.map((a) => `<div class="arquivo"><div class="arq-info"><div class="arq-nome">${esc(a.nome)}</div><div class="arq-meta">${esc(PAPEIS[a.papel] || a.papel)}${a.descricao ? ' · ' + esc(a.descricao) : ''}</div></div>
      <button class="botao fantasma" data-ver="/api/perfis/${atual.id}/midia/arquivos/${encodeURIComponent(a.nome)}">Ver</button><button class="remover" title="Tirar" data-tirar="${esc(a.nome)}">✕</button></div>`).join('')
      || (atual.id ? '' : '<p class="dica" style="margin:0">Salve o perfil primeiro para enviar arquivos.</p>');
    const w = atual._webcamProposta ? { ...(atual.video.webcam || {}), ...atual._webcamProposta } : atual.video.webcam;
    $('#pf-webcam').classList.toggle('escondido', !atual.video.webcam?.arquivo);
    sel('pf-wc-pos', POSICOES, w?.posicao || 'sup-dir');
    sel('pf-wc-forma', FORMAS, w?.formato || 'retangulo');
    $('#pf-wc-tam').value = w?.tamanho || 28;
    $('#pf-wc-borda').value = w?.borda === false ? '' : w?.borda || '#FFFFFF';
    $('#pf-wc-loop').checked = w?.modo !== 'acompanhar';
  }
  async function desenharModelo() {
    const m = atual.video.modelo;
    $('#pf-modelo-txt').innerHTML = m ? `✔ Modelo: o vídeo <b>${esc(m.de.replace(/^video-/, ''))}</b> (desde ${quando(m.em)}).` : 'Ainda sem modelo. Escolha um vídeo do canal que ficou bom (ou marque ⭐ Guardar no perfil num ajuste).';
    let vids = []; try { vids = await (await fetch('/api/projetos')).json(); } catch { }
    $('#pf-modelo-video').innerHTML = '<option value="">Escolha um vídeo pronto…</option>' + vids.filter((x) => x.editado && x.tipo !== 'carrossel').map((x) => `<option value="${esc(x.id)}">${esc(x.titulo)}${x.perfilCanal === atual.id ? ' ⭐' : ''}</option>`).join('');
  }
  function desenharRefs() {
    const rs = (atual.video.arquivos || []).filter((a) => a.papel === 'referencia');
    $('#pf-refs').innerHTML = rs.length ? '<div class="rotulo">Vídeos de referência</div>' + rs.map((a) => `<div class="arquivo"><div class="arq-info"><div class="arq-nome">${esc(a.nome)}</div><div class="arq-meta">${esc(a.descricao || 'só para a IA estudar o jeito de editar')}</div></div><button class="botao fantasma" onclick="assistirUrl('/api/perfis/${atual.id}/midia/referencias/${encodeURIComponent(a.nome)}','vertical')">▶</button></div>`).join('') : '';
  }

  function coletar() {
    const n = (id, div = 1) => { const x = $(id).value.trim(); return x === '' ? null : +x / div; };
    const v = atual.video || {};
    const sug = [...document.querySelectorAll('.pf-sug')].filter((c) => c.checked).map((c) => atual._regrasPropostas[+c.dataset.i]);
    const borda = $('#pf-wc-borda').value.trim();
    return {
      id: atual.id || undefined, nome: $('#pf-nome').value.trim(), canal: $('#pf-canal').value.trim(), regras: $('#pf-regras-roteiro').value.trim(),
      aplicarProposta: !!atual.proposta,
      video: {
        ...v,
        formato: $('#pf-formato').value, orientacao: $('#pf-orientacao').value, estilo: $('#pf-estilo').value, visual: $('#pf-visual').value,
        transicao: $('#pf-transicao').value, marca: $('#pf-marca').value, duracao: $('#pf-duracao').value, chamadaFinal: $('#pf-chamada').value.trim(),
        legenda: $('#pf-legenda').value.trim(), musica: $('#pf-musica').value, musicaVolume: n('#pf-musvol', 100), volumeEfeitos: n('#pf-efvol', 100),
        musicaFixa: $('#pf-musfixa').checked, ritmo: n('#pf-ritmo'), descricao: $('#pf-descricao').value.trim(), analise: $('#pf-analise').value.trim(),
        regras: [...(v.regras || []), ...sug.map((texto) => ({ texto }))],
        webcam: v.webcam?.arquivo ? { arquivo: v.webcam.arquivo, posicao: $('#pf-wc-pos').value, formato: $('#pf-wc-forma').value, tamanho: +$('#pf-wc-tam').value || 28,
          borda: /^#[0-9a-f]{6}$/i.test(borda) ? borda : false, modo: $('#pf-wc-loop').checked ? 'loop' : 'acompanhar' } : v.webcam || null,
      },
    };
  }
  async function salvar() {
    const d = coletar();
    if (!d.nome) { $('#pf-msg').textContent = 'Dê um nome para o perfil.'; $('#pf-nome').focus(); return; }
    try { const p = await post('/api/perfis', d); await lista(); await abrir(p.id); $('#pf-msg').textContent = '✔ Perfil salvo.'; }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function apagar() {
    if (!atual?.id || !await confirmar(`Apagar o perfil "${atual.nome}" (regras, arquivos fixos, modelo e roteiros-modelo)? Os vídeos já feitos não mudam. Ele vai para a Lixeira.`)) return;
    try { await post(`/api/perfis/${atual.id}/apagar`, {}, 'DELETE'); atual = null; $('#pf-corpo').classList.add('escondido'); await lista(); desenharLista(); }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function acrescentarRegra() {
    const t = $('#pf-regra-nova').value.trim(); if (!t) return;
    if (!atual.id) { atual.video.regras = [...(atual.video.regras || []), { texto: t, em: new Date().toISOString() }]; $('#pf-regra-nova').value = ''; desenharRegras(); return; }
    try { const p = await post(`/api/perfis/${atual.id}/regra`, { texto: t }); atual.video.regras = p.video.regras; $('#pf-regra-nova').value = ''; desenharRegras(); await lista(); }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function tirarRegra(em) {
    if (!atual.id) { atual.video.regras = atual.video.regras.filter((r) => r.em !== em); desenharRegras(); return; }
    try { const p = await post(`/api/perfis/${atual.id}/regra/apagar`, { em }); atual.video.regras = p.video.regras; desenharRegras(); await lista(); }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function enviarFixo(f) {
    if (!atual.id) { $('#pf-msg').textContent = 'Salve o perfil primeiro e depois envie os arquivos.'; return; }
    const papel = $('#pf-arq-papel').value, desc = $('#pf-arq-desc').value.trim();
    $('#pf-msg').textContent = `Enviando ${f.name}…`;
    try {
      const p = await fetch(`/api/perfis/${atual.id}/arquivo?papel=${papel}&nome=${encodeURIComponent(f.name)}&descricao=${encodeURIComponent(desc)}`, { method: 'PUT', body: f }).then(lerJson);
      atual.video.arquivos = p.video.arquivos; atual.video.webcam = p.video.webcam; $('#pf-arq-desc').value = ''; desenharArquivos(); $('#pf-msg').textContent = '✔ Enviado.'; await lista();
    } catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function tirarFixo(nome) {
    if (!await confirmar(`Tirar "${nome}" do perfil?`)) return;
    try { const p = await post(`/api/perfis/${atual.id}/arquivo/apagar`, { nome }); atual.video.arquivos = p.video.arquivos; atual.video.webcam = p.video.webcam; desenharArquivos(); await lista(); }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  async function usarModelo() {
    const v = $('#pf-modelo-video').value; if (!v || !atual.id) return;
    try { const p = await post(`/api/perfis/${atual.id}/modelo-video`, { video: v }); atual.video.modelo = p.video.modelo; desenharModelo(); $('#pf-msg').textContent = '✔ Modelo aprovado trocado.'; }
    catch (e) { $('#pf-msg').textContent = e.message; }
  }
  function usarNoForm(tela, id) {
    const form = document.querySelector(`#tela-${tela} > .formulario`), s = form?.querySelector('.sel-perfil'); if (!s) return;
    s.value = id; escolherNoForm(form, id); window.scrollTo?.(0, 0);
  }

  // ================= JANELA "✨ Criar perfil com a IA" =================
  const cri = { refs: [], fixos: [], deVideo: null };
  function montarJanela() {
    const div = document.createElement('div');
    div.className = 'modal escondido'; div.id = 'm-pf-criar';
    div.innerHTML = `<div class="painel-edicao pf-janela">
      <div><h2 style="margin:0">✨ Criar perfil de canal com a IA</h2><div class="meta">A IA estuda o que você mandar e monta o padrão do canal${''} (e um vídeo piloto, no vídeo animado). Você confere tudo antes de salvar.</div></div>
      <div class="pf-rolagem">
        <div class="pf-devideo escondido" id="pfc-devideo"></div>
        <div class="linha-2" style="margin-top:0"><div><label class="rotulo">Nome do perfil</label><input class="campo" id="pfc-nome" maxlength="60" placeholder="Ex.: Meu canal de receitas"></div>
          <div><label class="rotulo">Sobre o canal <span class="opcional">assunto, público</span></label><input class="campo" id="pfc-canal" maxlength="1500" placeholder="Ex.: receitas rápidas, público iniciante"></div></div>
        <label class="rotulo" style="margin-top:14px">Como os vídeos devem ser <span class="opcional">quanto mais detalhe, melhor</span></label>
        <textarea class="campo" id="pfc-como" maxlength="4000" style="min-height:96px" placeholder="Ex.: vertical 9:16; eu narro (voz gravada) mostrando o preparo; logo pequena no canto de cima; cores quentes; uma troca a cada 3 s; zoom nos momentos-chave; música animada baixinha; legenda grande amarela embaixo"></textarea>
        <div class="linha-2"><div><label class="rotulo">Formato</label><select class="campo" id="pfc-formato"></select></div><div><label class="rotulo">Proporção</label><select class="campo" id="pfc-orientacao"></select></div></div>
        <div class="pfc-sem-devideo">
          <label class="rotulo" style="margin-top:14px">Vídeos de referência <span class="opcional">opcional · a IA aprende o jeito de editar</span></label>
          <div class="soltar" id="pfc-soltar-refs"><div><b>Arraste vídeos aqui</b> ou clique para escolher</div><small>Vídeos seus ou de canais que você admira (só o jeito de editar é aprendido; nada é copiado)</small></div>
          <input type="file" id="pfc-refs-arq" accept="video/*,.mkv,.mov" multiple hidden>
          <div class="arquivos" id="pfc-refs"></div>
          <label class="rotulo" style="margin-top:12px">…ou um link do YouTube <span class="opcional">opcional</span></label>
          <input class="campo" id="pfc-link" placeholder="https://www.youtube.com/watch?v=…">
        </div>
        <label class="rotulo" style="margin-top:14px">Arquivos fixos do canal <span class="opcional">opcional · webcam em loop, mascote, logo…</span></label>
        <div class="pf-linha"><select class="campo" id="pfc-papel" style="max-width:240px"></select><label class="botao fantasma" style="cursor:pointer">📎 Escolher arquivo<input type="file" id="pfc-fixo-arq" hidden></label></div>
        <div class="arquivos" id="pfc-fixos"></div>
        <span class="erro-msg" id="pfc-erro"></span>
      </div>
      <div class="acoes"><button class="botao fantasma" id="pfc-cancelar">Cancelar</button><button class="botao" id="pfc-criar">✨ Criar perfil</button></div>
    </div>`;
    document.body.append(div);
    sel('pfc-formato', FORMATOS, '');
    sel('pfc-orientacao', { '': 'A IA decide', vertical: 'Vertical 9:16', horizontal: 'Horizontal 16:9' }, '');
    $('#pfc-papel').innerHTML = Object.entries(PAPEIS).map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
    const zona = $('#pfc-soltar-refs'), entrada = $('#pfc-refs-arq');
    const addRefs = (fs) => { for (const f of fs) if (ehVideo(f) && !cri.refs.some((x) => x.name === f.name)) cri.refs.push(f); desenharCriar(); };
    zona.onclick = () => entrada.click();
    entrada.onchange = () => { addRefs([...entrada.files]); entrada.value = ''; };
    zona.ondragover = (e) => { e.preventDefault(); zona.classList.add('por-cima'); };
    zona.ondragleave = () => zona.classList.remove('por-cima');
    zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove('por-cima'); addRefs([...e.dataTransfer.files]); };
    $('#pfc-fixo-arq').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { cri.fixos.push({ arquivo: f, papel: $('#pfc-papel').value }); desenharCriar(); } };
    $('#pfc-refs').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { cri.refs.splice(+b.dataset.i, 1); desenharCriar(); } };
    $('#pfc-fixos').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { cri.fixos.splice(+b.dataset.i, 1); desenharCriar(); } };
    $('#pfc-cancelar').onclick = () => div.classList.add('escondido');
    $('#pfc-criar').onclick = criar;
  }
  const tam = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : (b / 1e6).toFixed(1) + ' MB');
  function desenharCriar() {
    $('#pfc-refs').innerHTML = cri.refs.map((f, i) => `<div class="arquivo"><div class="arq-info"><div class="arq-nome">${esc(f.name)}</div><div class="arq-meta">${tam(f.size)}</div><div class="barra escondido"><i></i></div></div><button class="remover" data-i="${i}">✕</button></div>`).join('');
    $('#pfc-fixos').innerHTML = cri.fixos.map((x, i) => `<div class="arquivo"><div class="arq-info"><div class="arq-nome">${esc(x.arquivo.name)}</div><div class="arq-meta">${esc(PAPEIS[x.papel])} · ${tam(x.arquivo.size)}</div></div><button class="remover" data-i="${i}">✕</button></div>`).join('');
  }
  function abrirCriar(deVideo = null, titulo = '') {
    if (!$('#m-pf-criar')) montarJanela();
    cri.refs = []; cri.fixos = []; cri.deVideo = deVideo;
    $('#pfc-nome').value = deVideo ? titulo : ''; $('#pfc-canal').value = ''; $('#pfc-como').value = ''; $('#pfc-link').value = ''; $('#pfc-erro').textContent = '';
    $('#pfc-devideo').classList.toggle('escondido', !deVideo);
    $('#pfc-devideo').innerHTML = deVideo ? `⭐ A partir do vídeo <b>${esc(titulo || deVideo)}</b>: a IA estuda como ele foi feito (e os ajustes que você pediu) e vira o padrão do canal. Este vídeo vira o modelo aprovado.` : '';
    document.querySelector('.pfc-sem-devideo').classList.toggle('escondido', !!deVideo);
    desenharCriar();
    $('#m-pf-criar').classList.remove('escondido');
    $('#pfc-nome').focus();
  }
  function subir(id, f, papel, barra) {
    return new Promise((ok, falha) => {
      const x = new XMLHttpRequest();
      x.open('PUT', `/api/perfis/${id}/arquivo?papel=${papel}&nome=${encodeURIComponent(f.name)}`);
      x.upload.onprogress = (e) => { if (barra && e.lengthComputable) { barra.classList.remove('escondido'); barra.firstElementChild.style.width = (e.loaded / e.total * 100) + '%'; } };
      x.onload = () => (x.status < 300 ? ok() : falha(new Error((() => { try { return JSON.parse(x.responseText).erro; } catch { return ''; } })() || 'Falha no envio de ' + f.name)));
      x.onerror = () => falha(new Error('Sem conexão com o VolktraEditor.'));
      x.send(f);
    });
  }
  async function criar() {
    const nome = $('#pfc-nome').value.trim(), btn = $('#pfc-criar'), erro = $('#pfc-erro');
    if (!nome) { erro.textContent = 'Dê um nome para o perfil (ex.: o nome do canal).'; $('#pfc-nome').focus(); return; }
    const como = $('#pfc-como').value.trim(), link = $('#pfc-link').value.trim();
    if (!cri.deVideo && !como && !cri.refs.length && !link && !$('#pfc-canal').value.trim()) { erro.textContent = 'Conte como os vídeos devem ser, ou anexe vídeos de referência (ou um link).'; return; }
    btn.disabled = true; erro.textContent = '';
    try {
      const { id } = await post('/api/perfis/criar', { nome, canal: $('#pfc-canal').value.trim(), comoSao: como, formato: $('#pfc-formato').value, orientacao: $('#pfc-orientacao').value, deVideo: cri.deVideo, link });
      const barras = [...$('#pfc-refs').querySelectorAll('.barra')];
      for (let i = 0; i < cri.refs.length; i++) { btn.textContent = `Enviando ${i + 1}/${cri.refs.length}…`; await subir(id, cri.refs[i], 'referencia', barras[i]); }
      for (const x of cri.fixos) { btn.textContent = `Enviando ${x.arquivo.name}…`; await subir(id, x.arquivo, x.papel); }
      btn.textContent = 'Começando…';
      await post(`/api/perfis/${id}/gerar`, { modelo: typeof MODELO !== 'undefined' ? MODELO : '' });
      $('#m-pf-criar').classList.add('escondido');
      await lista();
      if ($('#tela-perfis').classList.contains('ativa')) await abrir(id);
      abrirEdicao(id, 'perfil');
    } catch (e) { erro.textContent = e.message; }
    finally { btn.disabled = false; btn.textContent = '✨ Criar perfil'; }
  }

  async function iniciarTela() {
    if (ligado) return; ligado = true;
    montarTela();
    await carregarOpcoes();
  }

  // a barra dos formulários aparece assim que a página abre
  setTimeout(() => lista(), 600);

  return {
    lista: () => perfis,
    carregar: lista,
    async abrir(id) {
      await iniciarTela(); opcoes = null; await carregarOpcoes(); await lista(); desenharLista();
      if (id) await abrir(id); else if (atual?.id) await abrir(atual.id); else if (perfis.length === 1) await abrir(perfis[0].id);
      else { $('#pf-corpo').classList.toggle('escondido', !atual); desenharLista(); }
    },
    criarDeVideo(id, titulo) { abrirCriar(id, titulo); },
    abrirCriar: () => abrirCriar(),
    usarNoForm,
  };
})();
