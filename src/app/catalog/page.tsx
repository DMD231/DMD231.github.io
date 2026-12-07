'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { parts, categoryLabels, Category } from '@/data/parts';
import { partPriceInfo, formatRub, marketUpdatedAt, storesLabel } from '@/data/live';
import { PartThumb } from '@/components/ui';
import { BuyButton, LiveStamp, SavingsBadge } from '@/components/market';

type SortMode = 'default' | 'cheap' | 'rating';

const sortOptions: { value: SortMode; label: string }[] = [
  { value: 'default', label: 'По умолчанию' },
  { value: 'cheap', label: 'Купить дешевле' },
  { value: 'rating', label: 'По рейтингу' },
];

export default function CatalogPage() {
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortMode>('default');

  const list = useMemo(() => {
    const filtered = parts.filter(
      (p) => (cat === 'all' || p.category === cat) && (q === '' || p.name.toLowerCase().includes(q.toLowerCase())),
    );
    if (sort === 'cheap') return [...filtered].sort((a, b) => partPriceInfo(a).price - partPriceInfo(b).price);
    if (sort === 'rating') return [...filtered].sort((a, b) => b.rating - a.rating);
    return filtered;
  }, [cat, q, sort]);

  return (
    <main className="container-x py-10">
      <p className="eyebrow">Каталог - {parts.length} позиций - цены магазинов РФ</p>
      <h1 className="h-display mt-2 text-[28px] sm:text-[34px] md:text-[48px]">Детали с характеристиками и отзывами</h1>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <LiveStamp updatedAt={marketUpdatedAt()} />
        <span className="spec-mono text-[11px] text-[#676c76]">наличие и цену уточняй в магазине</span>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-[240px_1fr]">
        <aside className="h-fit md:sticky md:top-[76px]">
          <div className="card p-4">
            <p className="eyebrow">Поиск</p>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ELRS, H743, 5 дюймов..."
              className="mt-2 w-full rounded-lg border border-[#e4e2dd] bg-[#f6f6f4] px-3 py-2.5 text-[14px] outline-none focus:border-[#131416]"
            />

            <p className="eyebrow mt-5">Сортировка</p>
            <div className="mt-2 space-y-1">
              {sortOptions.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setSort(option.value)}
                  className={`flex w-full items-center justify-between rounded-lg border border-[#e4e2dd] px-3 py-2 text-[14px] ${
                    sort === option.value
                      ? option.value === 'cheap'
                        ? '!border-[#ff4d00] bg-[#ff4d00] font-semibold text-white'
                        : '!border-[#131416] bg-[#131416] font-semibold text-white'
                      : 'bg-white hover:bg-[#ecebe7]'
                  }`}
                >
                  {option.label}
                  {option.value === 'cheap' && <span className="font-mono text-[12px]">↓</span>}
                </button>
              ))}
            </div>

            <p className="eyebrow mt-5">Категория</p>
            <div className="mt-2 flex flex-wrap gap-1.5 md:grid md:gap-0 md:space-y-1">
              <button onClick={() => setCat('all')} className={`flex items-center gap-2 rounded-full border border-[#e4e2dd] px-3 py-1.5 text-[13px] md:w-full md:items-center md:justify-between md:rounded-lg md:px-3 md:py-2 md:text-[14px] ${cat === 'all' ? '!border-[#131416] bg-[#131416] font-semibold text-white' : 'bg-white hover:bg-[#ecebe7]'}`}>
                Все <span className="spec-mono text-[12px] opacity-60">{parts.length}</span>
              </button>
              {(Object.keys(categoryLabels) as Category[]).map((c) => {
                const n = parts.filter((p) => p.category === c).length;
                return (
                  <button key={c} onClick={() => setCat(c)} className={`flex items-center gap-2 rounded-full border border-[#e4e2dd] px-3 py-1.5 text-[13px] md:w-full md:items-center md:justify-between md:rounded-lg md:px-3 md:py-2 md:text-[14px] ${cat === c ? '!border-[#131416] bg-[#131416] font-semibold text-white' : 'bg-white hover:bg-[#ecebe7]'}`}>
                    {categoryLabels[c]} <span className="spec-mono text-[12px] opacity-60">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="spec-mono text-[12px] uppercase tracking-[0.12em] text-[#676c76]">Найдено: {list.length}</p>
            {sort === 'cheap' && <span className="chip bg-[#fff0e8] text-[#b23400]">сначала дешёвые</span>}
          </div>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {list.map((p) => {
              const info = partPriceInfo(p);
              return (
                <article key={p.id} className="card card-hover group flex flex-col overflow-hidden">
                  <Link href={`/catalog/${p.id}`}>
                    <PartThumb id={p.id} category={p.category} label={categoryLabels[p.category]} src={p.image} />
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/catalog/${p.id}`} className="text-[16px] font-bold leading-snug tracking-tight hover:text-[#ff4d00]">{p.name}</Link>
                    </div>
                    <p className="spec-mono mt-2 text-[11px] uppercase tracking-[0.1em] text-[#676c76]">★ {p.rating} - {p.reviews} отзывов</p>
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <p className="font-mono text-[19px] font-bold tracking-tight">{formatRub(info.price)}</p>
                      {info.live && info.price < info.basePrice && (
                        <p className="font-mono text-[13px] text-[#676c76] line-through">{formatRub(info.basePrice)}</p>
                      )}
                      <SavingsBadge savings={info.savings} />
                    </div>
                    <p className="spec-mono mt-1 text-[10px] uppercase tracking-[0.1em] text-[#676c76]">
                      {info.live ? 'цена магазина' : 'ориентир по РФ'}
                      {info.offers.length > 1 ? ' - ' + storesLabel(info.offers.length) : ''}
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#e4e2dd] bg-[#e4e2dd]">
                      {Object.entries(p.specs).slice(0, 4).map(([k, v]) => (
                        <div key={k} className="bg-white px-3 py-2">
                          <dt className="spec-mono text-[10px] uppercase tracking-[0.1em] text-[#676c76]">{k}</dt>
                          <dd className="mt-0.5 text-[13px] font-semibold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 border-l-2 border-[#ff4d00] pl-3 text-[13px] leading-relaxed text-[#676c76]">{p.reviewSnippet}</p>
                    <div className="mt-auto flex flex-wrap gap-2 border-t border-[#e4e2dd] pt-4">
                      {p.officialUrl && (
                        <a href={p.officialUrl} target="_blank" className="rounded-md border border-[#e3e1da] px-3 py-1.5 text-[13px] font-semibold hover:border-[#141412]">
                          Производитель
                        </a>
                      )}
                      <BuyButton offer={info.best} compact className="rounded-md bg-[#ff4d00] px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-[#d63f00]" />
                      {info.offers.length > 1 && (
                        <Link href={`/catalog/${p.id}`} className="rounded-md border border-[#e3e1da] px-3 py-1.5 text-[13px] font-semibold hover:border-[#141412]">
                          Ещё {info.offers.length - 1}
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {list.length === 0 && (
            <p className="mt-6 rounded-2xl border border-dashed border-[#e3e1da] p-6 text-[14px] text-[#676c76]">
              Ничего не найдено. Сбрось категорию или измени запрос.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}