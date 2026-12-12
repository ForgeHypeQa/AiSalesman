/* Seller Studio: the merchant's side. Shell, overview dashboard, products, live selling and settings.
   Inbox, orders, AI training and the AI agent have their own files. */

const NAV = [['overview', 'Overview', 0], ['inbox', 'Inbox', 1], ['orders', 'Orders', 2], ['products', 'Products', 3], ['live', 'Live selling', 4], ['training', 'AI training', 5], ['agent', 'AI agent', 18], ['shop', 'Storefront', 6], ['settings', 'Settings', 7]];
const toTeach = () => S.ai.drafts.length + S.ai.unanswered.length;
function navBtn(key) {
  const [, label, icon] = NAV.find(n => n[0] === key), count = key === 'inbox' ? needs() : key === 'training' ? toTeach() : 0;
  return btn(ic(icon) + label + (count ? '<span class="count">' + count + '</span>' : ''), "go('" + key + "')", UI.page === key ? 'selected' : '');
}
function studio() {
  const pages = { overview: home, inbox: inboxPage, orders: ordersPage, products: productsPage, live: session, training: trainingPage, agent: agentPage, settings: settingsPage };
  if (!pages[UI.page]) UI.page = 'overview';
  const action = { products: btn(ic(8, 18) + 'Add product', 'edit()', 'primary'), live: btn(S.live.on ? 'End session' : 'Start demo', 'S.live.on=!S.live.on;save();render()', 'primary'), orders: btn(ic(8, 18) + 'New order', 'newOrderDialog()', 'primary') }[UI.page] || '';
  root.innerHTML = `<aside>${logo()}<nav aria-label="Seller studio">${['overview', 'inbox', 'orders', 'products', 'live'].map(navBtn).join('')}<hr>${['training', 'agent', 'shop'].map(navBtn).join('')}</nav><div class="grow"></div><nav aria-label="Account">${navBtn('settings')}</nav><button class="account row" onclick="go('settings')">${avatar(SHOP.name)}<div class="grow" style="text-align:left">${esc(SHOP.name)}<small>Seller · Demo</small></div>${ic(10, 16)}</button></aside>
<main><div class="mobile top spread">${logo()}<div class="row">${storeBtn('storebtn compact')}<button class="row" aria-label="Settings" onclick="go('settings')">${avatar(SHOP.name)}</button></div></div><header class="spread"><h1>${NAV.find(n => n[0] === UI.page)[1]}</h1><div class="row headact">${action}${storeBtn()}<button class="livejump" onclick="interfaceMenu()">Interfaces ▾</button></div></header>${pages[UI.page]()}</main>
<div class="mobile bottom">${[['overview', 0, 'Home'], ['inbox', 1, 'Inbox'], ['orders', 2, 'Orders'], ['products', 3, 'Products']].map(([k, i, l]) => btn(ic(i, 23) + l, "go('" + k + "')", UI.page === k ? 'blue' : 'muted')).join('')}${btn(ic(12, 23) + 'More', 'more()', ['live', 'training', 'agent', 'settings'].includes(UI.page) ? 'blue' : 'muted')}</div>`;
  const m = document.querySelector('.messages'); if (m) m.scrollTop = m.scrollHeight;
}
function more() { pop('More', '<nav>' + ['live', 'training', 'agent', 'shop', 'settings'].map(navBtn).join('') + '</nav>'); }

/* ---------- overview dashboard ---------- */
function orderRow(o) {
  return btn(avatar(o.name) + '<div class="grow"><h3>' + esc(o.name) + '</h3><small>#' + o.id + ' · ' + channels[o.channel] + ' · ' + esc(o.source) + '</small></div><div class="source">' + badge(o.channel) + '</div><div class="price">' + money(o.total) + '</div><div class="status">' + pill(o.status) + '</div>', 'orderDialog(' + o.id + ')', 'line');
}
function home() {
  const d = ['M0 133 C24 130 34 91 62 98 S96 132 128 101 S165 39 201 67 S248 110 277 86 S321 21 353 37 S391 71 420 52 S463 9 500 11', 'M0 114 Q50 37 88 79 T176 73 T280 37 T370 55 T500 21', 'M0 130 Q22 60 55 93 T133 91 T224 70 T311 56 T395 43 T500 9'][UI.period], axis = ['Sat Sun Mon Tue Wed Thu Fri', '8am 10am 12pm 2pm 4pm 6pm', '13Nov 18Nov 23Nov 28Nov 3Dec 8Dec'][UI.period];
  const waiting = S.convs.filter(c => c.state === 'needs').sort((a, b) => lastTime(b) - lastTime(a)), pct = Math.round(S.stats.resolved / S.stats.handledToday * 100);
  const toApprove = S.orders.filter(o => o.status === 'pending').length, forCourier = S.orders.filter(o => o.status === 'confirmed').length;
  return `<div class="grid"><section class="card"><div class="spread"><h2>Total sales</h2><select aria-label="Sales period" onchange="UI.period=+this.value;render()">${['Last 7 days', 'Today', 'Last 30 days'].map((s, i) => '<option value="' + i + '" ' + (UI.period == i ? 'selected' : '') + '>' + s + '</option>').join('')}</select></div>
<div class="row"><div class="money">${money([128450, 24650, 517800][UI.period])}</div><span class="green">${ic(13, 14)}${[18.6, 9.2, 22.4][UI.period]}%</span></div><small>Compared with ${['the previous 7 days', 'yesterday', 'the previous 30 days'][UI.period]} · simulated</small>
<div class="chart"><svg viewBox="0 0 500 156" preserveAspectRatio="none" role="img" aria-label="Sales trend"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#c2185b" stop-opacity=".22"/><stop offset="1" stop-color="#c2185b" stop-opacity=".015"/></linearGradient></defs>${[12, 58, 104, 150].map(y => '<path d="M0 ' + y + 'h500" stroke="#e6eaf2" stroke-dasharray="4 4"/>').join('')}<path d="${d}V156H0Z" fill="url(#fade)"/><path d="${d}" fill="none" stroke="#aa104e" stroke-width="3.4" vector-effect="non-scaling-stroke" stroke-linecap="round"/><circle cx="500" cy="${[11, 21, 9][UI.period]}" r="5" fill="#aa104e" stroke="white" stroke-width="2"/></svg></div>
<div class="axis">${axis.split(' ').map(v => '<span>' + v + '</span>').join('')}</div>
<div class="stats">${[['Orders', [52, 10, 214]], ['Enquiries', [348, 63, 1450]], ['Conversion', ['14.9%', '15.9%', '14.8%']]].map(([k, v]) => '<div><small>' + k + '</small><strong>' + v[UI.period] + '</strong></div>').join('')}</div></section>
<section class="card ai"><div class="spread"><div class="row"><div class="orb">${ic(5, 29)}</div><div><h2>AI assistant</h2><small>${S.ai.enabled ? '<span class="dot"></span> Online' : 'Paused'} · ${esc(S.ai.name)}</small></div></div>${btn(ic(10), "go('training')", 'round')}</div>
<p style="margin:23px 0 14px;color:#343c52">Your assistant handled <b>${S.stats.handledToday} conversations</b> today.</p>
<div class="spread"><b style="font-size:14px">Resolved by AI</b><b class="blue">${pct}%</b></div><div class="bar" style="margin:10px 0 20px;background:#e9edf6"><div style="width:${pct}%;background:linear-gradient(90deg,#c2185b,#9071fe);border-radius:9px"></div></div>
${waiting.length ? waiting.slice(0, 2).map(c => '<button class="line" onclick="openConv(\'' + c.id + '\')">' + avatar(c.name) + '<div class="grow"><h3>' + esc(c.name) + '</h3><small>' + esc(c.reason) + ' · ' + channels[c.channel] + '</small></div>' + ic(10, 16) + '</button>').join('') : '<div class="line">' + avatar('All Clear') + '<div class="grow"><h3>All caught up</h3><small>No chats are waiting for you</small></div></div>'}
${btn((waiting.length ? waiting.length + (waiting.length == 1 ? ' chat needs you' : ' chats need you') : 'Open inbox') + ' ' + ic(11, 18), "UI.inboxTab='needs';go('inbox')")}</section>
<section class="card"><div class="spread"><h2>Recent orders</h2>${btn('View all', "go('orders')", 'blue')}</div>
<div class="stats" style="margin:0 0 6px;padding:0 0 16px;border-top:0;border-bottom:1px solid var(--l)"><div><small>To approve</small><strong>${toApprove}</strong></div><div><small>Ready for courier</small><strong>${forCourier}</strong></div><div><small>On hold</small><strong>${S.orders.filter(o => o.status === 'hold').length}</strong></div></div>
${S.orders.slice(0, 5).map(orderRow).join('')}</section>
<section class="card"><div class="spread"><h2>Sales by channel</h2><small>This week · simulated</small></div><div class="bar">${[45, 30, 17, 8].map((v, i) => '<div style="width:' + v + '%;background:' + colors[i] + '"></div>').join('')}</div>${channels.map((s, i) => '<div class="channel">' + badge(i) + '<span class="grow">' + s + '</span><b>' + [45, 30, 17, 8][i] + '%</b></div>').join('')}<hr><div class="spread"><h2>Top products</h2>${btn('View all', "go('products')", 'blue')}</div>${[0, 1].map(i => productRow(i, 'edit(' + i + ')')).join('')}</section>
<section class="card"><div class="spread"><h2>Teach ${esc(S.ai.name)}</h2>${btn('Open AI training', "go('training')", 'blue')}</div>
${S.ai.unanswered.length || S.ai.drafts.length ? '<p>' + S.ai.drafts.length + ' answers to check and ' + S.ai.unanswered.length + ' questions it could not answer.</p>' + S.ai.unanswered.slice(0, 3).map(u => '<div class="line"><div class="grow"><h3>' + esc(u.q) + '</h3><small>Asked ' + u.count + (u.count == 1 ? ' time' : ' times') + '</small></div></div>').join('') : '<p>Nothing is waiting. Every question has an approved answer.</p>'}</section>
<section class="card"><div class="spread"><h2>AI agent</h2>${btn('Open', "go('agent')", 'blue')}</div><p>Type or say a task. It changes nothing until you confirm.</p>
<div class="chipset">${AGENT_CHIPS.slice(0, 3).map((t, k) => '<button onclick="go(\'agent\');agentSend(AGENT_CHIPS[' + k + '])">' + t + '</button>').join('')}</div></section></div>`;
}

/* ---------- products ---------- */
function productsPage() {
  return '<div class="cards">' + S.products.map((p, i) => btn(pic(i) + '<h3>' + esc(p.name) + '</h3><div class="spread"><b>' + money(p.price) + '</b><small>' + p.stock + ' in stock</small></div>', 'edit(' + i + ')', 'card')).join('') + '</div>';
}
function edit(i = -1) {
  const p = S.products[i] || { name: '', price: '', stock: 1 };
  pop(i < 0 ? 'Add product' : 'Edit product', `<form id="productForm">${i >= 0 ? pic(i) : ''}<label>Product name<input name="n" required maxlength="40" value="${esc(p.name)}"></label><label>Price (৳)<input name="v" required type="number" min="1" value="${p.price}"></label><label>Available stock<input name="q" required type="number" min="0" value="${p.stock}"></label><label>Product photo<input name="f" type="file" accept="image/*"></label><button class="primary wide">Save product</button></form>`);
  document.getElementById('productForm').onsubmit = async e => {
    e.preventDefault(); const f = e.target, rec = { name: f.n.value.trim(), price: +f.v.value, stock: +f.q.value, photo: p.photo };
    if (f.f.files[0]) rec.photo = await smallPhoto(f.f.files[0]);
    S.products[i < 0 ? S.products.length : i] = rec; done('Product saved');
  };
}
// Shrink an uploaded photo so it can be kept in the browser.
function smallPhoto(file) {
  return new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .82)); };
    img.onerror = () => res(undefined); img.src = url;
  });
}

/* ---------- live selling ---------- */
function session() {
  const f = S.live.featured, p = S.products[f];
  return '<div class="grid"><div class="card"><div class="spread"><h2>Power Ladies Live</h2><span class="pill ' + (S.live.on ? '' : 's1') + '">' + (S.live.on ? 'Live demo' : 'Ready') + '</span></div><p>Select the product you’re showing on Facebook.</p>' + S.products.slice(0, 12).map((_, i) => productRow(i, 'S.live.featured=' + i + ';save();render()')).join('') + '</div><div class="card"><h2>Featured · ' + code(f) + '</h2>' + productRow(f, 'edit(' + f + ')') +
    (S.live.on ? '<small>Public comment on the live video</small><div class="bubble">' + code(f) + ' dam koto?</div><small>Public reply from ' + esc(S.ai.name) + '</small><div class="bubble mine">Inbox e details pathiyechi apu.</div><small>Private message</small><div class="bubble mine">' + esc(p.name) + ' · ' + money(p.price) + '</div>' + btn('Open the buyer’s chat', 'openChat(0,' + f + ')') : btn('Start demo session', 'S.live.on=true;save();render()')) + '</div></div>';
}

/* ---------- settings ---------- */
function settingsPage() {
  return `<section class="card" style="max-width:630px"><div class="spread"><div class="row">${avatar(SHOP.name)}<div><h2>${esc(SHOP.name)}</h2><small>Seller · Demo workspace</small></div></div></div>
<div class="contact">${contact()}</div>
${channels.map((c, i) => '<div class="line">' + badge(i) + '<span class="grow">' + c + '</span><small>Simulated</small></div>').join('')}
<hr><h3>Team</h3>${TEAM.map(t => '<div class="line">' + avatar(t) + '<span class="grow">' + esc(t) + '</span><small>' + (/owner/.test(t) ? 'Everything' : 'Inbox and orders') + '</small></div>').join('')}
<hr><h3>Demo data</h3><p>Orders, chats and the answers you enter are kept in this browser only.</p><br>${btn('Reset demo data', 'resetDemo()', 'soft wide')}</section>`;
}
