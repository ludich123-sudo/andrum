'use client';

import { OfferCat, setOfferFilter, useOfferFilter } from './offerFilter';

/** Knappar i toppen: en per sak som går att boka (Yin yoga, Kristallhealing …). */
export default function CategoryChips({ cats }: { cats: OfferCat[] }) {
  const filter = useOfferFilter();
  if (cats.length < 2) return null;

  const pick = (id: string | null) => {
    setOfferFilter(id);
    document.getElementById('utbud')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="tabs catchips" aria-label="Välj vad du vill boka">
      <button type="button" className={filter === null ? 'on' : ''} aria-pressed={filter === null} onClick={() => pick(null)}>
        Allt
      </button>
      {cats.map((c) => (
        <button key={c.id} type="button" className={filter === c.id ? 'on' : ''} aria-pressed={filter === c.id} onClick={() => pick(c.id)}>
          <i className={`dot ${c.kind}`} aria-hidden /> {c.label}
        </button>
      ))}
    </nav>
  );
}
