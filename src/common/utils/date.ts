/**
 * Day boundaries depend on the learner's time zone, while every instant is
 * stored in UTC. These helpers convert between the two with `Intl`, so the
 * application needs no date library.
 */

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function partsOf(instant: Date, timeZone: string): ZonedParts {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

/** How far the zone's wall clock runs ahead of UTC at `instant`, in milliseconds. */
function offsetAt(instant: Date, timeZone: string): number {
  const parts = partsOf(instant, timeZone);
  const wallClock = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wallClock - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Local midnight of a calendar date. `Date.UTC` normalizes a day outside the month. */
function localMidnight(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Date {
  const asUtc = Date.UTC(year, month - 1, day);
  return new Date(asUtc - offsetAt(new Date(asUtc), timeZone));
}

const pad = (value: number): string => String(value).padStart(2, '0');

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The calendar date of `instant` in `timeZone`, as `YYYY-MM-DD`. */
export function toLocalDate(instant: Date, timeZone: string): string {
  const { year, month, day } = partsOf(instant, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** The wall-clock time of `instant` in `timeZone`, as `HH:mm`. */
export function toLocalTime(instant: Date, timeZone: string): string {
  const { hour, minute } = partsOf(instant, timeZone);
  return `${pad(hour)}:${pad(minute)}`;
}

/** The instant at which the local day containing `instant` begins. */
export function startOfLocalDay(instant: Date, timeZone: string): Date {
  const { year, month, day } = partsOf(instant, timeZone);
  return localMidnight(year, month, day, timeZone);
}

/** The start of the local day `days` after the one that begins at `dayStart`. */
export function addLocalDays(
  dayStart: Date,
  days: number,
  timeZone: string,
): Date {
  const { year, month, day } = partsOf(dayStart, timeZone);
  return localMidnight(year, month, day + days, timeZone);
}
