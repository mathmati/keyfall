/**
 * YouTube iframe API layer + offset sync.
 * Ported from keyfall-v1.html.
 */
import { G, $, toast } from './game.js';
import { audio } from './synth.js';
import { syncOffsetUi } from './midi-input.js';

function ytId(url) {
  const m = url.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

let ytApiLoading = false;

export function loadYt(url) {
  const id = ytId(url);
  if (!id) {
    toast("That doesn't look like a YouTube link.");
    return;
  }
  const boot = () => {
    if (G.yt.player) {
      G.yt.player.loadVideoById(id);
    } else {
      G.yt.player = new YT.Player('ytplayer', {
        videoId: id,
        playerVars: { rel: 0, playsinline: 1 },
        events: {
          onReady: () => { G.yt.ready = true; },
          onStateChange: (ev) => {
            G.yt.playing = ev.data === YT.PlayerState.PLAYING;
            if (ev.data === YT.PlayerState.PLAYING) { audio(); }
          }
        }
      });
    }
    G.yt.active = true;
    $('ytwrap').classList.add('active');
    $('ytdim').classList.add('active');
    setInterval(() => {
      if (G.yt.player && G.yt.ready && G.yt.player.getCurrentTime) {
        G.yt.lastTime = G.yt.player.getCurrentTime();
        G.yt.lastPoll = performance.now();
      }
    }, 250);
    toast('Video loaded. Load your MIDI chart, set the offset, then press play on the video.');
  };

  if (window.YT && window.YT.Player) {
    boot();
  } else {
    if (!ytApiLoading) {
      ytApiLoading = true;
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => toast('YouTube blocked in this sandbox — open this file in a normal browser tab.');
      document.head.appendChild(s);
    }
    window.onYouTubeIframeAPIReady = boot;
  }
}

export function clearYt() {
  if (G.yt.player) {
    try { G.yt.player.stopVideo(); } catch (e) { /* ignore */ }
  }
  G.yt.active = false;
  $('ytwrap').classList.remove('active');
  $('ytdim').classList.remove('active');
}

export { syncOffsetUi };
