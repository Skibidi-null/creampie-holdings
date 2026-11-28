// Pure-maths tests (no browser): gold buy hint, House PTR parser. Run: node tools/unit.mjs
import { buyStats, goldHint } from '../web/src/goldHint.js';
import { parsePtr } from '../action/ptr.mjs';
const R = []; const check = (n, ok, x = '') => R.push(`${ok ? 'PASS' : 'FAIL'} ${n} ${x}`);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

// fake purchases: 2 g paid 420 (market 390), 2 g paid 550 (market 520), 1 g paid 600 (market 560)
const buys = [{ g: 2, paid: 420, market: 390, date: '2025-03-10' }, { g: 2, paid: 550, market: 520, date: '2026-10-15' }, { g: 1, paid: 600, market: 560, date: '2026-06-01' }];
const st = buyStats(buys, 500);
check('avg cost per gram (weighted)', near(st.avgPaid, (2 * 420 + 2 * 550 + 600) / 5), st.avgPaid.toFixed(2));
check('avg market price on buy days', near(st.avgMarket, (2 * 390 + 2 * 520 + 560) / 5), st.avgMarket.toFixed(2));
check('today vs avg market %', near(st.vsMarket, ((500 - 476) / 476) * 100), st.vsMarket.toFixed(3));
check('cheaper than 2 of 3 buys', st.cheaperThan === 2 && near(st.gramsShare, 3 / 5));
check('lowest / highest buy', st.lowest === 390 && st.highest === 560);
const lowDay = goldHint(buys, 440, { level: 'good', reasons: [{ good: true, text: '2% below its 50-day average' }] }, null);
check('hint: well below your buys + cheap history = good', lowDay.level === 'good' && /below the average market price/.test(lowDay.reasons[0].text), lowDay.title);
const highDay = goldHint(buys, 620, { level: 'wait', reasons: [{ good: false, text: 'Near its 1-year high' }] }, 'down');
check('hint: above all buys + pricey = wait', highDay.level === 'wait' && highDay.reasons.some((r) => /Higher than all 3/.test(r.text)), highDay.title);
const mid = goldHint(buys, 480, null, null);
check('hint: close to your buys = fair', mid.level === 'ok', mid.title);
check('hint: no buys, no history = none', goldHint([], 500, null, null).level === 'none');
check('hint: missing market price falls back to paid', near(buyStats([{ g: 1, paid: 500 }], 450).vsPaid, -10));
check('hint text has no long dashes', ![lowDay, highDay, mid].some((h) => /[–—]/.test(h.title + h.method + h.reasons.map((r) => r.text).join(''))));

// PTR parser on a typical e-filed layout
const sample = `
          JT          ACCELLERON INDS U/ADR                  S              11/10/2026 11/19/2026        $1,001 - $15,000
                      (ACLLY) [ST]
                      F      S     : New

                      Microsoft Corporation - Common          S (partial)      10/27/2026 11/12/2026          $15,001 -
                      Stock (MSFT) [ST]                                                                       $50,000
                      F      S     : New

          SP          U.S. Treasury Note [GS]                 P                10/20/2026 11/05/2026          $50,001 -
                                                                                                              $100,000
`;
const tr = parsePtr(sample);
check('PTR: 3 trades', tr.length === 3, String(tr.length));
check('PTR: ticker, type, owner, amount', tr[0].ticker === 'ACLLY' && tr[0].type === 'sell' && tr[0].owner === 'JT' && tr[0].amount === '$1,001 - $15,000');
check('PTR: wrapped amount + partial sale', tr[1].ticker === 'MSFT' && tr[1].type === 'sell (part)' && tr[1].amount === '$15,001 - $50,000' && tr[1].date === '2026-10-27');
check('PTR: bond without ticker', tr[2].ticker === null && tr[2].kind === 'GS' && tr[2].type === 'buy' && tr[2].amount === '$50,001 - $100,000');
console.log(R.join('\n'));
console.log('FAILS', R.filter((x) => x.startsWith('FAIL')).length, 'of', R.length);
