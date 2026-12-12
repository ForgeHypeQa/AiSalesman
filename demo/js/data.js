/* Demo data for the Power Ladies demo. Nothing here talks to a server.
   Catalog, shop details and photos come from the original portal.
   Orders, customers, conversations and counts are simulated. */

// Images live in folders. A single-file build can inline them through INLINE_ASSETS.
const asset = p => (window.INLINE_ASSETS && window.INLINE_ASSETS[p]) || p;

const SHOP = {
  name: 'Power Ladies',
  address: 'Shop 17, Ground Floor, Rapa Plaza, Dhanmondi 27, Dhaka, Bangladesh',
  phone: '+880 1711-425892',
  tel: '+8801711425892'
};

const cats = ['All pieces', 'Sarees', 'Three-piece', 'Occasion wear', 'Shawls'];
const channels = ['Facebook', 'Instagram', 'WhatsApp', 'Website'];
const colors = ['#2376f6', '#d84997', '#18b87b', '#828ca0'];

// [category, shop photo reference (file, x, y, w, h), description, name, price]
// Product code is A101 + index. AI-styled photo: images/products/<code>.webp
const lineUp = [
  [1, [6205, 10, 260, 775, 1044], 'Fuchsia with scattered motifs and a narrow blue border. Shown with a navy blouse.'],
  [2, [6197, 83, 134, 612, 1146], 'A cream floral set with red accents and a matching draped dupatta. Design 6113.'],
  [1, [6207, 0, 260, 787, 1044], 'A soft peach drape with a subtle tonal border, styled with a red blouse.'],
  [3, [6201, 52, 84, 645, 646], 'Powder blue with detailed floral embroidery and a sheer, embellished dupatta.'],
  [2, [6199, 53, 275, 342, 1000], 'Tonal embroidery and an intricate openwork hem in a soft blush shade.'],
  [2, [6209, 0, 265, 787, 968], 'Aqua with scattered gold motifs and a detailed neckline.'],
  [3, [6211, 1, 466, 785, 631], 'A long floral jacket over an ivory three-piece look. Designed by Zobaida Kaniz Zabi. Ask the boutique about custom sizing.'],
  [2, [6199, 401, 235, 301, 1015], 'An ivory base with a dark patterned panel and a contrasting border.'],
  [1, [6262], 'A luminous berry drape framed by blue and deep burgundy chevrons.', 'Berry Chevron Saree', 3650],
  [1, [6263], 'A light blue pattern repeats across a cornflower blue drape with a fine zigzag border.', 'Cornflower Saree', 3150],
  [1, [6233, 1, 723, 519, 773], 'Silver-toned florals and a deep, ornate border on a dusty blue ground.', 'Misty Blue Saree', 6950],
  [1, [6235, 266, 470, 520, 774], 'Blush pink with large, softly shaded flowers across the drape.', 'Rosewater Saree', 3950],
  [3, [6261], 'A coral kameez with a scalloped hem, delicate neckline and a striped floral dupatta.', 'Coral Embroidered Set', 4950],
  [2, [6264], 'Tonal floral embroidery and openwork cuffs on a soft pink set.', 'Petal Pink Set', 3850],
  [3, [6239, 266, 192, 519, 737], 'Raspberry with fine trailing vines around the neckline and hem.', 'Raspberry Vine Set', 4650],
  [3, [6249, 2, 476, 519, 519], 'Deep aubergine with an antique gold neckline and scattered ornamental motifs.', 'Aubergine & Gold Set', 6250],
  [4, [6255], 'A bright cobalt wrap with a soft drape and a fringed edge.', 'Cobalt Fringe Shawl', 1650],
  [4, [6256], 'An understated black wrap finished with a row of long fringes.', 'Onyx Fringe Shawl', 1650],
  [4, [6257], 'A bright lemon yellow wrap with a fringed hem.', 'Lemon Fringe Shawl', 1650],
  [4, [6258], 'A vivid pink wrap with matching fringe, styled over ivory.', 'Fuchsia Fringe Shawl', 1650],
  [2, [6225, 1, 201, 520, 775], 'Repeated terracotta motifs against midnight black with a patterned red border. Shown as a suggested stitched look.', 'Midnight Paisley Set', 2750],
  [2, [6229, 266, 497, 255, 251], 'Berry bouquets on ivory with a matching border. Shown as a suggested stitched look.', 'Berry Block Print Set', 2550],
  [2, [6227, 530, 733, 254, 250], 'A bright yellow ground with intricate red accents. Shown as a suggested stitched look.', 'Lemon Print Set', 2350],
  [2, [6247, 267, 396, 516, 518], 'Muted olive with fine light embroidery, styled with a tonal dupatta.', 'Olive Garden Set', 3450],
  [1, [6237, 2, 473, 519, 775], 'Oversized plum blossoms on a pale sage ground.', 'Plum Blossom Saree', 3850],
  [1, [6233, 0, 198, 257, 252], 'A vermilion drape with a bold white checked border.', 'Vermilion Check Saree', 2950],
  [1, [6235, 1, 469, 255, 252], 'Deep green with detailed gold-toned borders and fine floral motifs.', 'Emerald Evening Saree', 7450],
  [1, [6231, 531, 1132, 253, 247], 'A teal drape with a bright pink contrast border and gold accents.', 'Peacock Border Saree', 3250],
  [2, [6243, 529, 202, 254, 252], 'Violet and ivory print with an intricate border.', 'Violet Lawn Set', 2750],
  [2, [6245, 529, 455, 255, 249], 'A cool grey chevron tunic paired with a contrasting pink dupatta.', 'Ash & Rose Set', 3150],
  [2, [6231, 266, 1131, 254, 250], 'A warm mustard three-piece with a small floral repeat.', 'Marigold Floral Set', 2650],
  [2, [6247, 267, 396, 516, 518], 'Deep blue with delicate light embroidery and a matching drape.', 'Sapphire Set', 3450]
];

// Order of pieces on the storefront shelf.
const sequence = [12, 10, 19, 20, 8, 23, 15, 9, 21, 25, 13, 16, 26, 28, 6, 11, 17, 14, 27, 1, 29, 3, 18, 24, 2, 22, 31, 4, 0, 7, 30, 5];

// [banner file, headline, button label, category, product the assistant opens on, line under the headline]
const slides = [
  ['saree-edit', 'Grace is her <em>power</em>', 'Shop sarees', 1, 8, 'For the woman who leads with elegance.'],
  ['winter-layers', 'Winter <em>Layers</em>', 'Shop shawls', 4, 19]
];

const firstEight = [
  ['Fuchsia Border Saree', 2850, 5], ['Ivory Floral Set', 3650, 6], ['Peach Saree', 2550, 3], ['Powder Blue Party Dress', 5250, 4],
  ['Blush Embroidered Set', 3450, 4], ['Aqua & Gold Set', 2850, 5], ['Floral Jacket Three-Piece', 4850, 2], ['Ivory Contrast Set', 2950, 3]
];

const DEMO_SHOPPERS = [
  { name: 'Demo shopper', phone: '01700 000 101', address: 'House 14, Road 7, Dhanmondi, Dhaka' },
  { name: 'Samira Hossain', phone: '01700 000 102', address: 'Flat 5B, Sector 11, Uttara, Dhaka' },
  { name: 'Farhana Yasmin', phone: '01700 000 103', address: 'Zindabazar, Sylhet' }
];

const TEAM = ['Zabi (owner)', 'Farhana', 'Sadia'];

/* A fresh copy of everything that can change during the demo. */
function seedState() {
  const now = Date.now(), min = 60000;
  const products = firstEight.map(([name, price, stock]) => ({ name, price, stock }))
    .concat(lineUp.slice(8).map((p, i) => ({ name: p[3], price: p[4], stock: 3 + i % 6 })));

  const names = ['Farzana Islam', 'Nusrat Jahan', 'Sadia Ahmed', 'Maliha Khan', 'Rima Akter', 'Anika Roy', 'Raisa Noor', 'Rumi Das'];
  const areas = ['Dhanmondi, Dhaka', 'Uttara, Dhaka', 'Mirpur 10, Dhaka', 'Banani, Dhaka', 'Agrabad, Chattogram', 'Zindabazar, Sylhet', 'Mohammadpur, Dhaka', 'Khulna Sadar, Khulna'];
  const stat = ['pending', 'confirmed', 'pending', 'shipping', 'hold', 'pending', 'shipping', 'delivered'];
  const src = ['AI assistant', 'AI assistant', 'Storefront', 'AI assistant', 'Farhana', 'AI assistant', 'Storefront', 'AI assistant'];
  const orders = names.map((name, i) => {
    const inDhaka = /Dhaka/.test(areas[i]), fee = inDhaka ? 70 : 130, size = /Saree|Shawl/.test(products[i].name) ? 'One size' : 'M';
    return {
      id: 1048 - i, name, phone: '01700 000 ' + (201 + i), address: areas[i], zone: inDhaka ? 'in' : 'out',
      lines: [{ i, size, qty: 1, price: products[i].price, name: products[i].name }],
      delivery: fee, total: products[i].price + fee, channel: i % 4, source: src[i], status: stat[i],
      courier: stat[i] === 'shipping' || stat[i] === 'delivered' ? { name: i % 2 ? 'Pathao' : 'Steadfast', code: 'PL' + (70410 + i * 37) } : null,
      hold: stat[i] === 'hold' ? 'Phone not reachable' : '', cancel: '', paid: i === 3 ? 500 : 0, t: now - (i * 47 + 12) * min
    };
  });

  const m = (from, text, ago, extra) => Object.assign({ from, text, t: now - ago * min }, extra || {});
  const convs = [
    {
      id: 'c1', name: 'Tania Rahman', channel: 0, state: 'needs', reason: 'Asked for a discount', labels: ['Discount ask'], assignee: '',
      ctx: { product: 0, lang: 'bl' },
      msgs: [m('c', 'আপু, গোলাপি শাড়িটা আছে?', 9), m('ai', 'জি আপু, Fuchsia Border Saree (A101) স্টকে আছে। দাম ৳2,850।', 9, { src: 'Catalog', card: { type: 'product', i: 0 } }),
        m('c', '200 taka kom hobe na?', 4), m('ai', 'Apu, discount er bishoy ta ami team ke janacchi. Ektu opekkha korun.', 4, { src: 'Shop rule' }),
        m('sys', 'The assistant handed this chat to the team: the customer asked for a discount.', 4)]
    },
    {
      id: 'c2', name: 'Rima Akter', channel: 2, state: 'needs', reason: 'Wants a delivery date promise', labels: [], assignee: '',
      ctx: { product: 2, lang: 'en' },
      msgs: [m('c', 'Is the peach saree available?', 22), m('ai', 'Yes, Peach Saree (A103) is ৳2,550. 3 in stock.', 22, { src: 'Catalog', card: { type: 'product', i: 2 } }),
        m('c', 'Can I get this by Friday for sure? It is for a wedding.', 14), m('ai', 'I have asked the boutique team to confirm this for you.', 14, { src: 'Handed to staff' }),
        m('sys', 'The assistant handed this chat to the team: it could not promise a delivery date.', 14)]
    },
    {
      id: 'c3', name: 'Sadia Ahmed', channel: 0, state: 'needs', reason: 'Exchange request', labels: ['Return'], assignee: 'Farhana',
      ctx: { product: 2, lang: 'bl' },
      msgs: [m('c', 'Wrong size eseche, exchange korte chai', 35), m('ai', 'Dukkhito apu. Exchange er jonno ami team ke janacchi, ora ekhuni dekhbe.', 35, { src: 'Shop rule' }),
        m('sys', 'The assistant handed this chat to the team: exchange request for order #1046.', 35)]
    },
    {
      id: 'c4', name: 'Ayesha Noor', channel: 1, state: 'ai', reason: '', labels: [], assignee: '',
      ctx: { product: 1, lang: 'en' },
      msgs: [m('c', 'A102 price?', 51), m('ai', 'Ivory Floral Set (A102) is ৳3,650. 6 in stock, sizes S, M, L.', 51, { src: 'Catalog', card: { type: 'product', i: 1 } })]
    },
    {
      id: 'c5', name: 'Maliha Khan', channel: 3, state: 'ai', reason: '', labels: [], assignee: '',
      ctx: { product: 3, lang: 'en' },
      msgs: [m('c', 'Is the blue party dress in stock?', 76), m('ai', 'Yes, Powder Blue Party Dress (A104) is ৳5,250. 4 in stock, sizes S, M, L.', 76, { src: 'Catalog', card: { type: 'product', i: 3 } }),
        m('c', 'Delivery charge?', 75), m('ai', 'Delivery is ৳70 inside Dhaka and ৳130 outside Dhaka. It takes 2 to 3 days.', 75, { src: 'Shop facts' })]
    }
  ];

  return {
    products, orders, convs,
    shopper: 0,                    // which demo shopper is using the customer chat
    ai: {
      name: 'Apu', enabled: true, live: true,
      channelOn: [true, true, true, true], comments: true, whatsappConnected: true,
      language: 'auto',            // auto | en | bl (Banglish) | bn (Bangla)
      honorific: 'apu',
      greeting: '',
      facts: {
        deliveryIn: 70, deliveryOut: 130, deliveryDays: '2 to 3 days',
        payment: 'Cash on delivery is available everywhere. You can also pay by bKash.',
        returns: 'Exchange within 3 days if the tag is attached. No cash refund.',
        hours: 'Open every day, 11am to 9pm.'
      },
      rules: { discount: true, upset: true },
      faqs: [
        { q: 'blouse, blouse piece', a: 'Every saree comes with an unstitched blouse piece.', on: true },
        { q: 'gift wrap, gift pack', a: 'Yes, we can gift wrap it for ৳50.', on: true }
      ],
      drafts: [
        { q: 'Custom size kora jabe?', keys: 'custom size, custom, measurement', a: 'Yes, we do custom sizing. Share your measurements and it takes 5 to 7 days.', count: 41, from: 'old chats' },
        { q: 'Return kora jabe?', keys: 'return, exchange', a: 'Exchange within 3 days if the tag is attached. No cash refund.', count: 28, from: 'old chats', conflict: ['Exchange within 3 days if the tag is attached. No cash refund.', 'Exchange within 7 days if the tag is attached. No cash refund.'] },
        { q: 'bKash number den', keys: 'bkash number, bkash no', a: 'bKash (merchant): 01XXX-XXXXXX. Please send the last 4 digits of the transaction after paying.', count: 19, from: 'old chats' }
      ],
      unanswered: [
        { q: 'Wash korle rong uthbe?', count: 3 },
        { q: 'Dubai te pathano jabe?', count: 2 }
      ]
    },
    agent: { log: [], done: [] },
    live: { on: false, featured: 0 },
    stats: { handledToday: 48, resolved: 44 }   // simulated starting counts for the overview card
  };
}
