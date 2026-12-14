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
import { setTab, renderConvo, uiTick, resetPanels, lastHtml, drawPortrait } from './ui/panels.js';
import { tickChrome, resetChrome } from './ui/chrome.js';
import { poke, hop, fxCount } from './render/fx.js';
import { tickSound, play, snd, soundState } from './audio/sound.js';
import { tickPowers, use as usePower } from './ui/powers.js';
import { tickCodex } from './ui/codex.js';
import { cast } from './sim/miracles.js';
import { setSpeed, syncSpeeds, updateCamera, doSkip } from './ui/input.js';
import { saveWorld } from './ui/save.js';
import { catOf } from './sim/history.js';
import { _t as explore, nameLand } from './sim/explore.js';
import { addObj } from './world/objects.js';
import { mkPerson } from './sim/people.js';
import { snapshot } from './sim/growth.js';
import { reachable, regionK } from './world/macro.js';

// Pop-up news, unless that kind is turned off in Options (Phase 7, step 46). Prayers and your own actions always show.
hooks.toast = t => { const m = G && G.set && G.set.mute; if (m && m.length && m.includes(catOf(t))) return; toast(t); };
hooks.aiStatus = (st, txt) => { const e = $('ai'); e.className = 'chip ' + st; $('aiTxt').textContent = txt; };
hooks.convoChanged = fresh => { if (fresh) lastHtml.cv = null; renderConvo(true); };
hooks.prayer = p => {
  ui.newPrayer = (ui.newPrayer || 0) + 1;
  if (ui.skip) return;
  play('prayer');
  if (G.set.autoSlow && ui.speed > 1) { setSpeed(1); toast(`${p.name} is calling ORA at the terminal.`, '🙏'); }
  else toast(`${p.name} calls ORA at the terminal.`, '🙏');
};

let started = false, last = performance.now(), saveAt = 0, failed = 0;
// One frame. An error in one part is reported once and the loop goes on (before Phase 9 one bad frame stopped
// the game for good: the world froze on the first night after a hut was built).
function frame(now) {
  requestAnimationFrame(frame);
  const dtR = Math.min(.1, (now - last) / 1000); last = now;
  if (!G || !started) return;
  try {
    if (ui.skip) doSkip();
    else if (!ui.paused && ui.speed > 0) { let gm = 24 * ui.speed * dtR; while (gm > 0) { const d = Math.min(10, gm); stepSim(d); gm -= d; } }
    updateCamera(dtR); render(now / 1000); uiTick(now); tickChrome(); tickPowers(now); tickCodex(); drawPortrait(now / 1000); tickSound(now, cam.z);
    if (G.set.autosave && now - saveAt > 30000) { saveAt = now; saveWorld(); }
    if (!G.people.length && !ui.skip && !G._ended) { G._ended = true; toast('Everyone has died. Only ORA is left, humming in the wreck.', '🕊'); chron('The last colonist died. The landing zone falls silent.', 'd1'); }
  } catch (e) {
    if (!failed++) { console.error(e); toast(`Something went wrong in the world (${e.message}). It keeps running; a save and reload may help.`, '🛠'); }
  }
}
setInterval(() => { if (G && started) mindsTick(); }, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden && G && started) saveWorld(); });

function begin() {
  renderTerrain(); centerOnShrine(); resetPanels(); resetChrome(); ui.resetting = false; ui.sel = null; ui.follow = null;
  $('start').style.display = 'none'; started = true; failed = 0;
  syncSpeeds(); setTab('vil'); initAI();
}

$('newBtn').onclick = async () => { await deleteSave(); createWorld(); begin(); };
$('contBtn').onclick = async () => {
  try { const g = await readSave(); if (g) { restoreWorld(g); begin(); return; } }
  catch (e) { console.error(e); oldSave(e); toast(`The saved world could not be loaded: ${e.message}`); return; }
  createWorld(); begin();
};
// A world from before the landing (Phase 14) cannot continue: say so on the start screen, and keep it until the
// player starts a new landing (which replaces it).
function oldSave(e) {
  if (!e || e.code !== 'pre-landing') return;
  $('contBtn').style.display = 'none';
  const n = $('oldSave'); n.textContent = 'Your saved world is from Eden before the landing. It cannot continue in this version; it stays saved until you start a new landing.'; n.style.display = '';
}
hasSave().then(async h => {
  if (!h) return;
  try { await readSave(); $('contBtn').style.display = ''; } catch (e) { if (e.code === 'pre-landing') oldSave(e); else $('contBtn').style.display = ''; }
});

// Delete the save and go back to the start screen, without reloading the page (Options, Phase 9).
ui.restart = async () => {
  ui.resetting = true; started = false; ui.skip = null; $('skipbar').classList.remove('show');
  await deleteSave();
  $('contBtn').style.display = 'none'; $('start').style.display = ''; tagline();
};

// Lines under the title on the start screen, one after another.
const TAGS = ['A living world, one message at a time.', 'Now with 100% more free will.', 'Contains: one wreck, five humans, zero instructions.', 'Terms of service: Solvane Interstellar is not responsible for crashes.',
  'Results may vary. Messages may go unanswered.', 'They will name the stars. They may name one after you.', 'Warning: colonists may develop opinions.',
  'No colonists were harmed in the making of this world. Yet.', 'Berries not included. Actually, berries included.'];
let tagI = 0, tagTimer = 0;
function tagline() {
  clearInterval(tagTimer); const e = $('tagline');
  tagTimer = setInterval(() => { if ($('start').style.display === 'none') { clearInterval(tagTimer); return; }
    e.classList.add('swap'); setTimeout(() => { tagI = (tagI + 1) % TAGS.length; e.textContent = TAGS[tagI]; e.classList.remove('swap'); }, 400); }, 3600);
}
tagline();

// Debug and test hooks.
window.__eden = {
  get G() { return G; }, step: stepSim, ui, ai, cam, storage, ACTIONS,
  begin, newWorld: () => { createWorld(); }, startConvo, sendToPerson, mindsTick, describe, worldRules, cleanPlan, fallbackPlan,
  saveWorld, readSave, serialize, explore, nameLand, reachable, regionK, fx: { poke, hop, fxCount }, cast, usePower, sound: { snd, soundState, play }, dev: { addObj, mkPerson, snapshot },
};
requestAnimationFrame(frame);
