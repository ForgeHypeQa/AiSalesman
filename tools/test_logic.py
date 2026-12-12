"""Check the assistant, orders, agent and saved data. Prints PASS or FAIL for each check.
Needs: pip install playwright && playwright install chromium
"""
import asyncio,json
from playwright.async_api import async_playwright
import os, pathlib
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('demo', 'index.html').as_uri()
CHROME = os.environ.get('CHROME')  # optional path to a Chrome binary; Playwright's own browser is used if unset
JS=r"""
(()=>{const R=[];const ok=(n,c)=>R.push((c?'PASS ':'FAIL ')+n);
resetDemo(); UI.chatChannel=3; const c=shopperConv();
customerSays(c,'Wash korle rong uthbe?'); ok('unknown -> needs',c.state==='needs'&&S.ai.unanswered[0].count===4);
staffSays(c,'Na apu, rong uthbe na. Halka hate dhuben.'); ok('staff reply -> draft',S.ai.drafts[0].a.startsWith('Na apu')&&c.state==='human'&&!S.ai.unanswered.some(u=>/Wash/.test(u.q)));
S.ai.faqs.unshift({q:S.ai.drafts[0].keys,a:S.ai.drafts[0].a,on:true});S.ai.drafts.shift(); backToAI(c.id);
customerSays(c,'apu wash korle rong uthbe?'); const m=c.msgs[c.msgs.length-1]; ok('saved reply used',m.from==='ai'&&m.src==='Saved reply'&&m.text.startsWith('Na apu'));
S.ai.facts.deliveryIn=60; customerSays(c,'delivery charge koto?'); ok('facts used',/৳60/.test(c.msgs[c.msgs.length-1].text));
customerSays(c,'A110 price?'); ok('code lookup',/Cornflower/.test(c.msgs[c.msgs.length-1].text)&&c.ctx.product===9);
customerSays(c,'eta nibo'); ok('order start -> details (one size)',c.ctx.stage==='details');
customerSays(c,'Rina Begum, 01711000222, House 3, Road 2, Sylhet'); ok('typed details parsed',c.ctx.stage==='confirm'&&c.ctx.details.name==='Rina Begum'&&/Sylhet/.test(c.ctx.details.address)&&c.ctx.details.phone==='01711000222');
const before=S.products[9].stock; customerSays(c,'ok'); const o=S.orders[0]; ok('order placed outside dhaka',o.name==='Rina Begum'&&o.zone==='out'&&o.delivery===130&&o.total===3150+130&&S.products[9].stock===before-1);
customerSays(c,'amar order kothay?'); ok('status reply',/#1049/.test(c.msgs[c.msgs.length-1].text));
approveOrder(o.id); bookCourier(o.id,'Pathao'); pickedUp(o.id); ok('order flow notifies chat',o.status==='shipping'&&c.msgs.filter(m=>m.src==='Order update').length===3);
customerSays(c,'pink saree ache?'); ok('colour synonym',[0,11].includes(c.ctx.product));
customerSays(c,'shawl dekhan'); ok('browse shawls',c.msgs[c.msgs.length-1].card&&c.msgs[c.msgs.length-1].card.type==='products');
customerSays(c,'tomra fraud'); ok('upset handoff',c.state==='needs');
const t=AI.test('bKash number den'); ok('dry test no side effects',t.out.length===1&&!S.convs.some(x=>x.id==='test'));
const t2=AI.test('আপু দাম কত?'); ok('bangla reply',/[ঀ-৿]/.test(t2.out[0].text));
S.ai.enabled=false; UI.chatChannel=1; const c2=shopperConv(); customerSays(c2,'hello'); ok('AI off -> needs, no reply',c2.state==='needs'&&c2.msgs.length===1); S.ai.enabled=true;
agentSend('When asked about eid offer, say 10% off and free delivery till Friday'); let L=S.agent.log[S.agent.log.length-1]; ok('agent teach card',L.cards.length===1&&L.cards[0].action.type==='faq'&&/free delivery/.test(L.cards[0].action.a));
agentConfirm(S.agent.log.length-1,0); ok('agent faq applied',AI.test('eid offer ache?').out[0].text.startsWith('10% off'));
agentUndo(0); ok('agent undo',!S.ai.faqs.some(f=>f.q==='eid offer'));
agentSend('Delivery outside Dhaka 150'); agentConfirm(S.agent.log.length-1,0); ok('agent fact',S.ai.facts.deliveryOut===150);
agentSend('Approve the pending orders'); L=S.agent.log[S.agent.log.length-1]; const n=L.cards[0].action.ids.length; agentConfirm(S.agent.log.length-1,0); ok('agent approve',n>0&&!S.orders.some(o=>o.status==='pending'));
agentSend('stock of onyx shawl 9'); agentConfirm(S.agent.log.length-1,0); ok('agent stock',S.products[17].stock===9);
agentSend('blah blah'); ok('agent help',/I can change/.test(S.agent.log[S.agent.log.length-1].text));
UI.bag={'1:M':1}; UI.view='shop'; render(); cart(true,'out'); const f=document.getElementById('checkoutForm'); f.name.value='Test Buyer'; f.requestSubmit(); ok('storefront order',S.orders[0].name==='Test Buyer'&&S.orders[0].source==='Storefront'&&S.orders[0].delivery===150);
save(); return R.join('\n')})()
"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1280,'height':800}); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500)
        print(await pg.evaluate(JS))
        await pg.reload(); await pg.wait_for_timeout(400)
        print('persist after reload:',await pg.evaluate("S.orders[0].name+' / faqs '+S.ai.faqs.length+' / deliveryOut '+S.ai.facts.deliveryOut"))
        for pgname in ['inbox','orders','training','agent','overview','live','products','settings']:
            await pg.evaluate(f"go('{pgname}')")
        await pg.evaluate("openConv(S.convs[S.convs.length-2].id);suggestReply(UI.chatId);openTrack(S.orders[1].id);resetDemo()")
        print('errors',errs); await b.close()
asyncio.run(main())
