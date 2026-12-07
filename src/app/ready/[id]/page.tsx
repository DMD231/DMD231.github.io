import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readyDrones } from '@/data/ready';
import { parts, categoryLabels, Part } from '@/data/parts';
import { resolveImage, resolveReadyImage } from '@/data/images';
import { partPriceInfo, readyPriceInfo, formatRub, storesLabel } from '@/data/live';
import { BuyButton, LiveStamp, OfferList, SavingsBadge } from '@/components/market';

export function generateStaticParams() {
  return readyDrones.map((d) => ({ id: d.id }));
}

export default async function ReadyCard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = readyDrones.find((x) => x.id === id);
  if (!d) notFound();
  const info = readyPriceInfo(d);
  const photo = resolveReadyImage(d);
  const others = readyDrones.filter((x) => x.id !== d.id && x.kind === d.kind).slice(0, 3);
  const spare = (d.parts ?? [])
    .map((partId) => parts.find((p) => p.id === partId))
    .filter((p): p is Part => Boolean(p));
  const spareTotal = spare.reduce((sum, p) => sum + partPriceInfo(p).price, 0);
  const spareBase = spare.reduce((sum, p) => sum + p.priceRub, 0);
  const spareSavings = Math.max(0, spareBase - spareTotal);

  return (
    <main className="container-x py-10">
      <nav className="spec-mono text-[12px] uppercase tracking-[0.1em] text-[#6f6e69]">
        <Link href="/" className="hover:underline">Главная</Link> / <Link href="/ready" className="hover:underline">Готовые дроны</Link> / {d.kind}
      </nav>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <div className="img-frame aspect-[16/10]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.src} alt={d.name} className="h-full w-full object-cover" />
          </div>
          <p className="spec-mono mt-2 text-[11px] uppercase tracking-[0.12em] text-[#6f6e69]">{photo.live ? 'Фото: магазин, обновляется парсером' : 'Фото: официальный сайт производителя'}</p>
        </div>

        <div className="card h-fit p-6 lg:sticky lg:top-[76px]">
          <span className={'chip text-white ' + (d.kind === 'RTF' ? 'bg-[#ff4d00]' : 'bg-[#141412]')}>
            {d.kind === 'RTF' ? 'RTF - всё включено' : 'BNF - нужен пульт и очки'}
          </span>
          <h1 className="h-display mt-3 text-[26px] md:text-[30px]">{d.name}</h1>
          <p className="mt-2 text-[14px] text-[#6f6e69]">{d.purpose}</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <p className="font-mono text-[32px] font-bold tracking-tight">{formatRub(info.price)}</p>
            {info.live && info.price < info.basePrice && <p className="font-mono text-[15px] text-[#6f6e69] line-through">{formatRub(info.basePrice)}</p>}
            <SavingsBadge savings={info.savings} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <LiveStamp updatedAt={info.live ? info.updatedAt : null} />
            {info.offers.length > 0 && <span className="spec-mono text-[11px] text-[#6f6e69]">{storesLabel(info.offers.length)}</span>}
          </div>
          <div className="mt-4 space-y-2">
            <a href={d.officialUrl} target="_blank" className="btn-ghost w-full">Страница производителя</a>
            <BuyButton offer={info.best} className="btn-primary w-full" />
            <a href="#parts" className="btn-ghost w-full">Детали и магазины</a>
            <OfferList offers={info.offers} updatedAt={info.updatedAt} className="pt-1" />
          </div>
          <p className="mt-5 border-l-2 border-[#ff4d00] pl-3 text-[14px] text-[#6f6e69]">{d.note}</p>
        </div>
      </div>

      {(d.quotes ?? []).length > 0 && (
        <section className="mt-10">
          <h2 className="h-display text-[22px]">Отзывы и обзоры</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {(d.quotes ?? []).map((q, i) => (
              <blockquote key={i} className="card p-5">
                <p className="text-[15px] leading-relaxed">«{q.text}»</p>
                <cite className="spec-mono mt-3 block text-[11px] uppercase not-italic tracking-[0.1em] text-[#6f6e69]">- {q.source}</cite>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      <section className="card mt-6 h-fit p-6">
        <p className="eyebrow eyebrow-dot">Характеристики</p>
        <dl className="mt-4 grid gap-x-8 md:grid-cols-2">
          {Object.entries(d.specs).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[118px_1fr] gap-3 border-b border-[#e3e1da] py-2.5 text-[14px] sm:grid-cols-[160px_1fr]">
              <dt className="text-[#6f6e69]">{k}</dt>
              <dd className="font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="parts" className="mt-10 scroll-mt-24">
        <div className="flex flex-wrap items-end gap-4">
          <div className="max-w-2xl">
            <p className="eyebrow eyebrow-dot">Запчасти и расходники</p>
            <h2 className="h-display mt-3 text-[24px] md:text-[30px]">{spare.length > 0 ? 'Магазины с деталями для ' : 'Где искать детали для '}{d.name}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#6f6e69]">
              {spare.length > 0 ? 'Совместимые детали из каталога: цены, наличие и кнопки магазинов. Расходники (пропы, рамы, аккумуляторы) проверяй перед заказом.' : 'Оригинальные запчасти и расходники: официальные магазины и маркетплейсы. Наличие проверяй перед заказом.'}
            </p>
          </div>
          <a href="/stores" className="ml-auto text-[14px] font-bold underline decoration-[#ff4d00] decoration-2 underline-offset-4">Все магазины РФ</a>
        </div>

        {spare.length > 0 ? (
          <>
            <div className="card mt-5 overflow-hidden">
              {spare.map((p) => {
                const pi = partPriceInfo(p);
                const img = resolveImage(p);
                return (
                  <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-[#e3e1da] p-4 last:border-0 sm:flex-nowrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.src} alt={p.name} loading="lazy" style={{ objectPosition: img.pos }} className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <Link href={'/catalog/' + p.id} className="block text-[14px] font-bold hover:text-[#ff4d00]">{p.name}</Link>
                      <p className="spec-mono mt-0.5 text-[10px] uppercase tracking-[0.1em] text-[#6f6e69]">{categoryLabels[p.category]} - {storesLabel(pi.offers.length)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[16px] font-bold">{formatRub(pi.price)}</p>
                      {pi.live && pi.price < pi.basePrice && <p className="font-mono text-[11px] text-[#6f6e69] line-through">{formatRub(pi.basePrice)}</p>}
                    </div>
                    <BuyButton offer={pi.best} compact className="rounded-md bg-[#ff4d00] px-3 py-2 text-[12px] font-bold text-white hover:bg-[#d63f00]" />
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e3e1da] bg-white p-4">
              <p className="text-[14px]"><b>Комплект совместимых деталей:</b> от {formatRub(spareTotal)}</p>
              {spareSavings > 0 && <span className="chip bg-[#e9f7ef] text-[#1b7a36]">экономия {formatRub(spareSavings)}</span>}
              <span className="spec-mono text-[11px] text-[#6f6e69]">по лучшим ценам магазинов</span>
            </div>
          </>
        ) : (
          <div className="card mt-5 p-5">
            <p className="text-[14px] font-bold">Оригинальные детали продаются комплектами</p>
            <p className="mt-2 text-[14px] leading-relaxed text-[#6f6e69]">{d.partsNote ?? 'Смотри расходники и аксессуары в магазинах ниже.'}</p>
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {d.stores.map((s) => (
            <a key={s.store} href={s.url} target="_blank" className="flex items-center justify-between rounded-xl border border-[#e3e1da] bg-white px-4 py-3 hover:border-[#141412]">
              <span className="text-[14px] font-bold">{s.store}</span>
              <span className="spec-mono text-[11px] uppercase tracking-[0.1em] text-[#6f6e69]">магазин деталей</span>
            </a>
          ))}
        </div>
      </section>

      {others.length > 0 && (
        <section className="mt-10">
          <h2 className="h-display text-[22px]">Другие {d.kind}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {others.map((o) => (
              <Link key={o.id} href={'/ready/' + o.id} className="card card-hover overflow-hidden">
                <div className="aspect-[16/10] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveReadyImage(o).src} alt={o.name} loading="lazy" className="h-full w-full object-cover" />
                </div>
                <div className="p-4">
                  <p className="truncate text-[14px] font-bold">{o.name}</p>
                  <p className="mt-1 font-mono text-[15px] font-bold">{formatRub(readyPriceInfo(o).price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}