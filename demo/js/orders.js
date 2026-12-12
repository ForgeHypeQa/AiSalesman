/* Order book: orders from chat, the storefront and staff land here. Orders are never deleted, only cancelled. */

const ORDER_TABS = [['all', 'All'], ['pending', 'Pending'], ['hold', 'On hold'], ['confirmed', 'Confirmed'], ['courier', 'With courier'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
const inTab = (o, t) => t === 'all' || (t === 'courier' ? o.status === 'packed' || o.status === 'shipping' : o.status === t);
const NEXT = { pending: ['Approve', 'approveOrder'], confirmed: ['Send to courier', 'courierDialog'], packed: ['Mark picked up', 'pickedUp'], shipping: ['Mark delivered', 'delivered'], hold: ['Release hold', 'releaseHold'] };

function nextStep(o, wide) {
  const n = NEXT[o.status];
  if (n) return '<button class="' + (o.status === 'confirmed' ? 'primary' : 'soft') + (wide ? ' wide' : '') + '" onclick="event.stopPropagation();' + n[1] + '(' + o.id + ')">' + n[0] + '</button>';
  return '<small style="margin:0">' + (o.status === 'delivered' ? 'Review request sent' : esc(o.cancel || 'Cancelled')) + '</small>';
}
function ordersPage() {
  const q = UI.orderQuery.trim().toLowerCase(), count = st => S.orders.filter(o => o.status === st).length;
  const list = S.orders.filter(o => inTab(o, UI.orderTab) && (!q || (o.name + ' ' + o.phone + ' #' + o.id).toLowerCase().includes(q)));
  return `<p class="lead">From chat, the storefront and your team. Orders are never deleted, only cancelled.</p>
<div class="tiles"><button class="card" onclick="UI.orderTab='pending';render()"><small>To approve</small><strong>${count('pending')}</strong></button><button class="card dark" onclick="UI.orderTab='confirmed';render()"><small>Ready for courier</small><strong>${count('confirmed')}</strong></button><button class="card" onclick="UI.orderTab='hold';render()"><small>On hold</small><strong>${count('hold')}</strong></button></div>
<div class="spread wrapping toolbar"><div class="tabs" style="margin:0">${ORDER_TABS.map(([k, l]) => btn(l, "UI.orderTab='" + k + "';render()", UI.orderTab === k ? 'selected' : '')).join('')}</div>
<div class="row"><input type="search" aria-label="Search orders" placeholder="Name, phone or order number" value="${esc(UI.orderQuery)}" onchange="UI.orderQuery=this.value;render()" style="width:230px;background:#fff;border:1px solid #e3e7ee">${btn('Export CSV', 'exportCsv()', 'soft')}</div></div>
${list.length ? `<div class="card tablecard only-wide"><table class="otable"><thead><tr><th scope="col">Order</th><th scope="col">Customer</th><th scope="col">Items</th><th scope="col" class="num">Total</th><th scope="col">Taken by</th><th scope="col">Status</th><th scope="col">Next step</th></tr></thead><tbody>
${list.map(o => '<tr onclick="orderDialog(' + o.id + ')"><th scope="row">#' + o.id + '</th><td><b>' + esc(o.name) + '</b><small>' + esc(o.address) + '</small></td><td>' + o.lines.map(l => esc(l.name) + (l.size !== 'One size' ? ', ' + esc(l.size) : '') + (l.qty > 1 ? ' × ' + l.qty : '')).join('<br>') + '</td><td class="num"><b>' + money(o.total) + '</b>' + (o.paid ? '<small>Paid ' + money(o.paid) + '</small>' : '') + '</td><td><span class="row" style="gap:7px">' + badge(o.channel) + esc(o.source) + '</span></td><td>' + pill(o.status) + (o.hold ? '<small>' + esc(o.hold) + '</small>' : '') + '</td><td>' + nextStep(o) + '</td></tr>').join('')}
</tbody></table></div><div class="card only-narrow">${list.map(orderRow).join('')}</div>` : '<div class="card">No orders in this stage.</div>'}`;
}

function orderDialog(id) {
  const o = findOrder(id); if (!o) return;
  const open = !['delivered', 'cancelled'].includes(o.status);
  pop('Order #' + o.id, '<div class="row">' + badge(o.channel) + '<b class="grow">' + esc(o.name) + '</b>' + pill(o.status) + '</div><small>' + esc(o.phone) + ' · ' + esc(o.address) + '</small><small>Taken by ' + esc(o.source) + ' · ' + new Date(o.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</small><br>' +
    o.lines.map(l => '<div class="line">' + pic(l.i) + '<b class="grow">' + esc(l.name) + '<small>' + esc(l.size) + ' × ' + l.qty + '</small></b>' + money(l.price * l.qty) + '</div>').join('') +
    '<div class="line spread"><span>Delivery</span><span>' + (o.delivery ? money(o.delivery) : 'Free') + '</span></div><div class="spread line"><b>Total</b><b>' + money(o.total) + '</b></div><p>' + (o.zone === 'pickup' ? 'Pay at pickup · Rapa Plaza' : 'Cash on delivery') + (o.paid ? ' · advance paid ' + money(o.paid) : '') + (o.courier ? ' · ' + esc(o.courier.name) + ' ' + esc(o.courier.code) : '') + '</p>' +
    (o.hold ? '<div class="formblock"><b>On hold</b><p>' + esc(o.hold) + '</p></div>' : '') + (o.cancel ? '<div class="formblock"><b>Cancelled</b><p>' + esc(o.cancel) + '</p></div>' : '') +
    (NEXT[o.status] ? nextStep(o, true) : '') +
    (open ? '<div class="row stack">' + (o.status !== 'hold' ? '<select class="grow" aria-label="Put on hold" onchange="holdOrder(' + o.id + ',this.value)"><option value="">Put on hold…</option><option>Phone not reachable</option><option>Address not clear</option><option>Waiting for advance payment</option></select>' : '') + '<select class="grow" aria-label="Cancel order" onchange="cancelOrder(' + o.id + ',this.value)"><option value="">Cancel order…</option><option>Customer changed mind</option><option>Could not reach the customer</option><option>Duplicate order</option><option>Out of stock</option></select></div>' : '') +
    (o.convId ? btn('Open the chat', "openConv('" + o.convId + "')", 'soft wide stack') : '') + btn('See the customer’s tracking page', 'openTrack(' + o.id + ')', 'soft wide stack'));
}
function approveOrder(id) { setOrderStatus(id, 'confirmed'); done('Order #' + id + ' approved'); }
function pickedUp(id) { setOrderStatus(id, 'shipping'); done('Order #' + id + ' is on the way'); }
function delivered(id) { setOrderStatus(id, 'delivered'); done('Order #' + id + ' delivered'); }
function releaseHold(id) { setOrderStatus(id, 'pending', { hold: '' }); done('Hold released'); }
function holdOrder(id, why) { if (!why) return; setOrderStatus(id, 'hold', { hold: why }); done('Order #' + id + ' on hold'); }
function cancelOrder(id, why) {
  if (!why) return; const o = findOrder(id);
  for (const l of o.lines) S.products[l.i].stock += l.qty;      // stock goes back on the shelf
  setOrderStatus(id, 'cancelled', { cancel: why }); done('Order #' + id + ' cancelled');
}
function courierDialog(id) {
  const o = findOrder(id), h = [...o.name].reduce((n, ch) => n + ch.charCodeAt(0), 0), total = 4 + h % 8, ok = total - h % 3;
  pop('Send #' + id + ' to a courier', '<p>' + esc(o.name) + ' · ' + esc(o.address) + '</p><div class="formblock"><b>' + ok + ' of ' + total + ' parcels accepted</b><p>This customer’s record across couriers. Simulated.</p></div><p>Cash to collect: <b>' + money(o.total - o.paid) + '</b></p>' + ['Steadfast', 'Pathao'].map(n => btn(ic(19, 18) + 'Book with ' + n, "bookCourier(" + id + ",'" + n + "')", 'primary wide stack')).join('') + '<small>No real booking is made.</small>');
}
function bookCourier(id, name) { setOrderStatus(id, 'packed', { courier: { name, code: name.slice(0, 2).toUpperCase() + (700000 + id * 7) } }); done('Booked with ' + name); }

/* Manual order, also used from a chat. */
function newOrderDialog(pre = {}, size) {
  const i = pre.product ?? 0, sizes = sizesFor(i);
  pop('New order', `<form id="newOrder"><label>Product<select name="p" onchange="newOrderDialog(Object.assign(window._pre,{product:+this.value,name:this.form.name.value,phone:this.form.phone.value,address:this.form.address.value}))" style="width:100%">${S.products.map((p, k) => p.stock ? '<option value="' + k + '" ' + (k === i ? 'selected' : '') + '>' + code(k) + ' · ' + esc(p.name) + ' · ' + money(p.price) + '</option>' : '').join('')}</select></label>
<label>Size<select name="s" style="width:100%">${sizes.map(([v, q]) => '<option ' + (q ? '' : 'disabled') + '>' + v + '</option>').join('')}</select></label>
<label>Customer name<input name="name" required maxlength="40" value="${esc(pre.name || '')}"></label><label>Phone<input name="phone" required type="tel" pattern="[0-9+ -]{11,16}" value="${esc(pre.phone || '')}" placeholder="01XXXXXXXXX"></label><label>Delivery address<input name="address" required maxlength="120" value="${esc(pre.address || '')}"></label>
<button class="primary wide">Create order</button></form>`);
  window._pre = pre;
  document.getElementById('newOrder').onsubmit = e => {
    e.preventDefault(); const f = e.target, k = +f.p.value, p = S.products[k], zone = zoneOf(f.address.value);
    const o = createOrder({ name: f.name.value.trim(), phone: f.phone.value.trim(), address: f.address.value.trim(), zone, lines: [{ i: k, size: f.s.value, qty: 1, price: p.price, name: p.name }], delivery: deliveryFee(zone), channel: pre.channel ?? 0, source: TEAM[0].split(' ')[0], convId: pre.convId });
    if (pre.convId) { const c = conv(pre.convId); c.msgs.push({ from: 'staff', text: 'Order #' + o.id + ' created. You pay ' + money(o.total) + ' on delivery.', t: Date.now(), card: { type: 'receipt', id: o.id } }); }
    done('Order #' + o.id + ' created');
  };
}
function exportCsv() {
  const rows = [['Order', 'Customer', 'Phone', 'Address', 'Items', 'Total', 'Taken by', 'Channel', 'Status', 'Courier']].concat(S.orders.map(o => [o.id, o.name, o.phone, o.address, o.lines.map(l => l.name + ' ' + l.size + ' x' + l.qty).join('; '), o.total, o.source, channels[o.channel], STATUS[o.status][0], o.courier ? o.courier.name + ' ' + o.courier.code : '']));
  const csv = rows.map(r => r.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\n');
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'power-ladies-orders.csv'; a.click(); toast('Orders exported'); }
  catch (e) { showPanel('Orders CSV', '<textarea rows="12" readonly>' + esc(csv) + '</textarea>'); }
}
