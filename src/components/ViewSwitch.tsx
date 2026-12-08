'use client';

import { ReactNode, useEffect, useState } from 'react';

type View = 'list' | 'calendar';
const KEY = 'andrum-view';

/** Växlar mellan listan och kalendern på bokningssidan. Kommer ihåg valet i webbläsaren. */
export default function ViewSwitch({ list, calendar }: { list: ReactNode; calendar: ReactNode }) {
  const [view, setView] = useState<View>('list');

  useEffect(() => {
    try {
      if (window.location.hash === '#kalender' || localStorage.getItem(KEY) === 'calendar') setView('calendar');
    } catch {
      /* privat läge e.d. – listan visas */
    }
    // Klick på Kurser/Pass/Behandlingar i toppen visar listan.
    const onHash = () => {
      const h = window.location.hash;
      if (h && h !== '#kalender') setView('list');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* ignoreras */
    }
  };

  return (
    <>
      <div className="viewswitch" role="tablist" aria-label="Visa som">
        <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => choose('list')}>
          <span aria-hidden>☰</span> Lista
        </button>
        <button type="button" role="tab" aria-selected={view === 'calendar'} className={view === 'calendar' ? 'on' : ''} onClick={() => choose('calendar')}>
          <span aria-hidden>▦</span> Kalender
        </button>
      </div>
      <div hidden={view !== 'list'}>{list}</div>
      <div hidden={view !== 'calendar'}>{calendar}</div>
    </>
  );
}
