// Start-up: wire the simulation's hooks to the UI, run the frame loop, start or continue a world.
import { G, ui, hooks, chron } from './state.js';
import { createWorld, restoreWorld, stepSim } from './sim/world.js';
import { fallbackPlan } from './sim/behaviour.js';
import { ACTIONS } from './sim/actions.js';
import { ai, initAI } from './ai/client.js';
import { mindsTick } from './ai/minds.js';
import './ai/council.js';
import { describe, worldRules, cleanPlan } from './ai/plan.js';
import { startConvo, sendToPerson } from './ai/shrine.js';
import { hasSave, readSave, deleteSave, storage } from './persist/storage.js';
import { serialize } from './persist/migrate.js';
import { renderTerrain } from './render/terrain.js';
import { render, cam, centerOnShrine } from './render/scene.js';
import { $, toast } from './ui/dom.js';
import { setTab, renderConvo, uiTick, resetPanels, lastHtml } from './ui/panels.js';
import { setSpeed, syncSpeeds, updateCamera, doSkip } from './ui/input.js';
import { saveWorld } from './ui/save.js';
import { catOf } from './sim/history.js';
import { _t as explore, nameLand } from './sim/explore.js';
import { reachable, regionK } from './world/macro.js';

// Pop-up news, unless that kind is turned off in Options (Phase 7, step 46). Prayers and your own actions always show.
hooks.toast = t => { const m = G && G.set && G.set.mute; if (m && m.length && m.includes(catOf(t))) return; toast(t); };
hooks.aiStatus = (st, txt) => { const e = $('ai'); e.className = 'chip ' + st; $('aiTxt').textContent = txt; };
hooks.convoChanged = fresh => { if (fresh) lastHtml.cv = null; renderConvo(true); };
hooks.prayer = p => {
  ui.newPrayer = (ui.newPrayer || 0) + 1;
  if (ui.skip) return;
  if (G.set.autoSlow && ui.speed > 1) { setSpeed(1); toast(`${p.name} is praying at the shrine.`); }
  else toast(`${p.name} prays at the shrine.`);
};

let started = false, last = performance.now(), saveAt = 0;
function frame(now) {
  const dtR = Math.min(.1, (now - last) / 1000); last = now;
  if (G && started) {
    if (ui.skip) doSkip();
    else if (!ui.paused && ui.speed > 0) { let gm = 24 * ui.speed * dtR; while (gm > 0) { const d = Math.min(10, gm); stepSim(d); gm -= d; } }
    updateCamera(dtR); render(now / 1000); uiTick(now);
    if (G.set.autosave && now - saveAt > 30000) { saveAt = now; saveWorld(); }
    if (!G.people.length && !ui.skip && !G._ended) { G._ended = true; toast('Everyone has died. The island is quiet.'); chron('The last villager died. The valley falls silent.', 'd1'); }
  }
  requestAnimationFrame(frame);
}
setInterval(() => { if (G && started) mindsTick(); }, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden && G && started) saveWorld(); });

function begin() {
  renderTerrain(); centerOnShrine(); resetPanels();
  $('start').style.display = 'none'; started = true;
  syncSpeeds(); setTab('vil'); initAI();
}

$('newBtn').onclick = async () => { await deleteSave(); createWorld(); begin(); };
$('contBtn').onclick = async () => {
  try { const g = await readSave(); if (g) { restoreWorld(g); begin(); return; } }
  catch (e) { console.error(e); toast(`The saved world could not be loaded: ${e.message}`); }
  createWorld(); begin();
};
hasSave().then(h => { if (h) $('contBtn').style.display = ''; });

// Debug and test hooks.
window.__eden = {
  get G() { return G; }, step: stepSim, ui, ai, cam, storage, ACTIONS,
  begin, newWorld: () => { createWorld(); }, startConvo, sendToPerson, mindsTick, describe, worldRules, cleanPlan, fallbackPlan,
  saveWorld, readSave, serialize, explore, nameLand, reachable, regionK,
};
requestAnimationFrame(frame);
