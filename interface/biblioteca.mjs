// =====================================================================================
// VolktraEditor — ESTILOS DE VÍDEO (menus "Importar biblioteca" e "Estilos de vídeo")
// Um estilo é um MOLDE: todo vídeo animado pedido com ele sai daquele jeito. Por isso dá para:
//   - criar um estilo novo a partir de vídeo(s) de exemplo (Importar biblioteca / "Clonar estilo" da área YouTube);
//   - pedir AJUSTE em qualquer estilo, inclusive nos que vêm com o programa (Estilos de vídeo → Pedir ajuste);
//   - criar uma VARIAÇÃO (cópia com o ajuste, sem mexer no original).
// Cada trabalho vira projetos\estilo-<pasta>\ (pedido.json + estilo.json + exemplo.mp4). Estilo que vem com o programa
// ganha a pasta na 1ª vez que alguém pede ajuste (pedido.embutido = true, pedido.estiloId = id no ESTILOS).
// Usa o mesmo motor do "Editar agora" (interface\edicao-claude.mjs) com prefixo "estilo-" e saída "exemplo.mp4".
// =====================================================================================

// pasta do modelo de exemplo de cada estilo (o Explicativo = exemplos\animado)
import { pastaExemploRel } from '../motor/premium.mjs';
import { pacoteDoEstilo } from '../motor/estilos.mjs';
// (os estilos do Kit Premium ficam em premium\exemplos\animado-<id>; os criados pelo usuário, em exemplos\animado-<id>)
export const modeloDoEstilo = (estiloId) => pastaExemploRel(estiloId === 'padrao' ? 'animado' : `animado-${estiloId}`);

// info = { pedido, estilo } lidos da pasta (o servidor passa)
export function promptEstilo(id, ajuste, temSaida, info = {}) {
  const pasta = `projetos\\estilo-${id}`;
  const pedido = info.pedido || {}, est = info.estilo || null;
  const estiloId = est?.id || pedido.estiloId || null;
  const modelo = estiloId ? modeloDoEstilo(estiloId) : 'exemplos\\animado-<id>';
  const nome = est?.nome || pedido.titulo || estiloId || id;
  const base = [
    'Você está rodando SOZINHO, chamado pela tela de estilos de vídeo da interface do VolktraEditor.',
    'Não há ninguém para responder perguntas: nunca pergunte nada, decida da melhor forma e anote as dúvidas.',
    'Antes de cada etapa, escreva UMA frase curta dizendo o que vai fazer. A descrição de cada comando também em português, curta.',
    'Para comandos, use só "node" (os scripts do motor, ou node -e para pequenas tarefas como copiar um arquivo ou converter um .bat para CRLF).',
    'Siga o CLAUDE.md, a skill video-animado e o .claude\\skills\\video-animado\\referencia.md (seções "ESTILOS DE EDIÇÃO", "ESTILOS DE MOTION DESIGN" e "TRANSIÇÕES").',
    'Um estilo é um MOLDE: todo vídeo animado que o usuário pedir com ele vai sair desse jeito. Mudar o estilo = mudar os vídeos futuros com ele.',
  ];
  const gerarExemplo = (oQue) => [
    `Gere o exemplo de novo pelo modelo ${modelo} (node motor\\animado.mjs --pasta ${modelo}; use --previa antes para olhar e ajustar),`,
    `confira com conferir.mjs e folha.mjs --de final e copie o video_editado.mp4 do modelo para ${pasta}\\exemplo.mp4.`,
    `Se ${modelo}\\edicao.json não existir, crie (roteiro curto, ~20 s, assunto neutro, sem narração, mostrando ${oQue}) e o atalho`,
    `"Gerar exemplo <nome>.bat" igual aos outros exemplos (CRLF). Se o visual mudou, atualize a miniatura interface\\publico\\estilos\\${estiloId || '<id>'}.jpg`,
    '(um quadro bonito do exemplo, com folha.mjs --t <seg> ou ffmpeg via node).',
  ];
  const noPacote = (id) => (id && pacoteDoEstilo(id) ? `estilos${String.fromCharCode(92)}${id}` : null); // estilo importado pronto (.zip)
  const ondeMudar = noPacote(estiloId) ? [
    `Este estilo foi IMPORTADO PRONTO: tudo dele fica em ${noPacote(estiloId)}. Mude só lá (nunca no motor):`,
    '- aparência e movimento: a pasta da cena (cena.js e os arquivos ao lado; roda só na página do vídeo, sem internet) e "cores"/"estilo" do estilo.json;',
    '- jeito de montar os vídeos e campos novos: o GUIA.md de lá; se mudou como ele é, o "desc" do estilo.json. Não troque o "id" nem os nomes das cenas;',
    '- a miniatura e as prévias ficam na pasta "previas" dele (capa.jpg, vertical.mp4, horizontal.mp4): copie as novas para lá.',
    'Avise na última mensagem: se ele importar de novo o .zip deste estilo, a mudança se perde (a versão de antes vai para a Lixeira).',
  ] : [
    'Faça o ajuste NO PRÓPRIO ESTILO, para valer em todos os vídeos futuros com ele:',
    '- aparência, cores, fontes, movimento, tempos, transição, música padrão: a entrada do estilo no ESTILOS/PALETAS do motor\\visuais.mjs e o código',
    '  do estilo em motor\\animado.html, motor\\cenas-motion.js ou motor\\tres.js. Código que outros estilos também usam: a mudança só vale para este',
    `  estilo (condição pelo id "${estiloId || '<id>'}") — nunca mude o jeito dos outros estilos sem o usuário pedir;`,
    '- jeito de MONTAR os vídeos (que cenas usar, ritmo, quanto 3D, tamanho/tom dos textos, o que evitar, chamada final): nas regras deste',
    '  estilo na skill .claude\\skills\\video-animado\\SKILL.md (é o que o Claude lê ao fazer um vídeo com ele). Escreva como regra clara;',
    `- se mudou o que o estilo tem ou como ele é, atualize o "desc" no ESTILOS e a linha dele no .claude\\skills\\video-animado\\referencia.md (sem datas) e o ${pasta}\\estilo.json`,
    '  ({ "id", "nome", "descricao" }).',
  ];
  let tarefa;
  if (ajuste) {
    tarefa = [
      `O estilo "${nome}" (id "${estiloId || '?'}" no ESTILOS do motor\\visuais.mjs; pasta de trabalho ${pasta}) JÁ EXISTE. O usuário pediu este ajuste:`,
      `«${ajuste}»`,
      ...(pedido.ajustes?.length > 1 ? ['Ajustes que ele já tinha pedido antes neste estilo (não desfaça):', ...pedido.ajustes.slice(0, -1).slice(-8).map((a) => `- ${a.texto}`)] : []),
      'PRIMEIRO veja se esse ajuste já está feito. Se já estiver, só confira e diga isso (não gere de novo).',
      ...ondeMudar,
      ...gerarExemplo('o que mudou'),
    ];
  } else if (pedido.baseDe && !temSaida) {
    tarefa = [
      `O usuário quer um estilo NOVO chamado "${pedido.titulo}", feito a partir do estilo "${pedido.baseDe}" (que continua existindo do jeito que está),`,
      'com estas mudanças:', `«${pedido.observacoes || ''}»`,
      `1. Escolha um id curto e sem acento para o estilo novo. Copie a entrada "${pedido.baseDe}" do ESTILOS (motor\\visuais.mjs) com o id novo e aplique as mudanças`,
      '   (paleta nova no PALETAS se as cores mudarem). Código que o estilo base usa em motor\\animado.html, cenas-motion.js ou tres.js: faça o estilo novo',
      `   funcionar igual (ex.: aceite os dois ids onde o código testa "${pedido.baseDe}") e só então mude o que o usuário pediu, só para o id novo.`,
      `   O "${pedido.baseDe}" não pode mudar em nada.`,
      ...(noPacote(pedido.baseDe) ? [`   ATENÇÃO: o "${pedido.baseDe}" foi importado pronto. Em vez de mexer no motor, copie ${noPacote(pedido.baseDe)} para estilos${String.fromCharCode(92)}<id novo>, troque no estilo.json o "id", o "nome" e o nome das cenas (precisam ser diferentes), e mude lá.`,
        '   As regras ficam no GUIA.md da cópia e o modelo no estilo.json dela: pule os passos 2, 3 e 5 que não servirem.'] : []),
      `2. Copie as regras do "${pedido.baseDe}" na skill .claude\\skills\\video-animado\\SKILL.md para o estilo novo, já com as mudanças.`,
      `3. Copie o modelo ${modeloDoEstilo(pedido.baseDe)} para exemplos\\animado-<id novo> (só edicao.json, materiais\\ e o .bat renomeado, CRLF),`,
      '   com "estilo": "<id novo>", gere com node motor\\animado.mjs --pasta exemplos\\animado-<id novo> (use --previa antes) e confira com conferir.mjs e folha.mjs --de final.',
      `4. Copie o vídeo para ${pasta}\\exemplo.mp4, um quadro bonito para interface\\publico\\estilos\\<id novo>.jpg e grave ${pasta}\\estilo.json`,
      '   = { "id": "<id novo>", "nome": "<nome>", "descricao": "<1 frase>" }.',
      `5. Acrescente o estilo no .claude\\skills\\video-animado\\referencia.md (seção "ESTILOS DE MOTION DESIGN": variação de "${pedido.baseDe}", o que muda e o modelo).`,
      'A tela do Vídeo animado e a de Estilos de vídeo mostram sozinhas todo estilo novo do ESTILOS — não precisa editar o index.html.',
    ];
  } else if (pedido.doPrompt && !temSaida) {
    tarefa = [
      `O usuário quer um ESTILO DE EDIÇÃO NOVO chamado "${pedido.titulo}", criado do zero a partir só desta descrição (não há vídeo de exemplo):`,
      `«${pedido.observacoes || ''}»`,
      'Interprete a descrição como um diretor de motion design: o que ela não disser, decida você, de um jeito que combine com o resto. Passos:',
      `1. Escreva em ${pasta}\\analise.md (curto, em tópicos) como o estilo vai ser: cores, fontes (peso, caixa), fundo, como o texto entra/sai,`,
      '   ritmo (tempo médio de cada cena), transição, cenas preferidas, uso de 3D, legenda, música e sons. Reaproveite o que o motor já tem',
      '   (cenas, fundos, transições, 3D) antes de programar coisa nova.',
      '2. Crie o estilo (id curto, sem acento) do mesmo jeito que os outros foram criados: paleta(s) e entrada no ESTILOS do motor\\visuais.mjs,',
      '   o que faltar de fundo/HUD/cena/transição em motor\\animado.html, motor\\cenas-motion.js ou motor\\tres.js (sem mudar os estilos que já',
      '   existem), fontes do Google Fonts (OFL) com node motor\\fontes.mjs --baixar se precisar, e as regras de uso na skill',
      '   .claude\\skills\\video-animado\\SKILL.md. Música padrão do estilo: suave, alegre ou tensao.',
      '3. Se a descrição citar uma marca, canal, filme ou personagem real, pegue só o JEITO (cores genéricas, ritmo, tipo de movimento):',
      '   nada de logo, personagem, nome ou música de terceiros. Anote no aviso final.',
      '4. Crie o modelo exemplos\\animado-<id>\\edicao.json (roteiro curto, ~20 s, assunto neutro, sem narração, mostrando o melhor do estilo) e o atalho',
      '   exemplos\\animado-<id>\\Gerar exemplo <nome>.bat (igual aos outros exemplos, CRLF). Gere com node motor\\animado.mjs --pasta exemplos\\animado-<id>',
      '   (use --previa antes, olhe os quadros e ajuste até ficar com a cara da descrição) e confira com conferir.mjs e folha.mjs --de final.',
      `5. Copie o vídeo para ${pasta}\\exemplo.mp4, um quadro bonito para interface\\publico\\estilos\\<id>.jpg e grave ${pasta}\\estilo.json`,
      '   = { "id": "<id>", "nome": "<nome>", "descricao": "<1 frase>" }.',
      '6. Acrescente o estilo no .claude\\skills\\video-animado\\referencia.md (seção "ESTILOS DE MOTION DESIGN": criado por descrição, o que tem, o modelo e as fontes novas, se baixou).',
      'A tela do Vídeo animado e a de Estilos de vídeo mostram sozinhas todo estilo novo do ESTILOS — não precisa editar o index.html.',
    ];
  } else if (temSaida || pedido.embutido) {
    tarefa = [
      `O estilo "${nome}" (pasta ${pasta}) JÁ EXISTE. NÃO refaça: só VALIDE se está ok —`,
      'o id do estilo.json existe no ESTILOS do motor\\visuais.mjs, o modelo ' + modelo + '\\edicao.json gera sem erro, a skill video-animado',
      `e o .claude\\skills\\video-animado\\referencia.md citam o estilo e o ${pasta}\\exemplo.mp4 passa no conferir.mjs.`,
      ...(temSaida ? [] : [`Ainda não existe ${pasta}\\exemplo.mp4: gere.`, ...gerarExemplo('o melhor do estilo')]),
      'Só corrija o que estiver faltando ou quebrado.',
    ];
  } else {
    tarefa = [
      `O usuário importou vídeo(s) de EXEMPLO na pasta ${pasta} (lista em "videos" do pedido.json; o que ele quer está em "titulo" e "observacoes").`,
      'Sua tarefa: aprender a GRAMÁTICA DE EDIÇÃO desses exemplos e criar um ESTILO DE EDIÇÃO NOVO no vídeo animado. Passos:',
      `1. Estude cada vídeo quadro a quadro: node motor\\folha.mjs --pasta estilo-${id} --de <arquivo> --cada 0.5 (e --t <seg> para ver um quadro grande);`,
      `   olhe as folhas em ${pasta}\\trabalho\\. Meça o áudio com node motor\\conferir.mjs --de ${pasta}\\<arquivo> (se estiver mudo, aprenda só o visual).`,
      '   Anote: cores, fontes (peso, caixa, tamanho), como o texto entra/sai, ritmo dos cortes (tempo médio de cada cena), transições, fundos,',
      '   molduras/HUD, uso de 3D, legenda, sons.',
      `2. Escreva as anotações em ${pasta}\\analise.md (curto, em tópicos).`,
      '3. Crie o estilo novo (id curto, sem acento) do mesmo jeito que tipografia3d/showreel/app foram criados: paleta(s) e entrada no ESTILOS do',
      '   motor\\visuais.mjs, o que faltar de fundo/HUD/cena/transição em motor\\animado.html, motor\\cenas-motion.js ou motor\\tres.js (sem quebrar os',
      '   estilos que já existem), fontes do Google Fonts (OFL) com node motor\\fontes.mjs --baixar se precisar, e as regras de uso na skill',
      '   .claude\\skills\\video-animado\\SKILL.md. Música padrão do estilo: suave, alegre ou tensao.',
      '4. NÃO COPIE nada protegido dos exemplos: logos, marcas, personagens, fotos, textos, músicas. Só a gramática (ritmo, layout, tipo de movimento).',
      '   Se o exemplo for de terceiros, anote isso no aviso final.',
      `5. Crie o modelo exemplos\\animado-<id>\\edicao.json (roteiro curto, ~20 s, assunto neutro, sem narração, usando o estilo) e o atalho`,
      '   exemplos\\animado-<id>\\Gerar exemplo <nome>.bat (igual aos outros exemplos, CRLF). Gere com node motor\\animado.mjs --pasta exemplos\\animado-<id>',
      '   (use --previa antes para olhar e ajustar) e confira com conferir.mjs e folha.mjs --de final.',
      `6. Copie o vídeo do exemplo para ${pasta}\\exemplo.mp4 e um quadro bonito dele para interface\\publico\\estilos\\<id>.jpg (miniatura da tela;`,
      '   use folha.mjs --t <seg> ou ffmpeg via node). Grave ' + `${pasta}\\estilo.json` + ' = { "id": "<id>", "nome": "<nome>", "descricao": "<1 frase>" }.',
      '7. Acrescente o estilo no .claude\\skills\\video-animado\\referencia.md (seção "ESTILOS DE MOTION DESIGN": de onde veio, o que tem, o modelo e as fontes novas, se baixou).',
      'A tela do Vídeo animado mostra sozinha todo estilo novo do ESTILOS (usa a miniatura interface\\publico\\estilos\\<id>.jpg) — não precisa editar o index.html.',
    ];
  }
  // prévias curtas da tela "Estilos de vídeo" (em pé e deitada, lado a lado): saem do modelo exemplos\animado-<id>
  const idPrevia = estiloId || '<id>';
  tarefa.push((temSaida || pedido.embutido) && !ajuste
    ? `Confira se o estilo tem as prévias da tela Estilos de vídeo (node motor\\previas-estilos.mjs --listar --estilo ${idPrevia}); se faltar, gere (sem --refazer).`
    : `Por último (se criou o estilo ou mudou o visual dele), gere as prévias da tela Estilos de vídeo, em pé e deitada, de 10 a 20 s: node motor\\previas-estilos.mjs --estilo ${idPrevia} --refazer (parte do modelo em exemplos\\; para olhar: node motor\\folha.mjs --pasta <modelo>\\trabalho\\previa-horizontal --de final, e o mesmo com previa-vertical).`);
  const fim = [
    'Ao terminar, sua ÚLTIMA mensagem é para o usuário (português do Brasil, texto simples, curto, sem tabelas):',
    ajuste ? 'o que mudou no estilo (e que vale para os próximos vídeos com ele), o que não deu para fazer e os avisos.'
      : 'o nome do estilo, o que ele tem, como usar (Vídeo animado → Estilo de edição, ou Estilos de vídeo → Fazer vídeo neste estilo) e os avisos',
    ajuste ? '' : '(conteúdo de terceiros, coisas que não deu para reproduzir).',
    'Se não conseguir terminar, explique o motivo em uma frase simples.',
  ].filter(Boolean);
  return [...base, '', ...tarefa, '', ...fim].join('\n');
}
