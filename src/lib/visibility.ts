// Vad syns för kunderna? Ren logik – testbar utan databas.
import { StudioSettings } from './settings';
import { Series, Session } from './types';

/** Hur långt fram kunderna ser och kan boka. Samma gräns överallt. */
export function windowEnd(settings: StudioSettings, now = new Date()): Date {
  const days = Math.max(1, Math.min(settings.bookingWindowDays || 90, 365));
  return new Date(now.getTime() + days * 86400_000);
}

export type Visibility = { visible: boolean; text: string };

/** Syns det här passet för kunderna? Och om inte – varför? (för adminpanelen) */
export function sessionVisibility(
  s: Session,
  settings: StudioSettings,
  series: Series | null = null,
  now = new Date(),
): Visibility {
  const start = new Date(s.starts_at);
  if (s.kind === 'block') return { visible: false, text: 'Blockerad tid – syns aldrig för kunder' };
  if (s.status === 'cancelled') return { visible: false, text: 'Inställt – syns inte för kunder' };
  if (s.kind === 'appointment') return { visible: false, text: 'Bokad behandling' };
  if (s.kind === 'course' || s.series_id) {
    if (series && series.status !== 'active') return { visible: false, text: 'Kursen är inställd – syns inte' };
    if (start.getTime() <= now.getTime()) return { visible: false, text: 'Tillfället har redan varit' };
    return { visible: true, text: 'Syns på bokningssidan under Kurser' };
  }
  if (start.getTime() <= now.getTime()) return { visible: false, text: 'Passet har redan börjat' };
  const end = windowEnd(settings, now);
  if (start.getTime() >= end.getTime()) {
    const from = new Date(start.getTime() - (end.getTime() - now.getTime()));
    const d = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long' }).format(from);
    return {
      visible: false,
      text: `Syns på bokningssidan från ${d} (kunder kan boka ${settings.bookingWindowDays} dagar fram – ändras under Inställningar)`,
    };
  }
  return { visible: true, text: 'Syns på bokningssidan' };
}

