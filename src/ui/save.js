// Saving from the UI: one save at a time, never while the world is being reset.
import { G, ui } from '../state.js';
import { writeSave } from '../persist/storage.js';

let saving = null;
export function saveWorld() {
  if (!G || ui.resetting) return Promise.resolve(false);
  if (saving) return saving;
  saving = writeSave(G).catch(e => { console.error(e); return false; }).finally(() => { saving = null; });
  return saving;
}
