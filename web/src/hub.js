// "More": every feature in one place.
import { html } from './ui.js';
import { Icon } from './icons.js';
import { useState } from 'preact/hooks';
import { useStore, catOf, placeName, CARD } from './store.js';
import { txnLabel } from './activity.js';
import { sheets, Money } from './ui.js';
import { niceDate } from './util.js';
import { T212 } from './t212.js';
import { feedback } from './fx.js';

const go = (r) => { feedback('tap'); location.hash = '#/' + r; };
const GROUPS = [
  ['Markets and advisor', [
    ['spark', 'Advisor', 'advisor'], ['globe', 'World', 'world'], ['sun', 'Morning brief', 'world/brief'], ['bell', 'Alerts', 'alerts'],
    ['coin', 'Gold', 'gold'], ['calendar', 'Calendar', 'world/cal'], ['bank', 'Central banks', 'world/banks'], ['link', 'Correlation', 'world/links'],
    ['crown', 'Big funds (COT)', 'world/funds'], ['search', 'Screener', 'screener'], ['receipt2', 'Earnings', 'earnings'], ['users', 'Insiders and 13F', 'insiders'],
    ['flask', 'Backtester', 'backtest'], ['clock', 'Session clock', 'world/now'], ['news', 'News', 'news'], ['eye', 'Watchdog', 'watchdog'],
  ]],
  ['Investing', [
    ['pie', 'Portfolio', 'portfolio'], ['chart', 'Net worth', 'networth'], ['scale', 'Benchmark', 'benchmark'], ['shield', 'Risk check', 'riskcheck'],
    ['drop', 'Dividends', 'dividends'], ['calc', 'Polish tax', 'tax'], ['target', 'Freedom number', 'freedom'], ['repeat', 'DCA plan', 'dca'],
    ['zap', 'What if', 'whatif'], ['book', 'Trade journal', 'journal'], ['candle', 'Practice trading', 'practice'], ['lock', 'Risk guard', 'guard'],
    ['receipt', 'Fee tracker', 'fees'], ['swap', 'Trading 212', 'broker'],
  ]],
  ['Money', [
    ['budget', 'Budget', 'budget'], ['receipt', 'Activity', 'activity'], ['wallet', 'Accounts', 'accounts'], ['card', 'Credit card', 'card'],
    ['repeat', 'Bills and subs', 'bills'], ['target', 'Goals', 'goals'], ['users', 'Friends', 'friends'], ['bars', 'History', 'history'],
    ['calendar', 'Month summary', 'summary'], ['moon', 'Zakat', 'zakat'], ['swap', 'Converter', 'convert'],
  ]],
  ['App', [['settings', 'Settings', 'settings'], ['bell', 'Notifications', 'notify'], ['save', 'Backup', 'backup'], ['pulse', 'Data health', 'health']]],
];
// extra entries only found by search: [icon, name, route, words]
const EXTRA = [
  ['coin', 'Gold price today', 'gold', 'live spot gram ounce zloty pln'],
  ['bell', 'Gold alerts', 'gold/alerts', 'gold price alert notify drop below'],
  ['coin', 'Gold: good time to buy?', 'gold/today', 'buy timing hint average cost purchases'],
  ['news', 'Gold news and mining news', 'gold/news', 'gold mining miners news headlines'],
  ['bars', 'Gold history since 1971', 'gold/learn', 'gold history 1980 2011 2013 2020 rally crash learn'],
  ['bank', 'Fed scenario: what gold did after rate moves', 'gold/learn', 'fed federal reserve rates raise cut hike gold scenario'],
  ['chart', 'Gold price chart', 'gold/today', 'gold chart candles'],
  ['clock', 'Gold history: cheapest months, dips', 'gold/history', 'gold seasonality dips yearly low high'],
  ['spark', 'Gold drivers', 'gold/drivers', 'gold dollar yields rates inflation factors'],
  ['calendar', 'Gold events', 'gold/events', 'fed cpi jobs calendar'],
  ['users', 'Politicians trades (US Congress)', 'watchdog/politicians', 'congress senate house stock act members trades'],
  ['users', 'Company insider trades', 'watchdog/insiders', 'insider form 4 sec buy sell'],
  ['globe', 'Company jets', 'watchdog/jets', 'jet aircraft plane flights corporate'],
  ['pie', 'Spending pie', 'activity', 'pie chart where money goes expenses month'],
  ['card', 'Spending by payment method', 'activity', 'paid with card cash bank pie'],
  ['edit', 'Rename "Paid with" or add a card', 'settings', 'rename account card cash paid with add'],
  ['edit', 'Expense types (categories)', 'settings', 'category rename add custom icon type'],
  ['bell', 'Watch a company (notifications)', 'markets', 'watch company notifications preset'],
];
const norm = (x) => String(x || '').toLowerCase();
export function searchAll(s, q) {
  const w = norm(q).trim(); if (!w) return [];
  const words = w.split(/\s+/);
  const hit = (txt) => { const t = norm(txt); return words.every((x) => t.includes(x)); };
  const out = [];
  const seen = new Set();
  for (const [g, items] of GROUPS) for (const [ic, nm, r] of items) if (hit(nm + ' ' + g + ' ' + r)) { out.push({ kind: 'Screen', ic, title: nm, sub: g, go: r }); seen.add(nm); }
  for (const [ic, nm, r, kw] of EXTRA) if (!seen.has(nm) && hit(nm + ' ' + kw)) out.push({ kind: 'Feature', ic, title: nm, sub: 'Open', go: r });
  for (const w0 of s.markets.list || []) if (hit(w0.name + ' ' + w0.sym)) out.push({ kind: 'Watched', ic: 'chart', title: w0.name || w0.sym, sub: w0.sym, go: 'asset/' + encodeURIComponent(w0.sym) });
  for (const a of s.accounts) if (hit(a.name + ' account paid with')) out.push({ kind: 'Paid with', ic: 'wallet', title: a.name, sub: 'Entries paid with this', go: 'activity/' + encodeURIComponent('acc:' + a.id) });
  if (s.card.on && hit(s.card.name + ' card paid with')) out.push({ kind: 'Paid with', ic: 'card', title: s.card.name, sub: 'Entries on the card', go: 'activity/' + encodeURIComponent('acc:' + CARD) });
  for (const c of s.cats.exp) if (hit(c.name + ' ' + (c.group || '') + ' category type')) out.push({ kind: 'Category', ic: 'pie', title: `${c.icon} ${c.name}`, sub: 'All entries of this type', go: 'activity/' + encodeURIComponent('cat:' + c.id) });
  for (const al of s.alerts || []) if (hit((al.name || al.sym) + ' alert')) { out.push({ kind: 'Alert', ic: 'bell', title: `${al.name || al.sym} alerts`, sub: 'Open', go: 'alerts/' + encodeURIComponent(al.sym) }); break; }
  const tx = [...s.txns].sort((a, b) => b.date.localeCompare(a.date)).filter((t) => { const L = txnLabel(s, t); return hit(L.title + ' ' + L.sub + ' ' + (t.note || '') + ' ' + (t.detail || '') + ' ' + t.amt + ' ' + t.date); });
  for (const t of tx.slice(0, 12)) { const L = txnLabel(s, t); out.push({ kind: 'Entry', em: L.icon, title: L.title, sub: `${niceDate(t.date)} · ${L.sub}`, txn: t, amt: L.sign ? L.sign * t.amt : t.amt, cur: L.cur }); }
  if (tx.length > 12) out.push({ kind: 'Entry', ic: 'search', title: `See all ${tx.length} matching entries`, sub: 'Activity', go: 'activity', q: w });
  return out;
}
export function Hub() {
  const s = useStore();
  const [q, setQ] = useState(() => { try { return sessionStorage.getItem('cp.hubq') || ''; } catch { return ''; } });
  const setQuery = (v) => { setQ(v); try { sessionStorage.setItem('cp.hubq', v); } catch {} };
  const res = q.trim() ? searchAll(s, q) : null;
  const open = (r) => { feedback('tap'); if (r.txn) sheets.open({ edit: r.txn }); else go(r.go); };
  return html`<div class="screen stagger">
    <div class="top"><div class="grow"><div class="h-title">Everything</div><div class="hint">${T212.connected ? `Trading 212 ${T212.env === 'live' ? 'LIVE' : 'Practice'} connected` : 'All tools and screens'}</div></div>
      <button class="iconbtn" onClick=${() => go('settings')} aria-label="Settings"><${Icon} n="settings" size=${18} /></button></div>
    <div class="searchbox"><${Icon} n="search" size=${17} /><input class="input" type="search" placeholder="Search: gold, rent, Revolut, alerts…" value=${q} onInput=${(e) => setQuery(e.target.value)} aria-label="Search" />${q && html`<button class="x" onClick=${() => setQuery('')} aria-label="Clear"><${Icon} n="x" size=${15} /></button>`}</div>
    ${res && html`<div class="card" style="padding:4px 12px">${res.length ? res.slice(0, 40).map((r) => html`<button class="item" onClick=${() => open(r)}>
      <span class="em">${r.em ? r.em : html`<${Icon} n=${r.ic} size=${18} />`}</span>
      <div class="grow"><div class="t1">${r.title}</div><div class="t2">${r.kind} · ${r.sub}</div></div>
      ${r.txn ? html`<${Money} v=${r.amt} cur=${r.cur} cls="amt" />` : html`<${Icon} n="chevron" size=${15} cls="ice" />`}
    </button>`) : html`<div class="empty" style="padding:16px">Nothing found for "${q}"</div>`}</div>`}
    ${!res && GROUPS.map(([g, items]) => html`<div class="sect"><span class="h-title">${g}</span></div>
      <div class="tiles four">${items.map(([ic, nm, r]) => html`<button class="tile" onClick=${() => go(r)}><div class="ic"><${Icon} n=${ic} size=${18} /></div><div class="nm">${nm}</div></button>`)}</div>`)}
  </div>`;
}
