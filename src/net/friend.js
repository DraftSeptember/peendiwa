// M1 part 2: play with a friend (a lazy chunk: fetched when you press "Play with a friend"). A room of two by a short code, no account. Each machine sends one snapshot, 15 times a second:
// its player's body, and on a rope either what the climber does or what the belayer's rope is. Each owns its own half:
//   the climber's machine owns their body and asks (the pull for a clip, Take, Lower)       the belayer's machine owns the rope (slack, speed, brake) and the catch
// The island is the same on both (one world seed), so only actions cross. Whatever arrives goes through net/protocol.js first; names are only ever written with textContent.
// If they go quiet or leave, nothing waits for them: Nok takes the rope (climber), or the belay just ends (belayer), with one line that says so.
import * as THREE from 'three';
import { C } from '../config.js';
import { JOINTS, newPose, OUTFITS } from '../char/rig.js';
import { getLook, getName, setName } from '../core/save.js';
import { wireLook, outfitOf } from '../data/lookTools.js';   // CC1: the look you made goes with your name; theirs draws their figure
import { lang } from '../data/lang.js';
import { panels } from '../ui/panels.js';
import { peerBelay } from '../ui/bubble.js';
import { worldToScreen } from '../render/lens.js';
import { openTransport, kinds } from './transport.js';
import { P2P } from './p2p.js';
import { clean, cleanName, cleanCode, NAME_MAX, CODE_LEN } from './protocol.js';
import { createTracker, createSender, viewLag, unpack } from './snapshots.js';
import { createFriendSource, putPose, FRIEND_LOOK } from './friendSource.js';

export const NET = { hz: 15, quiet: 3000, pingEvery: 1000, near: 10, toast: 3.5 };
const T = {
  en: { title: 'Play with a friend', name: 'Your name (they see it)', create: 'Create a room', code: 'Room code', join: 'Join', leave: 'Leave the room', close: 'Close', friend: 'Friend',
    off: 'Not connected. Both of you open the game from the same address.', wait: c => `Room ${c}: give your friend this code. Waiting…`, linking: 'Connecting…', joined: c => `In room ${c}.`, with: n => `With ${n}.`,
    nocode: 'No room has that code.', full: 'That room has two already.', lost: 'Connection lost.', here: n => `${n} is here.`, gone: n => `${n} has left.`,
    onBelay: n => `${n} has your rope.`, takeover: n => `${n} is gone: Nok has your rope now.`, waitFor: n => `Waiting for ${n} to start that line…`, stopped: n => `${n} stopped climbing.`, ropeTight: 'The rope is tight: wait for your friend to give some.', ropeTight: 'เชือกตึง รอเพื่อนปล่อยเชือกให้ก่อน', askTake: 'You: "Take!"', askLower: 'You: "Lower me!"',
    modeNear: 'Your friend is on the same Wi-Fi', modeFar: 'Your friend is somewhere else', offFar: 'Make an invite and send it to your friend in any chat, or paste the invite you got.', makeInvite: 'Make an invite', pasteInvite: 'Or paste the invite you got:',
    making: 'Making the code…', invite: 'Send this invite to your friend in a chat. When they send a reply back, paste it below.', outInvite: 'Your invite', outReply: 'Your reply', reply: 'Send this reply back to your friend. Waiting for them…', pasteReply: 'Their reply', connect: 'Connect', joinInvite: 'Join', copy: 'Copy', copied: 'Copied',
    connecting: 'Connecting…', badcode: 'That code does not look right. Copy all of it and try again.',
    nolink: 'These two networks cannot connect straight to each other. Try another network (for example Wi-Fi on one side and phone data on the other). Nok can still belay you.' },
  th: { title: 'เล่นกับเพื่อน', name: 'ชื่อของคุณ (เพื่อนจะเห็น)', create: 'สร้างห้อง', code: 'รหัสห้อง', join: 'เข้าห้อง', leave: 'ออกจากห้อง', close: 'ปิด', friend: 'เพื่อน',
    off: 'ยังไม่ได้เชื่อมต่อ ทั้งสองคนต้องเปิดเกมจากที่อยู่เดียวกัน', wait: c => `ห้อง ${c}: บอกรหัสนี้ให้เพื่อน กำลังรอ…`, linking: 'กำลังเชื่อมต่อ…', joined: c => `อยู่ในห้อง ${c}`, with: n => `เล่นกับ ${n}`,
    nocode: 'ไม่มีห้องรหัสนี้', full: 'ห้องนี้ครบสองคนแล้ว', lost: 'การเชื่อมต่อหลุด', here: n => `${n} มาแล้ว`, gone: n => `${n} ออกไปแล้ว`,
    onBelay: n => `${n} ถือเชือกให้คุณแล้ว`, takeover: n => `${n} หายไป นกรับเชือกต่อแล้ว`, waitFor: n => `รอ ${n} เริ่มปีนเส้นนี้…`, stopped: n => `${n} เลิกปีนแล้ว`, askTake: 'คุณ: "ตึง!"', askLower: 'คุณ: "หย่อนลง!"',
    modeNear: 'เพื่อนอยู่ Wi-Fi เดียวกัน', modeFar: 'เพื่อนอยู่ที่อื่น', offFar: 'สร้างรหัสเชิญแล้วส่งให้เพื่อนทางแชทไหนก็ได้ หรือวางรหัสเชิญที่ได้รับมา', makeInvite: 'สร้างรหัสเชิญ', pasteInvite: 'หรือวางรหัสเชิญที่ได้รับมา:',
    making: 'กำลังทำรหัส…', invite: 'ส่งรหัสเชิญนี้ให้เพื่อนทางแชท พอเพื่อนส่งรหัสตอบกลับมา ให้วางด้านล่าง', outInvite: 'รหัสเชิญของคุณ', outReply: 'รหัสตอบของคุณ', reply: 'ส่งรหัสตอบนี้กลับไปให้เพื่อน แล้วรอสักครู่…', pasteReply: 'รหัสตอบของเพื่อน', connect: 'เชื่อมต่อ', joinInvite: 'เข้าร่วม', copy: 'คัดลอก', copied: 'คัดลอกแล้ว',
    connecting: 'กำลังเชื่อมต่อ…', badcode: 'รหัสนี้ดูไม่ถูกต้อง ลองคัดลอกให้ครบทั้งก้อนอีกครั้ง',
    nolink: 'สองเครือข่ายนี้ต่อหากันตรง ๆ ไม่ได้ ลองเปลี่ยนเครือข่าย (เช่น ฝั่งหนึ่งใช้ Wi-Fi อีกฝั่งใช้เน็ตมือถือ) ระหว่างนี้นกยังบีเลย์ให้คุณได้' },
};
const tr = (k, a) => { const v = (T[lang] || T.en)[k]; return typeof v === 'function' ? v(a) : v; };
const wall = () => performance.timeOrigin + performance.now();   // ms, the same scale on every machine (their offset is measured)
const NAME_KEY = 'peendiwa.friendName';

export function createFriend(env) {   // env: {climb, npcs, hero, camera, belay, modes}
  const { climb, npcs, hero, camera, belay, modes } = env, lead = climb.lead, S = climb.nok.S, K = C.belay;   // S: the climb's state
  const tracker = createTracker(), sender = createSender(NET.hz), friendPose = newPose(), screen = new THREE.Vector2(), view = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const sim = { delay: 0, loss: 0 };   // (checks only, with ?debug: a bad line)
  let link = null, code = '', there = false, peerName = '', peer = null, peerAt = 0, peerN = -1, heard = 0, offset = 0, bestRtt = Infinity, sample = null;
  let late = { soft: null, run: null };   // (checks) when their catch reached your rope: ms after it came tight (negative: before), and the clock
  let mode = kinds().includes('vite') ? 'near' : 'far', role = '', out = '', accepted = false;   // mode: near (the dev server's relay) | far (a direct link, codes swapped by hand); out: the code to give your friend
  let n = 0, line = 0.05, lag = 0, shownAt = 0, wanted = '', mateRoute = '', ta = 0, la = 0, fallN = -1, fallT0 = 0, softDone = -1, runDone = -1, lowered = false, pinger = 0, status = 'off', toastT = 0;
  const name = () => getName() || cleanName(localStorage.getItem(NAME_KEY) || '') || tr('friend');   // CC1: the creator's name first (core/save.js), the old field of this panel as before
  const myLook = () => wireLook(getLook(), OUTFITS.hero), hi = re => ({ k: 'hi', name: name(), ...(re ? { re: true } : {}), look: myLook() });
  let peerOut = null, peerClimb = null, peerLook = null;   // their figure's outfit (walking, and on a rope), made when their look arrives; none = FRIEND_LOOK
  const outfits = look => { peerLook = look; peerOut = look ? outfitOf(look, FRIEND_LOOK) : null; peerClimb = peerOut && { ...peerOut, climb: true }; };
  const local = t => t - offset;
  const fresh = () => there && !!peer && wall() - peerAt < NET.quiet;
  const session = { local, lag: () => lag, name: () => peerName, pose: () => sample, outfit: () => peerClimb, climb: id => (fresh() && peer.m === 'climb' && peer.r === id ? peer.c : null) };

  // ---------- on screen: the panel, one line of news, their name over them
  const style = document.createElement('style');
  style.textContent = `.fr-card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#f8f0da;border:3px solid #26312f;border-radius:18px 14px 19px 13px;padding:18px 20px;box-sizing:border-box;z-index:40;color:#26312f;font-weight:600;pointer-events:auto;text-align:center}
.fr-card h2{margin:0 0 10px;font-size:22px}.fr-card label{display:block;text-align:left;font-size:14px;margin:8px 0 3px}
.fr-card textarea{width:100%;box-sizing:border-box;font:inherit;font-size:13px;line-height:1.25;height:5.2em;padding:7px 10px;border:2.5px solid #26312f;border-radius:10px;background:#fffaec;color:#26312f;resize:none;word-break:break-all;user-select:text;-webkit-user-select:text}
.fr-card input{width:100%;box-sizing:border-box;font:inherit;font-size:18px;padding:9px 12px;border:2.5px solid #26312f;border-radius:10px;background:#fffaec;color:#26312f;user-select:text;-webkit-user-select:text}
.fr-card button{font:inherit;font-weight:800;font-size:17px;min-height:46px;padding:8px 16px;margin:10px 4px 0;border:2.5px solid #26312f;border-radius:12px 10px 13px 9px;background:#e9e2cf;color:#26312f;cursor:pointer}
.fr-card .fr-status{margin:12px 0 0;font-size:16px;min-height:22px}
.fr-note,.fr-name{position:fixed;z-index:30;pointer-events:none;background:#f8f0da;border:2.5px solid #26312f;border-radius:11px 9px 12px 8px;color:#26312f;font-weight:800;white-space:nowrap}
.fr-note{left:50%;top:14px;transform:translateX(-50%);padding:8px 16px;font-size:17px;max-width:calc(100vw - 32px);white-space:normal;text-align:center}
.fr-name{padding:1px 9px;font-size:14px;transform:translate(-50%,-100%)}`;
  document.head.appendChild(style);
  const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
  const note = el('div', 'fr-note', document.body), tag = el('div', 'fr-name', document.body); note.style.display = tag.style.display = 'none';
  const toast = (text, secs = NET.toast) => { note.textContent = text; note.style.display = 'block'; toastT = secs; };
  let card = null, ui = null;
  const kindOf = () => (mode === 'far' ? 'p2p' : 'vite');
  function build() {
    card = el('div', 'fr-card', document.body); card.style.display = 'none'; card.setAttribute('role', 'dialog');
    const h = el('h2', '', card), l1 = el('label', '', card), nameIn = el('input', 'fr-name-in', card), modeB = el('button', 'fr-mode', card), create = el('button', 'fr-create', card), l2 = el('label', '', card), codeIn = el('input', 'fr-code-in', card), join = el('button', 'fr-join', card);
    const outL = el('label', 'fr-out-l', card), outT = el('textarea', 'fr-out', card), copy = el('button', 'fr-copy', card), inL = el('label', 'fr-in-l', card), inT = el('textarea', 'fr-in', card), go = el('button', 'fr-go', card);
    const line = el('p', 'fr-status', card), leave = el('button', 'fr-leave', card), close = el('button', 'fr-close', card);
    nameIn.maxLength = NAME_MAX; nameIn.autocomplete = 'off'; codeIn.maxLength = CODE_LEN; codeIn.autocomplete = 'off'; codeIn.autocapitalize = 'characters';
    outT.readOnly = true; outT.spellcheck = inT.spellcheck = false; inT.maxLength = P2P.maxCode; inT.autocomplete = 'off'; outT.addEventListener('focus', () => outT.select());
    for (const i of [nameIn, codeIn, inT, outT]) { i.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') hidePanel(); }); i.addEventListener('keyup', e => e.stopPropagation()); }   // typing is not playing (J and I open cards)
    nameIn.addEventListener('input', () => { localStorage.setItem(NAME_KEY, cleanName(nameIn.value)); setName(nameIn.value); dispatchEvent(new CustomEvent('look:change')); });
    modeB.addEventListener('click', () => { mode = mode === 'far' ? 'near' : 'far'; status = 'off'; paint(); });
    create.addEventListener('click', () => open('create', '', kindOf()));
    join.addEventListener('click', () => { const c = cleanCode(codeIn.value); if (c) open('join', c, 'vite'); else { status = 'nocode'; paint(); } });
    copy.addEventListener('click', () => { outT.select(); const done = () => { copy.textContent = tr('copied'); setTimeout(paint, 1500); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(out).then(done, () => document.execCommand('copy')); else document.execCommand('copy'); });
    go.addEventListener('click', () => {
      if (role === 'create' && link) { if (link.accept?.(inT.value)) { accepted = true; status = 'connecting'; } else status = 'badcode'; }   // (a wrong reply is just said, the invite stays good)
      else open('join', inT.value, 'p2p');
      paint();
    });
    leave.addEventListener('click', () => { hangUp(); paint(); }); close.addEventListener('click', () => hidePanel());
    card.addEventListener('pointerdown', e => e.stopPropagation());
    ui = { h, l1, nameIn, modeB, create, l2, codeIn, join, outL, outT, copy, inL, inT, go, line, leave, close };
  }
  function paint() {
    if (!ui) return;
    const far = mode === 'far', hasLink = !!link, own = far && role === 'create' && hasLink && !!out && !accepted && !there, back = far && role === 'join' && hasLink && !!out;
    ui.h.textContent = tr('title'); ui.l1.textContent = tr('name'); ui.create.textContent = far ? tr('makeInvite') : tr('create'); ui.l2.textContent = tr('code'); ui.join.textContent = tr('join'); ui.leave.textContent = tr('leave'); ui.close.textContent = tr('close');
    ui.modeB.textContent = tr(far ? 'modeFar' : 'modeNear'); ui.copy.textContent = tr('copy'); ui.go.textContent = tr(own ? 'connect' : 'joinInvite');
    ui.outL.textContent = tr(role === 'create' ? 'outInvite' : 'outReply'); ui.inL.textContent = tr(own ? 'pasteReply' : 'pasteInvite'); ui.outT.value = out;
    ui.line.textContent = there && peerName ? (code ? `${tr('joined', code)} ${tr('with', peerName)}` : tr('with', peerName)) : status === 'wait' ? tr('wait', code) : status === 'joined' ? tr('joined', code) : status === 'linking' && far ? tr('making') : status === 'off' && far ? tr('offFar') : tr(status);
    const show = (e, on) => { e.style.display = on ? '' : 'none'; };
    show(ui.modeB, kinds().length > 1 && !hasLink);
    show(ui.create, !hasLink); for (const e of [ui.l2, ui.codeIn]) show(e, !hasLink && !far); show(ui.join, !hasLink && !far);
    show(ui.outL, far && !!out && hasLink); show(ui.outT, far && !!out && hasLink); show(ui.copy, far && !!out && hasLink);
    show(ui.inL, far && (!hasLink || own)); show(ui.inT, far && (!hasLink || own)); show(ui.go, far && (!hasLink || own));
    show(ui.leave, hasLink);
  }
  function openPanel() { if (!card) build(); panels.claim('friend'); ui.nameIn.value = getName() || cleanName(localStorage.getItem(NAME_KEY) || ''); paint(); card.style.display = 'block'; modes.uiOpen = true; }
  function hidePanel() { if (!card || card.style.display === 'none') return; card.style.display = 'none'; modes.uiOpen = false; }
  panels.add('friend', { get open() { return !!card && card.style.display !== 'none'; }, close: hidePanel });

  // ---------- the line
  function reset() { there = false; peerName = ''; outfits(null); peer = null; peerAt = 0; peerN = -1; offset = 0; bestRtt = Infinity; sample = null; line = 0.05; lag = 0; tracker.reset(); sender.reset(); peerBelay.name = ''; wanted = ''; }
  function hangUp(why = 'off') { const l = link; link = null; code = ''; out = ''; role = ''; accepted = false; status = why; clearInterval(pinger); reset(); l?.close(); }
  function open(op, c = '', kind = kindOf()) {
    const tp = openTransport(kind); if (!tp) return false;
    hangUp(); status = 'linking'; role = op; mode = kind === 'p2p' ? 'far' : 'near';
    let mine = null;
    const on = {
      signal: x => { if (link !== mine) return; out = x; status = op === 'create' ? 'invite' : 'reply'; paint(); },
      room: x => { if (link !== mine) return; code = cleanCode(x); status = there ? 'joined' : op === 'create' ? 'wait' : 'joined'; paint(); },
      peer: x => {
        if (link !== mine) return;
        if (x) { there = true; status = 'joined'; accepted = true; peerN = -1; bestRtt = Infinity; heard = wall(); send(hi()); send({ k: 'ping', t0: wall() }); }
        else { const who = peerName || tr('friend'), had = there; reset(); status = 'wait'; if (had) toast(tr('gone', who)); }
        paint();
      },
      data: d => {
        if (link !== mine) return;
        if (sim.loss && Math.random() < sim.loss) return;
        if (sim.delay) setTimeout(() => { if (link === mine) receive(d); }, sim.delay); else receive(d);
      },
      error: why => { if (link !== mine) return; const had = there, who = peerName || tr('friend'); hangUp(['nocode', 'full', 'badcode', 'nolink'].includes(why) ? why : 'lost'); if (why === 'nolink') toast(tr('nolink'), 12); else if (had) toast(tr('gone', who)); paint(); },
    };
    mine = link = tp.open({ op, code: c, on });
    pinger = setInterval(() => { if (there) send({ k: 'ping', t0: wall() }); }, NET.pingEvery);   // (also while this tab draws nothing)
    paint(); return true;
  }
  const send = d => link?.send(d);
  function receive(raw) {
    const d = clean(raw); if (!d) return;
    heard = wall();
    if (!there) { there = true; peerN = -1; bestRtt = Infinity; send(hi()); }   // (the relay only brings the other one of the room: they are back after a silence)
    if (d.k === 'hi') { const first = !peerName; peerName = d.name; peerBelay.name = d.name; outfits(d.look); if (!d.re) send(hi(true)); if (first) toast(tr('here', peerName)); paint(); }
    else if (d.k === 'bye') { const who = peerName || tr('friend'); reset(); toast(tr('gone', who)); paint(); }
    else if (d.k === 'ping') send({ k: 'pong', t0: d.t0, t1: wall() });
    else if (d.k === 'pong') { const now = wall(), rtt = now - d.t0; if (rtt >= 0 && rtt < bestRtt * 1.2 + 5) { bestRtt = Math.min(bestRtt, rtt); offset = d.t1 - (d.t0 + now) / 2; } }
    else if (d.k === 's') {
      if (d.n <= peerN) return; peerN = d.n; peer = d; peerAt = wall();
      const took = Math.max(0, Math.min(1, (peerAt - local(d.t)) / 1000)); line += (took - line) * (took > line ? 0.3 : 0.05);   // how long their line takes (quick to believe it got slower)
      tracker.push(local(d.t), unpack(d.p), d.c?.f ? { t0: local(d.c.f.t0), y0: d.c.f.y0, rest: d.c.f.rest } : null);
    }
  }

  // ---------- what goes out
  const pack = pose => { const p = []; for (const j of JOINTS) p.push(Math.round(pose[j].x * 100), Math.round(pose[j].y * 100), Math.round(pose[j].z * 100)); return p; };
  const climbing = () => !belay.on && !!lead.L && S.phase !== 'idle';
  const body = () => (belay.on ? npcs.byId.nok.pose : hero.pose);
  function snapshot() {   // what you are doing (the body and its time are put in by the sender)
    const now = wall(), source = belay.friend;
    let m = 'other', r = '', c = null, b = null;
    if (source) { m = 'belay'; r = belay.debug.B.id; b = source.state(); }
    else if (climbing()) {
      const L = lead.L, ph = S.phase; m = 'climb'; r = S.id;
      let f = null;
      if (ph === 'catch' && L.fall) { if (fallN !== L.falls) { fallN = L.falls; fallT0 = now - L.fall.t * 1000; } f = { t0: fallT0, y0: +L.fall.y0.toFixed(3), rest: +(L.fall.air ? L.fall.y0 - L.fall.len : L.fall.rest).toFixed(3) }; }
      c = { ph: ph === 'catch' || ph === 'lower' || ph === 'climb' ? ph : ph === 'dyno' ? 'climb' : ph === 'exit' || ph === 'fall' || ph === 'fallend' ? 'end' : 'start', cl: L.clipped.slice(0, 40), wc: L.clip ? L.clip.i : -1, ck: L.clip?.k ?? '', hg: !!L.hang, sn: !!L.sent, fn: L.falls, ta, la, f };
    } else if (!belay.on && modes.mode === 'walk') m = 'walk';
    return { k: 's', m, r, c, b };
  }

  // ---------- you climb, their hands are on your rope
  const mate = {
    get slack() { return peer?.b?.sl ?? 0; }, get speed() { return peer?.b?.sp ?? 0; },
    get footU() { const h = climb.walls[mateRoute]?.holds; return h ? (h[0].u + h[1].u) / 2 : 0; },
    anchored() {}, bump() {},
    ropeEnd(out) {   // their upper hand, then the device at their hip
      out[0].copy(friendPose.lHand); out[1].copy(friendPose.hips).addScaledVector(up, 0.05);
      const b = lead.L?.bolts[0]?.pos; if (b) { view.set(b.x - friendPose.hips.x, 0, b.z - friendPose.hips.z).normalize(); out[1].addScaledVector(view, 0.14); }
      return 2;
    },
    ask(what) { if (what === 'take') ta++; else la++; toast(tr(what === 'take' ? 'askTake' : 'askLower')); },
  };
  let tightWas = false;
  function climberSide() {
    const L = lead.L, on = climbing() && fresh() && peer.m === 'belay' && peer.r === S.id && !!peer.b && peer.b.st !== 'untie' && peer.b.st !== 'done';
    if (on) {
      if (L.mate !== mate) { L.mate = mate; mateRoute = S.id; softDone = runDone = -1; lowered = false; npcs.belayAt(null); toast(tr('onBelay', peerName || tr('friend'))); }
      const b = peer.b, ph = S.phase;
      if (lead.ropeTight !== tightWas) { tightWas = lead.ropeTight; if (tightWas) toast(tr('ropeTight')); }   // B5: why the hands stop
      if (ph === 'climb' && L.hang && b.tk !== L.taking) lead.take();
      if (ph === 'climb' && b.lw && !lowered && (L.sent || L.hang)) lowered = lead.lower();
      if (ph === 'catch' && L.fall) {
        const F = L.fall, ms = () => (F ? Math.round((F.t - (F.caughtAt ?? F.t + 0.001)) * 1000) : null);
        if (b.rn === L.falls && runDone !== L.falls) { runDone = L.falls; late.run = { ms: ms(), at: wall() }; lead.runOut(K.run); }
        if (b.sf === L.falls && softDone !== L.falls) { softDone = L.falls; late.soft = { ms: ms(), at: wall() }; lead.softCatch(); }
      }
    } else if (L?.mate === mate) {
      const done = fresh() && peer.b && (peer.b.st === 'untie' || peer.b.st === 'done');
      L.mate = null;
      if (!done && S.phase !== 'idle' && S.phase !== 'exit') {   // Nok takes the rope, and lets you down if that is what you were waiting for
        const to = climb.walls[S.id]?.b.belay || null; npcs.belayAt(to); npcs.hurry(2);
        if (S.phase === 'climb' && L.sent && L.hang) lead.lower();
        toast(tr('takeover', peerName || tr('friend')));
      }
    }
  }

  // ---------- they climb, your hands are on the rope
  const make = rig => createFriendSource({ climb, rig, session, now: wall });
  const beganOn = id => !!session.climb(id) && belay.start(id, make);
  function ask(id) {   // the "Belay <friend>" pill
    if (!there) return belay.start(id);
    if (beganOn(id)) { wanted = ''; return true; }
    wanted = id; toast(tr('waitFor', peerName || tr('friend'))); return false;
  }
  let holding = null;
  function belayerSide() {
    if (holding && !belay.friend && holding.left && there) toast(tr('stopped', peerName || tr('friend')));
    holding = belay.friend;
    if (!wanted || belay.on) return;
    const m = climb.walls[wanted]?.b.marker; if (!m || !there) { wanted = ''; return; }
    if (Math.hypot(hero.s.x - m.x, hero.s.z - m.z) > NET.near) { wanted = ''; note.style.display = 'none'; return; }   // you walked off: not waiting any more
    if (modes.mode === 'walk' && !modes.uiOpen && beganOn(wanted)) wanted = '';
  }

  addEventListener('look:change', () => { if (there) send(hi(true)); });   // CC1: you changed your look or name in the creator: they see it now
  return {
    openPanel, hidePanel, open, hangUp, ask,
    // once a frame, after everyone has moved: your body as it is now (15 times a second, and at once around a jump)
    post() {
      if (!link || !there) return;
      const list = sender.feed(wall(), pack(body())); if (!list.length) return;
      const what = snapshot(); let last = null, msg = null;
      for (const s of list) { if (s !== last) { msg = { ...what, t: s.t, n: ++n, p: s.p }; last = s; } send(msg); }   // (the same one twice keeps its number: the second is dropped there)
    },
    get paired() { return there; },
    get mate() { return lead.L?.mate === mate; },
    // once a frame, before the belay and the climb
    update(dt) {
      if (toastT > 0 && (toastT -= dt) <= 0) note.style.display = 'none';
      if (!link) { if (lead.L?.mate === mate) climberSide(); return; }
      if (there && wall() - heard > NET.quiet) { const who = peerName || tr('friend'); reset(); there = false; status = 'lost'; toast(tr('gone', who)); paint(); }
      lag = viewLag(lag, line, peer?.m === 'climb', dt); const at = wall();
      sample = there ? tracker.sample(at, dt, lag) : null; shownAt = at - lag * 1000 + offset;   // (their clock: what you see is how they were then)
      if (sample) putPose(sample, friendPose);
      climberSide(); belayerSide();
    },
    // into the one instanced figure mesh: them, unless the climber on your rope already is them
    draw(rig) {
      const show = there && !!sample && !belay.friend;
      if (show) rig.draw(friendPose, peerOut ?? FRIEND_LOOK, 1);
      const who = there && !!sample && peerName;
      if (who) {
        const head = belay.friend ? hero.pose.head : friendPose.head; view.copy(head).addScaledVector(up, 0.38); worldToScreen(view, camera, screen);
        camera.updateMatrixWorld(); const front = view.applyMatrix4(camera.matrixWorldInverse).z < -0.1;
        if (front && screen.x > 0 && screen.y > 0 && screen.x < innerWidth && screen.y < innerHeight) {
          if (tag.textContent !== peerName) tag.textContent = peerName;
          let x = screen.x, y = screen.y; const sb = belay.friend ? document.getElementById('nokbubble') : null;   // B5: their "Clipping!" bubble stands where the name is: the name goes above it (below it when there is no room)
          if (sb && sb.style.display !== 'none') { const r = sb.getBoundingClientRect(); if (r.width > 0) { x = r.left + r.width / 2; y = r.top - 6; if (y < 28) y = r.bottom + 28; } }
          tag.style.left = x + 'px'; tag.style.top = y + 'px'; tag.style.display = 'block'; return;
        }
      }
      tag.style.display = 'none';
    },
    debug: {
      sim, p2p: P2P, send, get out() { return out; }, get code() { return code; }, get there() { return there; }, get name() { return peerName; }, get look() { return peerLook; }, get outfit() { return peerOut; }, get peer() { return peer; }, get pose() { return sample; }, get offset() { return offset; }, get rtt() { return bestRtt; }, get status() { return status; }, get wanted() { return wanted; }, get late() { return late; }, get lag() { return lag; }, get line() { return line; }, get shown() { return shownAt; }, now: wall,
    },
  };
}
