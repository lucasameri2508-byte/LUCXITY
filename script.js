const audio = document.getElementById('audio');
const fileInput = document.getElementById('fileInput');
const onlineDialog = document.getElementById('onlineDialog');
const tracks = [];
let currentIndex = -1;
let activePlaylist = 'Favoritos';
let libraryFilter = 'all';
let ytPlayer = null;
let youtubeMode = false;

const $ = id => document.getElementById(id);
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = seconds => { if (!Number.isFinite(seconds)) return '0:00'; return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`; };

function addFiles(files) {
  [...files].filter(f => f.type.startsWith('audio/')).forEach(file => {
    tracks.push({title:file.name.replace(/\.[^.]+$/,''), artist:'Archivo local', url:URL.createObjectURL(file), duration:0, favorite:false, source:'local'});
  });
  renderAll();
  if (tracks.length && currentIndex === -1) playTrack(0);
}
function renderRows(target, list) {
  if (!list.length) {
    target.innerHTML = '<div class="empty-state"><span>♫</span><b>No hay canciones acá todavía.</b><small>Agregá música para llenar tu biblioteca.</small></div>';
    return;
  }
  target.innerHTML = list.map((track, i) => {
    const realIndex = tracks.indexOf(track);
    return `<div class="track-row"><span class="track-number">${String(i+1).padStart(2,'0')}</span><div class="track-cover">${track.source==='online'?'▶':'♫'}</div><div class="track-info"><b>${escapeHtml(track.title)}</b><small>${escapeHtml(track.artist)}</small></div><div class="track-actions"><button class="icon-button" data-like="${realIndex}" title="Favorito">${track.favorite?'♥':'♡'}</button><button class="icon-button" data-play="${realIndex}" title="Reproducir">▶</button></div><span class="track-duration">${track.duration?fmt(track.duration):'—'}</span></div>`;
  }).join('');
}
function renderAll() {
  renderRows($('recentTracks'), tracks.slice(-6).reverse());
  renderRows($('libraryTracks'), libraryFilter==='favorites'?tracks.filter(t=>t.favorite):tracks);
  renderPlaylist(activePlaylist);
  renderSearch($('searchInput').value);
  updateCurrent();
}
function renderPlaylist(name) {
  activePlaylist = name;
  $('playlistTitle').textContent = name;
  renderRows($('playlistTracks'), name==='Favoritos'?tracks.filter(t=>t.favorite):tracks.filter(t=>t.playlist===name));
}
function renderSearch(query='') {
  const q=query.trim().toLowerCase();
  const result=q?tracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(q)): [];
  renderRows($('searchResults'),result);
  if(!q) $('searchResults').innerHTML='<div class="empty-state"><span>⌕</span><b>Buscá en tu biblioteca</b><small>Escribí un nombre de canción o artista.</small></div>';
}
function updateCurrent() {
  const t=tracks[currentIndex];
  $('nowTitle').textContent=t?t.title:'Elegí una canción';
  $('nowArtist').textContent=t?t.artist:'LUCXITY PLAYER';
  $('nowCover').textContent=t?(t.source==='online'?'▶':'♫'):'♫';
  $('likeCurrent').textContent=t&&t.favorite?'♥':'♡';
}
function playTrack(index) {
  if(!tracks[index]) return;
  currentIndex=index;
  const t=tracks[index];
  youtubeMode=false;
  $('youtubeHost').innerHTML='';
  audio.src=t.url;
  audio.play().then(()=>$('playPause').textContent='Ⅱ').catch(()=>{$('playPause').textContent='▶';});
  updateCurrent();
  renderAllListsOnly();
}
function renderAllListsOnly(){renderRows($('recentTracks'),tracks.slice(-6).reverse());renderRows($('libraryTracks'),libraryFilter==='favorites'?tracks.filter(t=>t.favorite):tracks);renderPlaylist(activePlaylist);renderSearch($('searchInput').value);}
function togglePlay() {
  if(youtubeMode) { if(ytPlayer&&ytPlayer.getPlayerState) { const state=ytPlayer.getPlayerState(); if(state===1)ytPlayer.pauseVideo();else ytPlayer.playVideo(); } return; }
  if(!audio.src){if(tracks.length)playTrack(0);return;}
  if(audio.paused) audio.play(); else audio.pause();
}
function toggleFavorite(index) { if(!tracks[index])return;tracks[index].favorite=!tracks[index].favorite;renderAll(); }
function extractYouTubeId(url) {
  try { const u=new URL(url); if(u.hostname.includes('youtu.be'))return u.pathname.slice(1); if(u.hostname.includes('youtube.com'))return u.searchParams.get('v')||u.pathname.split('/').pop(); } catch(e){} return null;
}
function loadYouTube(url) {
  const id=extractYouTubeId(url);
  if(!id || !/^[\w-]{11}$/.test(id)){alert('Ese enlace no parece ser un video válido de YouTube.');return;}
  tracks.push({title:'Video de YouTube',artist:'YouTube · reproducción online',url:'',duration:0,favorite:false,source:'online',videoId:id});
  currentIndex=tracks.length-1;youtubeMode=true;audio.pause();
  $('youtubeHost').innerHTML=`<iframe width="1" height="1" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&enablejsapi=1" title="YouTube player" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  updateCurrent();$('nowTitle').textContent='Reproduciendo desde YouTube';$('nowArtist').textContent='LUCXITY ONLINE';$('playPause').textContent='Ⅱ';onlineDialog.close();renderAllListsOnly();
}

document.addEventListener('click', e=>{
  const play=e.target.closest('[data-play]'); if(play){playTrack(Number(play.dataset.play));return;}
  const like=e.target.closest('[data-like]'); if(like){toggleFavorite(Number(like.dataset.like));return;}
  const view=e.target.closest('[data-view]'); if(view){showView(view.dataset.view);return;}
  const playlist=e.target.closest('[data-playlist]'); if(playlist){showView('playlist');renderPlaylist(playlist.dataset.playlist);return;}
});
function showView(view){
  ['home','search','library','playlist'].forEach(v=>$(v+'View').classList.toggle('hidden',v!==view));
  document.querySelectorAll('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  if(view==='library')renderRows($('libraryTracks'),libraryFilter==='favorites'?tracks.filter(t=>t.favorite):tracks);
}
function openFiles(){fileInput.click();}
$('addMusic').onclick=openFiles;$('heroAdd').onclick=openFiles;$('quickAdd').onclick=openFiles;
fileInput.addEventListener('change',e=>{addFiles(e.target.files);fileInput.value='';});
$('onlineCard').onclick=()=>$('onlineDialog').showModal();
$('cancelOnline').onclick=()=>onlineDialog.close();
$('loadOnline').onclick=()=>loadYouTube($('youtubeUrl').value.trim());
$('youtubeUrl').addEventListener('keydown',e=>{if(e.key==='Enter')loadYouTube(e.target.value.trim());});
$('playPause').onclick=togglePlay;
$('likeCurrent').onclick=()=>{if(currentIndex>=0)toggleFavorite(currentIndex);};
$('prevTrack').onclick=()=>{if(tracks.length)playTrack((currentIndex-1+tracks.length)%tracks.length);};
$('nextTrack').onclick=()=>{if(tracks.length)playTrack((currentIndex+1)%tracks.length);};
$('volume').oninput=e=>audio.volume=Number(e.target.value);
audio.addEventListener('play',()=>$('playPause').textContent='Ⅱ');
audio.addEventListener('pause',()=>$('playPause').textContent='▶');
audio.addEventListener('loadedmetadata',()=>{if(currentIndex>=0){tracks[currentIndex].duration=audio.duration;renderAll();}});
audio.addEventListener('timeupdate',()=>{if(!youtubeMode){$('currentTime').textContent=fmt(audio.currentTime);$('duration').textContent=fmt(audio.duration);$('progress').value=audio.duration?audio.currentTime/audio.duration*100:0;}});
audio.addEventListener('ended',()=>{if(tracks.length)playTrack((currentIndex+1)%tracks.length);});
$('progress').oninput=e=>{if(audio.duration&&!youtubeMode)audio.currentTime=audio.duration*Number(e.target.value)/100;};
$('searchInput').addEventListener('input',e=>renderSearch(e.target.value));
document.querySelectorAll('[data-library]').forEach(b=>b.onclick=()=>{libraryFilter=b.dataset.library;document.querySelectorAll('[data-library]').forEach(x=>x.classList.toggle('active',x===b));renderRows($('libraryTracks'),libraryFilter==='favorites'?tracks.filter(t=>t.favorite):tracks);});
$('newPlaylist').onclick=()=>{const name=prompt('Nombre de la playlist:');if(!name||!name.trim())return;const clean=name.trim();const b=document.createElement('button');b.className='playlist-link';b.dataset.playlist=clean;b.textContent='♫ '+clean;$('playlistList').appendChild(b);};
document.querySelectorAll('.text-button').forEach(b=>b.onclick=()=>showView(b.dataset.view));
renderAll();
