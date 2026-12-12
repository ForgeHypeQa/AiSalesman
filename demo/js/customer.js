/* Customer side: the chat with the shop's assistant, and the order tracking page. */

const wave = '<svg role="img" aria-label="Voice note" width="92" height="18" viewBox="0 0 92 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 7v4M8 4v10M14 6v6M20 2v14M26 5v8M32 7v4M38 3v12M44 6v6M50 4v10M56 7v4M62 2v14M68 5v8M74 7v4M80 4v10M86 6v6"/></svg>';

function customerChat() {
  const c = shopperConv();
  if (c.pending != null) {           // opened from a product: the assistant starts with that piece
    const i = c.pending; delete c.pending; c.fresh = false;
    c.msgs.push({ from: 'ai', text: AI.priceLine(c, i), t: Date.now(), src: 'Catalog', card: { type: 'product', i } });
    save();
  }
  const last = c.msgs.length - 1, withTeam = c.state === 'needs' || c.state === 'human';
  const status = !S.ai.enabled || !S.ai.channelOn[c.channel] ? 'The team replies here' : withTeam ? 'The team is replying' : esc(S.ai.name) + ' · AI assistant';
  root.innerHTML = `<div class="cchat">
<div class="chead">${storeBtn('storebtn compact')}${avatar(SHOP.name)}<div class="grow"><h3>${esc(SHOP.name)}</h3><small>${status}</small></div>${btn('Interfaces ▾', 'interfaceMenu()', 'studio')}</div>
<div class="cbar"><div class="row" role="group" aria-label="Channel">${channels.map((n, j) => '<button aria-pressed="' + (j === UI.chatChannel) + '" class="chan ' + (j === UI.chatChannel ? 'on' : '') + '" onclick="UI.chatChannel=' + j + ';render()">' + badge(j) + '<span>' + n + '</span></button>').join('')}</div>
<select aria-label="Demo shopper" onchange="S.shopper=+this.value;save();render()">${DEMO_SHOPPERS.map((p, i) => '<option value="' + i + '" ' + (i === S.shopper ? 'selected' : '') + '>' + esc(p.name) + '</option>').join('')}</select></div>
<div class="cmsgs" id="cmsgs">${c.msgs.length ? '' : '<div class="cintro"><div class="orb">' + ic(5, 28) + '</div><h2>Chat with ' + esc(SHOP.name) + '</h2><p>' + esc(S.ai.name) + ' answers in Bangla, English or Banglish. Ask a price, send a screenshot, or place an order here.</p></div>'}
${c.msgs.map((m, k) => customerBubble(c, m, k === last)).join('')}</div>
<div class="chips">${[['dam koto?', 0], ['Size ache?', 1], ['Delivery charge koto?', 2], ['200 taka kom hobe?', 3], ['Sarees dekhan', 4], ['My order status', 5]].map(([t, k]) => '<button onclick="quickAsk(' + k + ')">' + t + '</button>').join('')}</div>
<form class="ccomposer" id="csend"><input name="q" autocomplete="off" required placeholder="Write a message" aria-label="Message"><button type="button" class="round" aria-label="Send a voice note" onclick="voiceNote()">${ic(15)}</button><button type="button" class="round" aria-label="Send a screenshot" onclick="sampleShots()">${ic(16)}</button><button class="primary">Send</button></form></div>`;
  document.getElementById('csend').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) { customerSays(c, q); render(); } };
  const d = document.getElementById('cdetails'); if (d) d.onsubmit = e => { e.preventDefault(); const f = e.target; sendDetails({ name: f.name.value.trim(), phone: f.phone.value.replace(/[\s-]/g, ''), address: f.address.value.trim() }); };
  const box = document.getElementById('cmsgs'); box.scrollTop = box.scrollHeight;
}
const QUICK = ['dam koto?', 'Size ache?', 'Delivery charge koto?', '200 taka kom hobe?', 'Sarees dekhan', 'My order status'];
function quickAsk(k) { customerSays(shopperConv(), QUICK[k]); render(); }

function customerBubble(c, m, isLast) {
  if (m.from === 'sys') return '';
  const mine = m.from === 'c', who = m.from === 'ai' ? esc(S.ai.name) + ' · AI' : m.from === 'staff' ? 'Power Ladies team' : '';
  let body = esc(m.text);
  if (m.voice) body = '<span class="voice">' + ic(20, 14) + wave + '<span>0:14</span></span><small>' + esc(m.text) + '</small>';
  if (m.photo != null) body = '<span class="shot">' + pic(m.photo) + '</span>' + body;
  return (who ? '<small class="who">' + who + '</small>' : '') + '<div class="bubble ' + (mine ? 'mine' : '') + '">' + body + '</div>' + (m.card ? customerCard(c, m.card, isLast) : '');
}
function customerCard(c, card, live) {
  const ctx = c.ctx;
  if (card.type === 'product') {
    const p = S.products[card.i];
    return '<div class="pcard"><div class="row">' + pic(card.i) + '<div class="grow"><h3>' + esc(p.name) + '</h3><small>' + code(card.i) + ' · ' + (p.stock ? 'In stock' : 'Sold out') + '</small><b>' + money(p.price) + '</b></div></div><div class="row">' + (p.stock ? btn('I want this', 'wantThis(' + card.i + ')', 'primary grow') : '') + btn('Details', 'viewItem(' + card.i + ')', 'soft grow') + '</div></div>';
  }
  if (card.type === 'products') return '<div class="prail">' + card.list.map(i => '<button class="pmini" onclick="pickPiece(' + i + ')">' + pic(i) + '<b>' + esc(S.products[i].name) + '</b><span>' + money(S.products[i].price) + '</span></button>').join('') + '</div>';
  if (card.type === 'sizes') return '<div class="sizes">' + sizesFor(card.i).map(([v, q]) => '<button ' + (q && live && ctx.stage === 'size' ? '' : 'disabled') + ' onclick="pickSize(\'' + v + '\')">' + v + '</button>').join('') + '</div>';
  if (card.type === 'details') {
    if (!(live && ctx.stage === 'details')) return '';
    const who = DEMO_SHOPPERS[S.shopper];
    return '<form class="pcard" id="cdetails"><label>Name<input name="name" required maxlength="40" value="' + esc(who.name === 'Demo shopper' ? '' : who.name) + '" placeholder="Your name"></label><label>Phone<input name="phone" required type="tel" pattern="[0-9+ -]{11,16}" placeholder="01XXXXXXXXX"></label><label>Delivery address<input name="address" required maxlength="120" placeholder="House, road, area, city"></label><button class="primary wide">Send details</button>' + btn(ic(15, 18) + 'Send a voice note instead', 'voiceNote()', 'soft wide stack') + '</form>';
  }
  if (card.type === 'summary') {
    if (!ctx.details || ctx.product == null) return '';
    const p = S.products[ctx.product], zone = zoneOf(ctx.details.address), fee = deliveryFee(zone), on = live && ctx.stage === 'confirm';
    return '<div class="pcard"><div class="row">' + pic(ctx.product) + '<div class="grow"><h3>' + esc(p.name) + '</h3><small>' + esc(ctx.size || 'One size') + ' × 1</small></div><b>' + money(p.price) + '</b></div><small>' + esc(ctx.details.name) + ' · ' + esc(ctx.details.phone) + '<br>' + esc(ctx.details.address) + '</small><div class="spread"><span>Delivery, ' + (zone === 'in' ? 'inside Dhaka' : 'outside Dhaka') + '</span><b>' + money(fee) + '</b></div><div class="spread"><b>Total, cash on delivery</b><b>' + money(p.price + fee) + '</b></div>' + (on ? '<div class="row">' + btn('Confirm order', 'confirmChatOrder()', 'primary grow') + btn('Edit', 'editDetails()', 'soft') + '</div>' : '') + '</div>';
  }
  if (card.type === 'receipt') {
    const o = findOrder(card.id); if (!o) return '';
    return '<div class="pcard"><div class="spread"><b>Order #' + o.id + '</b>' + pill(o.status) + '</div><small>' + o.lines.map(l => esc(l.name) + ' · ' + esc(l.size) + ' × ' + l.qty).join(', ') + ' · ' + money(o.total) + '</small>' + btn('Track order', 'openTrack(' + o.id + ')', 'soft wide') + '</div>';
  }
  return '';
}
function wantThis(i) { const c = shopperConv(); customerSays(c, 'I want this: ' + S.products[i].name, { want: i }); render(); }
function pickPiece(i) { const c = shopperConv(); customerSays(c, S.products[i].name + ' (' + code(i) + ')'); render(); }
function pickSize(v) { customerSays(shopperConv(), 'Size ' + v, { size: v }); render(); }
function sendDetails(d) { customerSays(shopperConv(), d.name + ', ' + d.phone + ', ' + d.address, { details: d }); render(); }
function editDetails() { const c = shopperConv(); c.ctx.stage = 'details'; c.msgs.push({ from: 'ai', text: AI.say(c, 'askDetails'), t: Date.now(), src: 'Order flow', card: { type: 'details' } }); save(); render(); }
function confirmChatOrder() { customerSays(shopperConv(), 'Confirm order', { confirm: true }); render(); }
// A voice note is simulated: the demo sends a ready transcript.
function voiceNote() {
  const c = shopperConv(), who = DEMO_SHOPPERS[S.shopper];
  if (c.ctx.stage === 'details') customerSays(c, (who.name === 'Demo shopper' ? 'Farzana Rahman' : who.name) + ', ' + who.phone.replace(/\s/g, '') + ', ' + who.address, { voice: true, details: { name: who.name === 'Demo shopper' ? 'Farzana Rahman' : who.name, phone: who.phone.replace(/\s/g, ''), address: who.address } });
  else customerSays(c, 'Apu dam koto? size ache? Dhakar baire delivery den?', { voice: true });
  render();
}
function sampleShots() {
  pop('Send a screenshot', '<p>Pick a sample screenshot. The assistant matches it to the catalog.</p><div class="prail">' + [0, 8, 13, 19].map(i => '<button class="pmini" onclick="modal.close();sendShot(' + i + ')">' + pic(i) + '<b>Screenshot ' + code(i) + '</b></button>').join('') + '</div>');
}
function sendShot(i) { customerSays(shopperConv(), 'eita ache?', { photo: i }); render(); }

/* ---------- order tracking page ---------- */
function trackPage() {
  const o = findOrder(UI.trackId);
  if (!o) { root.innerHTML = '<div class="boutique"><div class="shopnav wrap">' + logo() + '</div><div class="wrap"><p>Order not found.</p>' + btn('Back to the shop', 'openShop()', 'primary') + '</div></div>'; return; }
  const steps = ['Confirmed', 'Packed', 'On the way', 'Delivered'], at = { pending: -1, hold: -1, cancelled: -1, confirmed: 0, packed: 1, shipping: 2, delivered: 3 }[o.status];
  const head = { pending: ['Order received', 'The shop will confirm it shortly.'], hold: ['On hold', 'The shop is trying to reach you by phone.'], cancelled: ['Cancelled', o.cancel || 'This order was cancelled.'], confirmed: ['Confirmed', 'Your order is confirmed and being packed.'], packed: ['Packed', 'Your order is packed. The courier collects it next.'], shipping: ['On the way', 'The courier has your parcel.'], delivered: ['Delivered', 'Your parcel was delivered. Enjoy!'] }[o.status];
  root.innerHTML = `<div class="boutique"><div class="shopnav wrap">${logo()}<div class="row actions">${storeBtn()}${btn('Interfaces ▾', 'interfaceMenu()', 'studio')}</div></div>
<div class="track">
<div class="trackhead"><span class="overline" style="color:#ffb4cf">Order #${o.id}</span><h1>${head[0]}</h1><p>${esc(head[1])}</p>
<ol class="steps">${steps.map((s, k) => '<li class="' + (k <= at ? 'done' : '') + (k === at ? ' now' : '') + '"' + (k === at ? ' aria-current="step"' : '') + '><i></i>' + s + '</li>').join('')}</ol></div>
<div class="card">${o.lines.map(l => '<div class="line">' + pic(l.i) + '<div class="grow"><h3>' + esc(l.name) + '</h3><small>' + esc(l.size) + ' × ' + l.qty + '</small></div><b>' + money(l.price * l.qty) + '</b></div>').join('')}
<div class="line spread"><span>Delivery</span><b>${o.delivery ? money(o.delivery) : 'Free'}</b></div><div class="line spread"><b>Total · ${o.zone === 'pickup' ? 'pay at pickup' : 'cash on delivery'}</b><b>${money(o.total)}</b></div></div>
<div class="card"><small style="margin:0">Deliver to</small><h3>${esc(o.name)}</h3><p>${esc(o.address)}</p>
<div class="line spread"><div><small style="margin:0">Courier</small><b>${o.courier ? esc(o.courier.name) + ' · ' + esc(o.courier.code) : 'Assigned when the parcel is booked'}</b></div></div></div>
${o.status === 'delivered' ? '<div class="card"><h3>How was it?</h3><div class="row stars">' + [1, 2, 3, 4, 5].map(n => '<button aria-label="' + n + ' stars" onclick="rate(' + o.id + ',' + n + ')" class="' + ((o.rating || 0) >= n ? 'lit' : '') + '">★</button>').join('') + '</div></div>' : ''}
${btn(ic(1, 18) + 'Message the shop', 'openChat(' + (o.convId ? S.convs.find(c => c.id === o.convId)?.channel ?? 3 : 3) + ')')}
${['pending', 'confirmed'].includes(o.status) ? btn('Change the address', 'changeAddress(' + o.id + ')', 'soft wide stack') : ''}
${btn('See this order in the seller studio', "go('orders');orderDialog(" + o.id + ')', 'soft wide stack')}
<small style="text-align:center">Demo page. It changes when the seller moves the order.</small>
</div></div>`;
}
function rate(id, n) { findOrder(id).rating = n; save(); render(); toast('Thanks for the ' + n + '-star review'); }
function changeAddress(id) {
  const o = findOrder(id);
  pop('Change the address', '<form id="addr"><label>Delivery address<input name="a" required maxlength="120" value="' + esc(o.address) + '"></label><button class="primary wide">Save address</button></form>');
  document.getElementById('addr').onsubmit = e => {
    e.preventDefault(); o.address = e.target.a.value.trim(); o.zone = zoneOf(o.address); o.delivery = deliveryFee(o.zone);
    o.total = o.lines.reduce((n, l) => n + l.price * l.qty, 0) + o.delivery; done('Address updated');
  };
}
