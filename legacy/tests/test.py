import asyncio, json, sys
from playwright.async_api import async_playwright
STUB = """
window.__calls={minds:0,convo:0,devil:0};
window.claude={use:async(n)=>{ if(n!=='sample') return null;
 const s=async(prompt,opts)=>{
  if(prompt.startsWith('Reply with')) return {text:'OK'};
  await new Promise(r=>setTimeout(r,30));
  if(prompt.includes('inner minds')){window.__calls.minds++;
    const j=prompt.split('VILLAGERS:\\n')[1];const arr=JSON.parse(j);
    return {text:JSON.stringify(arr.map(v=>({id:v.id,thought:'I wonder.',say:v.age>3?'Hello there':'',plan:[{a:'gather',what:'fruit',n:3},{a:'eat'},{a:'other',text:'hum a tune'}]})))};}
  if(prompt.includes('kneeling at the stone shrine')){window.__calls.convo++;return {text:'```json\\n{"reply":"I heard a voice say something kind about food.","will_tell":"The voice wants us to share food.","feeling":"awe","trust":6}\\n```'};}
  if(prompt.includes('trickster')){window.__calls.devil++;return {text:'{"whisper":"They do not love you."}'};}
  return {text:'[]'};
 };
 s.json=async()=>null; return s;}};
"""
async def main(use_stub):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        if use_stub: await pg.add_init_script(STUB)
        await pg.goto('file:///home/claude/eden/index.html')
        await pg.click('#newBtn')
        await pg.wait_for_timeout(500)
        r = await pg.evaluate("""()=>{const E=__eden;const G=E.G;let out={};
          for(let i=0;i<150;i++)E.step(10);
          out.shrine=G.shrineBuilt;out.pop=G.people.length;out.T=G.T;
          out.needs=G.people.map(p=>[p.name,Math.round(p.needs.food),Math.round(p.needs.thirst),Math.round(p.needs.energy),p.cur&&p.cur.a]);
          return out}""")
        print('after 25h',json.dumps(r))
        await pg.screenshot(path='/home/claude/tests/s1.png')
        # talk
        r = await pg.evaluate("""async()=>{const E=__eden,G=E.G;const a=G.people[0];E.startConvo(a.id);
           for(let i=0;i<300&&!(G.convo&&G.convo.arrived);i++)E.step(5);
           const arrived=G.convo&&G.convo.arrived;
           await E.sendToPerson('Do not fear. I am The Lord. Share what you have.');
           return {arrived,hist:G.convo&&G.convo.hist,contacted:G.contacted,pink:(window.__eden.G.objs.filter(o=>o.type==='pinktree').length),beliefs:a.beliefs}}""")
        print('talk',json.dumps(r)[:600])
        await pg.evaluate("()=>{__eden.G.convo&&document.getElementById('cvEnd').click()}")
        await pg.wait_for_timeout(300)
        # run 3 years with timing
        r = await pg.evaluate("""async()=>{const E=__eden,G=E.G;const t0=performance.now();let yrs=3;
           const end=G.T+yrs*365*1440;while(G.T<end){E.step(30)}
           return {ms:Math.round(performance.now()-t0),pop:G.people.length,births:G.stats.births,deaths:G.stats.deaths,year:G.T/525600,chron:G.chron.slice(-12).map(c=>c.text)}}""")
        print('3y',json.dumps(r))
        if use_stub:
            await pg.evaluate("()=>{__eden.ui.speed=4;}")
            await pg.wait_for_timeout(9000)
            print('calls',await pg.evaluate("()=>window.__calls"))
            print('ai state',await pg.evaluate("()=>__eden.ai.state"))
            print('thoughts',await pg.evaluate("()=>__eden.G.people.slice(0,3).map(p=>[p.name,p.thought,p.src])"))
        r = await pg.evaluate("""async()=>{const E=__eden,G=E.G;const t0=performance.now();const end=G.T+30*365*1440;let mx=0;
           while(G.T<end&&performance.now()-t0<60000){E.step(30);mx=Math.max(mx,G.people.length)}
           return {ms:Math.round(performance.now()-t0),reached:(G.T/525600).toFixed(1),pop:G.people.length,mx,births:G.stats.births,deaths:G.stats.deaths}}""")
        print('+30y',json.dumps(r))
        await pg.screenshot(path='/home/claude/tests/s2.png')
        await pg.click('button[data-t=chr]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/home/claude/tests/s3.png')
        print('ERRORS',errs[:10])
        await b.close()
asyncio.run(main(len(sys.argv)>1))
