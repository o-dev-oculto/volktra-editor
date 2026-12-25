// =====================================================================================
// VolktraEditor — TEXTO ESCRITO → TEXTO FALADO (português do Brasil), para o menu Gerar voz (motor\gerar-voz.mjs)
// O modelo de voz lê mal número, preço, data, sigla e medida: aqui tudo isso vira palavra antes de ele falar.
//   falado('O kit custa R$ 19,90')   → 'O kit custa dezenove reais e noventa centavos'
//   falado(texto, { VolktraEditor: 'Vólquitra Éditor' })   pronúncias do usuário (valem antes de tudo)
// Teste rápido no terminal: node motor\falado.mjs "Sai dia 23/12 às 14h30, com 50% de desconto"
// Regra nova = uma linha em REGRAS (a ordem importa: o mais específico primeiro) + um caso em interface\testes\gerar-voz.test.mjs.
// =====================================================================================
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UNI = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const ESCALA = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões'], ['trilhão', 'trilhões']];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LETRA = { a: 'á', b: 'bê', c: 'cê', d: 'dê', e: 'é', f: 'éfe', g: 'gê', h: 'agá', i: 'i', j: 'jota', k: 'cá', l: 'éle', m: 'ême', n: 'ene', o: 'ó', p: 'pê', q: 'quê', r: 'érre', s: 'ésse', t: 'tê', u: 'u', v: 'vê', w: 'dáblio', x: 'xis', y: 'ípsilon', z: 'zê' };

const fem = (s) => s.replace(/\bum\b/g, 'uma').replace(/\bdois\b/g, 'duas').replace(/entos\b/g, 'entas');
function ate999(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEM[c]);
  if (r) p.push(r < 20 ? UNI[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UNI[r % 10] : ''));
  return p.join(' e ');
}
/** número inteiro por extenso (até trilhões); feminino = "duas mil e uma" */
export function extenso(num, feminino = false) {
  let s = String(num).replace(/^0+(?=\d)/, '');
  if (s === '0') return 'zero';
  if (s.length > 15) return [...s].map((d) => UNI[+d]).join(' '); // código comprido: dígito por dígito
  const grupos = []; while (s) { grupos.unshift(+s.slice(-3)); s = s.slice(0, -3); }
  const partes = [];
  grupos.forEach((g, i) => {
    if (!g) return;
    const e = grupos.length - 1 - i, t = ate999(g), genero = feminino && e < 2 ? fem(t) : t;
    partes.push({ g, t: e === 0 ? genero : e === 1 && g === 1 ? 'mil' : `${genero} ${ESCALA[e][g === 1 ? 0 : 1]}` });
  });
  // "mil e quinhentos", "mil e vinte e seis", mas "mil duzentos e trinta"
  return partes.map((p, i) => (i && i === partes.length - 1 && (p.g < 100 || p.g % 100 === 0) ? 'e ' : '') + p.t).join(' ');
}
const ORD = [['', 'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono'],
  ['', 'décimo', 'vigésimo', 'trigésimo', 'quadragésimo', 'quinquagésimo', 'sexagésimo', 'septuagésimo', 'octogésimo', 'nonagésimo']];
export function ordinal(n, feminino = false) {
  if (n < 1 || n > 999) return extenso(n, feminino);
  const c = Math.floor(n / 100), p = [];
  if (c) p.push(['', 'centésimo', 'ducentésimo', 'trecentésimo', 'quadringentésimo', 'quingentésimo', 'sexcentésimo', 'septingentésimo', 'octingentésimo', 'noningentésimo'][c]);
  p.push(ORD[1][Math.floor(n / 10) % 10], ORD[0][n % 10]);
  const t = p.filter(Boolean).join(' '); return feminino ? t.replace(/o\b/g, 'a') : t;
}
const romano = (s) => { const V = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }; return [...s].reduce((t, c, i) => t + (V[c] < (V[s[i + 1]] || 0) ? -V[c] : V[c]), 0); };

// ---------- gênero da palavra que vem depois do número ("2 pessoas" = duas) ----------
const MASC_EM_A = /^(dia|mapa|planeta|programa|problema|sistema|tema|esquema|poema|cinema|clima|drama|trauma|idioma|diploma|telegrama|grama|quilograma|aroma|sintoma|cara|atleta|artista|youtuber|streamer|pijama|panorama|dilema|fantasma|enigma|teorema|axioma|carisma|estigma|sofá|guarda|colega|gorila|delta|gama|alfa|beta)s?$/i;
const FEM_OUTRAS = /^(vez|vezes|mulher|mulheres|flor|flores|cor|cores|parte|partes|noite|noites|tarde|tardes|fase|fases|chave|chaves|rede|redes|classe|classes|frase|frases|base|bases|gente|mãe|mães|voz|vozes|luz|luzes|imagem|imagens|mensagem|mensagens|viagem|viagens|ferramenta|ferramentas|série|séries|mão|mãos|lei|leis|ordem|ordens|fonte|fontes|live|lives|thumbnail|thumbnails|thumb|thumbs|tag|tags|hashtag|hashtags|playlist|playlists|torre|torres|nave|naves|ave|aves|serpente|serpentes|lente|lentes|morte|mortes|sorte|ponte|pontes)$/i;
const NAO_NOME = /^(a|as|à|às|da|das|na|nas|pela|pelas|uma|umas|para|pra|mas|era|cada|ela|elas|dela|delas|essa|essas|esta|estas|minha|minhas|sua|suas|nossa|nossas|toda|todas|já|lá|há|agora|ainda|nunca|contra|barra|fica|custa|passa|vira|entra|começa|termina|chega|mostra|usa|traz)$/i;
export const ehFeminina = (w) => !!w && !NAO_NOME.test(w) && !MASC_EM_A.test(w) && (FEM_OUTRAS.test(w) || /(as?|[çsx](ão|ões)|dades?)$/i.test(w));

const inteiro = (t) => t.replace(/\./g, '');
/** "1.234,56" → { i: "1234", d: "56" } */
const partes = (t) => { const [i, d] = t.split(','); return { i: inteiro(i), d: d || '' }; };
const decimais = (d) => (/^0/.test(d) ? [...d].map((x) => UNI[+x]).join(' ') : extenso(d));
function numero(t, seguinte = '') {
  const { i, d } = partes(t);
  return d ? `${extenso(i)} vírgula ${decimais(d)}` : extenso(i, ehFeminina(seguinte));
}
const N = '\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:,\\d+)?'; // 1.234,56 | 1234,5
const GRANDE = '(?:mil|milh(?:ão|ões)|bilh(?:ão|ões)|trilh(?:ão|ões))';
const MOEDA = { 'R$': ['real', 'reais', 'centavo', 'centavos'], 'US$': ['dólar', 'dólares', 'centavo', 'centavos'], 'U$': ['dólar', 'dólares', 'centavo', 'centavos'], $: ['dólar', 'dólares', 'centavo', 'centavos'], '€': ['euro', 'euros', 'centavo', 'centavos'], '£': ['libra', 'libras', 'centavo', 'centavos'] };
function dinheiro(moeda, valor, grande) {
  const [um, varios, c1, cn] = MOEDA[moeda], { i, d } = partes(valor), f = moeda === '£';
  if (grande) return `${numero(valor)} ${grande} ${/^mil$/i.test(grande) ? '' : 'de '}${varios}`;
  const cent = d ? +d.padEnd(2, '0').slice(0, 2) : 0, r = +i;
  const a = r || !cent ? `${extenso(i, f)} ${/0{6}$/.test(i) && r ? 'de ' : ''}${r === 1 ? um : varios}` : '';
  return [a, cent ? `${extenso(cent)} ${cent === 1 ? c1 : cn}` : ''].filter(Boolean).join(' e ');
}
// medida → [uma, várias, feminina?]
const MEDIDA = {
  'km/h': ['quilômetro por hora', 'quilômetros por hora'], km: ['quilômetro', 'quilômetros'], cm: ['centímetro', 'centímetros'], mm: ['milímetro', 'milímetros'], m: ['metro', 'metros'], 'm²': ['metro quadrado', 'metros quadrados'], m2: ['metro quadrado', 'metros quadrados'],
  kg: ['quilo', 'quilos'], g: ['grama', 'gramas'], mg: ['miligrama', 'miligramas'], ml: ['mililitro', 'mililitros'], l: ['litro', 'litros'], t: ['tonelada', 'toneladas', 1],
  kb: ['quilobaite', 'quilobaites'], mb: ['megabaite', 'megabaites'], gb: ['gigabaite', 'gigabaites'], tb: ['terabaite', 'terabaites'], mbps: ['megabits por segundo', 'megabits por segundo'],
  hz: ['hertz', 'hertz'], khz: ['quilohertz', 'quilohertz'], mhz: ['megahertz', 'megahertz'], ghz: ['gigahertz', 'gigahertz'], w: ['uáti', 'uátis'], v: ['volt', 'volts'], db: ['decibel', 'decibéis'],
  fps: ['quadro por segundo', 'quadros por segundo'], px: ['pixel', 'pixels'], min: ['minuto', 'minutos'], s: ['segundo', 'segundos'], seg: ['segundo', 'segundos'], ms: ['milissegundo', 'milissegundos'],
  '°c': ['grau', 'graus'], ºc: ['grau', 'graus'], '°': ['grau', 'graus'],
};
const RX_MEDIDA = Object.keys(MEDIDA).sort((a, b) => b.length - a.length).join('|');
const FRACAO = { '1/2': 'meio', '1/3': 'um terço', '2/3': 'dois terços', '1/4': 'um quarto', '3/4': 'três quartos', '24/7': 'vinte e quatro horas por dia' };
// siglas que se leem letra por letra (as que não têm vogal também entram sozinhas)
const SOLETRAR = /^(IA|PC|TV|DJ|CPF|CNPJ|RG|CEP|HD|SSD|USB|GPU|CPU|RAM|PDF|URL|API|CEO|EUA|FPS|UTI|INSS|IPVA|IPTU|ONU|OAB|AI|UX|UI|QI|VIP|OBS|IOS)$/;
const COMO_PALAVRA = /^(RAM|VIP|ONU)$/;
const soletrar = (s) => [...s.toLowerCase()].map((c) => LETRA[c] || c).join(' ');
const ABREV = [[/\bSr\.\s/g, 'Senhor '], [/\bSra\.\s/g, 'Senhora '], [/\bDr\.\s/g, 'Doutor '], [/\bDra\.\s/g, 'Doutora '], [/\bProf\.\s/g, 'Professor '], [/\bProfa\.\s/g, 'Professora '],
  [/\bp\.\s?ex\.[:,]?/gi, 'por exemplo,'], [/\bex\.:/gi, 'por exemplo:'], [/\betc\.(?=\s+\p{Lu}|\s*$)/gu, 'etcétera.'], [/\betc(?!\p{L})\.?/giu, 'etcétera'], [/\bvs\.?(?=\s)/gi, 'versus'], [/\bobs\.?:/g, 'observação:'],
  [/\b[nN][º°]\s?(?=\d)/g, 'número '], [/\bpágs?\.\s?(?=\d)/gi, 'página '], [/\bAv\.\s/g, 'Avenida '], [/\bc\/\s?/g, 'com '], [/\bs\/\s/g, 'sem '], [/\bvc\b/gi, 'você'], [/\bpq\b/gi, 'porque'], [/\btbm?\b/gi, 'também']];
// palavra em inglês que o modelo erra (medido com o Whisper: YouTube, TikTok, Shorts, Stories, download, WhatsApp... ele já fala certo;
// escrever "iutúbi" PIORA)
const INGLES = { reels: 'rils' };

const digitos = (s) => s.replace(/\D+/g, ' ').trim().split(' ').map((g) => [...g].map((d) => UNI[+d]).join(' ')).join(', ');
const REGRAS = [
  // telefone, CPF, CNPJ, CEP e código comprido: número por número
  [/(?:\+\d{2}\s?)?\(?\b\d{2}\)?\s?9?\s?\d{4}-\d{4}\b|\b9\d{4}-\d{4}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b|\b\d{5}-\d{3}\b|(?<![\d.,])\d{9,}(?![\d.,]\d)/g, digitos],
  // endereço de site e e-mail
  [/\bhttps?:\/\/(www\.)?/gi, ''],
  [/([\w.+-]+)@([\w-]+(?:\.[a-z]{2,})+)/gi, (_, a, b) => `${a.replace(/\./g, ' ponto ')} arroba ${site(b)}`],
  [/(^|\s)@([\w.]+\w)/g, (_, e, a) => `${e}arroba ${a.replace(/[._]+/g, ' ')}`],
  [/\b(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|gov|io|dev|app|ai|tv|me|br)(?:\.[a-z]{2})?)((?:\/[\w-]+)*)\/?(?![\w])/gi, (_, a, b) => site(a) + b.replace(/\//g, ' barra ').replace(/-/g, ' ')],
  [/(^|\s)#(\p{L}[\p{L}\d_]*)/gu, '$1hashtag $2'],
  ...ABREV,
  // dinheiro
  [new RegExp(`(R\\$|US\\$|U\\$|\\$|€|£)\\s?(${N})(?:\\s(${GRANDE})\\b)?`, 'gi'), (_, m, v, g) => dinheiro(m.toUpperCase(), v, g)],
  // datas
  [/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, (t, d, m, a) => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? `${dia(d)} de ${MESES[m - 1]} de ${extenso(a.length === 2 ? 2000 + +a : a)}` : t)],
  [/\b(1\/2|1\/3|2\/3|1\/4|3\/4|24\/7)\b(?!\/)(?:(\s+)(\p{L}+))?/gu, (_, x, e, w) => (x === '1/2' && ehFeminina(w) ? 'meia' : FRACAO[x]) + (w ? e + w : '')],
  [/\b(\d{1,2})\/(0?[1-9]|1[0-2])\b(?!\/)/g, (t, d, m) => (+d >= 1 && +d <= 31 ? `${dia(d)} de ${MESES[m - 1]}` : t)],
  [new RegExp(`\\b1[º°]?(?= de (?:${MESES.join('|')})\\b)`, 'gi'), 'primeiro'],
  // proporção e tamanho de tela (antes das horas)
  [/\b(9:16|16:9|4:5|1:1|4:3|3:4|21:9)\b/g, (t) => t.split(':').map((x) => extenso(x)).join(' por ')],
  [/\b(\d+)\s?[x×]\s?(\d+)\b/g, (_, a, b) => `${extenso(a)} por ${extenso(b)}`],
  // horas
  [/\b([01]?\d|2[0-4])\s?h\s?([0-5]\d)(?:\s?min)?\b/g, (_, h, m) => hora(h, m, true)],
  [/\b([01]?\d|2[0-3]):([0-5]\d)\b(?::[0-5]\d)?/g, (_, h, m) => hora(h, m)],
  [/\b(\d+)\s?h(?:rs?|s)?\b/g, (_, h) => `${extenso(h, true)} ${+h === 1 ? 'hora' : 'horas'}`],
  // porcentagem, vezes, ordinais, medidas
  [new RegExp(`(${N})\\s?%`, 'g'), (_, v) => `${numero(v)} por cento`],
  [new RegExp(`\\b(${N})x\\b`, 'gi'), (_, v) => `${v.includes(',') ? numero(v) : extenso(inteiro(v), true)} ${v === '1' ? 'vez' : 'vezes'}`],
  [/\b(\d{1,3})\s?([ºª°])(?![CcF])/g, (_, n, s) => ordinal(+n, s === 'ª')],
  [/\b(\d+)\s?([aoº])\s(?=lugar|vez|parte|passo|dia\b)/g, (_, n, s) => `${ordinal(+n, s === 'a')} `],
  [/\b([1-9]\d?)[Kk]\b/g, (_, n) => `${extenso(n)} cá`],
  [/\b([1-9])([DG])\b/g, (_, n, l) => `${extenso(n)} ${LETRA[l.toLowerCase()]}`],
  [/\b(\d{3,4})p\b/g, (_, n) => `${extenso(n)} pê`],
  [new RegExp(`(?<![\\d.,])(${N})\\s?(${RX_MEDIDA})(?![\\p{L}\\d])`, 'giu'), (t, v, u) => { const x = MEDIDA[u.toLowerCase()]; return `${x[2] ? extenso(inteiro(v), true) : numero(v)} ${v === '1' ? x[0] : x[1]}`; }],
  // versão (2.3.0, 3.5): "ponto"; 1.500 é mil e quinhentos
  [/\b\d+(?:\.\d+){2,}\b/g, (t) => (/^\d{1,3}(\.\d{3})+$/.test(t) ? extenso(inteiro(t)) : t.split('.').map((x) => extenso(x)).join(' ponto '))],
  [/\b(\d+)\.(\d{1,2})\b(?![\d.])/g, (_, a, b) => `${extenso(a)} ponto ${decimais(b)}`],
  // século XXI, capítulo IV
  [/\b(século|capítulo|volume|parte|ato|fase|temporada|papa|dom|rei)\s+([IVXLC]+)\b/gi, (t, p, r) => (/^[IVXLC]+$/.test(r) ? `${p} ${/^(papa|dom|rei)$/i.test(p) && romano(r) <= 10 ? ordinal(romano(r)) : extenso(romano(r))}` : t)],
  [/\b(papa|dom|rei|rainha|imperador)(\s+\p{Lu}\p{Ll}+(?:\s\p{Lu}\p{Ll}+)?\s)([IVX]+)\b/giu, (t, p, nome, r) => (/^[IVX]+$/.test(r) ? p + nome + (romano(r) <= 10 ? ordinal(romano(r), /^rainha$/i.test(p)) : extenso(romano(r))) : t)],
  // intervalo, barra e número solto
  [/(\d)\/(?=\d)/g, '$1 barra '], [/(\p{L})\/(?=\p{L})/gu, '$1 '],
  [new RegExp(`(\\d)\\s?[–—-]\\s?(?=\\d)`, 'g'), '$1 a '],
  [new RegExp(`(^|[\\s(])-(?=\\d)`, 'g'), '$1menos '],
  [new RegExp(`(?<![\\d.,])(${N})(?:(\\s+)(\\p{L}+))?`, 'gu'), (_, v, e, w) => numero(v, w || '') + (w ? e + w : '')],
  // sinais
  [/\s&\s/g, ' e '], [/\s\+\s/g, ' mais '], [/\s=\s/g, ' igual a '], [/\s?%/g, ' por cento'], [/\s[×*]\s/g, ' vezes '],
];
const dia = (d) => (+d === 1 ? 'primeiro' : extenso(d));
const hora = (h, m, comHoras) => { const base = extenso(h, true) + (comHoras || +m === 0 ? (+h === 1 ? ' hora' : ' horas') : ''); return +m ? `${base} e ${extenso(m)}` : base; };
const site = (s) => s.toLowerCase().split('.').map((p, i) => (i && /^(br|io|tv|ai|me|dev|app)$/.test(p) && !/^(dev|app)$/.test(p) ? soletrar(p) : p.replace(/-/g, ' '))).join(' ponto ');
const fugir = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RX_EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u20E3]/gu;

/** o texto do jeito que vai ser falado. pronuncias = { palavra: 'como se fala' } do usuário */
export function falado(texto, pronuncias = {}) {
  let t = String(texto || '').replace(RX_EMOJI, ' ').replace(/[“”«»„]/g, '"').replace(/[‘’]/g, "'").replace(/\u00a0/g, ' ');
  const guardadas = []; // o que o usuário escreveu não passa pelas regras (nem por outra pronúncia)
  const guardar = (s) => `\uE000${String.fromCharCode(0xE100 + guardadas.push(s) - 1)}\uE000`;
  for (const [de, para] of Object.entries(pronuncias).sort((a, b) => b[0].length - a[0].length))
    if (de.trim() && para.trim()) t = t.replace(new RegExp(`(?<![\\p{L}\\d])${fugir(de.trim())}(?![\\p{L}\\d])`, 'giu'), () => guardar(para.trim()));
  for (const [rx, por] of REGRAS) t = t.replace(rx, por);
  const gritado = !/(?<!\p{L})\p{Ll}/u.test(t); // tudo em maiúsculas: não é sigla, é título
  t = t.replace(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu, (s) => (COMO_PALAVRA.test(s) ? s.toLowerCase() : SOLETRAR.test(s) || (!gritado && s.length <= 5 && !/[AEIOUÁÉÍÓÚÂÊÔÃÕ]/.test(s)) ? soletrar(s) : s.toLowerCase()));
  t = t.replace(/(?<![\p{L}\d])[a-z]+(?![\p{L}\d])/giu, (w) => INGLES[w.toLowerCase()] || w);
  return t.replace(/\uE000(.)\uE000/gu, (_, c) => guardadas[c.charCodeAt(0) - 0xE100]).replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(falado(process.argv.slice(2).join(' ')));
