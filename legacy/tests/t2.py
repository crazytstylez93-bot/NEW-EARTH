import asyncio, json, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        await pg.goto('file:///home/claude/eden/index.html')
        await pg.click('#newBtn'); await pg.wait_for_timeout(500)
        for yrs in range(1,9):
            r = await pg.evaluate("""async(y)=>{const E=__eden,G=E.G;const t0=performance.now();const end=G.T+36*1440;
              let inside=0,cold=0,samples=0,mx=0;
              while(G.T<end){E.step(30);if(Math.floor(G.T/30)%12===0){samples++;for(const p of G.people){if(p.inside)inside++;if(p.cold)cold++}}}
              const o=G.objs.reduce((m,o)=>(m[o.type]=(m[o.type]||0)+1,m),{});
              return {y,ms:Math.round(performance.now()-t0),pop:G.people.length,births:G.stats.births,deaths:G.stats.deaths,inside,cold,samples,objs:o,sites:(G.objs.filter(o=>o.type==='site').map(s=>s.kind+':'+Math.round(s.prog*100))),
                causes:G.dead.slice(-6).map(d=>d.cause),fuel:(G.objs.filter(o=>o.type==='fire').map(f=>Math.round(f.fuel||0)))}}""",yrs)
            print(json.dumps(r))
            if r['pop']==0: break
        pr = await pg.evaluate("()=>{const G=__eden.G;return G.inbox.slice(-12).map(m=>m.name+': '+m.text)}")
        print('PRAYERS',json.dumps(pr,indent=0))
        print('ERRS',errs[:5])
        await pg.screenshot(path='/home/claude/tests/v2a.png')
        await b.close()
asyncio.run(main())
