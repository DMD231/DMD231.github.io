import { load, type CheerioAPI } from 'cheerio';
import { access, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parts, type Category } from '../src/data/parts';
import { readyDrones } from '../src/data/ready';

type Offer = {
  store: string;
  url: string;
  priceRub: number;
  title?: string;
  image?: string;
  checkedAt: string;
};

type Entry = { updatedAt: string; offers: Offer[] };
type PricesFile = { updatedAt: string | null; parts: Record<string, Entry>; ready: Record<string, Entry> };
type ImagesFile = { updatedAt: string | null; images: Record<string, string>; sources?: Record<string, string> };
type Card = { title: string; url: string; priceRub: number; image?: string };
type MarketItem = {
  id: string;
  imageKey: string;
  filePrefix: string;
  name: string;
  priceRub: number;
  stores: { store: string; url: string }[];
  kind: 'parts' | 'ready';
  category?: Category;
};

const ROOT = process.cwd();
const PRICES_FILE = path.join(ROOT, 'src', 'data', 'live-prices.json');
const IMAGES_FILE = path.join(ROOT, 'src', 'data', 'live-images.json');
const IMAGE_DIR = path.join(ROOT, 'public', 'images', 'live');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SborkaPriceBot/1.0 (+https://dmd231.github.io)';
const TIMEOUT = Number(process.env.PRICE_TIMEOUT_MS || 30000);
const DELAY = Number(process.env.PRICE_DELAY_MS || 900);
const CONCURRENCY = Math.max(1, Number(process.env.PRICE_CONCURRENCY || 2));
const WANT_IMAGES = process.argv.includes('--images');
const NOW = new Date().toISOString();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

async function fileExists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function writeJson(file: string, data: unknown) {
  await writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function decode(buffer: ArrayBuffer, contentType: string): string {
  let charset = '';
  const header = /charset=([^;]+)/i.exec(contentType);
  if (header) charset = header[1].trim().toLowerCase();
  if (!charset) {
    const head = new TextDecoder('windows-1251').decode(buffer.slice(0, 1500));
    const meta = /charset=["']?([\w-]+)/i.exec(head);
    if (meta) charset = meta[1].toLowerCase();
  }
  try {
    return new TextDecoder(charset || 'utf-8').decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

function parseRub(input: string | undefined | null): number | null {
  if (!input) return null;
  const text = input.replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ');
  const match = /(\d[\d\s]*)(?:[.,](\d{2}))?/.exec(text);
  if (!match) return null;
  const digits = match[1].replace(/\s/g, '');
  if (!digits) return null;
  const value = Math.round(Number(digits + (match[2] ? '.' + match[2] : '')));
  return Number.isFinite(value) && value > 0 ? value : null;
}


function absolute(href: string | undefined, base: string): string | undefined {
  if (!href) return undefined;
  try {
    return new URL(href, base).toString();
  } catch {
    return undefined;
  }
}

const robotsCache = new Map<string, string[]>();

function parseRobots(text: string): string[] {
  const rules: string[] = [];
  let active = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const index = line.indexOf(':');
    if (index < 0) continue;
    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    if (key === 'user-agent') active = value === '*' || value.toLowerCase().includes('sborkapricebot');
    else if (active && key === 'disallow' && value) rules.push(value);
  }
  return rules;
}

function ruleMatches(pathname: string, rule: string): boolean {
  const escaped = rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped).test(pathname);
}

async function allowedByRobots(url: string): Promise<boolean> {
  const parsed = new URL(url);
  let rules = robotsCache.get(parsed.origin);
  if (!rules) {
    try {
      const response = await fetch(parsed.origin + '/robots.txt', {
        headers: { 'user-agent': UA },
        signal: AbortSignal.timeout(TIMEOUT),
      });
      rules = response.ok ? parseRobots(await response.text()) : [];
    } catch {
      rules = [];
    }
    robotsCache.set(parsed.origin, rules);
  }
  const pathname = parsed.pathname + parsed.search;
  return !rules.some((rule) => ruleMatches(pathname, rule));
}

let lastFetch = 0;

async function fetchText(url: string, accept = 'text/html,application/xhtml+xml'): Promise<{ html: string; url: string } | null> {
  if (!(await allowedByRobots(url))) {
    console.warn('[robots] skip ' + url);
    return null;
  }
  const wait = Math.max(0, DELAY - (Date.now() - lastFetch));
  if (wait > 0) await sleep(wait + Math.floor(Math.random() * 250));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    lastFetch = Date.now();
    try {
      const response = await fetch(url, {
        headers: {
          'user-agent': UA,
          accept,
          'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!response.ok) {
        console.warn('[http ' + response.status + '] ' + url);
        return null;
      }
      const buffer = await response.arrayBuffer();
      return { html: decode(buffer, response.headers.get('content-type') || ''), url: response.url };
    } catch (error) {
      if (attempt === 0) {
        console.warn('[retry] ' + url + ' ' + String(error));
        await sleep(1200);
        continue;
      }
      console.warn('[fetch] ' + url + ' ' + String(error));
      return null;
    }
  }
  return null;
}

// ---------- Store adapters ----------

type StoreDef = {
  store: string;
  searchUrl: (query: string) => string;
  card: string;
  title: string;
  price: string;
};

const STORES: StoreDef[] = [
  {
    store: 'MyDrone',
    searchUrl: (q) => `https://mydrone.ru/?dispatch=products.search&q=${encodeURIComponent(q)}&search_performed=Y`,
    card: '.ut2-gl__item',
    title: '.ut2-gl__name a',
    price: '.ty-price-num',
  },
  {
    store: 'iDrone',
    searchUrl: (q) => `https://idrone.ru/?dispatch=products.search&q=${encodeURIComponent(q)}&search_performed=Y`,
    card: '.ut2-gl__item',
    title: '.ut2-gl__name a',
    price: '.ty-price-num',
  },
];

const CYRILLIC = /[\u0400-\u04ff]/;

const GENERIC = new Set([
  'fpv', 'freestyle', 'racer', 'racing', 'drone', 'quadcopter', 'quad',
  'frame', 'motor', 'motors', 'stack', 'esc', 'camera', 'cam', 'vtx', 'rx',
  'battery', 'batteries', 'props', 'propeller', 'propellers', 'antenna',
  'gps', 'radio', 'goggles', 'kit', 'version', 'longrange', 'range',
  'long', 'new', 'set', 'combo', 'pnp', 'bnf', 'rtf',
]);


const BRANDS = [
  'GEPRC', 'Foxeer', 'RadioMaster', 'RCinPower', 'Happymodel', 'Gemfan', 'HQProp',
  'BrotherHobby', 'RUSHFPV', 'DJI', 'Walksnail', 'Skyzone', 'Eachine', 'GNB',
  'TBS', 'iFlight', 'BetaFPV', 'T-Motor', 'HGLRC', 'Caddx', 'RunCam', 'FrSky',
  'SpeedyBee', 'Matek', 'Holybro', 'Flywoo', 'Auline', 'CNHL', 'Ovonic', 'Tattu',
];

/** Готовый дрон или BNF-набор не должен подменять деталь. */
const DRONE_TITLE = /^\s*(?:\u043a\u0432\u0430\u0434\u0440\u043e\u043a\u043e\u043f\u0442\u0435\u0440|\u0434\u0440\u043e\u043d)(?![\u0430-\u044f\u0451a-z])|\bbnf\b|\brtf\b|\bpnp\b/i;
function cleanText(value: string | undefined | null): string {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function srcsetUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const parts = value
    .split(',')
    .map((entry) => entry.trim().split(/\s+/)[0])
    .filter(Boolean);
  return parts[parts.length - 1];
}

function cardImage(card: ReturnType<CheerioAPI>): string | undefined {
  const img = card.find('img').first();
  if (!img.length) return undefined;
  const candidates = [
    img.attr('data-src'),
    img.attr('data-original'),
    img.attr('data-lazy'),
    srcsetUrl(img.attr('data-srcset')),
    srcsetUrl(img.attr('srcset')),
    img.attr('src'),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (/lazy|placeholder|no[-_]?image|blank|spacer|data:image/i.test(candidate)) continue;
    return candidate;
  }
  return candidates.find(Boolean);
}

function parseCards(html: string, pageUrl: string, def: StoreDef): Card[] {
  const $ = load(html);
  const cards: Card[] = [];
  const seen = new Set<string>();

  $(def.card).each((_, element) => {
    const card = $(element) as ReturnType<CheerioAPI>;
    const titleEl = card.find(def.title).first();
    const title = cleanText(titleEl.attr('title') || titleEl.text());
    if (!title) return;

    const href =
      titleEl.attr('href') ||
      titleEl.find('a[href]').first().attr('href') ||
      card.find('a[href]').first().attr('href');
    const url = absolute(href, pageUrl);
    if (!url || seen.has(url)) return;

    const micro = card.find('[itemprop="price"]').first();
    const priceRub =
      parseRub(micro.attr('content')) ??
      parseRub(cleanText(micro.text())) ??
      parseRub(cleanText(card.find(def.price).first().text()));
    if (!priceRub) return;

    const image = absolute(cardImage(card), pageUrl);
    seen.add(url);
    cards.push({ title, url, priceRub, image });
  });

  return cards;
}

function rawTokens(name: string): string[] {
  return name
    .replace(/[\u00ab\u00bb"'`]/g, ' ')
    .split(/[\s,+/()]+/)
    .map((token) => token.replace(/^[.\-]+|[.\-]+$/g, ''))
    .filter(Boolean);
}

function latinTokens(name: string, keepSingleDigits = false): string[] {
  const result: string[] = [];
  for (const token of rawTokens(name)) {
    if (!/[a-z0-9]/i.test(token) || CYRILLIC.test(token)) continue;
    if (token.length < 2 && !(keepSingleDigits && /^\d$/.test(token))) continue;
    if (GENERIC.has(token.toLowerCase())) continue;
    result.push(token);
  }
  return result;
}

function queryCandidates(tokens: string[]): string[] {
  if (tokens.length === 0) return [];
  const queries = [tokens.slice(0, 6).join(' ')];
  if (tokens.length > 1) queries.push(tokens[0]);
  const longestDigit = [...tokens]
    .filter((token) => /\d/.test(token))
    .sort((a, b) => b.length - a.length)[0];
  if (longestDigit) queries.push(longestDigit);
  return [...new Set(queries.filter(Boolean))];
}

function compactToken(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function matchQuality(title: string, tokens: string[]): number {
  const haystack = compactToken(title);
  const titleTokens = new Set(rawTokens(title).map(compactToken).filter(Boolean));
  let total = 0;
  let hits = 0;
  for (const token of tokens) {
    const compact = compactToken(token);
    const required = /\d/.test(token) || /^(?:mk[ivx]+|v\d+|o\d+)$/i.test(token);
    if (compact.length < 2 && !required) continue;
    if (!compact) continue;
    const weight = required ? 2 : 1;
    total += weight;
    if (required) {
      // Model/version tokens must match a whole token: MK5 must not match MK5X.
      if (!titleTokens.has(compact)) return 0;
      hits += weight;
    } else if (haystack.includes(compact)) {
      hits += weight;
    }
  }
  return total === 0 ? 0 : hits / total;
}

function plausiblePrice(price: number, base: number, kind: 'parts' | 'ready'): boolean {
  const [low, high] = kind === 'ready' ? [0.4, 2.2] : [0.3, 3];
  return price >= base * low && price <= base * high;
}

const CATEGORY_HINT: Record<Category, RegExp> = {
  frame: /\u0440\u0430\u043c|frame|carbon|\u043a\u0430\u0440\u0431\u043e\u043d/i,
  motor: /\u043c\u043e\u0442\u043e\u0440|motor/i,
  stack: /\u0441\u0442\u0435\u043a|stack|aio|\u043f\u043e\u043b\u0435\u0442\u043d|\u043a\u043e\u043d\u0442\u0440\u043e\u043b\u043b\u0435\u0440|\bfc\b/i,
  fc: /\u043f\u043e\u043b\u0435\u0442\u043d|\u043a\u043e\u043d\u0442\u0440\u043e\u043b\u043b\u0435\u0440|flight controller|\bfc\b|\bf4\b|\bf7\b|\bh7\b/i,
  esc: /esc|\u0440\u0435\u0433\u0443\u043b\u044f\u0442\u043e\u0440/i,
  props: /\u043f\u0440\u043e\u043f|prop|propeller|\bprop\b/i,
  camera: /\u043a\u0430\u043c\u0435\u0440|camera|air unit|\bo[34]\b|walksnail|avatar|caddx|vista/i,
  vtx: /vtx|\u0432\u0438\u0434\u0435\u043e\u043f\u0435\u0440\u0435\u0434\u0430\u0442|\u043f\u0435\u0440\u0435\u0434\u0430\u0442\u0447\u0438\u043a/i,
  rx: /\u043f\u0440\u0438\u0435\u043c\u043d\u0438\u043a|receiver|\brx\b|elrs/i,
  battery: /\u0430\u043a\u043a\u0443\u043c\u0443\u043b\u044f\u0442\u043e\u0440|\u0431\u0430\u0442\u0430\u0440\u0435|battery|lipo|li-ion|lihv/i,
  gps: /\bgps\b|\u043d\u0430\u0432\u0438\u0433\u0430\u0446/i,
  radio: /\u043f\u0443\u043b\u044c\u0442|\u0430\u043f\u043f\u0430\u0440\u0430\u0442\u0443\u0440|\bradio\b|transmitter/i,
  goggles: /\u043e\u0447\u043a\u0438|\u0448\u043b\u0435\u043c|goggles|\bglasses\b/i,
  antenna: /\u0430\u043d\u0442\u0435\u043d\u043d|antenna/i,
};
// ---------- Search and matching ----------

async function searchStore(def: StoreDef, queries: string[]): Promise<Card[]> {
  const cards: Card[] = [];
  const seen = new Set<string>();
  for (const query of queries) {
    const page = await fetchText(def.searchUrl(query));
    if (!page) continue;
    for (const card of parseCards(page.html, page.url, def)) {
      if (seen.has(card.url)) continue;
      seen.add(card.url);
      cards.push(card);
    }
    if (cards.length >= 40) break;
  }
  return cards;
}

type ItemResult = {
  item: MarketItem;
  offers: Offer[];
  image?: string;
  imagePage?: string;
};

async function processItem(item: MarketItem): Promise<ItemResult> {
  const tokens = latinTokens(item.name, item.kind === 'ready');
  const queries = queryCandidates(tokens);
  if (queries.length === 0) return { item, offers: [] };

  const wantsKit = /(?:^|\D)4\s*(?:\u0448\u0442|pcs|pieces)(?![\u0430-\u044f\u0451a-z])/i.test(item.name);
  const itemCompact = compactToken(item.name);
  const brands = BRANDS.filter((brand) => itemCompact.includes(compactToken(brand)));
  const requiredUpper = [...new Set(
    rawTokens(item.name)
      .filter((token) => token.length >= 2 && /^[A-Z0-9-]+$/.test(token) && /[A-Z]/.test(token))
      .map(compactToken)
      .filter((token) => token && !GENERIC.has(token))
  )];
  const wants4in1 = /4[\s-]*[вv][\s-]*1|4[\s-]*in[\s-]*1/i.test(item.name);
  const wants5in1 = /5[\s-]*[вv][\s-]*1|5[\s-]*in[\s-]*1/i.test(item.name);
  const wantsModule = /модуль/i.test(item.name);
  const wantsFlyMore = /fly more/i.test(item.name);
  const matches: { card: Card; score: number; store: string }[] = [];

  for (const def of STORES) {
    const cards = await searchStore(def, queries);
    for (const card of cards) {
      const score = matchQuality(card.title, tokens);
      if (score < 0.62) continue;
      if (item.kind === 'parts' && DRONE_TITLE.test(card.title)) continue;
      if (brands.some((brand) => !compactToken(card.title).includes(compactToken(brand)))) continue;
      if (requiredUpper.some((token) => !compactToken(card.title).includes(token))) continue;
      if (wants4in1 && !/4[\s-]*[вv][\s-]*1|4[\s-]*in[\s-]*1|4in1/i.test(card.title)) continue;
      if (wants5in1 && !/5[\s-]*[вv][\s-]*1|5[\s-]*in[\s-]*1|5in1/i.test(card.title)) continue;
      if (item.category === 'radio' && !wantsModule && /модуль/i.test(card.title)) continue;
      if (wantsFlyMore && /один аккумулятор|1 аккумулятор/i.test(card.title)) continue;
      if (!plausiblePrice(card.priceRub, item.priceRub, item.kind)) continue;
      if (wantsKit && !/(?:4\s*(?:\u0448\u0442|pcs|pieces)|\u043a\u043e\u043c\u043f\u043b\u0435\u043a\u0442|\u043d\u0430\u0431\u043e\u0440|set of 4|4\s*[x\u0445])/i.test(card.title)) continue;
      if (item.category && !CATEGORY_HINT[item.category].test(card.title)) continue;
      matches.push({ card, score, store: def.store });
    }
  }

  const bestByStore = new Map<string, { card: Card; score: number }>();
  for (const match of matches) {
    const previous = bestByStore.get(match.store);
    if (
      !previous ||
      match.score > previous.score ||
      (match.score === previous.score && match.card.priceRub < previous.card.priceRub)
    ) {
      bestByStore.set(match.store, { card: match.card, score: match.score });
    }
  }

  const offers: Offer[] = [...bestByStore.entries()]
    .map(([store, { card }]) => ({
      store,
      url: card.url,
      priceRub: card.priceRub,
      title: card.title,
      image: card.image,
      checkedAt: NOW,
    }))
    .sort((a, b) => a.priceRub - b.priceRub);

  const imageMatch = [...matches].sort((a, b) => b.score - a.score || a.card.priceRub - b.card.priceRub)[0];

  return {
    item,
    offers,
    image: imageMatch?.card.image,
    imagePage: imageMatch?.card.url,
  };
}

// ---------- Images ----------

const IMAGE_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

async function downloadImage(item: MarketItem, url: string, referer: string): Promise<string | null> {
  if (!url) return null;
  if (!(await allowedByRobots(url))) {
    console.warn('[robots] skip image ' + url);
    return null;
  }
  try {
    const response = await fetch(url, {
      headers: {
        'user-agent': UA,
        accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
        referer,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!response.ok) {
      console.warn('[image ' + response.status + '] ' + url);
      return null;
    }
    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = IMAGE_EXT[contentType];
    if (!ext) {
      console.warn('[image type ' + contentType + '] ' + url);
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1024 || buffer.length > 3_000_000) {
      console.warn('[image size ' + buffer.length + '] ' + url);
      return null;
    }
    await mkdir(IMAGE_DIR, { recursive: true });
    const base = path.join(IMAGE_DIR, item.id);
    const file = base + ext;
    await writeFile(file, buffer);
    for (const other of ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']) {
      if (other === ext) continue;
      try {
        await unlink(base + other);
      } catch {
        // file does not exist
      }
    }
    return '/images/live/' + path.basename(file);
  } catch (error) {
    console.warn('[image] ' + url + ' ' + String(error));
    return null;
  }
}

// ---------- Runner ----------

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function main() {
  const priceFile = await loadJson<PricesFile>(PRICES_FILE, { updatedAt: null, parts: {}, ready: {} });
  const imageFile = await loadJson<ImagesFile>(IMAGES_FILE, { updatedAt: null, images: {} });
  // Rebuild offers from scratch: stale or wrong matches must not survive a run.
  priceFile.parts = {};
  priceFile.ready = {};
  const forceImages = process.argv.includes('--force-images');

  const items: MarketItem[] = [
    ...parts.map((part) => ({
      id: part.id,
      imageKey: part.id,
      filePrefix: part.id,
      name: part.name,
      priceRub: part.priceRub,
      stores: part.stores,
      kind: 'parts' as const,
      category: part.category,
    })),
    ...readyDrones.map((drone) => ({
      id: drone.id,
      imageKey: drone.id,
      filePrefix: drone.id,
      name: drone.name,
      priceRub: drone.priceRub,
      stores: drone.stores,
      kind: 'ready' as const,
    })),
  ];

  console.log(
    'Parsing ' + items.length + ' items across ' + STORES.length + ' stores' +
    (WANT_IMAGES ? ' (with images)' : '') + '...'
  );

  let found = 0;
  let offersCount = 0;
  let downloaded = 0;

  const results = await mapLimit(items, CONCURRENCY, async (item, index) => {
    console.log('[' + (index + 1) + '/' + items.length + '] ' + item.kind + ' ' + item.id + ': ' + item.name);
    const result = await processItem(item);
    if (result.offers.length > 0) found += 1;
    offersCount += result.offers.length;
    console.log(
      '    -> ' + item.id + ': ' + (result.offers.length > 0
        ? result.offers.map((offer) => offer.store + ' ' + offer.priceRub).join(', ')
        : 'no offers')
    );

    if (WANT_IMAGES) {
      if (!result.image) {
        delete imageFile.images[item.id];
        if (imageFile.sources) delete imageFile.sources[item.id];
      } else {
        const existing = imageFile.images[item.id];
        const existingFile = existing ? await fileExists(path.join(ROOT, 'public', existing)) : false;
        const sameSource = imageFile.sources?.[item.id] === result.image;
        if (forceImages || !existingFile || !sameSource) {
          const saved = await downloadImage(item, result.image, result.imagePage || item.stores[0]?.url || '');
          if (saved) {
            imageFile.images[item.id] = saved;
            imageFile.sources ??= {};
            imageFile.sources[item.id] = result.image;
            downloaded += 1;
            console.log('    img ' + saved);
          } else if (!existing || !sameSource) {
            delete imageFile.images[item.id];
            if (imageFile.sources) delete imageFile.sources[item.id];
          }
        }
      }
    }

    return result;
  });

  for (const { item, offers } of results) {
    if (offers.length === 0) continue;
    const entry: Entry = { updatedAt: NOW, offers };
    if (item.kind === 'parts') priceFile.parts[item.id] = entry;
    else priceFile.ready[item.id] = entry;
  }

  priceFile.updatedAt = NOW;
  if (WANT_IMAGES && Object.keys(imageFile.images).length > 0) {
    imageFile.updatedAt = NOW;
    try {
      await mkdir(IMAGE_DIR, { recursive: true });
      const used = new Set(Object.values(imageFile.images).map((value) => path.basename(value)));
      for (const file of await readdir(IMAGE_DIR)) {
        if (!used.has(file)) {
          try {
            await unlink(path.join(IMAGE_DIR, file));
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // directory does not exist yet
    }
  }

  await writeJson(PRICES_FILE, priceFile);
  await writeJson(IMAGES_FILE, imageFile);

  console.log('');
  console.log('Done: ' + found + '/' + items.length + ' items with offers, ' + offersCount + ' offers total.');
  if (WANT_IMAGES) console.log('Images downloaded: ' + downloaded + ', total cached: ' + Object.keys(imageFile.images).length + '.');
  console.log('Prices: ' + PRICES_FILE);
  if (WANT_IMAGES) console.log('Images: ' + IMAGE_DIR);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
