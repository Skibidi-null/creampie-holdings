// Watchdog: public market activity, written to docs/watchdog.json and docs/company.json.
//  - US House members' stock trades: official House Clerk disclosure index + e-filed PTR PDFs (STOCK Act)
//  - US Senate PTRs: efdsearch.senate.gov (tried; it often blocks automated access)
//  - Company insider buys and sells: OpenInsider (from SEC Form 4)
//  - Company jets: aircraft REGISTERED TO public companies (FAA registry, see jets.json), positions from the
//    OpenSky Network public API (anonymous), adsb.lol as backup. Flights are built from those positions.
//  - Company pages: SEC company id, recent news (Google News), insider trades for a list of tickers
// Public data only, nothing about the user. Each source is cached and polled gently.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parsePtr } from './ptr.mjs';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), 'watchdog', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const here = (f) => new URL(f, import.meta.url);
export const JETS = JSON.parse(fs.readFileSync(here('./jets.json'), 'utf8'));
const AIRPORTS = JSON.parse(fs.readFileSync(here('./airports.json'), 'utf8'));

// ---------- US House PTRs ----------
async function house(old) {
  const year = new Date().getUTCFullYear();
  const cache = new Map(((old && old.filings) || []).map((f) => [f.doc, f]));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptr-'));
  const filings = [];
  for (const y of new Date().getUTCMonth() < 2 ? [year - 1, year] : [year]) {
    const zip = path.join(tmp, `${y}.zip`);
    const r = await fetch(`https://disclosures-clerk.house.gov/public_disc/financial-pdfs/${y}FD.zip`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error('index ' + r.status);
    fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    const xml = execFileSync('unzip', ['-p', zip, `${y}FD.xml`], { maxBuffer: 64e6 }).toString('utf8');
    for (const m of xml.matchAll(/<Member>([\s\S]*?)<\/Member>/g)) {
      const g = (t) => ((m[1].match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1] || '').trim();
      if (g('FilingType') !== 'P') continue;
      const [mm, dd, yy] = g('FilingDate').split('/');
      filings.push({ doc: g('DocID'), y, name: [g('Prefix'), g('First'), g('Last'), g('Suffix')].filter(Boolean).join(' '), sd: g('StateDst'), filed: `${yy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}` });
    }
  }
  filings.sort((a, b) => b.filed.localeCompare(a.filed));
  const recent = filings.slice(0, 60);
  let fetched = 0;
  for (const f of recent) {
    const c = cache.get(f.doc);
    if (c && c.parsed) { Object.assign(f, { trades: c.trades, parsed: true, scanned: c.scanned }); continue; }
    if (fetched >= 25) continue; // the rest next time
    f.url = `https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/${f.y}/${f.doc}.pdf`;
    try {
      const r = await fetch(f.url, { headers: { 'User-Agent': UA } }); fetched++;
      if (!r.ok) continue;
      const pdf = path.join(tmp, f.doc + '.pdf'); fs.writeFileSync(pdf, Buffer.from(await r.arrayBuffer()));
      const t = execFileSync('pdftotext', ['-layout', pdf, '-'], { maxBuffer: 16e6 }).toString('utf8');
      f.trades = parsePtr(t).slice(0, 80); f.parsed = true; f.scanned = !f.trades.length && t.trim().length < 200;
      await sleep(400);
    } catch (e) { log('ptr', f.doc, e.message); }
  }
  for (const f of recent) f.url = `https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/${f.y}/${f.doc}.pdf`;
  fs.rmSync(tmp, { recursive: true, force: true });
  const trades = [];
  for (const f of recent) for (const t of f.trades || []) trades.push({ who: f.name, sd: f.sd, filed: f.filed, url: f.url, ch: 'House', ...t });
  trades.sort((a, b) => (b.filed + b.date).localeCompare(a.filed + a.date));
  log('house', recent.length, 'filings', trades.length, 'trades', fetched, 'pdfs');
  return { at: Date.now(), filings: recent.map(({ doc, y, name, sd, filed, url, parsed, scanned, trades: tr }) => ({ doc, y, name, sd, filed, url, parsed, scanned, trades: tr, n: tr ? tr.length : null })), trades: trades.slice(0, 400) };
}

// ---------- US Senate PTRs (efdsearch requires accepting its terms first) ----------
async function senate() {
  const base = 'https://efdsearch.senate.gov';
  const jar = {};
  const keep = (r) => { for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); } };
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  let r = await fetch(base + '/search/home/', { headers: { 'User-Agent': UA } }); keep(r);
  if (!r.ok) throw new Error('home ' + r.status);
  const h = await r.text();
  const tok = (/name="csrfmiddlewaretoken" value="([^"]+)"/.exec(h) || [])[1];
  if (!tok) throw new Error('no form');
  r = await fetch(base + '/search/home/', { method: 'POST', redirect: 'manual', headers: { 'User-Agent': UA, Cookie: cookie(), Referer: base + '/search/home/', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `prohibition_agreement=1&csrfmiddlewaretoken=${encodeURIComponent(tok)}` }); keep(r);
  const start = new Date(Date.now() - 60 * 864e5); const md = `${String(start.getUTCMonth() + 1).padStart(2, '0')}/${String(start.getUTCDate()).padStart(2, '0')}/${start.getUTCFullYear()} 00:00:00`;
  const body = new URLSearchParams({ start: '0', length: '60', report_types: '[11]', filer_types: '[]', submitted_start_date: md, submitted_end_date: '', candidate_state: '', senator_state: '', office_id: '', first_name: '', last_name: '', csrfmiddlewaretoken: tok });
  r = await fetch(base + '/search/report/data/', { method: 'POST', headers: { 'User-Agent': UA, Cookie: cookie(), Referer: base + '/search/', 'X-CSRFToken': jar.csrftoken || tok, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!r.ok) throw new Error('search ' + r.status);
  const rows = (await r.json()).data || [];
  const trades = [];
  for (const row of rows.slice(0, 30)) {
    const link = (/href="([^"]+)"/.exec(row[3]) || [])[1]; if (!link || !/\/ptr\//.test(link)) continue;
    const [mm, dd, yy] = String(row[4]).split('/');
    const who = `${row[0]} ${row[1]}`.replace(/\s+/g, ' ').trim();
    try {
      const p = await (await fetch(base + link, { headers: { 'User-Agent': UA, Cookie: cookie() } })).text();
      const tb = p.slice(p.indexOf('<tbody'), p.indexOf('</tbody>'));
      for (const tr of tb.split('<tr').slice(1)) {
        const td = tr.split('<td').slice(1).map((c) => txt('<td' + c));
        if (td.length < 8) continue;
        const [, date, owner, ticker, asset, kind, type, amount] = td;
        const [m2, d2, y2] = date.split('/');
        trades.push({ who: 'Sen. ' + who, ch: 'Senate', filed: `${yy}-${mm}-${dd}`, url: base + link, owner, ticker: ticker && ticker !== '--' ? ticker : null, asset, kind, type: /purchase/i.test(type) ? 'buy' : /partial/i.test(type) ? 'sell (part)' : /sale/i.test(type) ? 'sell' : type.toLowerCase(), date: `${y2}-${m2}-${d2}`, amount });
      }
      await sleep(500);
    } catch (e) { log('senate ptr', e.message); }
  }
  log('senate', rows.length, 'reports', trades.length, 'trades');
  return { at: Date.now(), trades: trades.slice(0, 300) };
}

// ---------- insider trades (OpenInsider tables, from SEC Form 4) ----------
function insiderTable(h, side, noCompany) {
  const body = h.slice(h.lastIndexOf('<tbody>'), h.lastIndexOf('</tbody>'));
  const rows = [];
  for (const tr of body.split('<tr').slice(1)) {
    const cells = tr.split('<td').slice(1);
    const td = cells.map((c) => txt('<td' + c.replace(/onmouseover="[^"]*"/g, '')));
    if (td.length < (noCompany ? 12 : 13)) continue;
    const tk = /<a href="\/([A-Z][A-Z.\-]*)"/.exec(cells[3] || '');
    const [, filed, traded, ticker, company, who, title, type, price, qty, , , value] = noCompany ? [td[0], td[1], td[2], td[3], '', ...td.slice(4)] : td;
    if (side === 'P' && !/^P/.test(type)) continue;
    if (side === 'S' && !/^S/.test(type)) continue;
    if (!side && !/^[PS]/.test(type)) continue;
    rows.push({ filed: filed.slice(0, 10), traded, sym: tk ? tk[1] : ticker.replace(/[^A-Z.]/g, ''), company, who, title, side: /^P/.test(type) ? 'buy' : 'sell', price: +price.replace(/[$,]/g, '') || null, qty: Math.abs(+qty.replace(/[+,]/g, '')) || null, value: Math.abs(+value.replace(/[+$,]/g, '')) || null });
    if (rows.length >= 80) break;
  }
  return rows;
}
async function insiders() {
  const get = async (u) => (await fetch(u, { headers: { 'User-Agent': UA } })).text();
  const buys = insiderTable(await get('http://openinsider.com/latest-insider-purchases-25k'), 'P');
  await sleep(800);
  const sells = insiderTable(await get('http://openinsider.com/latest-insider-sales-100k'), 'S');
  log('insiders', buys.length, 'buys', sells.length, 'sells');
  return { at: Date.now(), buys, sells };
}

// ---------- company jets ----------
function nearestAirport(lat, lon) {
  let best = null, bd = Infinity;
  for (const a of AIRPORTS) { const dy = a[3] - lat, dx = (a[4] - lon) * Math.cos((lat * Math.PI) / 180); const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = a; } }
  const km = Math.sqrt(bd) * 111;
  return best && km < 40 ? { code: best[1] || best[0], icao: best[0], name: best[2], city: best[5], cc: best[6], km: Math.round(km) } : null;
}
async function positions() {
  const hexes = JETS.map((j) => j.hex);
  try {
    const r = await fetch('https://opensky-network.org/api/states/all?' + hexes.map((h) => 'icao24=' + h).join('&'), { headers: { 'User-Agent': 'creampie-holdings watchdog' } });
    if (!r.ok) throw new Error('opensky ' + r.status);
    const j = await r.json(); const out = {};
    for (const s of j.states || []) out[s[0]] = { lat: s[6], lon: s[5], alt: s[7] != null ? s[7] : s[13], ground: !!s[8], t: (s[4] || j.time) * 1000, cs: (s[1] || '').trim() };
    return { src: 'OpenSky Network', pos: out };
  } catch (e) {
    log('opensky failed, trying adsb.lol', e.message);
    const out = {};
    for (let i = 0; i < hexes.length; i += 20) {
      const r = await fetch('https://api.adsb.lol/v2/icao/' + hexes.slice(i, i + 20).join(','), { headers: { 'User-Agent': 'creampie-holdings watchdog' } });
      if (!r.ok) throw new Error('adsb.lol ' + r.status);
      const j = await r.json();
      for (const a of j.ac || []) if (a.lat != null) out[a.hex] = { lat: a.lat, lon: a.lon, alt: a.alt_baro === 'ground' ? 0 : (a.alt_baro || 0) * 0.3048, ground: a.alt_baro === 'ground', t: j.now - (a.seen_pos || 0) * 1000, cs: (a.flight || '').trim() };
      await sleep(1100);
    }
    return { src: 'adsb.lol', pos: out };
  }
}
// state.jets = { hex: { air, from, firstSeen, last } }, flights = finished flights
export async function jets(state, old, now) {
  const st = (state.jets ||= {});
  const flights = ((old && old.flights) || []).filter((f) => now - f.end < 30 * 864e5);
  const { src, pos } = await positions();
  for (const j of JETS) {
    const p = pos[j.hex]; const s = (st[j.hex] ||= {});
    if (p && !p.ground && p.lat != null) {
      if (!s.air) { s.air = true; s.firstSeen = p.t; s.from = p.alt != null && p.alt < 2500 ? nearestAirport(p.lat, p.lon) : null; s.fromAlt = p.alt; }
      s.last = { lat: p.lat, lon: p.lon, alt: p.alt, t: p.t };
    } else if (s.air && (p ? p.ground : now - (s.last ? s.last.t : 0) > 25 * 60e3)) {
      // landed (on the ground) or lost for 25+ minutes: close the flight
      const end = p && p.ground ? { lat: p.lat, lon: p.lon, t: p.t } : s.last;
      const to = end && (p && p.ground ? true : end.alt == null || end.alt < 2500) ? nearestAirport(end.lat, end.lon) : null;
      flights.unshift({ hex: j.hex, reg: j.reg, sym: j.sym, co: j.co, from: s.from, to, start: s.firstSeen, end: end ? end.t : now, sure: !!(s.from && to) });
      st[j.hex] = { air: false };
    }
  }
  const airborne = JETS.filter((j) => st[j.hex] && st[j.hex].air).map((j) => ({ hex: j.hex, reg: j.reg, sym: j.sym, co: j.co, from: st[j.hex].from, since: st[j.hex].firstSeen }));
  return { at: now, src, airborne, flights: flights.slice(0, 200) };
}

// ---------- company pages: SEC id, news, insider trades for a list of tickers ----------
export const POPULAR = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'BRK.B', 'JPM', 'V', 'MA', 'WMT', 'COST', 'XOM', 'CVX', 'UNH', 'JNJ', 'PG', 'KO', 'PEP', 'HD', 'LOW', 'NKE', 'MCD', 'DIS', 'NFLX', 'AMD', 'INTC', 'QCOM', 'ORCL', 'CRM', 'ADBE', 'IBM', 'CSCO', 'BA', 'CAT', 'GE', 'GD', 'LMT', 'PLTR', 'COIN', 'MSTR', 'NEM', 'GOLD', 'AEM', 'KR', 'KMB', 'VLO', 'COP', 'TSN', 'ASML', 'TSM', 'BABA', 'UBER', 'SBUX', 'PFE', 'MRK', 'LLY', 'ABNB'];
async function oneCompany(sym) {
  const out = { sym };
  try {
    const j = await (await fetch(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(sym)}`, { headers: { 'User-Agent': UA } })).json();
    const hit = ((j.hits && j.hits.hits) || []).find((x) => (x._source.tickers || '').split(/[ ,]+/).includes(sym.replace('.', '-')) || (x._source.tickers || '').split(/[ ,]+/).includes(sym));
    if (hit) { out.cik = +hit._id; out.entity = hit._source.entity; }
  } catch (e) { log('cik', sym, e.message); }
  await sleep(300);
  try {
    const nm = (out.entity || sym).replace(/\(.*?\)/g, '').replace(/\b(INC|CORP|CORPORATION|CO|LTD|PLC|HOLDINGS|GROUP|N\.?V\.?|S\.?A\.?|COM)\b\.?/gi, '').replace(/[,.]+$/, '').replace(/\s+/g, ' ').trim();
    const q = nm && nm.toUpperCase() !== sym ? `"${nm}" OR ${sym} stock when:7d` : `${sym} stock when:7d`;
    const xml = await (await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
    out.news = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 14).map((m) => {
      const g = (t) => { const x = m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return x ? x[1].replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() : ''; };
      const src = g('source'); let t = g('title'); if (src && t.endsWith(' - ' + src)) t = t.slice(0, -(src.length + 3));
      return { t, l: g('link'), s: src, d: new Date(g('pubDate')).toISOString() };
    }).filter((n) => !/stock (price|quote)|quote (and|&)|price (and|&) (chart|forecast)|overview$|stock forecast|price today/i.test(n.t)).filter((n, i, a) => a.findIndex((x) => x.t === n.t) === i).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 8);
  } catch (e) { log('news', sym, e.message); }
  await sleep(300);
  try {
    const h = await (await fetch(`http://openinsider.com/screener?s=${encodeURIComponent(sym)}&fd=365&xp=1&xs=1&cnt=20`, { headers: { 'User-Agent': UA } })).text();
    out.ins = insiderTable(h, null, true).slice(0, 15);
  } catch (e) { log('ins', sym, e.message); }
  return out;
}
export async function companies(list, old, max = 8) {
  const by = { ...((old && old.by) || {}) };
  const at = { ...((old && old.at2) || {}) };
  const now = Date.now();
  let n = 0;
  // refresh the oldest first, a few per run (each ticker about every 6 hours)
  for (const sym of [...new Set(list)].sort((a, b) => (at[a] || 0) - (at[b] || 0))) {
    if (now - (at[sym] || 0) < 6 * 3600e3) continue;
    if (n >= max) break; n++;
    by[sym] = await oneCompany(sym); at[sym] = now;
    await sleep(500);
  }
  log('companies', n, 'refreshed,', Object.keys(by).length, 'total');
  return { at: now, at2: at, by };
}

// ---------- run (called by check.mjs every 10 minutes) ----------
export async function refreshWatchdog(file, companyFile, state, extraSyms = [], now = Date.now()) {
  let old = {}; try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const res = { ...old, updated: new Date(now).toISOString() };
  const slow = !old.slowAt || now - old.slowAt > 6 * 3600e3 || process.env.FORCE_WATCHDOG;
  if (slow) {
    res.slowAt = now;
    for (const [k, f] of Object.entries({ house: () => house(old.house), senate, insiders })) {
      try { res[k] = await f(); res[k].err = null; } catch (e) { log(k, 'failed', e.message); res[k] = { ...(old[k] || {}), err: String(e.message || e), errAt: now }; }
    }
  }
  try { res.jets = await jets(state, old.jets, now); res.jets.err = null; } catch (e) { log('jets failed', e.message); res.jets = { ...(old.jets || {}), err: String(e.message || e), errAt: now }; }
  res.jetList = JETS;
  res.jetSource = 'FAA Aircraft Registry (registry.faa.gov, ReleasableAircraft database, 27 Nov 2026): registrant name = the company. Business jets only.';
  // write only when something other than the time changed, so the site is not republished every run
  const strip = (o) => JSON.stringify({ ...o, updated: 0, jets: o.jets ? { ...o.jets, at: 0 } : null });
  if (strip(res) !== strip(old)) fs.writeFileSync(file, JSON.stringify(res));
  if (companyFile) {
    let oc = {}; try { oc = JSON.parse(fs.readFileSync(companyFile, 'utf8')); } catch {}
    try { const c = await companies([...POPULAR, ...JETS.map((j) => j.sym), ...extraSyms], oc, process.env.FORCE_WATCHDOG ? 4 : 8); if (JSON.stringify(c.by) !== JSON.stringify(oc.by)) fs.writeFileSync(companyFile, JSON.stringify(c)); } catch (e) { log('companies failed', e.message); }
  }
  return res;
}

if (process.argv[1] && process.argv[1].endsWith('watchdog.mjs')) {
  process.env.FORCE_WATCHDOG = '1';
  const st = {};
  await refreshWatchdog(process.argv[2] || '../docs/watchdog.json', process.argv[3] || null, st);
}
