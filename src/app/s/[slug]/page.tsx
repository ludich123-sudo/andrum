import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalEvent } from '@/components/BookingCalendar';
import CategoryChips from '@/components/CategoryChips';
import { OfferCat } from '@/components/offerFilter';
import ViewSwitch from '@/components/ViewSwitch';
import { formatKr } from '@/lib/money';
import { getClasses, getCourses, getServiceOffers } from '@/lib/public';
import { getSettings, payLabel } from '@/lib/settings';
import { getStudioBySlug } from '@/lib/studio';
import { formatDay, formatTime, toDateKey, weekdayPlural, capitalize } from '@/lib/tz';

export const dynamic = 'force-dynamic';

function spotsLabel(free: number) {
  if (free <= 0) return <span className="badge warn">Fullbokat · väntelista</span>;
  if (free <= 3) return <span className="badge accent">{free === 1 ? '1 plats kvar' : `${free} platser kvar`}</span>;
  return <span className="badge">{free} lediga platser</span>;
}

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const studio = await getStudioBySlug(slug);
  if (!studio) notFound();
  const tz = studio.timezone;
  const settings = getSettings(studio.settings);

  const [courses, classes, offers] = await Promise.all([
    getCourses(studio),
    getClasses(studio),
    getServiceOffers(studio),
  ]);
  // Bara behandlingar som faktiskt går att boka visas.
  const services = offers.filter((o) => o.next);

  // Samma innehåll som listan, men som händelser i en kalender.
  const kr = (ore: number) => (ore > 0 ? formatKr(ore) : 'Gratis');
  const events: CalEvent[] = [];
  // En knapp per sak som går att boka, i ordningen kurser, pass, behandlingar.
  const cats: OfferCat[] = [];
  const catOf = (label: string, kind: OfferCat['kind']) => {
    const k = label.trim().toLowerCase();
    let c = cats.find((x) => x.label.trim().toLowerCase() === k);
    if (!c) {
      c = { id: `c${cats.length + 1}`, label: label.trim(), kind };
      cats.push(c);
    }
    return c.id;
  };
  for (const { series } of courses) catOf(series.name, 'course');
  for (const { session } of classes) catOf(session.title, 'class');
  for (const { service } of services) catOf(service.name, 'treatment');
  for (const { session, free } of classes) {
    const st = new Date(session.starts_at);
    const min = Math.round((new Date(session.ends_at).getTime() - st.getTime()) / 60000);
    events.push({
      day: toDateKey(st, tz),
      time: formatTime(st, tz),
      title: session.title,
      sub: `${min} min · ${free <= 0 ? 'Fullbokat – väntelista' : free === 1 ? '1 plats kvar' : `${free} platser kvar`}`,
      href: `/s/${slug}/pass/${session.id}`,
      kind: 'class',
      cat: catOf(session.title, 'class'),
      price: kr(session.price_ore),
      full: free <= 0,
    });
  }
  for (const { series, sessions, free } of courses) {
    let priced = false;
    sessions.forEach((x, i) => {
      const st = new Date(x.starts_at);
      if (st.getTime() <= Date.now()) return;
      const showPrice = !priced;
      priced = true;
      events.push({
        day: toDateKey(st, tz),
        time: formatTime(st, tz),
        title: series.name,
        sub: `Tillfälle ${i + 1} av ${sessions.length} · bokas som hel kurs${free <= 0 ? ' · fullbokad' : ''}`,
        href: `/s/${slug}/kurs/${series.id}`,
        kind: 'course',
        cat: catOf(series.name, 'course'),
        price: showPrice ? kr(series.price_ore) : '',
        full: free <= 0,
      });
    });
  }
  for (const { service, slots } of services) {
    const perDay = new Map<string, Date[]>();
    for (const d of slots) {
      const k = toDateKey(d, tz);
      perDay.set(k, [...(perDay.get(k) ?? []), d]);
    }
    for (const [day, list] of perDay) {
      events.push({
        day,
        time: formatTime(list[0], tz),
        title: service.name,
        sub: `${service.duration_min} min · ${list.length === 1 ? '1 ledig tid' : `${list.length} lediga tider`}: ${list
          .slice(0, 4)
          .map((d) => formatTime(d, tz))
          .join(', ')}${list.length > 4 ? ' …' : ''}`,
        href: `/s/${slug}/behandling/${service.id}?d=${day}`,
        kind: 'treatment',
        cat: catOf(service.name, 'treatment'),
        price: kr(service.price_ore),
      });
    }
  }

  const byDay = new Map<string, typeof classes>();
  for (const c of classes) {
    const k = toDateKey(new Date(c.session.starts_at), tz);
    byDay.set(k, [...(byDay.get(k) ?? []), c]);
  }

  const empty = !courses.length && !classes.length && !services.length;
  const kinds = [courses.length || classes.length ? 'yoga' : '', services.length ? 'behandlingar' : ''].filter(Boolean);
  const tagline = kinds.length === 2 ? 'Yoga & behandlingar.' : kinds[0] === 'behandlingar' ? 'Behandlingar.' : 'Yoga för kropp och själ.';

  return (
    <main>
      <header className="hero bleed">
        <div className="container">
          {studio.logo_url && <img className="logo" src={studio.logo_url} alt={studio.name} />}
          <span className="eyebrow">Boka din plats</span>
          <h1>{studio.name}</h1>
          <span className="serif">{tagline}</span>
          {studio.description && <p>{studio.description}</p>}
          <CategoryChips cats={cats} />
          <div className="hero-points">
            <div><b>✓</b> {settings.paymentMode === 'none' ? 'Boka på under en minut' : `Betala enkelt med ${payLabel(settings)}`}</div>
            <div><b>✓</b> Bekräftelse och påminnelse via mejl</div>
            <div><b>✓</b> Avboka själv via länken i mejlet</div>
          </div>
        </div>
      </header>

      {empty && (
        <div className="card mt3 center">
          <h3>Inget att boka just nu</h3>
          <p className="muted mb0">Nya pass och kurser läggs upp löpande. Välkommen tillbaka snart!</p>
        </div>
      )}

      {!empty && (
        <ViewSwitch
          events={events}
          cats={cats}
          today={toDateKey(new Date(), tz)}
          list={
            <>
            {courses.length > 0 && (
              <section id="kurser">
                <div className="section-title">
                  <h2>Kurser</h2>
                </div>
                {courses.map(({ series, sessions, free, started }) => {
                  const first = new Date(sessions[0].starts_at);
                  const last = new Date(sessions[sessions.length - 1].starts_at);
                  return (
                    <Link key={series.id} href={`/s/${slug}/kurs/${series.id}`} className="card link" data-cat={catOf(series.name, 'course')}>
                      <div className="offer">
                        <div className="grow">
                          <h3>{series.name}</h3>
                          <div className="meta">
                            <span>
                              {sessions.length} tillfällen · {weekdayPlural(first, tz)} {formatTime(first, tz)}
                            </span>
                            <span>
                              {started ? 'Pågår' : 'Start'} {formatDay(first, tz)}
                              {sessions.length > 1 ? ` – ${formatDay(last, tz)}` : ''}
                            </span>
                          </div>
                          <div className="mt1">{spotsLabel(free)}</div>
                        </div>
                        <div className="price">{series.price_ore > 0 ? formatKr(series.price_ore) : 'Gratis'}</div>
                      </div>
                    </Link>
                  );
                })}
              </section>
            )}

            {classes.length > 0 && (
              <section id="pass">
                <div className="section-title">
                  <h2>Pass</h2>
                  <span className="small faint">Drop-in, boka ett i taget</span>
                </div>
                {[...byDay.entries()].map(([day, list]) => (
                  <div key={day} className="daygroup">
                    <p className="dayname">{formatDay(new Date(list[0].session.starts_at), tz)}</p>
                    {list.map(({ session, free }) => (
                      <Link
                        key={session.id}
                        href={`/s/${slug}/pass/${session.id}`}
                        className={`timeitem${free <= 0 ? ' full' : ''}`}
                        data-cat={catOf(session.title, 'class')}
                      >
                        <span className="time">{formatTime(new Date(session.starts_at), tz)}</span>
                        <span>
                          <strong>{session.title}</strong>
                          <br />
                          <span className="small muted">
                            {Math.round((new Date(session.ends_at).getTime() - new Date(session.starts_at).getTime()) / 60000)} min ·{' '}
                            {free <= 0 ? 'Fullbokat – väntelista' : free === 1 ? '1 plats kvar' : `${free} platser kvar`}
                          </span>
                        </span>
                        <span className="price nowrap">{session.price_ore > 0 ? formatKr(session.price_ore) : 'Gratis'}</span>
                      </Link>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {services.length > 0 && (
              <section id="behandlingar">
                <div className="section-title">
                  <h2>Behandlingar</h2>
                </div>
                <div className="stack">
                  {services.map(({ service: s, next }) => (
                    <Link key={s.id} href={`/s/${slug}/behandling/${s.id}`} className="card link" data-cat={catOf(s.name, 'treatment')}>
                      <div className="offer">
                        <div className="grow">
                          <h3>{s.name}</h3>
                          {s.description && <p className="muted small mb0">{s.description}</p>}
                          <div className="meta">
                            <span>{s.duration_min} min</span>
                            {next && <span>Nästa lediga tid: {formatDay(next, tz)} {formatTime(next, tz)}</span>}
                          </div>
                        </div>
                        <div className="price">{s.price_ore > 0 ? formatKr(s.price_ore) : 'Gratis'}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
            </>
          }
        />
      )}

      {settings.cancelHoursSingle > 0 && !empty && (
        <p className="small faint mt4">
          {capitalize(
            `kostnadsfri avbokning fram till ${settings.cancelHoursSingle} timmar före pass och behandlingar, och ${settings.cancelDaysCourse} dagar före kursstart.`,
          )}
        </p>
      )}
    </main>
  );
}
