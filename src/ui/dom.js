export const $ = id => document.getElementById(id);

let toastTimer = 0;
export function toast(t) {
  const e = $('toast'); e.textContent = t; e.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('show'), 4200);
}
