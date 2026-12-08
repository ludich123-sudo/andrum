'use client';

import { useMemo, useState } from 'react';
import BookingForm from './BookingForm';

type Props = {
  slug: string;
  serviceId: string;
  tz: string;
  days: { key: string; wd: string; d: string; m: string; count: number }[];
  slotsByDay: Record<string, string[]>;
  priceLabel: string;
  isFree: boolean;
  terms: string;
  allowVouchers: boolean;
  payLabel?: string;
  /** Förvald dag (från kalendern på bokningssidan). */
  initialDate?: string;
};

const PAGE = 10;

export default function AppointmentPicker(p: Props) {
  const startIdx = Math.max(0, p.days.findIndex((d) => d.key === p.initialDate));
  const [date, setDate] = useState<string>(p.days[startIdx]?.key);
  const [chosen, setChosen] = useState<string | null>(null);
  const [offset, setOffset] = useState(Math.floor(startIdx / PAGE) * PAGE);

  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat('sv-SE', { timeZone: p.tz, hour: '2-digit', minute: '2-digit' }),
    [p.tz],
  );
  const longFmt = useMemo(
    () =>
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: p.tz,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [p.tz],
  );

  const visible = p.days.slice(offset, offset + PAGE);
  const slots = p.slotsByDay[date] ?? [];

  return (
    <div>
      <div className="row between">
        <h3 className="mb0">Välj dag</h3>
        {p.days.length > PAGE && (
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="btn ghost small" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} aria-label="Tidigare dagar">
              ←
            </button>
            <button type="button" className="btn ghost small" disabled={offset + PAGE >= p.days.length} onClick={() => setOffset(offset + PAGE)} aria-label="Senare dagar">
              →
            </button>
          </div>
        )}
      </div>
      <div className="datestrip mt1">
        {visible.map((d) => (
          <button
            key={d.key}
            type="button"
            className={`datebtn${d.key === date ? ' on' : ''}`}
            onClick={() => {
              setDate(d.key);
              setChosen(null);
            }}
          >
            <span className="wd">{d.wd}</span>
            <span className="d">{d.d}</span>
            <span className="m">{d.m}</span>
          </button>
        ))}
      </div>

      <h3 className="mt2">Välj tid</h3>
      <div className="slots">
        {slots.map((s) => (
          <button key={s} type="button" className={`slot${chosen === s ? ' on' : ''}`} onClick={() => setChosen(s)}>
            {timeFmt.format(new Date(s))}
          </button>
        ))}
      </div>

      {chosen && (
        <div className="card flat mt3">
          <p className="mb2">
            <strong style={{ textTransform: 'capitalize' }}>{longFmt.format(new Date(chosen))}</strong>
          </p>
          <BookingForm
            slug={p.slug}
            kind="appointment"
            serviceId={p.serviceId}
            startsAt={chosen}
            priceLabel={p.priceLabel}
            isFree={p.isFree}
            terms={p.terms}
            allowVouchers={p.allowVouchers}
            payLabel={p.payLabel}
          />
        </div>
      )}
    </div>
  );
}
