/**
 * Sorts a customer question into a topic, using word lists in English, Banglish (Bangla in
 * Latin letters) and Bangla. No AI involved, so it is free, instant and always the same.
 *
 * A question can touch several topics ("price koto, delivery charge koto?"). The first
 * matching rule wins, and the rules are ordered from the most specific need to the least:
 * a customer asking to return something matters more than the word "price" in the same message.
 */

export interface Topic {
  id: string;
  label: string;
}

export const TOPICS: Topic[] = [
  { id: 'return', label: 'Returns and exchange' },
  { id: 'order_status', label: 'Where is my order' },
  { id: 'payment', label: 'Payment' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'discount', label: 'Discounts and offers' },
  { id: 'price', label: 'Price' },
  { id: 'size', label: 'Size and fit' },
  { id: 'availability', label: 'Stock and colours' },
  { id: 'order', label: 'Placing an order' },
  { id: 'location', label: 'Shop address and contact' },
  { id: 'smalltalk', label: 'Greetings and thanks' },
  { id: 'other', label: 'Other' },
];

export const topicLabel = (id: string | null | undefined) =>
  TOPICS.find((t) => t.id === id)?.label ?? 'Other';

/** [topic, Latin-letter pattern (whole words), Bangla pattern (anywhere)] */
const RULES: [string, RegExp, RegExp][] = [
  [
    'return',
    /\b(returns?|exchange|refund|replace|ferot|ferat|change kor\w*|wrong (size|product|item|colou?r|one)|vul|bhul|damaged?|nosto|chira|chera|fata|defect\w*)\b/i,
    /রিটার্ন|এক্সচেঞ্জ|ফেরত|রিফান্ড|ভুল|নষ্ট|ছেঁড়া|ছিঁড়া|চেঞ্জ|বদল/,
  ],
  [
    'order_status',
    /\b(kobe (pabo|pabu|pab|paba|ashbe|asbe|dibe|diben|pathaben)|kokhon (pabo|pab|ashbe|asbe)|track(ing)?|parcel|ekhono (pai ?ni|ashe ?ni|ase ?ni|pailam na)|pai ?ni|order (status|update|er khobor)|where is my|not (yet )?received|haven'?t (got|received))\b/i,
    /কবে পাবো|কবে পাব|কখন পাবো|কখন পাব|কবে আসবে|ট্র্যাকিং|ট্রাকিং|পার্সেল|পাইনি|পাই নি|এখনো আসেনি|এখনও আসেনি/,
  ],
  [
    'payment',
    /\b(bkash|bikash|b-kash|nagad|nogod|rocket|payment|pay (korbo|kori|korte)|cash on delivery|cod|advance|card|bank transfer)\b/i,
    /বিকাশ|নগদ|রকেট|পেমেন্ট|ক্যাশ অন|অ্যাডভান্স|এডভান্স|অগ্রিম/,
  ],
  [
    'delivery',
    /\b(delivery|deliver\w*|dilivery|delivary|courier|shipping|ship|koto ?din|koy ?din|koydin|charge|dhakar baire|outside (of )?dhaka|inside dhaka|pathao|steadfast|redx|sundarban|home delivery)\b/i,
    /ডেলিভারি|ডেলিভারী|কুরিয়ার|চার্জ|কত দিন|কতদিন|কয়দিন|কয় দিন|ঢাকার বাইরে|শিপিং/,
  ],
  [
    'discount',
    /\b(discount|offers?|kom|kome|koman\w*|less|last price|fixed price|sale|coupon|promo\w*|free)\b/i,
    /ডিসকাউন্ট|ছাড়|অফার|কম হবে|কমানো|কমে|কমিয়ে|ফ্রি/,
  ],
  [
    'price',
    /\b(price|prise|prize|pp|dam|daam|koto|kto|koita|rate|cost|taka|tk|bdt|how much)\b/i,
    /দাম|প্রাইস|কত|টাকা|মূল্য/,
  ],
  [
    'size',
    /\b(sizes?|saiz|measurement|map|long|length|chest|waist|fit|fitting|xs|xl|xxl|xxxl|free size)\b/i,
    /সাইজ|মাপ|লম্বা|লং|বডি/,
  ],
  [
    'availability',
    /\b(ache|ase|asey|available|availability|stock|pawa jabe|paoa jabe|hobe ki|colou?rs?|kalar|rong)\b/i,
    /আছে|স্টক|পাওয়া যাবে|এভেইলেবল|কালার|রঙ|রং/,
  ],
  [
    'order',
    /\b(order|oder|nibo|nebo|nite chai|kinbo|kinte chai|confirm|book|booking|lagbe|chai)\b/i,
    /অর্ডার|নিবো|নিব|নিতে চাই|কিনবো|কিনতে চাই|কনফার্ম|লাগবে|বুকিং/,
  ],
  [
    'location',
    /\b(address|location|thikana|shop|showroom|outlet|store|kothay|kothai|phone number|contact|open|closed?)\b/i,
    /ঠিকানা|লোকেশন|শোরুম|দোকান|কোথায়|নাম্বার|নম্বর|খোলা/,
  ],
];

const SMALLTALK =
  /^(hi+|hello+|hey+|hlw|helo|salam|assalamu ?alaikum|as-?salamu ?alaikum|walaikum ?(as)?salam|thanks?|thank you|thnx|tnx|ty|ok(ay)?|okk+|hmm+|ji|jee|acha|accha|ধন্যবাদ|আসসালামু আলাইকুম|সালাম|হাই|হ্যালো|আচ্ছা|ঠিক আছে|ওকে|জি)[\s,.!?]*(apu|apa|bhai|vai|vaia|bhaiya|sir|madam|dear|আপু|আপা|ভাই|ভাইয়া)?[\s,.!?🙂😊❤️👍🙏]*$/iu;

export function classifyTopic(question: string): string {
  const text = question.normalize('NFC').trim();
  if (!text) return 'other';
  if (text.length <= 60 && text.split('\n').every((line) => SMALLTALK.test(line.trim()))) return 'smalltalk';
  for (const [topic, latin, bangla] of RULES) {
    if (latin.test(text) || bangla.test(text)) return topic;
  }
  return 'other';
}
