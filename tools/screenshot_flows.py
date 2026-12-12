"""Walk the main demo flows at desktop and phone sizes and save screenshots to ./shots.
Needs: pip install playwright && playwright install chromium
"""
import asyncio,sys,json
from playwright.async_api import async_playwright
import os, pathlib
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('demo', 'index.html').as_uri()
CHROME = os.environ.get('CHROME')  # optional path to a Chrome binary; Playwright's own browser is used if unset
os.makedirs('shots', exist_ok=True)

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        errs=[]
        async def shot(pg,name,full=False): await pg.wait_for_timeout(250); await pg.screenshot(path=f'shots/{name}.jpg',type='jpeg',quality=70,full_page=full)
        ctx=await b.new_context(viewport={'width':1440,'height':900})
        pg=await ctx.new_page()
        pg.on('console',lambda m: errs.append(('console',m.text)) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e: errs.append(('pageerror',str(e))))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await shot(pg,'d_shop')
        await pg.evaluate("viewItem(1)"); await shot(pg,'d_item')
        await pg.evaluate("add('1:M');cart(true)"); await shot(pg,'d_checkout')
        await pg.evaluate("modal.close();openChat(0,8)")
        for q in ["dam koto? size ache? dhakar baire delivery den?","Return kora jabe?"]:
            await pg.fill('#csend input',q); await pg.click('#csend button.primary')
        await shot(pg,'d_chat1')
        await pg.evaluate("wantThis(8)"); await pg.evaluate("voiceNote()"); await shot(pg,'d_chat2')
        await pg.evaluate("confirmChatOrder()"); await shot(pg,'d_chat3')
        await pg.evaluate("quickAsk(3)"); await pg.evaluate("customerSays(shopperConv(),'Wash korle rong uthbe?');render()"); await shot(pg,'d_chat4')
        oid=await pg.evaluate("S.orders[0].id"); print('order',oid, await pg.evaluate("JSON.stringify(S.orders[0])"))
        await pg.evaluate(f"openTrack({oid})"); await shot(pg,'d_track')
        for page in ['overview','inbox','orders','products','live','training','agent','settings']:
            await pg.evaluate(f"go('{page}')"); await shot(pg,'d_'+page,True)
        await pg.evaluate("go('inbox');UI.inboxTab='all';render()"); await shot(pg,'d_inbox_all',True)
        await pg.evaluate("go('agent');agentSpeak();agentSend('Who needs a call today?');agentSend('Today\\'s summary')"); await shot(pg,'d_agent2',True)
        await pg.evaluate("agentConfirm(1,0);agentConfirm(1,1)"); await shot(pg,'d_agent3',True)
        await pg.evaluate(f"go('orders');approveOrder({oid});courierDialog({oid})"); await shot(pg,'d_courier')
        await pg.evaluate(f"bookCourier({oid},'Pathao');orderDialog({oid})"); await shot(pg,'d_orderdlg')
        await pg.evaluate("modal.close();go('training');practiceAsk('Custom size hobe?')"); await shot(pg,'d_training2',True)
        await ctx.close()
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        pg=await ctx.new_page()
        pg.on('console',lambda m: errs.append(('m-console',m.text)) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e: errs.append(('m-pageerror',str(e))))
        await pg.goto(URL); await pg.wait_for_timeout(800); await shot(pg,'m_shop')
        await pg.evaluate("viewItem(12)"); await shot(pg,'m_item')
        await pg.evaluate("modal.close();openChat(0,12)")
        await pg.fill('#csend input','dam koto?'); await pg.click('#csend button.primary')
        await pg.evaluate("wantThis(12)"); await shot(pg,'m_chat1')
        await pg.evaluate("pickSize('M')"); await shot(pg,'m_chat2')
        await pg.evaluate("voiceNote()"); await shot(pg,'m_chat3')
        await pg.evaluate("confirmChatOrder()"); await shot(pg,'m_chat4')
        oid=await pg.evaluate("S.orders[0].id"); await pg.evaluate(f"openTrack({oid})"); await shot(pg,'m_track',True)
        for page in ['overview','inbox','orders','training','agent']:
            await pg.evaluate(f"go('{page}')"); await shot(pg,'m_'+page,True)
        await pg.evaluate("go('inbox');UI.opened=true;render()"); await shot(pg,'m_thread',True)
        await pg.evaluate("go('agent');agentSpeak()"); await shot(pg,'m_agent2',True)
        await pg.evaluate("interfaceMenu()"); await shot(pg,'m_menu')
        print('ERRORS',json.dumps(errs,indent=1)[:3000])
        await b.close()
asyncio.run(main())
