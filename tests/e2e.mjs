// Browser test of the built game (dist/index.html) with headless Chromium.
//   npm run e2e        (builds first)
// Screenshots go to tests/out/.
import { createRequire } from 'module';
import fs from 'fs';
import assert from 'assert/strict';
import { SAVE_VERSION } from '../src/persist/migrate.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const TARGET = process.argv[2] || '../dist/index.html';   // node tests/e2e.mjs ../release/index.html
const URL_ = new URL(TARGET, import.meta.url).href;
const OUT = new URL('./out/', import.meta.url);
fs.mkdirSync(OUT, { recursive: true });
const shot = name => new URL(name, OUT).pathname;
const v2save = fs.readFileSync(new URL('./fixtures/v2-save.json', import.meta.url), 'utf8');

// A stand-in for Claude, so AI code paths run without a network.
const STUB = `window.__calls={minds:0,convo:0,devil:0};
window.claude={use:async n=>{if(n!=='sample')return null;
  return async prompt=>{
    if(prompt.startsWith('Reply with'))return{text:'OK'};
    await new Promise(r=>setTimeout(r,20));
    if(prompt.includes('inner minds')){__calls.minds++;const v=JSON.parse(prompt.split('VILLAGERS:\\n')[1]);
      return{text:JSON.stringify(v.map(x=>({id:x.id,thought:'I wonder what lies beyond the sea.',say:'',plan:[{a:'gather',what:'berries',n:2},{a:'eat'}]})))}}
    if(prompt.includes('standing at the ship')){__calls.convo++;return{text:'{"reply":"I hear you. You want us to share. Will you stay with us?","will_tell":"The voice wants us to share.","feeling":"awe","trust":5}'}}
    if(prompt.includes('the Whisperer: something')){__calls.devil++;return{text:'{"whisper":"They do not love you."}'}}
    return{text:'{}'}}}};`;

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['ok', name]); console.log('ok  ', name); }
  catch (e) { results.push(['FAIL', name]); console.log('FAIL', name, '\n     ', e.message.split('\n').slice(0, process.env.E2E_VERBOSE ? 12 : 1).join('\n      ')); }
}

const browser = await chromium.launch();
async function page(ctx, opts = {}) {
  const pg = await ctx.newPage({ viewport: { width: 1500, height: 850 } });
  pg.errors = [];
  pg.on('pageerror', e => pg.errors.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') pg.errors.push(m.text()); });
  if (opts.stub) await pg.addInitScript(STUB);
  await pg.goto(URL_);
  return pg;
}
const years = (pg, n) => pg.evaluate(n => { const E = __eden, G = E.G, end = G.T + n * 36 * 1440; while (G.T < end && G.people.length) E.step(10); }, n);

// 1. New world, play, save, reload, continue.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  let saved;
  await check('fresh start shows no Continue button', async () => {
    await pg.waitForTimeout(300);
    assert.equal(await pg.isVisible('#contBtn'), false);
  });
  await check('new world runs a year and every tab renders', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, 1);
    await pg.click('#tabs button[data-t=tree]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /Era reached/);
    await pg.click('[data-tech="foraging"]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /Known since the landing/);
    await pg.click('#tabs button[data-t=soc]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /band led by its elders|chief/);
    assert.match(await pg.textContent('#tabBody'), /How it began/);
    for (const t of ['ppl', 'vg', 'chr', 'opt', 'vil']) { await pg.click(`#tabs button[data-t=${t}]`); await pg.waitForTimeout(150); }
    await pg.evaluate(() => { __eden.ui.sel = __eden.G.people[0].id; });
    await pg.waitForTimeout(400);
    assert.match(await pg.textContent('#tabBody'), /Knows how to/);
    assert.match(await pg.textContent('#tabBody'), /House and standing/);
    await pg.screenshot({ path: shot('e2e-play.png') });
    assert.deepEqual(pg.errors, []);
  });
  await check('the Lord speaks at the shrine; a faith forms and shows in the Faith tab', async () => {
    const said = ['Share your food with the hungry.', 'Do not eat the pink fruit.', 'Be kind to one another.'];
    for (const [i, text] of said.entries()) {
      await pg.evaluate(async ({ i, text }) => {
        const G = __eden.G; G.set.ai = false; G.shrineBuilt = true;
        const p = G.people[i % G.people.length]; p.faith = .8;
        __eden.startConvo(p.id); G.convo.arrived = true;
        await __eden.sendToPerson(text); G.convo = null;
      }, { i, text });
      await pg.waitForTimeout(100);
    }
    await pg.click('#tabs button[data-t=fth]'); await pg.waitForTimeout(400);
    const body = await pg.textContent('#tabBody');
    assert.match(body, /Faiths/); assert.match(body, /founded by/);
    assert.match(body, /Share your food with the hungry/);
    assert.match(body, /Your words, as they were understood/);
    await pg.screenshot({ path: shot('e2e-faith.png') });
    await pg.click('#tabs button[data-t=vil]'); await pg.waitForTimeout(150);
    assert.deepEqual(pg.errors, []);
  });
  await check('the world beyond the sea shows in the World tab and on the map (M)', async () => {
    await pg.evaluate(() => {
      const E = __eden, G = E.G;
      const lands = [...E.reachable('0,0', 'galley', 20).keys()].filter(k => k !== '0,0' && E.regionK(k).land);
      for (const k of lands.slice(0, 30)) E.explore.see(k, [G.people[0].id], 1);
      E.nameLand(lands[0]); G.world.found[lands[1]] = ['copper_ore']; E.nameLand(lands[1]);
      const crew = G.people.slice(-2).map(p => ({ ...p, id: p.id + 100000, kids: [], parents: [], know: p.know.slice() }));
      E.explore.foundSettlement({ crew, target: lands[3], boat: 'sail', state: 'away' });
    });
    await pg.click('#tabs button[data-t=wld]'); await pg.waitForTimeout(500);
    const body = await pg.textContent('#tabBody');
    assert.match(body, /Beyond the sea/); assert.match(body, /Settlements/); assert.match(body, /copper ore in/);
    await pg.keyboard.press('m'); await pg.waitForTimeout(400);
    assert.ok(await pg.isVisible('#wmCanvas'));
    assert.match(await pg.textContent('#wmInfo'), /regions known/);
    await pg.screenshot({ path: shot('e2e-world.png') });
    await pg.keyboard.press('m'); await pg.waitForTimeout(200);
    assert.ok(!(await pg.isVisible('#wmCanvas')));
    await pg.click('#tabs button[data-t=vil]'); await pg.waitForTimeout(150);
    assert.deepEqual(pg.errors, []);
  });
  await check('following along: History graphs and book, the family of faiths, filtered news', async () => {
    await pg.evaluate(() => { const E = __eden; for (let i = 0; i < 36 * 3; i++) for (let k = 0; k < 144; k++) E.step(10); });
    await pg.click('#tabs button[data-t=his]'); await pg.waitForTimeout(600);
    let body = await pg.textContent('#tabBody');
    assert.match(body, /The village over the years/); assert.match(body, /Births and deaths each year/); assert.match(body, /The history book/);
    assert.ok(await pg.locator('svg[data-chart]').count() >= 4, 'graphs are drawn');
    const box = await pg.locator('svg[data-chart]').first().boundingBox();
    await pg.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await pg.waitForTimeout(150);
    assert.match(await pg.locator('.chTip').first().textContent(), /year \d+/);
    await pg.screenshot({ path: shot('e2e-history.png') });
    await pg.click('[data-hcat=faith]'); await pg.waitForTimeout(400);
    assert.match(await pg.textContent('#tabBody'), /Faith and ORA/);
    await pg.click('#tabs button[data-t=fth]'); await pg.waitForTimeout(500);
    body = await pg.textContent('#tabBody');
    assert.match(body, /The family of faiths/); assert.match(body, /Holy places/);
    await pg.screenshot({ path: shot('e2e-faith-tree.png') });
    await pg.click('#tabs button[data-t=chr]'); await pg.waitForTimeout(300);
    await pg.click('[data-ccat=life]'); await pg.waitForTimeout(400);
    assert.match(await pg.textContent('#tabBody'), /Births, love and deaths/);
    await pg.click('#tabs button[data-t=opt]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /Pop-up news/);
    await pg.uncheck('[data-mute=life]');
    assert.deepEqual(await pg.evaluate(() => __eden.G.set.mute), ['life']);
    await pg.check('[data-mute=life]');
    await pg.click('#tabs button[data-t=vil]'); await pg.waitForTimeout(150);
    assert.deepEqual(pg.errors, []);
  });
  await check('save goes to IndexedDB', async () => {
    saved = await pg.evaluate(async () => { const T = __eden.G.T, pop = __eden.G.people.length; const ok = await __eden.saveWorld(); return { ok, backend: __eden.storage.backend, T, pop }; });   // the world is written when the save starts; the game runs on while it is stored
    assert.equal(saved.ok, true);
    assert.equal(saved.backend, 'indexedDB');
  });
  await check('reload and continue restores the same world', async () => {
    await pg.evaluate(() => { __eden.G.set.autosave = false; });
    await pg.reload();
    await pg.waitForSelector('#contBtn', { state: 'visible' });
    await pg.click('#contBtn');
    await pg.waitForTimeout(300);
    const now = await pg.evaluate(() => ({ T: __eden.G.T, pop: __eden.G.people.length, v: __eden.G.v }));
    assert.equal(now.v, SAVE_VERSION);
    assert.equal(now.pop, saved.pop);
    assert.ok(now.T >= saved.T && now.T - saved.T < 600, `time jumped: ${saved.T} -> ${now.T}`);
    assert.deepEqual(pg.errors, []);
  });
  await check('delete save and restart asks in the page and leaves no save behind', async () => {
    let native = false; pg.once('dialog', d => { native = true; d.dismiss(); });
    await pg.click('#tabs button[data-t=opt]');
    await pg.click('#resetW');
    await pg.click('#dlg .no');                      // "Keep my world": nothing happens
    await pg.waitForTimeout(300);
    assert.equal(await pg.isVisible('#start'), false);
    await pg.click('#resetW');
    await pg.click('#dlg .yes');
    await pg.waitForSelector('#start', { state: 'visible' });
    assert.equal(native, false, 'no browser pop-up (the viewer refuses them)');
    assert.equal(await pg.isVisible('#contBtn'), false);
    assert.equal(await pg.evaluate(async () => !!(await window.__eden.readSave())), false, 'the save is gone');
    await pg.click('#newBtn'); await pg.waitForTimeout(400);
    assert.equal(await pg.evaluate(() => window.__eden.G.people.length), 5, 'five walk out of the wreck');
  });
  await ctx.close();
}

// 2. A save from before the landing (Phase 14) is not continued: the start screen says so and keeps it until
// a new landing starts.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('a save from before the landing is kept but cannot continue; a new landing starts', async () => {
    await pg.evaluate(s => localStorage.setItem('eden_world_v2', s), v2save);
    await pg.reload();
    await pg.waitForSelector('#oldSave', { state: 'visible' });
    assert.match(await pg.textContent('#oldSave'), /before the landing/);
    assert.equal(await pg.isVisible('#contBtn'), false);
    assert.ok(await pg.evaluate(() => !!localStorage.getItem('eden_world_v2')), 'the old save is still there');
    await pg.click('#newBtn'); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => ({ v: __eden.G.v, pop: __eden.G.people.length, crew: __eden.G.people.every(p => p.crew) }));
    assert.equal(r.v, SAVE_VERSION); assert.equal(r.pop, 5); assert.ok(r.crew);
    await years(pg, 1);
    assert.deepEqual(pg.errors.filter(e => !/before the landing/.test(e)), []);
  });
  await ctx.close();
}

// 2b. Without IndexedDB (some sandboxes), saves fall back to localStorage.
{
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { value: undefined }); } catch (e) { /* ignore */ } });
  const pg = await page(ctx);
  await check('without IndexedDB, saves use localStorage and continue works', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, .5);
    const r = await pg.evaluate(async () => { __eden.G.set.autosave = false; const ok = await __eden.saveWorld(); return { ok, backend: __eden.storage.backend, pop: __eden.G.people.length }; });
    assert.equal(r.ok, true); assert.equal(r.backend, 'localStorage');
    await pg.reload();
    await pg.waitForSelector('#contBtn', { state: 'visible' });
    await pg.click('#contBtn');
    await pg.waitForTimeout(300);
    assert.equal(await pg.evaluate(() => __eden.G.people.length), r.pop);
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 3. AI minds and talking at the shrine, through the real UI, with the stub.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx, { stub: true });
  await check('AI minds think and plans run', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await pg.evaluate(() => { const E = __eden; let n = 0; while (!E.G.shrineBuilt && n++ < 5000) E.step(10); E.ui.speed = 4; });
    await pg.waitForFunction(() => __calls.minds > 0 && __eden.G.people.some(p => p.thought), null, { timeout: 15000 });
    assert.match(await pg.textContent('#ai'), /Claude/);
  });
  await check('minds at scale: tiers, the AI budget in Options, and a life story', async () => {
    const id = await pg.evaluate(() => {
      const E = __eden, p = E.G.people[0];
      p.past = [{ y: 2, text: 'In year 2: we raised the shrine together.', imp: 7, by: 'rules' }];
      E.ui.sel = p.id; return p.id;
    });
    await pg.click('#tabs button[data-t=vil]'); await pg.waitForTimeout(600);
    const v = await pg.textContent('#tabBody');
    assert.match(v, /Mind: key mind/); assert.match(v, /Life so far/); assert.match(v, /raised the shrine/);
    await pg.click('#tabs button[data-t=opt]'); await pg.waitForTimeout(400);
    const o = await pg.textContent('#tabBody');
    assert.match(o, /AI budget/); assert.match(o, /Key minds/); assert.match(o, /key · \d+ aware/); assert.match(o, /AI calls in the last 10 minutes: [1-9]/);
    await pg.click('#tabs button[data-t=vil]'); await pg.waitForTimeout(150);
    assert.deepEqual(pg.errors, []);
  });
  await check('the Lord speaks to a villager and gets an answer', async () => {
    const id = await pg.evaluate(() => __eden.G.people[0].id);
    await pg.selectOption('#callSel', String(id));
    await pg.click('#callBtn');
    await pg.evaluate(() => { const E = __eden; let n = 0; while (!(E.G.convo && E.G.convo.arrived) && n++ < 2000) E.step(5); });
    await pg.waitForSelector('#cvIn:not([disabled])');
    await pg.fill('#cvIn', 'I am with you. Share what you have.');
    await pg.click('#cvSend');
    await pg.waitForFunction(() => document.querySelectorAll('#cvLog .b.p').length > 0, null, { timeout: 10000 });
    assert.match(await pg.textContent('#cvLog'), /Will you stay with us/);
    await pg.screenshot({ path: shot('e2e-shrine.png') });
    await pg.click('#cvEnd');
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 4. Phase 9: the frame keeps going at night with huts standing, the panel hides, villagers hop when poked,
//    big moments leave something on screen, and fullscreen falls back quietly when it is refused.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('play and feel: nights with huts, hiding the panel, poking, effects', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, 3);
    assert.ok(await pg.evaluate(() => (__eden.G.objs.filter(o => o.type === 'hut').length) > 0), 'a hut stands after three years');
    await pg.evaluate(() => { const G = __eden.G; G.T = Math.floor(G.T / 1440) * 1440 + 23 * 60; G.set.night = true; });
    const t0 = await pg.evaluate(() => __eden.G.T);
    await pg.waitForTimeout(1500);
    assert.ok(await pg.evaluate(t0 => __eden.G.T > t0, t0), 'time still moves at night');
    await pg.keyboard.press('h');
    assert.equal(await pg.evaluate(() => document.body.classList.contains('nopanel')), true);
    await pg.click('#panelBtn');
    assert.equal(await pg.evaluate(() => document.body.classList.contains('nopanel')), false);
    const hopped = await pg.evaluate(async () => { const p = __eden.G.people[0]; __eden.fx.poke(p); await new Promise(r => setTimeout(r, 120)); return __eden.fx.hop(p); });
    assert.ok(hopped > 0, 'a poked villager hops');
    assert.ok(await pg.evaluate(() => __eden.fx.fxCount() > 0), 'poking leaves sparkles');
    await pg.screenshot({ path: shot('e2e-night.png') });
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 5. Phase 10: the Lord's hand. Powers from the bar (one at once, one aimed at the world), the Book of Deeds.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('the Lord\'s hand: a rainbow, aimed lightning, and the Book of Deeds', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, 1);
    await pg.evaluate(() => { __eden.G.lord.grace = 150; });
    await pg.waitForTimeout(400);
    // Phase 15: the reactor line, and all the powers (sixteen since Phase 17's archive) in the bar.
    assert.equal(await pg.locator('#powers [data-pw]').count(), 16);
    assert.match(await pg.textContent('#reactor'), /⚛ \d+\/(120|240)/);
    // Phase 16: ORA's encyclopedia opens with E and shows what the colony has met.
    await pg.keyboard.press('e'); assert.ok(await pg.isVisible('#codex'));
    assert.match(await pg.textContent('#codexBody'), /Lantern tree/); assert.ok(await pg.locator('#codexBody canvas').count() >= 13);
    await pg.keyboard.press('Escape'); assert.equal(await pg.isVisible('#codex'), false);
    // Phase 17–19: the memory of Earth in the Knowledge tab; trust in ORA in the Beliefs tab; the pods and ruins out on the land.
    await pg.click('#tabs button[data-t=tree]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /Memory of Earth: (remembered|told)/);
    await pg.click('#tabs button[data-t=fth]'); await pg.waitForTimeout(300);
    assert.match(await pg.textContent('#tabBody'), /Trust in ORA/); assert.match(await pg.textContent('#tabBody'), /Keepers of ORA/);
    assert.equal(await pg.evaluate(() => __eden.G.objs.filter(o => o.type === 'ruin').length), 2);
    await pg.click('#powers [data-pw=warn]');
    assert.ok(await pg.evaluate(() => __eden.G.lord.used.warn === 1), 'the storm warning was given');
    await pg.click('#powers [data-pw=sign]');
    assert.ok(await pg.evaluate(() => __eden.G.lord.used.sign === 1), 'the rainbow was worked');
    await pg.click('#powers [data-pw=bolt]');
    assert.equal(await pg.evaluate(() => document.body.classList.contains('aiming')), true, 'lightning waits for a place');
    await pg.mouse.click(700, 400);   // right of the news cards, which take clicks of their own
    assert.ok(await pg.evaluate(() => __eden.G.lord.used.bolt === 1), 'and strikes where clicked');
    assert.equal(await pg.evaluate(() => document.body.classList.contains('aiming')), false);
    await pg.keyboard.press('b');
    assert.ok(await pg.isVisible('#book'));
    const txt = await pg.textContent('#bookBody');
    assert.match(txt, /Still Running/); assert.match(txt, /Abracadabra/); assert.match(txt, /Your interventions/);
    await pg.screenshot({ path: shot('e2e-book.png') });
    await pg.keyboard.press('Escape');
    assert.equal(await pg.isVisible('#book'), false);
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 6. Phase 11: sound. It starts on the first click, every kind of sound plays without errors, V and the speaker
// button turn it off and on, and the settings in Options are kept in this browser.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('sound: starts on the first click, plays every sound, V mutes, Options keep the levels', async () => {
    assert.equal(await pg.evaluate(() => __eden.sound.soundState().ready), false, 'no sound before a click');
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G && __eden.sound.soundState().state === 'running', null, { timeout: 5000 });
    const played = await pg.evaluate(async () => {
      const S = __eden.sound, names = ['birth', 'death', 'partners', 'discovery', 'built', 'deed', 'prayer', 'disaster', 'nope', 'book', 'aim',
        ...['rain', 'bless', 'heal', 'manna', 'calm', 'sign', 'forest', 'bolt'].map(k => 'miracle.' + k)];
      const ok = []; for (const n of names) { if (S.play(n)) ok.push(n); await new Promise(r => setTimeout(r, 20)); }
      return { ok, again: [S.play('poke', false), S.play('poke', false)] };
    });
    assert.equal(played.ok.length, 19, 'every sound plays: ' + played.ok.join(' '));
    assert.deepEqual(played.again, [true, false], 'the same sound right after is skipped');
    await pg.evaluate(() => { __eden.ui.speed = 16; });
    await pg.waitForTimeout(2500);                                   // ambience and music run with the world
    await pg.keyboard.press('v');
    await pg.waitForFunction(() => __eden.sound.soundState().state === 'suspended');
    assert.equal(await pg.textContent('#sndBtn'), '🔇');
    assert.equal(await pg.evaluate(() => __eden.sound.play('birth')), false, 'nothing plays while off');
    await pg.click('#sndBtn');
    await pg.waitForFunction(() => __eden.sound.soundState().state === 'running');
    await pg.click('#tabs [data-t=opt]');
    await pg.fill('[data-snd=music]', '0.2');
    await pg.dispatchEvent('[data-snd=music]', 'input');
    assert.match(await pg.textContent('#o_snd_music'), /20%/);
    assert.equal(await pg.evaluate(() => JSON.parse(localStorage.getItem('eden.sound')).music), 0.2);
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 7. Phase 12: trade between areas. Prices and a work camp in the Village tab, the camp on the world map.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('trade: prices, a timber camp in the Village tab and on the world map', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, 1);
    await pg.evaluate(() => {
      const E = __eden, G = E.G, k = [...E.reachable('0,0', 'canoe', 13).keys()].find(k => E.regionK(k).land && E.regionK(k).biome === 'forest');
      G.world.known[k] = { t: G.T, by: [] };
      E.explore.campWork({ kind: 'camp', target: k, good: 'wood', boat: 'canoe', crew: G.people.slice(0, 2), goods: {} });
    });
    await pg.click('#tabs [data-t=vg]');
    await pg.waitForTimeout(600);
    const txt = await pg.textContent('#tabBody');
    assert.match(txt, /Trade/); assert.match(txt, /wood ×/); assert.match(txt, /timber camp/); assert.match(txt, /1 trip/);
    await pg.screenshot({ path: shot('e2e-trade.png') });
    await pg.keyboard.press('m');
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: shot('e2e-trade-map.png') });
    await pg.keyboard.press('Escape');
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

// 8. Phase 13: the village grows visibly. Cottages, tiled houses, a well and walls are drawn, and the History tab
// shows the village then and now.
{
  const ctx = await browser.newContext();
  const pg = await page(ctx);
  await check('village grows: better homes, a well and walls are drawn; History shows then and now', async () => {
    await pg.click('#newBtn');
    await pg.waitForFunction(() => __eden.G);
    await years(pg, 1);
    await pg.evaluate(() => {
      const E = __eden, G = E.G, sh = G.shrinePos, huts = G.objs.filter(o => o.type === 'hut');
      huts.forEach((h, i) => { h.lvl = i % 3; });
      E.dev.addObj('well', sh.x + 3, sh.y + 5); E.dev.addObj('gate', sh.x, sh.y + 12);
      G.society.stage = 1;
    });
    await pg.waitForTimeout(800);                                    // a few frames with the new sprites
    await pg.screenshot({ path: shot('e2e-village.png') });
    await pg.click('#tabs [data-t=his]');
    await pg.waitForSelector('#thenNow');
    const max = +(await pg.getAttribute('#tnYear', 'max'));
    assert.ok(max >= 1, 'a picture from year 1 and one of now');
    assert.match(await pg.textContent('#tnCap'), /Now, year \d+ · \d+ people · \d+ homes .*walled/);
    const inked = () => pg.evaluate(() => { const c = document.getElementById('thenNow'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    assert.ok(await inked() > 1000, 'the village is drawn');
    await pg.fill('#tnYear', '0');
    await pg.dispatchEvent('#tnYear', 'input');
    assert.match(await pg.textContent('#tnCap'), /^Year 1\b/);
    await pg.screenshot({ path: shot('e2e-thennow.png') });
    assert.deepEqual(pg.errors, []);
  });
  await ctx.close();
}

await browser.close();
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
