/* AI agent for the owner: type or say a task. Anything that changes the shop comes back
   as a card with Confirm and Cancel, and can be undone afterwards.
   Like the assistant, this is a rule-based stand-in for the demo. */

const AGENT_CHIPS = ['Today’s summary', 'Who needs a call today?', 'Approve the pending orders', 'Fuchsia saree er dam 2700 koro', 'Delivery inside Dhaka 60', 'Pause the assistant'];
const AGENT_SPOKEN = ['Fuchsia saree er dam 2700 kore dao, ar Nusrat er order ta Steadfast e book koro', 'Who needs a call today?', 'Ajker summary dao'];
let spokenTurn = 0;

function agentPage() {
  const log = S.agent.log;
  return `<div class="grid train"><section class="card agent"><p>Tell it what you need, in Bangla or English. It changes nothing until you confirm.</p>
<div class="messages agentlog">${log.length ? '' : '<div class="cintro"><div class="orb">' + ic(18, 26) + '</div><h2>What should I do?</h2><p>Try “Fuchsia saree er dam 2700 koro”, “Book Nusrat’s order with Pathao” or “When asked about eid offer, say 10% off till Friday”.</p></div>'}
${log.map((m, k) => m.from === 'you' ? '<div class="msgwrap right"><div class="bubble mine">' + esc(m.text) + '</div><small class="who">You' + (m.spoken ? ' · spoken (simulated)' : '') + '</small></div>' : '<div class="msgwrap">' + (m.text ? '<div class="bubble">' + esc(m.text) + '</div>' : '') + (m.rows || []).map(r => '<button class="line" onclick="' + r.go + '"><span class="grow">' + esc(r.text) + '</span>' + ic(10, 16) + '</button>').join('') + (m.cards || []).map((c, j) => agentCard(c, k, j)).join('') + '</div>').join('')}</div>
<div class="chipset">${AGENT_CHIPS.map((t, k) => '<button onclick="agentSend(AGENT_CHIPS[' + k + '])">' + t + '</button>').join('')}</div>
<form class="row" onsubmit="event.preventDefault();agentSend(this.q.value)"><input name="q" required autocomplete="off" placeholder="Type a task, or tap the mic and say it" aria-label="Task for the AI agent"><button type="button" class="round mic" aria-label="Speak a task" onclick="agentSpeak()">${ic(15)}</button><button class="primary">Send</button></form></section>
<div class="col">
<section class="card brief"><small>Morning brief · 9:15</small><h2>${S.ai.unanswered.length} questions ${esc(S.ai.name)} couldn’t answer</h2><p>${S.ai.drafts.length} draft answers are ready for you to approve.</p>${btn('Review in AI training', "go('training')", 'soft wide')}</section>
<section class="card"><h2>Done today</h2>${S.agent.done.length ? S.agent.done.map((d, i) => '<div class="line"><div class="grow"><h3>' + esc(d.text) + '</h3><small>' + clock(d.t) + '</small></div>' + (d.undo ? btn('Undo', 'agentUndo(' + i + ')', 'blue') : '') + '</div>').join('') : '<p>Confirmed tasks appear here, each with an undo.</p>'}</section>
<section class="card"><div class="spread"><div><small style="margin:0">AI credit · simulated</small><div class="money" style="font-size:28px">৳412</div></div>${btn('Recharge', "toast('Recharge is not part of the demo')", 'soft')}</div></section>
</div></div>`;
}
function agentCard(c, k, j) {
  return '<div class="pcard acard"><small style="margin:0" class="kind">' + esc(c.kind) + '</small><h3>' + esc(c.title) + '</h3><p>' + c.lines.map(esc).join('<br>') + '</p>' +
    (c.state === 'open' ? '<div class="row">' + btn('Confirm', 'agentConfirm(' + k + ',' + j + ')', 'primary') + btn('Cancel', 'agentCancel(' + k + ',' + j + ')', 'soft') + '</div>' : '<span class="pill ' + (c.state === 'done' ? '' : 'sx') + '">' + (c.state === 'done' ? 'Done' : 'Cancelled') + '</span>') + '</div>';
}
function agentSpeak() { agentSend(AGENT_SPOKEN[spokenTurn++ % AGENT_SPOKEN.length], true); }
function agentSend(text, spoken) {
  text = (text || '').trim(); if (!text) return;
  S.agent.log.push({ from: 'you', text, spoken: !!spoken });
  const reply = { from: 'agent', text: '', cards: [], rows: [] };
  const teaching = /when asked|asks?\b|add reply|teach\s*:/i.test(text);
  for (const clause of (teaching ? [text] : text.split(/\s+(?:ar|and|ebong)\s+|[;।]|\.\s+/i)).map(s => s.trim()).filter(Boolean)) agentParse(clause, reply);
  if (!reply.text && !reply.cards.length && !reply.rows.length) reply.text = 'I can change a price or stock, set delivery charges, approve orders, book a courier, add a saved reply, pause or resume the assistant, and report on today. Try one of the buttons below.';
  else if (reply.cards.length && !reply.text) reply.text = reply.cards.length === 1 ? 'One change is ready. Check it.' : reply.cards.length + ' changes are ready. Check each one.';
  S.agent.log.push(reply); save(); if (UI.page !== 'agent') return go('agent'); render();
}

/* Turn one clause into a card (a change to confirm) or an answer. */
function agentParse(text, reply) {
  const low = text.toLowerCase(), nums = (low.replace(/\ba\s?\d{3}\b/g, '').replace(/#\d+/g, '').match(/\d[\d,]*/g) || []).map(n => +n.replace(/,/g, ''));
  const prod = AI.findProduct(low), card = (kind, title, lines, action) => reply.cards.push({ kind, title, lines, action, state: 'open' });
  const idm = low.match(/#?\b(10\d{2})\b/), byName = S.orders.find(o => ['pending', 'confirmed'].includes(o.status) && low.includes(o.name.split(' ')[0].toLowerCase()));
  let m;
  if (/courier|steadfast|pathao|\bbook\b/.test(low)) {
    const o = idm ? findOrder(+idm[1]) : byName, name = /pathao/.test(low) ? 'Pathao' : 'Steadfast';
    if (!o) return reply.text += 'I could not find that order. Say the order number or the customer’s first name. ';
    if (!['pending', 'confirmed'].includes(o.status)) return reply.text += 'Order #' + o.id + ' is already ' + STATUS[o.status][0].toLowerCase() + '. ';
    return card('Courier booking', 'Order #' + o.id + ' · ' + o.name, [name + ' · ' + o.address, 'Cash to collect ' + money(o.total - o.paid), 'The customer gets a message when it is booked.'], { type: 'courier', id: o.id, name });
  }
  if ((m = text.match(/(?:when asked(?: about)?|if (?:someone|a customer|customers?) asks?(?: about)?)\s+(.+?)[, ]+\s*(?:say|reply|answer|tell them)\s+(.+)/i)) || (m = text.match(/(?:add reply|teach)\s*:?\s*(.+?)\s*(?:=>|->|=)\s*(.+)/i)))
    return card('New saved reply', 'When a customer mentions “' + m[1].trim() + '”', ['The assistant answers: ' + m[2].trim()], { type: 'faq', q: m[1].trim().toLowerCase(), a: m[2].trim() });
  if (/price|\bdam\b|daam|দাম/.test(low) && prod != null && nums.length) {
    const p = S.products[prod], to = nums[nums.length - 1];
    return card('Price change', p.name + ' · ' + code(prod), [money(p.price) + ' → ' + money(to), 'The assistant quotes the new price in every chat from now on.'], { type: 'price', i: prod, to });
  }
  if (/stock/.test(low) && prod != null && nums.length) {
    const p = S.products[prod];
    return card('Stock change', p.name + ' · ' + code(prod), [p.stock + ' → ' + nums[nums.length - 1] + ' in stock'], { type: 'stock', i: prod, to: nums[nums.length - 1] });
  }
  if (/deliver/.test(low) && (nums.length || /free/.test(low))) {
    const out = /outside|baire/.test(low), key = out ? 'deliveryOut' : 'deliveryIn', to = /free/.test(low) && !nums.length ? 0 : nums[nums.length - 1];
    return card('Delivery charge', 'Delivery ' + (out ? 'outside' : 'inside') + ' Dhaka', [money(S.ai.facts[key]) + ' → ' + (to ? money(to) : 'Free'), 'Used in chat answers, the product page and new orders.'], { type: 'fact', key, to });
  }
  if (/approve/.test(low)) {
    const ids = S.orders.filter(o => o.status === 'pending').map(o => o.id);
    if (!ids.length) return reply.text += 'No orders are waiting for approval. ';
    return card('Approve orders', ids.length + ' pending ' + (ids.length === 1 ? 'order' : 'orders'), [ids.map(i => '#' + i).join(', '), 'Each customer gets a confirmation message.'], { type: 'approve', ids });
  }
  if (/pause|stop|bondho/.test(low) && /ai|assistant|bot|apu/.test(low + ' ' + S.ai.name.toLowerCase())) return card('Assistant', 'Pause ' + S.ai.name, ['New customer messages will wait for your team.'], { type: 'power', on: false });
  if (/resume|start|chalu|turn on/.test(low) && /ai|assistant|bot|apu/.test(low)) return card('Assistant', 'Resume ' + S.ai.name, ['It answers customers again on the channels that are switched on.'], { type: 'power', on: true });
  if (/broadcast|message everyone|sobai ke/.test(low)) return card('Broadcast', 'Message to recent customers', [text, 'Scheduled for Friday 10:00. In the demo nothing is sent.'], { type: 'broadcast', text });
  if (/call|phone/.test(low)) {
    const holds = S.orders.filter(o => o.status === 'hold'), waits = S.convs.filter(c => c.state === 'needs');
    reply.text += holds.length + waits.length ? (holds.length + waits.length) + ' customers need you: ' : 'Nobody needs a call right now. ';
    holds.forEach(o => reply.rows.push({ text: '#' + o.id + ' ' + o.name + ': ' + o.hold + ', order on hold', go: "go('orders');orderDialog(" + o.id + ')' }));
    waits.forEach(c => reply.rows.push({ text: c.name + ': ' + c.reason + ', waiting in the inbox', go: "openConv('" + c.id + "')" }));
    return;
  }
  if (/summary|today|ajke|report|how many|koyta/.test(low)) {
    const day = S.orders.filter(o => Date.now() - o.t < 864e5), sum = day.reduce((n, o) => n + (o.status === 'cancelled' ? 0 : o.total), 0), c = st => S.orders.filter(o => o.status === st).length;
    reply.text += 'Last 24 hours: ' + day.length + ' orders worth ' + money(sum) + '. ' + c('pending') + ' to approve, ' + c('confirmed') + ' ready for a courier, ' + c('hold') + ' on hold. ' + S.ai.name + ' handled ' + S.stats.handledToday + ' chats and ' + needs() + ' are waiting for you. ';
    reply.rows.push({ text: 'Open orders', go: "go('orders')" }, { text: 'Open the chats that need you', go: "UI.inboxTab='needs';go('inbox')" });
    return;
  }
  if (/couldn.?t answer|unanswered|wrong reply|teach/.test(low)) { reply.text += S.ai.unanswered.length + ' questions are waiting for an answer. '; reply.rows.push({ text: 'Open AI training', go: "go('training')" }); }
}

/* Carry out a confirmed change. Returns [what was done, how to undo it]. */
function agentApply(a) {
  if (a.type === 'price') { const p = S.products[a.i], old = p.price; p.price = a.to; return [p.name + ' price set to ' + money(a.to), { type: 'price', i: a.i, to: old }]; }
  if (a.type === 'stock') { const p = S.products[a.i], old = p.stock; p.stock = a.to; return [p.name + ' stock set to ' + a.to, { type: 'stock', i: a.i, to: old }]; }
  if (a.type === 'fact') { const old = S.ai.facts[a.key]; S.ai.facts[a.key] = a.to; return ['Delivery ' + (a.key === 'deliveryOut' ? 'outside' : 'inside') + ' Dhaka set to ' + (a.to ? money(a.to) : 'free'), { type: 'fact', key: a.key, to: old }]; }
  if (a.type === 'courier') { const o = findOrder(a.id), was = o.status; setOrderStatus(a.id, 'packed', { courier: { name: a.name, code: a.name.slice(0, 2).toUpperCase() + (700000 + a.id * 7) } }); return ['Order #' + a.id + ' booked with ' + a.name, { type: 'status', id: a.id, to: was }]; }
  if (a.type === 'status') { const o = findOrder(a.id); o.status = a.to; o.courier = null; return ['Order #' + a.id + ' set back to ' + STATUS[a.to][0].toLowerCase(), null]; }
  if (a.type === 'approve') { a.ids.forEach(id => findOrder(id).status === 'pending' && setOrderStatus(id, 'confirmed')); return [a.ids.length + ' orders approved', { type: 'unapprove', ids: a.ids }]; }
  if (a.type === 'unapprove') { a.ids.forEach(id => { const o = findOrder(id); if (o.status === 'confirmed') o.status = 'pending'; }); return ['Approval undone', null]; }
  if (a.type === 'faq') { S.ai.faqs.unshift({ q: a.q, a: a.a, on: true }); return ['Saved reply added for “' + a.q + '”', { type: 'unfaq', q: a.q }]; }
  if (a.type === 'unfaq') { S.ai.faqs = S.ai.faqs.filter(f => f.q !== a.q); return ['Saved reply removed', null]; }
  if (a.type === 'power') { const old = S.ai.enabled; S.ai.enabled = a.on; return [S.ai.name + (a.on ? ' resumed' : ' paused'), { type: 'power', on: old }]; }
  if (a.type === 'broadcast') return ['Broadcast scheduled for Friday 10:00', { type: 'none' }];
  return ['Undone', null];
}
function agentConfirm(k, j) {
  const c = S.agent.log[k].cards[j]; if (c.state !== 'open') return;
  const [text, undo] = agentApply(c.action); c.state = 'done';
  S.agent.done.unshift({ text, undo, t: Date.now() }); save(); render(); toast(text);
}
function agentCancel(k, j) { S.agent.log[k].cards[j].state = 'cancelled'; save(); render(); }
function agentUndo(i) { const d = S.agent.done[i]; const [text] = agentApply(d.undo); S.agent.done.splice(i, 1); save(); render(); toast(d.undo.type === 'none' ? 'Broadcast cancelled' : text); }
