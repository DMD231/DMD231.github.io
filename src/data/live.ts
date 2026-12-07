import priceData from './live-prices.json';
import imageData from './live-images.json';
import type { Part } from './parts';
import type { ReadyDrone } from './ready';

/** Предложение магазина, обновлённое парсером `npm run parse`. */
export type LiveOffer = {
  store: string;
  url: string;
  priceRub: number;
  title?: string;
  image?: string;
  checkedAt?: string;
};

export type LiveEntry = {
  updatedAt: string;
  offers: LiveOffer[];
};

type PricesFile = {
  updatedAt: string | null;
  parts: Record<string, LiveEntry>;
  ready: Record<string, LiveEntry>;
};

type ImagesFile = {
  updatedAt: string | null;
  images: Record<string, string>;
};

const prices = priceData as PricesFile;
const images = imageData as ImagesFile;

export type PriceInfo = {
  /** Актуальная цена: лучшая живая или базовая из parts.ts */
  price: number;
  /** Цена-ориентир из ручной базы */
  basePrice: number;
  /** Есть ли живое предложение от парсера */
  live: boolean;
  /** Экономия относительно базовой цены */
  savings: number;
  updatedAt: string | null;
  offers: LiveOffer[];
  best?: LiveOffer;
};

function normalizeOffers(offers: LiveOffer[]): LiveOffer[] {
  const byStore = new Map<string, LiveOffer>();
  for (const offer of offers) {
    if (!Number.isFinite(offer.priceRub) || offer.priceRub <= 0) continue;
    const prev = byStore.get(offer.store);
    if (!prev || offer.priceRub < prev.priceRub) byStore.set(offer.store, offer);
  }
  return [...byStore.values()].sort((a, b) => a.priceRub - b.priceRub);
}

function fallbackOffers(stores: { store: string; url: string }[], priceRub: number): LiveOffer[] {
  return normalizeOffers(stores.map((s) => ({ ...s, priceRub })));
}

function buildInfo(
  entry: LiveEntry | undefined,
  basePrice: number,
  fallback: { store: string; url: string }[],
): PriceInfo {
  const live = Boolean(entry?.offers?.length);
  const offers = live ? normalizeOffers(entry!.offers) : fallbackOffers(fallback, basePrice);
  const price = offers[0]?.priceRub ?? basePrice;
  return {
    price,
    basePrice,
    live,
    savings: Math.max(0, basePrice - price),
    updatedAt: entry?.updatedAt ?? null,
    offers,
    best: offers[0],
  };
}

export function partPriceInfo(part: Part): PriceInfo {
  return buildInfo(prices.parts?.[part.id], part.priceRub, part.stores);
}

export function readyPriceInfo(drone: ReadyDrone): PriceInfo {
  return buildInfo(prices.ready?.[drone.id], drone.priceRub, drone.stores);
}

export function partPrice(part: Part): number {
  return partPriceInfo(part).price;
}

export function readyPrice(drone: ReadyDrone): number {
  return readyPriceInfo(drone).price;
}

export function livePartEntry(id: string): LiveEntry | undefined {
  return prices.parts?.[id];
}

/** Фото, скачанное парсером. Приоритетнее официального снимка. */
export function getLiveImage(id: string): string | undefined {
  return images.images?.[id];
}

export function pricesUpdatedAt(): string | null {
  return prices.updatedAt;
}

export function imagesUpdatedAt(): string | null {
  return images.updatedAt;
}

export function marketUpdatedAt(): string | null {
  return prices.updatedAt ?? images.updatedAt;
}

export function formatRub(value: number): string {
  return `${Math.round(value).toLocaleString('ru-RU')} ₽`;
}

/** Дата без Intl: сервер и клиент дают одинаковую строку. */
export function formatUpdatedAt(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${date.getUTCFullYear()}`;
}
/** Склонение: 1 магазин, 2 магазина, 5 магазинов. */
export function storesLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} магазин`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} магазина`;
  return `${count} магазинов`;
}
