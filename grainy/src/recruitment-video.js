// The 12-second skyline repeats twice during the 24-second tree and streetlight loop.
// Stream the first pass, then reuse the fragments without resetting the clock.
const clipType = 'video/mp4; codecs="avc1.640033"';

function attachLoop(video, src, signal, fallback) {
  const stream = new MediaSource();
  const url = URL.createObjectURL(stream);
  signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });
  stream.addEventListener('sourceopen', async () => {
    try {
      const response = await fetch(src, { signal });
      if (!response.ok) throw new Error('Could not load recruitment video');
      if (signal.aborted) return;

      const reader = response.body.getReader();
      const chunks = [];
      let complete = false;
      let next = 0;
      const track = stream.addSourceBuffer(clipType);
      track.mode = 'sequence';
      track.addEventListener('error', fallback, { signal });
      function fillBuffer() {
        if (signal.aborted || track.updating || stream.readyState !== 'open') return;
        try {
          const now = video.currentTime;
          const ranges = track.buffered;
          if (!ranges.length || ranges.end(ranges.length - 1) - now < 3) {
            if (complete && next === chunks.length) next = 0;
            if (next < chunks.length) track.appendBuffer(chunks[next++]);
          } else if (now - ranges.start(0) > 9) {
            // Removal extends to the next keyframe, up to two seconds later.
            track.remove(0, now - 5);
          }
        } catch {
          fallback();
        }
      }
      track.addEventListener('updateend', fillBuffer, { signal });
      video.addEventListener('timeupdate', fillBuffer, { signal });
      while (!complete && !signal.aborted) {
        const { value, done } = await reader.read();
        if (value) chunks.push(value);
        complete = done;
        fillBuffer();
      }
    } catch {
      if (!signal.aborted) fallback();
    }
  }, { once: true, signal });
  video.src = url;
}

export function mountRecruitmentVideo(art, controls) {
  if (!art) return;
  const section = art.closest('.application-recruitment');
  const video = art.querySelector('video');
  const root = document.documentElement;
  const layout = section.closest('.home-layout');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const playback = section.querySelector('.recruitment-playback');
  controls.prepend(playback);
  const usesPortraitLayout = () => getComputedStyle(section).getPropertyValue('--recruitment-video-layout').trim() === 'portrait';
  let portrait = usesPortraitLayout();
  let enabled = !reduced.matches && !navigator.connection?.saveData;
  let inView = !window.IntersectionObserver;
  let currentSrc;
  let buffer;

  function useNativeLoop() {
    buffer?.abort();
    buffer = undefined;
    video.src = currentSrc;
    syncPlayback();
  }

  function syncPlayback() {
    const dark = root.dataset.theme === 'dark';
    const src = portrait
      ? (dark ? video.dataset.darkPortrait : video.dataset.portrait)
      : (dark ? video.dataset.darkWide : video.dataset.wide);
    if (src !== currentSrc) video.classList.remove('is-ready');
    if (!enabled || !inView || document.hidden) {
      video.pause();
      return;
    }
    if (src !== currentSrc) {
      currentSrc = src;
      buffer?.abort();
      if (window.MediaSource?.isTypeSupported(clipType)) {
        buffer = new AbortController();
        attachLoop(video, src, buffer.signal, useNativeLoop);
      } else {
        video.src = src;
      }
    }
    video.muted = true;
    video.play().catch(error => {
      // An orientation change can interrupt a pending play request.
      if (error.name !== 'AbortError') enabled = false;
    });
  }

  video.addEventListener('playing', () => {
    if (!enabled || !inView || video.paused || document.hidden) return;
    video.classList.add('is-ready');
    section.classList.remove('is-poster');
    playback.hidden = false;
    playback.setAttribute('aria-pressed', 'true');
  });
  video.addEventListener('pause', () => {
    if (!video.paused) return;
    video.classList.remove('is-ready');
    playback.setAttribute('aria-pressed', 'false');
  });
  video.addEventListener('error', () => {
    if (buffer) return useNativeLoop();
    video.classList.remove('is-ready');
    playback.hidden = true;
  });
  playback.addEventListener('click', () => {
    enabled = video.paused;
    // Only a deliberate pause should pull the composition back into a poster.
    if (!enabled) section.classList.add('is-poster');
    syncPlayback();
  });
  reduced.addEventListener('change', () => {
    enabled = !reduced.matches && !navigator.connection?.saveData;
    syncPlayback();
  });
  if (layout) {
    new ResizeObserver(() => {
      const nextPortrait = usesPortraitLayout();
      if (portrait === nextPortrait) return;
      portrait = nextPortrait;
      syncPlayback();
    }).observe(layout);
  }
  new MutationObserver(syncPlayback).observe(root, { attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', syncPlayback);
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      playback.hidden = !inView;
      syncPlayback();
    });
    observer.observe(section);
  } else {
    playback.hidden = false;
  }
  syncPlayback();
}
