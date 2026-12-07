import type { ReactNode } from 'react';
import { formatRub, formatUpdatedAt, type LiveOffer } from '@/data/live';

export function BuyButton({ offer, className = 'btn-primary', children, compact = false }: { offer?: LiveOffer; className?: string; children?: ReactNode; compact?: boolean }) {
  if (!offer) return null;
  return (
    <a href={offer.url} target="_blank" rel="nofollow noopener" className={className}>
      {children ?? (compact ? (offer.checkedAt ? 'Купить - ' : 'В магазин - ') + formatRub(offer.priceRub) : (offer.checkedAt ? 'Купить дешевле - ' : 'В магазин - ') + offer.store + ' - ' + formatRub(offer.priceRub))}
    </a>
  );
}
export function OfferList({ offers, updatedAt, className = '' }: { offers: LiveOffer[]; updatedAt?: string | null; className?: string }) {
  if (offers.length === 0) return null;
  return (
    <div className={'space-y-2 ' + className}>
      {offers.map((offer, i) => (
        <a key={offer.store} href={offer.url} target="_blank" rel="nofollow noopener" className={'flex items-center gap-3 rounded-xl border px-3 py-2.5 ' + (i === 0 ? 'border-[#131416] bg-white' : 'border-[#e3e1da] bg-white hover:border-[#131416]')}>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-bold">{offer.store}</span>
            <span className="spec-mono block text-[10px] uppercase tracking-[0.1em] text-[#6f6e69]">
              {offer.checkedAt ? (i === 0 ? 'лучшая цена' : 'магазин') : 'ориентир по РФ'}
              {updatedAt ? ' - ' + formatUpdatedAt(updatedAt) : ''}
            </span>
          </span>
          <span className="ml-auto whitespace-nowrap font-mono text-[15px] font-bold">{formatRub(offer.priceRub)}</span>
          <span className="text-[16px]">→</span>
        </a>
      ))}
    </div>
  );
}
export function LiveStamp({ updatedAt, className = '' }: { updatedAt: string | null; className?: string }) {
  const date = formatUpdatedAt(updatedAt);
  return (
    <span className={'inline-flex items-center gap-1.5 rounded-full border border-[#e3e1da] bg-white px-2.5 py-1 spec-mono text-[10px] uppercase tracking-[0.1em] text-[#6f6e69] ' + className}>
      <span className="h-1.5 w-1.5 rounded-full bg-[#2f9e44]" />
      {date ? 'цены обновлены ' + date : 'цены магазинов РФ'}
    </span>
  );
}

export function SavingsBadge({ savings, className = '' }: { savings: number; className?: string }) {
  if (savings <= 0) return null;
  return <span className={'chip bg-[#e9f7ef] text-[#1b7a36] ' + className}>-{formatRub(savings)}</span>;
}