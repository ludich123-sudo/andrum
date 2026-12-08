import { zonedToUtc, toDateKey, toTimeKey, formatDateTime, weekdayOfKey, mondayOfKey, addDaysKey, weekdayPlural } from '../src/lib/tz';
import { computeSlots, filterServiceSlots } from '../src/lib/availability';
import { getSettings, payLabel } from '../src/lib/settings';
import { decideCancellation } from '../src/lib/policy';
import { buildIcs } from '../src/lib/ics';
import { formatKr, parseKr, vatIncluded } from '../src/lib/money';
import { renderEmail, renderVars } from '../src/lib/templates';
import { sessionVisibility, windowEnd } from '../src/lib/visibility';

let fails = 0;
const eq = (name: string, a: any, b: any) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) fails++;
  console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
};
const tz = 'Europe/Stockholm';
// Vintertid (UTC+1) och sommartid (UTC+2)
eq('vinter', zonedToUtc('2026-11-04', '18:00', tz).toISOString(), '2026-11-04T17:00:00.000Z');
eq('sommar', zonedToUtc('2026-07-01', '18:00', tz).toISOString(), '2026-07-01T16:00:00.000Z');
eq('dst-dag', zonedToUtc('2026-10-25', '10:00', tz).toISOString(), '2026-10-25T09:00:00.000Z');
eq('vår-dst', zonedToUtc('2026-03-29', '10:00', tz).toISOString(), '2026-03-29T08:00:00.000Z');
const d = new Date('2026-11-04T17:00:00Z');
eq('datekey', toDateKey(d, tz), '2026-11-04');
eq('timekey', toTimeKey(d, tz), '18:00');
console.log('     ', formatDateTime(d, tz), '|', weekdayPlural(d, tz));
eq('weekday ons', weekdayOfKey('2026-11-04'), 3);
eq('monday', mondayOfKey('2026-11-08'), '2026-11-02');
eq('adddays', addDaysKey('2026-12-30', 3), '2027-01-02');

const settings = getSettings({ openingHours: [{ day: 3, open: true, start: '09:00', end: '12:00' }] });
eq('settings merge keeps 7 days', settings.openingHours.length, 7);
const now = new Date('2026-11-01T08:00:00Z');
const slots = computeSlots({
  dateKey: '2026-11-04', tz, openingHours: settings.openingHours,
  busy: [{ start: zonedToUtc('2026-11-04', '10:30', tz), end: zonedToUtc('2026-11-04', '11:00', tz) }],
  durationMin: 60, bufferMin: 15, stepMin: 30, minNoticeHours: 2, windowDays: 90, now,
});
eq('slots', slots.map((s) => toTimeKey(s, tz)), ['09:00', '11:00']);
eq('stängd dag', computeSlots({ dateKey: '2026-11-08', tz, openingHours: settings.openingHours, busy: [], durationMin: 60, bufferMin: 0, stepMin: 30, minNoticeHours: 0, windowDays: 90, now }).length, 0);

const s2 = getSettings({});
const start = new Date('2026-11-10T17:00:00Z');
eq('kurs i tid', decideCancellation({ kind: 'course', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-01T00:00:00Z') }).refund, 'money');
eq('kurs sent', decideCancellation({ kind: 'course', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-05T00:00:00Z') }).refund, 'none');
eq('kurs startad', decideCancellation({ kind: 'course', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-11T00:00:00Z') }).allowed, false);
eq('pass 25h', decideCancellation({ kind: 'class', status: 'confirmed', firstStart: start, settings: { ...s2, refundMode: 'credit' }, now: new Date('2026-11-09T15:00:00Z') }).refund, 'credit');

const ics = buildIcs([{ uid: 'a@x', start, end: new Date(start.getTime() + 3600e3), title: 'Yin, yoga; test', location: 'Storgatan 1' }], 'Studio');
eq('ics', ics.includes('DTSTART:20261110T170000Z') && ics.includes(String.raw`SUMMARY:Yin\, yoga\; test`), true);

eq('kr', formatKr(180000).replace(/\s/g, ' '), '1 800 kr');
eq('kr öre', formatKr(12345).replace(/\s/g, ' '), '123,45 kr');
eq('parse', parseKr('1 800,50'), 180050);
eq('moms 6', vatIncluded(10600, 6), 600);
eq('vars', renderVars('Hej {{fornamn}} på {{ studio }}!{{okand}}', { fornamn: 'Anna', studio: 'X' }), 'Hej Anna på X!');
const mail = renderEmail({ studioName: 'S', accent: '#123456', bodyText: 'Hej <b>', blocks: [{ type: 'button', label: 'Gå', url: 'https://x' }], footer: 'f' });
eq('escape', mail.html.includes('Hej &lt;b&gt;'), true);

// Egna tider per behandling
{
  const now2 = new Date('2026-12-01T06:00:00Z');
  const c = ['2026-12-01T08:00:00Z', '2026-12-01T09:00:00Z', '2026-12-01T09:30:00Z', '2026-12-01T07:00:00Z', '2026-12-01T09:00:00Z', '2027-06-01T09:00:00Z'].map((x) => new Date(x));
  const res = filterServiceSlots({
    candidates: c,
    busy: [{ start: new Date('2026-12-01T10:30:00Z'), end: new Date('2026-12-01T11:30:00Z') }],
    durationMin: 60, bufferMin: 15, minNoticeHours: 2, windowDays: 90, now: now2,
  });
  // 07:00 för tidigt (2 h framförhållning), 09:30 krockar med 10:30 (60 min + 15 min paus), 09:00 dubblett, 2027 utanför fönstret.
  eq('behandlingstider filtreras', res.map((d) => d.toISOString()), ['2026-12-01T08:00:00.000Z', '2026-12-01T09:00:00.000Z']);
}
eq('obetald bokning: fri avbokning', decideCancellation({ kind: 'appointment', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-10T16:00:00Z'), paid: false }).allowed, true);
eq('obetald bokning: ingen återbetalningstext', decideCancellation({ kind: 'class', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-10T16:00:00Z'), paid: false }).reason.includes('återbetal'), false);
eq('obetald kurs efter start: nej', decideCancellation({ kind: 'course', status: 'confirmed', firstStart: start, settings: s2, now: new Date('2026-11-11T00:00:00Z'), paid: false }).allowed, false);
eq('betalläge standard = ingen', getSettings({}).paymentMode, 'none');
eq('gammal inställning ignoreras', getSettings({ paymentProvider: 'swish' }).paymentMode, 'none');
eq('ogiltigt läge', getSettings({ paymentMode: 'xyz' }).paymentMode, 'none');
eq('betaltext utan betalning', payLabel(getSettings({})), '');
eq('betaltext swish', payLabel(getSettings({ paymentMode: 'swish' })), 'Swish');

// Synlighet: klangskålspasset 12 jan ska synas när det är 35 dagar bort.
{
  const nowV = new Date('2026-12-08T12:20:00Z');
  const base: any = { id: 'x', kind: 'class', status: 'scheduled', series_id: null, starts_at: '2027-01-12T17:00:00Z', ends_at: '2027-01-12T18:00:00Z' };
  eq('pass 35 dagar bort syns (90 dagar)', sessionVisibility(base, getSettings({}), null, nowV).visible, true);
  const far = sessionVisibility({ ...base, starts_at: '2027-04-20T17:00:00Z' }, getSettings({}), null, nowV);
  eq('pass 133 dagar bort syns inte', far.visible, false);
  console.log('     ', far.text);
  eq('kort fönster', sessionVisibility(base, getSettings({ bookingWindowDays: 28 }), null, nowV).visible, false);
  eq('blockerad', sessionVisibility({ ...base, kind: 'block' }, getSettings({}), null, nowV).visible, false);
  eq('inställt', sessionVisibility({ ...base, status: 'cancelled' }, getSettings({}), null, nowV).visible, false);
  eq('kurs långt fram syns', sessionVisibility({ ...base, kind: 'course', series_id: 's', starts_at: '2027-06-01T17:00:00Z' }, getSettings({}), { status: 'active' } as any, nowV).visible, true);
  eq('redan börjat', sessionVisibility({ ...base, starts_at: '2026-12-08T12:00:00Z' }, getSettings({}), null, nowV).visible, false);
  eq('fönster 90 d', Math.round((windowEnd(getSettings({}), nowV).getTime() - nowV.getTime()) / 86400_000), 90);
}
console.log(fails ? `\n${fails} FAIL` : '\nALLA TESTER OK');
process.exit(fails ? 1 : 0);
