import * as db from './db.js';
import { $, esc, C, letters, berry, heart, flower, shoe, snaps, icon, round, button, head, day, shortDay, weekday, ask, toast, FEEL } from './ui.js';
import { km, pace, kmh, clock, splits } from './geo.js';
import { makeMap, closeMaps, marker, dot, setRoute, setSpeedRoute, speedRange, speedRamp, setHeat, areas, replay, nearestPlace } from './map.js';
import { run, locate, unlocate, start, pause, resume, finish, discard, restore } from './run.js';
import { readFile, fromTaps, length, byHand } from './past.js';
import { sync, loadSync, check, turnOn, turnOff, syncNow } from './sync.js';
import { player, loadSongs, toggle, step, pick, seek } from './music.js';

const app = $('#app'); let acts = {}, leave = [], visit = 0;
const runs = async () => (await db.all('runs')).sort((a, b) => b.startedAt - a.startedAt);
const on = (ev, f) => { addEventListener(ev, f); leave.push(() => removeEventListener(ev, f)); };
const urls = new Map();
const src = (p) => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
const where = (r) => r.place || 'Somewhere new';
const LEGEND = `<div class="legend">${[['butter', 'Once'], ['peach', 'A few'], ['coral', 'Often']].map(([c, t]) => `<span><i style="background:${C[c]}"></i>${t}</span>`).join('')}</div>`;

/* ---------- Journal home ---------- */
let month = null;
async function home() {
  const list = (await runs()).filter((r) => !r.page), now = new Date(); month ||= new Date(now.getFullYear(), now.getMonth(), 1);
  const mine = list.filter((r) => { const d = new Date(r.startedAt); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear(); });
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), ran = new Set(mine.map((r) => new Date(r.startedAt).getDate()));
  const isNow = month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear();
  const busy = run.t.status !== 'ready', sum = mine.reduce((a, r) => a + r.dist, 0);
  const tile = (h, t, c, art) => `<a class="p tile" style="--c:${C[c]}" href="#${h}">${art}<span>${t}</span></a>`;
  app.innerHTML = `<main class="home">${letters('RUNNING JOURNAL')}
  <div class="spread"><section class="left">
    <div class="calbar" role="img" aria-label="${ran.size} running days this month">${Array.from({ length: days }, (_, i) => `<i class="${ran.has(i + 1) ? 'ran' : ''}"></i>`).join('')}</div>
    <div class="col"><div class="month"><h2>${month.toLocaleDateString('en-GB', { month: 'long' })} ${String(month.getFullYear()).slice(2)}</h2><span><button class="bare" data-act="prev" aria-label="Previous month">${icon('back')}</button><button class="bare" data-act="next" aria-label="Next month" ${isNow ? 'disabled' : ''}>${icon('fwd')}</button></span></div>
      <div class="runs">${mine.length ? mine.map((r) => `<a href="#run-${r.id}"><b>${shortDay(r.startedAt)}</b><span>${esc(where(r))}</span><b>${km(r.dist)} km</b></a>`).join('') : `<p>${list.length ? 'No runs this month.' : 'Your runs will be listed here. Tap Start run to add the first one.'}</p>`}</div>
      <div class="between addpast">${mine.length > 1 ? `<span>${mine.length} runs, ${km(sum)} km</span>` : ''}<a class="text" href="#past">Add a past run</a></div>
      <a class="card heatcard" href="#heatmap" style="--c:${C.mint}"><b>Where you run</b>${list.length ? `<div id="mini" class="mini"></div>${LEGEND}` : `<div class="mini empty">${flower()}<span>Finished runs colour in this map.</span></div>`}</a></div>
  </section><section class="right">
    <div class="tiles">${tile('diary', 'Diary', 'petal', heart('coral'))}${tile('playlist', 'Playlist', 'blue', berry('great', 'coral'))}${tile('gallery', 'Gallery', 'orchid', snaps())}${tile('gear', 'Outfit and gear', 'cocoa', shoe())}</div>
    <a class="p btn big" style="--c:${C.blue}" href="#go">${icon('play')}<span>${busy ? 'Back to your run' : 'Start run'}</span></a>
    <div class="foot"><a class="text" href="#sync" id="syncs">${synced()}</a><button class="text" data-act="backup">Back up or restore</button></div></section></div></main>`;
  acts = { prev: () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); show(); }, next: () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); show(); }, backup };
  on('sync', () => { const s = $('#syncs'); if (s) s.textContent = synced(); });
  const el = $('#mini'), pts = list.flatMap((r) => r.points);
  if (el && pts.length) { const m = await makeMap(el, { points: pts, still: true, pitch: 0, pad: 24, maxZoom: 13.5 }); if (m) setHeat(m, list); }
}
async function backup() {
  const v = await ask('Back up your journal', 'Saves your runs, diary pages and photos in one file. Songs aren’t included.', [['save', 'Save backup', 'blue'], ['load', 'Restore', 'butter'], ['', 'Close', 'petal']]);
  if (v === 'save') {
    const file = new File([await db.exportAll()], `running-journal-${new Date().toLocaleDateString('en-CA')}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } else if (v === 'load') {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    i.onchange = async () => { try { const n = await db.importAll(await i.files[0].text()); toast(`Restored ${n} ${n === 1 ? 'run' : 'runs'}.`); show(); } catch { toast('That file isn’t a Running Journal backup.'); } }; i.click();
  }
}

/* ---------- Live run ---------- */
async function go() {
  locate();
  app.innerHTML = `<main class="go"><div id="map" class="fullmap"></div>
  <div class="top"><div><h1 id="state"></h1><div class="big-num"><span id="dist"></span><b>km</b></div></div>
    <div class="stack">${round('Zoom in', 'plus', 'mint', 'in')}${round('Zoom out', 'minus', 'mint', 'out')}${round('Follow me', 'here', 'butter', 'follow', 'id="follow" hidden')}</div></div>
  <section class="panel"><p id="note" role="status"></p>
    <div class="stats"><div><b id="spd"></b><span>km/h now</span></div><div><b id="time"></b><span>time</span></div><div><b id="pace"></b><span>per km</span></div></div>
    <div id="song" class="song" hidden></div><div class="row" id="ctl"></div></section>
  <div class="locked" id="locked" hidden><p>Locked</p><div class="ldist"><b id="ld"></b> km</div><div class="lrow"><span><b id="ls"></b> km/h</span><b id="lt"></b></div><button id="hold"><i></i><span>Hold to unlock</span></button></div></main>`;
  let map, mk, follow = true, sent = 0, shown = '';
  const t = () => run.t;
  const ctl = () => { const s = t().status; $('#ctl').innerHTML = s === 'ready' ? `<a class="p btn" style="--c:${C.petal}" href="#home"><span>Not now</span></a>${button('Start', 'blue', 'start', 'play')}` : s === 'running' ? `${round('Lock screen', 'lock', 'petal', 'lock')}${button('Pause', 'butter', 'pause', 'pause')}${button('Finish', 'coral', 'finish', 'finish')}` : `${button('Resume', 'blue', 'resume', 'play')}${button('Finish', 'coral', 'finish', 'finish')}`; };
  const say = () => {
    const s = t().status, g = run.signal;
    if (g === 'denied') return 'Location is off for this app. On iPhone: Settings, Privacy & Security, Location Services, Safari Websites, then choose While Using the App and turn on Precise Location.';
    if (g === 'none') return 'This browser can’t share your location, so runs can’t be tracked here.';
    if (run.note) return run.note;
    if (s === 'paused') return '';
    if (g === 'finding') return 'Finding you. Stand in the open for a moment.';
    if (g === 'weak') return 'GPS is weak here. Distance will catch up when it’s clearer.';
    if (s === 'ready') return 'Found you. Keep this screen on while you run, and use the lock button in your pocket.';
    if (run.awake === false) return 'Your phone may dim the screen and stop tracking. Set Auto-Lock to Never in Settings, Display & Brightness.';
    return '';
  };
  const tick = () => {
    const s = t().status, secs = t().seconds(Date.now()), d = km(t().dist);
    if (run.fix && s === 'running' && Date.now() - run.fix.t > 8000) t().speed = 0;
    if (d !== shown) { shown = d; $('#dist').innerHTML = letters(d, { tag: 'div', only: 'blue', cls: 'num' }); }
    $('#state').textContent = s === 'ready' ? 'Ready to run' : s === 'paused' ? 'Paused' : 'Running';
    $('#spd').textContent = kmh(s === 'running' ? t().speed : 0); $('#time').textContent = clock(Math.floor(secs)); $('#pace').textContent = pace(t().dist, secs);
    $('#ld').textContent = d; $('#ls').textContent = $('#spd').textContent; $('#lt').textContent = $('#time').textContent;
    const n = say(); if ($('#note').textContent !== n) $('#note').textContent = n;
  };
  const draw = () => {
    if (!map || !run.fix) return; const at = [run.fix.lng, run.fix.lat];
    if (!mk) { mk = marker(map, at); map.jumpTo({ center: at, zoom: 16.2 }); } else { mk.setLngLat(at); if (follow && !document.hidden) map.easeTo({ center: at, duration: 900, easing: (x) => x }); }
    if (t().points.length !== sent) { sent = t().points.length; setRoute(map, t().points); }
  };
  const song = () => { const el = $('#song'); el.hidden = !player.songs.length; if (player.songs.length) el.innerHTML = `<button class="bare" data-act="music" aria-label="${player.on ? 'Pause music' : 'Play music'}">${icon(player.on ? 'pause' : 'play')}</button><span>${esc(player.song?.name)}</span><button class="bare" data-act="skip" aria-label="Next song">${icon('next')}</button>`; };
  const unlock = () => { $('#locked').hidden = true; };
  acts = { start: () => { start(); sent = 0; }, pause, resume, music: toggle, skip: () => step(1), lock: () => { $('#locked').hidden = false; },
    in: () => map?.zoomTo(map.getZoom() + 1), out: () => map?.zoomTo(map.getZoom() - 1), follow: () => { follow = true; $('#follow').hidden = true; draw(); },
    finish: async () => {
      if (t().dist < 20) { const v = await ask('This run is very short', 'You’ve covered less than 20 metres. Delete it, or keep going?', [['bin', 'Delete run', 'coral'], ['', 'Keep going', 'blue']]); if (v) { await discard(); location.hash = 'home'; } return; }
      if (await ask('Finish this run?', `${km(t().dist)} km in ${clock(t().seconds(Date.now()))}. Next you’ll write its diary page.`, [['y', 'Finish', 'coral'], ['', 'Keep running', 'blue']])) { const r = await finish(); month = null; location.replace('#write-' + r.id); }
    } };
  on('run', (e) => { if (e.detail === 'state') { ctl(); } tick(); draw(); }); on('music', song);
  const iv = setInterval(tick, 500); leave.push(() => { clearInterval(iv); if (run.t.status === 'ready') unlocate(); });
  let hold; const h = $('#hold'), up = () => { clearTimeout(hold); h.classList.remove('on'); };
  h.addEventListener('pointerdown', () => { h.classList.add('on'); hold = setTimeout(() => { up(); unlock(); }, 1000); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => h.addEventListener(e, up));
  h.addEventListener('click', (e) => { if (!e.detail) unlock(); }); h.addEventListener('contextmenu', (e) => e.preventDefault());
  ctl(); tick(); song();
  map = await makeMap($('#map'), { center: t().points.at(-1)?.slice(0, 2), zoom: t().points.length ? 16.2 : 11 });
  if (map) { map.on('dragstart', () => { follow = false; $('#follow').hidden = false; }); if (t().points.length) setRoute(map, t().points); draw(); }
}

/* ---------- Writing the diary page ---------- */
const PROMPTS = ['When did it get hard, and what helped?', 'What surprised you today?', 'What did you notice along the way?', 'What were you thinking about at the halfway point?', 'What would you tell yourself at the start line?', 'What do you want to remember about this run?', 'How do you feel now, compared with before?', 'What will you do differently next time?'];
const HURT = ['Not at all', 'A little', 'Some', 'A lot', 'Too much'], BODY = ['Feet', 'Ankles', 'Shins', 'Calves', 'Knees', 'Thighs', 'Hips', 'Back', 'Stitch', 'Lungs'];
async function write(id) {
  const r = id ? await db.get('runs', id) : { ...byHand(db.uid('d'), { startedAt: Date.now(), dist: 0, secs: 0, points: [] }), past: false, page: true, title: '' }; if (!r) return missing();
  const pg = r.page;
  const gear = await db.all('gear');
  if (pg && !r.notes.length) r.notes = [{ q: 'Dear diary', a: '' }]; else if (!r.notes.length) { const o = [Math.floor(r.startedAt / 864e5) % PROMPTS.length]; r.notes = [{ q: PROMPTS[o[0]], a: '' }, { q: PROMPTS[(o[0] + 3) % PROMPTS.length], a: '' }]; }
  const known = [...new Set((await runs()).flatMap((x) => x.friends))];
  app.innerHTML = `<main class="write"><div class="book"><section class="page" style="--c:${C.petal}"><div class="stitch" id="form">
    <div class="between"><div>${letters(day(r.startedAt), { shift: 2, cls: 'date' })}<p class="sub">${weekday(r.startedAt)}${pg ? '' : `, ${km(r.dist)} km`}</p>${r.past ? `<a class="text" href="#past-${r.id}">Change date, distance or route</a>` : ''}</div></div>
    ${pg ? `<label for="when">Date</label><input id="when" type="date" required value="${new Date(r.startedAt).toLocaleDateString('en-CA')}"><label for="title">Title</label><input id="title" maxlength="80" autocomplete="off" placeholder="Rest day, race plans, new shoes" value="${esc(r.title)}">` : `<label for="place">Where did you run?</label><input id="place" maxlength="60" autocomplete="off" placeholder="Name this place" value="${esc(r.place)}">`}
    <label for="friend">${pg ? 'Who were you with?' : 'Who did you run with?'}</label><div class="chips" id="friends"></div><form id="addf" class="inline"><input id="friend" list="known" maxlength="30" autocomplete="off" autocapitalize="none" placeholder="Add a name"><datalist id="known">${known.map((f) => `<option value="${esc(f)}">`).join('')}</datalist><button class="p btn small" style="--c:${C.peach}"><span>Add</span></button></form>
    <fieldset><legend>${pg ? 'How are you feeling?' : 'How did it feel?'}</legend><div class="moods">${FEEL.map(([t, m, c], i) => `<label><input type="radio" name="feel" value="${i}" ${r.feel === i ? 'checked' : ''}>${berry(m, c)}<span>${t}</span></label>`).join('')}</div></fieldset>
    ${pg ? '<div hidden>' : ''}<fieldset><legend>How much did it hurt?</legend><div class="hurt"><input id="hurt" type="range" min="0" max="4" step="1" value="${r.hurt}" aria-label="How much did it hurt?"><output id="hurtt"></output></div><div class="chips picks" id="sore">${BODY.map((b) => `<label><input type="checkbox" value="${b}" ${r.where.includes(b) ? 'checked' : ''}><span>${b}</span></label>`).join('')}</div></fieldset>${pg ? '</div>' : ''}
    <div id="notes"></div><button class="text" data-act="more">Add another question</button>
    ${gear.length && !pg ? `<fieldset><legend>What did you wear?</legend><div class="chips picks" id="wore">${gear.map((g) => `<label><input type="checkbox" value="${g.id}" ${r.gear.includes(g.id) ? 'checked' : ''}><span>${esc(g.name)}</span></label>`).join('')}</div></fieldset>` : ''}
    <div class="lab">Photos</div><div class="thumbs" id="pics"></div></div></section>
    ${r.points.length > 1 ? `<section class="page maps" style="--c:${C.mint}"><div id="map" class="bookmap"></div></section>` : ''}</div>
    ${button('Save to diary', 'blue', 'save', '', 'class="big"')}</main>`;
  let timer; const store = () => { clearTimeout(timer); timer = 0; return db.put('runs', r); }, keep = () => { clearTimeout(timer); timer = setTimeout(store, 400); };
  leave.push(() => { if (timer) store(); });
  const friends = () => { $('#friends').innerHTML = r.friends.map((f, i) => `<button type="button" class="p chip" style="--c:${C.peach}" data-act="unfriend" data-i="${i}" aria-label="Remove ${esc(f)}">@${esc(f)} <span aria-hidden="true">×</span></button>`).join(''); };
  const hurt = () => { $('#hurtt').textContent = HURT[r.hurt]; $('#sore').hidden = !r.hurt; };
  const notes = () => { $('#notes').innerHTML = r.notes.map((n, i) => `<div class="note"><div class="between"><label for="n${i}">${esc(n.q)}</label>${n.a || !PROMPTS.includes(n.q) ? '' : `<button class="text" data-act="swap" data-i="${i}">Change</button>`}</div><textarea id="n${i}" data-i="${i}" rows="${pg && !i ? 7 : 3}" maxlength="4000">${esc(n.a)}</textarea></div>`).join(''); };
  const fresh = () => PROMPTS.filter((q) => !r.notes.some((n) => n.q === q));
  const addFriend = () => { const v = $('#friend').value.trim().replace(/^@/, ''); if (v && !r.friends.includes(v)) { r.friends.push(v); friends(); keep(); } $('#friend').value = ''; };
  const f = $('#form');
  f.addEventListener('submit', (e) => { e.preventDefault(); addFriend(); });
  f.addEventListener('input', (e) => { const x = e.target; if (x.id === 'place') r.place = x.value.trim(); else if (x.id === 'title') r.title = x.value.trim(); else if (x.id === 'when') { const d = new Date(x.value + 'T12:00'); if (+d) { r.startedAt = +d; $('.write .sub').textContent = weekday(d); $('.write .date').outerHTML = letters(day(d), { shift: 2, cls: 'date' }); } } else if (x.name === 'feel') r.feel = +x.value; else if (x.id === 'hurt') { r.hurt = +x.value; hurt(); } else if (x.tagName === 'TEXTAREA') r.notes[x.dataset.i].a = x.value; else if (x.type === 'checkbox') r[x.closest('#wore') ? 'gear' : 'where'] = [...x.closest('.chips').querySelectorAll(':checked')].map((c) => c.value); keep(); });
  acts = { unfriend: (b) => { r.friends.splice(b.dataset.i, 1); friends(); keep(); }, swap: (b) => { const q = fresh(); const k = PROMPTS.indexOf(r.notes[b.dataset.i].q); r.notes[b.dataset.i].q = q.find((x) => PROMPTS.indexOf(x) > k) || q[0]; notes(); keep(); }, more: () => { const q = fresh()[0]; if (!q) return toast('You’ve used every question.'); r.notes.push({ q, a: '' }); notes(); $(`#n${r.notes.length - 1}`).focus(); },
    save: async () => { addFriend(); r.saved = true; r.notes = r.notes.filter((n) => n.a.trim()); if (!r.hurt) r.where = []; await store(); toast('Saved to diary.'); location.replace('#run-' + r.id); } };
  friends(); hurt(); notes(); await photos($('#pics'), (p) => p.runId === r.id, { runId: r.id });
  const m = r.points.length > 1 && await makeMap($('#map'), { points: r.points, pad: 46 });
  if (m) { setSpeedRoute(m, r.points); marker(m, r.points.at(-1).slice(0, 2)); m.once('idle', () => { if (!r.place && $('#place')) { const n = nearestPlace(m, r.points[0]); if (n) { r.place = $('#place').value = n; keep(); } } }); }
}

/* ---------- A finished page: open book, map and replay ---------- */
async function page(id) {
  const r = await db.get('runs', id); if (!r) return missing(); if (!r.saved) return void location.replace('#write-' + id);
  const gear = (await db.all('gear')).filter((g) => r.gear.includes(g.id)), pics = (await db.all('photos')).filter((p) => p.runId === id), sp = splits(r.points, r.dist, r.secs), quick = Math.min(...sp.map((s) => s.secs / s.part)), rg = r.past ? null : speedRange(r.points), f = FEEL[r.feel];
  const row = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  app.innerHTML = `<main class="entry">${head('DIARY', 1, round('Edit page', 'pen', 'petal', 'edit') + round(r.page ? 'Delete page' : 'Delete run', 'bin', 'coral', 'bin'))}
  <div class="book"><section class="page" style="--c:${C.petal}"><div class="stitch">
    <div class="between"><div>${letters(day(r.startedAt), { tag: 'h2', shift: 2, cls: 'date' })}<p class="sub">${weekday(r.startedAt)}${r.page ? '' : `, ${esc(where(r))}`}</p></div><button class="love" data-act="love" aria-label="Favourite" aria-pressed="${r.loved}">${heart('coral', r.loved)}</button></div>${r.title ? `<h2>${esc(r.title)}</h2>` : ''}
    ${r.friends.length ? `<div class="chips">${r.friends.map((x) => `<span class="p chip" style="--c:${C.peach}">@${esc(x)}</span>`).join('')}</div>` : ''}
    ${f || r.hurt ? `<div class="felt">${f ? berry(f[1], f[2]) : ''}<p>${f ? `Felt ${f[0].toLowerCase()}. ` : ''}${r.page ? '' : r.hurt ? `Hurt: ${HURT[r.hurt].toLowerCase()}${r.where.length ? ` (${esc(r.where.join(', ').toLowerCase())})` : ''}.` : 'Nothing hurt.'}</p></div>` : ''}
    ${r.notes.filter((n) => n.a.trim()).map((n) => `<div class="said"><b>${esc(n.q)}</b><p class="lined">${esc(n.a)}</p></div>`).join('')}
    ${gear.length ? `<p>Wore ${esc(gear.map((g) => g.name).join(', '))}.</p>` : ''}
    ${pics.length ? `<div class="thumbs">${pics.map((p) => `<button class="thumb" data-act="photo" data-id="${p.id}" aria-label="Open photo"><img src="${src(p)}" alt="Photo from this run"></button>`).join('')}</div>` : ''}</div></section>
  ${r.points.length < 2 ? (r.past ? `<section class="page noroute" style="--c:${C.mint}">${shoe()}<p>No route for this run yet.</p><a class="p btn small" style="--c:${C.butter}" href="#past-${r.id}"><span>Draw the route</span></a></section>` : '') : `<section class="page maps" style="--c:${C.mint}"><div id="map" class="bookmap"></div><div class="mapbar"><span id="readout"></span>${button('Replay', 'butter', 'replay', 'play')}</div>
    ${rg ? `<div class="ramp"><span>${kmh(rg[0])}</span><i style="background:${speedRamp}"></i><span>${kmh(rg[1])} km/h</span></div>` : ''}</section>`}</div>
  ${r.page ? '' : `<section class="numbers"><div class="stats six">${row(km(r.dist), 'km')}${row(clock(r.secs), 'time')}${row(pace(r.dist, r.secs), 'per km')}${row(r.secs ? kmh(r.dist / r.secs) : '–', 'average km/h')}${r.top ? row(kmh(r.top), 'top km/h') : ''}</div>
    ${r.gapS ? `<p>Tracking was cut off for ${clock(r.gapS)}. That stretch is drawn as a straight line, so the distance may be a little short.</p>` : ''}
    ${sp.length && !r.past ? `<h2>Speed by kilometre</h2><div class="splits">${sp.map((s) => { const v = s.part / (s.secs / 3600 || 1), best = 3600 / quick; return `<div><span>${s.part === 1 ? s.km : km(s.part * 1000)}</span><div><i style="width:${Math.max(4, v / best * 100)}%;background:${s.secs / s.part === quick ? C.coral : C.blue}"></i></div><b>${v.toFixed(1)} km/h</b></div>`; }).join('')}</div>` : ''}</section>`}</main>`;
  let m, mk, stop;
  acts = { edit: () => { location.hash = 'write-' + id; }, love: async (b) => { r.loved = !r.loved; await db.put('runs', r); b.innerHTML = heart('coral', r.loved); b.setAttribute('aria-pressed', r.loved); }, photo: (b) => lightbox(pics.find((p) => p.id === b.dataset.id)),
    bin: async () => { if (await ask(r.page ? 'Delete this page?' : 'Delete this run?', r.page ? 'Its words and photos will be gone for good.' : 'Its route, diary page and photos will be gone for good.', [['y', r.page ? 'Delete page' : 'Delete run', 'coral'], ['', 'Keep it', 'blue']])) { for (const p of pics) await db.del('photos', p.id); await db.del('runs', id); toast(r.page ? 'Page deleted.' : 'Run deleted.'); location.replace(r.page ? '#diary' : '#home'); } },
    replay: (b) => { if (!m) return; if (stop) return stop(); b.innerHTML = icon('pause') + '<span>Stop</span>'; stop = replay(m, r.points, mk, (d, v) => { const e = $('#readout'); if (e) e.textContent = `${km(d)} km at ${kmh(v)} km/h`; }, () => { stop = null; if (b.isConnected) { b.innerHTML = icon('play') + '<span>Replay</span>'; $('#readout').textContent = ''; } }); } };
  m = r.points.length > 1 ? await makeMap($('#map'), { points: r.points, pad: 46 }) : null;
  if (m) { setSpeedRoute(m, r.points); dot(m, r.points[0].slice(0, 2)); mk = marker(m, r.points.at(-1).slice(0, 2)); if (!r.place) m.once('idle', async () => { r.place = nearestPlace(m, r.points[0]); if (r.place) { await db.put('runs', r); const s = $('.entry .sub'); if (s) s.textContent = `${weekday(r.startedAt)}, ${r.place}`; } }); }
}

/* ---------- Adding a run from before the app ---------- */
async function past(id) {
  const old = id && await db.get('runs', id); if (id && !old?.past) return missing();
  const list = await runs(), d = new Date(old?.startedAt || Date.now()), z = (n) => String(n).padStart(2, '0'), s = old?.secs || 0;
  let taps = (old?.taps || []).map((p) => [...p]), typed = !!old;
  const today = new Date().toLocaleDateString('en-CA'), part = (i, l, v, max) => `<label><input id="${i}" type="number" inputmode="numeric" min="0" max="${max}" placeholder="0" value="${v || ''}"><span>${l}</span></label>`;
  app.innerHTML = `<main class="past">${head('PAST RUN', 2)}
  ${old ? '' : `<section class="card" style="--c:${C.peach}"><h2>From Strava or a watch</h2><p>Brings in the real route, time and speed. Choose one or more GPX or TCX files.</p><label class="p btn" style="--c:${C.peach}"><input type="file" id="files" multiple>${icon('plus')}<span>Choose files</span></label><details><summary>How to get files from Strava</summary><p>On a computer, open the run on strava.com, press the three dots, then Export GPX. Send the file to your phone with AirDrop or save it to iCloud Drive.</p></details></section>`}
  <form id="pf" class="card" style="--c:${C.petal}" novalidate><h2>${old ? 'Change this run' : 'Or fill it in yourself'}</h2>
    <div class="duo"><label>Date<input id="pd" type="date" max="${today}" value="${old ? d.toLocaleDateString('en-CA') : today}"></label><label>Start time<input id="pt" type="time" value="${old ? z(d.getHours()) + ':' + z(d.getMinutes()) : '08:00'}"></label></div>
    <label for="pk">Distance in km</label><input id="pk" type="text" inputmode="decimal" autocomplete="off" placeholder="5.24" value="${old ? km(old.dist) : ''}">
    <fieldset><legend>How long did it take?</legend><div class="hms">${part('ph', 'hours', Math.floor(s / 3600), 99)}${part('pm', 'min', Math.floor(s / 60) % 60, 59)}${part('ps', 'sec', Math.round(s % 60), 59)}</div></fieldset>
    <div class="lab">Draw the route, if you remember it</div><p class="hint">Tap along the streets you ran. It will show on your heatmap and in Replay.</p>
    <div class="drawbox"><div id="map" class="bookmap"></div></div><div class="between"><span id="plen" role="status"></span><span><button type="button" class="text" data-act="undo">Undo</button> <button type="button" class="text" data-act="clear">Clear</button></span></div>
    <button class="p btn big" style="--c:${C.blue}"><span>${old ? 'Save changes' : 'Next: write its page'}</span></button></form></main>`;
  let m, mk; const paint = () => {
    const l = length(taps); $('#plen').textContent = taps.length > 1 ? `${km(l)} km drawn` : taps.length ? 'Keep tapping' : '';
    if (!typed) $('#pk').value = taps.length > 1 ? km(l) : '';
    if (!m) return; m.getSource('route').setData({ type: 'FeatureCollection', features: taps.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: taps } }] : [] });
    mk?.remove(); mk = taps.length ? marker(m, taps.at(-1)) : null;
  };
  acts = { undo: () => { taps.pop(); paint(); }, clear: () => { taps = []; paint(); } };
  $('#pk').oninput = () => { typed = !!$('#pk').value.trim(); };
  $('#pf').onsubmit = async (e) => {
    e.preventDefault(); const n = (i) => Math.max(0, parseInt($(i).value, 10) || 0), at = +new Date(`${$('#pd').value}T${$('#pt').value || '08:00'}`), secs = n('#ph') * 3600 + n('#pm') * 60 + n('#ps');
    const dist = parseFloat($('#pk').value.replace(',', '.')) * 1000, bad = (i, t) => { toast(t); $(i).focus(); };
    if (!Number.isFinite(at)) return bad('#pd', 'Choose the date of your run.'); if (at > Date.now() + 6e4) return bad('#pd', 'That date and time haven’t happened yet.');
    if (!(dist >= 10 && dist < 1e6)) return bad('#pk', 'Add the distance in km, or draw the route.'); if (!secs) return bad('#pm', 'Add how long it took. A guess is fine.');
    if (dist / secs > 12) return bad('#pm', 'That’s faster than anyone can run. Check the distance and time.');
    const v = { startedAt: at, dist, secs, taps, points: fromTaps(taps, dist, secs) }, r = old ? { ...old, ...v } : byHand(db.uid('m'), v);
    await db.put('runs', r); month = new Date(d.setTime(at) && d.getFullYear(), d.getMonth(), 1); location.replace('#' + (r.saved ? 'run-' : 'write-') + r.id);
  };
  if (!old) $('#files').onchange = async (e) => {
    const files = [...e.target.files], have = list.map((r) => r.startedAt); let ok = [], twice = 0, no = 0;
    toast(files.length > 1 ? `Reading ${files.length} files…` : 'Reading your run…');
    for (const f of files) { const r = await readFile(f).catch(() => null); if (!r) no++; else if (have.some((t) => Math.abs(t - r.startedAt) < 12e4)) twice++; else { await db.put('runs', r); have.push(r.startedAt); ok.push(r); } }
    e.target.value = ''; const say = [ok.length && `Added ${ok.length} ${ok.length === 1 ? 'run' : 'runs'}.`, twice && `${twice} already in your journal.`, no && `${no} couldn’t be read. Use GPX or TCX files with times in them.`].filter(Boolean).join(' ');
    toast(say); if (!ok.length) return; const t = new Date(Math.max(...ok.map((r) => r.startedAt))); month = new Date(t.getFullYear(), t.getMonth(), 1);
    if (location.hash === '#past') location.replace(ok.length === 1 ? '#write-' + ok[0].id : '#home');
  };
  paint(); const near = list.find((r) => r.points.length)?.points[0].slice(0, 2);
  m = await makeMap($('#map'), taps.length > 1 ? { points: taps, pitch: 0 } : { center: near, zoom: near ? 14.5 : 10.5, pitch: 0 }); if (!m) return;
  m.on('click', (e) => { taps.push([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]); paint(); }); paint();
  if (!near && !taps.length) navigator.geolocation?.getCurrentPosition((p) => { if (m.getContainer().isConnected && !taps.length) m.jumpTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 14.5 }); }, () => {}, { timeout: 10000 });
}

/* ---------- Sync between devices ---------- */
const WHY = { offline: 'No connection just now. It will sync when you’re back online.', old: 'The version on Vercel doesn’t have sync yet. Put the newest version there first.', setup: 'Vercel doesn’t have your password yet. Add JOURNAL_PASSWORD (10 characters or more), then redeploy.', password: 'That isn’t the password saved in Vercel. If you just changed it there, redeploy first.', nostore: 'No storage is connected. Create a private Blob store, connect it to this project, then redeploy.', nokey: 'The store is linked, but the app has no key to it. In Vercel open the store, then Projects, Update Project Connection, tick the read-write token option and redeploy.', storage: 'Storage is connected but can’t save. Check that the Blob store is Private and not paused, then redeploy.' };
const why = (e = sync.error) => WHY[e] || 'Something didn’t answer. Try again in a minute.';
const STEPS = ['Newest version is on Vercel', 'Password is set in Vercel', 'Your password matches', 'Storage is connected', 'Storage saves and reads back'];
const n1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function synced() { return !sync.on ? 'Sync with my computer' : sync.busy ? 'Syncing…' : sync.error ? 'Sync needs a look' : sync.at ? `Synced ${new Date(sync.at).toDateString() === new Date().toDateString() ? 'at ' + new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'on ' + day(sync.at)}` : 'Sync is on'; }
let checked = null;
async function syncing() {
  const ticks = () => checked ? `<section class="card" style="--c:${C[checked.error ? 'coral' : 'leaf']}" id="result"><h2>${checked.error ? 'Not ready yet' : 'Everything is set up'}</h2><ul class="ticks">${STEPS.map((t, i) => { const v = checked.steps[i]; return `<li class="${v ? 'yes' : v === false ? 'no' : 'wait'}"><i aria-hidden="true">${v ? '<svg viewBox="0 0 24 24"><path d="M5 13l5 5L19 7"/></svg>' : v === false ? '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' : ''}</i><span>${t}<span class="sr">${v ? ': done' : v === false ? ': needs fixing' : ': not checked yet'}</span></span></li>`; }).join('')}</ul><p>${checked.error ? why(checked.error) : `Stored online now: ${n1(checked.count.runs, 'diary page')} and ${n1(checked.count.photos, 'photo')}.`}</p></section>` : '';
  const draw = () => {
    app.innerHTML = `<main class="past">${head('SYNC', 4)}${sync.on ? `<section class="card" style="--c:${C.mint}"><h2>${synced()}</h2><p>${sync.error ? why() : 'Runs, diary pages, photos, gear and playlist links are shared with your other devices. Songs stay on this one.'}</p><div class="row">${button('Sync now', 'mint', 'now', '', sync.busy ? 'disabled' : '')}${button('Turn off', 'petal', 'off')}</div>${button('Check my storage', 'butter', 'check')}</section>${ticks()}`
    : `<form class="card" id="sf" style="--c:${C.mint}"><h2>See your journal on every device</h2><p>Use the same password on your phone and your computer. Your runs, routes and photos are then also kept in private storage in your own Vercel account.</p><label for="spw">Journal password</label><input id="spw" type="password" autocomplete="current-password" required><button class="p btn" style="--c:${C.mint}"><span>Check and turn on</span></button></form>${ticks()}
    <section class="card" style="--c:${C.butter}"><h2>First time only, in Vercel</h2><ol><li>Open your project, then Storage. Create a Blob store, choose Private and connect it to this project.</li><li>Open Settings, then Environment Variables. Add JOURNAL_PASSWORD with a long password of your own, at least 10 characters.</li><li>Open Deployments and redeploy the newest one. Then come back and type that password here.</li></ol></section>`}</main>`;
    if (!sync.on) $('#sf').onsubmit = async (e) => { e.preventDefault(); const b = $('#sf button'), pw = $('#spw').value; b.disabled = true; b.textContent = 'Checking…'; checked = await check(pw); if (location.hash !== '#sync') return; if (checked.error) { draw(); $('#spw').value = pw; $('#result').scrollIntoView({ block: 'center' }); return; } await turnOn(pw); toast('Sync is on. Bringing everything together…'); draw(); await auto(true); checked = await check(); if (location.hash === '#sync') draw(); };
  };
  acts = { now: () => auto(true), check: async (b) => { b.disabled = true; b.textContent = 'Checking…'; checked = await check(); if (location.hash === '#sync') draw(); }, off: async () => { if (await ask('Turn off sync on this device?', 'Everything already here stays here. Changes just stop being shared.', [['y', 'Turn off', 'coral'], ['', 'Keep it on', 'blue']])) { await turnOff(); checked = null; draw(); } } };
  checked = null; draw(); on('sync', () => { if (sync.on) draw(); });
}
// Never while running or writing, so nothing changes under your fingers.
let soon, lastSync = 0;
async function auto(force) {
  clearTimeout(soon); if (!sync.on || /^#(go|write|past|new)/.test(location.hash) || (!force && Date.now() - lastSync < 8000)) return;
  lastSync = Date.now(); const got = await syncNow(), h = location.hash.slice(1) || 'home';
  if (force === true && sync.error) toast(why());
  if (got.length && !document.querySelector('dialog') && (['home', 'diary', 'gallery', 'heatmap'].includes(h) || got.includes('runs/' + h.slice(4)))) show();
}
addEventListener('saved', () => { lastSync = 0; clearTimeout(soon); soon = setTimeout(auto, 1000); });
addEventListener('online', () => { lastSync = 0; auto(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); auto(); } });
// While you're using the app, look for changes from your other devices every 15 seconds. It rests after
// 5 quiet minutes, so a forgotten tab doesn't use up Vercel's free monthly allowance.
let touched = Date.now(); const REST = 3e5;
const look = () => { if (!document.hidden && location.hash !== '#sync') auto(); };
['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach((e) => addEventListener(e, () => { const rested = Date.now() - touched > REST; touched = Date.now(); if (rested) look(); }, { passive: true }));
setInterval(() => { if (Date.now() - touched < REST) look(); }, 15000);

/* ---------- Diary, heatmap, gallery, gear, playlist ---------- */
async function diary() {
  const list = await runs();
  const add = `<a class="p btn addpage" style="--c:${C.petal}" href="#new">${icon('pen')}<span>Write a page</span></a>`;
  app.innerHTML = `<main>${head('DIARY', 1)}${add}${list.length ? `<div class="pages">${list.map((r) => { const f = FEEL[r.feel], n = r.notes.find((x) => x.a)?.a; return `<a class="card leafp" style="--c:${C.petal}" href="#run-${r.id}"><div class="between"><b class="d">${day(r.startedAt)}</b>${r.loved ? heart('coral') : ''}</div><span>${r.page ? esc(r.title || weekday(r.startedAt)) : `${esc(where(r))}, ${km(r.dist)} km`}</span><div class="felt">${f ? berry(f[1], f[2]) : ''}<p>${r.saved ? esc(n || (f ? `Felt ${f[0].toLowerCase()}.` : 'No words for this one.')) : 'This page isn’t written yet. Tap to write it.'}</p></div></a>`; }).join('')}</div>` : empty(heart('coral'), 'Your first page is waiting', 'Write one now, or finish a run and write about it here.')}</main>`;
}
async function heatmap() {
  const list = (await runs()).filter((r) => r.points.length), ar = areas(list), total = list.reduce((a, r) => a + r.dist, 0);
  app.innerHTML = `<main class="heat"><div id="map" class="fullmap"></div>${head('HEATMAP', 4)}<div class="stack float">${round('Zoom in', 'plus', 'mint', 'in')}${round('Zoom out', 'minus', 'mint', 'out')}</div><section class="panel">${list.length ? `<div class="between"><b>${list.length} ${list.length === 1 ? 'run' : 'runs'}, ${km(total)} km</b>${LEGEND}</div><div class="areas">${ar.map((a, i) => `<button class="p chip" style="--c:${C[a.runs.length > 3 ? 'coral' : a.runs.length > 1 ? 'peach' : 'butter']}" data-act="fly" data-i="${i}">${esc(a.name || 'Somewhere new')}, ${a.runs.length}</button>`).join('')}</div>` : '<b>No runs yet</b><p>Every street you run gets coloured in here.</p>'}</section></main>`;
  let m; acts = { in: () => m?.zoomIn(), out: () => m?.zoomOut(), fly: (b) => m?.fitBounds(box(ar[b.dataset.i].runs.flatMap((r) => r.points)), { padding: { top: 110, bottom: 190, left: 40, right: 40 }, maxZoom: 15.5, pitch: 55 }) };
  m = await makeMap($('#map'), { points: (ar[0]?.runs || []).flatMap((r) => r.points), pad: { top: 110, bottom: 190, left: 40, right: 40 }, maxZoom: 15.5, zoom: 10 });
  if (m) setHeat(m, list);
}
const box = (p) => p.reduce((b, q) => [[Math.min(b[0][0], q[0]), Math.min(b[0][1], q[1])], [Math.max(b[1][0], q[0]), Math.max(b[1][1], q[1])]], [[180, 90], [-180, -90]]);

async function shrink(file) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u;
  try { await i.decode(); const k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('photo')), 'image/jpeg', .82)); } finally { URL.revokeObjectURL(u); }
}
async function addPhotos(files, tags) { let n = 0; for (const f of files) try { await db.put('photos', { id: db.uid('p'), runId: null, gearId: null, t: Date.now(), blob: await shrink(f), ...tags }); n++; } catch { toast('One photo couldn’t be added.'); } return n; }
const picker = (label) => `<label class="p add" style="--c:${C.orchid}"><input type="file" accept="image/*" multiple>${icon('camera')}<span>${label}</span></label>`;
async function photos(el, test, tags) {
  const list = (await db.all('photos')).filter(test).sort((a, b) => b.t - a.t); if (!el.isConnected) return list;
  el.innerHTML = picker('Add photos') + list.map((p) => `<button class="thumb" type="button" aria-label="Open photo from ${day(p.t)}"><img src="${src(p)}" alt="Running moment from ${day(p.t)}" loading="lazy"></button>`).join('');
  const again = () => photos(el, test, tags);
  $('input', el).onchange = async (e) => { e.stopPropagation(); await addPhotos([...e.target.files], tags); again(); };
  el.querySelectorAll('.thumb').forEach((b, i) => { b.onclick = () => lightbox(list[i], again); }); return list;
}
function lightbox(p, after) {
  const d = document.createElement('dialog'); d.className = 'light'; d.innerHTML = `<img src="${src(p)}" alt="Running moment from ${day(p.t)}"><form method="dialog" class="row">${p.runId && !location.hash.includes(p.runId) ? `<button class="p btn small" style="--c:${C.petal}" value="run"><span>See the run</span></button>` : ''}<button class="p btn small" style="--c:${C.coral}" value="bin"><span>Delete</span></button><button class="p btn small" style="--c:${C.blue}" value="" autofocus><span>Close</span></button></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener('close', async () => { const v = d.returnValue; d.remove(); if (v === 'run') location.hash = 'run-' + p.runId; if (v === 'bin' && await ask('Delete this photo?', 'It will be gone for good.', [['y', 'Delete photo', 'coral'], ['', 'Keep it', 'blue']])) { await db.del('photos', p.id); after ? after() : show(); } });
}
async function gallery() { app.innerHTML = `<main>${head('GALLERY', 6)}<div class="thumbs grid" id="pics"></div><p class="hint" id="none" hidden>Photos you add here or to a diary page all end up in this gallery.</p></main>`; const l = await photos($('#pics'), (p) => !p.gearId, {}); $('#none').hidden = !!l.length; }
async function gear() {
  const list = (await db.all('gear')).sort((a, b) => b.t - a.t), all = await runs(), pics = await db.all('photos');
  app.innerHTML = `<main>${head('GEAR', 5)}<form id="addg" class="inline"><label class="sr" for="gname">Name of the item</label><input id="gname" maxlength="60" autocomplete="off" placeholder="Shoes, cap, favourite shirt"><button class="p btn small" style="--c:${C.cocoa}"><span>Add</span></button></form>
  ${list.length ? `<div class="gears">${list.map((g) => { const p = pics.filter((x) => x.gearId === g.id).sort((a, b) => b.t - a.t)[0], used = all.filter((r) => r.gear.includes(g.id)); return `<article class="card" style="--c:${C.cocoa}"><label class="gpic"><input type="file" accept="image/*" data-g="${g.id}" aria-label="Photo of ${esc(g.name)}">${p ? `<img src="${src(p)}" alt="${esc(g.name)}">` : `${shoe()}<span>Add photo</span>`}</label><b>${esc(g.name)}</b><div class="between"><span>${km(used.reduce((a, r) => a + r.dist, 0))} km</span><button class="bare" data-act="bin" data-id="${g.id}" aria-label="Delete ${esc(g.name)}">${icon('bin')}</button></div></article>`; }).join('')}</div>` : empty(shoe(), 'Nothing here yet', 'Add your shoes and tick them on each diary page. Their distance adds up here.')}</main>`;
  $('#addg').onsubmit = async (e) => { e.preventDefault(); const v = $('#gname').value.trim(); if (v) { await db.put('gear', { id: db.uid('g'), name: v, t: Date.now() }); show(); } };
  app.querySelectorAll('[data-g]').forEach((i) => { i.onchange = async () => { if (!i.files[0]) return; const old = pics.filter((p) => p.gearId === i.dataset.g); if (await addPhotos([i.files[0]], { gearId: i.dataset.g })) for (const p of old) await db.del('photos', p.id); show(); }; });
  acts = { bin: async (b) => { if (await ask('Delete this item?', 'Its photo goes too. Your runs stay as they are.', [['y', 'Delete item', 'coral'], ['', 'Keep it', 'blue']])) { for (const p of pics) if (p.gearId === b.dataset.id) await db.del('photos', p.id); await db.del('gear', b.dataset.id); show(); } } };
}
async function playlist() {
  await loadSongs(); const links = (await db.all('links')).sort((a, b) => b.t - a.t);
  app.innerHTML = `<main>${head('PLAYLIST', 3)}<div class="tunes"><section class="p player" style="--c:${C.blue};--d:7px"><div class="screen">${berry('great', 'coral')}</div><b id="title"></b><input id="seek" type="range" min="0" max="1000" value="0" aria-label="Position in song"><div class="keys"><button class="bare" data-act="list" aria-label="Song list">${icon('list')}</button><button class="bare" data-act="prev" aria-label="Previous song">${icon('prev')}</button><button class="p round playb" style="--c:${C.butter};--d:4px" data-act="play" id="playb"></button><button class="bare" data-act="next" aria-label="Next song">${icon('next')}</button><button class="bare" data-act="loop" id="loop" aria-label="Repeat all">${icon('loop')}</button></div></section>
  <section class="lists"><h2 id="songs">Songs on this phone</h2><div id="rows"></div><label class="p btn" style="--c:${C.butter}"><input type="file" accept="audio/*" multiple id="addsong">${icon('plus')}<span>Add songs</span></label>
  <h2>Playlists elsewhere</h2><div class="rows">${links.map((l) => `<div><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.name)}</a><button class="bare" data-act="unlink" data-id="${l.id}" aria-label="Remove ${esc(l.name)}">${icon('bin')}</button></div>`).join('')}</div><form id="addl" class="links"><label for="lname">Name</label><input id="lname" maxlength="80" autocomplete="off" placeholder="Saturday long run"><label for="lurl">Link from Spotify, Apple Music or YouTube</label><input id="lurl" type="url" inputmode="url" autocomplete="off" placeholder="https://"><button class="p btn small" style="--c:${C.petal}"><span>Save playlist</span></button></form><p class="hint">Start these before your run, then come back here. Tracking pauses while another app is open.</p></section></div></main>`;
  let drag = false; const rows = () => { $('#rows').innerHTML = `<div class="rows">${player.songs.map((s, i) => `<div class="${i === player.at ? 'cur' : ''}"><button class="text" data-act="pick" data-i="${i}">${esc(s.name)}</button><button class="bare" data-act="drop" data-id="${s.id}" aria-label="Remove ${esc(s.name)}">${icon('bin')}</button></div>`).join('')}</div>`; };
  let state = ''; const paint = () => { const k = [player.on, player.at, player.songs.length, player.loop].join(); if (!drag) $('#seek').value = player.part * 1000; $('#seek').style.setProperty('--v', player.part * 100 + '%'); if (k === state) return; state = k; $('#title').textContent = player.song?.name || 'Add a song to begin'; $('#playb').innerHTML = icon(player.on ? 'pause' : 'play'); $('#playb').setAttribute('aria-label', player.on ? 'Pause' : 'Play'); $('#loop').setAttribute('aria-pressed', player.loop); rows(); };
  on('music', paint); $('#seek').oninput = (e) => { drag = true; e.target.style.setProperty('--v', e.target.value / 10 + '%'); }; $('#seek').onchange = (e) => { drag = false; seek(e.target.value / 1000); };
  $('#addsong').onchange = async (e) => { try { let t = Date.now(); for (const f of e.target.files) await db.put('tracks', { id: db.uid('t'), name: f.name.replace(/\.[^.]+$/, ''), blob: f, t: t++ }); } catch { toast('There isn’t enough space on this phone for that song.'); } state = ''; await loadSongs(); e.target.value = ''; };
  $('#addl').onsubmit = async (e) => { e.preventDefault(); let u; try { u = new URL($('#lurl').value.trim()); } catch { } if (u?.protocol !== 'https:') return toast('Paste the full link, starting with https://'); await db.put('links', { id: db.uid('l'), name: $('#lname').value.trim() || u.hostname, url: u.href, t: Date.now() }); show(); };
  acts = { play: toggle, prev: () => step(-1), next: () => step(1), loop: () => { player.loop = !player.loop; paint(); }, list: () => $('#songs').scrollIntoView({ block: 'start' }), pick: (b) => pick(+b.dataset.i), drop: async (b) => { await db.del('tracks', b.dataset.id); state = ''; await loadSongs(); }, unlink: async (b) => { await db.del('links', b.dataset.id); show(); } };
  paint();
}
const empty = (art, t, s) => `<div class="nothing">${art}<h2>${t}</h2><p>${s}</p><a class="p btn" style="--c:${C.blue}" href="#go">${icon('play')}<span>Start run</span></a></div>`;
const missing = () => { app.innerHTML = `<main>${head('OOPS', 2)}${empty(berry('tired', 'peach'), 'This page isn’t in your journal', 'It may have been deleted.')}</main>`; };

/* ---------- Router ---------- */
const views = { home, go, diary, heatmap, gallery, gear, playlist, past: () => past(), sync: syncing, new: () => write() };
async function show() {
  const n = ++visit; leave.forEach((f) => f()); leave = []; acts = {}; closeMaps();
  const h = location.hash.slice(1) || 'home', m = h.match(/^(run|write|past)-([a-z0-9]+)$/i);
  try { await (m ? ({ run: page, write, past })[m[1]](m[2]) : (views[h] || home)()); if (n === visit) scrollTo(0, 0); auto(); } catch (e) { console.error(e); if (n === visit) app.innerHTML = `<main>${head('OOPS', 2)}<div class="nothing">${berry('ouch', 'coral')}<h2>This screen couldn’t open</h2><p>Your browser may be blocking storage. Private browsing does this. Open the app in a normal tab.</p></div></main>`; }
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && acts[b.dataset.act]) acts[b.dataset.act](b); });
addEventListener('hashchange', show);
Promise.all([restore().catch(() => false), loadSync().catch(() => {})]).then(([r]) => { if (r) { history.replaceState(null, '', '#go'); } show(); loadSongs().catch(() => {}); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
