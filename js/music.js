// One audio element shared by every screen, so music carries on as you move around.
import * as db from './db.js';
const audio = new Audio(); let url = '';
export const player = { songs: [], at: 0, loop: true, get on() { return !audio.paused; }, get part() { return audio.duration ? audio.currentTime / audio.duration : 0; }, get song() { return this.songs[this.at]; } };
const changed = () => dispatchEvent(new Event('music'));
['play', 'pause', 'timeupdate', 'loadedmetadata'].forEach((e) => audio.addEventListener(e, changed));
audio.addEventListener('ended', () => step(1, true));
export async function loadSongs() { const id = player.song?.id; player.songs = (await db.all('tracks')).sort((a, b) => a.t - b.t); const i = player.songs.findIndex((s) => s.id === id); player.at = Math.max(0, i); if (id && i < 0) { audio.pause(); audio.removeAttribute('src'); url = ''; } changed(); }
function cue() { const s = player.song; if (!s) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(s.blob); audio.src = url; audio.dataset.id = s.id;
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: 'Running Journal' }); for (const [a, f] of [['play', toggle], ['pause', toggle], ['nexttrack', () => step(1)], ['previoustrack', () => step(-1)]]) navigator.mediaSession.setActionHandler(a, f); } }
export async function toggle() { if (!player.song) return; if (!url || audio.dataset.id !== player.song.id) cue(); if (audio.paused) await audio.play().catch(() => {}); else audio.pause(); }
export function pick(i) { player.at = i; cue(); audio.play().catch(() => {}); changed(); }
export function step(n, auto) { const len = player.songs.length; if (!len) return; if (auto && !player.loop && player.at === len - 1) return changed(); pick((player.at + n + len) % len); }
export function seek(k) { if (audio.duration) audio.currentTime = k * audio.duration; }
