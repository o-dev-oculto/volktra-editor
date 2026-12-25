// =====================================================================================
// VolktraEditor — ANDAMENTO: quanto falta do que está rodando no computador (desenhar, gravar, reconhecer a fala...)
// Os scripts do motor gravam video-NOME\trabalho\andamento.json e a tela lê dali (interface\edicao-claude.mjs). Precisa ser um
// arquivo porque, no "Editar agora", quem chama o script é a IA: a saída do terminal vai para ela, não para o programa.
//
//   andar('Desenhando o vídeo', 62, { pasta, restante: 180, depois: 40 })
//     pct       0 a 100, ou null = sem conta (só o texto)
//     restante  segundos que faltam NESTE passo;  depois = segundos dos passos seguintes do script (null = não dá para saber)
//     tipo      'gerar' (padrão: o vídeo em si) | 'preparo' (fala, fundo, juntar gravações)
//   passarAdiante({ prefixo, depois })   os scripts que este chamar gravam no MESMO arquivo (ex.: "Corte 2 de 5 · ...")
//   ffmpegAndando(ffmpeg, args, { dur, aoAndar })   ffmpeg com porcentagem → código de saída
//
// O arquivo some quando o script termina. Morto no meio (cancelar), ele fica com o "pid" de um processo que não existe: quem lê ignora.
// Nada aqui pode derrubar um render: todo erro de gravação é engolido.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const VAR = 'VOLKTRA_ANDAMENTO', INTERVALO = 700;
const HERDADO = (() => { try { return JSON.parse(process.env[VAR]); } catch { return null; } })(); // script chamado por outro script
let arquivo = HERDADO?.arq || null, ultimo = 0, textoAntes = '';

export const arquivoAndamento = (pasta) => path.join(pasta, 'trabalho', 'andamento.json');

function abrir(pasta) {
  if (arquivo || !pasta) return;
  arquivo = arquivoAndamento(pasta);
  process.on('exit', () => { for (const f of [arquivo, `${arquivo}.${process.pid}`]) try { fs.rmSync(f, { force: true }); } catch {} });
}

export function andar(texto, pct = null, { pasta, restante = null, depois = 0, tipo = 'gerar' } = {}) {
  abrir(pasta); if (!arquivo) return;
  const agora = Date.now();
  if (texto === textoAntes && agora - ultimo < INTERVALO) return;
  ultimo = agora; textoAntes = texto;
  const falta = Number.isFinite(restante) ? Math.max(0, Math.round(restante)) : null;
  const seguintes = HERDADO && HERDADO.depois === null || depois === null ? null : depois + (HERDADO?.depois || 0);
  const d = {
    texto: (HERDADO?.prefixo ? HERDADO.prefixo + ' · ' : '') + texto, pct: Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.floor(pct))) : null,
    restante: falta, total: falta === null || seguintes === null ? null : Math.round(falta + seguintes), tipo, pid: process.pid, t: agora,
  };
  // grava ao lado e troca: quem lê nunca pega o arquivo pela metade
  try { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); const tmp = `${arquivo}.${process.pid}`; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, arquivo); } catch {}
}

export function passarAdiante({ pasta, prefixo = HERDADO?.prefixo || '', depois = 0 } = {}) {
  abrir(pasta); if (!arquivo) return;
  process.env[VAR] = JSON.stringify({ arq: arquivo, prefixo, depois: depois === null || HERDADO?.depois === null ? null : depois + (HERDADO?.depois || 0) });
}

/** segundos que faltam, pelo ritmo até agora (null enquanto é cedo para dizer) */
export function restanteDe(inicio, pct) {
  const s = (Date.now() - inicio) / 1000;
  return pct >= 3 && s >= 2 ? s / pct * (100 - pct) : null;
}

/** roda o ffmpeg e avisa a porcentagem (tempo já gravado / dur). Os erros dele saem no terminal, como no spawnSync com stdio inherit */
export function ffmpegAndando(ffmpeg, args, { dur, cwd, aoAndar } = {}) {
  return new Promise((ok) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', ...args], { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
    const inicio = Date.now(); let resto = '';
    p.stdout.on('data', (b) => {
      resto += b; const linhas = resto.split(/\r?\n/); resto = linhas.pop();
      for (const l of linhas) {
        const m = l.match(/^out_time_us=(\d+)/); if (!m || !(dur > 0)) continue;
        const pct = Math.min(100, +m[1] / 1e6 / dur * 100);
        aoAndar?.(pct, restanteDe(inicio, pct));
      }
    });
    p.on('error', (e) => { console.log(e.message); ok(-1); });
    p.on('close', (codigo) => ok(codigo ?? -1));
  });
}

/** (quem lê) o andamento de agora, ou null: arquivo de antes de "desde", velho ou de um processo que já morreu não vale */
export function lerAndamento(pasta, desde = 0) {
  let d; try { d = JSON.parse(fs.readFileSync(arquivoAndamento(pasta), 'utf8')); } catch { return null; }
  if (!d?.pid || d.t < desde || Date.now() - d.t > 15 * 60_000) return null;
  try { process.kill(d.pid, 0); } catch (e) { if (e.code !== 'EPERM') return null; } // sinal 0 = só pergunta se o processo existe
  return d;
}
