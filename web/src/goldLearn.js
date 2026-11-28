// Gold learning: the big moves since 1971 and their causes, yearly returns, and a Fed scenario tool
// built from history (web/src/playbook.json, made by tools/playbook.mjs). Estimates from the past only.
import { useState } from 'preact/hooks';
import { html, Seg } from './ui.js';
import PB from './playbook.json';

// Written from widely documented history. Prices are approximate US dollars per troy ounce.
export const ERAS = [
  ['1971 to 1974', 'The gold standard ends', 'In August 1971 the US stopped swapping dollars for gold at $35 an ounce. Gold could now float. With the 1973 oil shock and fast inflation it rose to about $185 by the end of 1974.'],
  ['1975 to 1976', 'A sharp drop', 'Inflation eased for a while, the US Treasury and the IMF sold gold, and Americans (allowed to own gold again from 1975) bought less than expected. Gold fell almost by half, to about $105 in 1976.'],
  ['1977 to Jan 1980', 'The great bubble', 'Inflation went above 10%, oil prices doubled after the Iran revolution, and the Soviet Union invaded Afghanistan. Real interest rates were negative. Gold hit about $850 in January 1980, more than 20 times its 1971 price.'],
  ['1980 to 1999', 'Twenty hard years', 'Fed chair Paul Volcker raised rates to near 20% to beat inflation. Bonds paid well above inflation, stocks boomed and central banks sold gold. Gold drifted down to about $250 in 1999, under a third of its 1980 peak, and much less after inflation.'],
  ['1999', 'Central banks agree to sell less', 'After the Bank of England sold half its gold near the bottom, European central banks signed the Washington Agreement (1999) to limit their sales. Many see this as the floor of the long bear market.'],
  ['2001 to 2011', 'A ten-year bull run', 'The dot-com crash, 9/11, a weaker dollar, the first gold ETFs (2003 to 2004) that made buying easy, strong demand from China and India, then the 2008 financial crisis, near-zero rates and money printing (QE). Gold rose every year and reached about $1,920 in September 2011.'],
  ['2013', 'The big drop', 'The US economy healed and the Fed spoke about slowing its bond buying (the "taper"). Real yields rose, ETFs sold heavily and in April 2013 gold fell about 13% in two days. It ended the year down about 28%, its worst year since 1981.'],
  ['2014 to 2018', 'Sideways', 'The Fed started raising rates in late 2015 and the dollar was strong. Gold mostly moved between $1,050 and $1,350.'],
  ['2019 to Aug 2020', 'Rate cuts and the pandemic', 'The Fed cut rates in 2019. In 2020 COVID-19 brought rates to zero and huge stimulus, and real yields went deeply negative. Gold passed its 2011 record and hit about $2,070 in August 2020. In March 2020 it first fell for a few days when investors sold everything for cash.'],
  ['2022', 'Fast rate hikes, gold holds up', 'The Fed raised rates at the fastest pace since the 1980s. That usually hurts gold, and gold did fall to about $1,620 in autumn 2022, but much less than many expected. The Russia sanctions froze central bank reserves, and central banks began buying gold at a record pace.'],
  ['2023 to 2025', 'A record rally', 'Record central bank buying (over 1,000 tonnes a year in 2022 to 2024, led by China, Poland, Turkey and India), wars in Ukraine and the Middle East, Fed rate cuts from September 2024, worries about US debt, tariffs and a weaker dollar. Gold went past $2,500, then $3,000 and $4,000.'],
];

const pc = (v) => (v == null ? '-' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);

export function GoldStory() {
  const ys = PB.yearsRet || [];
  const max = Math.max(...ys.map((y) => Math.abs(y.ret)), 1);
  const best = [...ys].filter((y) => !y.partial).sort((a, b) => b.ret - a.ret).slice(0, 3);
  const worst = [...ys].filter((y) => !y.partial).sort((a, b) => a.ret - b.ret).slice(0, 3);
  return html`<div>
    <div class="card">
      <b>Gold since 1971: ${PB.years} years</b>
      <div class="hint" style="margin:4px 0 10px">From about $${Math.round(PB.start)} to $${Math.round(PB.end).toLocaleString('en-US')} per ounce (monthly average). That is about ${PB.cagr}% a year on average, but with long bad stretches.</div>
      <svg viewBox=${`0 0 ${ys.length * 6} 120`} class="chart" style="height:120px;width:100%" preserveAspectRatio="none">
        <line x1="0" x2=${ys.length * 6} y1="60" y2="60" stroke="rgba(128,128,128,.35)" />
        ${ys.map((y, i) => { const h = (Math.abs(y.ret) / max) * 56; return html`<rect x=${i * 6 + 1} y=${y.ret >= 0 ? 60 - h : 60} width="4" height=${Math.max(0.5, h)} fill=${y.ret >= 0 ? '#FFE36E' : '#FF5C8A'} opacity=${y.partial ? 0.45 : 0.9}><title>${y.y}: ${pc(y.ret)}</title></rect>`; })}
      </svg>
      <div class="row between hint"><span>${ys[0] && ys[0].y}</span><span>gold's change each year</span><span>${ys.length && ys[ys.length - 1].y}</span></div>
      <div style="font-size:13px;margin-top:8px">Best years: ${best.map((y) => html`<span class="tag up" style="margin:2px">${y.y} ${pc(y.ret)}</span>`)}</div>
      <div style="font-size:13px;margin-top:4px">Worst years: ${worst.map((y) => html`<span class="tag down" style="margin:2px">${y.y} ${pc(y.ret)}</span>`)}</div>
      <div class="srcline">Data: monthly gold price in US dollars (datasets/gold-prices), ${PB.from} to ${PB.to}. First and last year are partial.</div>
    </div>
    <div class="sect"><span class="h-title">The big moves and why</span></div>
    <div class="card">${ERAS.map(([yr, t, p]) => html`<div class="era"><div class="yr">${yr}</div><div class="tt">${t}</div><p>${p}</p></div>`)}
      <div class="note">The lesson most often drawn: gold does best when real interest rates (rates minus inflation) fall or turn negative, when the dollar weakens, and in times of fear. It can lose value for many years when real rates are high.</div>
    </div>
  </div>`;
}

const SIZES = { cut: [['cut25', '0.25'], ['cut50', '0.50'], ['cut75', '0.75 or more']], hike: [['hike25', '0.25'], ['hike50', '0.50'], ['hike75', '0.75 or more']] };
export function FedScenario() {
  const [dir, setDir] = useState('cut');
  const [k, setK] = useState('cut25');
  const pick = (d) => { setDir(d); setK(d === 'cut' ? 'cut25' : d === 'hike' ? 'hike25' : 'hold'); };
  const x = (PB.fedMoves || {})[k];
  const base = PB.base;
  if (!x) return null;
  const H = [['h1', '1 month'], ['h3', '3 months'], ['h6', '6 months'], ['h12', '12 months']];
  return html`<div class="card">
    <b>If the Fed ${dir === 'hold' ? 'holds rates' : dir === 'cut' ? 'cuts rates' : 'raises rates'}${dir === 'hold' ? '' : ` by ${SIZES[dir].find((s) => s[0] === k)[1]} points`}, what did gold do?</b>
    <div style="margin:10px 0 8px"><${Seg} options=${[['cut', 'Cut'], ['hold', 'Hold'], ['hike', 'Raise']]} value=${dir} onChange=${pick} /></div>
    ${dir !== 'hold' && html`<div class="chips" style="margin-bottom:6px">${SIZES[dir].map(([kk, nm]) => html`<button class=${`chip ${k === kk ? 'on' : ''}`} onClick=${() => setK(kk)}>${nm} points</button>`)}</div>`}
    <div class="scen">${H.map(([h, nm]) => { const v = x[h]; return html`<div><div class="l">${nm}</div><div class=${`v ${v && v.med >= 0 ? 'up' : 'down'}`}>${v ? pc(v.med) : '-'}</div><div class="d">${v ? `up ${v.up}% of times` : ''}</div></div>`; })}</div>
    <div class="kv" style="margin-top:10px;font-size:13px">
      ${H.map(([h, nm]) => { const v = x[h]; return v ? html`<span>After ${nm}: average, usual range</span><span class="mono">${pc(v.avg)} · ${pc(v.p10)} to ${pc(v.p90)}</span>` : ''; })}
      <span>Times this happened</span><span>${x.n} since 1971</span>
      <span>Any month, 12 months later (for comparison)</span><span class="mono">${pc(base.h12.med)} median, up ${base.h12.up}%</span>
    </div>
    <div class="hint" style="margin-top:8px">Recent examples: ${(x.when || []).slice(-5).join(', ') || 'none'}</div>
    <div class="note" style="margin-top:8px">How this is made: every time since 1971 the Fed funds rate (monthly average) moved by about this much within 2 months, we take the first month of that move and measure the gold price 1, 3, 6 and 12 months later. Big number = median (the middle case). Usual range = 8 out of 10 cases. This is an estimate from history, not advice: rate moves are only one force, and the market often prices them in before they happen.</div>
    <div class="srcline">Data: Federal Reserve H.15 via DBnomics, gold monthly prices. ${PB.from} to ${PB.to}.</div>
  </div>`;
}
