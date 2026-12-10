// N15 the board's pinned notes, in the N8 panel (the right-docked paper card of ui/inventory.js: one panel at a time, Esc closes, the focus comes back).
// Sections: this week's event (banner, progress, reward), today's climb plans (Join on the Monolith's), open groups, your plan (pin a route, then a time), tips.
import D from '../data/island.json';
import { t, fmtDate } from '../data/lang.js';
import { panel, btn } from './inventory.js';
import { eventOf, progressOf, nameOf, rewardName } from '../data/events.js';
import { gear } from '../data/gear.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const CSS = `.n15ev{border-left:7px solid var(--c);border-radius:6px;background:rgba(242,180,65,.13);padding:8px 10px 10px;margin:0 0 14px}
.n15ev b{display:block;font-size:var(--fs-b)}.n15ev small{display:block;font-size:var(--fs-s);line-height:1.35;margin:2px 0 4px}
.n15bar{height:12px;border:2.5px solid var(--ink);border-radius:8px;background:var(--paper);overflow:hidden;margin:6px 0 4px}.n15bar i{display:block;height:100%;background:var(--c)}
.n15n{display:flex;align-items:center;gap:8px;justify-content:space-between;margin:0 0 6px;font-size:var(--fs-s);line-height:1.35}.n15n span{flex:1}
.n15n button.sm{flex:none}.n15tip{font-size:var(--fs-s);line-height:1.35;margin:0 0 6px;padding-left:12px;border-left:3px solid var(--mari)}`;
const stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const campName = s => (s.wild ? t('wcamp')[s.id] : D.zones.find(z => z.id === s.zone)?.name[document.documentElement.lang === 'th' ? 'th' : 'en']) ?? s.id;
const el = (host, tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; host.append(e); return e; };

let F = null, step = 'board', pick = null;   // step: board | route | when
export const boardApi = { close: () => { if (boardApi.isOpen) F.close(); }, get isOpen() { return !!F?.open && !!F.body.querySelector('[data-board]'); }, get step() { return step; } };

export function openBoard(B, s) {
  F = panel(); if (!document.getElementById('n15css')) { const st = document.createElement('style'); st.id = 'n15css'; st.textContent = CSS; document.head.appendChild(st); }
  step = 'board'; pick = null;
  return F.show(body => draw(B, s, body));
}

function draw(B, s, body) {
  const h = el(body, 'div', 'n9t'); el(h, 'span', '', t('bdT', campName(s))); h.dataset.board = s.id;
  const re = () => F.render();
  if (step === 'route') {
    el(body, 'div', 'n9s').append(Object.assign(document.createElement('b'), { textContent: t('pinRoute') }));
    const o = el(body, 'div', 'n9o');
    for (const [i, w] of B.routesNear(s).entries()) btn(o, `${B.nameOf(w.id)} · ${w.grade ?? ''}`.replace(/ · $/, ''), '#e9e2cf', 200 + i, () => { pick = w.id; step = 'when'; re(); }, 'route-' + w.id);
    btn(el(body, 'div', 'n9o'), t('back'), '#e9e2cf', 230, () => { step = 'board'; re(); }, 'back');
    return;
  }
  if (step === 'when') {
    el(body, 'div', 'n9s').append(Object.assign(document.createElement('b'), { textContent: `${B.nameOf(pick)} · ${t('pinWhen')}` }));
    const o = el(body, 'div', 'n9o');
    for (const [i, w] of B.times().entries()) btn(o, w.now ? t('pinNow', t('slotAt')[w.slot]) : t('slotAt')[w.slot], i ? '#e9e2cf' : '#f2b441', 240 + i, () => { B.pin(pick, w); step = 'board'; re(); }, 'when-' + i);
    btn(el(body, 'div', 'n9o'), t('back'), '#e9e2cf', 250, () => { step = 'route'; re(); }, 'back');
    return;
  }
  // ---- this week's event
  const e = eventOf(), k = progressOf(e), [name, about] = nameOf(e.id), got = gear.owns(e.reward);
  const ev = el(body, 'div', 'n15ev'); ev.style.setProperty('--c', e.col); ev.dataset.ev = e.id; ev.dataset.k2 = `${k}/${e.goal}`;
  el(ev, 'small', '', `${t('bdWeek')} · ${t('evUntil', fmtDate(stamp(e.to)))}`); el(ev, 'b', '', name); el(ev, 'small', '', about);
  const bar = el(ev, 'div', 'n15bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', e.goal); bar.setAttribute('aria-valuenow', k);
  el(bar, 'i').style.width = `${Math.round(100 * k / e.goal)}%`;
  el(ev, 'small', '', `${t('evOf', k, e.goal)} · ${got ? t('evGot', rewardName(e)) : t('evReward', rewardName(e))}`);
  // ---- today's plans and the open groups
  const sec = (title, key) => { const d = el(body, 'div', 'n9s'); d.dataset.sec = key; el(d, 'b', '', title); return d; };
  const plans = sec(t('bdPlans'), 'plans');
  for (const p of B.plans()) { const r = el(plans, 'div', 'n15n'); el(r, 'span', '', t('planLine', t('who')[p.who], t('what')[p.what], t('slotAt')[p.slot])); if (p.join) btn(r, t('bdJoin'), '#f2b441', 260, () => B.join(), 'join'); }
  const grp = sec(t('bdGroups'), 'groups');
  { const r = el(grp, 'div', 'n15n'); el(r, 'span', '', t('grpMono')); btn(r, t('bdJoin'), '#f2b441', 262, () => B.join(), 'joinG'); }
  { const r = el(grp, 'div', 'n15n'); el(r, 'span', '', `${t('grpBoat')} · ${t('grpGo', D.zones.find(z => z.id === 'azure')?.name[document.documentElement.lang === 'th' ? 'th' : 'en'] ?? 'Azure')}`); }
  // ---- your plan
  const mine = sec(t('bdMine'), 'mine'), p = B.plan, ps = B.planState(p);
  if (!p) el(mine, 'small', '', t('noPlan'));
  else {
    el(mine, 'small', '', t('myPlan', B.nameOf(p.route), t('slotAt')[p.slot])).dataset.k = 'plan';
    el(mine, 'small', '', ps === 'missed' ? t('planMissed') : ps === 'on' ? t('planOn', t('who').fah) : ps === 'done' ? t('planDone', t('who').fah) : t('reply', t('who').fah)).dataset.k = 'state-' + ps;
  }
  const o = el(mine, 'div', 'n9o'); btn(o, t('pinBtn'), '#f2b441', 270, () => { step = 'route'; re(); }, 'pin'); if (p) btn(o, t('unpin'), '#e9e2cf', 271, () => { B.unpin(); re(); }, 'unpin');
  // ---- tips: two a day
  const tips = sec(t('bdTips'), 'tips'), all = t('tips'), d = B.spots.indexOf(s) + new Date().getDate();
  for (const i of [d % all.length, (d + 3) % all.length]) el(tips, 'div', 'n15tip', all[i]);
}
