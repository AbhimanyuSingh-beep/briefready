import type { Analysis, Category, Item, Quote, Status } from "./types";

/**
 * BriefReady analysis engine.
 *
 * Design rule: nothing is ever presented as fact unless the client wrote it.
 *  - Every Confirmed or Unclear item carries the exact phrase(s) it came from.
 *  - Quotes are taken as character ranges of the pasted text, then re-checked
 *    by verifyQuotes(); an item whose quote cannot be found is dropped.
 *  - Anything the request does not settle becomes a Missing item with a question.
 */

const NUM = "(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MONTHS = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAYS = "(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
const LANGS = "(?:english|hindi|spanish|french|german|arabic|tamil|telugu|bengali|marathi|gujarati|urdu|chinese|japanese|portuguese|kannada|malayalam|punjabi)";
const COLOURS = "(?:blue|red|green|black|white|orange|yellow|purple|pink|gold|golden|grey|gray|teal|maroon|brown|silver)";
const SHADE = "(?:(?:dark|light|navy|royal|sky|bright|pastel)\\s+)?";

// ---------------------------------------------------------------- helpers

function allMatches(re: RegExp, text: string): RegExpExecArray[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const g = new RegExp(re.source, flags);
  const out: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    out.push(m);
    if (m[0].length === 0) g.lastIndex++;
  }
  return out;
}

/** Build a quote from a range, trimming spaces and trailing punctuation. */
function mkQuote(text: string, start: number, end: number): Quote {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /[\s,.;:!?)]/.test(text[end - 1])) end--;
  return { start, end, text: text.slice(start, end) };
}
const quoteOf = (text: string, m: RegExpExecArray): Quote => mkQuote(text, m.index, m.index + m[0].length);
const overlaps = (a: Quote, b: Quote) => a.start < b.end && b.start < a.end;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const numOf = (s: string): number | undefined => {
  const k = s.toLowerCase();
  if (k in WORD_NUM) return WORD_NUM[k];
  const n = parseInt(k, 10);
  return Number.isNaN(n) ? undefined : n;
};

// ---------------------------------------------------------------- lexicons

const DELIVERABLES: [string, RegExp][] = [
  ["Online store", /\b(?:e-?commerce|online (?:store|shop)|web ?shop|shopify store)\b/i],
  ["App", /\b(?:mobile app(?:lication)?|android app|ios app|iphone app)\b|(?<!web\s)\bapp\b/i],
  ["Web app", /\b(?:web ?app(?:lication)?|saas|portal|dashboard|crm|admin panel)\b/i],
  ["Website", /\b(?:web ?site|landing page|web ?page|one-?pager|company site)\b/i],
  ["Chatbot / AI", /\b(?:chat ?bot|ai (?:tool|assistant|agent)|machine learning model|ml model)\b/i],
  ["API / automation", /\b(?:rest )?apis?\b|\bbackend\b|\bback-end\b|\bscraper\b|\bautomation\b|\bbot\b/i],
  ["Logo / branding", /\b(?:logo|brand identity|brand kit|brand guidelines|branding)\b/i],
  ["Video", /\b(?:video|animation|reel|explainer|promo)\b/i],
  ["Graphic design", /\b(?:poster|flyer|brochure|banner|infographic|social media (?:posts?|graphics?)|thumbnail|business card|menu card|packaging|certificate)\b/i],
  ["Report / document", /\b(?:report|presentation|pitch deck|slides?|ppt|whitepaper|e-?book|case study)\b/i],
  ["Content writing", /\b(?:blog posts?|articles?|copywriting|product descriptions?|web ?copy|seo content|captions?)\b/i],
];
const TYPE_ORDER = DELIVERABLES.map((d) => d[0]);

const FEATURES: [string, RegExp][] = [
  ["Contact form", /\bcontact (?:us )?form\b/i],
  ["User login / accounts", /\b(?:log ?in|sign ?(?:in|up)|user accounts?|registration|authentication)\b/i],
  ["Online payments", /\b(?:payments?|checkout|razorpay|stripe|paypal|upi|payment gateway)\b/i],
  ["Shopping cart", /\b(?:shopping )?cart\b/i],
  ["Online ordering", /\bonline order(?:ing|s)?\b/i],
  ["Blog", /\bblog\b/i],
  ["Admin panel / CMS", /\b(?:admin (?:panel|dashboard)|cms|content management)\b/i],
  ["Search", /\bsearch(?: (?:bar|function(?:ality)?|feature))?\b/i],
  ["Booking / appointments", /\b(?:bookings?|book (?:classes|appointments|tables|slots)|appointments?|reservations?|scheduling)\b/i],
  ["Newsletter signup", /\b(?:newsletter|email (?:signup|subscription)|subscribe)\b/i],
  ["Gallery", /\b(?:photo |image )?gallery\b/i],
  ["Multi-language", /\b(?:multi-?lingual|multiple languages|bilingual)\b/i],
  ["Mobile-friendly layout", /\b(?:mobile[- ]friendly|mobile[- ]responsive|responsive|works? on (?:mobile|phones?))\b/i],
  ["Dark mode", /\bdark mode\b/i],
  ["Chat / messaging", /\b(?:live chat|chat feature|messaging)\b/i],
  ["Notifications", /\b(?:push )?notifications?\b|\bemail alerts?\b/i],
  ["Reviews / testimonials", /\b(?:customer )?reviews\b|\btestimonials?\b|\bratings?\b/i],
  ["Analytics", /\b(?:google )?analytics\b/i],
  ["SEO", /\bseo\b/i],
  ["Maps / location", /\b(?:google )?maps?\b|\blocation finder\b/i],
  ["File upload", /\buploads?\b|\buploading\b/i],
  ["Animations", /\banimations?\b/i],
  ["Social media links", /\bsocial media (?:links|integration|icons)\b/i],
  ["Product catalogue", /\bproduct (?:catalog(?:ue)?|listings?)\b|\bcatalog(?:ue)?\b/i],
  ["Order tracking", /\border tracking\b/i],
  ["Wishlist", /\bwishlist\b/i],
  ["Coupons / discounts", /\b(?:coupons?|discount codes?)\b/i],
];

const TECH =
  /\b(?:wordpress|shopify|wix|squarespace|webflow|woocommerce|magento|bubble|react native|react(?:\.js)?|next\.?js|vue(?:\.js)?|angular|node(?:\.js)?|django|flask|laravel|php|python|flutter|kotlin|figma|firebase|mongodb|mysql|postgres(?:ql)?|aws|javascript|typescript|airtable|openai|chatgpt|whatsapp|telegram|slack|discord)\b/i;
const PLATFORM = /\b(?:ios|android|iphone|ipad|cross[- ]platform|both (?:ios and android|android and ios|platforms))\b/i;
const LANG_RE = new RegExp(`\\b(?:in|available in|supports?)\\s+(?:both\\s+)?${LANGS}(?:\\s*(?:,|and|&)\\s*${LANGS})*\\b`, "i");
const COLOUR_RE = new RegExp(`\\b${SHADE}${COLOURS}\\b(?:\\s*(?:,|and|&)\\s*${SHADE}${COLOURS}\\b)*(?:\\s+(?:colou?rs?|theme|palette|tones?))?`, "i");

// Dates and timeframes
const DATE_RE = new RegExp(
  "\\b(?:by|before|until|till|on|due(?:\\s+(?:on|by))?|deadline(?:\\s+(?:is|of))?)\\s+(?:the\\s+)?(?:(?:next|this|coming)\\s+)?(?:" +
    [
      WEEKDAYS,
      "tomorrow",
      "tonight",
      `\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTHS}\\.?(?:,?\\s+\\d{4})?`,
      `${MONTHS}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?`,
      "\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?",
      "\\d{4}-\\d{2}-\\d{2}",
      "end of (?:the )?(?:day|week|month|year)",
      "(?:new year(?:'?s)?|christmas|diwali|eid|holi|easter|black friday)",
    ].join("|") +
    ")\\b",
  "i",
);
const DURATION_RE = new RegExp(
  `\\b(?:in|within|over|for|after|takes?|taking|about|around)\\s+(?:the next\\s+)?${NUM}\\s*(?:-\\s*)?(?:days?|weeks?|months?|hours?)\\b`,
  "i",
);
const RELATIVE_RE = /\b(?:next|this) (?:week|month|weekend)\b|\btomorrow\b|\btonight\b/i;

const MONEY_RE =
  /(?:\bbudget\s*(?:is|of|:)?\s*(?:around|about|approx\.?|up to|max(?:imum)?)?\s*)?(?:[$€£₹]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|lacs?|crores?|million|mn)\b)?|\b(?:rs\.?|inr|usd|eur|gbp)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|lacs?)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:k\s)?(?:dollars|usd|rupees|inr|euros?|bucks)\b)/i;

// "budget is 200" / "budget: 200" / "200 budget": an amount with no currency.
const BARE_BUDGET_RE =
  /\bbudget\s*(?:is|of|:|=|-)?\s*(?:around|about|approx\.?|up to|max(?:imum)?)?\s*\d[\d,]*(?:\.\d+)?(?:\s?k)?\b(?!\s*(?:%|days?|weeks?|months?|hours?|pages?|users?|items?))|\b\d[\d,]*(?:\.\d+)?(?:\s?k)?\s+budget\b/i;

// Responsibilities
const RESP_RES = [
  /\b(?:i|we|you|client|the client)(?:'ll|\s+(?:will|can|shall|would|am going to|are going to))?\s+(?:provide|supply|send|share|give|write|prepare|handle|manage|take care of|arrange|pay for|review|approve|test|upload|deliver)\b[^.,;!?\n]{0,50}/i,
  /\b(?:i|we)\s+(?:already\s+)?(?:have|got|own)\s+(?:the\s+|a\s+|our\s+|my\s+)?(?:logo|content|text|copy|images?|photos?|designs?|brand(?:ing)?|assets?|domain|hosting|footage|script|data)\b[^.,;!?\n]{0,30}/i,
  /\b(?:content|text|copy|images?|photos?|logo|designs?|assets?|data|hosting|domain|footage|script|material)\s+(?:will be|is|are|shall be)\s+(?:provided|supplied|sent|shared|ready|handled|written|prepared)\b[^.,;!?\n]{0,40}/i,
];
const CONTENT_WORDS = /\b(?:content|text|copy|images?|photos?|logo|assets?|material|footage|script|data|designs?)\b/i;

// Vague wording
interface Vague {
  re: RegExp;
  group: string;
  /** Option set used by the vague-word picker (see picker.ts) */
  key: string;
  why: string;
  q: string;
  p: 1 | 2 | 3;
  category?: Category;
}
const GROUP_LABEL: Record<string, string> = {
  style: "look and feel",
  timeline: "timing",
  budget: "price",
  quality: "quality",
  performance: "speed",
  quantity: "amount",
  scope: "scope",
  reference: "reference",
  risk: "terms",
  revisions: "revisions",
  usability: "ease of use",
};
const VAGUE: Vague[] = [
  {
    re: /\b(?:asap|as soon as possible|urgent(?:ly)?|quick(?:ly)?(?!\s+(?:call|question|chat|meeting|note|word|look|favou?r))|soon|immediately|right away|rush(?:ed)?|fast turnaround|tight deadline|last[- ]minute|in a hurry|at the earliest)\b/i,
    group: "timeline",
    key: "timeline",
    why: "Urgency words do not give a date. Two people can read them as two days or two months.",
    q: 'You said "%t": what exact date do you need this by?',
    p: 1,
    category: "Timeline",
  },
  {
    re: /\b(?:cheap(?:er|est)?|affordable|low[- ]cost|budget[- ]friendly|low budget|inexpensive|reasonable (?:price|rate|cost)|not (?:too )?expensive|within (?:my )?budget|small budget|tight budget)\b/i,
    group: "budget",
    key: "budget",
    why: "A price word is not a budget. It does not say how much can be spent.",
    q: 'You said "%t": what budget or price range do you have in mind?',
    p: 1,
    category: "Budget",
  },
  {
    re: /\bmodern\b/i,
    group: "style",
    key: "modern",
    why: "A style word with no reference. People picture very different things.",
    q: 'You said "%t": can you share 2 or 3 examples you like and say what you like about them?',
    p: 2,
  },
  {
    re: /\b(?:simple|minimal(?:ist)?|clean|basic)\b/i,
    group: "style",
    key: "simple",
    why: "Could mean few features, few colours or an easy interface.",
    q: 'By "%t", do you mean fewer features, a plain look, or easy to use? Any examples?',
    p: 2,
  },
  {
    re: /\b(?:beautiful|attractive|nice(?:[- ]looking)?|good[- ]looking|stunning|eye[- ]catching|sleek|elegant|cool|creative|unique|catchy|amazing|awesome|impressive)\b/i,
    group: "style",
    key: "taste",
    why: "A taste word. It cannot be checked against anything.",
    q: 'What does "%t" look like to you? A link or a sample helps.',
    p: 2,
  },
  {
    re: /\b(?:professional|high[- ]quality|premium|top[- ]notch|best|world[- ]class|polished)\b/i,
    group: "quality",
    key: "quality",
    why: "A quality word with no standard to measure it against.",
    q: 'What would make it feel "%t" to you (examples, standards or a comparison)?',
    p: 3,
  },
  {
    re: /\b(?:user[- ]friendly|easy[- ]to[- ]use|easy to use|intuitive|seamless|smooth|easy)\b/i,
    group: "usability",
    key: "usability",
    why: "Ease of use depends on who is using it and for what.",
    q: 'What should be "%t", and for whom? For example: "a first-time visitor can order in under 2 minutes".',
    p: 3,
  },
  {
    re: /\b(?:fast(?:er)?(?: loading)?|high[- ]performance|lightweight|snappy)\b/i,
    group: "performance",
    key: "performance",
    why: "Speed has no number. It could mean quick delivery or a quick-loading product.",
    q: 'Does "%t" mean fast delivery of the work or fast loading of the product? Is there a target?',
    p: 2,
  },
  {
    re: /\b(?:scalable|scalability|robust|secure|safe|reliable|future[- ]proof|enterprise[- ]grade)\b/i,
    group: "quality",
    key: "secure",
    why: "No target is given: how many users, what must be protected, which standard.",
    q: 'What does "%t" mean here: how many users, what data must be protected, or which standards?',
    p: 3,
  },
  {
    re: /\b(?:etc\b\.?|and so on|and more|and stuff|and things|whatever (?:else )?(?:is )?needed|anything else|and all that|and other things|you know)\b|\bwhatever\b|\bsomething (?:like|similar)\b|\bstuff\b/i,
    group: "scope",
    key: "scope",
    why: "Open-ended wording. The scope has no edge, so it can keep growing.",
    q: 'You wrote "%t": can you list everything that is included so we agree on the scope?',
    p: 1,
  },
  {
    re: /\bunlimited (?:revisions?|changes|edits)\b/i,
    group: "revisions",
    key: "revisions",
    why: '"Unlimited" is not a number and can turn into endless rework.',
    q: "How many rounds of revisions should be included?",
    p: 2,
    category: "Decision",
  },
  {
    re: /\b(?:free (?:test|trial|sample) (?:task|project|work)|unpaid (?:test|trial)|pay (?:you )?(?:later|after)|exposure|equity only)\b/i,
    group: "risk",
    key: "risk",
    why: "A payment or risk term worth discussing before any work starts.",
    q: 'You mentioned "%t": what is the payment arrangement, and is any trial work paid?',
    p: 1,
    category: "Decision",
  },
  {
    re: /\b(?:a few|few|some|several|many|a couple of|a lot of|lots of|multiple|numerous|a bunch of)\s+\w+/i,
    group: "quantity",
    key: "quantity",
    why: "An amount without a number.",
    q: 'You wrote "%t": what exact number do you need?',
    p: 1,
  },
];
const NAME = "[A-Z][\\w&'-]*(?:\\.\\w[\\w-]*)*";
const REFERENCE_RE = new RegExp(`\\b(?:like|similar to|inspired by|same as|clone of|copy of)\\s+(?:the\\s+)?${NAME}(?:\\s+${NAME})*`, "g");

// ---------------------------------------------------------------- decisions

interface Spec {
  key: string;
  title: string;
  category: Category;
  re?: RegExp;
  q: string;
  p: 1 | 2 | 3;
  types?: string[];
  /** If an Unclear item of this group exists, do not add a duplicate Missing item */
  unclearGroup?: string;
}
const WEB = ["Website", "Online store", "Web app"];
const APPS = ["Website", "Online store", "Web app", "App"];
const DESIGN = ["Website", "Online store", "Web app", "App", "Logo / branding", "Graphic design", "Video"];

const SPECS: Spec[] = [
  { key: "done", title: "Definition of done", category: "Decision", p: 2,
    re: /\b(?:done when|complete when|acceptance criteria|sign[- ]?off|approved by|final approval|success (?:means|is)|definition of done|launch(?:ed)? when|go live when)\b/i,
    q: "How will we both know the work is finished, and who gives the final approval?" },
  { key: "revisions", title: "Revisions included", category: "Decision", p: 2, unclearGroup: "revisions",
    re: new RegExp(`\\b(?:${NUM}\\s+)?(?:rounds? of (?:changes|edits|feedback|revisions?)|revisions?|iterations?)\\b`, "i"),
    q: "How many rounds of revisions are included, and what happens after that?" },
  { key: "approver", title: "Who approves the work", category: "Responsibility", p: 3,
    re: /\b(?:point of contact|contact person|decision[- ]maker|stakeholders?|(?:my|our) (?:boss|manager|partner|team)\s+(?:will|has to|must|needs to)\s+(?:approve|sign|review|decide)\w*)\b/i,
    q: "Who approves the work, and how can they be reached?" },
  { key: "audience", title: "Purpose and audience", category: "Decision", p: 2,
    re: /\b(?:target audience|audience|customers?|students?|visitors?|patients?)\b|\bfor (?:my|our|the)\s+(?:\w+\s+){0,2}(?:clients?|users?|members?|readers?|viewers?|followers?|parents|kids|children|employees)\b|\bto (?:sell|promote|showcase|attract|generate|collect|advertise|educate|inform)\b[^.,;!?\n]{0,40}/i,
    q: "Who is this for, and what should it help them do?" },
  { key: "style", title: "Look and brand (colours, fonts, examples)", category: "Decision", p: 2, unclearGroup: "style", types: DESIGN,
    re: new RegExp(`${COLOUR_RE.source}|https?://\\S+`, "i"),
    q: "Do you have brand colours, fonts or example designs you want us to follow?" },
  { key: "hosting", title: "Hosting and domain", category: "Responsibility", p: 2, types: WEB,
    re: /\b(?:hosting|hosted|domain(?: name)?|deploy(?:ed|ment)?)\b/i,
    q: "Who arranges hosting and the domain name, and who pays for them?" },
  { key: "platform", title: "Platform or technology", category: "Constraint", p: 2, types: APPS,
    re: TECH,
    q: "Is there a required platform or technology (for example WordPress, Shopify or custom code)?" },
  { key: "mobile", title: "Works on phones and tablets", category: "Feature", p: 3, types: ["Website", "Online store"],
    re: /\b(?:mobile|responsive|phones?|tablets?)\b/i,
    q: "Does it need to work well on phones and tablets?" },
  { key: "maintenance", title: "Support after launch", category: "Decision", p: 3, types: APPS,
    re: /\b(?:maintenance|support after|updates after|ongoing|retainer|after launch)\b/i,
    q: "Is support or maintenance after launch included, and for how long?" },
  // online store
  { key: "products", title: "Number of products", category: "Decision", p: 1, types: ["Online store"],
    re: /\b\d[\d,]*\+?\s+(?:products?|items?|skus?)\b/i,
    q: "How many products will be listed at launch, and who adds them?" },
  { key: "payments", title: "Payment methods", category: "Feature", p: 1, types: ["Online store"],
    re: /\b(?:payments?|razorpay|stripe|paypal|upi|cod|cash on delivery|(?:credit|debit) cards?)\b/i,
    q: "Which payment methods and gateway should it support?" },
  { key: "shipping", title: "Shipping and delivery", category: "Decision", p: 2, types: ["Online store"],
    re: /\b(?:shipping|courier|cod|cash on delivery|pickup|(?:home )?delivery (?:across|to|within|charges?|areas?)|deliver(?:ed|ing)? (?:to|across))\b/i,
    q: "How are orders shipped or delivered, and should the site calculate shipping?" },
  // mobile app
  { key: "platforms", title: "Which platforms (iOS, Android, web)", category: "Constraint", p: 1, types: ["App"],
    re: PLATFORM,
    q: "Which platforms should it run on: iOS, Android, web, or all of them?" },
  { key: "applogin", title: "User accounts and login", category: "Feature", p: 2, types: ["App", "Web app"],
    re: /\b(?:log ?in|sign ?(?:in|up)|accounts?|authentication|registration)\b/i,
    q: "Do users need accounts? If so, how do they sign in?" },
  { key: "backend", title: "Data storage and backend", category: "Decision", p: 2, types: ["App", "Web app"],
    re: /\b(?:backend|database|api|server|firebase|storage|integrat\w+)\b/i,
    q: "Where does the data come from and live, and does it connect to any existing system?" },
  { key: "publish", title: "Store publishing", category: "Responsibility", p: 3, types: ["App"],
    re: /\b(?:play store|app store|publish(?:ing|ed)?|release)\b/i,
    q: "Who publishes the app to the stores and owns the developer accounts?" },
  // logo / graphic
  { key: "brandname", title: "Name and tagline text", category: "Decision", p: 1, types: ["Logo / branding"],
    re: /\b(?:name|tagline|slogan)\b/i,
    q: "What exact name and tagline should appear?" },
  { key: "formats", title: "File formats needed", category: "Decision", p: 2, types: ["Logo / branding", "Graphic design"],
    re: /\b(?:svg|png|jpe?g|pdf|eps|vector|favicon|source files?)\b/i,
    q: "Which file formats do you need (for example PNG, SVG, PDF)?" },
  { key: "concepts", title: "Number of concepts or options", category: "Decision", p: 2, types: ["Logo / branding", "Graphic design"],
    re: new RegExp(`\\b${NUM}\\s+(?:concepts?|options?|versions?|drafts?|designs?|posters?|flyers?|banners?|posts?)\\b`, "i"),
    q: "How many concepts or designs should be delivered?" },
  { key: "usage", title: "Where it will be used", category: "Decision", p: 3, types: ["Logo / branding", "Graphic design"],
    re: /\b(?:print|printing|web|social|signage|packaging|merch|billboard|instagram|facebook)\b/i,
    q: "Where will it be used (print, web, social media)?" },
  { key: "size", title: "Size and format", category: "Decision", p: 1, types: ["Graphic design"],
    re: /\b(?:size\s+(?:a[0-6]|\d+\s?x\s?\d+)|a[0-6]|\d+\s?x\s?\d+|\d+\s?(?:pixels?|px|inch(?:es)?|cm))\b/i,
    q: "What size and format are needed (print or digital)?" },
  // video
  { key: "length", title: "Video length", category: "Decision", p: 1, types: ["Video"],
    re: /\b\d+\s*(?:-|\s)?(?:seconds?|secs?|minutes?|mins?)\b/i,
    q: "How long should the video be?" },
  { key: "videoplatform", title: "Where it will be shown", category: "Decision", p: 1, types: ["Video"],
    re: /\b(?:youtube|instagram|reels?|tiktok|linkedin|facebook|16:9|9:16|vertical|1080p|4k|website|tv)\b/i,
    q: "Where will the video be published, and in what format (for example vertical or widescreen)?" },
  { key: "footage", title: "Script, footage or voice-over", category: "Responsibility", p: 1, types: ["Video"],
    re: /\b(?:script|footage|voice-?over|music|storyboard)\b/i,
    q: "Who provides the script, footage, voice-over and music?" },
  // chatbot / api
  { key: "botdata", title: "Data or knowledge it uses", category: "Decision", p: 1, types: ["Chatbot / AI", "API / automation"],
    re: /\b(?:data|documents?|knowledge base|faq|dataset|pdfs?|csv|json)\b/i,
    q: "What data or documents should it use, and who provides them?" },
  { key: "channel", title: "Where it runs (channel or platform)", category: "Decision", p: 1, types: ["Chatbot / AI", "API / automation"],
    re: /\b(?:whatsapp|telegram|slack|discord|website|web|api|app|sms|email)\b/i,
    q: "Where should it run: website, WhatsApp, Slack, an API or something else?" },
  { key: "botsuccess", title: "How success is measured", category: "Decision", p: 2, types: ["Chatbot / AI", "API / automation"],
    re: /\b(?:accuracy|response time|success|metrics?|kpi|latency)\b/i,
    q: "How will we measure that it works well (accuracy, response time, tasks handled)?" },
  // report / content
  { key: "doclength", title: "Length", category: "Decision", p: 1, types: ["Report / document", "Content writing"],
    re: /\b\d+\s*(?:-|\s)?(?:pages?|slides?|words?)\b/i,
    q: "How long should it be (pages, slides or words)?" },
  { key: "docformat", title: "File format", category: "Decision", p: 2, types: ["Report / document"],
    re: /\b(?:docx|pdf|ppt|pptx|word|powerpoint|google docs|google slides)\b/i,
    q: "Which file format do you need (Word, PDF, PowerPoint)?" },
  { key: "sources", title: "Sources and data", category: "Responsibility", p: 1, types: ["Report / document", "Content writing"],
    re: /\b(?:sources?|outline|(?:i|we)(?:'ll| will)?\s+(?:provide|send|share|give)\b[^.;!?\n]{0,30}\b(?:data|notes|sources|research))\b/i,
    q: "What sources, data or notes will you provide, and what must be researched?" },
  { key: "tone", title: "Tone, topics and keywords", category: "Decision", p: 2, types: ["Content writing"],
    re: /\b(?:tone|voice|topics?|keywords?|style)\b/i,
    q: "What tone, topics and keywords should it use?" },
];

// ---------------------------------------------------------------- analyze

export function analyze(text: string): Analysis {
  const items: Item[] = [];
  let n = 0;
  const taken: Quote[] = [];
  const isTaken = (q: Quote) => taken.some((t) => overlaps(t, q));

  const add = (
    p: Omit<Item, "id" | "priority"> & { priority?: 1 | 2 | 3 },
  ): Item => {
    const item: Item = { priority: 3, ...p, id: `i${++n}` };
    items.push(item);
    for (const q of item.quotes) taken.push(q);
    return item;
  };
  const confirmed = (category: Category, title: string, quote: Quote, value?: string, detail = "Stated in the request.") =>
    add({ status: "confirmed", category, title, value, detail, quotes: [quote] });
  const missing = (category: Category, title: string, detail: string, question: string, priority: 1 | 2 | 3, optionKey?: string) =>
    add({ status: "missing", category, title, detail, quotes: [], question, priority, optionKey });

  // 1. Deliverables
  const typesFound: string[] = [];
  for (const [type, re] of DELIVERABLES) {
    const m = allMatches(re, text)[0];
    if (!m) continue;
    const q = quoteOf(text, m);
    if (isTaken(q)) continue;
    typesFound.push(type);
    confirmed("Deliverable", type, q, undefined, "A deliverable named in the request.");
  }
  const projectType = TYPE_ORDER.find((t) => typesFound.includes(t)) ?? "Not stated";

  // 2. Pages
  const pagesNum = new RegExp(
    `\\b(${NUM}|single)[\\s-]+(?:(?:static|simple|separate|main|landing|web|product|basic|extra)\\s+){0,2}pages?\\b`,
    "i",
  );
  const pagesVague = /\b(?:a few|few|several|a couple of|couple of|some|many|multiple)\s+(?:\w+\s+){0,2}pages?\b|\bmulti[- ]?page\b/i;
  const pn = allMatches(pagesNum, text)[0];
  let pagesState: "confirmed" | "unclear" | "none" = "none";
  if (pn) {
    const q = quoteOf(text, pn);
    const count = pn[1].toLowerCase() === "single" ? 1 : numOf(pn[1]);
    confirmed("Deliverable", "Number of pages", q, count !== undefined ? String(count) : q.text);
    pagesState = "confirmed";
  } else {
    const pv = allMatches(pagesVague, text)[0];
    if (pv) {
      const q = quoteOf(text, pv);
      add({
        status: "unclear", category: "Wording", title: `“${q.text}” (amount)`, quotes: [q],
        detail: "An amount of pages without a number.",
        question: `You wrote "${q.text}": how many pages do you need, and which ones?`, priority: 1, optionKey: "pages",
      });
      pagesState = "unclear";
    }
  }
  for (const m of allMatches(/\b(home|about(?: us)?|contact(?: us)?|services?|pricing|portfolio|gallery|blog|faq|testimonials?|shop|careers?|team|products?|menu)\s+pages?\b/gi, text)) {
    const q = quoteOf(text, m);
    if (isTaken(q)) continue;
    confirmed("Deliverable", `Page: ${cap(m[1].toLowerCase())}`, q);
  }

  // 3. Features
  let featureCount = 0;
  for (const [label, re] of FEATURES) {
    const m = allMatches(re, text)[0];
    if (!m) continue;
    const q = quoteOf(text, m);
    if (isTaken(q)) continue;
    confirmed("Feature", label, q);
    featureCount++;
  }

  // 4. Dates and timeframes
  let hasDate = false;
  for (const re of [DATE_RE, DURATION_RE, RELATIVE_RE]) {
    for (const m of allMatches(re, text)) {
      const q = quoteOf(text, m);
      if (isTaken(q)) continue;
      const relative = re !== DATE_RE || /\b(?:tomorrow|tonight|next|this|coming|new year|christmas|diwali|eid|holi|easter|black friday|end of)\b/i.test(q.text);
      confirmed(
        "Timeline", re === DURATION_RE ? "Timeframe" : "Deadline / date", q, q.text,
        relative ? "Stated in the request, but relative. Agree an exact calendar date." : "Date stated in the request.",
      );
      hasDate = true;
    }
  }

  // 5. Budget
  let hasBudget = false;
  for (const m of allMatches(MONEY_RE, text)) {
    const q = quoteOf(text, m);
    if (!q.text || isTaken(q)) continue;
    confirmed("Budget", "Budget / price", q, q.text);
    hasBudget = true;
  }
  // Amount stated without a currency: confirm the amount, never guess the currency.
  if (!hasBudget) {
    const bm = allMatches(BARE_BUDGET_RE, text)[0];
    if (bm) {
      const q = quoteOf(text, bm);
      if (q.text && !isTaken(q)) {
        confirmed("Budget", "Budget / price", q, q.text, "Amount stated in the request, but no currency was given.");
        hasBudget = true;
        const amt = q.text.match(/\d[\d,]*(?:\.\d+)?(?:\s?k)?/i)?.[0] ?? "that amount";
        missing("Budget", "Budget currency", "An amount was given without a currency.", `Is the budget ${amt} in dollars, rupees, euros or another currency?`, 2);
      }
    }
  }

  // 6. Responsibilities
  let contentOwned = false;
  for (const re of RESP_RES) {
    for (const m of allMatches(re, text)) {
      const q = quoteOf(text, m);
      if (isTaken(q)) continue;
      confirmed("Responsibility", "Who does what", q, q.text, "A responsibility stated in the request.");
      if (CONTENT_WORDS.test(q.text)) contentOwned = true;
    }
  }

  // 7. Constraints
  const constraintPass = (title: string, re: RegExp, detail?: string) => {
    for (const m of allMatches(re, text)) {
      const q = quoteOf(text, m);
      if (!q.text || isTaken(q)) continue;
      confirmed("Constraint", title, q, q.text, detail);
    }
  };
  constraintPass("Technology / platform", TECH);
  constraintPass("Device platform", PLATFORM);
  constraintPass("Language", LANG_RE);
  constraintPass("Colour preference", COLOUR_RE);
  constraintPass("Reference link", /https?:\/\/[^\s)]+/i, "A link supplied by the client.");

  // 8. Vague wording
  const seenTerms = new Set<string>();
  const unclearGroups = new Set<string>();
  for (const v of VAGUE) {
    for (const m of allMatches(v.re, text)) {
      const q = quoteOf(text, m);
      const term = q.text.toLowerCase();
      if (!q.text || isTaken(q) || seenTerms.has(term)) continue;
      seenTerms.add(term);
      unclearGroups.add(v.group);
      add({
        status: "unclear", category: v.category ?? "Wording",
        title: `“${q.text}” (${GROUP_LABEL[v.group] ?? v.group})`, quotes: [q],
        detail: v.why, question: v.q.replace("%t", q.text), priority: v.p, optionKey: v.key,
      });
    }
  }
  // "like Airbnb" style references
  for (const m of allMatches(REFERENCE_RE, text)) {
    const q = quoteOf(text, m);
    if (isTaken(q)) continue;
    unclearGroups.add("reference");
    add({
      status: "unclear", category: "Wording", title: `“${q.text}” (reference)`, quotes: [q],
      detail: "A reference to something existing. It does not say which parts to copy and which to change.",
      question: `You mentioned "${q.text}": which parts (look, features, flow) do you want, and what should be different?`, priority: 1, optionKey: "reference",
    });
  }

  // 9. Decisions the request must settle
  if (typesFound.length === 0) {
    missing("Deliverable", "What exactly is to be delivered", "No deliverable was named.", "What exactly should be delivered (for example a website, an app, a logo)?", 1);
  }
  // deadline
  if (!hasDate && !unclearGroups.has("timeline")) {
    missing("Timeline", "Deadline", "No date or timeframe was given.", "What date do you need this by, and are there milestones before then?", 1, "timeline");
  }
  // budget
  if (!hasBudget && !unclearGroups.has("budget")) {
    missing("Budget", "Budget", "No budget or price was given.", "What is your budget or price range for this work?", 1, "budget");
  }
  // pages
  if (typesFound.some((t) => t === "Website" || t === "Online store") && pagesState === "none") {
    missing("Deliverable", "Number of pages", "The request does not say how many pages or which ones.", "How many pages do you need, and which ones (for example home, about, contact)?", 1, "pages");
  }
  // features
  if (typesFound.some((t) => APPS.includes(t)) && featureCount === 0) {
    missing("Feature", "What it must do (features)", "No features were named.", "What must it be able to do? For example: contact form, login, payments, blog, search.", 1);
  }
  // content and assets
  const needsContent = typesFound.some((t) => !["Chatbot / AI", "API / automation"].includes(t));
  if (needsContent && !contentOwned) {
    missing("Responsibility", "Who provides content and assets", "Nobody was named for text, images, logo or other material.", "Who will provide the text, images, logo and other material, and by when?", 1, "content");
  }
  // type-specific and common specs
  const wanted = new Set(typesFound);
  for (const s of SPECS) {
    if (s.types && !s.types.some((t) => wanted.has(t))) continue;
    if (s.key === "audience" && typesFound.length === 0) continue;
    const m = s.re ? allMatches(s.re, text)[0] : undefined;
    if (m) {
      const q = quoteOf(text, m);
      if (q.text && !isTaken(q)) confirmed(s.category, s.title, q, q.text);
    } else if (!(s.unclearGroup && unclearGroups.has(s.unclearGroup))) {
      missing(s.category, s.title, "The request does not settle this.", s.q, s.p, `spec:${s.key}`);
    }
  }

  // 10. Stated requirements not covered above
  for (const m of allMatches(/\b(?:must|should|needs? to|has to)\s+(?:be|work|support|include|have|use|run|not)\b[^.;!?\n]{0,60}/gi, text)) {
    const q = quoteOf(text, m);
    if (!q.text || isTaken(q)) continue;
    confirmed("Constraint", "Stated requirement", q, q.text, "A requirement stated in the request.");
  }

  // 11. Conflicting wording
  const pair = (a: RegExp, b: RegExp, why: string, question: string, optionKey: string) => {
    const ma = allMatches(a, text)[0];
    const mb = allMatches(b, text)[0];
    if (!ma || !mb) return;
    const qa = quoteOf(text, ma);
    const qb = quoteOf(text, mb);
    add({
      status: "unclear", category: "Decision", title: `Possible conflict: “${qa.text}” and “${qb.text}”`,
      quotes: [qa, qb], detail: why, question, priority: 1, optionKey,
    });
  };
  pair(/\b(?:simple|minimal(?:ist)?|basic)\b/i, /\b(?:enterprise|advanced|full[- ]featured|complex|everything)\b/i,
    "These two pull in opposite directions.", "You asked for something simple and also something advanced. Which matters more, and what can wait?", "conflict-simple");
  pair(/\b(?:cheap|low[- ]cost|affordable|low budget)\b/i, /\b(?:premium|high[- ]end|luxury|top[- ]notch|world[- ]class)\b/i,
    "A low price and a premium result are rarely both possible.", "You mentioned a low price and a premium result. What is the budget, and what is the priority?", "conflict-price");
  if (unclearGroups.has("timeline") && (featureCount >= 4 || (pn && (numOf(pn[1]) ?? 0) >= 8))) {
    const u = items.find((i) => i.status === "unclear" && i.title.includes("(timing)"));
    if (u) {
      add({
        status: "unclear", category: "Decision", title: "Tight timing against a large scope", quotes: [...u.quotes],
        detail: "Urgent timing is asked for, and the request also lists many features or pages.",
        question: "Given the number of features, which ones must be ready first, and which can come later?", priority: 1, optionKey: "conflict-timing",
      });
    }
  }

  const analysis: Analysis = { text, projectType, items, quoteCheck: { checked: 0, passed: 0, dropped: 0 } };
  return verifyQuotes(analysis);
}

/**
 * Integrity check: every quote must be found at its range in the original text.
 * A Confirmed or Unclear item with no valid quote is dropped, not shown.
 */
export function verifyQuotes(a: Analysis): Analysis {
  let checked = 0;
  let passed = 0;
  let dropped = 0;
  const kept: Item[] = [];
  for (const item of a.items) {
    if (item.status === "missing") {
      kept.push(item);
      continue;
    }
    const good = item.quotes.filter((q) => {
      checked++;
      const ok = q.text.length > 0 && a.text.slice(q.start, q.end) === q.text;
      if (ok) passed++;
      return ok;
    });
    if (good.length === 0) {
      dropped++;
      continue;
    }
    kept.push({ ...item, quotes: good });
  }
  return { ...a, items: kept, quoteCheck: { checked, passed, dropped } };
}

export const PRIORITY_LABEL: Record<1 | 2 | 3, string> = {
  1: "Before I can quote",
  2: "Before I start",
  3: "Can wait",
};

export const STATUS_ORDER: Status[] = ["confirmed", "unclear", "missing"];
