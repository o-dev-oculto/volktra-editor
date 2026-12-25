# Aprimorador de voz

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

> Criar a voz a partir de um texto = menu Gerar voz (`.claude\docs\gerar-voz.md`); o resultado abre aqui pelo botão "Abrir no Aprimorar voz".

## APRIMORADOR DE VOZ
Menu **Aprimorar voz** (seção "Áudio"): o usuário envia a narração (.mp3/.wav/.m4a…) e o servidor processa
na hora (não precisa do Claude). Código: `motor\voz.mjs` (só ffmpeg + o modelo local RNNoise `motor\modelos\voz-std.rnnn`).
- Cada narração vira uma pasta `projetos\voz-<nome>\`: o original, `voz.json` (ajustes + resultado), `voz_aprimorada.mp3`
  (256k) e `voz_aprimorada.wav` (24 bits); `trabalho\sala-*.wav` = eco gerado por código.
- Ajustes: `ruido` auto|nenhum|leve|medio|forte · `estalos` · `estilo` natural|microfone|podcast|cinema|radio|telefone ·
  `ambiente` 0–100 (eco; cinema = 22) · `tom` -4..+2 semitons e `velocidade` 0.8–1.4 (rubberband, mantém o timbre) ·
  `pausas` manter|encurtar|curtas · `aparar` (silêncio das pontas) · `graves`/`presenca`/`brilho` ±6 dB.
- Diagnóstico da gravação (ruído de fundo por janelas de 50 ms → limpeza `auto`; estouro → adeclip automático), corte de
  pausas no próprio Node (silencedetect na voz limpa + corte nas amostras com fade de 8 ms; o `silenceremove` do ffmpeg 6.0
  corta errado), fade nas pontas, "Salvar como meu padrão" (navegador).
  Com corte sai `original_cortado.mp3` e o comparador usa ele (mesmo tempo); com velocidade o comparador converte o tempo.
- Volume final sempre -14 LUFS, pico -1,5 dB. Tela tem comparador antes × depois (tecla A troca sem parar).
- Terminal: `node motor\voz.mjs --pasta voz-<nome> --estilo cinema --ruido forte`.
- Para usar a voz aprimorada num vídeo "vídeo + narração": usar o `voz_aprimorada.wav` como `narracao`.
