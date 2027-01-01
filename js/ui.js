// Drawing helpers for the "slipped colour" look, plus small DOM utilities.
export const INK = '#141414', PAPER = '#FFFCE6', WHITE = '#FFFEF6', ROUTE = '#5B6BE8';
export const C = { blue: '#AEB8F5', butter: '#F2E794', leaf: '#CDF0B0', petal: '#EBBFC0', peach: '#F3C69C', mint: '#A9DCD2', orchid: '#E09BEF', cocoa: '#C79E76', coral: '#E58481' };
const ORDER = ['leaf', 'petal', 'peach', 'blue', 'butter', 'cocoa', 'orchid', 'mint', 'coral'];
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Cut-out letters. `only` paints every letter one colour and keeps them level, for numbers.
export function letters(text, { tag = 'h1', only = '', shift = 0, cls = '' } = {}) {
  const size = [1, .9, 1.1, 1, 1.16, .92], turn = [-3, 2, -2, 3, -1, 2];
  const words = text.split(' '); let i = shift;
  const html = words.map((w) => `<span class="w">${[...w].map((ch) => { const k = i++; return `<i style="--c:${C[only || ORDER[k % 9]]}${only ? '' : `;font-size:${size[(k * 5) % 6]}em;transform:rotate(${turn[(k * 7) % 6]}deg)`}">${esc(ch)}</i>`; }).join('')}</span>`).join('');
  return `<${tag} class="cut ${cls}"><span class="sr">${esc(text)}</span><span aria-hidden="true">${html}</span></${tag}>`;
}

const svg = (vb, body, label) => `<svg viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;
const off = (d, c, dx = 4, dy = 2) => `<path d="${d}" transform="translate(${dx} ${dy})" fill="${C[c]}" stroke="none"/><path d="${d}"/>`;
const BODY = 'M32 20C16 18 6 28 7 41C8 54 19 60 32 60C46 60 57 53 57 40C57 27 47 18 32 20Z';
const MOUTH = { great: 'M23 44C26 51 38 51 41 44Z', good: 'M25 45C29 49 35 49 39 45', ok: 'M26 47H38', tired: 'M25 48C28 45 30 50 33 47S37 46 39 48', ouch: 'M25 50C29 44 35 44 39 50' };
export function berry(mood = 'good', c = 'blue') {
  const eyes = mood === 'ouch' ? '<path d="M20 35l5 3l-5 3M44 35l-5 3l5 3"/>' : `<circle cx="23" cy="38" r="2" fill="${INK}"/><circle cx="41" cy="38" r="2" fill="${INK}"/>`;
  return svg('0 0 64 64', `<path d="${BODY}" fill="${WHITE}" stroke="none"/><path d="M32 20C30 12 32 8 35 4"/>${off('M34 13C40 3 50 4 54 7C51 15 42 18 34 13Z', 'leaf', 3, 1)}${off(BODY, c)}${eyes}<path d="${MOUTH[mood]}" ${mood === 'great' ? `fill="${INK}"` : ''}/>`);
}
export const FEEL = [['Floaty', 'great', 'leaf'], ['Good', 'good', 'mint'], ['Okay', 'ok', 'butter'], ['Tough', 'tired', 'peach'], ['Painful', 'ouch', 'coral']];
export const heart = (c = 'petal', full = true) => svg('0 0 24 24', (full ? off('M12 21C4 15 2 11 3 7C4 3 9 3 12 7C15 3 20 3 21 7C22 11 20 15 12 21Z', c, 1.5, .8) : '<path d="M12 21C4 15 2 11 3 7C4 3 9 3 12 7C15 3 20 3 21 7C22 11 20 15 12 21Z"/>')).replace('<svg', '<svg class="heart"');
export const flower = () => svg('0 0 64 96', `<path d="M33 38C36 60 34 76 26 92" stroke-width="7"/><path d="M33 38C36 60 34 76 26 92" stroke="${C.leaf}" stroke-width="3"/>${off('M33 70C42 58 52 60 56 64C50 74 40 76 33 70Z', 'leaf', 2, 1)}${Array.from({ length: 10 }, (_, i) => `<ellipse cx="32" cy="13" rx="6.5" ry="11" transform="rotate(${i * 36} 32 29)" fill="${C.butter}"/>`).join('')}<circle cx="32" cy="29" r="9" fill="${C.cocoa}"/>`);
export const shoe = () => svg('0 0 80 56', off('M6 10C14 16 20 14 24 6L46 24C56 28 70 28 72 38V42H6Z', 'blue', 5, 2) + off('M4 42H74C75 48 72 51 66 51H10C5 51 3 47 4 42Z', 'butter', 3, 1) + '<path d="M31 18l6-5M37 23l6-5M43 28l6-5M16 51v-4M28 51v-4M40 51v-4M52 51v-4"/>');
export const snaps = () => svg('0 0 56 52', `<rect x="3" y="6" width="36" height="36" rx="4" fill="${WHITE}" transform="rotate(-7 20 24)"/><g transform="rotate(5 34 28)"><rect x="16" y="10" width="36" height="38" rx="4" fill="${WHITE}"/><path d="M20 38l9-10l7 7l5-5l7 9"/></g>`);

const I = { play: ['M8 5L19 12L8 19Z', 1], pause: ['M7 5H10V19H7ZM14 5H17V19H14Z', 1], finish: ['M6 21V4M6 5C10 2 14 8 19 5V14C14 17 10 11 6 14'], next: ['M5 5L15 12L5 19ZM18 5V19', 1], prev: ['M19 5L9 12L19 19ZM6 5V19', 1], loop: ['M5 11C5 7 8 6 11 6H18M15 3L18 6L15 9M19 13C19 17 16 18 13 18H6M9 15L6 18L9 21'], list: ['M5 6H19M5 12H19M5 18H13'], plus: ['M12 5V19M5 12H19'], minus: ['M5 12H19'], camera: ['M4 8H8L10 5H14L16 8H20V19H4ZM12 10A3.4 3.4 0 1 0 12 16.8A3.4 3.4 0 1 0 12 10'], lock: ['M6 11H18V20H6ZM8 11V8C8 3 16 3 16 8V11'], back: ['M15 5L8 12L15 19'], fwd: ['M9 5L16 12L9 19'], here: ['M12 4V8M12 16V20M4 12H8M16 12H20M12 9.5A2.5 2.5 0 1 0 12 14.5A2.5 2.5 0 1 0 12 9.5'], bin: ['M5 7H19M9 7V4H15V7M7 7L8 20H16L17 7'], pen: ['M5 19L6 15L16 5L19 8L9 18Z'] };
export const icon = (n) => svg('0 0 24 24', `<path d="${I[n][0]}" ${I[n][1] ? `fill="${INK}"` : ''}/>`);
export const round = (label, i, c, act, more = '') => `<button class="p round" style="--c:${C[c]};--d:4px" aria-label="${label}" data-act="${act}" ${more}>${icon(i)}</button>`;
export const button = (label, c, act, i = '', more = '') => `<button class="p btn" style="--c:${C[c]}" data-act="${act}" ${more}>${i ? icon(i) : ''}<span>${label}</span></button>`;
export const head = (title, shift = 0, right = '') => `<header class="head"><a class="p round" style="--c:${C.butter};--d:4px" href="#home" aria-label="Back to journal">${icon('back')}</a>${letters(title, { shift })}<span class="push">${right}</span></header>`;

export const day = (t) => { const d = new Date(t), z = (n) => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const shortDay = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };
export const weekday = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });

// In-page dialog. Resolves with the value of the button pressed, or '' if dismissed.
export function ask(title, text, choices) {
  const d = document.createElement('dialog'); d.className = 'ask';
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row">${choices.map(([v, l, c]) => `<button class="p btn" style="--c:${C[c]}" value="${v}"><span>${l}</span></button>`).join('')}</div></form>`;
  document.body.append(d); d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => { d.remove(); ok(d.returnValue); }));
}
let toastT;
export function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 4200); }
