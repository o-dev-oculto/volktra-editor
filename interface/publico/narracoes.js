// As duas vozes acompanham o relógio do vídeo. Trocar de voz só muda qual delas está audível.
(() => {
  const video = $('#ab-player');
  const midias = { video, a: new Audio(), b: new Audio() };
  const botoes = $$('[data-ouvir]');
  const exportar = $('#ab-exportar'), estado = $('#ab-estado');
  const campo = id => $('#ab-' + id);
  const pronto = id => !midias[id].error && Number.isFinite(midias[id].duration) && midias[id].duration > 0;
  let escolha = 'a', tocando = false, ocupado = false;

  function volume() {
    for (const id of ['a', 'b']) {
      midias[id].muted = id !== escolha || video.muted;
      midias[id].volume = video.volume;
    }
  }

  // Desconecta o som original, mantendo os controles de volume do player para as vozes.
  let contexto;
  video.addEventListener('play', () => {
    if (!contexto) {
      contexto = new AudioContext();
      const silencio = contexto.createGain();
      silencio.gain.value = 0;
      contexto.createMediaElementSource(video).connect(silencio).connect(contexto.destination);
    }
  });
  video.addEventListener('volumechange', volume);

  function sincronizar() {
    for (const id of ['a', 'b']) {
      const voz = midias[id];
      if (!pronto(id)) continue;
      voz.playbackRate = video.playbackRate;
      const tempo = Math.min(video.currentTime, voz.duration);
      if (!tocando || video.paused || tempo >= voz.duration) voz.pause();
      if (voz.paused || Math.abs(voz.currentTime - tempo) > 0.1) {
        if (voz.currentTime !== tempo) voz.currentTime = tempo;
      }
      if (tocando && !video.paused && tempo < voz.duration && voz.paused) {
        voz.play().catch(e => {
          if (e.name === 'AbortError') return;
          video.pause();
          estado.textContent = 'Não foi possível tocar a narração ' + id.toUpperCase() + '.';
        });
      }
    }
  }
  for (const evento of ['pause', 'waiting', 'seeking', 'ended']) {
    video.addEventListener(evento, () => { tocando = false; sincronizar(); });
  }
  video.addEventListener('playing', () => { tocando = true; sincronizar(); });
  for (const evento of ['seeked', 'timeupdate', 'ratechange']) video.addEventListener(evento, sincronizar);

  function atualizar() {
    for (const id of Object.keys(midias)) {
      const m = midias[id];
      let texto = m.error ? 'Arquivo incompatível. Escolha outro.' : '';
      if (pronto(id)) {
        texto = m.duration.toFixed(1) + ' s';
        if (id !== 'video' && pronto('video')) {
          const sobra = m.duration - video.duration;
          if (Math.abs(sobra) >= 0.05) texto += ' · ' + Math.abs(sobra).toFixed(1) +
            (sobra > 0 ? ' s serão cortados do fim.' : ' s de silêncio no fim.');
        }
      }
      $('#ab-info-' + id).textContent = texto;
    }
    for (const b of botoes) {
      const ativo = b.dataset.ouvir === escolha;
      b.classList.toggle('fantasma', !ativo);
      b.setAttribute('aria-pressed', String(ativo));
      b.disabled = ocupado || !pronto(b.dataset.ouvir);
    }
    volume();
    exportar.textContent = ocupado ? 'Exportando…' : 'Exportar MP4 com ' + escolha.toUpperCase();
    travarBotao(exportar, ocupado ? null : !pronto('video') ? 'Escolha um vídeo MP4.' :
      !pronto(escolha) ? 'Escolha uma narração.' : null);
    exportar.disabled = ocupado;
    for (const id of Object.keys(midias)) campo(id).disabled = ocupado;
  }

  for (const [id, m] of Object.entries(midias)) {
    campo(id).onchange = () => {
      video.pause();
      estado.textContent = '';
      if (m.src) URL.revokeObjectURL(m.src);
      m.removeAttribute('src');
      const arquivo = campo(id).files[0];
      document.getElementById('ab-nome-' + id).textContent = arquivo?.name || 'Nenhum arquivo';
      if (arquivo) m.src = URL.createObjectURL(arquivo);
      if (id === 'video') video.hidden = !arquivo;
      m.load();
      atualizar();
    };
    m.onloadedmetadata = m.onerror = () => {
      if (!pronto(escolha)) escolha = pronto('a') ? 'a' : pronto('b') ? 'b' : escolha;
      atualizar();
      sincronizar();
    };
  }
  for (const b of botoes) b.onclick = () => {
    escolha = b.dataset.ouvir;
    estado.textContent = '';
    atualizar();
  };
  exportar.onclick = async () => {
    const mp4 = campo('video').files[0], voz = campo(escolha).files[0];
    ocupado = true;
    atualizar();
    estado.textContent = 'Preparando a cópia no computador…';
    try {
      const r = await fetch('/api/narracoes/exportar', {
        method: 'POST', body: new Blob([mp4, voz]),
        headers: { 'X-Video-Bytes': String(mp4.size), 'X-Volktra-Sessao': $('meta[name="volktra-sessao"]').content },
      });
      if (!r.ok) { estado.textContent = (await r.json()).erro; return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await r.blob());
      link.download = mp4.name.replace(/\.mp4$/i, '') + '-voz-' + escolha.toUpperCase() + '.mp4';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      estado.textContent = 'Download solicitado para ' + link.download;
    } catch {
      estado.textContent = 'Falha na exportação. Verifique se o Volktra está aberto e tente novamente.';
    } finally {
      ocupado = false;
      atualizar();
    }
  };
  atualizar();
})();
