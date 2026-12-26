'use strict';
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const S = Object.assign({ lang: 0, unit: 'ha', cuN: 'កុង', cuM: 1000, rate: '', cur: 'KHR', cutter: 0, driver: '', dphone: '', layer: 0, gkey: '', fold: false, lastBk: 0, cloud: null, rev: 0, view: null }, ls.get('settings', {}));
const saveS = () => ls.set('settings', S);
const t = k => T[k][S.lang];
const I = { // icons
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15', fields: 'M4 5h16v14H4zM4 12h16M12 5v14', money: 'M3 6h18v12H3zM12 9a3 3 0 100 6 3 3 0 000-6z', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  loc: 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 2v3M12 19v3M2 12h3M19 12h3', lay: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', up: 'M6 15l6-6 6 6', dn: 'M6 9l6 6 6-6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18',
  pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 8v4M10 10h4', rec: 'M12 7a5 5 0 100 10 5 5 0 000-10z', stop: 'M7 7h10v10H7z', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', ok: 'M5 12l5 5L20 7', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', dl: 'M12 4v11M7 11l5 5 5-5M4 20h16', in: 'M12 16V4M7 9l5-5 5 5M4 20h16', edit: 'M4 20l4-1L20 7l-3-3L5 16z', del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

/* ---------- data: every field and harvest is one record in IndexedDB ---------- */
const recs = new Map(); let db;
const openDb = () => new Promise((ok, no) => { const r = indexedDB.open('voas-srae', 1); r.onupgradeneeded = () => r.result.createObjectStore('r', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (mode, f) => new Promise((ok, no) => { const x = db.transaction('r', mode), q = f(x.objectStore('r')); x.oncomplete = () => ok(q && q.result); x.onerror = x.onabort = () => no(x.error); });
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
async function put(list) {
  try { await tx('readwrite', s => { list.forEach(r => s.put(r)); }); } catch (e) { toast(t('failS')); throw e; }
  list.forEach(r => recs.set(r.id, r)); drawFields(); nav();
}
const touch = r => ({ ...r, updated: Math.max(Date.now(), (r.updated || 0) + 1), dirty: 1 });
const live = k => [...recs.values()].filter(r => r.type === k && !r.deleted);
const fields = () => live('field'), jobsOf = id => live('job').filter(j => j.fieldId === id).sort((a, b) => a.date < b.date ? 1 : -1);
const jobs = () => live('job').filter(j => recs.get(j.fieldId) && !recs.get(j.fieldId).deleted).sort((a, b) => a.date < b.date ? 1 : -1);
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '').replace(/[០-៩]/g, d => d.charCodeAt(0) - 6112)); return isFinite(n) && n > 0 ? n : 0; };
const str = (v, n = 200) => String(v ?? '').slice(0, n);
// Anything that comes from a file or the cloud is checked before it is stored.
function clean(r) {
  if (!r || !/^[\w-]{1,60}$/.test(r.id) || !(r.updated > 0)) return null;
  const o = { id: r.id, type: r.type, updated: +r.updated, deleted: r.deleted ? 1 : 0 };
  if (r.type === 'field') {
    const p = Array.isArray(r.pts) ? r.pts.map(q => [+q[0], +q[1]]).filter(q => Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180) : [];
    return p.length < 3 ? null : { ...o, name: str(r.name), place: str(r.place), phone: str(r.phone, 40), pts: p, cutter: num(r.cutter) };
  }
  if (r.type === 'job' && /^[\w-]{1,60}$/.test(r.fieldId)) return { ...o, fieldId: r.fieldId, date: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : today(), m2: num(r.m2), uN: str(r.uN, 30), uM: num(r.uM) || 1e4, rate: num(r.rate), cur: r.cur === 'USD' ? 'USD' : 'KHR', total: num(r.total), paid: num(r.paid) };
  return null;
}
async function merge(list, dirty) {
  const out = []; for (const x of list) { const r = clean(x), o = r && recs.get(r.id); if (r && (!o || r.updated > o.updated)) out.push(dirty ? { ...r, dirty: 1 } : r); }
  if (out.length) await put(out); return out;
}

/* ---------- numbers ---------- */
const UM = { ha: 1e4, are: 100, m2: 1, rai: 1600 };
const uM = u => UM[u] || num(S.cuM) || 1000, uN = u => UM[u] ? t(u) : S.cuN || '?';
const nf = (v, d) => Number(v).toLocaleString('en-US', { maximumFractionDigits: d });
const inU = (m2, M) => nf(m2 / M, M >= 1000 ? 4 : M >= 100 ? 2 : 0);
const fA = m2 => inU(m2, uM(S.unit)) + ' ' + uN(S.unit);
const cash = (v, c) => c === 'USD' ? '$' + nf(v, 2) : nf(v, 0) + ' ៛';
const round = (v, c) => c === 'USD' ? Math.round(v * 100) / 100 : Math.round(v / 100) * 100;
const pad = n => String(n).padStart(2, '0'), today = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fD = s => s.split('-').reverse().join('/');
const owes = j => Math.max(0, j.total - j.paid), fArea = f => Geo.cutArea(f.pts, f.cutter);
const nm = f => f.name || t('noName');
const sums = (list, f) => { const o = { KHR: 0, USD: 0 }; list.forEach(j => o[j.cur] += f(j)); return Object.keys(o).filter(c => o[c]).map(c => cash(o[c], c)).join('<br>') || '0'; };

/* ---------- map ---------- */
const map = L.map('map', { zoomControl: false, maxZoom: 22, minZoom: 5, zoomSnap: 0, scrollWheelZoom: false, renderer: L.svg({ padding: .6 }), attributionControl: true }).setView(S.view ? S.view.slice(0, 2) : [12.3, 104.9], S.view ? S.view[2] : 7);
map.attributionControl.setPrefix(false);
// Each tile is a small canvas. It is filled at once from a wider picture already in memory, then sharpened when its own arrives,
// so zooming never shows empty squares. Where the countryside has no closer photo, the wider one simply stays.
const pics = new Map(), missing = new Set();
const pic = u => { const m = pics.get(u); if (m) { pics.delete(u); pics.set(u, m); } return m; };
const Tiles = L.GridLayer.extend({
  createTile(c, done) {
    const el = L.DomUtil.create('canvas', 'tl'), g = el.getContext('2d'), n = 2 ** c.z, X = ((c.x % n) + n) % n; el.width = el.height = 256;
    const url = up => this.options.url(c.z - up, Math.floor(X / 2 ** up), Math.floor(c.y / 2 ** up));
    const draw = (im, up) => { const k = 2 ** up, w = 256 / k; g.drawImage(im, (X % k) * w, (c.y % k) * w, w, w, 0, 0, 256, 256); };
    let told = false; const tell = () => { if (!told) { told = true; done(null, el); } };
    const from = Math.max(0, c.z - this.options.top);
    let up = from; while (up < from + 7 && up < c.z && !pic(url(up))) up++;
    const have = pic(url(up)); if (have) { draw(have, up); requestAnimationFrame(tell); if (up === from) return el; }
    const stop = have ? up : Math.min(c.z, from + 5);
    const load = k => {
      if (k > stop || (have && k === stop)) return tell(); const u = url(k); if (missing.has(u)) return load(k + 1);
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u;
      im.decode().then(() => { pics.set(u, im); if (pics.size > 400) pics.delete(pics.keys().next().value); draw(im, k); tell(); }, () => { if (navigator.onLine !== false) missing.add(u); load(k + 1); });
    }; load(from); return el;
  }
});
const layers = [new Tiles({ top: 19, maxZoom: 22, updateWhenZooming: false, keepBuffer: 3, attribution: 'Esri, Maxar, Earthstar Geographics', url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?blankTile=false` }),
  new Tiles({ top: 19, maxZoom: 22, updateWhenZooming: false, keepBuffer: 3, attribution: '© OpenStreetMap', url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png` })];
/* Google satellite uses Google's official Map Tiles API with the owner's own key. Its pictures are never stored for offline use. */
const GT = 'https://tile.googleapis.com/'; let gs = ls.get('gsession', null), gErr = '', gCopy = '', gWait = 0;
layers.push(new Tiles({ top: 21, maxZoom: 22, updateWhenZooming: false, keepBuffer: 1, url: (z, x, y) => `${GT}v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(gs?.s || '')}&key=${encodeURIComponent(S.gkey)}` }));
async function gSession(key) {
  if (gs && gs.k === key && gs.e > Date.now() + 36e5) return gs;
  const r = await fetch(GT + 'v1/createSession?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapType: 'satellite', language: 'en-US', region: 'KH' }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.session) throw new Error(j.error?.message || 'HTTP ' + r.status);
  gs = { k: key, s: j.session, e: +j.expiry * 1000 }; ls.set('gsession', gs); return gs;
}
const gMark = L.control({ position: 'bottomleft' }); gMark.onAdd = () => { const e = L.DomUtil.create('div', 'gm'); e.textContent = 'Google Maps'; return e; };
let base = -1;
function show(n) {
  if (base === n) return; if (base >= 0) map.removeLayer(layers[base]); if (base === 2) { gMark.remove(); credit(''); for (const k of [...pics.keys()]) if (k.startsWith(GT)) pics.delete(k); }
  base = n; layers[n].addTo(map); if (n === 2) { gMark.addTo(map); gInfo(); } if (D) paint();
}
function credit(c) { if (gCopy) map.attributionControl.removeAttribution(esc(gCopy)); gCopy = c; if (c) map.attributionControl.addAttribution(esc(c)); }
function gInfo() { // the picture credit Google asks to be shown for the area on screen
  clearTimeout(gWait); gWait = setTimeout(async () => { if (base !== 2 || !gs) return; const b = map.getBounds(), q = { session: gs.s, key: S.gkey, zoom: Math.round(map.getZoom()), north: Math.min(89, b.getNorth()), south: Math.max(-89, b.getSouth()), east: Math.min(179.9, b.getEast()), west: Math.max(-179.9, b.getWest()) };
    try { const r = await fetch(GT + 'tile/v1/viewport?' + new URLSearchParams(q)), j = await r.json(); if (r.ok && base === 2) credit(String(j.copyright || '')); } catch {} }, 700);
}
async function pick(n, quiet) { // choose a base map; Google falls back to the free one when it cannot be used
  if (n === 2) {
    if (!S.gkey) return keySheet();
    if (navigator.onLine === false) { show(0); if (!quiet) toast(t('gOff')); return; }
    try { await gSession(S.gkey); gErr = ''; } catch (e) { gErr = e instanceof TypeError ? t('gOff') : e.message; if (base < 0) show(0); if (!quiet) keySheet(); return; }
  }
  S.layer = n; saveS(); show(n);
}
// Google Maps itself, in satellite view, through Google's public link (no key needed)
const gLink = (c, z) => `https://www.google.com/maps/@?api=1&map_action=map&center=${c[0].toFixed(6)}%2C${c[1].toFixed(6)}&zoom=${Math.max(3, Math.min(20, Math.round(z)))}&basemap=satellite`;
const gOpen = (c, z) => `<a class="bt" target="_blank" rel="noopener" href="${gLink(c, z)}">${ic('send')}Google ${t('sat')}</a>`;
function layerSheet() { const mc = map.getCenter(); sheet(`<h1>${t('bmap')}</h1>` + [[0, 'Esri ' + t('sat')], [2, 'Google ' + t('sat')], [1, 'OpenStreetMap']].map(([n, l]) => `<div class="row" style="margin-top:7px">${n === 2 && !S.gkey ? gOpen([mc.lat, mc.lng], map.getZoom()) : `<button class="bt ${n === base ? 'y' : ''}" data-a="pick" data-id="${n}">${n === base ? ic('ok') : ''}${l}</button>`}${n === 2 ? `<button class="bt" style="flex:0 0 46px" data-a="gset" aria-label="${t('gkey')}">${ic('set')}</button>` : ''}</div>`).join('')); }
function keySheet() { sheet(`<h1>Google ${t('sat')}</h1>${gErr ? `<div class="warn">${esc(gErr)}</div>` : ''}<label>${t('gkey')}<input id="g-key" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(S.gkey)}"></label><div class="row act">${S.gkey ? btn('gdel', 'del', 'del', 'r') + btn('gshare', 'gshare', 'send') : ''}${btn('gsave', 'save', 'ok', 'p')}</div>`); }

map.on('moveend', () => { const c = map.getCenter(); S.view = [c.lat, c.lng, map.getZoom()]; saveS(); labels(); if (base === 2) gInfo(); }); map.on('zoomend', () => { if (D && !D.rec && $('#loupe').hidden) paint(); }); map.on('moveend', () => { if (D && !D.rec && $('#loupe').hidden) marks(); });
// Mouse wheel and laptop trackpad: glide to the zoom level instead of jumping one level at a time.
{ let goal = 0, at = null, raf = 0, last = 0;
  const glide = () => {
    const z = map.getZoom(), d = goal - z, end = Math.abs(d) < .004, nz = end ? goal : z + d * .22, half = map.getSize().divideBy(2);
    map._move(map.unproject(map.project(at.ll, nz).subtract(at.p.subtract(half)), nz), nz, { pinch: true, round: false });
    if (end && performance.now() - last > 120) { raf = 0; map._moveEnd(true); } else raf = requestAnimationFrame(glide);
  };
  map.getContainer().addEventListener('wheel', e => {
    e.preventDefault(); last = performance.now(); const px = e.deltaY * (e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 400 : 1);
    if (!raf) { map._stop(); goal = map.getZoom(); }
    goal = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), goal - Math.max(-1, Math.min(1, px * (e.ctrlKey ? .012 : .004)))));
    const p = map.mouseEventToContainerPoint(e); at = { p, ll: map.containerPointToLatLng(p) };
    if (!raf) { map._moveStart(true, false); raf = requestAnimationFrame(glide); }
  }, { passive: false }); }
const gE = L.layerGroup().addTo(map), gF = L.layerGroup().addTo(map), gL = L.layerGroup().addTo(map), gD = L.layerGroup().addTo(map), gM = L.layerGroup().addTo(map);
const colour = f => { const j = jobsOf(f.id); return j.some(x => owes(x) > 0) ? '#ff6a2b' : j.length ? '#5fe08a' : '#ffffff'; };
function drawFields() {
  gF.clearLayers();
  for (const f of fields()) { if (D && D.id === f.id) continue; const c = colour(f);
    L.polygon(f.pts, { color: c, weight: 2.5, fillColor: c, fillOpacity: .18, interactive: !D }).on('click', e => { L.DomEvent.stop(e); fieldSheet(f.id); }).addTo(gF); }
  labels();
}
const fAre = m2 => nf(m2 / 100, 2) + ' ' + t('are'), fM = d => nf(d, d < 100 ? 1 : 0) + ' ' + t('m');
// Length of every side, written along it just outside the field. Sides too short on screen to hold the text are skipped.
function sides(p, group) {
  const q = p.map(a => map.latLngToLayerPoint(a)), n = p.length; if (n < 2) return; const o = map.containerPointToLayerPoint([0, 0]), z = map.getSize(), low = D ? $('#draw').offsetHeight - 50 : 0, view = L.bounds(o.add([8, D ? 76 : 8]), o.add([z.x - 8, z.y - 8 - Math.max(0, low)]));
  let turn = 0; for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; turn += a.x * b.y - b.x * a.y; }
  for (let i = 0; i < (n < 3 ? 1 : n); i++) {
    const a = q[i], b = q[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, w = Math.hypot(dx, dy); if (w < 52) continue;
    const cut = L.LineUtil.clipSegment(a, b, view); if (!cut || cut[0].distanceTo(cut[1]) < 52) continue; // the part on screen carries the text
    const at = map.layerPointToLatLng(cut[0].add(cut[1]).divideBy(2));
    let g = Math.atan2(dy, dx) * 180 / Math.PI; if (g > 90) g -= 180; else if (g <= -90) g += 180;
    const k = (turn >= 0 ? 15 : -15) / w;
    L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'sd', iconSize: [0, 0], html: `<span style="transform:translate(-50%,-50%) translate(${(dy * k).toFixed(1)}px,${(-dx * k).toFixed(1)}px) rotate(${g.toFixed(1)}deg)">${fM(Geo.dist(p[i], p[(i + 1) % n]))}</span>` }) }).addTo(group);
  }
}
function labels() {
  gL.clearLayers(); if (map.getZoom() < 15) return; const b = map.getBounds(); let n = 0;
  for (const f of fields()) { const c = Geo.spot(f.pts); if ((D && D.id === f.id) || !b.contains(c) || n++ > 80) continue;
    L.tooltip({ permanent: true, direction: 'center', className: 'lb' }).setLatLng(c).setContent(esc(nm(f)) + '<br>' + fA(fArea(f)) + (S.unit === 'are' ? '' : '<br>' + fAre(fArea(f)))).addTo(gL);
    if (map.getZoom() >= 17) sides(f.pts, gL); }
}

/* ---------- GPS ---------- */
let watch = null, me = null, wake = null, follow = false;
function gpsOn() {
  if (watch !== null) return; if (!navigator.geolocation) return toast(t('gpsNo'));
  $('#gps').hidden = false; $('#gps').className = ''; $('#gps').textContent = t('gpsW');
  watch = navigator.geolocation.watchPosition(p => {
    const first = !me, c = p.coords; me = { p: [c.latitude, c.longitude], acc: c.accuracy, at: Date.now() };
    const g = $('#gps'); g.textContent = 'GPS ±' + Math.round(c.accuracy) + ' ' + t('m'); g.className = c.accuracy <= 6 ? 'good' : c.accuracy <= 15 ? 'mid' : 'bad';
    gM.clearLayers(); L.circle(me.p, { radius: c.accuracy, weight: 1, color: '#2483ff', fillOpacity: .1, interactive: false }).addTo(gM); L.marker(me.p, { icon: L.divIcon({ className: 'me', iconSize: [16, 16] }), interactive: false }).addTo(gM);
    if (first && follow) map.setView(me.p, Math.max(18, map.getZoom())); else if (D && D.rec) map.panTo(me.p);
    if (D && D.rec) step();
  }, e => { if (e.code !== 1 && me) return; toast(t('gpsNo')); if (e.code === 1) gpsOff(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
function gpsOff() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; me = null; gM.clearLayers(); $('#gps').hidden = true; $('#loc').className = ''; }
const stay = async on => { try { if (on) wake = await navigator.wakeLock.request('screen'); else { await wake?.release(); wake = null; } } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && D && D.rec) stay(true); if (document.visibilityState === 'visible') sync(); });

/* ---------- drawing: tap, mark a corner by GPS, or record the path; all three can be mixed ---------- */
let D = null; // {id, pts, rec, gps, hist}
const keepDraft = () => ls.set('draft', D && D.pts.length ? { id: D.id, pts: D.pts, gps: D.gps } : null);
function startDraw(d) { D = Object.assign({ id: null, pts: [], rec: false, gps: false, hist: [], sel: null }, d); closeSheet(); tab('map'); drawFields(); paint(); if (!D.id) { follow = !D.pts.length; gpsOn(); if (me && follow) map.setView(me.p, Math.max(18, map.getZoom())); } }
function endDraw() { D = null; stay(false); keepDraft(); gD.clearLayers(); gE.clearLayers(); document.body.style.setProperty('--lift', '0px'); $('#tools').style.bottom = ''; if (S.layer === 2) pick(2, 1); $('#draw').hidden = $('#read').hidden = true; $('#nav').hidden = $('#new').hidden = $('#tools').hidden = false; drawFields(); }
const change = f => { D.hist.push(D.pts.slice()); if (D.hist.length > 60) D.hist.shift(); f(); keepDraft(); paint(); };
function step() {
  const l = D.pts[D.pts.length - 1]; if (me.acc > 15) return;
  if (!l || Geo.dist(l, me.p) >= 2) { D.pts.push(me.p.map(v => +v.toFixed(7))); D.gps = true; keepDraft(); paint(); }
}
// Magnifier: shows what is under the finger, three times larger, while a corner is dragged.
function loupe(at) {
  const el = $('#loupe'); if (!at) { el.hidden = true; return; } el.hidden = false;
  const R = 66, k = 3, d = Math.min(3, devicePixelRatio || 1), c = map.latLngToContainerPoint(at), g = el.getContext('2d');
  if (el.width !== R * 2 * d) el.width = el.height = R * 2 * d;
  el.style.left = c.x < innerWidth / 2 ? 'auto' : '10px'; el.style.right = c.x < innerWidth / 2 ? '10px' : 'auto';
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#33402f'; g.fillRect(0, 0, R * 2, R * 2);
  const o = map.getContainer().getBoundingClientRect(), X = x => (x - c.x) * k + R, Y = y => (y - c.y) * k + R;
  for (const e of document.querySelectorAll('canvas.tl')) { const b = e.getBoundingClientRect(), x = X(b.left - o.left), y = Y(b.top - o.top), w = b.width * k; if (x < R * 2 && y < R * 2 && x + w > 0 && y + w > 0) g.drawImage(e, x, y, w, w); }
  g.beginPath(); D.pts.forEach((p, i) => { const q = map.latLngToContainerPoint(p); g[i ? 'lineTo' : 'moveTo'](X(q.x), Y(q.y)); }); g.closePath(); g.strokeStyle = '#f4b81c'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(R - 14, R); g.lineTo(R - 3, R); g.moveTo(R + 3, R); g.lineTo(R + 14, R); g.moveTo(R, R - 14); g.lineTo(R, R - 3); g.moveTo(R, R + 3); g.lineTo(R, R + 14); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
}
let poly = null;
const marks = () => { gE.clearLayers(); if (!D || D.rec) return; const p = D.pts; sides(p, gE);
  if (p.length > 2) { const m = Geo.area(p); L.tooltip({ permanent: true, direction: 'center', className: 'lb ar' }).setLatLng(Geo.spot(p)).setContent(fAre(m) + '<br><small>' + nf(m, 0) + ' m²</small>').addTo(gE); } };
function paint() {
  gD.clearLayers(); const p = D.pts, px = p.map(q => map.latLngToLayerPoint(q)); if (!(D.sel < p.length)) D.sel = null;
  poly = p.length > 1 ? L.polygon(p, { color: '#f4b81c', weight: 2.5, fillOpacity: p.length > 2 ? .2 : 0, interactive: false }).addTo(gD) : null;
  if (!D.rec && p.length < 250) p.forEach((q, i) => {
    const h = (at, mid) => { const k = mid ? i + 1 : i; L.marker(at, { draggable: base !== 2, interactive: base !== 2, zIndexOffset: mid ? 0 : D.sel === i ? 2000 : 1000, icon: L.divIcon({ className: mid ? 'md' : 'vx' + (D.sel === i ? ' on' : ''), iconSize: mid ? [26, 26] : [34, 34] }) })
      .on('click', () => { if (!mid) { D.sel = D.sel === i ? null : i; paint(); } })
      .on('dragstart', () => { D.hist.push(p.slice()); if (mid) p.splice(k, 0, q); if (D.id || D.sel !== null) D.sel = k; })
      .on('drag', e => { p[k] = [+e.latlng.lat.toFixed(7), +e.latlng.lng.toFixed(7)]; poly?.setLatLngs(p); readout(); marks(); loupe(p[k]); })
      .on('dragend', () => { loupe(null); keepDraft(); paint(); }).addTo(gD); };
    const j = (i + 1) % p.length;
    if (base !== 2 && p.length > 1 && (i < p.length - 1 || p.length > 2) && px[i].distanceTo(px[j]) > 60) h([(q[0] + p[j][0]) / 2, (q[1] + p[j][1]) / 2], true);
    h(q, false);
  });
  marks();
  readout();
  $('#nav').hidden = $('#new').hidden = true; $('#tools').hidden = false; const el = $('#draw'); el.hidden = false;
  const b = (k, i, cls = '', dis = '') => `<button class="bt ${cls}" data-a="${k}" ${dis}>${ic(i)}${t({ dpt: 'gpsPt', drec: D.rec ? 'stop' : 'track', dundo: 'undo', dcancel: 'cancel', ddone: 'done' }[k])}</button>`;
  const near = D.sel !== null && map.getZoom() > 20.4, vb = (a, i, l, x = '') => `<button class="bt" ${x} data-a="${a}" aria-label="${t(l)}">${i}</button>`;
  el.innerHTML = `${D.sel !== null && !D.rec ? `<div class="dr" style="margin-bottom:6px">${vb('vprev', '‹', 'prevC', 'style="flex:0 0 44px;font-size:22px"')}<button class="bt" data-a="vzoom">${ic(near ? 'x' : 'plus')}${t(near ? 'whole' : 'zoomC')} (${D.sel + 1}/${p.length})</button>${vb('vdel', ic('del'), 'del', 'style="flex:0 0 44px;color:#a52c06"')}${vb('vnext', '›', 'nextC', 'style="flex:0 0 44px;font-size:22px"')}</div>` : `<div class="mut" style="text-align:center;margin-bottom:5px">${t(D.rec ? 'recHint' : D.id ? 'editHint' : 'tapHint')}</div>`}<div class="dr">${D.rec ? '' : b('dpt', 'pin', 'y')}${b('drec', D.rec ? 'stop' : 'rec', D.rec ? 'rec' : 'y')}</div>
   ${D.rec ? '' : `<div class="dr">${b('dcancel', 'x')}${b('dundo', 'undo', '', D.hist.length ? '' : 'disabled')}${b('ddone', 'ok', 'p', p.length > 2 ? '' : 'disabled')}</div>`}`;
  $('#tools').style.bottom = el.offsetHeight + 14 + 'px'; document.body.style.setProperty('--lift', Math.max(0, el.offsetHeight - $('#map').getBoundingClientRect().top - innerHeight + $('#map').offsetHeight) + 'px');
}
function readout() { $('#read').hidden = false; $('#rA').textContent = fA(Geo.area(D.pts)); $('#rB').textContent = (S.unit === 'm2' ? '' : nf(Geo.area(D.pts), 0) + ' m²   ') + t('perim') + ' ' + nf(Geo.perimeter(D.pts, D.pts.length < 3), 0) + ' ' + t('m'); }
map.on('click', e => { if (D && !D.rec && base === 2) { show(0); return toast(t('gTap')); } if (D && !D.rec && D.sel !== null) { D.sel = null; return paint(); } if (D && !D.rec && !D.id) change(() => D.pts.push([+e.latlng.lat.toFixed(7), +e.latlng.lng.toFixed(7)])); });

/* ---------- sheets ---------- */
function sheet(html) { $('#sheet').innerHTML = `<button class="x" data-a="close" aria-label="${t('close')}">${ic('x')}</button>` + html; $('#sheet').hidden = $('#shade').hidden = false; $('#sheet').scrollTop = 0; }
function closeSheet() { $('#sheet').hidden = $('#shade').hidden = true; F = null; }
$('#shade').onclick = () => { if (!F) closeSheet(); }; // a half-filled form is never lost by a stray tap
let toastT; function toast(m, act, f) { const e = $('#toast'); e.textContent = m; if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { e.hidden = true; f(); }; e.append(b); } e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, act ? 7000 : 2800); }
const inp = (id, k, v, x = '') => `<label>${typeof k === 'string' && T[k] ? t(k) : k}<input id="${id}" value="${esc(v)}" ${x}></label>`;
const opts = (l, v) => l.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('');
const units = () => ['ha', 'are', 'm2', 'rai', 'own'].map(u => [u, uN(u)]);
const btn = (a, k, i, cls = '', id = '') => `<button class="bt ${cls}" data-a="${a}" data-id="${id}">${ic(i)}${t(k)}</button>`;
let F = null; // open form: {field, job, m2, manual}
const infoHtml = f => inp('f-name', 'name', f.name, 'autocomplete="off"') + `<div class="row">${inp('f-phone', 'phone', f.phone, 'type="tel" autocomplete="off"')}${inp('f-place', 'place', f.place, 'autocomplete="off"')}</div>`;
function jobHtml(j) {
  return `<div class="row">${inp('j-date', 'date', j.date, 'type="date"')}<label>${t('unit')}<select id="j-unit">${opts(F.units, F.u)}</select></label></div>
  <div class="row"><label><span id="j-al"></span><input id="j-area" inputmode="decimal"></label><label><span id="j-rl"></span><input id="j-rate" inputmode="decimal" value="${esc(j.rate || '')}"></label><label style="flex:0 0 74px">${t('cur')}<select id="j-cur">${opts([['KHR', '៛'], ['USD', '$']], j.cur)}</select></label></div>
  <div class="tot"><span>${t('total')}</span><b class="big" id="j-tot"></b></div>
  <div class="row" style="align-items:end">${inp('j-paid', 'paid', j.paid || '', 'inputmode="decimal"')}<button class="bt" data-a="jfull" style="height:42px">${ic('ok')}${t('payAll')}</button></div>`;
}
function openForm(f, j) { // f: field being saved (or existing), j: job or null
  const nw = !f.updated; F = { f, j, nw, m2: j ? j.m2 : 0 };
  if (j) { F.units = units().map(u => [u[0], u[1], uM(u[0])]); F.u = S.unit; if (j.uM) { const k = F.units.find(u => u[2] === j.uM && u[1] === j.uN); if (k) F.u = k[0]; else { F.units.push(['old', j.uN, j.uM]); F.u = 'old'; } } }
  let w = ''; if (F.shape) w = '';
  if (nw) {
    if (Geo.crosses(f.pts)) w += `<div class="warn">${t('crossW')}</div>`;
    const o = fields().map(x => [x, Math.max(Geo.overlap(f.pts, x.pts), Geo.overlap(x.pts, f.pts))]).filter(x => x[1] > .08);
    if (o.length) w += `<div class="warn">${t('overW')} ${o.map(x => `<b>${esc(nm(x[0]))}</b> (${Math.round(x[1] * 100)}%)`).join(', ')}</div>`;
  }
  sheet(`<h1>${nw ? t('save') : esc(nm(f))}</h1>${nw ? `<div class="big" id="f-area"></div>` : ''}${w}${nw && f.gps ? inp('f-cut', 'cutter', f.cutter || '', 'inputmode="decimal" placeholder="0"') : ''}${nw || !j ? infoHtml(f) : ''}${j ? jobHtml(j) : ''}
   <div class="row act">${nw ? btn('back', 'editShape', 'edit') : ''}${j && j.updated ? btn('jdel', 'del', 'del', 'r', j.id) : ''}${btn('fsave', 'save', 'ok', 'p')}</div>`);
  if (j) { calc('m2'); if (j.total && j.updated) $('#j-tot').textContent = cash(j.total, j.cur); } if (nw) $('#f-area').textContent = fA(fArea(f)) + (S.unit === 'm2' ? '' : ' = ' + nf(fArea(f), 0) + ' m²');
}
const U = () => F.units.find(u => u[0] === $('#j-unit').value);
function calc(from) {
  if (!F || !F.j) return; const u = U(), c = $('#j-cur').value;
  $('#j-al').textContent = t('area') + ' (' + u[1] + ')'; $('#j-rl').textContent = t('rate') + ' ' + u[1];
  if (from === 'area') F.m2 = num($('#j-area').value) * u[2]; else if (from === 'm2') $('#j-area').value = inU(F.m2, u[2]).replace(/,/g, '');
  F.total = from === 'm2' && F.j.updated && u[2] === F.j.uM && num($('#j-rate').value) === F.j.rate && F.m2 === F.j.m2 ? F.j.total : round(F.m2 / u[2] * num($('#j-rate').value), c);
  $('#j-tot').textContent = cash(F.total, c);
}
$('#sheet').addEventListener('input', e => {
  const i = e.target.id; if (i === 'j-area') calc('area'); else if (i === 'j-rate' || i === 'j-cur') calc(); else if (i === 'j-unit') calc('m2');
  else if (i === 'f-cut') { F.f.cutter = Math.min(10, num(e.target.value)); $('#f-area').textContent = fA(fArea(F.f)) + (S.unit === 'm2' ? '' : ' = ' + nf(fArea(F.f), 0) + ' m²'); if (F.j) { F.m2 = fArea(F.f); calc('m2'); } }
});
const newJob = m2 => ({ type: 'job', date: today(), m2, rate: S.rate, cur: S.cur, paid: 0 });
async function saveForm() {
  const v = i => $('#' + i)?.value.trim(), out = []; let f = F.f;
  if ($('#f-name')) { f = touch({ id: f.id || uid('f'), type: 'field', pts: f.pts, cutter: f.cutter || 0, updated: f.updated, name: str(v('f-name')), phone: str(v('f-phone'), 40), place: str(v('f-place')), deleted: 0 }); out.push(f); }
  if (F.j) { const u = U(), rate = num(v('j-rate')), cur = v('j-cur');
    if (rate || !F.nw) { out.push(touch({ id: F.j.id || uid('j'), type: 'job', updated: F.j.updated, fieldId: f.id, date: v('j-date') || today(), m2: F.m2, uN: u[1], uM: u[2], rate, cur, total: F.total, paid: num(v('j-paid')), deleted: 0 }));
      if (rate) { S.rate = rate; S.cur = cur; } if (UM[u[0]] || u[0] === 'own') S.unit = u[0]; } }
  if (F.nw && f.cutter) S.cutter = f.cutter; const nw = F.nw; saveS();
  await put(out); if (nw && D) endDraw(); closeSheet(); toast(t('saved')); navigator.storage?.persist?.().catch(() => {}); render(); sync(); fieldSheet(f.id);
}
const jobRow = (j, who) => `<button class="it" data-a="job" data-id="${j.id}"><div><b>${who ? esc(nm(recs.get(j.fieldId))) : fD(j.date)}</b><small>${who ? fD(j.date) + ', ' : ''}${inU(j.m2, j.uM)} ${esc(j.uN)}</small></div><div class="m"><b>${cash(j.total, j.cur)}</b><small class="${owes(j) ? 'owe' : 'ok'}">${owes(j) ? t('owe') + ' ' + cash(owes(j), j.cur) : t('paid')}</small></div></button>`;
function fieldSheet(id) {
  const f = recs.get(id); if (!f || f.deleted) return; const a = fArea(f), c = Geo.center(f.pts), js = jobsOf(id), tel = f.phone.replace(/[^\d+]/g, '');
  sheet(`<h1>${esc(nm(f))}</h1><div class="big">${fA(a)}</div><div class="mut">${S.unit === 'm2' ? '' : nf(a, 0) + ' m², '}${t('perim')} ${nf(Geo.perimeter(f.pts), 0)} ${t('m')}${f.place ? '<br>' + esc(f.place) : ''}</div>
  <div class="row wrap act">${btn('fjob', 'newJob', 'plus', 'y', id)}${btn('fsee', 'see', 'map', '', id)}<a class="bt" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${c[0].toFixed(6)},${c[1].toFixed(6)}">${ic('loc')}${t('go')}</a>${gOpen(c, 19)}${tel ? `<a class="bt" href="tel:${esc(tel)}">${t('call')} ${esc(f.phone)}</a>` : ''}</div>
  ${js.length ? `<h2>${t('jobs')}</h2>` + js.map(j => jobRow(j)).join('') : ''}
  <div class="row wrap act">${btn('fshape', 'editShape', 'edit', '', id)}${btn('finfo', 'editInfo', 'edit', '', id)}${btn('fdel', 'del', 'del', 'r', id)}</div>`);
}
function jobSheet(id) {
  const j = recs.get(id), f = recs.get(j.fieldId);
  sheet(`<h1>${esc(nm(f))}</h1><div class="mut">${fD(j.date)}</div><div class="big">${cash(j.total, j.cur)}</div><div>${inU(j.m2, j.uM)} ${esc(j.uN)} × ${cash(j.rate, j.cur)}</div>
  <div class="tot"><span>${t('paid')} ${cash(j.paid, j.cur)}</span><b class="${owes(j) ? 'owe' : 'ok'}">${t('owe')} ${cash(owes(j), j.cur)}</b></div>
  <div class="row wrap act">${owes(j) ? btn('jpay', 'payAll', 'ok', 'p', id) : ''}${btn('jbill', 'bill', 'send', 'y', id)}${btn('jedit', 'editInfo', 'edit', '', id)}</div>`);
}

/* ---------- pages ---------- */
let cur = 'map', q = '', per = null;
function tab(k) { cur = k; $('#page').hidden = k === 'map'; nav(); render(); $('#page').scrollTop = 0; }
const pending = () => { let n = 0; for (const r of recs.values()) if (S.cloud ? r.dirty : r.updated > S.lastBk) n++; return n; };
function nav() { $('#nav').innerHTML = ['map', 'fields', 'money', 'set'].map(k => `<button data-a="tab" data-id="${k}" class="${k === cur ? 'on' : ''}">${ic(k)}${t(k)}${k === 'set' && pending() ? '<i></i>' : ''}</button>`).join(''); }
function shape(f) { const p = Geo.project(f.pts), x = p.map(a => a[0]), y = p.map(a => a[1]), w = Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) || 1; const ox = (Math.max(...x) + Math.min(...x)) / 2, oy = (Math.max(...y) + Math.min(...y)) / 2;
  const c = colour(f); return `<svg class="sh" viewBox="0 0 42 42"><rect width="42" height="42" rx="8" fill="#e6ecdf"/><polygon points="${p.map(a => (21 + (a[0] - ox) / w * 32).toFixed(1) + ',' + (21 - (a[1] - oy) / w * 32).toFixed(1)).join(' ')}" fill="${c === '#ffffff' ? '#93a08f' : c === '#5fe08a' ? '#2f6b45' : '#d1491b'}"/></svg>`; }
function listHtml() { const s = q.toLowerCase(), l = fields().filter(f => (f.name + ' ' + f.place + ' ' + f.phone).toLowerCase().includes(s)).sort((a, b) => b.updated - a.updated);
  return l.map(f => { const o = jobsOf(f.id).filter(owes); return `<button class="it" data-a="field" data-id="${f.id}">${shape(f)}<div><b>${esc(nm(f))}</b><small>${esc([f.place, f.phone].filter(Boolean).join(', '))}</small></div><div class="m"><b>${fA(fArea(f))}</b>${o.length ? `<small class="owe">${t('owe')} ${sums(o, owes)}</small>` : ''}</div></button>`; }).join('') || `<p class="mut">${t(q ? 'none' : 'noF')}</p>`; }
const mine = () => jobs().filter(j => !per || j.date.startsWith(per));
function render() {
  const P = $('#page'); if (cur === 'map') return;
  if (cur === 'fields') P.innerHTML = `<h1>${t('fields')} (${fields().length})</h1><input id="q" type="search" placeholder="${t('search')}" value="${esc(q)}"><div id="list">${listHtml()}</div>`;
  if (cur === 'money') {
    if (per === null) per = today().slice(0, 4);
    const all = jobs(), set = new Set([today().slice(0, 4), today().slice(0, 7)]); all.forEach(j => { set.add(j.date.slice(0, 4)); set.add(j.date.slice(0, 7)); }); const l = mine(), d = l.filter(owes);
    P.innerHTML = `<div class="row" style="align-items:center;margin-bottom:8px"><h1 style="margin:0">${t('money')}</h1><select id="per" style="flex:0 0 150px;height:36px">${opts([['', t('all')], ...[...set].sort().reverse().map(p => [p, p.length === 4 ? t('year') + ' ' + p : t('month') + ' ' + p.slice(5) + '/' + p.slice(0, 4)])], per)}</select></div>
     <div class="sum"><div><span>${t('area')}</span><b>${fA(l.reduce((s, j) => s + j.m2, 0))}</b></div><div><span>${t('earned')}</span><b>${sums(l, j => j.total)}</b></div><div><span>${t('got')}</span><b>${sums(l, j => j.paid)}</b></div><div class="o"><span>${t('owe')}</span><b>${sums(l, owes)}</b></div></div>
     <h2>${t('debtors')} (${d.length})</h2>${d.map(j => jobRow(j, 1)).join('') || `<p class="mut">${t(all.length ? 'noDebt' : 'noJobs')}</p>`}
     ${l.length > d.length ? `<h2>${t('allJobs')} (${l.length})</h2>` + l.map(j => jobRow(j, 1)).join('') : ''}${l.length ? `<div class="row act">${btn('csv', 'csv', 'dl')}</div>` : ''}`;
  }
  if (cur === 'set') {
    const n = pending(), c = S.cloud, dt = S.lastBk ? new Date(S.lastBk) : null;
    P.innerHTML = `<div class="row" style="align-items:center"><h1 style="margin:0">${t('set')}</h1><select id="s-lang" aria-label="Language" style="flex:0 0 130px;height:36px">${opts([['0', 'ខ្មែរ (Khmer)'], ['1', 'English']], String(S.lang))}</select></div>
     <h2>${t('safe')}</h2><div class="${n && !c ? 'warn' : 'mut'}">${c ? '' : dt ? t('last') + ' ' + fD(today(dt)) : t('never')}${n && !c ? ` (${n} ${t('pend')})` : ''}</div>
     ${c ? `<div class="tot" style="margin:6px 0"><span>${t('cloud')}</span><b class="${n || cErr ? 'owe' : 'ok'}">${cErr ? esc(cErr) : n ? t('cWait') + ` (${n})` : t('cDone')}</b></div><div class="row">${btn('sync', 'sync', 'in', 'p')}${btn('discon', 'discon', 'x')}</div>`
      : ''}<div class="row wrap" style="margin-top:8px">${btn('bk', 'bk', 'send', 'y')}${btn('bkdl', 'bkDl', 'dl')}${btn('rest', 'rest', 'in')}${btn('kml', 'kml', 'dl')}</div><div class="mut" style="margin-top:4px">${t('restN')}</div>
     ${c ? '' : `<label>${t('cloud')}</label><div class="row"><input id="s-cloud" aria-label="${t('cloudP')}" placeholder="${t('cloudP')}" autocomplete="off"><button class="bt" data-a="conn" style="flex:0 0 auto;margin-top:2px;height:42px">${t('conn')}</button></div>`}
     <h2>${t('prefs')}</h2><div class="row"><label>${t('mainU')}<select id="s-unit">${opts(units(), S.unit)}</select></label>${inp('s-cutter', 'defCut', S.cutter || '', 'inputmode="decimal" placeholder="0"')}</div>
     <div class="row">${inp('s-cuN', 'cuN', S.cuN)}${inp('s-cuM', 'cuM', S.cuM, 'inputmode="decimal"')}</div><div class="row">${inp('s-driver', 'driver', S.driver)}${inp('s-dphone', 'dphone', S.dphone, 'type="tel"')}</div>`;
  }
}
$('#page').addEventListener('input', e => { const i = e.target.id;
  if (i === 'q') { q = e.target.value; $('#list').innerHTML = listHtml(); }
  if (/^s-(cuN|driver|dphone)$/.test(i)) { S[i.slice(2)] = str(e.target.value, 60); saveS(); } if (/^s-(cuM|cutter)$/.test(i)) { S[i.slice(2)] = num(e.target.value); saveS(); } });
$('#page').addEventListener('change', e => { const i = e.target.id; if (i === 'per') { per = e.target.value; render(); } if (i === 's-unit') { S.unit = e.target.value; saveS(); } if (i === 's-lang') { S.lang = +e.target.value; saveS(); chrome(); render(); } if (/^s-/.test(i)) labels(); });

/* ---------- files: share, backup, restore, import ---------- */
const file = (data, name, type) => new File([data], name, { type });
function download(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true; }
async function share(f) { if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } } return download(f); }
const bkFile = () => file(JSON.stringify({ app: 'voas-srae', at: Date.now(), recs: [...recs.values()].map(({ dirty, ...r }) => r) }), 'voas-srae-' + today() + '.txt', 'text/plain');
async function backup(f) { const at = Date.now(); if (await f(bkFile())) { S.lastBk = at; saveS(); nav(); render(); } }
const kml = () => `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Voas Srae</name>${fields().map(f => `<Placemark><name>${esc(nm(f))}</name><description>${esc([f.place, f.phone, nf(fArea(f), 0) + ' m2'].filter(Boolean).join(', '))}</description><Polygon><outerBoundaryIs><LinearRing><coordinates>${[...f.pts, f.pts[0]].map(p => p[1] + ',' + p[0] + ',0').join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`).join('')}</Document></kml>`;
function csv() { const c = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return '\ufeff' + [['date', 'name', 'name', 'phone', 'place', 'area', 'unit', 'rate', 'cur', 'total', 'paid', 'owe'].filter((k, i) => i !== 2).map(k => c(k === 'rate' ? t('rate') + ' ' + t('unit') : t(k))), ...mine().map(j => { const f = recs.get(j.fieldId); return [j.date, nm(f), f.phone, f.place, +(j.m2 / j.uM).toFixed(4), j.uN, j.rate, j.cur, j.total, j.paid, owes(j)].map(c); })].map(r => r.join(',')).join('\r\n'); }
async function unzipKml(buf) { // KMZ = zip with one KML inside
  const v = new DataView(buf); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw 0;
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) { const m = v.getUint16(p + 10, true), sz = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), o = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    if (/\.kml$/i.test(name)) { const s = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true), b = new Blob([new Uint8Array(buf, s, sz)]); return m ? new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : b.text(); }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); } throw 0;
}
function shapes(txt) { // -> [{name, place, pts}]
  const out = [], add = (name, pts, place = '') => { pts = pts.filter(p => p.every(isFinite)); if (pts.length > 3 && Geo.dist(pts[0], pts[pts.length - 1]) < .5) pts.pop(); if (pts.length > 2 && Geo.area(pts) > 1) out.push({ name: (name || '').trim(), place, pts: Geo.simplify(pts, .3) }); };
  if (txt.trim()[0] === '{') { const g = JSON.parse(txt), ll = r => r.map(p => [+p[1], +p[0]]);
    const geo = (o, n) => { if (!o) return; if (o.type === 'FeatureCollection') o.features.forEach(x => geo(x)); else if (o.type === 'Feature') geo(o.geometry, o.properties?.name || o.properties?.Name); else if (o.type === 'Polygon') add(n, ll(o.coordinates[0])); else if (o.type === 'MultiPolygon') o.coordinates.forEach(c => add(n, ll(c[0]))); }; geo(g); return out; }
  const x = new DOMParser().parseFromString(txt, 'text/xml'), all = (e, n) => [...e.getElementsByTagNameNS('*', n)]; if (all(x, 'parsererror').length) throw 0;
  for (const m of all(x, 'Placemark')) { const n = all(m, 'name')[0]?.textContent, rings = all(m, 'outerBoundaryIs'), src = rings.length ? rings : all(m, 'LineString');
    for (const r of src) add(n, (all(r, 'coordinates')[0]?.textContent || '').trim().split(/\s+/).map(s => s.split(',').map(Number)).map(c => [c[1], c[0]])); }
  for (const k of [...all(x, 'trk'), ...all(x, 'rte')]) add(all(k, 'name')[0]?.textContent, [...all(k, 'trkpt'), ...all(k, 'rtept')].map(p => [+p.getAttribute('lat'), +p.getAttribute('lon')]));
  return out;
}
const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + b.toString(36); };
$('#file').onchange = async e => {
  const fl = e.target.files[0]; e.target.value = ''; if (!fl) return;
  try {
    const buf = await fl.arrayBuffer(), zip = new DataView(buf).getUint32(0) === 0x504b0304, txt = zip ? await unzipKml(buf) : new TextDecoder().decode(buf); let done;
    const j = txt.trim()[0] === '{' ? JSON.parse(txt) : null;
    if (j && j.app === 'voas-srae') done = await merge(j.recs, true);
    else { const s = shapes(txt); if (!s.length) return toast(t('impNone')); // same shape twice = same id, so importing again adds nothing
      done = await merge(s.map(f => ({ ...f, id: 'i' + hash(JSON.stringify(f.pts)), type: 'field', updated: 1 })).filter(f => !recs.has(f.id) || recs.get(f.id).deleted).map(f => ({ ...f, updated: Date.now() })), true); }
    const n = done.filter(r => r.type === 'field' && !r.deleted); toast(t('imp') + ' ' + n.length + ' ' + t('fields')); render(); sync();
    if (n.length) map.fitBounds(n.flatMap(f => f.pts), { maxZoom: 18, padding: [30, 30] });
  } catch (err) { console.warn(err); toast(t('impBad')); }
};
async function bill(id) { // a picture the farmer can read in Telegram
  const j = recs.get(id), f = recs.get(j.fieldId), W = 900, H = 1180, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  await Promise.all(['400 30px KP', '600 30px KP'].map(s => document.fonts.load(s, 'កA'))).catch(() => {});
  const tx = (s, x, y, z, col = '#17211a', al = 'left', w = 400, mx = 800) => { g.font = `${w} ${z}px KP, sans-serif`; g.fillStyle = col; g.textAlign = al; g.fillText(s, x, y, mx); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f3d2b'; g.fillRect(0, 0, W, 130); tx(t('billT'), 50, 82, 42, '#f4b81c', 'left', 600); tx(fD(j.date), W - 50, 80, 30, '#fff', 'right');
  const p = Geo.project(f.pts), x = p.map(a => a[0]), y = p.map(a => a[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y), k = Math.min(780 / (x1 - x0 || 1), 350 / (y1 - y0 || 1));
  g.fillStyle = '#eef2e8'; g.fillRect(50, 165, 800, 400); g.beginPath(); p.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](450 + (a[0] - (x0 + x1) / 2) * k, 365 - (a[1] - (y0 + y1) / 2) * k)); g.closePath(); g.fillStyle = '#f4b81c'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#1f3d2b'; g.lineJoin = 'round'; g.stroke();
  [[t('name'), nm(f) + (f.place ? ', ' + f.place : '')], [t('area'), inU(j.m2, j.uM) + ' ' + j.uN + (j.uM === 1 ? '' : ' (' + nf(j.m2, 0) + ' m²)')], [t('rate') + ' ' + j.uN, cash(j.rate, j.cur)], [t('total'), cash(j.total, j.cur)], [t('paid'), cash(j.paid, j.cur)], [t('owe'), cash(owes(j), j.cur)]].forEach((r, i) => { const yy = 635 + i * 75, b = i > 2 ? 600 : 400; tx(r[0], 50, yy, 30, '#5d6a60', 'left', 400, 330); tx(r[1], W - 50, yy, i === 3 || i === 5 ? 40 : 32, i === 5 && owes(j) ? '#d1491b' : '#17211a', 'right', b, 470); g.fillStyle = '#dde2dc'; g.fillRect(50, yy + 24, 800, 2); });
  tx([S.driver, S.dphone].filter(Boolean).join('  ') || t('app'), W / 2, H - 50, 28, '#5d6a60', 'center');
  c.toBlob(b => share(file(b, 'bill-' + j.date + '.png', 'image/png')), 'image/png');
}

/* ---------- optional automatic backup to a Google Sheet (cloud/Code.gs); the driver never logs in ---------- */
let busy = false, cErr = '';
function link(s) { try { const m = s.match(/#cloud=([\w-]+)/), o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(o.u) && /^[\w-]{16,}$/.test(o.k) ? { u: o.u, k: o.k } : null; } catch { return null; } }
function connect(c) { S.cloud = c; S.rev = 0; saveS(); put([...recs.values()].map(r => ({ ...r, dirty: 1 }))).then(sync); toast(t('cOk')); render(); }
async function sync() {
  if (!S.cloud || busy || navigator.onLine === false) return; busy = true; const c = S.cloud;
  try {
    let more = true;
    while (more) {
      const d = [...recs.values()].filter(r => r.dirty).slice(0, 100);
      const r = await (await fetch(c.u, { method: 'POST', body: JSON.stringify({ key: c.k, since: S.rev, recs: d.map(({ dirty, ...x }) => x) }) })).json();
      if (!r.ok) throw new Error(r.error || 'error'); if (S.cloud !== c) return;
      const clear = d.filter(x => recs.get(x.id).updated === x.updated).map(({ dirty, ...x }) => x); if (clear.length) await put(clear);
      await merge(r.recs || []); S.rev = r.rev; S.lastBk = Date.now(); saveS(); more = d.length === 100 || r.more;
    } cErr = '';
  } catch (e) { cErr = e instanceof TypeError ? t('cWait') : String(e.message).slice(0, 60); } finally { busy = false; nav(); if (cur === 'set' && !/^s-/.test(document.activeElement?.id)) render(); }
}
addEventListener('online', () => { sync(); if (S.layer === 2 && !D) pick(2, 1); }); setInterval(() => { if (pending()) sync(); }, 60000);

/* ---------- actions ---------- */
async function remove(ids) { const old = ids.map(i => recs.get(i)); await put(old.map(r => touch({ ...r, deleted: 1 }))); closeSheet(); render(); sync(); toast(t('deleted'), t('undo'), async () => { await put(old.map(r => touch({ ...recs.get(r.id), deleted: 0 }))); render(); sync(); }); }
const vgo = n => { D.sel = (D.sel + n + D.pts.length) % D.pts.length; paint(); map.panTo(D.pts[D.sel]); };
const go = {
  tab: id => tab(id), close: () => closeSheet(), zin: () => map.zoomIn(), zout: () => map.zoomOut(),
  fold() { S.fold = !S.fold; saveS(); chrome(); }, layer: () => layerSheet(), pick(n) { closeSheet(); pick(+n); }, gset: () => keySheet(), gdel() { S.gkey = ''; gs = null; gErr = ''; ls.set('gsession', null); if (S.layer === 2) S.layer = 0; saveS(); show(S.layer); closeSheet(); },
  gsave() { const k = $('#g-key').value.trim(); if (!/^[\w.-]{20,120}$/.test(k)) { gErr = t('gBad'); return keySheet(); } S.gkey = k; gs = null; saveS(); closeSheet(); pick(2); },
  async gshare() { const u = location.origin + location.pathname + '#gkey=' + S.gkey; try { if (navigator.share) await navigator.share({ url: u }); else { await navigator.clipboard.writeText(u); toast(t('copied')); } } catch {} },
  locate() { follow = true; if (me) map.setView(me.p, Math.max(18, map.getZoom())); else { $('#loc').className = 'on'; gpsOn(); } },
  new: () => startDraw({}),
  dpt() { if (!me) { gpsOn(); return toast(t('gpsW')); } if (me.acc > 15 || Date.now() - me.at > 15000) return toast(t('gpsPoor')); change(() => { D.pts.push(me.p.map(v => +v.toFixed(7))); D.gps = true; }); map.panTo(me.p); navigator.vibrate?.(40); },
  drec() { if (!D.rec) { if (watch === null) gpsOn(); D.hist.push(D.pts.slice()); D.rec = true; D.sel = null; D.from = D.pts.length; follow = true; stay(true); paint(); if (me) step(); } else { D.rec = false; stay(false); const h = Math.max(0, D.from - 1); D.pts = D.pts.slice(0, h).concat(Geo.simplify(D.pts.slice(h), 1)); keepDraft(); paint(); } },
  dundo() { if (D.hist.length) { D.pts = D.hist.pop(); keepDraft(); paint(); } },
  vzoom() { if (map.getZoom() > 20.4) map.fitBounds(D.pts, { maxZoom: 20, paddingTopLeft: [40, 90], paddingBottomRight: [70, 150] }); else map.setView(D.pts[D.sel], 21.5); },
  vprev() { vgo(-1); }, vnext() { vgo(1); }, vdel() { const i = D.sel; change(() => { D.pts = D.pts.filter((_, j) => j !== i); D.sel = null; }); },
  dcancel() { if (D.pts.length < 2) return endDraw(); sheet(`<h1>${t('discard')}</h1><div class="row act">${btn('dkill', 'cancel', 'x', 'r')}${btn('close', 'keep', 'ok', 'p')}</div>`); },
  dkill() { closeSheet(); endDraw(); },
  async ddone() { if (D.pts.length < 3) return toast(t('need3'));
    if (D.id) { if (Geo.crosses(D.pts)) toast(t('crossW')); const id = D.id; await put([touch({ ...recs.get(id), pts: D.pts })]); endDraw(); sync(); return fieldSheet(id); }
    const f = { pts: D.pts, gps: D.gps, cutter: D.gps ? S.cutter : 0 }; openForm(f, newJob(fArea(f))); },
  back: () => closeSheet(), fsave: () => { if (F && !F.busy) { F.busy = 1; saveForm().catch(() => { if (F) F.busy = 0; }); } }, jfull() { $('#j-paid').value = F.total; },
  field: id => fieldSheet(id), job: id => jobSheet(id), fjob(id) { const f = recs.get(id); openForm(f, newJob(fArea(f))); }, finfo: id => openForm(recs.get(id), null),
  fsee(id) { closeSheet(); tab('map'); map.fitBounds(recs.get(id).pts, { maxZoom: 19, padding: [50, 50] }); }, fshape(id) { const f = recs.get(id); startDraw({ id, pts: f.pts.map(p => p.slice()) }); map.fitBounds(f.pts, { maxZoom: 20, paddingTopLeft: [40, 90], paddingBottomRight: [70, 150] }); },
  fdel: id => remove([id]), jdel: id => remove([id]), async jpay(id) { const j = recs.get(id); await put([touch({ ...j, paid: j.total })]); render(); sync(); jobSheet(id); }, jedit(id) { const j = recs.get(id); openForm(recs.get(j.fieldId), j); }, jbill: bill,
  bk: () => backup(share), bkdl: () => backup(download), rest: () => $('#file').click(), kml: () => download(file(kml(), 'voas-srae-' + today() + '.kml', 'application/vnd.google-earth.kml+xml')), csv: () => share(file(csv(), 'voas-srae-' + today() + '.csv', 'text/csv')),
  conn() { const c = link($('#s-cloud').value); c ? connect(c) : toast(t('cBad')); }, sync: () => sync(), discon() { S.cloud = null; cErr = ''; saveS(); nav(); render(); }, yes() { const c = go.c; closeSheet(); connect(c); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) go[b.dataset.a](b.dataset.id); });
function chrome() { document.documentElement.lang = S.lang ? 'en' : 'km'; document.title = t('app'); $('#new').innerHTML = ic('plus') + t('newF'); $('#loc').innerHTML = ic('loc'); $('#layer').innerHTML = ic('lay'); $('#fold').innerHTML = ic(S.fold ? 'up' : 'dn'); $('#tset').hidden = S.fold; nav(); labels(); if (D) paint(); }
(async () => {
  chrome();
  try { db = await openDb(); (await tx('readonly', s => s.getAll())).forEach(r => recs.set(r.id, r)); } catch { toast(t('failS')); }
  nav(); drawFields();
  if (!S.view && fields().length) map.fitBounds(fields().flatMap(f => f.pts), { maxZoom: 17 });
  const d = ls.get('draft', null); if (d && d.pts?.length) { startDraw(d); map.setView(d.pts[d.pts.length - 1], 18); toast(t('draftB')); }
  const gk = location.hash.match(/^#gkey=([\w.-]{20,120})$/); if (gk) { S.gkey = gk[1]; S.layer = 2; saveS(); }
  if (S.layer === 2) pick(2, !gk); else show(S.layer ? 1 : 0);
  const c = link(location.hash); if (location.hash) history.replaceState(null, '', location.pathname);
  if (c && c.k !== S.cloud?.k) { go.c = c; sheet(`<h1>${t('cloud')}</h1><p>${t('cAsk')} Google Sheet?</p><div class="row act">${btn('close', 'cancel', 'x')}${btn('yes', 'conn', 'ok', 'p')}</div>`); } else sync();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') { const old = navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (old && !D && $('#sheet').hidden) location.reload(); }); navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
