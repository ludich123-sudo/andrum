'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Props = {
  serviceId: string;
  days: { key: string; label: string; sub: string }[]; // 7 dagar, måndag först
  times: string[]; // 'HH:MM'
  initial: string[]; // 'YYYY-MM-DDTHH:MM' som är valda
  busy: string[]; // celler som krockar med något i kalendern
  past: string[]; // celler som redan passerat
  save: (serviceId: string, add: string[], remove: string[]) => Promise<{ ok: boolean; error?: string }>;
};

export default function SlotGrid(p: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(p.initial));
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<Map<string, boolean>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const painting = useRef<boolean | null>(null);
  const mouseHandled = useRef(false);
  const busy = useRef(new Set(p.busy));
  const past = useRef(new Set(p.past));

  const flush = useCallback(async () => {
    if (!pending.current.size) return;
    const changes = [...pending.current.entries()];
    pending.current.clear();
    const add = changes.filter(([, v]) => v).map(([k]) => k);
    const remove = changes.filter(([, v]) => !v).map(([k]) => k);
    setStatus('saving');
    try {
      const r = await p.save(p.serviceId, add, remove);
      if (r.ok) {
        setStatus('saved');
        setError(null);
      } else {
        setStatus('error');
        setError(r.error ?? 'Kunde inte spara.');
      }
    } catch {
      setStatus('error');
      setError('Ingen kontakt. Försök igen.');
    }
  }, [p]);

  const queue = useCallback(
    (keys: string[], value: boolean) => {
      const usable = keys.filter((k) => !past.current.has(k));
      if (!usable.length) return;
      setSelected((prev) => {
        const next = new Set(prev);
        for (const k of usable) {
          if (value) next.add(k);
          else next.delete(k);
          pending.current.set(k, value);
        }
        return next;
      });
      setStatus('saving');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  useEffect(() => {
    const stop = () => (painting.current = null);
    window.addEventListener('pointerup', stop);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size) {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [flush]);

  const toggleDay = (dayKey: string) => {
    const keys = p.times.map((t) => `${dayKey}T${t}`).filter((k) => !busy.current.has(k) && !past.current.has(k));
    const allOn = keys.length > 0 && keys.every((k) => selected.has(k));
    queue(keys, !allOn);
  };
  const toggleTime = (time: string) => {
    const keys = p.days.map((d) => `${d.key}T${time}`).filter((k) => !busy.current.has(k) && !past.current.has(k));
    const allOn = keys.length > 0 && keys.every((k) => selected.has(k));
    queue(keys, !allOn);
  };

  const count = p.days.reduce((n, d) => n + p.times.filter((t) => selected.has(`${d.key}T${t}`)).length, 0);

  return (
    <div>
      <div className="row between mb2">
        <span className="small muted">
          {count === 0 ? 'Inga tider valda den här veckan' : `${count} ${count === 1 ? 'tid vald' : 'tider valda'} den här veckan`}
        </span>
        <span className={`small slotgrid-status ${status}`}>
          {status === 'saving' ? 'Sparar…' : status === 'saved' ? '✓ Sparat' : status === 'error' ? error : ''}
        </span>
      </div>
      <div className="slotgrid" onPointerLeave={() => (painting.current = null)}>
        <div className="sg-corner" />
        {p.days.map((d) => (
          <button key={d.key} type="button" className="sg-day" onClick={() => toggleDay(d.key)} title="Markera eller avmarkera hela dagen">
            <span>{d.label}</span>
            <small>{d.sub}</small>
          </button>
        ))}
        {p.times.map((t) => (
          <div key={t} className="sg-row">
            <button type="button" className="sg-time" onClick={() => toggleTime(t)} title="Markera eller avmarkera tiden alla dagar">
              {t}
            </button>
            {p.days.map((d) => {
              const k = `${d.key}T${t}`;
              const on = selected.has(k);
              const isBusy = busy.current.has(k);
              const isPast = past.current.has(k);
              return (
                <button
                  key={k}
                  type="button"
                  className={`sg-cell${on ? ' on' : ''}${isBusy ? ' busy' : ''}${isPast ? ' past' : ''}`}
                  disabled={isPast}
                  aria-pressed={on}
                  aria-label={`${d.label} ${d.sub} ${t}`}
                  title={isBusy ? 'Något annat ligger i kalendern här' : undefined}
                  onPointerDown={(e) => {
                    if (isPast) return;
                    if (e.pointerType !== 'mouse') return;
                    mouseHandled.current = true;
                    painting.current = !on;
                    queue([k], !on);
                  }}
                  onPointerEnter={() => {
                    if (painting.current !== null && !isPast) queue([k], painting.current);
                  }}
                  onClick={() => {
                    // Mus hanteras redan i onPointerDown (för att kunna dra); tangentbord och touch här.
                    if (mouseHandled.current) {
                      mouseHandled.current = false;
                      return;
                    }
                    queue([k], !on);
                  }}
                >
                  {on ? t : ''}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="small faint mt1 mb0">
        Klicka för att välja en tid. Håll ner musknappen och dra för att välja flera. Klicka på en dag eller en tid för att
        välja hela raden. Allt sparas direkt.
      </p>
    </div>
  );
}
