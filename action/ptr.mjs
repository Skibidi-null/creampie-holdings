// Parse a US House Periodic Transaction Report (PTR) from the text of its PDF (pdftotext -layout).
// Only e-filed reports have text; scanned paper reports return [] and are shown as "open the PDF".
const ROW = /^\s*(JT|SP|DC)?\s{2,}(.+?)\s{2,}(P|S|S \(partial\)|E)\s{2,}(\d\d\/\d\d\/\d{4})\s+(\d\d\/\d\d\/\d{4})\s{2,}(.+?)\s*$/;
const TYPES = { P: 'buy', S: 'sell', 'S (partial)': 'sell (part)', E: 'exchange' };
const iso = (d) => { const [m, dd, y] = d.split('/'); return `${y}-${m}-${dd}`; };

export function parsePtr(text) {
  const lines = text.split('\n');
  const out = [];
  let cur = null;
  const done = () => {
    if (!cur) return;
    const asset = cur.asset.replace(/\s+/g, ' ').trim();
    const tk = /\(([A-Z][A-Z0-9.\-]{0,6})\)\s*\[([A-Z]{2})\]/.exec(asset);
    const at = /\[([A-Z]{2})\]/.exec(asset);
    const amount = cur.amount.replace(/\s+/g, ' ').replace(/- \$/, '- $').trim();
    out.push({ owner: cur.owner || 'self', asset: asset.replace(/\s*\[[A-Z]{2}\]\s*/, '').trim(), ticker: tk ? tk[1] : null, kind: at ? at[1] : null, type: TYPES[cur.type] || cur.type, date: iso(cur.d1), notified: iso(cur.d2), amount });
    cur = null;
  };
  for (const ln of lines) {
    const m = ROW.exec(ln);
    if (m) { done(); cur = { owner: m[1], asset: m[2], type: m[3], d1: m[4], d2: m[5], amount: m[6], col: ln.indexOf(m[2]) }; continue; }
    if (!cur) continue;
    if (/^\s*(F\s+S\s*:|S\s+O\s*:|D\s+:|ID\s+Owner|\*\s+For the complete)/.test(ln) || /^\s*$/.test(ln) && cur.blank) { done(); continue; }
    if (/^\s*$/.test(ln)) { cur.blank = true; continue; }
    // continuation: asset text in the asset column, amount end at the far right
    const t = ln.trim();
    const amt = /(\$[\d,]+)\s*$/.exec(ln);
    if (amt && /-\s*$/.test(cur.amount)) { cur.amount += ' ' + amt[1]; const rest = ln.slice(0, amt.index).trim(); if (rest) cur.asset += ' ' + rest; }
    else cur.asset += ' ' + t;
  }
  done();
  return out;
}
