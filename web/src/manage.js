// Rename / add / hide "Paid with" places and expense categories.
// IDs never change: old entries stay linked, only the name or icon shown changes.
import { useState } from 'preact/hooks';
import { html, Sheet, Field, NumInput, toast } from './ui.js';
import { useStore, renameAccount, addAccount, setAccountHidden, updateCat, addCat, ACCOUNT_KINDS, CARD } from './store.js';
import { parseNum } from './util.js';
import { feedback } from './fx.js';

// safe, neutral icons only
export const PLACE_ICONS = ['🏦', '💳', '💵', '🔒', '👛', '📱', '🪙', '💶', '💷', '💴', '🏧', '🧾'];
export const CAT_ICONS = ['🛒', '🍽️', '☕', '🥙', '🍔', '🍕', '🥩', '🧴', '🏠', '💡', '📶', '🚇', '🚕', '🚗', '⛽', '🅿️', '✈️', '🎓', '📚', '🎁', '🔁', '💪', '👕', '💈', '💊', '🤲', '🎮', '🎬', '🐶', '👶', '🧺', '🛠️', '📦', '🧾', '🎉', '🛍️', '📱', '💻', '🏥', '🕌'];
const GROUPS = ['Daily living', 'Housing', 'Transport', 'Personal', 'Studies', 'Family', 'Work', 'Other', 'Custom'];

function IconRow({ list, value, onPick }) {
  return html`<div class="chips iconpick">${list.map((i) => html`<button class=${`chip ${value === i ? 'on' : ''}`} onClick=${() => onPick(i)}>${i}</button>`)}</div>`;
}

// ---------- "Paid with" places ----------
export const PlacesSheet = ({ onClose }) => html`<${Sheet} title="Paid with" onClose=${onClose}>${() => html`<${PlacesEditor} />`}<//>`;
export function PlacesEditor({ onDone }) {
  const s = useStore();
  const [edit, setEdit] = useState(null); // id | 'new'
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🏦');
  const [kind, setKind] = useState('bank');
  const [cur, setCur] = useState('PLN');
  const [bal, setBal] = useState('');
  const open = (id) => {
    setEdit(id);
    if (id === 'new') { setName(''); setIcon('🏦'); setKind('bank'); setCur('PLN'); setBal(''); return; }
    if (id === CARD) { setName(s.card.name); setIcon('💳'); return; }
    const a = s.accounts.find((x) => x.id === id); setName(a.name); setIcon(a.icon || '🏦');
  };
  const save = () => {
    if (!name.trim()) return;
    if (edit === 'new') { addAccount({ name, icon, kind, cur, opening: parseNum(bal) || 0 }); toast('Added'); }
    else { renameAccount(edit, name, edit === CARD ? null : icon); toast('Renamed. Old entries keep their link'); }
    feedback('set'); setEdit(null);
  };
  const rows = [...s.accounts.map((a) => ({ id: a.id, name: a.name, icon: a.icon || '🏦', sub: `${ACCOUNT_KINDS[a.kind] || 'Account'} · ${a.cur}`, hidden: a.hidden })),
    ...(s.card.on ? [{ id: CARD, name: s.card.name, icon: '💳', sub: 'Credit card' }] : [])];
  return html`<div>
    <div class="hint" style="margin:-4px 2px 10px">Rename a card, bank or cash place, or add a new one. Old entries stay linked to it.</div>
    ${!edit && html`<div class="card" style="padding:4px 12px">${rows.map((r) => html`<div class="item" style=${{ opacity: r.hidden ? 0.5 : 1 }}>
      <span class="em">${r.icon}</span>
      <div class="grow" onClick=${() => open(r.id)}><div class="t1">${r.name}</div><div class="t2">${r.sub}${r.hidden ? ' · hidden from lists' : ''}</div></div>
      <button class="btn sm" onClick=${() => open(r.id)}>Rename</button>
      ${r.id !== CARD && html`<button class="btn sm" style="margin-left:6px" onClick=${() => { setAccountHidden(r.id, !r.hidden); toast(r.hidden ? 'Shown again' : 'Hidden from lists. Its entries and balance stay'); }}>${r.hidden ? 'Show' : 'Hide'}</button>`}
    </div>`)}</div>
    <div class="btns" style="margin-top:10px">${onDone && html`<button class="btn" onClick=${onDone}>Done</button>`}<button class="btn holo grow" onClick=${() => open('new')}>Add a new place</button></div>`}
    ${edit && html`
      <${Field} label=${edit === 'new' ? 'Name of the new place' : 'New name'}><input class="input" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="e.g. Revolut card, Wallet, ING" /><//>
      ${edit !== CARD && html`<${Field} label="Icon"><${IconRow} list=${PLACE_ICONS} value=${icon} onPick=${setIcon} /><//>`}
      ${edit === 'new' && html`
        <${Field} label="Type"><div class="chips">${Object.entries(ACCOUNT_KINDS).map(([k, v]) => html`<button class=${`chip ${kind === k ? 'on' : ''}`} onClick=${() => setKind(k)}>${v}</button>`)}</div><//>
        <${Field} label="Currency"><div class="chips">${['PLN', 'EUR', 'USD', 'AED', 'GBP', 'INR'].map((c) => html`<button class=${`chip ${cur === c ? 'on' : ''}`} onClick=${() => setCur(c)}>${c}</button>`)}</div><//>
        <${Field} label=${`Money in it right now (${cur}), optional`}><${NumInput} value=${bal} onInput=${setBal} /><//>`}
      <div class="btns"><button class="btn" onClick=${() => setEdit(null)}>Back</button><button class="btn primary grow" disabled=${!name.trim()} onClick=${save}>Save</button></div>`}
  </div>`;
}

// ---------- expense categories ----------
export const CatsSheet = ({ onClose, kind = 'exp' }) => html`<${Sheet} title=${kind === 'exp' ? 'Expense types' : 'Income types'} onClose=${onClose}>${() => html`<${CatsEditor} kind=${kind} />`}<//>`;
export function CatsEditor({ onDone, kind = 'exp' }) {
  const s = useStore();
  const [edit, setEdit] = useState(null); // id | 'new'
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🛍️');
  const [group, setGroup] = useState('Custom');
  const used = new Set(s.txns.map((t) => t.cat));
  const list = s.cats[kind];
  const open = (id) => {
    setEdit(id);
    if (id === 'new') { setName(''); setIcon('🛍️'); setGroup('Custom'); return; }
    const c = list.find((x) => x.id === id); setName(c.name); setIcon(c.icon); setGroup(c.group || 'Other');
  };
  const save = () => {
    if (!name.trim()) return;
    if (edit === 'new') { addCat({ name, icon, group }, kind); toast('Category added'); }
    else { updateCat(edit, { name, icon, group }, kind); toast('Saved. Old entries keep this category'); }
    feedback('set'); setEdit(null);
  };
  return html`<div>
    ${!edit && html`<div class="hint" style="margin:-4px 2px 10px">Tap one to rename it or change its icon. Your old entries stay in it.</div>
    <div class="card" style="padding:4px 12px">${list.map((c) => html`<div class="item" style=${{ opacity: c.hidden ? 0.5 : 1 }}>
      <span class="em">${c.icon}</span>
      <div class="grow" onClick=${() => open(c.id)}><div class="t1">${c.name}</div><div class="t2">${c.group || ''}${c.custom ? ' · your own' : ''}${c.hidden ? ' · hidden' : ''}${used.has(c.id) ? '' : ' · not used yet'}</div></div>
      <button class="btn sm" onClick=${() => open(c.id)}>Edit</button>
      <button class="btn sm" style="margin-left:6px" onClick=${() => { updateCat(c.id, { hidden: !c.hidden }, kind); toast(c.hidden ? 'Shown again' : 'Hidden from the list. Old entries keep it'); }}>${c.hidden ? 'Show' : 'Hide'}</button>
    </div>`)}</div>
    <div class="btns" style="margin-top:10px">${onDone && html`<button class="btn" onClick=${onDone}>Done</button>`}<button class="btn holo grow" onClick=${() => open('new')}>Add your own type</button></div>`}
    ${edit && html`
      <${Field} label="Name"><input class="input" value=${name} onInput=${(e) => setName(e.target.value)} placeholder="e.g. Shisha, Gaming, Pets, Money sent home" /><//>
      <${Field} label="Icon"><${IconRow} list=${CAT_ICONS} value=${icon} onPick=${setIcon} /><//>
      ${kind === 'exp' && html`<${Field} label="Group"><div class="chips">${GROUPS.map((g) => html`<button class=${`chip ${group === g ? 'on' : ''}`} onClick=${() => setGroup(g)}>${g}</button>`)}</div><//>`}
      <div class="btns"><button class="btn" onClick=${() => setEdit(null)}>Back</button><button class="btn primary grow" disabled=${!name.trim()} onClick=${save}>Save</button></div>`}
  </div>`;
}
