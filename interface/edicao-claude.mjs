// =====================================================================================
// VolktraEditor — EDITAR PELA INTERFACE (botão "Editar agora")
// O servidor chama a IA escolhida pelo usuário (Claude Code, Codex, Antigravity ou Gemini CLI: interface\ias.mjs) em modo automático,
// na pasta principal, pedindo para editar video-<id> seguindo o CLAUDE.md. O andamento é lido ao vivo (stream-json)
// e guardado em video-<id>\trabalho\claude.json (a tela consulta por /api/projetos/<id>/edicao).
//
// - Um vídeo por vez (fila). Cancelar mata o processo.
// - Permissões: cada IA tem as suas (interface\ias.mjs). Claude: só lê/escreve arquivos e roda "node", sem --dangerously-skip-permissions.
// - O Claude não pode fazer perguntas (ninguém responde): decide e lista as dúvidas no resumo final.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

// QUAL IA faz o trabalho (Claude Code, Codex, Antigravity, Gemini CLI), modelo e esforço: interface\ias.mjs
// (lá ficam também as permissões de cada uma: no Claude, só ler/escrever arquivos e rodar node)
const MAX_ETAPAS = 300;
import { resolver, adaptador, iaInstalada, infoIA, rodarIA, pararIA, traduzirErroIA, nomeModelo, nomeEsforco, escolha as escolhaIA } from './ias.mjs';
import { PASTA_PREMIUM } from '../motor/premium.mjs';
import { regrasDoPacote } from '../motor/estilos.mjs';
import { lerPerfil, blocoVideoDoPerfil } from './perfis.mjs';
import { avisarWindows, tituloDo } from './avisos-windows.mjs';
import { lerAndamento } from '../motor/andamento.mjs';
import { etapasDaEdicao, porcentagemGeral } from './andamento.mjs';

// opcoes (para usar o mesmo motor em outras tarefas, ex.: "Importar biblioteca" = criar um estilo novo):
//   prefixo  pasta de cada trabalho em projetos\ (video-<id>, estilo-<id>)
//   saida    arquivo que precisa existir no fim para dar "pronto" (video_editado.mp4, exemplo.mp4), ou função (id) => arquivo
//            (cortes = cortes/cortes.json, carrossel = carrossel/carrossel.json)
//   prompt   (id, ajuste, temSaida) => texto do pedido para o Claude
//   tipo     nome do tipo no histórico de tempo/custo (ex.: 'perfil'); vazio = pelo prefixo ou pelo pedido
//   aoTerminar (id, estado, { etapa }) => chamado quando a IA termina (antes de gravar o estado final)
export function criarEditor(RAIZ, PROJETOS = path.join(RAIZ, 'projetos'), opcoes = {}) {
  const PREFIXO = opcoes.prefixo || 'video-';
  const SAIDA = (id) => (typeof opcoes.saida === 'function' ? opcoes.saida(id) : opcoes.saida) || 'video_editado.mp4';
  const fila = [];                 // ids esperando
  const trabalhos = new Map();     // id -> estado (em memória; também vai para o claude.json)
  let rodando = null;              // { id, proc }

  const pasta = (id) => path.join(PROJETOS, `${PREFIXO}${id}`);
  const arqEstado = (id) => path.join(pasta(id), 'trabalho', 'claude.json');
  // HISTÓRICO das edições (projetos/historico-claude.json): tempo, interações e custo equivalente de cada uma → previsão antes da próxima
  const ARQ_HIST = path.join(PROJETOS, 'historico-claude.json');
  const tipoDe = (id) => { if (opcoes.tipo) return opcoes.tipo; if (PREFIXO !== 'video-') return PREFIXO.replace(/-$/, ''); try { const p = JSON.parse(fs.readFileSync(path.join(pasta(id), 'pedido.json'), 'utf8')); return p.tipo === 'cortes' || p.tipo === 'carrossel' ? p.tipo : p.formato || p.tipo || 'video'; } catch { return 'video'; } };
  function anotarHistorico(id, e) {
    if (!e.inicio || !e.fim || e.cancelado) return;
    let h = []; try { h = JSON.parse(fs.readFileSync(ARQ_HIST, 'utf8')); } catch { }
    h.push({ tipo: tipoDe(id), ajuste: !!e.ajuste, ok: e.status === 'pronto', segundos: Math.round((e.fim - e.inicio) / 1000), turnos: e.resultado?.turnos ?? null, custo: e.resultado?.custo ?? null, tokens: e.resultado?.tokens ?? null, ia: e.ia || 'claude', modelo: e.modelo || '', data: new Date(e.fim).toISOString().slice(0, 10) });
    try { fs.writeFileSync(ARQ_HIST, JSON.stringify(h.slice(-300))); } catch { }
  }
  // 1ª vez: começa com as edições que já estão nos claude.json dos projetos (a atual e o "historico" de cada um)
  if (!fs.existsSync(ARQ_HIST)) try {
    const h = [];
    for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
      if (!d.isDirectory() || !d.name.startsWith(PREFIXO)) continue;
      const id = d.name.slice(PREFIXO.length);
      let e; try { e = JSON.parse(fs.readFileSync(arqEstado(id), 'utf8')); } catch { continue; }
      for (const x of [...(e.historico || []), e]) if (x?.inicio && x?.fim && x.fim > x.inicio)
        h.push({ tipo: tipoDe(id), ajuste: !!x.ajuste, ok: x.status === 'pronto', segundos: Math.round((x.fim - x.inicio) / 1000), turnos: x === e ? e.resultado?.turnos ?? null : null, custo: x === e ? e.resultado?.custo ?? null : null, modelo: x.modelo || '', data: new Date(x.fim).toISOString().slice(0, 10), _fim: x.fim });
    }
    h.sort((a, b) => a._fim - b._fim); h.forEach((x) => delete x._fim);
    if (h.length) fs.writeFileSync(ARQ_HIST, JSON.stringify(h.slice(-300)));
  } catch { }
  /** previsão pela MEDIANA das últimas 8 edições que deram certo do mesmo tipo (edição completa e ajuste separados) */
  function previsto(id, ajuste = false) {
    let h = []; try { h = JSON.parse(fs.readFileSync(ARQ_HIST, 'utf8')); } catch { }
    // só as da IA escolhida agora (cada uma tem o seu ritmo e o seu gasto; as antigas, sem "ia", são do Claude)
    const ia = escolhaIA().ia;
    const tipo = tipoDe(id), mesmos = h.filter((x) => x.ok && x.tipo === tipo && !!x.ajuste === !!ajuste && (x.ia || 'claude') === ia).slice(-8);
    if (!mesmos.length) return { tipo, n: 0 };
    const med = (k) => { const v = mesmos.map((x) => x[k]).filter((x) => typeof x === 'number').sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
    return { tipo, n: mesmos.length, segundos: med('segundos'), turnos: med('turnos'), custo: med('custo'), tokens: med('tokens') };
  }
  // ANDAMENTO para a tela (interface\andamento.mjs): etapas, porcentagem medida do que roda no computador e a geral estimada
  const NOME_PREPARO = { fala: 'Reconhecendo a fala', imagem: 'Procurando os momentos fortes na imagem', analise: 'Recortando a pessoa', fundo: 'Montando o fundo novo' };
  function andamento(id, e) {
    if (e.status !== 'editando') return null;
    const P = pasta(id), ehVideo = PREFIXO === 'video-', chamouIA = !!e.iaEm;
    const m = chamouIA ? lerAndamento(P, e.inicio) : null, pr = !chamouIA && e.progresso;
    const medido = pr ? { texto: NOME_PREPARO[pr.etapa] || 'Preparando', pct: pr.pct ?? null, restante: pr.restante ?? null } : m ? { texto: m.texto, pct: m.pct, restante: m.restante } : null;
    let saida = 0; try { saida = fs.statSync(path.join(P, SAIDA(id))).mtimeMs; } catch {}
    const tarefa = e.ajuste ? 'ajuste' : (chamouIA ? e.saidaAntes : saida) > 0 ? 'conferencia' : SAIDA(id) === 'edicao.json' ? 'revisao' : 'edicao';
    const gerando = m?.tipo === 'gerar';
    const fase = !chamouIA ? 'preparar' : gerando ? 'gerar' : tarefa === 'conferencia' || (tarefa !== 'revisao' && saida > (e.saidaAntes || 0)) ? 'conferir' : 'ia';
    // conferência é bem mais curta que uma edição: não dá para comparar com o histórico
    const costuma = tarefa === 'conferencia' ? null : (e.costuma ??= previsto(id, !!e.ajuste).segundos || 0);
    const falta = pr ? pr.restante ?? null : gerando ? m.total : null;
    const geral = porcentagemGeral({ gasto: (Date.now() - e.inicio) / 1000 + (e.gastoAntes || 0), costuma, fase, falta, antes: e.pctGeral });
    if (geral !== null) e.pctGeral = geral; // nunca volta para trás
    return { etapas: ehVideo ? etapasDaEdicao(fase, tarefa, tipoDe(id)) : null, medido, geral };
  }
  const gravar = (id) => {
    const e = trabalhos.get(id); if (!e) return;
    try { fs.mkdirSync(path.dirname(arqEstado(id)), { recursive: true }); fs.writeFileSync(arqEstado(id), JSON.stringify(e, null, 1)); } catch {}
  };
  function ler(id) {
    if (trabalhos.has(id)) return trabalhos.get(id);
    try {
      const e = JSON.parse(fs.readFileSync(arqEstado(id), 'utf8'));
      // servidor foi fechado no meio da edição
      if (e.status === 'editando' || e.status === 'na-fila') {
        // na fila e nunca começada = "Tentar de novo"; começada (ou uma retomada que esperava a vez) = "Continuar de onde parou"
        const comecou = e.status === 'editando' || !!e.retomada;
        Object.assign(e, { status: 'erro', podeRetomar: comecou, erro: comecou
          ? 'A tarefa foi interrompida (o programa foi fechado no meio). Clique em "Continuar de onde parou".'
          : 'O programa foi fechado antes de chegar a vez desta tarefa, então ela não começou. Clique em "Tentar de novo".' });
      }
      trabalhos.set(id, e);
      return e;
    } catch { return null; }
  }
  const etapa = (e, tipo, texto) => {
    if (!texto) return;
    e.etapas.push({ t: Date.now(), tipo, texto: String(texto).slice(0, 2000) });
    if (e.etapas.length > MAX_ETAPAS) e.etapas.splice(0, e.etapas.length - MAX_ETAPAS);
  };

  // a IA escolhida está instalada? (cache em interface\ias.mjs)
  const claudeInstalado = () => iaInstalada(escolhaIA().ia);

  // VÁRIAS VOZES (história com personagens): o app já montou a narração (motor\personagens.mjs) ou diz à IA o que faltou
  function promptVozes(id) {
    let f = null; try { f = JSON.parse(fs.readFileSync(path.join(pasta(id), 'falas.json'), 'utf8')); } catch {}
    const cmd = `node motor\\personagens.mjs --pasta video-${id}`;
    return ['VÁRIAS VOZES: a história tem um áudio por personagem (pedido.personagens). Siga "Várias vozes" da skill video-animado. NÃO rode transcrever.mjs.',
      ...(f ? [`O app JÁ montou a narração na ordem do roteiro: no edicao.json use "narracao": "${f.narracao}" e copie a "legenda" do pedido. O palavras.json já tem o texto certo`,
        `e quem fala; ${cmd} --falas lista as falas com o tempo. Use "naFala": N nas cenas (em vez de "t") e mostre na tela quem está falando.`,
        ...(f.faltando?.length || f.avisos?.length ? ['Leve estes avisos para a última mensagem:', ...(f.faltando || []).map((x) => `- falta o áudio da fala ${x.n}, ${x.nome}: «${x.txt}»`), ...(f.avisos || []).map((a) => '- ' + a)] : [])]
      : ['A narração ainda NÃO foi montada: o roteiro não diz quem fala cada parte (ou não bateu com os áudios). Os textos que o Whisper ouviu em cada áudio estão em',
        `trabalho\\vozes\\*.json. Escreva dialogo.txt na pasta do vídeo (uma fala por linha, "NOME: fala", na ordem da história, sem mudar o que foi falado) e rode ${cmd}.`])];
  }

  const semSom = (id) => { try { return JSON.parse(fs.readFileSync(path.join(pasta(id), 'palavras.json'), 'utf8')).semSom === true; } catch { return false; } };
  function montarPrompt(id, ajuste, temSaida, est = {}) {
    const variasVozes = (() => { try { return !!JSON.parse(fs.readFileSync(path.join(pasta(id), 'pedido.json'), 'utf8')).personagens?.lista?.length; } catch { return false; } })();
    const base = [
      'Você está rodando SOZINHO, chamado pelo botão "Editar agora" da interface do VolktraEditor.',
      'Não há ninguém para responder perguntas: nunca pergunte nada, decida da melhor forma e anote as dúvidas.',
      'Antes de cada etapa, escreva UMA frase curta dizendo o que vai fazer (ex.: "Reconhecendo a fala do vídeo...").',
      'A descrição (description) de cada comando também deve ser em português, curta (o usuário vê na tela).',
      'Para comandos, use só "node" (os scripts do motor, ou node -e para pequenas tarefas como converter um .bat para CRLF).',
      'Use as skills do projeto: editar-video (roteiro geral), escutar-fala, motion-graphics, audio, video-tutorial, video-animado (pedido com tipo \"animado\": vídeo feito do zero) e, no fim, conferir-video.',
      'Pedido com tipo "cortes" (vídeo longo → vários curtos) ou "carrossel" (post em imagens): siga a skill com esse nome (cortes / carrossel) e o referencia.md da pasta dela.',
      'Vídeo animado: siga a seção "Estilo x roteiro" da skill video-animado. Com estilo escolhido, ele guia o vídeo inteiro, mas TUDO o que o roteiro',
      'pedir a mais (cena 3D, giro, cards, tempos, textos, transições) também entra.',
      'No fim, confira item por item se cada pedido do roteiro aparece no vídeo; o que não deu para fazer vai na última mensagem.',
      'NÃO MUDE O QUE O PROGRAMA JÁ FAZ (arquivos de motor\\ e interface\\: volume final -14 LUFS, padrões do topo do editar.mjs, conferir.mjs...) por causa',
      'de um vídeo, de um ajuste ou de um perfil. Se o pedido esbarrar num limite do programa, faça o mais próximo no edicao.json e explique o limite',
      'na última mensagem (o dono decide se o programa muda). Criar coisa nova continua valendo (cena do usuário em cenas\\, como a skill manda).',
      'Nunca deixe comando rodando em segundo plano para esperar depois: rode e espere terminar. O fim de um script é o código de saída',
      '(nunca procure "erro" no texto da saída: a fala do vídeo pode ter "erro"/"errou").',
      'Vídeo longo (mais de 10 min): para olhar o enquadramento use  node motor\\folha.mjs --pasta video-X --de <vídeo> --quadros 8  (rápido).',
      ...(variasVozes ? promptVozes(id) : fs.existsSync(path.join(pasta(id), 'palavras.json')) ? [
        'A FALA JÁ FOI RECONHECIDA pelo app antes de te chamar: o palavras.json está pronto (trabalho\\transcricao.json diz de qual arquivo).',
        'NÃO rode transcrever.mjs de novo (a não ser que você troque o arquivo de onde sai a fala). Vá direto para conferir/corrigir o texto.',
        ...(semSom(id) ? ['ATENÇÃO: o vídeo NÃO TEM SOM (palavras.json vazio). Não há fala nem legenda: monte com os textos que pulam a partir do roteiro, NÃO use "enxugar"',
          'e avise na última mensagem que o vídeo veio sem som.'] : []),
      ] : []),
      ...(fs.existsSync(path.join(pasta(id), 'trabalho', 'fundo.mp4')) && fs.existsSync(path.join(pasta(id), 'trabalho', 'fundo', 'chave.json')) ? [
        'PESSOA NA CÂMERA JÁ PREPARADA pelo app (fundo trocado e/ou rosto escondido, com o recorte do pedido): trabalho\\fundo.mp4.',
        'No edicao.json use "video": "trabalho/fundo.mp4" e "recorte": false. NÃO rode o fundo.mjs de novo (só se mudar o fundo ou o rosto: aí ~1–2 s por segundo de vídeo).',
      ] : []),
      ...((() => { try { return JSON.parse(fs.readFileSync(path.join(pasta(id), 'pedido.json'), 'utf8')).webcam?.arquivo; } catch { return null; } })() ? [
        'WEBCAM POR CIMA anexada (pedido.webcam): o editar.mjs (e o tutorial/animado, que usam ele) já põe sozinho a partir do pedido.',
        'Só escreva "webcam" no edicao.json se o roteiro pedir outro canto/tamanho/formato (copie o do pedido e mude). Não junte a webcam na lista de vídeos.',
        'Confira na folha se ela não cobre algo importante do vídeo (placar, rosto, texto); se cobrir, troque o canto.',
      ] : []),
    ];
    const ped = (() => { try { return JSON.parse(fs.readFileSync(path.join(pasta(id), 'pedido.json'), 'utf8')); } catch { return {}; } })();
    const ehCortes = ped.tipo === 'cortes';
    if (ped.estilo && ped.estilo !== 'livre') base.push(...regrasDoPacote(ped.estilo)); // estilo importado pronto (.zip)
    // ESTILO LIVRE: o usuário é o diretor. Executar exatamente o que ele descreveu e provar isso no livre-checklist.md
    if (ped.estilo === 'livre') base.push(
      'ESTILO LIVRE (pedido.estilo = "livre"): o usuário é o DIRETOR e o roteiro é a planta do vídeo. Execute EXATAMENTE o que ele descreveu',
      '(skill video-animado, "Estilo x roteiro", item 2): cada momento vira cena(s) no edicao.json, NA ORDEM e NO TEMPO pedidos (sem narração: "dur" para',
      'bater os tempos, conferido com --tempos; com narração: na frase que fala daquilo). Não troque um pedido por uma ideia "melhor", não junte nem pule',
      'momentos e não ponha cenas suas no meio que mudem o que ele pediu. Você só decide o que ele NÃO disse (e do jeito que combine com o que ele disse).',
      ...(Array.isArray(ped.momentos) && ped.momentos.length ? ['MOMENTOS que ele marcou na tela (pedido.momentos; valem junto com o roteiro):',
        ...ped.momentos.map((m, i) => `  ${i + 1}. ${m.de || m.ate ? `[${m.de || '?'}–${m.ate || '?'}] ` : ''}${m.texto}`)] : []),
      'Antes do render final, escreva trabalho\\livre-checklist.md: uma linha por momento/pedido, com o tempo no vídeo e [feito] ou [feito diferente: por quê]',
      'ou [não deu: por quê]. Confira na folha (folha.mjs --de final) antes de marcar [feito]. Na última mensagem, resuma essa lista (o que não foi [feito] primeiro).');
    // PERFIL DO CANAL: o vídeo segue o padrão do canal (interface\perfis.mjs; projetos\perfis\<id>\)
    const perfil = ped.perfilCanal ? lerPerfil(ped.perfilCanal) : null;
    if (perfil) base.push('', ...blocoVideoDoPerfil(perfil, ped), '');
    else if (ped.perfilCanal) base.push(`O pedido cita o perfil de canal "${ped.perfilCanal}", mas ele não existe mais: siga só o pedido e avise no fim.`);
    // modelo pronto do Kit Premium escolhido no formulário (premium\\modelos\\<id>.json = edição por área; premium\\carrossel\\<id>.json = carrossel)
    const arqModelo = ped.modelo ? ['modelos', 'carrossel'].map((d) => path.join(PASTA_PREMIUM, d, ped.modelo + '.json')).find((f) => fs.existsSync(f)) : null;
    if (arqModelo && ped.tipo === 'carrossel') base.push(
      `MODELO PRONTO DO KIT PREMIUM (pedido.modelo = "${ped.modelo}"): leia ${path.relative(RAIZ, arqModelo)}. Use o "visual" e as fontes dele (a não ser que o pedido`,
      'tenha escolhido outros) e siga a "estrutura" (ordem e tipo dos slides), adaptando ao assunto do roteiro.');
    else if (arqModelo) base.push(
      `MODELO PRONTO DO KIT PREMIUM (pedido.modelo = "${ped.modelo}"): leia ${path.relative(RAIZ, arqModelo)} e use o "edicao" dele como base do edicao.json`,
      '(legenda, filtro, música, elementos, volumes). O que o pedido e o roteiro pedirem vale por cima: tema da legenda = o do modelo se o pedido estiver',
      'no padrão ("classico"); música = a do pedido se ele escolheu uma. Siga "sons" (qual efeito em cada momento) e "carimbos" (como usar os textos que pulam),',
      'escolha a chamada final em "chamadas" se o roteiro não disser, use as "hashtags" e respeite os "avisos". Troque os textos de exemplo dos elementos',
      '(NOME DO CONVIDADO, @sualoja, DR(A). NOME, CRECI...) pelos do roteiro; se o roteiro não trouxer o dado, tire esse elemento.');
    if (ped.animado) base.push(
      `CORTES EM PÉ DE UM VÍDEO ANIMADO (pedido.animado = ${ped.animado}): siga a seção "Cortes de vídeo animado" do referencia.md da skill cortes.`,
      'O app já ligou o vídeo pronto como longo.mp4 e escreveu o palavras.json (a narração do animado). Não transcreva nem rode enxugar.',
      `Para escolher trechos: node motor\\cortes-animado.mjs --pasta video-${id} --cenas (cenas com tempo) e node motor\\cortes.mjs --pasta video-${id} --texto.`,
      `No edicao.json: "animado": "${ped.animado}", "video": "longo.mp4", "zoomVertical": ${ped.zoomVertical ?? 2.2}; sem música, layout, recorte nem enxugar.`);
    if (ehCortes && ped.modo === 'melhores') base.push(
      `MELHORES MOMENTOS (pedido.modo = "melhores"): cada corte é UMA compilação de ~${ped.duracaoCorte || 60} s com vários trechos do vídeo INTEIRO.`,
      'Siga a seção "Melhores momentos" da skill cortes: no item do corte use "trechos": [{ "inicio", "fim" }, ...] (tempos do vídeo longo) no lugar de inicio/fim;',
      `4 a 10 trechos de 3–15 s cada, somando ${ped.duracaoCorte || 60} s (±10%), cada um começando e terminando numa frase ou ação completa. Quantidade = ${ped.quantidade || 1} vídeo(s)`,
      'de melhores momentos (com 2 ou 3, cada um com trechos DIFERENTES). O cortes.mjs --texto lista os ⚡ pedaços mais fortes; o motor junta, põe whoosh e punch-in nas emendas.');
    // revisão: só na 1ª escolha (sem cortes ainda). Rodadas de live e "gerar mais" continuam gerando direto
    const revisar = ehCortes && ped.revisar && !ajuste && !temSaida;
    const tarefa = ajuste && ehCortes && !temSaida
      ? [`Faça os cortes da pasta projetos\\video-${id} seguindo o CLAUDE.md e a skill cortes (leia o pedido.json e o roteiro.txt, monte o edicao.json,`,
        'gere a pasta cortes\\ com cortes.json e crie o atalho .bat da pasta). Instruções do app para esta rodada:', `«${ajuste}»`,
        'É a 1ª rodada: ainda não existe nenhum corte (comece a lista "cortes" do 1).']
      : ajuste && ehCortes
      ? [`Os cortes da pasta projetos\\video-${id} JÁ FORAM FEITOS (cortes\\cortes.json + edicao.json com a lista "cortes"). O usuário pediu:`, `«${ajuste}»`,
        'Siga a skill cortes. Mexa SÓ no que foi pedido: ajuste de um corte = mude só aquele item da lista "cortes" do edicao.json e refaça',
        'só ele com  node motor\\cortes.mjs --pasta video-' + id + ' --so N ; mais cortes = acrescente itens novos no fim da lista e gere só eles com --so N1,N2,N3.',
        'Nunca rode o cortes.mjs sem --so (refaria todos). Confira o(s) corte(s) refeito(s) com conferir.mjs e folha.mjs --de cortes\\NN-....mp4.',
        'Se o título mudar, o arquivo do corte muda de nome: o cortes.mjs cuida disso. Na última mensagem diga o que mudou em cada corte.']
      : ajuste
      ? [`O vídeo da pasta projetos\\video-${id} JÁ FOI EDITADO. O usuário pediu este ajuste:`, `«${ajuste}»`,
        'Leia o edicao.json atual. PRIMEIRO veja se esse ajuste já está feito (no edicao.json e no video_editado.mp4, olhando os quadros com folha.mjs --de final).',
        'Se JÁ estiver feito, não gere o vídeo de novo: só confira (skill conferir-video) e diga que já estava assim.',
        'Se não estiver, faça o ajuste (no edicao.json ou no que for preciso, sempre seguindo o CLAUDE.md) e gere o video_editado.mp4 de novo.',
        ...(est.guardarNoPerfil && perfil ? [
          `O usuário marcou "⭐ Guardar no perfil": este ajuste passa a valer para TODOS os próximos vídeos do canal «${perfil.nome}».`,
          'Depois de fazer o ajuste, escreva em trabalho\\regra-perfil.txt a REGRA GERAL em 1 ou 2 frases, no imperativo, sem citar o conteúdo deste vídeo',
          '(ex.: o pedido "abaixa a música, tá alta" vira "Música fixa em 3% o vídeo todo"). Se a regra contradiz uma regra antiga do canal, diga qual na',
          'última mensagem (a nova vale; o app troca o modelo aprovado do canal por este vídeo).'] : [])]
      : temSaida
      ? [`O vídeo da pasta projetos\\video-${id} JÁ ESTÁ PRONTO (o resultado já existe: video_editado.mp4, ou a pasta cortes\\ ou carrossel\\). NÃO refaça a edição:`,
        'só VALIDE se está ok — siga a skill conferir-video (conferir.mjs + folha.mjs --de final) e compare com o pedido.json, o roteiro.txt e o CLAUDE.md.',
        'Só corrija e gere de novo se achar um problema de verdade (formato/resolução, volume fora de -14 LUFS, legenda errada ou fora da tela,',
        'texto que pula cortado, pedido do roteiro que ficou de fora). Se estiver tudo certo, não mexa em nada.',
        'Se faltar o atalho .bat da pasta, crie.']
      : [`Edite o vídeo da pasta projetos\\video-${id} seguindo o CLAUDE.md ("Ao montar o edicao.json" e o "Como fazer" do formato) e a skill do tipo:`,
        'leia o pedido.json e o roteiro.txt, monte o edicao.json (o formato já vem no pedido), transcreva, confira e corrija o texto,',
        'gere o resultado (video_editado.mp4; nos cortes, a pasta cortes\\ com cortes.json; no carrossel, a pasta carrossel\\) e crie o atalho .bat da pasta.',
        ...(revisar ? ['CORTES COM REVISÃO: escolha os trechos e monte o edicao.json completo (titulo, inicio, fim, carimbos, chamada, legendaPost, hashtags',
          'e também "nota" de 1 a 10 e "motivo" em 1 frase curta para cada corte) e PARE: NÃO rode o cortes.mjs para gerar os vídeos.',
          'O usuário vai revisar os trechos numa linha do tempo e gerar pela tela. Pode rodar o cortes.mjs --texto e o folha.mjs normalmente.',
          'Na última mensagem, diga quantos trechos sugeriu e que ele pode revisar e gerar em Meus vídeos → "Revisar cortes".'] : [])];
    const fim = [
      'Ao terminar, sua ÚLTIMA mensagem é para o usuário (português do Brasil, texto simples, curto, sem tabelas):',
      'o que foi feito, os trechos da legenda com dúvida (com o tempo) e os avisos (vídeo de baixa resolução, conteúdo de terceiros,',
      'dados pessoais na tela). Se não conseguir terminar, explique o motivo em uma frase simples.',
    ];
    return [...base, '', ...tarefa, '', ...fim].join('\n');
  }

  // CONTINUAR DE ONDE PAROU (limite de uso da conta, programa fechado, cancelado): o que a IA já tinha feito, para não começar do zero.
  // Claude com o id da conversa = --resume (ele lembra de tudo) + o pedido curto; sem ele (outra IA, conversa sumiu) = pedido inteiro + este bloco.
  const MARCA_RETOMAR = '↻ Continuar de onde parou'; // as etapas antes desta linha são da vez anterior (já estão em retomada.feito)
  function blocoRetomada(r, curto) {
    const feito = (r.feito || []).map((x) => `- ${x}`);
    const regras = [
      'NÃO comece do zero. Antes de tudo, olhe o que já existe nos arquivos (a pasta do trabalho e o que as etapas citam) e continue do passo em que parou.',
      'Não refaça o que já está pronto e não crie de novo o que já existe: um estilo, cena, modelo ou arquivo que você já criou continua com o MESMO id/nome',
      '(nunca crie um segundo). Se um arquivo ficou pela metade (ex.: um render cortado, um JSON incompleto), termine ou corrija ele.',
      'Comando de render/transcrição que parou no meio: rode o mesmo de novo (o motor continua de onde parou).',
    ];
    if (curto) return [`A tarefa parou no meio (${r.motivo || 'interrompida'}). Agora dá para continuar.`, ...regras,
      'Siga o pedido original desta conversa até o fim, inclusive a última mensagem para o usuário.'].join('\n');
    return ['CONTINUANDO UMA TAREFA QUE PAROU NO MEIO' + (r.motivo ? ` (motivo: ${r.motivo})` : '') + '.',
      ...(feito.length ? ['O que já tinha sido feito antes de parar (as últimas etapas, em ordem):', ...feito] : []), ...regras,
      'O pedido original vem a seguir.', ''].join('\n');
  }
  // resumo das etapas de uma tarefa (para a próxima continuar): o que a IA disse e fez, sem as linhas do sistema
  const resumoFeito = (e) => [...(e.retomada?.feito || []), ...(e.etapas || []).slice(e.retomada ? (e.etapas || []).findLastIndex((x) => x.texto === MARCA_RETOMAR) + 1 : 0).filter((x) => x.tipo === 'claude' || x.tipo === 'acao')
    .map((x) => String(x.texto).replace(/\s+/g, ' ').slice(0, 220))].slice(-40);

  // frase amigável para cada ferramenta que o Claude usa
  function descreverFerramenta(nome, inp = {}) {
    const cmd = String(inp.command || '');
    const arq = inp.file_path ? path.basename(inp.file_path) : '';
    if (/transcrever\.mjs/.test(cmd)) return 'Reconhecendo a fala (Whisper)';
    if (/personagens\.mjs/.test(cmd)) return /--falas/.test(cmd) ? 'Vendo o tempo de cada fala' : 'Montando as vozes dos personagens';
    if (/tutorial\.mjs/.test(cmd)) return /--ate\s+tela/.test(cmd) ? 'Juntando a gravação de tela' : 'Gerando o vídeo tutorial';
    if (/animado\.mjs/.test(cmd)) return /--previa/.test(cmd) ? 'Desenhando a prévia das cenas' : /--tempos/.test(cmd) ? 'Calculando o tempo das cenas' : /--t\s/.test(cmd) ? 'Olhando um quadro de perto' : 'Desenhando o vídeo animado';
    if (/fundo\.mjs/.test(cmd)) return /--previa/.test(cmd) ? 'Olhando a prévia do fundo novo' : 'Trocando o fundo / escondendo o rosto';
    if (/visuais\.mjs/.test(cmd)) return 'Conferindo ícones e cores';
    if (/visual\.mjs/.test(cmd)) return 'Procurando os momentos fortes na imagem do vídeo';
    if (/rosto\.mjs/.test(cmd)) return 'Testando o enquadramento no rosto de quem fala';
    if (/editar\.mjs/.test(cmd)) return 'Gerando o vídeo editado (legenda, efeitos, áudio)';
    if (/folha\.mjs/.test(cmd)) return 'Olhando os quadros do vídeo';
    if (/fontes\.mjs/.test(cmd)) return 'Conferindo as fontes';
    if (/conferir\.mjs/.test(cmd)) return /--palavras/.test(cmd) ? 'Conferindo a legenda palavra por palavra' : 'Conferindo formato e volume do vídeo';
    if (/juntar\.mjs/.test(cmd)) return 'Juntando os vídeos';
    if (/voz\.mjs/.test(cmd)) return 'Aprimorando a narração';
    if (/enxugar\.mjs/.test(cmd)) return 'Cortando pausas e "éé" da fala';
    if (/cortes\.mjs/.test(cmd)) return /--texto/.test(cmd) ? 'Lendo a transcrição para achar os melhores trechos' : /--so\s/.test(cmd) ? 'Refazendo um corte' : 'Gerando os cortes';
    if (/carrossel\.mjs/.test(cmd)) return /--so\s/.test(cmd) ? 'Refazendo um slide' : 'Desenhando os slides do carrossel';
    if (nome === 'Skill') return `Consultando o guia "${inp.skill || ''}"`;
    if (nome === 'Read') return /\.(png|jpe?g)$/i.test(arq) ? `Olhando ${arq}` : `Lendo ${arq}`;
    if (nome === 'Write') return `Escrevendo ${arq}`;
    if (nome === 'Edit') return `Ajustando ${arq}`;
    if (nome === 'Glob' || nome === 'Grep') return 'Procurando arquivos';
    if (cmd) return inp.description || 'Rodando um comando';
    return nome;
  }

  const traduzirErro = (ia, txt) => traduzirErroIA(ia, txt) || 'A edição parou sem explicar o motivo.';

  function proximo() {
    if (rodando || !fila.length) return;
    const id = fila.shift();
    const e = trabalhos.get(id);
    if (!e || e.status !== 'na-fila') return proximo();
    Object.assign(e, { status: 'editando', inicio: Date.now() });
    gravar(id);
    rodando = { id, proc: null };
    // a parte pesada e sem IA (juntar vídeos + reconhecer a fala) roda ANTES, pelo próprio app:
    // o Claude não fica esperando (e gastando) enquanto o Whisper trabalha
    const parou = (err) => { e.erro = 'A edição parou por um erro no computador: ' + String(err?.message || err).slice(0, 300) + '. Tente de novo.'; return false; };
    prepararFala(id, e).then((ok) => (ok && !e.cancelado ? prepararFundo(id, e) : ok)).catch(parou).then((ok) => {
      if (ok && !e.cancelado) { try { return chamarClaude(id, e); } catch (err) { parou(err); } }
      rodando = null;
      e.fim = Date.now();
      if (e.cancelado) Object.assign(e, { status: 'erro', erro: 'Edição cancelada. O reconhecimento da fala continua de onde parou na próxima vez.' });
      else Object.assign(e, { status: 'erro', erro: e.erro || 'Não consegui reconhecer a fala do vídeo.' });
      etapa(e, 'sistema', 'A edição parou.');
      gravar(id); atualizarPedido(id, 'erro');
      proximo();
    });
  }

  // roda um script do motor (sem IA) com as linhas de saída lidas ao vivo; resolve com o código de saída
  function rodarMotor(id, e, script, args, aoLer) {
    return new Promise((ok) => {
      const proc = spawn(process.execPath, [path.join('motor', script), ...args], { cwd: RAIZ, windowsHide: true });
      rodando = { id, proc };
      let resto = '', ultimas = [];
      const linha = (l) => { if (!l.trim()) return; ultimas.push(l); if (ultimas.length > 8) ultimas.shift(); aoLer?.(l); };
      proc.stdout.on('data', (b) => { resto += b.toString('utf8'); const ls = resto.split(/\r?\n/); resto = ls.pop(); ls.forEach(linha); });
      proc.stderr.on('data', (b) => String(b).split(/\r?\n/).filter((l) => l.trim() && !/Warning|--trace-warnings/.test(l)).forEach((l) => { ultimas.push(l); if (ultimas.length > 8) ultimas.shift(); }));
      proc.on('close', (codigo) => { linha(resto); ok({ codigo, ultimas }); });
      proc.on('error', (err) => ok({ codigo: -1, ultimas: [err.message] }));
    });
  }

  /** andamento do reconhecimento da fala (linhas PROGRESSO do transcrever.mjs): barra da tela + uma linha a cada 10% */
  function progressoFala(id, e) {
    let ultimoMarco = -1;
    const min = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')} min` : s < 60 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
    return (l) => {
      const m = l.match(/^PROGRESSO (\{.*\})$/); if (!m) return;
      let d; try { d = JSON.parse(m[1]); } catch { return; }
      const pct = Math.floor(d.feitos / Math.max(1, d.total) * 100);
      e.progresso = { etapa: 'fala', pct, ...d };
      // uma linha a cada 10% (a barra da tela usa e.progresso)
      if (Math.floor(pct / 10) > ultimoMarco) {
        ultimoMarco = Math.floor(pct / 10);
        etapa(e, 'sistema', `Reconhecendo a fala: ${pct}% (${min(d.segundosVideo)} de ${min(d.duracao)})${d.restante ? ` · falta ~${min(d.restante)}` : ''}`);
      }
      gravar(id);
    };
  }

  /** várias vozes: reconhece cada áudio, corta e monta a narração na ordem do roteiro (motor\personagens.mjs, sem IA) */
  async function prepararVozes(id, e, P) {
    etapa(e, 'acao', 'Montando as vozes dos personagens na ordem do roteiro (no seu computador, sem IA)'); gravar(id);
    fs.rmSync(path.join(P, 'falas.json'), { force: true }); // só vale a montagem desta vez
    const r = await rodarMotor(id, e, 'personagens.mjs', ['--pasta', P], progressoFala(id, e));
    delete e.progresso;
    if (e.cancelado) return false;
    if (r.codigo === 1 || r.codigo === -1) { e.erro = 'Não consegui montar as vozes dos personagens: ' + r.ultimas.slice(-3).join(' ').slice(0, 400); return false; }
    if (r.codigo !== 0) { etapa(e, 'sistema', r.codigo === 3 ? 'O roteiro não diz quem fala cada parte: a IA vai organizar as falas.' : r.codigo === 2 ? 'Faltam áudios dos personagens.' : 'As falas não bateram com o roteiro: a IA vai organizar.'); gravar(id); return true; }
    let f = null; try { f = JSON.parse(fs.readFileSync(path.join(P, 'falas.json'), 'utf8')); } catch {}
    if (f) etapa(e, 'sistema', `Vozes montadas: ${f.falas.length} falas de ${new Set(f.falas.map((x) => x.quem)).size} vozes.${f.faltando.length ? ` Falta o áudio de ${f.faltando.length} ${f.faltando.length === 1 ? 'fala' : 'falas'}.` : ''} Agora a IA monta as cenas.`);
    for (const a of f?.avisos || []) etapa(e, 'sistema', a);
    gravar(id); return true;
  }

  /** juntar vídeos e reconhecer a fala (só nos formatos com fala de vídeo: cortes, somente vídeo, vídeo + narração) */
  async function prepararFala(id, e) {
    if (PREFIXO !== 'video-' || opcoes.prompt) return true;
    const P = pasta(id);
    let p; try { p = JSON.parse(fs.readFileSync(path.join(P, 'pedido.json'), 'utf8')); } catch { return true; }
    const formato = p.tipo === 'cortes' ? 'cortes' : p.formato;
    if (formato === 'animado' && p.personagens?.lista?.length) return prepararVozes(id, e, P);
    if (!['cortes', 'somente-video', 'video-narracao'].includes(formato)) return true;
    if (p.animado) { // cortes em pé de um vídeo ANIMADO: a fala vem da narração do próprio animado (motor\cortes-animado.mjs)
      etapa(e, 'acao', 'Preparando o vídeo animado (fala e vídeo pronto, sem reconhecer de novo)'); gravar(id);
      const r = await rodarMotor(id, e, 'cortes-animado.mjs', ['--pasta', P, '--preparar']);
      if (e.cancelado) return false;
      if (r.codigo !== 0) { e.erro = 'Não consegui preparar o vídeo animado: ' + r.ultimas.slice(-2).join(' '); return false; }
      return true;
    }
    if (p.aovivo) return true; // live: a fala é reconhecida em blocos pelo motoraovivo.mjs enquanto grava
    // chat da live (vídeo baixado por link): o que o público mais curtiu vira sinal para os cortes (motorchat.mjs)
    if (formato === 'cortes' && p.link && p.chat !== false && !fs.existsSync(path.join(P, 'trabalho', 'chat.json'))) {
      etapa(e, 'acao', 'Baixando o chat da live (para achar os momentos que o público mais curtiu)'); gravar(id);
      const r = await rodarMotor(id, e, 'chat.mjs', ['--pasta', P]);
      if (e.cancelado) return false;
      const l = r.ultimas.find((x) => /^Chat:|não tem chat/.test(x)); if (l) { etapa(e, 'sistema', l); gravar(id); }
    }
    const videos = Array.isArray(p.videos) ? p.videos : [];
    if (videos.length > 1 && !fs.existsSync(path.join(P, 'juntado.mp4'))) {
      etapa(e, 'acao', `Juntando os ${videos.length} vídeos`); gravar(id);
      const r = await rodarMotor(id, e, 'juntar.mjs', ['--pasta', P]);
      if (e.cancelado) return false;
      if (r.codigo !== 0) { e.erro = 'Não consegui juntar os vídeos: ' + r.ultimas.slice(-3).join(' '); return false; }
    }
    const fonte = p.narracao || (videos.length > 1 ? 'juntado.mp4' : videos[0]);
    if (!fonte || !fs.existsSync(path.join(P, fonte))) return true; // o Claude se vira (e explica)
    // já reconhecida (do mesmo arquivo)? não faz de novo
    const st = fs.statSync(path.join(P, fonte));
    // mesmo arquivo = mesmo nome, tamanho e data (o resto da chave é modelo e janela, que o transcrever escolhe)
    const doArquivo = [path.basename(fonte), st.size, Math.round(st.mtimeMs)].join('|') + '|';
    let feita = {}; try { feita = JSON.parse(fs.readFileSync(path.join(P, 'trabalho', 'transcricao.json'), 'utf8')); } catch {}
    if (fs.existsSync(path.join(P, 'palavras.json')) && (!feita.chave || String(feita.chave).startsWith(doArquivo))) {
      etapa(e, 'sistema', 'A fala já estava reconhecida (não precisa fazer de novo).'); gravar(id);
      return formato === 'cortes' ? prepararImagem(id, e, P, fonte) : true;
    }
    const retomando = fs.existsSync(path.join(P, 'trabalho', 'transcricao-parcial.json'));
    etapa(e, 'acao', retomando ? 'Reconhecendo a fala (Whisper) — continuando de onde parou' : 'Reconhecendo a fala (Whisper, no seu computador)'); gravar(id);
    const r = await rodarMotor(id, e, 'transcrever.mjs', ['--pasta', P, '--video', fonte, ...(opcoes.dispositivoFala ? ['--dispositivo', opcoes.dispositivoFala()] : [])], progressoFala(id, e));
    delete e.progresso;
    if (e.cancelado) return false;
    if (r.codigo !== 0) { e.erro = 'O reconhecimento da fala parou: ' + r.ultimas.slice(-3).join(' ').slice(0, 400); return false; }
    etapa(e, 'sistema', semSom(id) ? 'Este vídeo não tem som: vai sair sem legenda. Agora a IA monta.' : formato === 'cortes' ? 'Fala reconhecida.' : 'Fala reconhecida. Agora a IA escolhe e monta.'); gravar(id);
    return formato === 'cortes' ? prepararImagem(id, e, P, fonte) : true;
  }

  /** pessoa na câmera (pedido.fundoNovo: trocar o fundo / esconder o rosto) → trabalho\fundo.mp4 pelo motor\fundo.mjs, sem IA.
   *  Falhar aqui não para a edição (o Claude vê o erro e se vira). Se nada mudou, o fundo.mjs não refaz. */
  async function prepararFundo(id, e) {
    if (PREFIXO !== 'video-' || opcoes.prompt) return true;
    const P = pasta(id);
    let p; try { p = JSON.parse(fs.readFileSync(path.join(P, 'pedido.json'), 'utf8')); } catch { return true; }
    const f = p.fundoNovo;
    if (!f || (!f.tipo && !f.rosto) || !['somente-video', 'video-narracao'].includes(p.formato)) return true;
    const fonte = (p.videos || []).length > 1 ? 'juntado.mp4' : p.videos?.[0];
    if (!fonte || !fs.existsSync(path.join(P, fonte))) return true;
    etapa(e, 'acao', `${f.tipo ? 'Trocando o fundo' : ''}${f.tipo && f.rosto ? ' e ' : ''}${f.rosto ? 'escondendo o rosto' : ''} (no seu computador, sem IA)`); gravar(id);
    let ultimo = '';
    const r = await rodarMotor(id, e, 'fundo.mjs', ['--pasta', P, '--de', fonte], (l) => {
      const m = l.match(/^PROGRESSO ({.*})$/); if (!m) { if (/^Já pronto/.test(l)) etapa(e, 'sistema', 'O fundo já estava pronto (nada mudou).'); return; }
      let d; try { d = JSON.parse(m[1]); } catch { return; }
      e.progresso = { ...d, etapa: d.etapa === 'analise' ? 'analise' : 'fundo' };
      const marco = `${d.etapa}${Math.floor(d.pct / 25)}`;
      if (marco !== ultimo) { ultimo = marco; etapa(e, 'sistema', `${d.etapa === 'analise' ? 'Recortando a pessoa e achando o rosto' : 'Montando o vídeo'}: ${d.pct}%${d.restante ? ` · falta ~${d.restante} s` : ''}`); }
      gravar(id);
    });
    delete e.progresso;
    if (e.cancelado) return false;
    etapa(e, 'sistema', r.codigo === 0 ? 'Fundo e rosto prontos. Agora a IA monta a edição.' : 'Não consegui trocar o fundo/esconder o rosto: ' + r.ultimas.slice(-2).join(' ').slice(0, 300)); gravar(id);
    return true;
  }

  /** cortes: mede a imagem do vídeo longo (motor\visual.mjs: morte, vitória, susto na tela) antes do Claude. Falhar aqui não para a edição. */
  async function prepararImagem(id, e, P, fonte) {
    etapa(e, 'acao', 'Procurando os momentos fortes na imagem (mudanças bruscas na tela)'); gravar(id);
    let ultimoMarco = -1;
    const r = await rodarMotor(id, e, 'visual.mjs', ['--pasta', P, '--de', fonte], (l) => {
      const m = l.match(/^PROGRESSO (\{.*\})$/); if (!m) return;
      let d; try { d = JSON.parse(m[1]); } catch { return; }
      e.progresso = { etapa: 'imagem', ...d };
      if (Math.floor(d.pct / 25) > ultimoMarco) {
        ultimoMarco = Math.floor(d.pct / 25);
        etapa(e, 'sistema', `Olhando a imagem: ${d.pct}%${d.restante ? ` · falta ~${Math.max(1, Math.round(d.restante / 60))} min` : ''}`);
      }
      gravar(id);
    });
    delete e.progresso;
    if (e.cancelado) return false;
    etapa(e, 'sistema', r.codigo === 0 ? 'Imagem medida. Agora a IA escolhe e monta.' : 'Não consegui medir a imagem (segue só com a fala e o áudio).'); gravar(id);
    return true;
  }

  function chamarClaude(id, e) {
    const ia = e.ia || escolhaIA().ia, A = adaptador(ia);
    e.iaEm ??= Date.now();
    etapa(e, 'sistema', `Chamando o ${A.nome}...`);
    gravar(id);

    // continuando: a "saída de antes" é a da 1ª vez (o exemplo.mp4/vídeo pode ter saído na vez que parou), e a tarefa é a mesma
    const r0 = e.retomada, sessao = r0?.sessao && A.retoma ? r0.sessao : '';
    const antes = e.saidaAntes ??= r0 ? r0.saidaAntes : (() => { try { return fs.statSync(path.join(pasta(id), SAIDA(id))).mtimeMs; } catch { return 0; } })();
    if (r0) etapa(e, 'sistema', sessao ? 'Continuando de onde parou (a IA lembra da conversa anterior).' : 'Continuando de onde parou (a IA recebe a lista do que já foi feito).');
    const pedidoOriginal = (opcoes.prompt || montarPrompt)(id, e.ajuste, antes > 0, e);
    const prompt = !r0 ? pedidoOriginal : sessao ? blocoRetomada(r0, true) : blocoRetomada(r0, false) + pedidoOriginal;
    // o pedido vai pela entrada (sem problema de aspas); cada IA tem o seu jeito de chamar e de contar o andamento (interface\ias.mjs)
    const { proc, fim } = rodarIA({ ia, modo: 'agente', cwd: RAIZ, modelo: e.modelo || '', esforco: e.esforco || '', sessao, prompt,
      aoEvento(ev) {
        if (ev.tipo === 'init') { if (ev.sessao) e.sessao = ev.sessao; etapa(e, 'sistema', `${A.nome} conectado${ev.modelo ? ` (${ev.modelo})` : ''}`); }
        else if (ev.tipo === 'mensagem') etapa(e, 'claude', ev.texto);
        else if (ev.tipo === 'ferramenta') etapa(e, 'acao', descreverFerramenta(ev.nome, ev.input));
        else if (ev.tipo === 'erro' && ev.texto) etapa(e, 'sistema', `${A.curto}: ${String(ev.texto).slice(0, 300)}`);
        else if (ev.tipo === 'tokens') e.tokens = ev.total; // a tela lê a cada 1,5 s
        else return;
        gravar(id);
      } });
    rodando = { id, proc };
    fim.then((r) => {
      e.resultado = { ok: r.ok, texto: r.texto, custo: r.custo, turnos: r.turnos, tokens: r.tokens?.total ?? null };
      if (r.tokens?.total) e.tokens = r.tokens.total;
      if (r.negados?.length) e.negados = r.negados;
      const stderr = [...r.erros, r.stderr].filter(Boolean).join('\n'), codigo = r.codigo;
      if (r.sessao) e.sessao = r.sessao;
      rodando = null;
      // a conversa anterior não existe mais (apagada, outro computador): continua pela lista do que já foi feito
      if (sessao && !r.ok && !e.cancelado && /no conversation found|session[^\n]{0,30}not found|could not (find|resume)/i.test([stderr, r.texto].join('\n'))) {
        etapa(e, 'sistema', 'Não achei a conversa anterior: continuando pelo que já está nos arquivos.');
        delete e.retomada.sessao; gravar(id);
        return chamarClaude(id, e);
      }
      const agora = (() => { try { return fs.statSync(path.join(pasta(id), SAIDA(id))).mtimeMs; } catch { return 0; } })();
      const gerou = agora > antes;
      e.fim = Date.now();
      e.refeito = gerou;
      // já existia e o Claude só conferiu (estava ok / o ajuste já estava feito) = pronto também
      if (e.cancelado) Object.assign(e, { status: 'erro', erro: 'Edição cancelada.', podeRetomar: true });
      else if (e.resultado?.ok && agora > 0) { e.status = 'pronto'; e.resumo = e.resultado.texto; }
      else {
        e.status = 'erro';
        e.podeRetomar = true; // parou no meio (limite da conta, erro): dá para continuar de onde parou
        if (r.limite) e.limite = r.limite;
        e.resumo = e.resultado?.texto || null;
        e.erro = traduzirErro(ia, e.resultado?.ok ? (e.resultado.texto || `O ${A.nome} terminou, mas o ${SAIDA(id)} não foi gerado.`)
          : [stderr, e.resultado?.texto].filter(Boolean).join('\n') || `código ${codigo}`);
      }
      etapa(e, 'sistema', e.status !== 'pronto' ? 'A edição parou.' : gerou ? (opcoes.textoPronto || 'Vídeo pronto!') : 'Conferido: o vídeo já estava ok (não precisou refazer).');
      try { opcoes.aoTerminar?.(id, e, { etapa: (t) => etapa(e, 'sistema', t) }); } catch (err) { etapa(e, 'sistema', 'Aviso: ' + err.message); }
      if (!e.cancelado) avisarWindows(e.status === 'pronto' ? `${(opcoes.textoPronto || 'Vídeo pronto!').replace(/!$/, '')}: ${tituloDo(pasta(id))}` : `Parou: ${tituloDo(pasta(id))}`,
        e.status === 'pronto' ? 'Abra o VolktraEditor para conferir.' : e.erro || 'Abra o VolktraEditor para ver o que houve.');
      gravar(id);
      anotarHistorico(id, e);
      atualizarPedido(id, e.status);
      proximo();
    });
  }

  function atualizarPedido(id, status) {
    const arq = path.join(pasta(id), 'pedido.json');
    try { const p = JSON.parse(fs.readFileSync(arq, 'utf8')); p.status = status; fs.writeFileSync(arq, JSON.stringify(p, null, 1), 'utf8'); } catch {}
  }

  return {
    claudeInstalado,
    /** tem edição rodando ou na fila? (o programa não fecha no meio dela) */
    ocupado: () => !!rodando || fila.length > 0,
    infoClaude: infoIA,
    // estado para a tela (com a posição na fila)
    estado(id) {
      const e = ler(id); if (!e) return null;
      return { ...e, posicaoFila: e.status === 'na-fila' ? fila.indexOf(id) + 1 + (rodando ? 1 : 0) : 0, previsto: ['editando', 'na-fila'].includes(e.status) ? previsto(id, !!e.ajuste) : null, andamento: andamento(id, e) };
    },
    previsto,
    /** o texto que a IA receberia agora (para conferir/testar o pedido sem chamar a IA) */
    textoDoPedido(id, ajuste = '', extra = {}) {
      const temSaida = fs.existsSync(path.join(pasta(id), SAIDA(id)));
      return (opcoes.prompt || montarPrompt)(id, String(ajuste || ''), temSaida, extra);
    },
    status(id) { const e = ler(id); return e?.status || null; },
    /** esquece o estado guardado em memória (projeto ou cortes excluídos); não mexe em edição rodando/na fila */
    esquecer(id) { if (rodando?.id === id || fila.includes(id)) return false; trabalhos.delete(id); return true; },
    // extra = { guardarNoPerfil } (ajuste que também vira regra do perfil do canal)
    iniciar(id, ajuste = '', modeloPedido = '', esforcoPedido = '', extra = {}) {
      // vale o que o usuário escolheu na hora do pedido (vazio = a escolha guardada da tela)
      const { ia, modelo, esforco } = resolver(modeloPedido, esforcoPedido);
      if (!fs.existsSync(path.join(pasta(id), 'pedido.json')) && !fs.existsSync(path.join(pasta(id), 'edicao.json'))) throw new Error('Essa pasta não tem pedido.json.');
      const atual = ler(id);
      if (atual && (atual.status === 'editando' || atual.status === 'na-fila')) throw new Error('Esse vídeo já está sendo editado.');
      if (!iaInstalada(ia)) throw new Error(traduzirErroIA(ia, 'ENOENT'));
      const historico = atual?.historico || [];
      if (atual?.fim) historico.push({ inicio: atual.inicio, fim: atual.fim, status: atual.status, ajuste: atual.ajuste || null });
      // CONTINUAR DE ONDE PAROU: mesma tarefa (mesmo ajuste), com o que já foi feito e o id da conversa (se for a mesma IA)
      const retomar = !!extra.retomar && atual?.status === 'erro' && !!atual.podeRetomar;
      if (retomar) ajuste = atual.ajuste || '';
      const retomada = retomar ? {
        feito: resumoFeito(atual), motivo: String(atual.erro || '').split('\n')[0].slice(0, 200),
        sessao: (atual.ia || 'claude') === ia ? atual.sessao || atual.retomada?.sessao || null : null,
        // o resultado já existia ANTES da tarefa que parou? (decide o pedido: criar x só conferir)
        // (parou antes de chamar a IA: o arquivo ainda é o de antes)
        saidaAntes: atual.saidaAntes ?? (() => { try { return fs.statSync(path.join(pasta(id), SAIDA(id))).mtimeMs; } catch { return 0; } })(),
      } : null;
      // continuando: o tempo já gasto conta na porcentagem geral (senão ela voltaria ao zero)
      const gastoAntes = retomar && atual.inicio ? Math.round((atual.gastoAntes || 0) + Math.max(0, (atual.fim || atual.etapas?.at(-1)?.t || atual.inicio) - atual.inicio) / 1000) : 0;
      const e = { status: 'na-fila', pedidoEm: Date.now(), ...(retomada ? { retomada, gastoAntes, pctGeral: atual.pctGeral || 0 } : {}), ajuste: String(ajuste || '').trim().slice(0, 2000) || null, ...((extra.guardarNoPerfil || (retomar && atual.guardarNoPerfil)) && String(ajuste || '').trim() ? { guardarNoPerfil: true } : {}), ia, modelo: modelo || null, esforco: esforco || null, etapas: [], historico: historico.slice(-20) };
      trabalhos.set(id, e);
      if (retomar) { e.etapas.push(...(atual.etapas || []).slice(-150)); etapa(e, 'sistema', MARCA_RETOMAR); }
      etapa(e, 'sistema', (e.ajuste ? `Ajuste pedido: ${e.ajuste}` : 'Edição pedida') + ` · IA: ${adaptador(ia).nome}`
        + ` · modelo: ${nomeModelo(ia, modelo)} · esforço: ${nomeEsforco(ia, esforco)}`);
      gravar(id);
      atualizarPedido(id, 'na-fila');
      fila.push(id);
      proximo();
      return this.estado(id);
    },
    cancelar(id) {
      const e = ler(id); if (!e) return false;
      if (e.status === 'na-fila') { fila.splice(fila.indexOf(id), 1); Object.assign(e, { status: 'erro', erro: 'Edição cancelada.', fim: Date.now() }); gravar(id); atualizarPedido(id, 'erro'); return true; }
      if (rodando?.id === id) {
        e.cancelado = true;
        // mata o claude e tudo que ele abriu (ffmpeg, navegador...)
        if (!rodando.proc) return true; // entre uma etapa e outra: para antes da próxima
        if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(rodando.proc.pid), '/T', '/F'], { windowsHide: true });
        else rodando.proc.kill('SIGTERM');
        return true;
      }
      return false;
    },
  };
}
