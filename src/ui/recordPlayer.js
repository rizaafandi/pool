import { TRACKS } from '../audio/ambientMusic.js';

export function createRecordPlayer({ root, music, onPlayRequest = null }) {
  const $ = (selector) => root.querySelector(selector);
  const record = $('#record');
  const playButton = $('#track-play');
  const moreButton = $('#player-more');
  const extra = $('#player-extra');
  const title = $('#track-title');
  const mood = $('#track-mood');
  const volume = $('#volume');

  const trackButtons = TRACKS.map((track, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'seg-btn';
    button.style.setProperty('--label', track.color);
    button.innerHTML = '<span class="dot" aria-hidden="true"></span>';
    button.append(track.title);
    button.addEventListener('click', () => {
      music.select(i);
      play();
    });
    $('#track-list').append(button);
    return button;
  });

  function sync() {
    const playing = music.isPlaying();
    const current = TRACKS[music.trackIndex()];
    root.classList.toggle('playing', playing);
    root.style.setProperty('--label', current.color);
    title.textContent = current.title;
    mood.textContent = current.mood;
    for (const button of [record, playButton]) {
      button.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
      button.title = playing ? 'Pause music (V)' : 'Play music (V)';
    }
    trackButtons.forEach((button, i) => {
      const active = i === music.trackIndex();
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function play() {
    if (onPlayRequest) onPlayRequest();
    music.play();
    sync();
  }

  function toggle() {
    if (music.isPlaying()) {
      music.pause();
      sync();
    } else {
      play();
    }
  }

  function skip(direction) {
    if (direction < 0) music.prev();
    else music.next();
    sync();
  }

  record.addEventListener('click', toggle);
  playButton.addEventListener('click', toggle);
  $('#track-prev').addEventListener('click', () => skip(-1));
  $('#track-next').addEventListener('click', () => skip(1));
  moreButton.addEventListener('click', () => {
    const open = extra.hidden;
    extra.hidden = !open;
    root.classList.toggle('open', open);
    moreButton.setAttribute('aria-expanded', String(open));
  });
  volume.value = String(Math.round(music.volume() * 100));
  volume.addEventListener('input', () => music.setVolume(volume.value / 100));
  sync();

  return { toggle, next: () => skip(1) };
}
