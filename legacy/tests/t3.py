import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file:///home/claude/eden/index.html')
        await pg.click('#newBtn'); await pg.wait_for_timeout(400)
        await pg.evaluate("()=>{__eden.cam.z=1.1}")
        # first: whole island at start, then each season at midday
        await pg.evaluate("()=>{const c=__eden.cam;c.x=40*32;c.y=40*32;c.z=.62}")
        await pg.screenshot(path='island.png')
        await pg.evaluate("()=>{__eden.cam.z=1.6;const S=__eden.G.shrinePos;__eden.cam.x=S.x*32;__eden.cam.y=S.y*32}")
        for i,name in enumerate(['spring','summer','autumn','winter']):
            await pg.evaluate("""(i)=>{const E=__eden,G=E.G;const tgt=(Math.floor(G.T/(36*1440))*36+i*9+4)*1440+12*60+(G.T<0?0:0);
              if(tgt<G.T){const next=(Math.floor(G.T/(36*1440))+1)*36;E.step(0);}
              while(G.T<Math.max(tgt,G.T)&&G.T<tgt)E.step(30)}""",i)
            await pg.wait_for_timeout(700)
            await pg.screenshot(path=f'season_{name}.png')
        # catch workers
        r = await pg.evaluate("""()=>{const G=__eden.G;return G.people.map(p=>[p.name,p.cur&&p.cur.a,p.cur&&p.cur.s,p.inside])}""")
        print(r, errs)
        await b.close()
asyncio.run(main())
