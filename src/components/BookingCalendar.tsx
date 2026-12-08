'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

export type CalEvent = {
  /** Datum i studions tidszon, YYYY-MM-DD */
  day: string;
  /** Klockslag, t.ex. "18:00", eller text som "Flera tider" */
  time: string;
  title: string;
  sub: string;
  href: string;
  kind: 'class' | 'course' | 'treatment';
  price: string;
  full?: boolean;
  /** Vilken knapp i toppen händelsen hör till */
  cat?: string;
};

const KIND_LABEL: Record<CalEvent['kind'], string> = {
  class: 'Pass',
  course: 'Kurs',
  treatment: 'Behandling',
};

const WEEKDAYS = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'];
const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const WEEKDAYS_LONG = ['måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag', 'söndag'];

// Ren datumräkning på "YYYY-MM-DD" utan tidszoner.
function parts(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}
function keyOf(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
/** 0 = måndag … 6 = söndag */
function weekdayMon(key: string) {
  const { y, m, d } = parts(key);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
function monthKey(key: string) {
  return key.slice(0, 7);
}
function shiftMonth(mk: string, n: number) {
  const [y, m] = mk.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export default function BookingCalendar({ events, today }: { events: CalEvent[]; today: string }) {
  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of events) map.set(e.day, [...(map.get(e.day) ?? []), e]);
    for (const list of map.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [events]);
  const sortedDays = useMemo(() => [...byDay.keys()].sort(), [byDay]);

  const firstMonth = monthKey(today);
  const lastMonth = sortedDays.length ? monthKey(sortedDays[sortedDays.length - 1]) : firstMonth;
  const [month, setMonth] = useState(sortedDays.length ? monthKey(sortedDays[0]) : firstMonth);
  const [selected, setSelected] = useState<string | null>(sortedDays[0] ?? null);

  const { y, m } = parts(month + '-01');
  const lead = weekdayMon(month + '-01');
  const total = daysInMonth(y, m);
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: total }, (_, i) => keyOf(y, m, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);

  const kindsIn = (list: CalEvent[]) => [...new Set(list.map((e) => e.kind))];
  const monthHasEvents = (mk: string) => sortedDays.some((d) => d.startsWith(mk));

  const go = (n: number) => {
    const next = shiftMonth(month, n);
    setMonth(next);
    const firstInMonth = sortedDays.find((d) => d.startsWith(next));
    setSelected(firstInMonth ?? null);
  };

  const selectedList = selected ? byDay.get(selected) ?? [] : [];
  const sel = selected ? parts(selected) : null;

  if (!events.length) {
    return (
      <div className="card center">
        <h3>Inget att boka just nu</h3>
        <p className="muted mb0">Nya pass och tider läggs upp löpande. Välkommen tillbaka snart!</p>
      </div>
    );
  }

  return (
    <div className="bcal">
      <div className="bcal-head">
        <button type="button" className="bcal-nav" onClick={() => go(-1)} disabled={month <= firstMonth} aria-label="Föregående månad">
          ←
        </button>
        <h3 className="bcal-month">
          {MONTHS[m - 1]} <span>{y}</span>
        </h3>
        <button type="button" className="bcal-nav" onClick={() => go(1)} disabled={month >= lastMonth} aria-label="Nästa månad">
          →
        </button>
      </div>

      <div className="bcal-grid" role="grid" aria-label={`${MONTHS[m - 1]} ${y}`}>
        {WEEKDAYS.map((w) => (
          <div key={w} className="bcal-wd" role="columnheader">
            {w}
          </div>
        ))}
        {cells.map((key, i) => {
          if (!key) return <div key={`e${i}`} className="bcal-cell empty" aria-hidden />;
          const list = byDay.get(key) ?? [];
          const has = list.length > 0;
          const past = key < today;
          const cls = ['bcal-cell', has ? 'has' : '', past ? 'past' : '', key === today ? 'today' : '', key === selected ? 'on' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={key}
              type="button"
              className={cls}
              disabled={!has}
              onClick={() => setSelected(key)}
              aria-pressed={key === selected}
              aria-label={`${parts(key).d} ${MONTHS[m - 1]}${has ? `, ${list.length} att boka` : ''}`}
            >
              <span className="n">{parts(key).d}</span>
              {has && (
                <>
                  <span className="dots" aria-hidden>
                    {kindsIn(list).map((k) => (
                      <i key={k} className={`dot ${k}`} />
                    ))}
                  </span>
                  <span className="chips" aria-hidden>
                    {list.slice(0, 2).map((e, j) => (
                      <span key={j} className={`chip ${e.kind}`}>
                        {e.time.includes(':') ? `${e.time} ` : ''}
                        {e.title}
                      </span>
                    ))}
                    {list.length > 2 && <span className="more">+{list.length - 2} till</span>}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="bcal-legend" aria-hidden>
        {(['class', 'course', 'treatment'] as const)
          .filter((k) => events.some((e) => e.kind === k))
          .map((k) => (
            <span key={k}>
              <i className={`dot ${k}`} /> {KIND_LABEL[k]}
            </span>
          ))}
      </div>

      <div className="bcal-day" aria-live="polite">
        {selected && sel ? (
          <>
            <p className="dayname">
              {WEEKDAYS_LONG[weekdayMon(selected)]} {sel.d} {MONTHS[sel.m - 1]}
            </p>
            {selectedList.map((e, i) => (
              <Link key={i} href={e.href} className={`timeitem${e.full ? ' full' : ''}`}>
                <span className="time">{e.time}</span>
                <span>
                  <span className={`kindtag ${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                  <strong>{e.title}</strong>
                  <br />
                  <span className="small muted">{e.sub}</span>
                </span>
                <span className="price nowrap">{e.price}</span>
              </Link>
            ))}
          </>
        ) : (
          <p className="muted center mb0">
            {monthHasEvents(month) ? 'Tryck på en markerad dag för att se vad som går att boka.' : 'Inget att boka den här månaden – bläddra framåt.'}
          </p>
        )}
      </div>
    </div>
  );
}
