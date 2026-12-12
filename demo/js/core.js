/* Shared helpers, saved state and navigation. */

const icons = ['M3 10 12 3 21 10V20H15V14H9V20H3Z', 'M21 11A9 9 0 0 1 8 19L3 21 4.5 16A9 9 0 1 1 21 11Z M8 11H8.1M12 11H12.1M16 11H16.1', 'M4 7H20L21 21H3ZM8 10V6A4 4 0 0 1 16 6V10', 'M3 7 12 2 21 7V17L12 22 3 17ZM3 7 12 12 21 7M12 12V22M7.5 4.5 16.5 9.5', 'M5 4Q-2 12 5 20M19 4Q26 12 19 20M8 7Q3 12 8 17M16 7Q21 12 16 17M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12', 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22', 'M3 10 5 3H19L21 10Q18 14 15 10Q12 14 9 10Q6 14 3 10M5 12V21H19V12M10 21V15H14V21', 'M3 6H21M3 12H21M3 18H21M8 4V8M16 10V14M8 16V20', 'M12 5V19M5 12H19', 'M6 6 18 18M6 18 18 6', 'M9 6 15 12 9 18', 'M4 12H20M12 4 20 12 12 20', 'M4 12H4.1M12 12H12.1M20 12H20.1', 'M6 17 18 5M6 5H18V17', 'M15 5 8 12 15 19',
  /* 15 mic */ 'M9 6A3 3 0 0 1 15 6V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V21',
  /* 16 camera */ 'M3 7H7L9 4H15L17 7H21V20H3ZM12 17A4 4 0 1 0 12 9A4 4 0 1 0 12 17',
  /* 17 check */ 'M4 12 9 17 20 6',
  /* 18 agent */ 'M4 5H20V16H12L7 20V16H4ZM8 9H16M8 12H13',
  /* 19 truck */ 'M2 6H14V16H2ZM14 9H19L22 12V16H14ZM6 19A2 2 0 1 0 6 15A2 2 0 1 0 6 19M18 19A2 2 0 1 0 18 15A2 2 0 1 0 18 19',
  /* 20 play */ 'M7 4 20 12 7 20Z'];
const ic = (i, w = 21) => '<svg aria-hidden="true" width="' + w + '" height="' + w + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="' + (i == 12 ? 4 : 1.8) + '"><path d="' + icons[i] + '"/></svg>';
const money = n => '৳' + Number(n).toLocaleString('en-US');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const btn = (label, action, css = 'primary wide') => '<button class="' + css + '" onclick="' + action + '">' + label + '</button>';
const code = i => 'A' + (101 + i);
const badge = i => '<span class="badge" title="' + channels[i] + '" style="background:' + (i == 1 ? 'linear-gradient(40deg,#ffa535,#ea2a7f,#783beb)' : colors[i]) + '">' + ['f', '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="white" stroke-width="1.8"><rect x="2" y="2" width="16" height="16" rx="5"/><circle cx="10" cy="10" r="4"/><circle cx="15" cy="5" r=".5"/></svg>', '✆', ic(6, 16)][i] + '</span>';
const avatar = n => '<span class="avatar" style="background:' + ['#fbe6eb', '#e3edff', '#ede8fc', '#def5ef'][n.charCodeAt(0) % 4] + ';color:#434b67">' + esc(n.split(' ').map(x => x[0]).join('').slice(0, 2)) + '</span>';
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/* ---------- saved state ---------- */
const KEY = 'power-ladies-demo-v2';
let S;
function load() {
  S = seedState();
  try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved && saved.products && saved.ai) S = saved; } catch (e) { /* storage is optional */ }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* keep working in memory */ } }
function resetDemo() {
  try { localStorage.removeItem(KEY); } catch (e) { }
  S = seedState(); UI.bag = {}; UI.saved = new Set(); UI.chatId = null; UI.agentCards = {};
  modal.close(); render(); toast('Demo data reset');
}

/* ---------- screen state (not saved) ---------- */
const UI = {
  view: 'shop',          // shop | chat | track | studio
  page: 'overview',      // studio page
  category: 0, slide: 0, sortMode: 0, bag: {}, saved: new Set(),
  period: 0, orderTab: 'all', orderQuery: '',
  inboxTab: 'needs', chatId: null, opened: false,
  chatChannel: 0, trackId: null,
  agentCards: {}
};

/* ---------- dialog and toast ---------- */
let toastTimer;
function pop(title, body) {
  modal.innerHTML = '<div class="spread"><h2>' + title + '</h2><button class="round" aria-label="Close" onclick="modal.close()">' + ic(9) + '</button></div>' + body;
  if (!modal.open) modal.showModal();
}
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 2400); }
function done(t) { save(); if (modal.open) modal.close(); render(); toast(t); }
function showPanel(title, html) { pop(title, '<div class="panelBody">' + html + '</div>'); }

/* ---------- product pictures ---------- */
function pic(i) {
  const p = S.products[i];
  if (p.photo) return '<img class="item" alt="" src="' + p.photo + '">';
  if (i < lineUp.length) return '<img class="item" alt="' + esc(p.name) + '" loading="lazy" src="' + asset('assets/images/products/' + code(i) + '.webp') + '">';
  return '<svg class="item" viewBox="0 0 140 150" preserveAspectRatio="xMidYMid slice"><rect width="140" height="150" fill="#f1ece6"/><g transform="rotate(23 70 75)"><rect x="20" y="-10" width="100" height="180" rx="6" fill="#845773"/><path d="M24 -10V170M116 -10V170M20 86H120M20 110H120" stroke="#ecc682" stroke-width="4"/></g></svg>';
}
// The boutique's own photo of the piece, cropped from the original post.
function shopPhoto(i) {
  const [f, x, y, w, h] = lineUp[i][1], src = asset('assets/images/shop-photos/100047' + f + '.jpg');
  if (!w) return '<img class="item" alt="Power Ladies shop photo" src="' + src + '">';
  return '<span class="item original"><span style="width:100%;aspect-ratio:' + w + '/' + h + ';max-width:calc(100cqh * ' + w / h + ');overflow:hidden;position:relative"><img alt="Shop photo" src="' + src + '" style="display:block;position:absolute;max-width:none;width:' + 78700 / w + '%;left:-' + x * 100 / w + '%;top:-' + y * 100 / h + '%"></span></span>';
}
const logo = () => '<button class="brand" aria-label="Power Ladies storefront" onclick="openShop()"><img src="' + asset('assets/images/brand/power-ladies-logo.jpg') + '" alt="Power Ladies"></button>';
function productRow(i, a) { const p = S.products[i]; return btn(pic(i) + '<div class="grow"><h3>' + esc(p.name) + '</h3><small>' + code(i) + ' · ' + p.stock + ' in stock</small></div><b>' + money(p.price) + '</b>', a, 'line'); }

// Sizes on offer for a piece, with how many of each are left.
function sizesFor(i) {
  const p = S.products[i];
  if (/saree|shawl/i.test(p.name)) return [['One size', p.stock]];
  return ['S', 'M', 'L'].map((v, j) => [v, Math.floor(p.stock / 3) + (j < p.stock % 3 ? 1 : 0)]);
}
const deliveryFee = zone => zone === 'pickup' ? 0 : zone === 'out' ? S.ai.facts.deliveryOut : S.ai.facts.deliveryIn;
const zoneOf = address => /dhaka|dhanmondi|uttara|mirpur|banani|gulshan|mohammadpur|bashundhara|motijheel|ঢাকা/i.test(address) ? 'in' : 'out';

/* ---------- orders ---------- */
const STATUS = {
  pending: ['Pending', 's0'], confirmed: ['Confirmed', 's1'], packed: ['Packed', 's2'], shipping: ['On the way', 's2'],
  delivered: ['Delivered', ''], hold: ['On hold', 's0'], cancelled: ['Cancelled', 'sx']
};
const pill = st => '<span class="pill ' + STATUS[st][1] + '">' + STATUS[st][0] + '</span>';
const findOrder = id => S.orders.find(o => o.id === id);
function createOrder(o) {
  o.id = Math.max(1048, ...S.orders.map(x => x.id)) + 1; o.t = Date.now(); o.status = 'pending'; o.courier = null; o.hold = ''; o.cancel = ''; o.paid = 0;
  o.total = o.lines.reduce((n, l) => n + l.price * l.qty, 0) + o.delivery;
  for (const l of o.lines) S.products[l.i].stock = Math.max(0, S.products[l.i].stock - l.qty);
  S.orders.unshift(o); save(); return o;
}
// Tell the customer in their chat when the order moves on.
function notifyOrder(o, text) {
  const c = S.convs.find(c => c.id === o.convId); if (!c) return;
  c.msgs.push({ from: 'ai', text, t: Date.now(), src: 'Order update', card: { type: 'receipt', id: o.id } });
}
function setOrderStatus(id, st, extra) {
  const o = findOrder(id); if (!o) return;
  o.status = st; Object.assign(o, extra || {});
  const line = {
    confirmed: 'Your order #' + o.id + ' is confirmed. We are packing it now.',
    packed: 'Order #' + o.id + ' is packed and booked with ' + (o.courier ? o.courier.name : 'the courier') + '.',
    shipping: 'Order #' + o.id + ' is on the way with ' + (o.courier ? o.courier.name + ' (' + o.courier.code + ')' : 'the courier') + '.',
    delivered: 'Order #' + o.id + ' was delivered. Thank you! Tell us how it was.',
    cancelled: 'Order #' + o.id + ' was cancelled.' + (o.cancel ? ' Reason: ' + o.cancel + '.' : '')
  }[st];
  if (line) notifyOrder(o, line);
  save();
}

/* ---------- navigation ---------- */
function openShop() { UI.view = 'shop'; UI.category = 0; history.replaceState(null, '', '#shop'); if (modal.open) modal.close(); render(); scrollTo(0, 0); }
function go(p) {
  if (p === 'shop') return openShop();
  UI.view = 'studio'; UI.page = p; UI.opened = false; history.replaceState(null, '', '#seller'); if (modal.open) modal.close(); render(); scrollTo(0, 0);
}
function openChat(channel, product) {
  UI.view = 'chat'; if (channel != null) UI.chatChannel = channel;
  history.replaceState(null, '', '#chat'); if (modal.open) modal.close();
  const c = shopperConv(); if (product != null && c.ctx.product !== product) { c.ctx.product = product; c.pending = product; }
  render();
}
function openTrack(id) { UI.view = 'track'; UI.trackId = id; history.replaceState(null, '', '#track'); if (modal.open) modal.close(); render(); scrollTo(0, 0); }

// The Storefront button shown beside Interfaces on every screen except the storefront itself.
const storeBtn = (css = 'storebtn') => '<button class="' + css + '" onclick="openShop()">' + ic(6, 17) + '<span>Storefront</span></button>';

function interfaceMenu() {
  const rows = [
    ['Customer side', ''],
    ['Boutique storefront', 'openShop()', 'Browse, bag and checkout'],
    ['Customer chat with ' + esc(S.ai.name), 'openChat()', 'Ask, order and track inside the chat'],
    ['Seller side', ''],
    ['Seller Studio overview', "go('overview')", 'Sales, AI results, recent orders'],
    ['Inbox', "go('inbox')", 'All channels, AI handoffs'],
    ['Orders', "go('orders')", 'Approve, courier, delivery'],
    ['AI training', "go('training')", 'Enter how the AI should answer'],
    ['AI agent', "go('agent')", 'Run the shop by typing or speaking']
  ];
  showPanel('Interfaces', rows.map(([label, action, sub]) => action ? '<button type="button" class="caseRow" onclick="' + action + '"><b>' + label + '</b><small>' + sub + '</small></button>' : '<h3 style="margin:14px 0 4px">' + label + '</h3>').join('') +
    '<hr><button type="button" onclick="resetDemo()">Reset demo data</button><small>Clears orders, chats and AI answers you entered on this device.</small>');
}

function render() {
  if (UI.view === 'shop') return shop();
  if (UI.view === 'chat') return customerChat();
  if (UI.view === 'track') return trackPage();
  studio();
}
