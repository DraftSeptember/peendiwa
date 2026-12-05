// Current language (en | th): saved as `lang` in peendiwa.v1, first visit follows the browser. Switching is instant (onLang subscribers) and sets <html lang>.
import { getLang, setSavedLang } from '../core/save.js';
import { S } from './strings.js';
export let lang = getLang() || (/^th/i.test(navigator.language || '') ? 'th' : 'en');
document.documentElement.lang = lang;
const subs = [];
export const onLang = f => subs.push(f);
export function setLang(l) { if (l === lang || !S[l]) return; lang = l; document.documentElement.lang = l; setSavedLang(l); subs.forEach(f => f(l)); }
// a saved 'YYYY-MM-DD' as a short date in the current language ('' if it is not one)
export const fmtDate = v => { const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.slice(0, 10) + 'T12:00:00') : null; return d && !isNaN(d) ? new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }).format(d) : ''; };
export const pname = b => (lang === 'th' && b.nameTh) || b.name; // generated problems have a Thai name; the hub's three do not
export const t = (k, ...a) => { const v = S[lang][k] ?? S.en[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
