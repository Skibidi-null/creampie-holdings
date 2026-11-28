// Watchdog (politicians' trades, insider trades, company jets), Notifications choice screen,
// one-tap Watch presets and the "Learn about this company" panel.
import { useState, useEffect, useMemo } from 'preact/hooks';
import { html, Back, Seg, Switch, Sheet, toast, SettingRow } from './ui.js';
import { Icon } from './icons.js';
import { useStore, patch, NOTIFY_DEFAULT } from './store.js';
import { addAlert, watchPresets, describe, KINDS } from './alerts.js';
import { nameOf, fmtPrice, isCrypto, addWatch } from './assets.js';
import { dailyLong } from './data.js';
import { feedback } from './fx.js';
import { enablePush, isNative } from './push.js';
import { RELAY_URL } from './keys.js';
import { agoStr } from './goldScreen.js';

const go = (r) => { location.hash = '#/' + r; };
const usd = (v) => (v == null ? '-' : '$' + Math.round(v).toLocaleString('en-US'));
const dShort = (d) => { if (!d) return ''; const x = new Date(d.length === 10 ? d + 'T12:00:00Z' : d); return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
export const isStock = (sym) => !!sym && !isCrypto(sym) && !/^[.@]/.test(sym) && !/=$/.test(sym) && !/^US\d/.test(sym);

// files written by the online job next to the app (cached for this session, 10 minutes)
const cache = {};
export async function siteFile(name) {
  const c = cache[name];
  if (c && Date.now() - c.at < 600e3) return c.data;
  const urls = location.hostname.endsWith('github.io') ? [name] : ['https://skibidi-null.github.io/creampie-holdings/' + name, name];
  for (const u of urls) { try { const r = await fetch(u + '?t=' + Math.floor(Date.now() / 600e3), { cache: 'no-store' }); if (r.ok) { const data = await r.json(); cache[name] = { at: Date.now(), data }; return data; } } catch {} }
  return null;
}
function useSite(name) { const [d, setD] = useState(cache[name] ? cache[name].data : undefined); useEffect(() => { siteFile(name).then((x) => setD(x || null)); }, [name]); return d; }

// ---------- Watchdog screen ----------
export function WatchdogScreen({ arg }) {
  const s = useStore();
  const wd = useSite('watchdog.json');
  const macro = useSite('macro.json');
  const [tab, setTab] = useState(['politicians', 'insiders', 'jets'].includes(arg) ? arg : 'politicians');
  const [mine, setMine] = useState(false);
  const watched = new Set((s.markets.list || []).map((x) => x.sym));
  const f = (sym) => !mine || watched.has(sym);
  return html`<div class="screen stagger">
    <${Back} title="Watchdog" hint="Public market activity: who is buying and selling" onBack=${() => history.back()} />
    <div style="margin-bottom:10px"><${Seg} options=${[['politicians', 'Politicians'], ['insiders', 'Insiders'], ['jets', 'Company jets']]} value=${tab} onChange=${setTab} /></div>
    ${tab !== 'jets' && html`<div class="row between" style="margin:0 2px 10px"><span class="hint">Only companies on my watchlist</span><${Switch} on=${mine} onChange=${setMine} /></div>`}
    ${wd === undefined && html`<div class="card"><div class="loading"><div class="shimmer"></div></div></div>`}
    ${wd === null && html`<div class="card note warn">Watchdog data is not available right now (the online job has not written it yet, or you are offline).</div>`}
    ${wd && tab === 'politicians' && html`<${Politicians} wd=${wd} f=${f} />`}
    ${wd && tab === 'insiders' && html`<${Insiders} wd=${wd} macro=${macro} f=${f} />`}
    ${wd && tab === 'jets' && html`<${Jets} wd=${wd} />`}
  </div>`;
}

function TradeRow({ t }) {
  const side = /buy/.test(t.type) ? 'buy' : /sell/.test(t.type) ? 'sell' : 'other';
  return html`<div class="wd-row">
    <span class=${`wds ${side}`}>${side === 'buy' ? 'BUY' : side === 'sell' ? 'SELL' : (t.type || '').toUpperCase().slice(0, 5)}</span>
    <div class="grow" style="min-width:0">
      <div style="font-weight:600;font-size:14px">${t.ticker ? html`<a href=${'#/asset/' + encodeURIComponent(t.ticker)}>${t.ticker}</a> · ` : ''}<span style="font-weight:500">${t.asset}</span></div>
      <div class="hint">${t.who}${t.sd ? ` (${t.sd})` : ''}${t.owner && !/^self$/i.test(t.owner) ? ` · ${({ JT: 'joint', SP: 'spouse', DC: 'child' }[t.owner] || t.owner).toLowerCase()}` : ''} · ${t.amount}</div>
      <div class="hint">Traded ${dShort(t.date)} · filed ${dShort(t.filed)} · <a href=${t.url} target="_blank" rel="noopener">filing</a></div>
    </div>
  </div>`;
}
function Politicians({ wd, f }) {
  const h = wd.house || {}, se = wd.senate || {};
  const all = [...(h.trades || []), ...(se.trades || [])].filter((t) => t.kind !== 'GS' && t.kind !== 'CS' && (t.ticker ? f(t.ticker) : true)).sort((a, b) => (b.filed + b.date).localeCompare(a.filed + a.date));
  const [n, setN] = useState(40);
  const scanned = (h.filings || []).filter((x) => x.scanned);
  return html`<div>
    <div class="card" style="padding:4px 14px">${all.length ? all.slice(0, n).map((t) => html`<${TradeRow} t=${t} />`) : html`<div class="empty" style="padding:16px">No trades to show.</div>`}</div>
    ${all.length > n && html`<button class="btn block" onClick=${() => setN(n + 60)}>Show more</button>`}
    ${scanned.length > 0 && html`<div class="card"><b>Paper reports (open the PDF)</b>${scanned.slice(0, 6).map((x) => html`<div class="hint" style="margin-top:6px">${x.name} (${x.sd}) · filed ${dShort(x.filed)} · <a href=${x.url} target="_blank" rel="noopener">PDF</a></div>`)}</div>`}
    <div class="srcline">US House: official Clerk disclosure index and e-filed Periodic Transaction Reports (STOCK Act), read by the online job ${h.at ? agoStr(new Date(h.at).toISOString()) : ''}. Amounts are ranges, as filed. Members have up to 45 days to report, so trades can be weeks old.${h.err ? ` Last try failed: ${h.err}.` : ''}<br />US Senate: ${se.trades && se.trades.length ? `efdsearch.senate.gov, ${agoStr(new Date(se.at).toISOString())}.` : 'not available. The Senate disclosure site blocks automated reading, so Senate trades are missing.'}</div>
  </div>`;
}
function Insiders({ wd, macro, f }) {
  const [side, setSide] = useState('buy');
  const ins = wd.insiders || {};
  const rows = (side === 'buy' ? ins.buys || (macro && macro.insiders) || [] : ins.sells || []).filter((r) => f(r.sym));
  return html`<div>
    <div style="margin-bottom:10px"><${Seg} options=${[['buy', 'Buys'], ['sell', 'Sells']]} value=${side} onChange=${setSide} /></div>
    <div class="card" style="padding:4px 14px">${rows.length ? rows.slice(0, 60).map((r) => html`<div class="wd-row">
      <span class=${`wds ${r.side || side}`}>${(r.side || side) === 'buy' ? 'BUY' : 'SELL'}</span>
      <div class="grow" style="min-width:0"><div style="font-weight:600;font-size:14px"><a href=${'#/asset/' + encodeURIComponent(r.sym)}>${r.sym}</a> · <span style="font-weight:500">${r.company}</span></div>
        <div class="hint">${r.who}${r.title ? ` (${r.title})` : ''}</div>
        <div class="hint">${usd(r.value)}${r.price ? ` at $${r.price}` : ''} · traded ${dShort(r.traded)} · filed ${dShort(r.filed)}</div></div>
    </div>`) : html`<div class="empty" style="padding:16px">Nothing to show.</div>`}</div>
    <div class="srcline">Company officers and big owners must report trades to the SEC (Form 4) within 2 business days. List: OpenInsider (latest buys over $25,000, sells over $100,000), read by the online job ${ins.at ? agoStr(new Date(ins.at).toISOString()) : ''}. Insider sales are often planned in advance or for taxes; buys are usually a stronger signal.</div>
  </div>`;
}
function Jets({ wd }) {
  const j = wd.jets || {};
  const list = wd.jetList || [];
  const apt = (a) => (a ? `${a.code} ${a.city || a.name}` : 'unknown');
  return html`<div>
    <div class="note" style="margin:0 4px 10px">Only aircraft registered to public companies (the company itself is the owner in the official registry). No tracking of private people. Public flight data can be wrong, late or missing.</div>
    ${j.err && html`<div class="card note warn">Flight data not available right now: ${j.err}</div>`}
    ${(j.airborne || []).length > 0 && html`<div class="sect"><span class="h-title">In the air now</span></div><div class="card" style="padding:4px 14px">${j.airborne.map((a) => html`<div class="wd-row"><span class="wds buy">AIR</span><div class="grow"><b>${a.co}</b> <span class="hint">${a.reg}</span><div class="hint">From ${apt(a.from)} · since ${new Date(a.since).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div></div>`)}</div>`}
    <div class="sect"><span class="h-title">Recent flights</span><span class="hint">last 30 days</span></div>
    <div class="card" style="padding:4px 14px">${(j.flights || []).length ? j.flights.slice(0, 50).map((x) => html`<div class="wd-row"><span class="wds other">${x.sym}</span><div class="grow"><b>${x.co}</b> <span class="hint">${x.reg}</span>
      <div style="font-size:13px">${apt(x.from)} → ${apt(x.to)}</div><div class="hint">${new Date(x.start).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} to ${new Date(x.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${x.sure ? '' : ' · airports guessed or unknown'}</div></div></div>`)
      : html`<div class="empty" style="padding:16px">No finished flights recorded yet. The log builds up over time.</div>`}</div>
    <div class="sect"><span class="h-title">Aircraft watched</span><span class="hint">${list.length}</span></div>
    <div class="card" style="padding:8px 14px;font-size:13px">${[...new Set(list.map((x) => x.sym))].map((sym) => { const xs = list.filter((x) => x.sym === sym); return html`<div style="padding:4px 0"><b>${xs[0].co}</b> <a href=${'#/asset/' + sym}>${sym}</a> <span class="hint">${xs.map((x) => x.reg).join(', ')}</span></div>`; })}</div>
    <div class="srcline">Owners: ${wd.jetSource || 'FAA Aircraft Registry'}. Positions: ${j.src || 'OpenSky Network'} (free public ADS-B data), checked about every 10 minutes by the online job${j.at ? `, last ${agoStr(new Date(j.at).toISOString())}` : ''}. Departure and arrival are the nearest airport to the first and last position seen.</div>
  </div>`;
}

// ---------- Notifications: which kinds ----------
const NK = [
  ['price', 'Price levels', 'Above, below, enter or leave a range'],
  ['move', 'Big moves', 'Moves more than X% in a day or a week'],
  ['signal', 'Signal changes', 'The advisor or technical signal changes'],
  ['volume', 'Volume spikes', 'Trading volume far above normal'],
  ['news', 'Company news', 'New headlines about a watched company'],
  ['insider', 'Insider trades', 'Company bosses buy or sell (SEC Form 4)'],
  ['politician', 'Politician trades', 'A US politician reports a trade in it'],
];
export function NotifyScreen() {
  const s = useStore();
  const n = { ...NOTIFY_DEFAULT, ...(s.settings.notify || {}) };
  const set = (k, v) => { patch('settings', { notify: { ...n, [k]: v } }); feedback(v ? 'set' : 'tap'); };
  const count = (k) => (s.alerts || []).filter((a) => a.on && ({ above: 'price', below: 'price', enter: 'price', leave: 'price', move: 'move', score: 'signal', volume: 'volume' }[a.kind] || a.kind) === k).length;
  return html`<div class="screen stagger">
    <${Back} title="Notifications" hint="Choose what you want to hear about" onBack=${() => history.back()} />
    <div class="card">${NK.map(([k, t, h]) => html`<${SettingRow} title=${t} hint=${`${h}${count(k) ? ` · ${count(k)} active` : ''}`}><${Switch} on=${n[k] !== false} onChange=${(v) => set(k, v)} /><//>`)}</div>
    <div class="card">
      <${SettingRow} title="Gold price and news" hint="Gold below your target, big drops, hot news"><${Switch} on=${s.gold.alertsOn} onChange=${(v) => patch('gold', { alertsOn: v })} /><//>
      <${SettingRow} title="Early warnings" hint="Fed, CPI, dollar and fear spikes"><${Switch} on=${s.gold.signalsOn !== false} onChange=${(v) => patch('gold', { signalsOn: v })} /><//>
      <${SettingRow} title="Card bill reminders"><${Switch} on=${s.settings.cardRemind} onChange=${(v) => patch('settings', { cardRemind: v })} /><//>
      <${SettingRow} title="9 pm spending reminder"><${Switch} on=${s.settings.remind9pm} onChange=${(v) => patch('settings', { remind9pm: v })} /><//>
      <${SettingRow} title="Sunday summary"><${Switch} on=${s.settings.sunday !== false} onChange=${(v) => patch('settings', { sunday: v })} /><//>
    </div>
    <div class="btns"><button class="btn holo grow" onClick=${() => go('alerts')}>My alerts</button><button class="btn grow" onClick=${() => go('markets')}>Watch a company</button></div>
    <div class="card" style="margin-top:12px">
      <${SettingRow} title="When the app is closed" hint=${isNative() ? 'Android checks about every 15 minutes' : 'iPhone: an online helper checks about every 10 minutes and sends a push'}>${s.settings.alertsSetup ? html`<span class="tag up">On</span>` : html`<button class="btn sm primary" onClick=${async () => { const r = await enablePush(); toast(r === 'ok' ? 'Notifications on' : r === 'install-first' ? 'Add the app to your Home Screen first' : 'Notifications not allowed', r === 'ok' ? '✓' : '!'); }}>Turn on</button>`}<//>
    </div>
  </div>`;
}

// ---------- one-tap Watch ----------
export function WatchSheet({ sym, px, onClose }) {
  const s = useStore();
  const stock = isStock(sym);
  const [o, setO] = useState({ below: 5, above: 5, move: 3, news: stock, insider: stock, politician: stock, signal: true });
  const [on, setOn] = useState({ below: true, above: true, move: true, news: stock, insider: stock, politician: stock, signal: true });
  const have = (s.alerts || []).filter((a) => a.sym === sym);
  const rows = [
    ['below', `Price drops below`, o.below, 'below', [3, 5, 10, 20]],
    ['above', `Price rises above`, o.above, 'above', [3, 5, 10, 20]],
    ['move', 'Moves more than', o.move, 'in a day', [2, 3, 5, 10]],
    ['signal', 'Signal changes', null, 'Buy, Hold or Sell'],
    ...(stock ? [['news', 'Big news', null, 'new headlines'], ['insider', 'Insider trade', null, 'SEC Form 4'], ['politician', 'Politician trade', null, 'US Congress']] : []),
  ];
  const r = (v) => fmtPrice(v, sym);
  const make = () => {
    const opts = {}; for (const [k] of rows) if (on[k]) opts[k] = o[k] === null ? true : o[k] == null ? true : o[k];
    const list = watchPresets(sym, px, opts).filter((x) => !have.some((h) => h.kind === x.kind && (x.kind !== 'below' && x.kind !== 'above' ? true : h.a === x.a)));
    for (const a of list) addAlert({ ...a, name: nameOf(sym) });
    if (!(s.markets.list || []).some((w) => w.sym === sym)) addWatch({ sym, name: nameOf(sym) });
    feedback('set'); toast(`Watching ${nameOf(sym)}: ${list.length} alert${list.length === 1 ? '' : 's'} set`, 'bell'); onClose();
  };
  return html`<${Sheet} title=${`Watch ${nameOf(sym)}`} onClose=${onClose}>${() => html`
    <div class="hint" style="margin:-4px 2px 10px">Pick what should notify you. You can change or delete each one later in Alerts.</div>
    <div class="card presets" style="padding:4px 14px">${rows.map(([k, t, v, sub, choices]) => html`<div class="item" style="align-items:flex-start">
      <div class="grow"><div class="t1">${t}${v != null ? ` ${v}%` : ''}</div>
        <div class="t2">${k === 'below' && px ? `at ${r(px * (1 - v / 100))}` : k === 'above' && px ? `at ${r(px * (1 + v / 100))}` : sub}</div>
        ${choices && on[k] && html`<div class="chips" style="margin-top:6px">${choices.map((c) => html`<button class=${`chip ${v === c ? 'on' : ''}`} onClick=${() => setO({ ...o, [k]: c })}>${c}%</button>`)}</div>`}
      </div>
      <${Switch} on=${!!on[k]} onChange=${(x) => setOn({ ...on, [k]: x })} />
    </div>`)}</div>
    ${have.length > 0 && html`<div class="hint" style="margin:8px 2px">Already set: ${have.map((a) => describe(a)).join(' · ')}</div>`}
    <button class="btn holo block big" style="margin-top:10px" onClick=${make}><${Icon} n="bell" size=${17} /> Watch</button>
  `}<//>`;
}

// ---------- Learn about this company ----------
const LS = 'cp.company.';
const loadC = (k) => { try { const x = JSON.parse(localStorage.getItem(LS + k)); return x && Date.now() - x.at < 3 * 864e5 ? x : null; } catch { return null; } };
const saveC = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify({ ...v, at: Date.now() })); } catch {} };
async function wiki(name) {
  const q = name.replace(/\b(Inc|Corp|Corporation|Co|Ltd|PLC|Holdings|N\.V|S\.A)\b\.?/gi, '').replace(/[,.]+\s*$/, '').trim();
  const sr = await (await fetch(`https://api.wikimedia.org/core/v1/wikipedia/en/search/page?q=${encodeURIComponent(q + ' company')}&limit=3`)).json();
  const page = (sr.pages || [])[0]; if (!page) return null;
  const j = await (await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.key)}`)).json();
  return j && j.extract ? { title: j.title, desc: j.description || '', text: j.extract, url: (j.content_urls && j.content_urls.mobile && j.content_urls.mobile.page) || `https://en.wikipedia.org/wiki/${page.key}` } : null;
}
async function relayText(u) { if (!RELAY_URL) return null; try { const r = await fetch(`${RELAY_URL}/pub?u=${encodeURIComponent(u)}`); return r.ok ? r.text() : null; } catch { return null; } }
async function cikFor(sym, comp) {
  const c = comp && comp.by && comp.by[sym]; if (c && c.cik) return c.cik;
  const t = await relayText(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(sym)}`);
  try { const h = ((JSON.parse(t).hits || {}).hits || []).find((x) => (x._source.tickers || '').split(/[ ,]+/).includes(sym)); return h ? +h._id : null; } catch { return null; }
}
async function sec(cik) {
  const j = await (await fetch(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`)).json();
  const r = j.filings && j.filings.recent; const out = [];
  if (r) for (let i = 0; i < r.form.length && out.length < 40; i++) if (['10-K', '10-Q', '8-K', '4', '20-F', '6-K', 'DEF 14A'].includes(r.form[i])) out.push({ form: r.form[i], date: r.filingDate[i], url: `https://www.sec.gov/Archives/edgar/data/${cik}/${r.accessionNumber[i].replace(/-/g, '')}/${r.primaryDocument[i]}`, what: r.primaryDocDescription[i] || '' });
  return { name: j.name, sic: j.sicDescription, state: j.stateOfIncorporation, fy: j.fiscalYearEnd, site: j.website || '', filings: out };
}
// history-based range for the next 12 months: every past 1-year return (daily, overlapping)
export function returnRange(bars, years = 1) {
  const n = Math.round(252 * years); if (!bars || bars.length < n + 252) return null;
  const xs = []; for (let i = n; i < bars.length; i++) xs.push(bars[i].close / bars[i - n].close - 1);
  xs.sort((a, b) => a - b);
  const q = (p) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(p * (xs.length - 1))))];
  return { n: xs.length, yrs: +(bars.length / 252).toFixed(1), p10: q(0.1), med: q(0.5), p90: q(0.9), up: xs.filter((x) => x > 0).length / xs.length };
}
export function CompanyPanel({ sym, q }) {
  const comp = useSite('company.json');
  const wd = useSite('watchdog.json');
  const [info, setInfo] = useState(() => loadC(sym) || {});
  const [news, setNews] = useState(null);
  const [bars, setBars] = useState(null);
  const [open, setOpen] = useState(false);
  const name = (q && q.name) || nameOf(sym);
  useEffect(() => { if (!open) return; let ok = true;
    (async () => {
      const next = { ...info };
      if (!next.wiki) try { next.wiki = await wiki(name); } catch {}
      if (!next.sec) try { const cik = await cikFor(sym, comp); if (cik) next.sec = { cik, ...(await sec(cik)) }; } catch {}
      if (ok) { setInfo(next); if (next.wiki || next.sec) saveC(sym, next); }
    })();
    dailyLong(sym).then((b) => ok && setBars(b)).catch(() => ok && setBars([]));
    return () => { ok = false; };
  }, [open, comp === undefined]);
  // news: the job's list for popular companies, else Google News through the relay
  useEffect(() => { if (!open || comp === undefined) return;
    const c = comp && comp.by && comp.by[sym];
    if (c && c.news && c.news.length) { setNews({ src: 'Google News (online job)', at: comp.at2 && comp.at2[sym], items: c.news }); return; }
    relayText(`https://news.google.com/rss/search?q=${encodeURIComponent(`"${name.replace(/\b(Inc|Corp|Corporation|Ltd|PLC)\b\.?/gi, '').trim()}" OR ${sym} stock when:7d`)}&hl=en-US&gl=US&ceid=US:en`).then((x) => {
      if (!x) { setNews({ src: null, items: [] }); return; }
      const d = new DOMParser().parseFromString(x, 'text/xml');
      setNews({ src: 'Google News', at: Date.now(), items: [...d.querySelectorAll('item')].slice(0, 8).map((it) => ({ t: (it.querySelector('title') || {}).textContent, l: (it.querySelector('link') || {}).textContent, s: (it.querySelector('source') || {}).textContent, d: new Date((it.querySelector('pubDate') || {}).textContent).toISOString() })) });
    });
  }, [open, comp === undefined]);
  const rr = useMemo(() => (bars ? returnRange(bars) : null), [bars]);
  const ret = (days) => { if (!bars || bars.length <= days) return null; return bars.at(-1).close / bars[bars.length - 1 - days].close - 1; };
  const ins = [...(((comp && comp.by && comp.by[sym]) || {}).ins || []), ...((wd && wd.insiders) ? [...(wd.insiders.buys || []), ...(wd.insiders.sells || [])].filter((r) => r.sym === sym) : [])]
    .filter((r, i, a) => a.findIndex((x) => x.filed === r.filed && x.who === r.who && x.value === r.value) === i).sort((a, b) => b.filed.localeCompare(a.filed));
  const pol = [...((wd && wd.house && wd.house.trades) || []), ...((wd && wd.senate && wd.senate.trades) || [])].filter((t) => t.ticker === sym);
  const px = q && q.last;
  const P = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`;
  if (!open) return html`<div class="card tap" onClick=${() => setOpen(true)}><div class="row"><span class="tile-ic-lg"><${Icon} n="book" size=${20} /></span><div class="grow"><b style="font-weight:600">Learn about this company</b><div class="hint">What it does, key numbers, news, insider and politician trades, history-based range</div></div><${Icon} n="chevron" size=${16} cls="ice" /></div></div>`;
  return html`<div>
    <div class="sect"><span class="h-title">About ${name}</span><button class="more" onClick=${() => setOpen(false)}>Hide</button></div>
    <div class="card">
      ${info.wiki ? html`<div class="hint" style="margin-bottom:4px">${info.wiki.desc}</div><div style="font-size:14px;line-height:1.5">${info.wiki.text}</div><div class="srcline">Text: Wikipedia, <a href=${info.wiki.url} target="_blank" rel="noopener">${info.wiki.title}</a> (CC BY-SA).</div>` : html`<div class="hint">Loading the description…</div>`}
      ${info.sec && html`<div class="kv" style="margin-top:8px;font-size:13px">
        <span>Industry (SEC)</span><span>${info.sec.sic || '-'}</span>
        ${info.sec.state && html`<span>Registered in</span><span>${info.sec.state}</span>`}
        ${info.sec.fy && html`<span>Financial year ends</span><span>${info.sec.fy.slice(2)}/${info.sec.fy.slice(0, 2)} (day/month)</span>`}
      </div>`}
    </div>
    ${q && html`<div class="card"><span class="label">Key numbers</span><div class="kv" style="margin-top:10px;font-size:13px">
      ${q.mcap && html`<span>Company value (market cap)</span><span>$${q.mcap}</span>`}
      ${q.pe && html`<span>P/E (price ÷ profit per share)</span><span>${q.pe.toFixed(1)}</span>`}
      ${q.fpe && html`<span>P/E on next year's expected profit</span><span>${q.fpe.toFixed(1)}</span>`}
      ${q.rev && html`<span>Sales, last 12 months</span><span>$${q.rev}</span>`}
      ${q.margin && html`<span>Net profit margin</span><span>${q.margin}</span>`}
      ${q.divYield && html`<span>Dividend yield</span><span>${q.divYield}</span>`}
      ${q.beta && html`<span>Beta (swings vs the market)</span><span>${q.beta.toFixed(2)}</span>`}
      ${q.hi52 && px && html`<span>1-year range</span><span>${fmtPrice(q.lo52, sym)} to ${fmtPrice(q.hi52, sym)}</span>`}
      ${[[21, '1 month'], [126, '6 months'], [252, '1 year'], [1260, '5 years']].map(([d, nm]) => ret(d) != null && html`<span>Change, ${nm}</span><span class=${ret(d) >= 0 ? 'up' : 'down'}>${P(ret(d))}</span>`)}
    </div><div class="srcline">Quote fields: CNBC (free, unofficial), live. Price history: CNBC daily bars.</div></div>`}
    ${rr && px && html`<div class="card"><span class="label">Where it could be in a year (from its own history)</span>
      <div class="scen" style="grid-template-columns:1fr 1fr 1fr"><div><div class="l">Weak year</div><div class="v down">${fmtPrice(px * (1 + rr.p10), sym)}</div><div class="d">${P(rr.p10)}</div></div><div><div class="l">Middle</div><div class="v">${fmtPrice(px * (1 + rr.med), sym)}</div><div class="d">${P(rr.med)}</div></div><div><div class="l">Strong year</div><div class="v up">${fmtPrice(px * (1 + rr.p90), sym)}</div><div class="d">${P(rr.p90)}</div></div></div>
      <div class="note" style="margin-top:8px">Method: we took every 12-month period in the last ${rr.yrs} years of daily prices (${rr.n} periods) and applied the 10th, 50th and 90th percentile return to today's price. It was up after a year ${Math.round(rr.up * 100)}% of the time. An estimate from the past only: not advice and not a forecast. Companies change and history does not repeat exactly.</div></div>`}
    <div class="sect"><span class="h-title">Recent news</span></div>
    <div class="card" style="padding:6px 14px">${!news ? html`<div class="empty" style="padding:12px">Loading…</div>` : news.items.length ? news.items.slice(0, 6).map((n) => html`<a class="news" href=${n.l} target="_blank" rel="noopener"><div class="hint" style="margin-bottom:3px">${n.s} · ${agoStr(n.d)}</div><div style="font-weight:600;font-size:14px">${n.t}</div></a>`) : html`<div class="empty" style="padding:12px">${news.src === null ? 'News for this company is not available yet (it is collected for popular companies and for companies you watch).' : 'No news in the last 7 days.'}</div>`}</div>
    ${news && news.src && html`<div class="srcline">News: ${news.src}${news.at ? `, ${agoStr(new Date(news.at).toISOString())}` : ''}.</div>`}
    <div class="sect"><span class="h-title">Insider trades</span><span class="hint">SEC Form 4</span></div>
    <div class="card" style="padding:4px 14px">${ins.length ? ins.slice(0, 8).map((r) => html`<div class="wd-row"><span class=${`wds ${r.side}`}>${r.side === 'buy' ? 'BUY' : 'SELL'}</span><div class="grow"><div style="font-size:13.5px">${r.who}${r.title ? ` (${r.title})` : ''}</div><div class="hint">${usd(r.value)}${r.price ? ` at $${r.price}` : ''} · ${dShort(r.traded)}</div></div></div>`)
      : html`<div class="empty" style="padding:12px">${comp && comp.by && comp.by[sym] ? 'No insider buys or sells in the last year.' : 'Not collected for this company yet.'}</div>`}</div>
    ${info.sec && info.sec.filings.some((f) => f.form === '4') && html`<div class="srcline">Latest Form 4 filings at the SEC: ${info.sec.filings.filter((f) => f.form === '4').slice(0, 5).map((f) => html`<a href=${f.url} target="_blank" rel="noopener">${dShort(f.date)}</a> `)}</div>`}
    ${pol.length > 0 && html`<div class="sect"><span class="h-title">US politicians' trades</span></div><div class="card" style="padding:4px 14px">${pol.slice(0, 6).map((t) => html`<${TradeRow} t=${t} />`)}</div>`}
    ${info.sec && html`<div class="sect"><span class="h-title">Official filings</span><span class="hint">SEC EDGAR</span></div>
      <div class="card" style="padding:6px 14px;font-size:13px">${info.sec.filings.filter((f) => f.form !== '4').slice(0, 6).map((f) => html`<div style="padding:5px 0"><a href=${f.url} target="_blank" rel="noopener"><b>${f.form}</b></a> <span class="hint">${dShort(f.date)} · ${{ '10-K': 'yearly report', '10-Q': 'quarterly report', '8-K': 'important event', '20-F': 'yearly report (foreign)', '6-K': 'report (foreign)', 'DEF 14A': 'shareholder meeting' }[f.form] || f.what}</span></div>`)}</div>`}
  </div>`;
}
