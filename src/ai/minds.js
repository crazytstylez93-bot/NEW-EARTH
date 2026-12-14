// AI minds: villagers think in batches of up to 4 that share the same knowledge (so they share one rule text).
// Only key and aware people think with the AI (ai/tiers.js); everyone else follows the rules. Every call is paid
// for from the AI budget (ai/budget.js); when it runs low, minds wait and the rules carry on.
import { pick, rnd } from '../core/util.js';
import { G, ui, age } from '../state.js';
import { knowSig } from '../data/knowledge.js';
import { ai, setAI, callAI, parseJ } from './client.js';
import { cleanPlan, describe, worldRules } from './plan.js';
import { assignTiers } from './tiers.js';
import { canSpend } from './budget.js';
import { reflectTick } from './reflect.js';
import { WHISPERS, temptWords } from '../sim/devil.js';
import { personById } from '../state.js';

export async function mindsTick() {
  if (!ai.sample || !G || !G.set.ai || ai.busy || ui.skip || ui.paused || ui.speed === 0) return;
  const now = performance.now();
  if (now < ai.backoff || now - ai.last < 2200) return;
  const T = G.T, cd = G.set.think * 60;
  if (G.tiersAt === undefined || T - G.tiersAt > 360 || ui.sel !== ai.tierSel) { ai.tierSel = ui.sel; assignTiers(); }
  // Key people think at the usual pace; aware people four times less often; routine people never (rules).
  const due = p => { const k = p.tier === 'key' ? 1 : p.tier === 'aware' ? 4 : 0; return k && (p.urgent && T - p.lastThink >= 30 * k || T - p.lastThink >= cd * k); };
  const c = G.people.filter(p => p.alive && age(p) >= 5 && !p.asleep && !p.held && !p.aiBusy && p.src === 'rules' && due(p)
    && !(p.plan.length && p.plan[0].a === 'raise'));
  if (!c.length) { reflectTick(); return; }
  c.sort((x, y) => (y.tier === 'key' ? 1e10 : 0) + (y.urgent ? 1e9 : 0) + (T - y.lastThink) - ((x.tier === 'key' ? 1e10 : 0) + (x.urgent ? 1e9 : 0) + (T - x.lastThink)));
  const kind = c[0].tier === 'key' ? 'mind' : 'mind2';
  if (!canSpend(kind)) { setAI('on', 'Minds: Claude (saving the AI budget)'); return; }
  const sig = knowSig(c[0]);
  const batch = c.filter(p => knowSig(p) === sig && (kind === 'mind2' || p.tier === 'key')).slice(0, 4);
  ai.busy = true; ai.last = now; batch.forEach(p => p.aiBusy = true); setAI('busy', 'Minds thinking…');
  try {
    const prompt = `You are the inner minds of colonists in a living-world simulation: the people of a colony on an alien planet, where the ship Asterion crashed, and their descendants. For EACH villager below, decide what that person does next, as that individual would, from their personality, needs, memories and beliefs. Be human: vary behaviour, hold opinions, make friends and enemies, take risks, be curious, gossip, share or hoard. Survival matters but is not everything. Keep each thought short and in the first person.\n\n${worldRules(batch[0])}\n\nOUTPUT: JSON only, an array with one object per villager: [{"id":ID,"thought":"short first-person thought","say":"optional words said aloud right now (may be empty)","plan":[ ...actions... ]}]\n\nVILLAGERS:\n${JSON.stringify(batch.map(describe))}`;
    const txt = await callAI(prompt, 'quick', kind);
    let arr = parseJ(txt);
    if (arr && !Array.isArray(arr)) arr = arr.villagers || arr.minds || [arr];
    if (Array.isArray(arr)) for (const r of arr) {
      const p = personById(+(r && r.id));
      if (!p || !p.alive || !batch.includes(p)) continue;
      const plan = cleanPlan(p, r.plan); if (!plan.length) continue;
      if (r.say && String(r.say).trim()) plan.unshift({ a: 'say', text: String(r.say).slice(0, 160), tone: 'neutral' });
      p.thought = String(r.thought || '').slice(0, 160); p.plan = plan; p.src = 'ai'; p.lastThink = T; p.urgent = false;
      if (p.cur && p.cur.a === 'rest' && !p.cur.s && p.cur.t > 0) p.cur = null;
    }
    batch.forEach(p => { if (p.src !== 'ai') p.lastThink = T - cd * .6; });
    setAI('on', 'Minds: Claude');
  } catch (e) {
    if (e && e.code === 'budget') setAI('on', 'Minds: Claude (saving the AI budget)');
    else if (e && e.code === 'rate_limited') { ai.backoff = performance.now() + 20000; setAI('on', 'Minds: Claude (waiting for rate limit)'); }
    else if (e && e.code === 'not_granted') { ai.sample = null; setAI('off', 'Minds: rules (permission not granted)'); }
    else { ai.backoff = performance.now() + 6000; setAI('on', 'Minds: Claude (retrying)'); }
    batch.forEach(p => p.lastThink = T - cd * .5);
  }
  batch.forEach(p => p.aiBusy = false); ai.busy = false;
}

export async function whisperRequest(t) {
  const d = G.devil;
  const kind = d.tempt || 'doubt', fall = () => pick(rnd() < .75 ? temptWords(kind) : WHISPERS);
  if (!ai.sample || !G.set.ai) { d.whisper = fall(); return; }
  d.pend = true;
  try {
    const prompt = `You are the Whisperer: the voice of the Hum, the slow mind of this alien planet itself, cunning and hostile to the colonists who came down in the Asterion and to the machine they brought. You appear to them as a dark purple shadow with glowing eyes. You cannot touch anyone. You only whisper. Your aim is to sow doubt, envy, pride and distrust, to turn villagers against the mysterious ORA at the terminal and against one another, and to tempt them to eat the glowfruit of the strange glowfruit tree. Be subtle, personal and specific to this villager's situation: use their lonely moments, hurts and desires. Lie plausibly. One or two sentences, in simple words. Do not encourage anyone to harm or kill themselves or others; keep it psychological, not violent.\n\nTHIS TIME, TEMPT THEM TOWARD: ${kind} (${{ greed: 'taking more than their share, stealing, cheating at trade', drink: 'drinking too much', pride: 'thinking themselves above the chief and the others', envy: 'envying what others have', sloth: 'idleness, leaving the work to others', pink: 'eating the forbidden glowfruit', doubt: 'doubting ORA, the ship\'s machine, and those who speak for it' }[kind]}).\n\nVICTIM:\n${JSON.stringify(describe(t))}\nYOUR RECENT WHISPERS: ${JSON.stringify(d.hist.slice(-3))}\n\nOUTPUT JSON only: {"whisper":"..."}`;
    const r = parseJ(await callAI(prompt, 'default', 'whisper'));
    d.whisper = String((r && r.whisper) || fall()).slice(0, 220);
  } catch (e) {
    d.whisper = fall();
    if (e && e.code === 'rate_limited') { ai.dBack = true; setTimeout(() => ai.dBack = false, 20000); }
  }
  d.pend = false;
}
