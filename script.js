
'use strict';

const $ = id => document.getElementById(id);
const audio = $('audio');
const fileInput = $('fileInput');
const onlineDialog = $('onlineDialog');

const DB_NAME = 'lucxity-library';
const DB_VERSION = 1;

let db = null;
let tracks = [];
let currentIndex = -1;
let activePlaylist = 'Favoritos';
let libraryFilter = 'all';
let youtubeMode = false;
let objectUrls = [];

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]));

const fmt = seconds =>
  Number.isFinite(seconds)
    ? `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
    : '0:00';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window))
      return reject(new Error('IndexedDB no disponible.'));

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains('tracks')) {
        database.createObjectStore('tracks', { keyPath:'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function storeRequest(mode, action) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('Biblioteca no disponible.'));

    const tx = db.transaction('tracks', mode);
    const request = action(tx.objectStore('tracks'));

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function persistAll() {
  if (!db) return;

  await storeRequest('readwrite', store => {
    const clear = store.clear();

    clear.onsuccess = () => {
      tracks.forEach(track => {
        const record = { ...track, url:undefined };
        store.put(record);
      });
    };

    return clear;
  });
}

async function loadSavedTracks() {
  if (!db) return;

  const records = await storeRequest(
    'readonly',
    store => store.getAll()
  );

  tracks = (records || []).map(record => {
    const item = {
      ...record,
      url: record.blob
        ? URL.createObjectURL(record.blob)
        : ''
    };

    if (item.url) objectUrls.push(item.url);

    return item;
  });

  renderAll();
}

function notify(message) {
  let box = $('toast');

  if (!box) {
    box = document.createElement('div');
    box.id = 'toast';
    box.className = 'toast';
    document.body.appendChild(box);
  }

  box.textContent = message;
  box.classList.add('show');

  clearTimeout(notify.timer);

  notify.timer = setTimeout(() => {
    box.classList.remove('show');
  }, 3200);
}

function addFiles(fileList) {
  const accepted = [...(fileList || [])].filter(file =>
    file.type.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file.name)
  );

  if (!accepted.length) {
    notify('No encontré archivos compatibles.');
    return;
  }

  accepted.forEach(file => {
    const url = URL.createObjectURL(file);
    objectUrls.push(url);

    tracks.push({
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
      title: file.name.replace(/\.[^.]+$/, ''),
      artist: 'Archivo local',
      url,
      blob: file,
      duration: 0,
      favorite: false,
      source: 'local',
      playlist: ''
    });
  });

  persistAll().catch(() => {
    notify('No se pudo guardar la biblioteca.');
  });

  renderAll();

  if (currentIndex < 0) {
    playTrack(tracks.length - accepted.length);
  }

  notify(`${accepted.length} canción(es) agregada(s).`);
}

function rowsMarkup(list) {
  if (!list.length) {
    return `
      <div class="empty-state">
        <span>♫</span>
        <b>No hay canciones acá todavía.</b>
        <small>Agregá música para llenar tu biblioteca.</small>
      </div>
    `;
  }

  return list.map((track, i) => {
    const realIndex = tracks.indexOf(track);

    return `
      <div class="track-row">
        <span class="track-number">
          ${String(i+1).padStart(2,'0')}
        </span>

        <div class="track-cover">
          ${track.source === 'online' ? '▶' : '♫'}
        </div>

        <div class="track-info">
          <b>${escapeHtml(track.title)}</b>
          <small>${escapeHtml(track.artist)}</small>
        </div>

        <div class="track-actions">
          <button class="icon-button" data-like="${realIndex}">
            ${track.favorite ? '♥' : '♡'}
          </button>

          <button class="icon-button"
            data-play="${realIndex}"
            ${track.source === 'online' ? 'disabled' : ''}>
            ▶
          </button>
        </div>

        <span class="track-duration">
          ${track.duration ? fmt(track.duration) : '—'}
        </span>
      </div>
    `;
  }).join('');
}

function renderRows(target, list) {
  if (target) target.innerHTML = rowsMarkup(list);
}

function renderPlaylist(name) {
  activePlaylist = name;

  if ($('playlistTitle')) {
    $('playlistTitle').textContent = name;
  }

  const list = name === 'Favoritos'
    ? tracks.filter(t => t.favorite)
    : tracks.filter(t => t.playlist === name);

  renderRows($('playlistTracks'), list);
}

function renderSearch(query = '') {
  if (!$('searchResults')) return;

  const q = query.trim().toLocaleLowerCase();

  const result = q
    ? tracks.filter(t =>
        (t.title + ' ' + t.artist).toLocaleLowerCase().includes(q)
      )
    : [];

  $('searchResults').innerHTML = q
    ? rowsMarkup(result)
    : `
      <div class="empty-state">
        <span>⌕</span>
        <b>Buscá en tu biblioteca</b>
        <small>Para buscar música online, entrá en Explorar música.</small>
      </div>
    `;
}

function updateCurrent() {
  const t = tracks[currentIndex];

  $('nowTitle').textContent =
    t ? t.title : 'Elegí una canción';

  $('nowArtist').textContent =
    t ? t.artist : 'LUCXITY PLAYER';

  $('nowCover').textContent =
    t ? (t.source === 'online' ? '▶' : '♫') : '♫';

  $('likeCurrent').textContent =
    t && t.favorite ? '♥' : '♡';
}

function renderAllListsOnly() {
  renderRows($('recentTracks'), tracks.slice(-6).reverse());

  renderRows(
    $('libraryTracks'),
    libraryFilter === 'favorites'
      ? tracks.filter(t => t.favorite)
      : tracks
  );

  renderPlaylist(activePlaylist);
  renderSearch($('searchInput')?.value || '');
}

function renderAll() {
  renderAllListsOnly();
  updateCurrent();
}

function stopOnline() {
  youtubeMode = false;
  $('youtubeHost').innerHTML = '';
}

async function playTrack(index) {
  const track = tracks[index];

  if (!track || track.source === 'online' || !track.url) {
    notify('Esta canción no tiene audio local reproducible.');
    return;
  }

  stopOnline();

  currentIndex = index;
  audio.src = track.url;

  try {
    await audio.play();
    $('playPause').textContent = 'Ⅱ';
  } catch (error) {
    $('playPause').textContent = '▶';
    notify('No se pudo reproducir este archivo.');
  }

  updateCurrent();
  renderAllListsOnly();
}

function togglePlay() {
  if (youtubeMode) {
    notify('Controlá la reproducción desde YouTube.');
    return;
  }

  if (!audio.src) {
    if (tracks.length) playTrack(0);
    return;
  }

  if (audio.paused) {
    audio.play().catch(() => {
      notify('No se pudo iniciar la reproducción.');
    });
  } else {
    audio.pause();
  }
}

async function toggleFavorite(index) {
  if (!tracks[index]) return;

  tracks[index].favorite = !tracks[index].favorite;

  try {
    await persistAll();
  } catch (error) {
    notify('No se pudo guardar el favorito.');
  }

  renderAll();
}

function extractYouTubeId(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');

    if (host === 'youtu.be') {
      return url.pathname.split('/').filter(Boolean)[0] || null;
    }

    if ([
      'youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtube-nocookie.com'
    ].includes(host)) {

      if (url.searchParams.get('v')) {
        return url.searchParams.get('v');
      }

      const parts = url.pathname.split('/').filter(Boolean);

      if (['embed', 'shorts', 'live'].includes(parts[0])) {
        return parts[1] || null;
      }
    }
  } catch (error) {}

  return null;
}

function loadYouTube(value) {
  const id = extractYouTubeId(value);

  if (!id || !/^[\w-]{11}$/.test(id)) {
    notify('Ese enlace de YouTube no es válido.');
    return;
  }

  stopOnline();
  audio.pause();
  currentIndex = -1;
  youtubeMode = true;

  $('youtubeHost').innerHTML = `
    <iframe
      width="1"
      height="1"
      src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1"
      title="Reproductor de YouTube"
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerpolicy="strict-origin-when-cross-origin">
    </iframe>
  `;

  $('nowTitle').textContent = 'Reproduciendo desde YouTube';
  $('nowArtist').textContent = 'YOUTUBE · ONLINE';
  $('nowCover').textContent = '▶';
  $('playPause').textContent = 'Ⅱ';

  onlineDialog.close();
}

function showView(view) {
  ['home', 'search', 'library', 'playlist', 'explore'].forEach(name => {
    const section = $(name + 'View');

    if (section) {
      section.classList.toggle('hidden', name !== view);
    }
  });

  document.querySelectorAll('.nav-link').forEach(button => {
    button.classList.toggle('active', button.dataset.view === view);
  });

  if (view === 'library') {
    renderRows(
      $('libraryTracks'),
      libraryFilter === 'favorites'
        ? tracks.filter(t => t.favorite)
        : tracks
    );
  }
}

function searchUrl(platform, query) {
  const q = encodeURIComponent(query.trim());

  const urls = {
    ytmusic: `https://music.youtube.com/search?q=${q}`,
    youtube: `https://www.youtube.com/results?search_query=${q}`,
    soundcloud: `https://soundcloud.com/search?q=${q}`,
    spotify: `https://open.spotify.com/search/${q}`,
    bandcamp: `https://bandcamp.com/search?q=${q}`,
    deezer: `https://www.deezer.com/search/${q}`,
    apple: `https://music.apple.com/search?term=${q}`,
    audiomack: `https://audiomack.com/search?q=${q}`
  };

  return urls[platform] || urls.ytmusic;
}

function runOnlineSearch(query) {
  const clean = query.trim();

  if (!clean) {
    notify('Escribí una canción o artista.');
    return;
  }

  const url = searchUrl($('musicPlatform').value, clean);

  const opened = window.open(
    url,
    '_blank',
    'noopener,noreferrer'
  );

  if (!opened) {
    notify('El navegador bloqueó la ventana emergente.');
  }
}

document.addEventListener('click', event => {
  const play = event.target.closest('[data-play]');

  if (play) {
    playTrack(Number(play.dataset.play));
    return;
  }

  const like = event.target.closest('[data-like]');

  if (like) {
    toggleFavorite(Number(like.dataset.like));
    return;
  }

  const view = event.target.closest('[data-view]');

  if (view) {
    showView(view.dataset.view);
    return;
  }

  const playlist = event.target.closest('[data-playlist]');

  if (playlist) {
    showView('playlist');
    renderPlaylist(playlist.dataset.playlist);
    return;
  }

  const genre = event.target.closest('[data-genre]');

  if (genre) {
    showView('explore');
    $('onlineSearchInput').value = genre.dataset.genre;
    runOnlineSearch(genre.dataset.genre);
  }
});

function openFiles() {
  fileInput.click();
}

$('addMusic').addEventListener('click', openFiles);
$('heroAdd').addEventListener('click', openFiles);
$('quickAdd').addEventListener('click', openFiles);

fileInput.addEventListener('change', event => {
  addFiles(event.target.files);
  fileInput.value = '';
});

$('onlineCard').addEventListener('click', () => {
  onlineDialog.showModal();
});

$('cancelOnline').addEventListener('click', () => {
  onlineDialog.close();
});

$('loadOnline').addEventListener('click', () => {
  loadYouTube($('youtubeUrl').value.trim());
});

$('youtubeUrl').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    loadYouTube(event.target.value.trim());
  }
});

$('playPause').addEventListener('click', togglePlay);

$('likeCurrent').addEventListener('click', () => {
  if (currentIndex >= 0) toggleFavorite(currentIndex);
});

$('prevTrack').addEventListener('click', () => {
  if (tracks.length) {
    playTrack((currentIndex - 1 + tracks.length) % tracks.length);
  }
});

$('nextTrack').addEventListener('click', () => {
  if (tracks.length) {
    playTrack((currentIndex + 1) % tracks.length);
  }
});

$('volume').addEventListener('input', event => {
  audio.volume = Number(event.target.value);
});

audio.addEventListener('play', () => {
  $('playPause').textContent = 'Ⅱ';
});

audio.addEventListener('pause', () => {
  $('playPause').textContent = '▶';
});

audio.addEventListener('loadedmetadata', () => {
  if (currentIndex >= 0 && tracks[currentIndex]) {
    tracks[currentIndex].duration = audio.duration;
    persistAll().catch(() => {});
    renderAll();
  }
});

audio.addEventListener('timeupdate', () => {
  if (!youtubeMode) {
    $('currentTime').textContent = fmt(audio.currentTime);
    $('duration').textContent = fmt(audio.duration);

    $('progress').value = audio.duration
      ? audio.currentTime / audio.duration * 100
      : 0;
  }
});

audio.addEventListener('error', () => {
  if (audio.src) {
    notify('Este archivo no se puede reproducir o está dañado.');
  }
});

audio.addEventListener('ended', () => {
  if (tracks.length) {
    playTrack((currentIndex + 1) % tracks.length);
  }
});

$('progress').addEventListener('input', event => {
  if (audio.duration && !youtubeMode) {
    audio.currentTime =
      audio.duration * Number(event.target.value) / 100;
  }
});

$('searchInput').addEventListener('input', event => {
  renderSearch(event.target.value);
});

document.querySelectorAll('[data-library]').forEach(button => {
  button.addEventListener('click', () => {
    libraryFilter = button.dataset.library;

    document.querySelectorAll('[data-library]').forEach(item => {
      item.classList.toggle('active', item === button);
    });

    renderRows(
      $('libraryTracks'),
      libraryFilter === 'favorites'
        ? tracks.filter(t => t.favorite)
        : tracks
    );
  });
});

$('newPlaylist').addEventListener('click', () => {
  const name = prompt('Nombre de la playlist:');

  if (!name || !name.trim()) return;

  const clean = name.trim();

  if (clean.toLowerCase() === 'favoritos') {
    notify('Esa playlist ya existe.');
    return;
  }

  const exists = [...$('playlistList').children].some(button =>
    button.dataset.playlist?.toLowerCase() === clean.toLowerCase()
  );

  if (exists) {
    notify('Ya existe una playlist con ese nombre.');
    return;
  }

  const button = document.createElement('button');
  button.className = 'playlist-link';
  button.dataset.playlist = clean;
  button.textContent = '♫ ' + clean;

  $('playlistList').appendChild(button);
});

$('onlineSearchButton').addEventListener('click', () => {
  runOnlineSearch($('onlineSearchInput').value);
});

$('onlineSearchInput').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    runOnlineSearch(event.target.value);
  }
});

(async function init() {
  audio.volume = Number($('volume').value);

  try {
    db = await openDatabase();
    await loadSavedTracks();
  } catch (error) {
    notify('El guardado permanente no está disponible. Podés seguir usando LUCXITY mientras la pestaña esté abierta.');
    renderAll();
  }
})();

window.addEventListener('beforeunload', () => {
  objectUrls.forEach(url => URL.revokeObjectURL(url));
});
