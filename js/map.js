// 3D maps: MapLibre (open source) with OpenFreeMap tiles (OpenStreetMap data, no key needed).
import { C, INK, WHITE, ROUTE, berry, toast } from './ui.js';
import { lines, bounds, metres, BREAK } from './geo.js';
const TILES = 'https://tiles.openfreemap.org';

let lib;
function load() {
  return lib ||= new Promise((ok, no) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vendor/maplibre-gl.css' });
    const js = Object.assign(document.createElement('script'), { src: 'vendor/maplibre-gl.js', onload: () => ok(window.maplibregl), onerror: () => { lib = null; no(new Error('map library')); } });
    document.head.append(css, js);
  });
}
const fc = (features = []) => ({ type: 'FeatureCollection', features });
const line = (coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });
const LC = { 'line-cap': 'round', 'line-join': 'round' };
const wide = (a, b) => ['interpolate', ['linear'], ['zoom'], 11, a, 17, b];

function style() {
  const geo = { type: 'geojson', data: fc() }, t = (id, type, layer, paint, more = {}) => ({ id, type, source: 'osm', 'source-layer': layer, paint, ...more });
  const tall = ['coalesce', ['get', 'render_height'], 6];
  const squash = (h) => ['*', .6, h]; // shorter blocks, so streets and routes stay in view
  const label = (id, classes, min, size, font) => t(id, 'symbol', 'place', { 'text-color': INK, 'text-halo-color': WHITE, 'text-halo-width': 1.8 }, { minzoom: min, filter: ['in', ['get', 'class'], ['literal', classes]], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']], 'text-font': [font], 'text-size': size, 'text-max-width': 7 } });
  return {
    version: 8, glyphs: TILES + '/fonts/{fontstack}/{range}.pbf',
    sources: { osm: { type: 'vector', url: TILES + '/planet' }, route: geo, trail: geo, heat: geo, spots: geo },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': WHITE } },
      t('green', 'fill', 'landcover', { 'fill-color': C.leaf, 'fill-opacity': .75 }, { filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'farmland', 'wetland']]] }),
      t('park', 'fill', 'park', { 'fill-color': C.leaf, 'fill-opacity': .5 }),
      t('water', 'fill', 'water', { 'fill-color': C.mint }),
      t('shore', 'line', 'water', { 'line-color': INK, 'line-width': wide(.6, 1.6) }),
      t('stream', 'line', 'waterway', { 'line-color': C.mint, 'line-width': wide(1, 4) }),
      t('road-edge', 'line', 'transportation', { 'line-color': '#B9B196', 'line-width': wide(1.6, 13) }, { minzoom: 11, layout: LC, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]] }),
      t('road', 'line', 'transportation', { 'line-color': '#FFF6C9', 'line-width': wide(.8, 10.5) }, { minzoom: 11, layout: LC, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]] }),
      t('path', 'line', 'transportation', { 'line-color': '#B9B196', 'line-width': 1.6, 'line-dasharray': [1, 2] }, { minzoom: 14, layout: LC, filter: ['==', ['get', 'class'], 'path'] }),
      t('plot', 'line', 'building', { 'line-color': INK, 'line-width': wide(.4, 1.6) }, { minzoom: 13 }),
      t('blocks', 'fill-extrusion', 'building', {
        'fill-extrusion-color': ['match', ['%', ['floor', ['+', ['*', tall, 3], ['%', ['coalesce', ['id'], 0], 97]]], 6], 0, C.petal, 1, C.peach, 2, C.butter, 3, C.blue, 4, '#DDBB98', '#F6DDBD'],
        'fill-extrusion-height': squash(tall), 'fill-extrusion-base': squash(['coalesce', ['get', 'render_min_height'], 0]), 'fill-extrusion-opacity': .88,
      }, { minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true] }),
      { id: 'route-edge', type: 'line', source: 'route', layout: LC, paint: { 'line-color': INK, 'line-width': wide(6, 11) } },
      { id: 'route', type: 'line', source: 'route', layout: LC, paint: { 'line-color': ['coalesce', ['get', 'c'], ROUTE], 'line-width': wide(3, 6.5) } },
      { id: 'trail-edge', type: 'line', source: 'trail', layout: LC, paint: { 'line-color': INK, 'line-width': wide(6, 11) } },
      { id: 'trail', type: 'line', source: 'trail', layout: LC, paint: { 'line-color': ROUTE, 'line-width': wide(3, 6.5) } },
      { id: 'heat-edge', type: 'line', source: 'heat', minzoom: 11.5, layout: LC, paint: { 'line-color': INK, 'line-width': wide(5, 10) } },
      { id: 'heat', type: 'line', source: 'heat', minzoom: 11.5, layout: { ...LC, 'line-sort-key': ['get', 'n'] }, paint: { 'line-color': ['match', ['get', 'n'], 1, C.butter, 2, C.peach, C.coral], 'line-width': wide(2.6, 6) } },
      { id: 'spots', type: 'circle', source: 'spots', maxzoom: 11.5, paint: { 'circle-color': ['step', ['get', 'n'], C.butter, 2, C.peach, 4, C.coral], 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 1, 7, 20, 18], 'circle-stroke-color': INK, 'circle-stroke-width': 2 } },
      label('hood', ['suburb', 'quarter', 'neighbourhood', 'village', 'hamlet'], 12, 13, 'Noto Sans Regular'),
      label('town', ['city', 'town'], 5, 15, 'Noto Sans Bold'),
    ],
  };
}

const live = new Set();
export function closeMaps() { live.forEach((m) => m.remove()); live.clear(); }

// Returns null if maps can't run here; every screen still works without one.
export async function makeMap(el, { points, center, zoom = 15.5, pitch = 55, still = false, pad = 40, maxZoom = 16 } = {}) {
  try {
    const gl = await load(); if (!el.isConnected) return null;
    const view = points?.length ? { bounds: bounds(points), fitBoundsOptions: { padding: pad, maxZoom, pitch, bearing: pitch ? -20 : 0 } } : { center: center || [114.17, 22.32], zoom };
    const map = new gl.Map({ container: el, style: style(), ...view, pitch, bearing: pitch ? -20 : 0, interactive: !still, attributionControl: false, maxPitch: 70, canvasContextAttributes: { antialias: true } });
    map.addControl(new gl.AttributionControl({ compact: true, customAttribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; OpenMapTiles, data from OpenStreetMap' }));
    live.add(map);
    let warned = false;
    map.on('error', (e) => { console.warn(e.error?.message); if (!warned && !navigator.onLine) { warned = true; toast('No signal, so the map is blank. Your route is still being drawn.'); } });
    await new Promise((ok) => map.isStyleLoaded() ? ok() : map.once('style.load', ok));
    if (!live.has(map)) return null;
    if (still) map.moveLayer('spots'); // on the small map, runs matter more than names
    el.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    el.querySelector('details')?.removeAttribute('open');
    return map;
  } catch (e) { console.warn(e); el.classList.add('nomap'); el.textContent = 'The map can’t load right now.'; return null; }
}
export const marker = (map, at, mood = 'great') => { const el = document.createElement('div'); el.className = 'runner'; el.innerHTML = berry(mood); return new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(at).addTo(map); };
export const dot = (map, at) => { const el = document.createElement('div'); el.className = 'startdot'; return new window.maplibregl.Marker({ element: el }).setLngLat(at).addTo(map); };
export const setRoute = (map, points) => map.getSource('route').setData(fc(lines(points).map((l) => line(l))));

const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const SLOW = '#8FD0F0', MID = C.butter, FAST = '#E0524E';
export const speedRamp = `linear-gradient(90deg,${SLOW},${MID},${FAST})`;
// Colours the route by speed, between this run's own slow and fast ends.
export function speedRange(points) {
  const v = points.map((p) => p[3]).filter((x) => x > .3).sort((a, b) => a - b);
  return v.length < 8 ? null : [v[Math.floor(v.length * .05)], v[Math.floor(v.length * .95)]];
}
export function setSpeedRoute(map, points) {
  const r = speedRange(points); if (!r) return setRoute(map, points);
  const out = []; let cur, key;
  for (let i = 1; i < points.length; i++) {
    if (points[i][4] === BREAK) { cur = null; continue; }
    const k = Math.round(Math.min(1, Math.max(0, (points[i][3] - r[0]) / (r[1] - r[0] || 1))) * 8) / 8;
    if (!cur || k !== key) { cur = line([points[i - 1].slice(0, 2)], { c: k < .5 ? mix(SLOW, MID, k * 2) : mix(MID, FAST, k * 2 - 1) }); out.push(cur); key = k; }
    cur.geometry.coordinates.push(points[i].slice(0, 2));
  }
  map.getSource('route').setData(fc(out));
}

// Replays the run on fast-forward in about 14 seconds, keeping its real pacing: faster where you ran faster.
export function replay(map, points, mk, onStep, done) {
  const total = points.at(-1)[2] || 1, ms = 14000, from = performance.now(); let raf, stop = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fade = (v) => ['route', 'route-edge'].forEach((l) => map.setPaintProperty(l, 'line-opacity', v)); fade(.3);
  if (!calm) map.easeTo({ center: points[0].slice(0, 2), zoom: Math.max(map.getZoom(), 15.3), pitch: 60, duration: 700 });
  const end = () => { stop = true; cancelAnimationFrame(raf); if (live.has(map)) { fade(1); map.getSource('trail').setData(fc()); mk.setLngLat(points.at(-1).slice(0, 2)); map.fitBounds(bounds(points), { padding: 46, maxZoom: 16, pitch: 55, bearing: -20, duration: calm ? 0 : 900 }); } done(); };
  let i = 1, last = 0;
  const step = (now) => {
    if (stop || !live.has(map)) return;
    const t = Math.min(1, Math.max(0, now - from - 700) / ms) * total;
    while (i < points.length - 1 && points[i][2] < t) i++;
    const a = points[i - 1], b = points[i], k = Math.min(1, Math.max(0, (t - a[2]) / (b[2] - a[2] || 1))), at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    mk.setLngLat(at);
    if (now - last > 60) { last = now; map.getSource('trail').setData(fc([...lines(points.slice(0, i)), [a.slice(0, 2), at]].filter((l) => l.length > 1).map((l) => line(l)))); onStep(a[5] + (b[5] - a[5]) * k, b[3]); }
    if (!calm && now - from > 700) map.jumpTo({ center: at, bearing: map.getBearing() + .05 });
    if (t >= total) return end();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return end;
}

// How many different runs passed each ~30 m square (and its neighbours): once, a few, often.
export function setHeat(map, runs) {
  const S = 3600, seen = new Map(), key = (x, y) => x + ',' + y, cell = (p) => [Math.round(p[0] * S), Math.round(p[1] * S)];
  for (const r of runs) for (const p of r.points) { const k = key(...cell(p)); (seen.get(k) || seen.set(k, new Set()).get(k)).add(r.id); }
  const level = (p) => { const [x, y] = cell(p), s = new Set(); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) seen.get(key(x + i, y + j))?.forEach((v) => s.add(v)); return s.size < 2 ? 1 : s.size < 4 ? 2 : 3; };
  const out = [];
  for (const r of runs) { let cur, n; r.points.forEach((p, i) => { if (!i || p[4] === BREAK) { cur = null; return; } const l = level(p); if (!cur || l !== n) { cur = line([r.points[i - 1].slice(0, 2)], { n: l }); out.push(cur); n = l; } cur.geometry.coordinates.push(p.slice(0, 2)); }); }
  map.getSource('heat').setData(fc(out));
  map.getSource('spots').setData(fc(areas(runs).map((a) => ({ type: 'Feature', properties: { n: a.runs.length }, geometry: { type: 'Point', coordinates: a.at } }))));
}
// Groups runs that start within 2.5 km of each other.
export function areas(runs) {
  const out = [];
  for (const r of runs) { if (!r.points.length) continue; const at = r.points[0].slice(0, 2); let a = out.find((x) => metres(x.at, at) < 2500); if (!a) out.push(a = { at, runs: [], name: '' }); a.runs.push(r); a.name ||= r.place; }
  return out.sort((a, b) => b.runs.length - a.runs.length);
}
// Name of the neighbourhood nearest the start, read from the map tiles already loaded.
export function nearestPlace(map, at) {
  let best = '', bd = 4000;
  for (const f of map.querySourceFeatures('osm', { sourceLayer: 'place' })) {
    if (f.geometry.type !== 'Point' || !['suburb', 'quarter', 'neighbourhood', 'village', 'town', 'hamlet', 'city'].includes(f.properties.class)) continue;
    const d = metres(f.geometry.coordinates, at) * (f.properties.class === 'city' ? 3 : 1);
    if (d < bd) { bd = d; best = f.properties['name:en'] || f.properties.name_en || f.properties.name || ''; }
  }
  return best.slice(0, 60);
}
