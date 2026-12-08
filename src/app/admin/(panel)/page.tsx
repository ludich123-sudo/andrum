import Link from 'next/link';
import Flash from '@/components/Flash';
import { recentBookings, revenueSince, sessionsBetween, takenMap } from '@/lib/admin';
import { requireStudio } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatKr } from '@/lib/money';
import { getClasses, getCourses, getServiceOffers, windowEnd } from '@/lib/public';
import { getSettings } from '@/lib/settings';
import { bookingBaseUrl } from '@/lib/studio';
import { KIND_LABEL } from '@/lib/types';
import { addDaysKey, capitalize, formatDay, formatDayShort, formatTime, toDateKey, zonedToUtc } from '@/lib/tz';

export const dynamic = 'force-dynamic';

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const { studio } = await requireStudio();
  const tz = studio.timezone;
  const todayKey = toDateKey(new Date(), tz);
  const dayStart = zonedToUtc(todayKey, '00:00', tz);
  const weekEnd = zonedToUtc(addDaysKey(todayKey, 8), '00:00', tz);
  const monthStart = zonedToUtc(todayKey.slice(0, 8) + '01', '00:00', tz);

  const [sessions, recent, month, servicesCount] = await Promise.all([
    sessionsBetween(studio, dayStart, weekEnd),
    recentBookings(studio, 8),
    revenueSince(studio, monthStart),
    db().from('services').select('id', { count: 'exact', head: true }).eq('studio_id', studio.id),
  ]);
  const visible = sessions.filter((s) => s.kind !== 'block');
  const taken = await takenMap(visible.map((s) => s.id));
  const today = visible.filter((s) => toDateKey(new Date(s.starts_at), tz) === todayKey);
  const upcoming = visible.filter((s) => toDateKey(new Date(s.starts_at), tz) !== todayKey);
  const weekBooked = visible.reduce((a, s) => a + (taken.get(s.id) ?? 0), 0);

  // Behandlingar som saknar kommande tider syns inte för kunderna.
  const { data: apptServices } = await db()
    .from('services')
    .select('id, name')
    .eq('studio_id', studio.id)
    .eq('kind', 'appointment')
    .eq('active', true);
  const { data: futureSlots } = await db()
    .from('service_slots')
    .select('service_id')
    .eq('studio_id', studio.id)
    .gte('starts_at', new Date().toISOString())
    .limit(2000);
  const withSlots = new Set((futureSlots ?? []).map((r: any) => r.service_id));
  const missingTimes = (apptServices ?? []).filter((x: any) => !withSlots.has(x.id));
  const settings = getSettings(studio.settings);
  const mode = settings.paymentMode;

  // Vad kunderna ser på bokningssidan just nu – och vad som inte syns.
  const [pubCourses, pubClasses, offers, laterRes] = await Promise.all([
    getCourses(studio),
    getClasses(studio),
    getServiceOffers(studio, { includeInactive: true }),
    db()
      .from('sessions')
      .select('id, title, starts_at', { count: 'exact' })
      .eq('studio_id', studio.id)
      .eq('kind', 'class')
      .eq('status', 'scheduled')
      .gte('starts_at', windowEnd(settings).toISOString())
      .order('starts_at')
      .limit(1),
  ]);
  const laterCount = laterRes.count ?? 0;
  const laterFirst = (laterRes.data ?? [])[0] as { id: string; title: string; starts_at: string } | undefined;

  const setupSteps = [
    { done: !!studio.address && !!studio.email, label: 'Fyll i adress och e-post', href: '/admin/installningar#uppgifter' },
    { done: (servicesCount.count ?? 0) > 0 && sessions.length > 0, label: 'Lägg in ditt första pass eller din första kurs', href: '/admin/kurs/ny' },
    ...missingTimes.map((x: any) => ({
      done: false,
      label: `Välj tider för ${x.name} – annars kan ingen boka den`,
      href: `/admin/tjanster/${x.id}`,
    })),
    ...(mode === 'swish' && !(studio.swish_mode === 'live' && studio.swish_cert_pem)
      ? [{ done: false, label: 'Koppla Swish så att kunderna kan betala', href: '/admin/installningar#betalning' }]
      : []),
  ];
  const needsSetup = setupSteps.some((s) => !s.done);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="muted mb0">{capitalize(formatDay(new Date(), tz))}</p>
          <h1>Idag</h1>
        </div>
        <div className="row">
          <Link className="btn" href="/admin/pass/ny">+ Pass</Link>
          <Link className="btn primary" href="/admin/kurs/ny">+ Kurs</Link>
        </div>
      </div>
      <Flash ok={sp.ok} err={sp.err} />

      {needsSetup && (
        <div className="card mb3">
          <h3>Kom igång</h3>
          <div className="stack">
            {setupSteps.map((s) => (
              <div key={s.label} className="row">
                <span className={`badge ${s.done ? 'ok' : ''}`}>{s.done ? '✓' : '•'}</span>
                {s.done ? <span className="muted">{s.label}</span> : <Link href={s.href}>{s.label}</Link>}
              </div>
            ))}
          </div>
        </div>
      )}


      <div className="card mb3">
        <div className="row between">
          <h3 className="mb0">Bokningssidan just nu</h3>
          <a className="btn small" href={bookingBaseUrl(studio)} target="_blank" rel="noreferrer">Öppna som kund ↗</a>
        </div>
        <p className="small muted">Det här kan kunderna se och boka. Kunderna ser {settings.bookingWindowDays} dagar framåt.</p>
        <div className="stack">
          <div className="row top">
            <span className={`badge ${pubCourses.length ? 'ok' : ''}`}>{pubCourses.length ? '✓' : '–'}</span>
            <span>
              <strong>Kurser:</strong>{' '}
              {pubCourses.length
                ? pubCourses.map((c) => `${c.series.name} (start ${formatDayShort(new Date(c.sessions[0].starts_at), tz)})`).join(', ')
                : 'inga just nu'}
            </span>
          </div>
          <div className="row top">
            <span className={`badge ${pubClasses.length ? 'ok' : ''}`}>{pubClasses.length ? '✓' : '–'}</span>
            <span>
              <strong>Pass:</strong>{' '}
              {pubClasses.length
                ? `${pubClasses.length} st, ${pubClasses
                    .slice(0, 4)
                    .map((c) => `${c.session.title} ${formatDayShort(new Date(c.session.starts_at), tz)}`)
                    .join(', ')}${pubClasses.length > 4 ? ' …' : ''}`
                : 'inga just nu'}
            </span>
          </div>
          {offers.map(({ service, next, count }) => (
            <div key={service.id} className="row top">
              <span className={`badge ${service.active && next ? 'ok' : 'warn'}`}>{service.active && next ? '✓' : '!'}</span>
              <span>
                <strong>{service.name}:</strong>{' '}
                {!service.active ? (
                  <>avstängd, syns inte. <Link href="/admin/tjanster">Slå på under Mallar</Link></>
                ) : next ? (
                  `${count} lediga tider, nästa ${formatDayShort(next, tz)} ${formatTime(next, tz)}`
                ) : (
                  <>inga lediga tider, syns inte. <Link href={`/admin/tjanster/${service.id}`}>Välj tider</Link></>
                )}
              </span>
            </div>
          ))}
          {laterCount > 0 && laterFirst && (
            <div className="row top">
              <span className="badge warn">!</span>
              <span>
                <strong>{laterCount} pass längre fram syns inte än</strong> (först: {laterFirst.title}{' '}
                {formatDayShort(new Date(laterFirst.starts_at), tz)}). De dyker upp automatiskt när de är {settings.bookingWindowDays} dagar
                bort. <Link href="/admin/installningar">Ändra hur långt fram man kan boka</Link>
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid3 mb3">
        <div className="stat">
          <div className="n">{today.length}</div>
          <div className="l">pass idag</div>
        </div>
        <div className="stat">
          <div className="n">{weekBooked}</div>
          <div className="l">bokade platser kommande 7 dagar</div>
        </div>
        <div className="stat">
          <div className="n">{formatKr(month.paid - month.refunded)}</div>
          <div className="l">intäkter denna månad</div>
        </div>
      </div>

      <h2>Idag</h2>
      <div className="list mb3">
        {today.length === 0 && <div className="empty">Inga pass idag.</div>}
        {today.map((s) => {
          const t = taken.get(s.id) ?? 0;
          return (
            <Link key={s.id} href={`/admin/pass/${s.id}`} className="item">
              <span className="time">{formatTime(new Date(s.starts_at), tz)}</span>
              <span className="grow">
                <strong>{s.title}</strong>
                <br />
                <span className="small muted">{KIND_LABEL[s.kind]}</span>
              </span>
              <span className="badge accent">
                {t}/{s.capacity}
              </span>
            </Link>
          );
        })}
      </div>

      <h2>Kommande 7 dagar</h2>
      <div className="list mb3">
        {upcoming.length === 0 && <div className="empty">Inget inlagt. <Link href="/admin/pass/ny">Lägg in ett pass</Link>.</div>}
        {upcoming.slice(0, 30).map((s) => {
          const t = taken.get(s.id) ?? 0;
          return (
            <Link key={s.id} href={`/admin/pass/${s.id}`} className="item">
              <span className="time" style={{ minWidth: 110 }}>
                {formatDayShort(new Date(s.starts_at), tz)} {formatTime(new Date(s.starts_at), tz)}
              </span>
              <span className="grow">{s.title}</span>
              <span className={`badge ${t >= s.capacity ? 'warn' : ''}`}>
                {t}/{s.capacity}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="row between">
        <h2 className="mb0">Senaste bokningarna</h2>
        <Link href="/admin/bokningar" className="small">Visa alla</Link>
      </div>
      <div className="list mt1">
        {recent.length === 0 && <div className="empty">Inga bokningar än. Dela länken {bookingBaseUrl(studio)}</div>}
        {recent.map((b) => (
          <Link key={b.id} href={`/admin/bokningar/${b.id}`} className="item">
            <span className="grow">
              <strong>{b.customers?.name || b.customers?.email}</strong>
              <br />
              <span className="small muted">{b.title}</span>
            </span>
            {b.status === 'cancelled' ? (
              <span className="badge danger">Avbokad</span>
            ) : (
              <span className="small muted nowrap">{formatKr(b.paid_ore)}</span>
            )}
          </Link>
        ))}
      </div>
    </>
  );
}
