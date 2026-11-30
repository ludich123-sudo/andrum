import Link from 'next/link';
import { notFound } from 'next/navigation';
import Flash from '@/components/Flash';
import SlotGrid from '@/components/SlotGrid';
import { sessionsBetween } from '@/lib/admin';
import { requireStudio } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatKr } from '@/lib/money';
import { DAY_NAMES, getSettings } from '@/lib/settings';
import { Service } from '@/lib/types';
import { addDaysKey, formatDay, mondayOfKey, toDateKey, toTimeKey, zonedToUtc } from '@/lib/tz';
import { clearSlotsWeekAction, copySlotsWeekAction, setServiceSlotsAction } from '../../../actions';

export const dynamic = 'force-dynamic';

export default async function ServiceTimesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string; ok?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { studio } = await requireStudio();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await db().from('services').select('*').eq('id', id).eq('studio_id', studio.id).maybeSingle();
  if (!data) notFound();
  const service = data as Service;
  const tz = studio.timezone;
  const settings = getSettings(studio.settings);

  const todayKey = toDateKey(new Date(), tz);
  const anchor = sp.v && /^\d{4}-\d{2}-\d{2}$/.test(sp.v) ? sp.v : todayKey;
  const monday = mondayOfKey(anchor);
  const dayKeys = Array.from({ length: 7 }, (_, i) => addDaysKey(monday, i));
  const from = zonedToUtc(monday, '00:00', tz);
  const to = zonedToUtc(addDaysKey(monday, 7), '00:00', tz);

  const [{ data: slotRows }, sessions, { count: upcoming }] = await Promise.all([
    db().from('service_slots').select('starts_at').eq('service_id', service.id).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()),
    sessionsBetween(studio, new Date(from.getTime() - 6 * 3600_000), new Date(to.getTime() + 6 * 3600_000)),
    db()
      .from('service_slots')
      .select('id', { count: 'exact', head: true })
      .eq('service_id', service.id)
      .gte('starts_at', new Date().toISOString()),
  ]);

  const selected = (slotRows ?? []).map((r: any) => {
    const d = new Date(r.starts_at);
    return `${toDateKey(d, tz)}T${toTimeKey(d, tz)}`;
  });

  // Rutnätet: 07–21 som standard, utökat om valda tider ligger utanför. Steg enligt inställningarna.
  const step = [15, 30, 60].includes(settings.slotStepMin) ? settings.slotStepMin : 30;
  let firstMin = 7 * 60;
  let lastMin = 21 * 60 - step;
  for (const k of selected) {
    const m = Number(k.slice(11, 13)) * 60 + Number(k.slice(14, 16));
    firstMin = Math.min(firstMin, m);
    lastMin = Math.max(lastMin, m);
  }
  const times: string[] = [];
  for (let m = firstMin - (firstMin % step); m <= lastMin; m += step) {
    times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  // Lägg till udda tider (t.ex. 10:15 när steget är 30) så att inget valt försvinner.
  for (const k of selected) if (!times.includes(k.slice(11, 16))) times.push(k.slice(11, 16));
  times.sort();

  const now = Date.now();
  const blockMs = (service.duration_min + service.buffer_min) * 60_000;
  const busy: string[] = [];
  const past: string[] = [];
  for (const d of dayKeys) {
    for (const t of times) {
      const start = zonedToUtc(d, t, tz).getTime();
      const k = `${d}T${t}`;
      if (start <= now) past.push(k);
      const clash = sessions.some(
        (s) => new Date(s.starts_at).getTime() < start + blockMs && new Date(s.blocked_until).getTime() > start,
      );
      if (clash) busy.push(k);
    }
  }

  const days = dayKeys.map((k, i) => ({
    key: k,
    label: DAY_NAMES[i + 1].slice(0, 3),
    sub: `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`,
  }));
  const weekLabel = `${formatDay(zonedToUtc(dayKeys[0], '12:00', tz), tz)} – ${formatDay(zonedToUtc(dayKeys[6], '12:00', tz), tz)}`;

  return (
    <>
      <Link href="/admin/tjanster" className="back">← Mallar</Link>
      <div className="page-head">
        <div>
          <span className="eyebrow">Bokningsbara tider</span>
          <h1>{service.name}</h1>
          <p className="muted mb0">
            {service.duration_min} min{service.buffer_min ? ` + ${service.buffer_min} min paus` : ''} · {formatKr(service.price_ore)} ·{' '}
            {upcoming ?? 0} kommande {upcoming === 1 ? 'tid' : 'tider'}
            {!service.active && ' · inte synlig på bokningssidan'}
          </p>
        </div>
      </div>
      <Flash ok={sp.ok} err={sp.err} />

      <div className="row between mb2">
        <strong>{weekLabel}</strong>
        <div className="row">
          <Link className="btn small" href={`/admin/tjanster/${service.id}?v=${addDaysKey(monday, -7)}`} aria-label="Föregående vecka">←</Link>
          <Link className="btn small" href={`/admin/tjanster/${service.id}`}>Denna vecka</Link>
          <Link className="btn small" href={`/admin/tjanster/${service.id}?v=${addDaysKey(monday, 7)}`} aria-label="Nästa vecka">→</Link>
        </div>
      </div>

      <div className="card">
        <SlotGrid
          key={monday}
          serviceId={service.id}
          days={days}
          times={times}
          initial={selected}
          busy={busy}
          past={past}
          save={setServiceSlotsAction}
        />
      </div>

      <div className="grid2 mt2">
        <form action={copySlotsWeekAction} className="card flat">
          <h3>Upprepa veckan</h3>
          <p className="small muted">Samma tider samma veckodagar framåt. Befintliga tider ligger kvar.</p>
          <input type="hidden" name="service" value={service.id} />
          <input type="hidden" name="week" value={monday} />
          <div className="row">
            <select name="weeks" defaultValue="4" style={{ maxWidth: 160 }}>
              {[1, 2, 3, 4, 6, 8, 12, 26].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'vecka' : 'veckor'} framåt
                </option>
              ))}
            </select>
            <button className="btn primary small">Kopiera</button>
          </div>
        </form>
        <form action={clearSlotsWeekAction} className="card flat">
          <h3>Töm veckan</h3>
          <p className="small muted">Tar bort veckans kommande tider. Redan bokade behandlingar påverkas inte.</p>
          <input type="hidden" name="service" value={service.id} />
          <input type="hidden" name="week" value={monday} />
          <button className="btn danger small">Ta bort veckans tider</button>
        </form>
      </div>
      <p className="small faint mt2">
        Randiga rutor = något annat ligger redan i kalendern (pass, kurs, bokad behandling eller blockerad tid). Där kan
        ingen boka, även om tiden är vald.
      </p>
    </>
  );
}
