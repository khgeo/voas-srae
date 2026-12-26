/**
 * Automatic backup for the rice field app, into a Google Sheet you own.
 * Setup: new Google Sheet > Extensions > Apps Script > paste this file > run setup() once >
 * Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone > then run makeLink().
 */
const APP_URL = 'https://khgeo.github.io/voas-srae/'; // where the app is hosted

function setup() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('sheet', SpreadsheetApp.getActive().getId());
  if (!p.getProperty('key')) p.setProperty('key', Utilities.getUuid());
  sheet_('data', ['id', 'rev', 'updated', 'json']);
  sheet_('harvests', HEAD);
}
/** Run after deploying. Paste the Web app URL (ends in /exec) between the quotes first. */
function makeLink() {
  const WEB_APP_URL = '';
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(WEB_APP_URL)) throw new Error('Paste the Web app URL ending in /exec into WEB_APP_URL first.');
  const k = PropertiesService.getScriptProperties().getProperty('key');
  Logger.log(APP_URL + '#cloud=' + Utilities.base64EncodeWebSafe(JSON.stringify({ u: WEB_APP_URL, k: k })).replace(/=+$/, ''));
}

const HEAD = ['Date', 'Farmer', 'Phone', 'Village', 'Area (m2)', 'Unit', 'Price per unit', 'Currency', 'Total', 'Paid', 'Owes'];
function book_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('sheet')); }
function sheet_(name, head) {
  const b = book_(); let s = b.getSheetByName(name);
  if (!s) { s = b.insertSheet(name); s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); s.setFrozenRows(1); }
  return s;
}
function doPost(e) {
  let out; const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); out = handle_(JSON.parse(e.postData.contents)); }
  catch (x) { out = { ok: false, error: String(x.message || x) }; }
  finally { lock.releaseLock(); }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function handle_(q) {
  const p = PropertiesService.getScriptProperties();
  if (!q.key || q.key !== p.getProperty('key')) return { ok: false, error: 'Wrong key' };
  const s = sheet_('data', ['id', 'rev', 'updated', 'json']), n = s.getLastRow() - 1;
  const rows = n > 0 ? s.getRange(2, 1, n, 4).getValues() : [], at = {};
  rows.forEach((r, i) => { at[r[0]] = i; });
  let rev = Number(p.getProperty('rev') || 0), changed = false;
  (q.recs || []).slice(0, 200).forEach(r => {
    if (!/^[\w-]{1,60}$/.test(r.id) || !(r.updated > 0)) return;
    const json = JSON.stringify(r); if (json.length > 45000) throw new Error('One field has too many points');
    const i = at[r.id]; if (i !== undefined && Number(rows[i][2]) >= r.updated) return; // newest wins
    const row = [r.id, ++rev, r.updated, json];
    if (i === undefined) { at[r.id] = rows.length; rows.push(row); } else rows[i] = row;
    changed = true;
  });
  if (changed) {
    s.getRange(2, 1, rows.length, 4).setNumberFormats(rows.map(() => ['@', '0', '0', '@'])).setValues(rows);
    p.setProperty('rev', String(rev)); readable_(rows);
  }
  const since = Number(q.since || 0), news = rows.filter(r => Number(r[1]) > since).sort((a, b) => a[1] - b[1]), page = news.slice(0, 500);
  return { ok: true, recs: page.map(r => JSON.parse(r[3])), rev: page.length ? Number(page[page.length - 1][1]) : Math.max(rev, 0), more: news.length > page.length };
}
/** A plain table for people to read. It is rebuilt at each backup, so edit in the app, not here. */
function readable_(rows) {
  const all = rows.map(r => JSON.parse(r[3])), f = {}; all.forEach(r => { if (r.type === 'field') f[r.id] = r; });
  const safe = v => { v = String(v || ''); return /^[=+\-@]/.test(v) ? "'" + v : v; };
  const t = all.filter(r => r.type === 'job' && !r.deleted && f[r.fieldId] && !f[r.fieldId].deleted).sort((a, b) => a.date < b.date ? 1 : -1)
    .map(j => { const x = f[j.fieldId]; return [j.date, safe(x.name), safe(x.phone), safe(x.place), Math.round(j.m2), safe(j.uN), j.rate, j.cur, j.total, j.paid, Math.max(0, j.total - j.paid)]; });
  const s = sheet_('harvests', HEAD); if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, HEAD.length).clearContent();
  if (t.length) s.getRange(2, 1, t.length, HEAD.length).setValues(t);
}
