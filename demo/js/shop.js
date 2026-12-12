/* Boutique storefront: the customer's shop window. Layout and copy follow the original portal. */

const heart = '<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="1.65" fill="none"><path d="M12 21 3.7 12C-1 5 7 0 12 6 17 0 25 5 20.3 12Z"/></svg>';
const glass = '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>';
const contact = () => '<p>' + SHOP.address + '</p><a href="tel:' + SHOP.tel + '">' + SHOP.phone + '</a>';
const bagCount = () => Object.values(UI.bag).reduce((s, x) => s + x, 0);

function shop() {
  root.innerHTML = `<div class="boutique">
<div class="shopnav wrap">${logo()}<div class="row categories">${cats.slice(1).map((k, j) => btn(k, 'choose(' + (j + 1) + ')', '')).join('')}${btn('Visit us', 'visit()', '')}</div>
<div class="row actions"><button aria-label="Search" onclick="finder()">${glass}</button><button aria-label="Wishlist" onclick="wishlist()"><span id="savedIcon" class="${UI.saved.size ? 'liked' : ''}">${heart}</span></button><button aria-label="Shopping bag" class="bag" onclick="cart()">${ic(2, 22)}<span>${bagCount()}</span></button><button class="storebtn sellerbtn" onclick="go('overview')">${ic(0, 17)}<span>Seller studio</span></button>${btn('Interfaces ▾', 'interfaceMenu()', 'studio')}</div></div>
<section class="hero" id="banner"></section>
<div class="wrap"><section id="collection"></section>
<div class="shopfoot spread"><div><h2>Visit ${esc(SHOP.name)}</h2>${contact()}</div><div>${btn('Open seller studio ' + ic(11, 16), "go('overview')", 'blue')}<small>Boutique demo by ForgeHype Qatar. Model styling is AI-generated. Pricing, inventory, orders and the assistant's replies are simulated.</small></div></div>
</div>${btn(ic(5, 19) + 'Ask ' + esc(S.ai.name), 'openChat(3,' + slides[UI.slide][4] + ')', 'fab')}</div>`;
  showHero(); displayLooks();
}
function showHero(dir = 0) {
  UI.slide = (UI.slide + dir + 2) % 2;
  const [file, title, action, t, i, line] = slides[UI.slide];
  document.getElementById('banner').innerHTML = `<img class="campaign" src="${asset('assets/images/banners/' + file + '.webp')}" alt="" style="object-position:${UI.slide ? 67 : 59}% 30%"><div class="copy"><span class="overline">Power Ladies &nbsp; / &nbsp; Dhaka</span><h1>${title}</h1>${line ? '<p class="herosub">' + line + '</p>' : ''}${btn(action + ic(11, 18), 'choose(' + t + ')', 'darkbtn')}</div><div class="slide row"><button aria-label="Previous collection" onclick="showHero(-1)">${ic(14, 18)}</button><span>0${UI.slide + 1} &nbsp; / &nbsp; 02</span><button aria-label="Next collection" onclick="showHero(1)">${ic(10, 18)}</button></div>`;
  document.querySelector('.fab').onclick = () => openChat(3, i);
}
function visit() { pop('Power Ladies', '<div class="contact">' + contact() + '</div>'); }
function choose(j) { UI.category = j; displayLooks(); document.getElementById('collection').scrollIntoView({ behavior: 'smooth' }); }
function displayLooks() {
  const P = S.products;
  let list = [...P.map((_, i) => i).slice(lineUp.length).reverse(), ...sequence].filter(i => !UI.category || (lineUp[i] && lineUp[i][0] === UI.category));
  if (UI.sortMode) list.sort((a, b) => (P[a].price - P[b].price) * (UI.sortMode === 1 ? 1 : -1));
  document.getElementById('collection').innerHTML = `<div class="spread shelf"><h2>The collection</h2><div class="pick">${cats.map((k, j) => btn(k, 'choose(' + j + ')', UI.category === j ? 'on' : '')).join('')}</div><select aria-label="Sort collection" onchange="UI.sortMode=+this.value;displayLooks()">${['Featured', 'Price ↑', 'Price ↓'].map((v, j) => '<option value="' + j + '" ' + (UI.sortMode === j ? 'selected' : '') + '>' + v + '</option>').join('')}</select></div>
<section class="looks">${list.map(i => `<article><button class="look" onclick="viewItem(${i})">${pic(i)}<h3>${esc(P[i].name)}</h3><div class="amount">${money(P[i].price)}${P[i].stock ? '' : ' · Sold out'}</div></button><button aria-label="Save ${esc(P[i].name)}" aria-pressed="${UI.saved.has(i)}" class="save ${UI.saved.has(i) ? 'liked' : ''}" onclick="toggleSave(${i})">${heart}</button></article>`).join('')}</section>`;
}
function toggleSave(i) { UI.saved.has(i) ? UI.saved.delete(i) : UI.saved.add(i); displayLooks(); document.getElementById('savedIcon').className = UI.saved.size ? 'liked' : ''; }
function wishlist() { pop('Saved pieces', UI.saved.size ? [...UI.saved].map(i => '<div class="row">' + productRow(i, 'viewItem(' + i + ')') + '<button aria-label="Remove" onclick="toggleSave(' + i + ');wishlist()">' + ic(9) + '</button></div>').join('') : '<p>Tap the heart on a piece to save it here.</p>'); }
function finder() { pop('Search the boutique', '<input type="search" placeholder="Try pink, saree or A109" oninput="results(this.value)" autofocus><div id="hits"></div>'); results(''); }
function results(q) { document.getElementById('hits').innerHTML = S.products.map((p, i) => (p.name + ' ' + code(i) + ' ' + (cats[lineUp[i]?.[0]] || '')).toLowerCase().includes(q.trim().toLowerCase()) ? productRow(i, 'viewItem(' + i + ')') : '').join('') || '<p>No matching pieces.</p>'; }

/* Product page, shown as a dialog over the shelf. */
function viewItem(i, src = false, size = null) {
  const p = S.products[i], data = lineUp[i], compare = data && !p.photo, sizes = sizesFor(i);
  if (!size) size = (sizes.find(s => s[1] > 0) || sizes[0])[0];
  const key = i + ':' + size, left = (sizes.find(s => s[0] === size) || [0, 0])[1];
  pop(code(i) + ' · ' + (cats[data?.[0]] || 'Collection'), `<div class="productView"><div class="featurePhoto">${src && compare ? shopPhoto(i) : pic(i)}</div><div class="iteminfo">
${compare ? '<div class="pick switch">' + btn('AI styling', 'viewItem(' + i + ')', !src ? 'on' : '') + btn('Shop photo', 'viewItem(' + i + ',true)', src ? 'on' : '') + '</div>' : ''}
<span class="serif">${esc(p.name)}</span><b>${money(p.price)}</b><small>${p.stock ? 'In stock' : 'Sold out'} · Demo price and stock</small><p>${data?.[2] || ''}</p>
${i >= 16 && i <= 19 ? '<div class="swatches">' + ['#2850bf', '#161517', '#ffe34c', '#ec2683'].map((col, j) => '<button aria-label="' + esc(S.products[16 + j].name) + '" style="background:' + col + '" class="' + (i == 16 + j ? 'chosen' : '') + '" onclick="viewItem(' + (16 + j) + ',' + src + ')"></button>').join('') + '</div>' : ''}
${sizes.length > 1 ? '<div class="sizes" role="group" aria-label="Size">' + sizes.map(([v, q]) => '<button ' + (q ? '' : 'disabled') + ' aria-pressed="' + (v === size) + '" class="' + (v === size ? 'on' : '') + '" onclick="viewItem(' + i + ',' + src + ',\'' + v + '\')">' + v + '</button>').join('') + '<small>Delivery ' + money(S.ai.facts.deliveryIn) + ' in Dhaka, ' + money(S.ai.facts.deliveryOut) + ' outside · ' + esc(S.ai.facts.deliveryDays) + '</small></div>' : '<small>One size · Delivery ' + money(S.ai.facts.deliveryIn) + ' in Dhaka, ' + money(S.ai.facts.deliveryOut) + ' outside</small>'}
${compare ? '<small>Check the shop photo for exact details. AI styling may differ.</small>' : ''}
${p.stock && left ? btn((UI.bag[key] || 0) >= left ? 'View bag' : 'Add to bag', "add('" + key + "')") : ''}${btn(ic(5, 18) + 'Ask ' + esc(S.ai.name) + ' about this piece', 'openChat(3,' + i + ')', 'soft wide')}</div></div>`);
}
const bagLine = key => { const [i, size] = key.split(':'); return { i: +i, size, qty: UI.bag[key], p: S.products[+i], left: (sizesFor(+i).find(s => s[0] === size) || [0, 0])[1] }; };
function add(key) { const l = bagLine(key); UI.bag[key] = Math.min(l.left, (UI.bag[key] || 0) + 1); if (UI.view === 'shop') shop(); cart(); }
function change(key, n) { UI.bag[key] += n; if (UI.bag[key] <= 0) delete UI.bag[key]; if (UI.view === 'shop') shop(); cart(); }

/* Bag, then checkout with delivery details. */
function cart(check = false, zone = 'in') {
  const keys = Object.keys(UI.bag);
  if (!keys.length) return pop('Shopping bag', '<p>Your bag is empty.</p>' + btn('Explore collection', 'modal.close();choose(0)'));
  const lines = keys.map(bagLine), sub = lines.reduce((n, l) => n + l.qty * l.p.price, 0), fee = deliveryFee(zone), who = DEMO_SHOPPERS[S.shopper];
  const rows = lines.map((l, k) => '<div class="line">' + pic(l.i) + '<div class="grow"><h3>' + esc(l.p.name) + '</h3><small>' + esc(l.size) + '</small>' + (check ? '<small>Qty ' + l.qty + '</small>' : '<div class="qty">' + btn('−', "change('" + keys[k] + "',-1)", '') + l.qty + (l.qty < l.left ? btn('+', "change('" + keys[k] + "',1)", '') : '') + '</div>') + '</div><b>' + money(l.p.price * l.qty) + '</b></div>').join('');
  const invalid = lines.some(l => l.qty > l.left);
  if (!check) return pop('Shopping bag', rows + '<div class="line spread"><b>Subtotal</b><b>' + money(sub) + '</b></div>' + (invalid ? '<p>Reduce the quantity to match current stock.</p>' : btn('Checkout', 'cart(true)')) + btn('Keep shopping', 'modal.close()', 'soft wide stack'));
  pop('Demo checkout', rows + `<form id="checkoutForm"><div class="sizes" role="group" aria-label="Delivery">${[['in', 'Inside Dhaka · ' + money(S.ai.facts.deliveryIn)], ['out', 'Outside · ' + money(S.ai.facts.deliveryOut)], ['pickup', 'Collect at shop']].map(([z, label]) => '<button type="button" aria-pressed="' + (z === zone) + '" class="' + (z === zone ? 'on' : '') + '" onclick="cart(true,\'' + z + '\')">' + label + '</button>').join('')}</div>
<label>Name<input name="name" required maxlength="40" value="${esc(who.name === 'Demo shopper' ? '' : who.name)}" placeholder="Your name"></label>
<label>Phone<input name="phone" required type="tel" pattern="[0-9+ -]{11,16}" value="${esc(who.phone)}"></label>
${zone === 'pickup' ? '<div class="formblock"><b>Collect at Power Ladies</b><p>' + SHOP.address + '</p></div>' : '<label>Delivery address<input name="address" required maxlength="120" value="' + esc(who.address) + '"></label>'}
<div class="line spread"><span>Delivery</span><b>${fee ? money(fee) : 'Free'}</b></div><div class="line spread"><b>Total · ${zone === 'pickup' ? 'pay at pickup' : 'cash on delivery'}</b><b>${money(sub + fee)}</b></div>
<p>No real order or payment will be sent.</p><button class="primary wide">Place demo order</button></form>` + btn('Edit bag', 'cart()', 'soft wide stack'));
  document.getElementById('checkoutForm').onsubmit = e => { e.preventDefault(); place(e.target, zone); };
}
function place(f, zone) {
  const lines = Object.keys(UI.bag).map(bagLine);
  if (!lines.length || lines.some(l => l.left < l.qty)) return cart();
  const o = createOrder({
    name: f.name.value.trim(), phone: f.phone.value.trim(), address: zone === 'pickup' ? 'Collect at Rapa Plaza' : f.address.value.trim(), zone,
    lines: lines.map(l => ({ i: l.i, size: l.size, qty: l.qty, price: l.p.price, name: l.p.name })), delivery: deliveryFee(zone), channel: 3, source: 'Storefront'
  });
  UI.bag = {}; if (UI.view === 'shop') shop();
  pop('Order #' + o.id + ' received', '<p>Your sample order is ready for the seller to review. No payment has been taken.</p>' + btn('Track this order', 'openTrack(' + o.id + ')') + btn('Open in seller studio', "go('orders');orderDialog(" + o.id + ')', 'soft wide stack') + btn('Continue shopping', 'modal.close()', 'soft wide stack'));
}
