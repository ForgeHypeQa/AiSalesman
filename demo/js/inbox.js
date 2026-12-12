/* Merchant inbox: every channel in one list, with the assistant's handoffs on top. */

const STATE_CHIP = c => c.state === 'needs' ? '<span class="pill s0">Needs you</span>' : c.state === 'human' ? '<span class="pill s2">' + esc(c.assignee || 'Team') + '</span>' : c.state === 'done' ? '<span class="pill sx">Done</span>' : '<span class="pill s1">' + esc(S.ai.name) + ' answering</span>';

function inboxList() {
  const t = UI.inboxTab;
  return S.convs.filter(c => c.msgs.length && (t === 'all' || (t === 'needs' ? c.state === 'needs' : t === 'ai' ? c.state === 'ai' : t === 'team' ? c.state === 'human' : c.state === 'done'))).sort((a, b) => lastTime(b) - lastTime(a));
}
function openConv(id) { UI.inboxTab = 'all'; UI.chatId = id; go('inbox'); UI.opened = true; render(); }

function inboxPage() {
  const count = k => S.convs.filter(c => c.msgs.length && c.state === k).length;
  const list = inboxList();
  let c = S.convs.find(x => x.id === UI.chatId);
  if (!c || !list.includes(c)) c = UI.opened && c ? c : list[0];
  if (c) UI.chatId = c.id;
  const tabs = '<div class="tabs">' + [['needs', 'Needs you ' + count('needs')], ['ai', 'With ' + esc(S.ai.name) + ' ' + count('ai')], ['team', 'With team ' + count('human')], ['done', 'Done'], ['all', 'All']].map(([k, l]) => btn(l, "UI.inboxTab='" + k + "';UI.chatId=null;UI.opened=false;render()", UI.inboxTab === k ? 'selected' : '')).join('') + '</div>';
  const rows = list.map(x => { const last = x.msgs[x.msgs.length - 1]; return '<button class="line convrow ' + (c && x.id === c.id ? 'current' : '') + '" onclick="UI.chatId=\'' + x.id + '\';UI.opened=true;render()">' + badge(x.channel) + '<div class="grow"><div class="spread"><h3>' + esc(x.name) + '</h3><small style="margin:0">' + ago(last.t) + '</small></div><small class="clip">' + esc((last.from === 'c' ? '' : last.from === 'sys' ? '' : last.from === 'ai' ? S.ai.name + ': ' : 'You: ') + last.text) + '</small>' + STATE_CHIP(x) + (x.state === 'needs' ? '<small style="display:inline;margin-left:6px">' + esc(x.reason) + '</small>' : '') + '</div></button>'; }).join('');
  if (!c) return tabs + '<div class="card"><p>No conversations here. Open the customer chat from Interfaces and send a message to see it arrive.</p></div>';
  return tabs + `<div class="inbox3"><div class="card ${UI.opened ? 'hide' : ''}"><div class="spread"><h2>Conversations</h2><span class="pill s0">${count('needs')} waiting</span></div>${rows}</div>
<div class="card ${UI.opened ? '' : 'hide'}">${threadView(c)}</div>
<div class="card ${UI.opened ? '' : 'hide'}">${customerPanel(c)}</div></div>`;
}

function threadView(c) {
  const sub = channels[c.channel] + ' · ' + (c.state === 'needs' ? 'Assistant paused, waiting for you' : c.state === 'human' ? 'You are replying, assistant paused' : c.state === 'done' ? 'Done' : esc(S.ai.name) + ' is answering');
  const acts = (c.state === 'human' ? '' : btn('Take over', "takeOver('" + c.id + "')", c.state === 'needs' ? 'primary' : 'soft')) + (c.state === 'ai' ? '' : btn('Back to ' + esc(S.ai.name), "backToAI('" + c.id + "')", 'soft')) +
    '<select aria-label="Assign to" onchange="assignConv(\'' + c.id + '\',this.value)"><option value="">Assign…</option>' + TEAM.map(t => '<option ' + (c.assignee === t ? 'selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>' + (c.state === 'done' ? '' : btn('Done', "markDone('" + c.id + "')", 'soft'));
  return `<div class="spread threadhead"><div class="row">${btn(ic(14), 'UI.opened=false;render()', 'round back')}${avatar(c.name)}<div><h3>${esc(c.name)}</h3><small>${sub}</small></div></div><div class="row wrapping">${acts}</div></div>
<div class="messages">${c.msgs.map(m => staffBubble(m)).join('')}</div>
<form class="replybox" onsubmit="sendReply(event,'${c.id}')"><label for="replyText">Reply as ${esc(SHOP.name)}</label><textarea id="replyText" name="t" rows="2" required placeholder="Write a reply…"></textarea>
<div class="spread wrapping"><div class="row wrapping">${btn(ic(5, 16) + 'Suggest reply', "suggestReply('" + c.id + "')", 'soft')}${btn('Send product', "sendProductPicker('" + c.id + "')", 'soft')}</div><button class="primary">Send</button></div></form>`;
}
function staffBubble(m) {
  if (m.from === 'sys') return '<div class="sysnote">' + esc(m.text) + '</div>';
  const mine = m.from !== 'c', who = m.from === 'ai' ? esc(S.ai.name) + ' · AI · ' + esc(m.src || '') : m.from === 'staff' ? 'You' : '';
  let extra = '';
  if (m.card) {
    const k = m.card;
    if (k.type === 'product') extra = '<div class="minicard">' + pic(k.i) + '<span>' + esc(S.products[k.i].name) + ' · ' + money(S.products[k.i].price) + '</span></div>';
    else if (k.type === 'receipt' && findOrder(k.id)) extra = '<button class="minicard" onclick="orderDialog(' + k.id + ')">' + ic(2, 16) + '<span>Order #' + k.id + ' · ' + STATUS[findOrder(k.id).status][0] + '</span></button>';
    else extra = '<div class="minicard"><span>' + ({ products: 'Product choices shown', sizes: 'Size buttons shown', details: 'Name, phone and address form shown', summary: 'Order summary shown' }[k.type] || '') + '</span></div>';
  }
  return '<div class="msgwrap ' + (mine ? 'right' : '') + '"><div class="bubble ' + (mine ? 'mine' : '') + '">' + (m.voice ? ic(15, 14) + ' ' : '') + (m.photo != null ? '<span class="shot">' + pic(m.photo) + '</span>' : '') + esc(m.text) + '</div>' + extra + (who ? '<small class="who">' + who + ' · ' + clock(m.t) + '</small>' : '<small class="who">' + clock(m.t) + '</small>') + '</div>';
}

function aiSummary(c) {
  const x = c.ctx, bits = [];
  if (x.product != null) bits.push('Interested in ' + S.products[x.product].name + (x.size ? ' (' + x.size + ')' : '') + '.');
  const o = S.orders.find(o => o.convId === c.id || o.name === c.name);
  if (o) bits.push('Order #' + o.id + ' is ' + STATUS[o.status][0].toLowerCase() + '.');
  if (x.stage) bits.push('In the middle of an order, at the ' + x.stage + ' step.');
  if (c.state === 'needs') bits.push('Waiting for the team: ' + c.reason.charAt(0).toLowerCase() + c.reason.slice(1) + '.');
  else if (c.state === 'ai') bits.push(S.ai.name + ' is answering.');
  return bits.join(' ') || 'New conversation.';
}
function customerPanel(c) {
  const orders = S.orders.filter(o => o.convId === c.id || o.name === c.name), h = [...c.name].reduce((n, ch) => n + ch.charCodeAt(0), 0), total = 4 + h % 8, ok = total - h % 3;
  return `<div class="row">${avatar(c.name)}<div><h3>${esc(c.name)}</h3><small>${orders[0] ? esc(orders[0].phone) : 'No phone yet'} · ${channels[c.channel]}</small></div></div>
<div class="panelsec"><small>AI summary</small><p>${esc(aiSummary(c))}</p></div>
<div class="panelsec"><small>Orders</small>${orders.length ? orders.map(o => '<button class="line" onclick="orderDialog(' + o.id + ')"><span class="grow"><b>#' + o.id + '</b> · ' + money(o.total) + '</span>' + pill(o.status) + '</button>').join('') : '<p>No order from this customer yet.</p>'}${btn('Create order', "orderFromChat('" + c.id + "')", 'soft wide')}</div>
<div class="panelsec"><small>Delivery record · all couriers · simulated</small><div class="row"><strong class="big">${ok} of ${total}</strong><span class="muted">parcels accepted</span></div><div class="bar" style="margin:8px 0 0;background:#e9edf6"><div style="width:${Math.round(ok / total * 100)}%;background:#231b20;border-radius:9px"></div></div></div>
<div class="panelsec"><small>Labels</small><div class="chipset">${c.labels.map((l, k) => '<button title="Remove label" onclick="removeLabel(\'' + c.id + "'," + k + ')">' + esc(l) + ' ×</button>').join('')}</div>
<form class="row" onsubmit="addLabel(event,'${c.id}')"><input name="l" required maxlength="20" placeholder="Add a label" aria-label="New label"><button class="soft">Add</button></form></div>`;
}

const conv = id => S.convs.find(c => c.id === id);
function note(c, text) { c.msgs.push({ from: 'sys', text, t: Date.now() }); }
function takeOver(id) { const c = conv(id); c.state = 'human'; c.reason = ''; if (!c.assignee) c.assignee = TEAM[0]; note(c, 'You took over. ' + S.ai.name + ' is paused in this chat.'); save(); render(); }
function backToAI(id) { const c = conv(id); c.state = 'ai'; c.reason = ''; c.waiting = false; note(c, 'Handed back to ' + S.ai.name + '.'); save(); render(); }
function markDone(id) { const c = conv(id); c.state = 'done'; c.reason = ''; save(); UI.opened = false; render(); toast('Marked as done'); }
function assignConv(id, who) { if (!who) return; const c = conv(id); c.assignee = who; note(c, 'Assigned to ' + who + '.'); save(); render(); }
function sendReply(e, id) { e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return; const c = conv(id), learned = c.reason === 'A question the assistant could not answer'; staffSays(c, t); render(); if (learned) toast('Reply sent. Saved as a draft answer in AI training'); }
function addLabel(e, id) { e.preventDefault(); conv(id).labels.push(e.target.l.value.trim()); save(); render(); }
function removeLabel(id, k) { conv(id).labels.splice(k, 1); save(); render(); }

/* A reply the merchant can edit before sending. */
function suggestReply(id) {
  const c = conv(id), lastQ = [...c.msgs].reverse().find(m => m.from === 'c'), p = c.ctx.product != null ? S.products[c.ctx.product] : null, bl = c.ctx.lang !== 'en';
  let text;
  if (/discount/i.test(c.reason) && p) text = bl ? 'Apu, apnar jonno ৳100 kom rakhte pari. ' + money(p.price - 100) + ' e confirm korbo?' : 'I can take ৳100 off for you. Shall I confirm it at ' + money(p.price - 100) + '?';
  else if (/delivery date/i.test(c.reason)) text = 'Yes. If you confirm today, we send it tomorrow and it reaches you before Friday.';
  else if (/exchange|return/i.test(c.reason)) text = bl ? 'Dukkhito apu. Product ta courier e ferot din, amra thik size ta pathiye dicchi. Delivery charge amra dibo.' : 'Sorry about that. Please send it back by courier and we will send the right size. We cover the delivery charge.';
  else { const r = lastQ ? AI.test(lastQ.text) : null; text = r && !r.unknown && !r.handoff ? r.out[0].text : 'Let me check this and get back to you in a few minutes.'; }
  const box = document.getElementById('replyText'); box.value = text; box.focus();
}
function sendProductPicker(id) {
  pop('Send a product', S.products.map((p, i) => p.stock ? productRow(i, "sendProduct('" + id + "'," + i + ')') : '').join(''));
}
function sendProduct(id, i) {
  const c = conv(id); c.ctx.product = i;
  c.msgs.push({ from: 'staff', text: S.products[i].name + ' (' + code(i) + ') · ' + money(S.products[i].price), t: Date.now(), card: { type: 'product', i } });
  c.state = 'human'; c.reason = ''; done('Product sent');
}
function orderFromChat(id) {
  const c = conv(id), who = S.orders.find(o => o.name === c.name) || {};
  newOrderDialog({ name: c.name, phone: who.phone || '', address: who.address || (c.ctx.details && c.ctx.details.address) || '', product: c.ctx.product ?? 0, convId: id, channel: c.channel });
}
