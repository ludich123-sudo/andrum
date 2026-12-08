'use client';

import { ReactNode, useEffect, useState } from 'react';
import BookingCalendar, { CalEvent } from './BookingCalendar';
import { OfferCat, setOfferFilter, useOfferFilter } from './offerFilter';

type View = 'list' | 'calendar';
const KEY = 'andrum-view';

/**
 * Lista eller kalender på bokningssidan, filtrerad på det kunden valt i toppen.
 * Valet av vy sparas i webbläsaren.
 */
export default function ViewSwitch({
  list,
  events,
  cats,
  today,
}: {
  list: ReactNode;
  events: CalEvent[];
  cats: OfferCat[];
  today: string;
}) {
  const [view, setView] = useState<View>('list');
  const filter = useOfferFilter();
  const active = cats.find((c) => c.id === filter) ?? null;

  useEffect(() => {
    try {
      if (window.location.hash === '#kalender' || localStorage.getItem(KEY) === 'calendar') setView('calendar');
    } catch {
      /* privat läge e.d. – listan visas */
    }
  }, []);

  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* ignoreras */
    }
  };

  const shown = active ? events.filter((e) => e.cat === active.id) : events;

  return (
    <div id="utbud" className="utbud">
      {/* Döljer allt i listan som inte hör till valet. */}
      {active && (
        <style>{`.utbud [data-cat]:not([data-cat="${active.id}"]){display:none!important}
.utbud .daygroup:not(:has([data-cat="${active.id}"])),.utbud section:not(:has([data-cat="${active.id}"])){display:none}`}</style>
      )}
      <div className="row between utbud-bar">
        <div className="viewswitch" role="tablist" aria-label="Visa som">
          <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => choose('list')}>
            <span aria-hidden>☰</span> Lista
          </button>
          <button type="button" role="tab" aria-selected={view === 'calendar'} className={view === 'calendar' ? 'on' : ''} onClick={() => choose('calendar')}>
            <span aria-hidden>▦</span> Kalender
          </button>
        </div>
        {active && (
          <button type="button" className="filterpill" onClick={() => setOfferFilter(null)} aria-label={`Sluta visa bara ${active.label}`}>
            <i className={`dot ${active.kind}`} aria-hidden /> Bara {active.label} <span aria-hidden>✕</span>
          </button>
        )}
      </div>
      <div hidden={view !== 'list'}>{list}</div>
      <div hidden={view !== 'calendar'}>
        <BookingCalendar key={active?.id ?? 'alla'} events={shown} today={today} />
      </div>
    </div>
  );
}
