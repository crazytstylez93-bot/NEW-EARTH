// Small DOM helpers: $, the news feed (cards that pop in and stack), and an in-page question dialog.
// The page runs in a sandboxed frame where alert/confirm/prompt are refused, so every question is asked here.
import { CATS, catOf } from '../sim/history.js';

export const $ = id => document.getElementById(id);

// News cards (Phase 9). Each card gets the icon of its kind of news, waits a while, then slides away.
// Click one to send it away sooner. At most four at a time; the oldest leaves first.
const NEWS_MAX = 4, NEWS_MS = 6500;
export function toast(t, icon) {
  const box = $('news'); if (!box) return;
  const k = catOf(t), ic = icon || (CATS[k] ? CATS[k].icon : '✨');
  const c = document.createElement('div');
  c.className = 'card k-' + k;
  c.innerHTML = '<i class="ic"></i><span class="tx"></span><b class="tm"></b>';
  c.querySelector('.ic').textContent = ic; c.querySelector('.tx').textContent = t;
  c.style.setProperty('--life', NEWS_MS + 'ms');
  const gone = () => { if (c.classList.contains('out')) return; c.classList.add('out'); setTimeout(() => c.remove(), 380); };
  c.onclick = gone;
  box.appendChild(c);
  const live = [...box.children].filter(x => !x.classList.contains('out'));
  if (live.length > NEWS_MAX) live.slice(0, live.length - NEWS_MAX).forEach(x => x.click());
  setTimeout(gone, NEWS_MS);
}

// ask({ title, text, ok, cancel, danger }) → Promise<boolean>. Esc or a click outside answers no.
export function ask({ title, text, ok = 'Yes', cancel = 'Cancel', danger = false, icon = '❓' }) {
  return new Promise(resolve => {
    const bg = document.createElement('div'); bg.id = 'dlg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
    bg.innerHTML = `<div class="box"><div class="dic"></div><h3></h3><p></p><div class="btns"><button class="no"></button><button class="yes${danger ? ' danger' : ''}"></button></div></div>`;
    bg.querySelector('.dic').textContent = icon; bg.querySelector('h3').textContent = title; bg.querySelector('p').textContent = text;
    bg.querySelector('.no').textContent = cancel; bg.querySelector('.yes').textContent = ok;
    const done = v => { removeEventListener('keydown', key, true); bg.classList.add('out'); setTimeout(() => bg.remove(), 220); resolve(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
    bg.querySelector('.no').onclick = () => done(false);
    bg.querySelector('.yes').onclick = () => done(true);
    bg.addEventListener('pointerdown', e => { if (e.target === bg) done(false); });
    addEventListener('keydown', key, true);
    document.body.appendChild(bg); bg.querySelector('.no').focus();
  });
}
