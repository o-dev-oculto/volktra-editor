// =====================================================================================
// VolktraEditor — ANDAMENTO DA EDIÇÃO na tela (janela "Acompanhar" e cartões de Meus vídeos)
//   etapas  Preparar → IA montando → Gerar o vídeo → Conferir (a atual acesa)
//   medido  porcentagem REAL do que está rodando no computador: { texto, pct, restante } (motor\andamento.mjs), ou null
//   geral   porcentagem ESTIMADA da edição inteira, pelo tempo que as últimas do mesmo tipo levaram; null = sem histórico
// O trabalho da IA não dá para medir (ninguém sabe quantos passos faltam, e ela pode refazer uma etapa): por isso a geral é
// estimativa ("~45%"), nunca volta para trás e só chega a 100% quando o vídeo fica pronto (o teto aqui é 97).
// =====================================================================================
const TETO = 97;

/** as etapas da edição e em qual ela está
 *  fase: 'preparar' | 'ia' | 'gerar' | 'conferir' · tarefa: 'edicao' | 'ajuste' | 'conferencia' | 'revisao' (escolher cortes e parar) */
export function etapasDaEdicao(fase, tarefa = 'edicao', tipo = '') {
  const gerar = tipo === 'carrossel' ? 'Desenhar os slides' : tipo === 'cortes' ? 'Gerar os cortes' : 'Gerar o vídeo';
  const lista = tarefa === 'conferencia' ? [['preparar', 'Preparar'], ['conferir', 'IA conferindo']]
    : tarefa === 'revisao' ? [['preparar', 'Preparar'], ['ia', 'IA escolhendo os trechos']]
    : [['preparar', 'Preparar'], ['ia', tarefa === 'ajuste' ? 'IA ajustando' : 'IA montando'], ['gerar', gerar], ['conferir', 'Conferir']];
  let atual = lista.findIndex(([id]) => id === fase);
  if (atual < 0) atual = fase === 'preparar' ? 0 : lista.length - 1; // conferindo e a IA resolveu corrigir: continua em "IA conferindo"
  return lista.map(([id, nome], i) => ({ id, nome, estado: i < atual ? 'feita' : i === atual ? 'agora' : 'depois' }));
}

/** porcentagem geral. gasto = segundos desde o começo; costuma = segundos que as edições desse tipo levam; antes = a última mostrada;
 *  falta = segundos que o motor diz que faltam para o script de agora terminar (null = não sabe) */
export function porcentagemGeral({ gasto, costuma, fase, falta = null, antes = 0 }) {
  if (!(costuma > 0)) return null;
  let p;
  if (falta !== null && fase === 'preparar') p = gasto / Math.max(costuma, gasto + falta + costuma * 0.8); // a IA ainda nem começou
  // gerando: o que falta é medido; depois ainda tem a conferência (e a IA pode gerar de novo, se o costume é demorar bem mais)
  else if (falta !== null && fase === 'gerar') p = gasto / (gasto + falta + Math.max(costuma * 0.1, (costuma - gasto - falta) / 2));
  else { // sem medida: pelo tempo de costume; passou de 80% dele, vai cada vez mais devagar, sem nunca chegar ao fim
    const x = gasto / costuma;
    p = x <= 0.8 ? x : 1 - 0.2 * Math.exp(-(x - 0.8) / 0.2);
  }
  return Math.max(antes || 0, Math.min(TETO, Math.max(1, Math.floor(p * 100))));
}
