// "Good time to buy gold?" A plain hint from (1) the user's own past gold buys and
// (2) the long price history (buySignal in gold.js). Never certain, never advice.
// Pure maths, no network: tested in tools/unit.mjs.

// buys: [{ g, paid (zł/g you paid incl. shop premium), market (zł/g market price that day) | null, date }]
export function buyStats(buys, price) {
  const xs = (buys || []).filter((b) => b && b.g > 0 && b.paid > 0);
  if (!xs.length || !price) return null;
  const grams = xs.reduce((a, b) => a + b.g, 0);
  const paid = xs.reduce((a, b) => a + b.g * b.paid, 0);
  const withMkt = xs.filter((b) => b.market > 0);
  const gM = withMkt.reduce((a, b) => a + b.g, 0);
  const avgPaid = paid / grams;
  const avgMarket = gM ? withMkt.reduce((a, b) => a + b.g * b.market, 0) / gM : null;
  // the market price you compare with: market price on the day if known, else what you paid
  const ref = (b) => (b.market > 0 ? b.market : b.paid);
  const above = xs.filter((b) => ref(b) > price);
  const gAbove = above.reduce((a, b) => a + b.g, 0);
  const lowest = xs.reduce((m, b) => (ref(b) < ref(m) ? b : m), xs[0]);
  const highest = xs.reduce((m, b) => (ref(b) > ref(m) ? b : m), xs[0]);
  return {
    n: xs.length, grams, avgPaid, avgMarket,
    vsPaid: ((price - avgPaid) / avgPaid) * 100,
    vsMarket: avgMarket ? ((price - avgMarket) / avgMarket) * 100 : null,
    cheaperThan: above.length, // buys that were at a higher market price than today
    gramsShare: gAbove / grams, // share of your grams bought at a higher price than today
    lowest: ref(lowest), highest: ref(highest), lowestDate: lowest.date, highestDate: highest.date,
  };
}

// sig = buySignal(hist, price, ...) result or null; outlookDir = 'up' | 'down' | null
export function goldHint(buys, price, sig, outlookDir) {
  if (!price) return { level: 'none', title: 'Waiting for the live price', reasons: [], method: '' };
  const st = buyStats(buys, price);
  const reasons = [];
  let score = 0;
  if (st) {
    const v = st.vsMarket != null ? st.vsMarket : st.vsPaid;
    const what = st.vsMarket != null ? 'the average market price on the days you bought' : 'your average cost';
    if (v <= -3) { score += 2; reasons.push({ good: true, text: `Today is ${Math.abs(v).toFixed(1)}% below ${what}` }); }
    else if (v < 0) { score += 1; reasons.push({ good: true, text: `Today is a little (${Math.abs(v).toFixed(1)}%) below ${what}` }); }
    else if (v < 5) reasons.push({ good: null, text: `Today is close to ${what} (${v >= 0 ? '+' : ''}${v.toFixed(1)}%)` });
    else { score -= 1; reasons.push({ good: false, text: `Today is ${v.toFixed(1)}% above ${what}` }); }
    if (st.n > 1) {
      if (st.cheaperThan === st.n) { score += 1; reasons.push({ good: true, text: `Cheaper than all ${st.n} of your past buys` }); }
      else if (st.cheaperThan > 0) reasons.push({ good: null, text: `Cheaper than ${st.cheaperThan} of your ${st.n} past buys` });
      else reasons.push({ good: false, text: `Higher than all ${st.n} of your past buys` });
    }
  }
  if (sig) {
    score += sig.level === 'good' ? 1 : sig.level === 'wait' ? -1 : 0;
    const top = sig.reasons.filter((r) => !/when you bought|past buys/.test(r.text)).slice(0, 2);
    for (const r of top) reasons.push(st ? { ...r, text: r.text + ' (price history)' } : r);
  }
  if (outlookDir === 'down') reasons.push({ good: false, text: 'The live outlook leans down, so it could get cheaper first' });
  if (outlookDir === 'up') reasons.push({ good: true, text: 'The live outlook leans up' });
  const level = !st && !sig ? 'none' : score >= 2 ? 'good' : score >= 0 ? 'ok' : 'wait';
  const title = { good: 'Looks like a good time to add a little', ok: 'Fair price: buying in small parts is fine', wait: 'Pricey for you: maybe wait for a dip', none: 'Log your gold buys to get a personal hint' }[level];
  return { level, title, reasons, st, method: 'Compares today\'s live price with your own buys (weighted by grams) and with the price history since 2013 (averages, 1-year range, recent dip). A guide from past prices, not advice and not a forecast.' };
}
