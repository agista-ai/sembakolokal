export type IndonesiaZoneLabel = 'WIB' | 'WITA' | 'WIT';

export interface StoreHoursEvaluation {
  isOpen: boolean | null;
  zoneLabel: IndonesiaZoneLabel;
  currentTimeLabel: string;
  scheduleType: '24_jam' | 'jadwal' | 'tutup_teks' | 'custom';
}

function detectZone(jamOperasional: string): { label: IndonesiaZoneLabel; timeZone: string } {
  const upper = jamOperasional.toUpperCase();
  if (/\bWITA\b/.test(upper)) {
    return { label: 'WITA', timeZone: 'Asia/Makassar' };
  }
  if (/\bWIT\b/.test(upper)) {
    return { label: 'WIT', timeZone: 'Asia/Jayapura' };
  }
  return { label: 'WIB', timeZone: 'Asia/Jakarta' };
}

export function getMinutesInIndonesiaZone(
  timeZone: string,
  date: Date = new Date(),
): { minutes: number; formatted: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const mRaw = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const h = Number.isFinite(hRaw) ? (hRaw === 24 ? 0 : hRaw) : 0;
  const m = Number.isFinite(mRaw) ? mRaw : 0;

  return {
    minutes: h * 60 + m,
    formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}

function parseClockToMinutes(hourStr: string, minStr: string): number | null {
  const h = Number(hourStr);
  const m = Number(minStr);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  if (h === 24 && m === 0) return 24 * 60;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function parseStoreHours(
  jamOperasional: string,
  now: Date = new Date(),
): StoreHoursEvaluation {
  const raw = (jamOperasional || '').trim();
  const { label: zoneLabel, timeZone } = detectZone(raw);
  const { minutes: nowMinutes, formatted: currentTimeLabel } = getMinutesInIndonesiaZone(
    timeZone,
    now,
  );

  if (!raw) {
    return { isOpen: null, zoneLabel, currentTimeLabel, scheduleType: 'custom' };
  }

  const lower = raw.toLowerCase();

  if (/\b24\s*jam\b/i.test(lower)) {
    return { isOpen: true, zoneLabel, currentTimeLabel, scheduleType: '24_jam' };
  }

  const rangeMatch = raw.match(
    /(\d{1,2})\s*[:.]\s*(\d{2})\s*(?:-|–|—|s\/d|sd|sampai|hingga)\s*(\d{1,2})\s*[:.]\s*(\d{2})/i,
  );

  if (rangeMatch) {
    const startMinutes = parseClockToMinutes(rangeMatch[1], rangeMatch[2]);
    const endMinutes = parseClockToMinutes(rangeMatch[3], rangeMatch[4]);

    if (startMinutes !== null && endMinutes !== null) {
      if (
        (startMinutes === 0 && endMinutes === 24 * 60) ||
        (startMinutes === endMinutes && /\b24\b/.test(lower))
      ) {
        return { isOpen: true, zoneLabel, currentTimeLabel, scheduleType: '24_jam' };
      }

      const isOpen =
        endMinutes > startMinutes
          ? nowMinutes >= startMinutes && nowMinutes < endMinutes
          : nowMinutes >= startMinutes || nowMinutes < endMinutes;

      return { isOpen, zoneLabel, currentTimeLabel, scheduleType: 'jadwal' };
    }
  }

  if (/\b(tutup|libur)\b/i.test(lower) && !/\bbuka\b/i.test(lower)) {
    return { isOpen: false, zoneLabel, currentTimeLabel, scheduleType: 'tutup_teks' };
  }

  return { isOpen: null, zoneLabel, currentTimeLabel, scheduleType: 'custom' };
}

export function computeEffectiveOpenStatus(
  jamOperasional: string,
  aktifBeroperasi: boolean,
  now: Date = new Date(),
): boolean {
  if (!aktifBeroperasi) return false;
  const parsed = parseStoreHours(jamOperasional, now);
  return parsed.isOpen !== null ? parsed.isOpen : true;
}
