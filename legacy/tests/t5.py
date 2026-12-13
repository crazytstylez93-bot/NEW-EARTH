import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1600,'height':900})
        errs=[];pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file:///home/claude/eden/index.html')
        await pg.click('#newBtn'); await pg.wait_for_timeout(400)
        # run 2 years for population/buildings
        await pg.evaluate("()=>{const E=__eden,G=E.G;const end=G.T+72*1440;while(G.T<end)E.step(30)}")
        for want,fn in [('wood',"a.a==='gather'&&a.what==='wood'&&a.s==='work'"),('fish',"a.a==='fish'&&a.s==='work'"),('build',"a.a==='build'&&a.s==='work'"),('hunt',"a.a==='hunt'")]:
            r = await pg.evaluate("""(fn)=>{const E=__eden,G=E.G;const f=new Function('a','return '+fn);
              for(let i=0;i<6000;i++){E.step(5);const p=G.people.find(p=>p.cur&&f(p.cur));if(p){E.cam.x=p.x*32;E.cam.y=(p.y-.6)*32;E.cam.z=3;return p.name}}return null}""",fn)
            await pg.wait_for_timeout(250)
            await pg.screenshot(path=f'work_{want}.png',clip={'x':350,'y':200,'width':500,'height':400})
            print(want,r)
        # night inside
        r=await pg.evaluate("""()=>{const E=__eden,G=E.G;for(let i=0;i<4000;i++){E.step(10);if(G.people.some(p=>p.inside)){const h=(byTypeHut=G.objs.find(o=>o.type==='hut'));E.cam.x=h.x*32;E.cam.y=h.y*32;E.cam.z=2.4;return G.people.filter(p=>p.inside).length}}return 0}""")
        await pg.wait_for_timeout(250);await pg.screenshot(path='night_hut.png');print('inside',r,errs)
        await b.close()
asyncio.run(main())
