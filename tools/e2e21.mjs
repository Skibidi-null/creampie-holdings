// v2.1 tests: migration safety with old-format data, search, rename keeps links, custom category,
// payment-method pie, watch presets, gold card, new screens. Fake data only.
// Usage: serve docs/ then: node tools/e2e21.mjs http://localhost:PORT/ outDir seed-old.json [webkit]
import fs from 'node:fs';
const [base, out, seedFile, engine] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const seed = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
let b, p;
if (engine === 'webkit') {
  const { webkit } = await import(process.env.PW_PATH || 'playwright-core');
  b = await webkit.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1' });
  p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
} else {
  const puppeteer = (await import('puppeteer-core')).default;
  b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  p = await b.newPage();
  await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' });
  p.on('dialog', (d) => d.accept());
}
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const R = []; const check = (n, ok, x = '') => { R.push(`${ok ? 'PASS' : 'FAIL'} ${n} ${x}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = () => p.evaluate(() => document.body.innerText);
const click = (t, sel = 'button') => p.evaluate(([t, sel]) => { const a = [...document.querySelectorAll(sel)]; const el = a.find((x) => x.innerText.trim() === t) || a.find((x) => x.innerText.trim().includes(t)); if (el) { el.click(); return true; } return false; }, [t, sel]);
const typeIn = (sel, v) => p.evaluate(([sel, v]) => { const el = document.querySelector(sel); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [sel, v]);
const go = async (h, ms = 2200) => { await p.evaluate((h) => { location.hash = h; }, h); await wait(ms); };
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const stored = () => p.evaluate(() => { window.dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('cp.data.v1')); });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

await p.goto(base + 'manifest.webmanifest');
await p.evaluate((d) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('cp.data.v1', d); }, JSON.stringify(seed));
await p.goto(base + 'index.html#/home'); await wait(4000);
// PIN lock (old PIN must still work)
check('PIN lock shown', (await text()).includes('PIN') || (await p.evaluate(() => !!document.querySelector('.lock'))));
for (const k of '2468') { await click(k, '.pad button'); await wait(150); }
await wait(2500);
check('old PIN unlocks', await p.evaluate(() => !document.querySelector('.lock')));

// ---------- migration: every old record survives unchanged ----------
const st = await stored();
const byId = new Map(st.txns.map((t) => [t.id, t]));
const txOk = seed.txns.every((t) => byId.has(t.id) && Object.entries(t).every(([k, v]) => same(byId.get(t.id)[k], v)));
check('migration: all old entries kept unchanged', txOk && st.txns.length >= seed.txns.length, `${st.txns.length} entries`);
check('migration: accounts kept (ids, names, balances)', seed.accounts.every((a) => { const x = st.accounts.find((y) => y.id === a.id); return x && Object.entries(a).every(([k, v]) => same(x[k], v)); }));
check('migration: gold buys kept', same(st.gold.buys, seed.gold.buys) && st.gold.below === seed.gold.below);
check('migration: card, budget, bills, goals, friends, zakat kept', ['budget', 'recurring', 'goals', 'friends', 'zakat'].every((k) => same(st[k], seed[k])) && Object.entries(seed.card).every(([k, v]) => same(st.card[k], v)));
check('migration: categories kept (incl. custom)', seed.cats.exp.every((c) => st.cats.exp.some((x) => x.id === c.id && x.name === c.name && x.icon === c.icon)));
check('migration: PIN and settings kept', st.settings.pin === seed.settings.pin && st.settings.remind9pm === true && st.settings.onboarded === true);
check('migration: notify defaults added', st.settings.notify && st.settings.notify.price === true && st.settings.notify.insider === true);
check('migration: old alerts kept and listed', same(st.markets.alerts, seed.markets.alerts) && (seed.v === 2 ? st.alerts.some((a) => a.id === 'al1') : st.alerts.filter((a) => ['BTC-USD', 'AAPL'].includes(a.sym)).length >= 2));
await go('#/activity', 2000); let t = await text();
check('old entries show in Activity', t.includes('Biedronka') && t.includes('Kebab') && t.includes('Gaming'));
await go('#/accounts', 1500); t = await text();
check('old accounts show', t.includes('Phone bank') && t.includes('Travel cash'));
await go('#/gold', 3000); t = await text();
check('old gold buys show', t.includes('2,00 g at 420') || t.includes('2.00 g at 420') || /2[.,]00 g at 420/.test(t));

// ---------- Home gold card ----------
await go('#/home', 3500); t = await text();
check('home gold card', /gold · live/i.test(t) && /\/oz/.test(t) && /(good time|fair price|pricey)/i.test(t));
await shot('home');
await p.evaluate(() => { const c = document.querySelector('.goldcard'); c && c.scrollIntoView({ block: 'center' }); }); await wait(400); await shot('home_goldcard');

// ---------- search in More ----------
await go('#/more', 1500);
await typeIn('.searchbox input', 'gold'); await wait(600); t = await text();
check('search "gold" lists screens and features', t.includes('Gold alerts') && t.includes('Gold history') && t.includes('Screen'));
await shot('search_gold');
await typeIn('.searchbox input', 'biedronka'); await wait(500); t = await text();
check('search finds an entry', t.includes('Biedronka') && t.includes('Entry'));
await typeIn('.searchbox input', 'phone bank'); await wait(500);
check('search finds a Paid with place', (await text()).includes('Paid with'));
await typeIn('.searchbox input', 'gaming'); await wait(500);
await click('Gaming', '.card .item'); await wait(1500); t = await text();
check('tap category result filters Activity', t.includes('Only:') && t.includes('Gaming'));
await go('#/more', 800); await typeIn('.searchbox input', 'apple'); await wait(500);
check('search finds watched asset', (await text()).includes('Watched'));
await typeIn('.searchbox input', ''); await wait(300);

// ---------- rename a Paid with place from Add expense ----------
await go('#/home', 1500);
await p.evaluate(() => document.querySelector('.orb').click()); await wait(500);
await click('Add expense'); await wait(900);
await click('Rename or add', '.sheet button'); await wait(600);
await p.evaluate(() => { const it = [...document.querySelectorAll('.sheet .item')].find((x) => x.innerText.includes('Phone bank')); it.querySelector('button').click(); }); await wait(400);
await typeIn('.sheet input.input', 'Phone bank card'); await wait(200);
await click('Save', '.sheet button'); await wait(500);
// add a new place
await click('Add a new place', '.sheet button'); await wait(400);
await typeIn('.sheet input.input', 'Wise'); await wait(200); await click('Save', '.sheet button'); await wait(500);
await click('Done', '.sheet button'); await wait(500);
let s2 = await stored();
check('rename keeps id and entries linked', s2.accounts.find((a) => a.id === 'acc_rev').name === 'Phone bank card' && s2.txns.find((x) => x.id === 't7').from === 'acc_rev' && s2.accounts.some((a) => a.name === 'Wise'));
// custom category with icon, then expense with detail
await click('Edit types', '.sheet button'); await wait(500);
await click('Add your own type', '.sheet button'); await wait(400);
await typeIn('.sheet input.input', 'Money sent home'); await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet .iconpick .chip')].find((x) => x.innerText.includes('🕌')); b && b.click(); }); await wait(200);
await click('Family', '.sheet button'); await click('Save', '.sheet button'); await wait(500);
// rename an existing default category
await p.evaluate(() => { const it = [...document.querySelectorAll('.sheet .item')].find((x) => x.innerText.includes('Coffee & snacks')); it.querySelector('button').click(); }); await wait(300);
await typeIn('.sheet input.input', 'Coffee'); await click('Save', '.sheet button'); await wait(400);
await click('Done', '.sheet button'); await wait(500);
s2 = await stored();
const nc = s2.cats.exp.find((c) => c.name === 'Money sent home');
check('custom category added (icon, group)', !!nc && nc.icon === '🕌' && nc.group === 'Family' && nc.custom === true);
check('rename category keeps id + entries', s2.cats.exp.find((c) => c.id === 'coffee').name === 'Coffee' && s2.txns.find((x) => x.id === 't6').cat === 'coffee');
await typeIn('.sheet .amount input', '250'); await wait(200);
await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet .cat')].find((x) => x.innerText.includes('Money sent home')); b && b.click(); }); await wait(200);
await p.evaluate(() => { const i = [...document.querySelectorAll('.sheet input.input')].find((x) => /detail/i.test(x.placeholder || '') || /kebab/.test(x.placeholder || '')); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'for mum'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200);
await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet .chip')].find((x) => x.innerText.includes('Phone bank card')); b && b.click(); }); await wait(200);
await shot('add_expense');
await click('Save it', '.sheet button'); await wait(1200);
s2 = await stored();
const nt = s2.txns.find((x) => x.amt === 250);
check('expense with custom type + detail saved', !!nt && nt.cat === nc.id && nt.detail === 'for mum' && nt.from === 'acc_rev');
check('old entries untouched after edits', seed.txns.every((t0) => { const x = s2.txns.find((y) => y.id === t0.id); return x && Object.entries(t0).every(([k, v]) => same(x[k], v)); }));

// ---------- expenses pie: by type and by payment method ----------
await go('#/activity', 1800);
t = await text(); check('activity pie by type', /where the money went/i.test(t) && t.includes('Rent') && t.includes('Groceries'));
await click('Paid with', '.seg button'); await wait(600); t = await text();
check('activity pie by payment method', t.includes('Main bank') && t.includes('Blue card') && t.includes('Phone bank card'));
await p.evaluate(() => { const li = [...document.querySelectorAll('.legend .li')].find((x) => x.innerText.includes('Blue card')); li && li.click(); }); await wait(600); t = await text();
check('tap payment method shows details', t.includes('Share of spending') && t.includes('Kebab'));
await p.evaluate(() => { const c = [...document.querySelectorAll('.card')].find((x) => /where the money went/i.test(x.innerText)); c && c.scrollIntoView(); }); await wait(300); await shot('activity_pie_paidwith');

// ---------- watch presets ----------
await go('#/asset/AAPL', 6000);
await click('Watch'); await wait(800);
await shot('watch_sheet');
await click('Watch', '.sheet button.holo'); await wait(1000);
s2 = await stored();
const kinds = s2.alerts.filter((a) => a.sym === 'AAPL').map((a) => a.kind);
const px = await p.evaluate(() => null);
check('watch presets create the right alerts', ['below', 'above', 'move', 'score', 'news', 'insider', 'politician'].every((k) => kinds.includes(k)), kinds.join(','));
const bl = s2.alerts.find((a) => a.sym === 'AAPL' && a.kind === 'below' && a.preset === 'below');
const ab = s2.alerts.find((a) => a.sym === 'AAPL' && a.kind === 'above' && a.preset === 'above');
check('preset levels are -5% / +5%', bl && ab && Math.abs(ab.a / bl.a - 1.05 / 0.95) < 0.01, bl && ab ? `${bl.a} / ${ab.a}` : '');
await click('Learn about this company', '.card.tap'); await wait(6000); t = await text();
check('company panel opens', /key numbers/i.test(t) && /where it could be in a year/i.test(t) && /recent news/i.test(t) && /wikipedia/i.test(t), (/insider trades/i.test(t) ? 'insiders ok' : 'no insiders'));
await p.evaluate(() => { const c = [...document.querySelectorAll('.sect')].find((x) => x.innerText.includes('About')); c && c.scrollIntoView(); }); await wait(500); await shot('company_panel');
await p.evaluate(() => window.scrollBy(0, 900)); await wait(300); await shot('company_panel2');

// ---------- new screens ----------
for (const r of ['watchdog', 'watchdog/insiders', 'watchdog/jets', 'notify', 'gold/learn', 'gold/news', 'gold/alerts']) {
  const before = errs.length; await go('#/' + r, 3000); t = await text();
  check('route ' + r, errs.length === before && t.length > 60 && !/undefined|NaN|\[object Object\]/.test(t), errs.length > before ? errs.at(-1) : (/undefined|NaN|\[object Object\]/.exec(t) || [''])[0]);
  await shot(r.replace('/', '_'));
}
await go('#/gold/learn', 2500);
await click('Raise', '.seg button'); await wait(300); await click('0.50 points'); await wait(300); t = await text();
check('Fed scenario shows history stats', /raises rates by 0.50/.test(t) && t.includes('Times this happened'));
await shot('gold_learn_fed');
await go('#/notify', 1500);
await p.evaluate(() => [...document.querySelectorAll('.row')].find((x) => x.innerText.includes('Insider trades')).querySelector('.switch').click()); await wait(500);
s2 = await stored();
check('notification kind switch saved', s2.settings.notify.insider === false);
console.log(R.join('\n'));
console.log('FAILS', R.filter((x) => x.startsWith('FAIL')).length, 'of', R.length);
console.log('PAGE ERRORS', JSON.stringify([...new Set(errs)]));
await b.close();
