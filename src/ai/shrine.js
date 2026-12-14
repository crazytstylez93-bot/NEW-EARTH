// Talking to one villager at a time at the shrine, as The Lord.
import { rr, pick, clamp } from '../core/util.js';
import { fmtT } from '../core/time.js';
import { G, ui, hooks, personById, chron, remember } from '../state.js';
import { addObj, findClear } from '../world/objects.js';
import { ai, callAI, parseJ } from './client.js';
import { describe } from './plan.js';
import { judgeHint } from './judge.js';
import { KNOWLEDGE } from '../data/knowledge.js';
import { QUESTIONS } from '../data/faith.js';
import { oraKnown } from '../data/colony.js';
import { brownout } from '../sim/power.js';
import { faithFromWords } from './faith-judge.js';
import { the, religionOf } from '../sim/faith.js';
import { remoteSpeaker, remoteDone } from '../sim/explore.js';

// remote: the id of a colony far away; its people pray at their own altar and are heard at once (sim/explore.js).
export function startConvo(pid, remote) {
  if (!G.shrineBuilt) { hooks.toast('The terminal is not finished yet.'); return; }
  if (brownout()) { hooks.toast('The terminal is dark: there is no power. The reactor needs biomass.'); return; }
  if (ui.skip) { hooks.toast('Stop skipping first.'); return; }
  if (remote && !personById(pid)) {
    if (G.convo) { hooks.toast('You can only speak to one person at a time. Let them go first.'); return; }
    const r = remoteSpeaker(remote, pid); if (!r) { hooks.toast('No one by that name lives there any more.'); return; }
    G.pmap.set(r.id, r);
  }
  const p = personById(pid); if (!p) return;
  if (G.convo && G.convo.pid !== pid) { hooks.toast('You can only speak to one person at a time. Let them go first.'); return; }
  // The latest thing they asked, if it was a particular question (sim/faith.js typedPrayer).
  const asked = G.inbox.filter(m => m.pid === pid && !m.answered).pop();
  if (!G.convo) G.convo = { pid, remote: p.remote || 0, hist: [], busy: false, arrived: !!p.remote, lastT: G.T, q: asked && asked.kind && asked.kind !== 'other' ? { kind: asked.kind, ref: asked.ref, text: asked.text } : null };
  p.asleep = false; p.held = false; p.kneel = false; p.path = []; p.cur = { a: 'attend' };
  for (const m of G.inbox) if (m.pid === pid) m.answered = true;
  hooks.convoChanged(true);
}

export function convoArrived() { if (!G.convo) return; G.convo.arrived = true; G.convo.lastT = G.T; hooks.convoChanged(); }

export function endConvo(silent) {
  const c = G.convo; if (!c) return;
  const p = personById(c.pid); G.convo = null;
  if (p && c.remote) { remoteDone(p); G.pmap.delete(p.id); }
  else if (p) { p.held = false; p.kneel = false; if (p.cur && p.cur.a === 'attend') p.cur = null; p.urgent = true; }
  hooks.convoChanged();
  if (!silent) hooks.toast('You let them go.');
}

export async function sendToPerson(text) {
  const c = G.convo; if (!c || c.busy || !c.arrived) return;
  const p = personById(c.pid); if (!p) return;
  text = text.trim().slice(0, 400); if (!text) return;
  if (!G.contacted) {
    G.contacted = true; G.contactT = G.T;
    const pos = findClear(G.shrinePos.x + 8, G.shrinePos.y - 6, 1);
    addObj('pinktree', pos[0], pos[1], { fruit: 0, bornT: G.T });
    chron('ORA spoke for the first time. A glowfruit tree sprouted near the wreck.', 'pk');
    setTimeout(() => hooks.toast('A glowfruit tree begins to grow near the terminal.'), 1500);
  }
  c.hist.push({ who: 'lord', text }); c.busy = true; c.lastT = G.T; hooks.convoChanged();
  let res = null;
  if (ai.sample && G.set.ai) {
    try {
      const lines = c.hist.slice(0, -1).slice(-8).map(h => h.who === 'lord' ? `The voice said: "${h.text}"` : `${p.name} said: "${h.text}"`).join('\n');
      const prompt = `You play ${p.name}, a colonist in a living-world simulation, on an alien planet where a colony ship, the Asterion, crashed. ${p.name} is ${p.remote ? 'at the altar of their own small settlement far beyond the sea from Eden, the first colony' : 'standing at the ship\'s terminal in the wreck'}. The voice of ORA now speaks to ${p.name}. ${oraKnown(p)} ${religionOf(p) ? `${p.name} follows ${the(religionOf(p))}, who hold ORA holy; they hear it through that faith.` : ''} They interpret the voice as they would given their own personality, mood, needs and memories. They may misunderstand, add their own meaning, doubt, fear, revere, bargain or even disagree. They do not repeat the words perfectly: they say what THEY understood.\n\nPERSON:\n${JSON.stringify(describe(p))}\n\n${c.q && c.hist.length <= 1 ? `${p.name} HAD COME TO ASK (${QUESTIONS[c.q.kind].label}): "${c.q.text}"\n` : ''}CONVERSATION SO FAR:\n${lines || '(this is the first thing the voice has ever said)'}\nORA says now: "${text}"\n\nOUTPUT JSON only: {"reply":"what ${p.name} says out loud in reply, first person, at most 60 words, beginning with how they understood ORA's words in their own terms, and ending with a NEW question or request of their own that has not been asked before","will_tell":"what ${p.name} intends to tell the other villagers about this, in their own version, at most 30 words","feeling":"one or two words","trust":-10 to 10}`;
      res = parseJ(await callAI(prompt, 'default', 'lord'));
    } catch (e) { res = null; }
  }
  if (!res || !res.reply) res = { reply: fallbackReply(text), will_tell: `The voice at the terminal said something about "${text.slice(0, 50)}".`, feeling: 'uncertain', trust: rr(-2, 4) };
  c.busy = false;
  if (!G.convo || G.convo.pid !== p.id) return;
  c.hist.push({ who: 'p', text: String(res.reply).slice(0, 500) });
  const will = String(res.will_tell || '').slice(0, 200);
  if (will) {
    p.beliefs.push(`${fmtT(G.T).slice(0, -6)}: The voice said (as I understood it): ${will}`);
    if (p.beliefs.length > 6) p.beliefs.shift();
    p.mission = will;
  }
  p.faith = clamp(p.faith + (+res.trust || 0) / 60, 0, 1);
  p.mood = clamp(p.mood + (+res.trust || 0), 0, 100);
  remember(p, `The voice at the terminal spoke to me. I understood: ${String(res.reply).slice(0, 120)}`);
  hooks.convoChanged();
  // What they took from it for the faith (sim/faith.js): teachings, and the answer to what they asked.
  const q = c.q; if (q && q.kind !== 'discovery') c.q = null;
  faithFromWords(p, text, will || res.reply, q).then(({ tenets, outcome }) => {
    if (tenets.length) hooks.toast(`${p.name} takes it as a teaching: “${tenets[0].text}”`);
    const msg = { comforted: `${p.name} is comforted.`, judged: `The leaders follow your word on the dispute.`, ignored: `The leaders would not listen to ${p.name}.`, decided: `The village turns to a new work, as you said.`, kept: `The village keeps to its work, as you said.` }[outcome];
    if (msg) setTimeout(() => hooks.toast(msg), tenets.length ? 2500 : 0);
  });
  // Did the Lord's words point at something they could learn? (sim/research.js: hint, discovery or myth)
  const before = p.know.length;
  judgeHint(p, text, will).then(out => {
    if (out === 'discovered' && p.know.length > before) hooks.toast(`${p.name} understood you: ${KNOWLEDGE[p.know[p.know.length - 1]].name.toLowerCase()}!`);
    else if (out === 'hint') hooks.toast(`${p.name} is thinking hard about what you said.`);
    else if (out === 'myth') hooks.toast(`What you said is beyond ${p.name}; it will be told as a myth.`);
  });
}

const FOLLOW = ['How much power do you have left?', 'What should we do about the cold?', 'What is the glowfruit tree?', 'May we ask you for help when we hunger?', 'Will anyone come from Earth?', 'Should I tell the others everything?'];
function fallbackReply(t) {
  return pick([
    `I heard ORA say something about "${t.slice(0, 60)}". I do not fully understand, but I will think on it.`,
    `The terminal crackled. I think you ask us to remember: "${t.slice(0, 60)}".`,
    `It is good to hear you again. I believe you said: "${t.slice(0, 60)}".`,
  ]) + ' ' + pick(FOLLOW);
}
