// Climb HUD: limestone-tray stamina bar with chalk-colour fill, two hand-grip pebbles, Back/Drop pebble, fade veil, hint line.
const css = `
#climbhud{position:absolute;left:50%;top:14px;transform:translateX(-50%);display:none;pointer-events:none;text-align:center;font:700 13px inherit;color:#26312f}
.st-tray{position:relative;width:min(260px,52vw);height:22px;margin:0 auto;background:#e9e2cf;border:2.5px solid #26312f;border-radius:14px 16px 13px 17px/16px 13px 17px 14px;box-shadow:inset -2px -3px 0 #a9aca0,0 3px 0 #8a6f55;overflow:hidden}
.st-fill{position:absolute;left:0;top:0;bottom:0;width:100%;background:#2fa3a0;transition:background .2s}
.st-lab{margin-top:6px;display:flex;gap:8px;justify-content:center;align-items:center}
.st-h{width:16px;height:16px;border-radius:50% 46% 54% 50%;border:2.5px solid #26312f;background:#e9e2cf}.st-h.on{background:#f2b441}
#climbback{position:absolute;left:calc(16px + env(safe-area-inset-left));top:calc(16px + env(safe-area-inset-top));display:none}
#climbfade{position:fixed;inset:0;background:#f4ecd8;opacity:0;pointer-events:none;transition:opacity .25s}
#climbhint{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:none;background:#f8f0da;border:2.5px solid #26312f;border-radius:16px 18px 15px 17px;padding:8px 14px;font:700 14px inherit;color:#26312f;pointer-events:none;text-align:center}
`;
export function createClimbUI({ onBack }) {
  const ui = document.getElementById('ui'), st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const hud = document.createElement('div'); hud.id = 'climbhud';
  hud.innerHTML = '<div class="st-tray"><div class="st-fill"></div></div><div class="st-lab"><span class="st-h"></span><span class="st-txt">Stamina 100</span><span class="st-h"></span></div>';
  const back = document.createElement('button'); back.id = 'climbback'; back.className = 'pebble'; back.style.width = '64px'; back.textContent = 'Back';
  back.addEventListener('pointerdown', e => e.stopPropagation()); back.addEventListener('click', () => onBack());
  const fade = document.createElement('div'); fade.id = 'climbfade'; const hint = document.createElement('div'); hint.id = 'climbhint';
  ui.append(hud, back, hint); document.body.appendChild(fade);
  const fill = hud.querySelector('.st-fill'), txt = hud.querySelector('.st-txt'), hs = hud.querySelectorAll('.st-h');
  let hintT = 0, shown = false;
  return {
    show(v) { shown = v; document.querySelectorAll('.pebble:not(#climbback)').forEach(b => { b.style.display = v ? 'none' : ''; });  /* walk pebbles would swallow right-thumb drags */ hud.style.display = v ? 'block' : 'none'; back.style.display = v ? 'block' : 'none'; if (!v) hint.style.display = 'none'; },
    set(v, gripL, gripR, label) {
      const f = Math.max(0, Math.min(1, v / 100)); fill.style.width = (f * 100) + '%'; fill.style.background = f > 0.5 ? '#2fa3a0' : f > 0.22 ? '#f2b441' : '#d9683c';
      txt.textContent = 'Stamina ' + Math.round(v); hs[0].classList.toggle('on', gripL); hs[1].classList.toggle('on', gripR); if (label && back.textContent !== label) back.textContent = label;
    },
    fade(to, ms = 250) { fade.style.transition = `opacity ${ms}ms`; fade.style.opacity = to ? '1' : '0'; },
    hint(text, t = 4) { hint.textContent = text; hint.style.display = 'block'; hintT = t; },
    tick(dt) { if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint.style.display = 'none'; } },
  };
}
