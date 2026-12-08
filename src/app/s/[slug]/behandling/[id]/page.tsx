import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppointmentPicker from '@/components/AppointmentPicker';
import { availableServiceSlots } from '@/lib/booking';
import { db } from '@/lib/db';
import { formatKr } from '@/lib/money';
import { windowEnd } from '@/lib/public';
import { getSettings, payLabel } from '@/lib/settings';
import { getStudioBySlug } from '@/lib/studio';
import { Service } from '@/lib/types';
import { toDateKey, zonedToUtc } from '@/lib/tz';

export const dynamic = 'force-dynamic';

export default async function AppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ d?: string }>;
}) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const studio = await getStudioBySlug(slug);
  if (!studio || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await db()
    .from('services')
    .select('*')
    .eq('id', id)
    .eq('studio_id', studio.id)
    .eq('kind', 'appointment')
    .eq('active', true)
    .maybeSingle();
  if (!data) notFound();
  const service = data as Service;
  const settings = getSettings(studio.settings);
  const tz = studio.timezone;

  // Bara de tider studion valt för just den här behandlingen, och som fortfarande är lediga.
  const now = new Date();
  const until = windowEnd(settings, now);
  const slots = await availableServiceSlots(studio, service, now, until, now);

  const slotsByDay: Record<string, string[]> = {};
  for (const s of slots) {
    const key = toDateKey(s, tz);
    (slotsByDay[key] ??= []).push(s.toISOString());
  }
  const wdFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, weekday: 'short' });
  const mFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, month: 'short' });
  const days = Object.keys(slotsByDay)
    .sort()
    .map((key) => {
      const noon = zonedToUtc(key, '12:00', tz);
      return {
        key,
        wd: wdFmt.format(noon).replace('.', ''),
        d: String(Number(key.slice(8))),
        m: mFmt.format(noon).replace('.', ''),
        count: slotsByDay[key].length,
      };
    });

  return (
    <main>
      <Link href={`/s/${slug}`} className="back">← {studio.name}</Link>
      <h1>{service.name}</h1>
      <p className="muted">
        {service.duration_min} min · {service.price_ore > 0 ? formatKr(service.price_ore) : 'Gratis'}
      </p>
      {service.description && <p style={{ whiteSpace: 'pre-line' }}>{service.description}</p>}
      <div className="card mt2">
        {days.length === 0 ? (
          <div className="center">
            <h3>Inga lediga tider just nu</h3>
            <p className="muted mb0">
              Nya tider läggs upp löpande.
              {studio.email ? (
                <>
                  {' '}Hör gärna av dig till <a href={`mailto:${studio.email}`}>{studio.email}</a>.
                </>
              ) : null}
            </p>
          </div>
        ) : (
          <AppointmentPicker
            slug={slug}
            serviceId={service.id}
            tz={tz}
            days={days}
            slotsByDay={slotsByDay}
            priceLabel={formatKr(service.price_ore)}
            isFree={service.price_ore <= 0}
            terms={settings.terms}
            allowVouchers={settings.allowVouchers && settings.paymentMode !== 'none'}
            payLabel={payLabel(settings)}
            initialDate={sp.d}
          />
        )}
      </div>
    </main>
  );
}
