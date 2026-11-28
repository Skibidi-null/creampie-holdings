// Fake data in the OLD format (as saved by v1 / v2.0.x) for migration tests. No real data.
// node tools/seed-old.mjs out.json [v1|v2]
import fs from 'node:fs';
import crypto from 'node:crypto';
const [out = 'seed-old.json', ver = 'v1'] = process.argv.slice(2);
const pin = crypto.createHash('sha256').update('cph:2468').digest('hex');
const ym = new Date().toISOString().slice(0, 7);
const prev = (() => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
const d = (m, day) => `${m}-${String(day).padStart(2, '0')}`;
const data = {
  created: '2026-11-13',
  accounts: [
    { id: 'main', name: 'Main bank', cur: 'PLN', kind: 'bank', opening: 1200, icon: '🏦' },
    { id: 'savings', name: 'Savings', cur: 'PLN', kind: 'savings', opening: 4000, icon: '🔒' },
    { id: 'cash', name: 'Cash', cur: 'PLN', kind: 'cash', opening: 90, icon: '💵' },
    { id: 'acc_rev', name: 'Phone bank', cur: 'PLN', kind: 'bank', opening: 300, icon: '📱' },
    { id: 'acc_aed', name: 'Travel cash', cur: 'AED', kind: 'cash', opening: 500, icon: '💵' },
  ],
  txns: [
    { id: 't1', t: 'exp', amt: 54.2, cat: 'groceries', from: 'main', date: d(ym, 2), note: 'Biedronka' },
    { id: 't2', t: 'exp', amt: 31.5, cat: 'dining', from: 'card', date: d(ym, 3), note: 'Kebab' },
    { id: 't3', t: 'exp', amt: 1800, cat: 'rent', from: 'main', date: d(ym, 5), note: 'Rent', rec: 'r1' },
    { id: 't4', t: 'inc', amt: 5200, cat: 'salary', to: 'main', date: d(ym, 1), note: '' },
    { id: 't5', t: 'xfer', amt: 500, from: 'main', to: 'savings', date: d(ym, 6), note: '' },
    { id: 't6', t: 'exp', amt: 12, cat: 'coffee', from: 'cash', date: d(ym, 7), note: '' },
    { id: 't7', t: 'exp', amt: 80, cat: 'c_custom1', from: 'acc_rev', date: d(ym, 8), note: 'Gaming' },
    { id: 't8', t: 'xfer', amt: 640, from: 'main', to: 'card', date: d(ym, 9), note: 'Card bill paid' },
    { id: 't9', t: 'fout', amt: 100, from: 'cash', friend: 'f1', date: d(ym, 10), note: 'lent', kind: 'lend' },
    { id: 't10', t: 'exp', amt: 60, cat: 'taxi', from: 'acc_aed', date: d(prev, 20), note: 'Airport taxi' },
    { id: 't11', t: 'exp', amt: 45, cat: 'dining', from: 'card', date: d(prev, 21), note: '' },
    { id: 't12', t: 'gold', amt: 1100, from: 'main', date: d(prev, 15), note: '2.00 g gold' },
    { id: 't13', t: 'adj', amt: -3.2, to: 'cash', date: d(prev, 28), note: '' },
  ],
  card: { on: true, name: 'Blue card', limit: 5000, opening: 900, dueDay: 25, target: 2000 },
  friends: [{ id: 'f1', name: 'Ali', emoji: '🧑' }],
  gold: { buys: [
    { id: 'g1', date: '2025-03-10', g: 2, paid: 420, market: 390, note: 'bar', txn: null },
    { id: 'g2', date: d(prev, 15), g: 2, paid: 550, market: 520, note: 'coin', txn: 't12' },
    { id: 'g3', date: '2026-06-01', g: 1, paid: 600, market: 560, note: '' },
  ], below: 480, dropPct: 2, alertsOn: true, newsOn: true, goalGrams: 20, sellSpread: 4 },
  budget: { monthly: 4000, cats: { dining: 400, groceries: 900 } },
  recurring: [{ id: 'r1', name: 'Rent', amt: 1800, cat: 'rent', from: 'main', day: 5, last: ym }],
  goals: [{ id: 'gl1', name: 'Holiday', target: 8000, saved: 1500 }],
  cats: {
    exp: [
      { id: 'groceries', name: 'Groceries', icon: '🛒', group: 'Daily living' }, { id: 'dining', name: 'Dining out', icon: '🍽️', group: 'Personal' },
      { id: 'coffee', name: 'Coffee & snacks', icon: '☕', group: 'Personal' }, { id: 'taxi', name: 'Fuel / Taxi', icon: '🚕', group: 'Transport' },
      { id: 'rent', name: 'Rent', icon: '🏠', group: 'Housing' }, { id: 'misc', name: 'Miscellaneous', icon: '📦', group: 'Other' },
      { id: 'c_custom1', name: 'Gaming', icon: '🎮', group: 'Custom' },
    ],
    inc: [{ id: 'salary', name: 'Salary', icon: '💼' }, { id: 'other_in', name: 'Other income', icon: '💰' }],
  },
  zakat: { nisab: 'gold', countOwed: true, hawl: '2026-03-01', other: 0, debts: 0 },
  settings: { privacy: false, pin, remind9pm: true, cardRemind: true, onboarded: true, alertsSetup: true },
  rates: { PLN: 1, USD: 3.65, EUR: 4.24, AED: 0.99, GBP: 4.8, INR: 0.043, at: 1 },
  markets: { list: [{ sym: '@GC.1', name: 'Gold' }, { sym: 'BTC-USD', name: 'Bitcoin' }, { sym: 'AAPL', name: 'Apple' }], alerts: { 'BTC-USD': { above: 250000 }, AAPL: { below: 150 } }, alertsOn: true },
};
if (ver === 'v2') {
  data.v = 2;
  data.alerts = [{ id: 'al1', sym: 'BTC-USD', name: 'Bitcoin', kind: 'above', a: 250000, once: false, on: true, sound: true, vib: true, made: 1 }];
  Object.assign(data.settings, { cur: 'PLN', curSec: {}, mute: false, quiet: { on: true, from: 23, to: 7 }, autoLock: 60 });
  data.nwHist = [{ d: '2026-11-20', v: 9000 }];
}
fs.writeFileSync(out, JSON.stringify(data));
console.log('wrote', out, ver);
