/* The demo "AI". It is a rule-based stand-in: no model and no server.
   It answers only from the catalog, the shop facts and the saved replies entered on the AI training page.
   When it has no answer it says so and hands the chat to the team. */

const HON = { en: { apu: '', vaiya: '', sir: '', '': '' }, bl: { apu: 'apu', vaiya: 'vaiya', sir: 'sir', '': '' }, bn: { apu: 'আপু', vaiya: 'ভাইয়া', sir: 'স্যার', '': '' } };

const T = {
  greet: { en: 'Hello! I am {ai}, the assistant at {shop}. Ask me about any piece, its price, size or delivery.', bl: 'Assalamu alaikum {hon}! Ami {ai}, {shop} er assistant. Dam, size ba delivery niye jiggesh korte paren.', bn: 'আসসালামু আলাইকুম {hon}! আমি {ai}, {shop} এর সহকারী। দাম, সাইজ বা ডেলিভারি নিয়ে জিজ্ঞেস করতে পারেন।' },
  price: { en: '{name} ({code}) is {price}.', bl: '{h}{name} ({code}) er dam {price}.', bn: '{h}{name} ({code}) এর দাম {price}।' },
  inStock: { en: '{n} in stock{sizes}.', bl: 'Stock e ache{sizes}.', bn: 'স্টকে আছে{sizes}।' },
  sizes: { en: ', sizes {list}', bl: ', size {list}', bn: ', সাইজ {list}' },
  soldOut: { en: 'Sorry, it is sold out right now.', bl: 'Dukkhito, eta ekhon stock e nei.', bn: 'দুঃখিত, এটি এখন স্টকে নেই।' },
  delivery: { en: 'Delivery is {din} inside Dhaka and {dout} outside Dhaka. It takes {days}.', bl: 'Dhakar moddhe delivery {din}, Dhakar baire {dout}. {days} er moddhe peye jaben.', bn: 'ঢাকার মধ্যে ডেলিভারি {din}, ঢাকার বাইরে {dout}। {days} এর মধ্যে পেয়ে যাবেন।' },
  location: { en: 'We are at {address}. Call {phone}.', bl: 'Amader shop: {address}. Phone: {phone}.', bn: 'আমাদের শপ: {address}। ফোন: {phone}।' },
  askWhich: { en: 'Which piece do you mean? Pick one below, or tell me its code (for example A101).', bl: 'Kon ta {hon}? Niche theke ekta bachai korun, ba code ta bolun (jemon A101).', bn: 'কোনটি {hon}? নিচ থেকে একটি বেছে নিন, অথবা কোড বলুন (যেমন A101)।' },
  browse: { en: 'Here are some pieces you may like.', bl: '{h}egula dekhte paren.', bn: '{h}এগুলো দেখতে পারেন।' },
  askSize: { en: 'Which size would you like?', bl: 'Kon size ta niben {hon}?', bn: 'কোন সাইজটি নেবেন {hon}?' },
  askDetails: { en: 'Please share your name, phone number and delivery address. You can type them, use the form or send a voice note.', bl: 'Name, phone number ar delivery address ta din {hon}. Type korte paren, form e dite paren, ba voice pathate paren.', bn: 'নাম, ফোন নম্বর আর ডেলিভারির ঠিকানা দিন {hon}। টাইপ করতে পারেন, ফর্মে দিতে পারেন, বা ভয়েস পাঠাতে পারেন।' },
  badDetails: { en: 'I need a name, an 11-digit phone number and an address. Please send them again, or use the form.', bl: 'Name, 11 digit er phone number ar address lagbe {hon}. Abar pathan, ba form ta use korun.', bn: 'নাম, ১১ ডিজিটের ফোন নম্বর আর ঠিকানা লাগবে {hon}। আবার পাঠান, অথবা ফর্মটি ব্যবহার করুন।' },
  summary: { en: 'Please check your order. Is everything right?', bl: 'Order ta check kore nin {hon}. Shob thik ache?', bn: 'অর্ডারটি দেখে নিন {hon}। সব ঠিক আছে?' },
  confirmed: { en: 'Thank you! Order #{id} is placed. You pay {total} on delivery. I will send updates here.', bl: 'Dhonnobad {hon}! Order #{id} confirm hoyeche. Delivery te {total} diben. Update ekhanei paben.', bn: 'ধন্যবাদ {hon}! অর্ডার #{id} কনফার্ম হয়েছে। ডেলিভারিতে {total} দেবেন। আপডেট এখানেই পাবেন।' },
  status: { en: 'Order #{id} is {status}.', bl: '{h}order #{id} ekhon: {status}.', bn: '{h}অর্ডার #{id} এখন: {status}।' },
  noOrder: { en: 'I can’t find an order in this chat yet.', bl: 'Ei chat e ekhono kono order pai ni {hon}.', bn: 'এই চ্যাটে এখনো কোনো অর্ডার পাইনি {hon}।' },
  photo: { en: 'I found it. This looks like {name} ({code}), {price}.', bl: '{h}eta {name} ({code}). Dam {price}.', bn: '{h}এটি {name} ({code})। দাম {price}।' },
  thanks: { en: 'You are welcome!', bl: 'Apnakeo dhonnobad {hon}!', bn: 'আপনাকেও ধন্যবাদ {hon}!' },
  handoffDiscount: { en: 'I can’t change prices myself. I have asked the team and they will reply here shortly.', bl: '{h}discount er bishoy ta ami team ke janacchi. Ektu opekkha korun.', bn: '{h}ডিসকাউন্টের বিষয়টি আমি টিমকে জানাচ্ছি। একটু অপেক্ষা করুন।' },
  handoffUnknown: { en: 'I am not sure about that, so I have asked the boutique team. They will reply here shortly.', bl: '{h}eta ami nishchit na, tai team ke janacchi. Ora ekhuni reply dibe.', bn: '{h}এটি আমি নিশ্চিত নই, তাই টিমকে জানাচ্ছি। তারা এখনই উত্তর দেবে।' },
  handoffHuman: { en: 'Sure. I am passing this chat to the team now.', bl: 'Ji {hon}, ami ekhuni team er kache dicchi.', bn: 'জি {hon}, আমি এখনই টিমের কাছে দিচ্ছি।' },
  handoffUpset: { en: 'I am sorry about this. I am passing it to the team right now.', bl: 'Dukkhito {hon}. Ami ekhuni team ke janacchi.', bn: 'দুঃখিত {hon}। আমি এখনই টিমকে জানাচ্ছি।' }
};

const BANGLISH = /\b(dam|daam|koto|ache|nai|nibo|nebo|apu|vaiya|bhaiya|kobe|korte|chai|den|din|lagbe|hobe|kom|kothay|jabe|korbo|amar|eta|kinbo|pabo|taka)\b/i;
const SYN = [[/\bsari\b|sharee|শাড়ি|শাড়ী/, ' saree'], [/chador|chadar|শাল/, ' shawl'], [/three ?piece|3 ?piece|থ্রি/, ' set'], [/pink|golapi|গোলাপি/, ' fuchsia rosewater petal'], [/blue|\bnil\b|নীল/, ' cobalt cornflower misty powder sapphire'], [/\bred\b|\blal\b|লাল/, ' vermilion coral raspberry'], [/yellow|holud|হলুদ/, ' lemon marigold'], [/black|kalo|কালো/, ' onyx midnight'], [/green|sobuj|সবুজ/, ' emerald olive'], [/purple|beguni|বেগুনি/, ' violet aubergine plum']];
const GENERIC = new Set(['saree', 'shawl', 'three', 'piece', 'party', 'dress', 'fringe', 'print', 'floral', 'border', 'evening', 'embroidered', 'block', 'contrast', 'garden', 'lawn', 'check', 'jacket']);

const AI = {
  lang(conv, text) {
    if (S.ai.language !== 'auto') return conv.ctx.lang = S.ai.language;
    if (/[ঀ-৿]/.test(text)) conv.ctx.lang = 'bn';
    else if (BANGLISH.test(text)) conv.ctx.lang = 'bl';
    else if (!conv.ctx.lang || /\b(the|is|what|how|can|please|price|do you)\b/i.test(text)) conv.ctx.lang = 'en';
    return conv.ctx.lang;
  },
  say(conv, key, v = {}) {
    const lang = conv.ctx.lang || 'en', hon = HON[lang][S.ai.honorific] ?? '';
    const vars = Object.assign({ ai: S.ai.name, shop: SHOP.name, hon, h: hon ? hon[0].toUpperCase() + hon.slice(1) + ', ' : '' }, v);
    return T[key][lang].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '').replace(/ ([!?.।,])/g, '$1').replace(/\s+/g, ' ').trim();
  },
  intents(low) {
    const has = r => r.test(low), I = {};
    I.delivery = has(/deliver|ডেলিভারি|shipping|courier|kobe pabo|koy din|koto din|কবে|charge/);
    I.price = has(/price|\bdam\b|daam|how much|cost|দাম/) || (has(/koto|কত/) && !I.delivery);
    I.stock = has(/stock|available|\bache\b|আছে|size|সাইজ|pawa jabe/);
    I.payment = has(/bkash|বিকাশ|nagad|payment|\bpay\b|\bcod\b|cash|পেমেন্ট|advance/);
    I.returns = has(/return|exchange|refund|ফেরত|bodla|রিটার্ন|এক্সচেঞ্জ/);
    I.location = has(/address|location|kothay|কোথায়|showroom|outlet|ঠিকানা|visit|shop ta/);
    I.hours = has(/open|khola|kokhon|hours|বন্ধ|খোলা|bondho/);
    I.discount = has(/discount|\bkom\b|কম|less|ছাড়|last price|best price|offer/);
    I.human = has(/human|real person|manush|owner|call me|kotha bolte|মানুষ|talk to (someone|a person|staff)/);
    I.upset = has(/angry|worst|fraud|cheat|\bbaje\b|faltu|ফালতু|complain|kharap|খারাপ|very bad|scam/);
    I.order = has(/\bnibo\b|\bnebo\b|nite chai|\border\b|\bbuy\b|kinbo|kinte|want this|i want|i'll take|নিব|নিতে চাই|অর্ডার/);
    I.status = has(/track|parcel|amar order|আমার অর্ডার|order (status|update|kothay)|where is my order/);
    I.greet = has(/^(hi|hello|hey|assalam|salam|আসসালাম|হ্যালো|হাই)\b/);
    I.thanks = has(/thank|dhonnobad|ধন্যবাদ|thik ache|^ok\b/);
    I.browse = has(/sare+|\bsari\b|শাড়ি|শাড়ী/) ? 1 : has(/three|3 ?piece|3pc|থ্রি|kameez|salwar/) ? 2 : has(/party|occasion|wedding|biye|বিয়ে|\beid\b/) ? 3 : has(/shawl|chador|chadar|শাল|winter/) ? 4 : has(/collection|ki ki ache|what do you have|show me|new arrival|notun ki/) ? 0 : null;
    return I;
  },
  findProduct(low) {
    const m = low.match(/\ba\s?-?(\d{3})\b/);
    if (m && S.products[+m[1] - 101]) return +m[1] - 101;
    let text = low; for (const [r, add] of SYN) if (r.test(low)) text += add;
    const has = w => new RegExp('(^|[^a-z])' + w + '($|[^a-z])').test(text), types = ['saree', 'shawl', 'set', 'dress', 'jacket'].filter(has);
    let best = null, top = 0;
    S.products.forEach((p, i) => {
      const words = p.name.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
      if (types.length && !types.some(t => words.includes(t))) return;      // "pink saree" should not match a pink set
      const score = words.filter(w => !GENERIC.has(w) && w !== 'set' && has(w)).length;
      if (score > top) { top = score; best = i; }
    });
    return best;
  },
  matchFaq(low) {
    const norm = s => ' ' + s.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const n = norm(low);
    return S.ai.faqs.find(f => f.on !== false && f.q.split(',').some(k => norm(k).trim() && n.includes(norm(k))));
  },
  parseDetails(text) {
    const phone = text.replace(/[\s-]/g, '').match(/(?:\+?88)?(01\d{9})/);
    const parts = text.split(/[,\n।]+/).map(s => s.trim()).filter(Boolean);
    if (!phone || parts.length < 2) return null;
    const hasPhone = s => /\d{5,}/.test(s.replace(/[\s-]/g, ''));
    const rest = parts.filter(s => !hasPhone(s) || s.replace(/[\d\s+-]/g, '').length > 6);
    const name = rest[0] && !/\d/.test(rest[0]) ? rest.shift() : 'Customer';
    const address = rest.join(', ').replace(/(?:\+?88)?01[\d\s-]{9,}/, '').trim();
    return address.length > 3 ? { name, phone: phone[1], address } : null;
  },
  priceLine(conv, i) {
    const p = S.products[i], sizes = sizesFor(i).filter(s => s[1] > 0).map(s => s[0]);
    const stock = p.stock ? this.say(conv, 'inStock', { n: p.stock, sizes: sizes[0] === 'One size' ? '' : this.say(conv, 'sizes', { list: sizes.join(', ') }) }) : this.say(conv, 'soldOut');
    return this.say(conv, 'price', { name: p.name, code: code(i), price: money(p.price) }) + ' ' + stock;
  },

  /* Decide the reply. Returns { out: [messages], handoff: reason or null, unknown: bool }.
     With opt.dry nothing is saved, so the training page can test safely. */
  respond(conv, text, opt = {}) {
    const ctx = conv.ctx, low = text.toLowerCase(), out = [], res = { out, handoff: null, unknown: false };
    this.lang(conv, text);
    const push = (t, src, card) => { out.push({ from: 'ai', text: t, src, card, t: Date.now() }); return res; };
    const handoff = (key, reason, unknown) => { res.handoff = reason; res.unknown = !!unknown; return push(this.say(conv, key), unknown ? 'Handed to staff' : 'Shop rule'); };

    if (opt.photo != null) { ctx.product = opt.photo; return push(this.say(conv, 'photo', { name: S.products[opt.photo].name, code: code(opt.photo), price: money(S.products[opt.photo].price) }), 'Image match · simulated', { type: 'product', i: opt.photo }); }
    if (opt.want != null) { ctx.product = opt.want; return this.startOrder(conv, push); }
    if (opt.size) { ctx.size = opt.size; ctx.stage = 'details'; return push(this.say(conv, 'askDetails'), 'Order flow', { type: 'details' }); }
    if (opt.details) { ctx.details = opt.details; ctx.stage = 'confirm'; return push(this.say(conv, 'summary'), opt.voice ? 'Voice note · simulated transcript' : 'Order flow', { type: 'summary' }); }
    if (opt.confirm) return this.placeOrder(conv, push, opt);

    // In the middle of an order: read sizes and details from typed text.
    if (ctx.stage === 'size') {
      const sz = sizesFor(ctx.product).find(s => s[1] > 0 && new RegExp('(^|[^a-z])' + s[0].toLowerCase() + '($|[^a-z])').test(low));
      if (sz) { ctx.size = sz[0]; ctx.stage = 'details'; return push(this.say(conv, 'askDetails'), 'Order flow', { type: 'details' }); }
    }
    if (ctx.stage === 'details') {
      const d = this.parseDetails(text);
      if (d) { ctx.details = d; ctx.stage = 'confirm'; return push(this.say(conv, 'summary'), 'Order flow', { type: 'summary' }); }
      if (/\d{6,}/.test(text.replace(/[\s-]/g, ''))) return push(this.say(conv, 'badDetails'), 'Order flow', { type: 'details' });
    }
    if (ctx.stage === 'confirm' && /^(yes|ok|confirm|ji|ha|hmm|thik|হ্যাঁ|জি|done)/i.test(low.trim())) return this.placeOrder(conv, push, opt);

    const I = this.intents(low), faq = this.matchFaq(low), named = this.findProduct(low);
    if (named != null) ctx.product = named;
    if (I.upset && S.ai.rules.upset) return handoff('handoffUpset', 'The customer sounds upset');
    if (I.human) return handoff('handoffHuman', 'Asked to talk to a person');
    if (I.discount && !faq && S.ai.rules.discount) return handoff('handoffDiscount', 'Asked for a discount');
    if (I.status) {
      const o = S.orders.find(o => o.convId === conv.id);
      return o ? push(this.say(conv, 'status', { id: o.id, status: STATUS[o.status][0] }), 'Order book', { type: 'receipt', id: o.id }) : push(this.say(conv, 'noOrder'), 'Order book');
    }

    const parts = [], src = []; let card = null;
    if (faq) { parts.push(faq.a); src.push('Saved reply'); }
    if (named != null || ((I.price || I.stock) && !faq)) {
      if (ctx.product != null) { parts.push(this.priceLine(conv, ctx.product)); src.push('Catalog'); card = { type: 'product', i: ctx.product }; }
      else if (I.browse == null) { parts.push(this.say(conv, 'askWhich')); src.push('Catalog'); card = { type: 'products', list: sequence.filter(i => S.products[i].stock).slice(0, 4) }; }
    }
    if (!faq) {
      const f = S.ai.facts, before = parts.length;
      if (I.delivery) parts.push(this.say(conv, 'delivery', { din: money(f.deliveryIn), dout: money(f.deliveryOut), days: f.deliveryDays }));
      if (I.payment) parts.push(f.payment);
      if (I.returns) parts.push(f.returns);
      if (I.location) parts.push(this.say(conv, 'location', { address: SHOP.address, phone: SHOP.phone }));
      if (I.hours) parts.push(f.hours);
      if (parts.length > before) src.push('Shop facts');
    }
    if (I.browse != null && named == null && !card) {
      const list = sequence.filter(i => S.products[i].stock && (!I.browse || lineUp[i][0] === I.browse)).slice(0, 4);
      if (list.length) { parts.push(this.say(conv, 'browse')); src.push('Catalog'); card = { type: 'products', list }; }
    }
    if (I.order && !parts.length) {
      if (ctx.product != null) return this.startOrder(conv, push);
      return push(this.say(conv, 'askWhich'), 'Catalog', { type: 'products', list: sequence.filter(i => S.products[i].stock).slice(0, 4) });
    }
    if (parts.length) return push(parts.join(' '), src.join(' + '), card);
    if (I.greet) return push(S.ai.greeting.trim() || this.say(conv, 'greet'), 'Greeting');
    if (I.thanks) return push(this.say(conv, 'thanks'), 'Greeting');
    return handoff('handoffUnknown', 'A question the assistant could not answer', true);
  },
  startOrder(conv, push) {
    const ctx = conv.ctx, p = S.products[ctx.product];
    if (!p.stock) return push(this.say(conv, 'soldOut'), 'Catalog');
    const sizes = sizesFor(ctx.product);
    if (sizes.length === 1) { ctx.size = sizes[0][0]; ctx.stage = 'details'; return push(this.say(conv, 'askDetails'), 'Order flow', { type: 'details' }); }
    ctx.stage = 'size'; return push(this.say(conv, 'askSize'), 'Order flow', { type: 'sizes', i: ctx.product });
  },
  placeOrder(conv, push, opt) {
    const ctx = conv.ctx, p = S.products[ctx.product], d = ctx.details;
    if (!d || ctx.product == null) return push(this.say(conv, 'askWhich'), 'Catalog');
    if (!p.stock) { ctx.stage = null; return push(this.say(conv, 'soldOut'), 'Catalog'); }
    if (opt.dry) return push(this.say(conv, 'confirmed', { id: '0000', total: money(p.price + deliveryFee(zoneOf(d.address))) }), 'Order flow');
    const zone = zoneOf(d.address);
    const o = createOrder({ name: d.name, phone: d.phone, address: d.address, zone, lines: [{ i: ctx.product, size: ctx.size || 'One size', qty: 1, price: p.price, name: p.name }], delivery: deliveryFee(zone), channel: conv.channel, source: 'AI assistant', convId: conv.id });
    if (d.name && d.name !== 'Customer' && /^Demo shopper/.test(conv.name)) conv.name = d.name;
    ctx.stage = null; ctx.lastOrder = o.id;
    return push(this.say(conv, 'confirmed', { id: o.id, total: money(o.total) }), 'Order flow', { type: 'receipt', id: o.id });
  },
  // Try a question without touching any real chat.
  test(text) {
    const scratch = { id: 'test', name: 'Test', channel: 3, state: 'ai', ctx: {}, msgs: [] };
    return this.respond(scratch, text, { dry: true });
  }
};

/* ---------- conversations ---------- */
function shopperConv() {
  const id = 's' + S.shopper + '-' + UI.chatChannel;
  let c = S.convs.find(c => c.id === id);
  if (!c) { c = { id, name: DEMO_SHOPPERS[S.shopper].name, channel: UI.chatChannel, state: 'ai', reason: '', labels: [], assignee: '', ctx: {}, msgs: [], fresh: true }; S.convs.push(c); }
  return c;
}
const lastTime = c => c.msgs.length ? c.msgs[c.msgs.length - 1].t : 0;
const needs = () => S.convs.filter(c => c.state === 'needs').length;

/* A customer message arrives. The assistant answers unless a person is handling the chat
   or the assistant is switched off for that channel. */
function customerSays(conv, text, opt = {}) {
  const now = Date.now();
  conv.fresh = false;
  conv.msgs.push({ from: 'c', text, t: now, voice: opt.voice ? 1 : 0, photo: opt.photo });
  if (conv.state === 'done') conv.state = 'ai';
  if (!S.ai.enabled || !S.ai.channelOn[conv.channel]) {
    if (conv.state === 'ai') { conv.state = 'needs'; conv.reason = 'The assistant is switched off for ' + channels[conv.channel]; }
    return save();
  }
  if (conv.state !== 'ai') { conv.waiting = true; return save(); }
  const r = AI.respond(conv, text, opt);
  r.out.forEach((m, k) => { m.t = now + 1 + k; conv.msgs.push(m); });
  if (r.handoff) {
    conv.state = 'needs'; conv.reason = r.handoff;
    conv.msgs.push({ from: 'sys', text: S.ai.name + ' handed this chat to the team: ' + r.handoff.charAt(0).toLowerCase() + r.handoff.slice(1) + '.', t: now + 9 });
    if (r.unknown) {
      const u = S.ai.unanswered.find(u => u.q.toLowerCase() === text.toLowerCase());
      if (u) u.count++; else S.ai.unanswered.unshift({ q: text, count: 1, convId: conv.id });
    }
  } else S.stats.resolved++;
  S.stats.handledToday++;
  save();
}

/* A person at the shop replies. The assistant stays quiet in this chat until it is handed back. */
function staffSays(conv, text) {
  const lastQ = [...conv.msgs].reverse().find(m => m.from === 'c');
  conv.msgs.push({ from: 'staff', text, t: Date.now() });
  // If the assistant could not answer this, keep the reply as a draft answer to approve later.
  if (conv.reason === 'A question the assistant could not answer' && lastQ) {
    const i = S.ai.unanswered.findIndex(u => u.q.toLowerCase() === lastQ.text.toLowerCase());
    if (i >= 0) S.ai.unanswered.splice(i, 1);
    if (!S.ai.drafts.some(d => d.q.toLowerCase() === lastQ.text.toLowerCase())) S.ai.drafts.unshift({ q: lastQ.text, keys: lastQ.text.toLowerCase().replace(/[?.!,]/g, '').trim(), a: text, count: 1, from: 'your reply in the inbox' });
  }
  conv.state = 'human'; conv.waiting = false; conv.reason = ''; save();
}
