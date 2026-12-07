export interface FactEvent {
  readonly episodeId: string;
  readonly factName: string;
  readonly amountUsd: number;
  readonly effectiveDate: string;
}

export interface FactWindow extends FactEvent {
  readonly valueLabel: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly windowLabel: string;
}

export type FactQueryResult =
  | {
      readonly status: "found";
      readonly asOfDate: string;
      readonly fact: FactWindow;
    }
  | {
      readonly status: "empty";
      readonly asOfDate: string;
      readonly label: "No fact yet";
      readonly firstEffectiveDate: string | null;
      readonly firstEpisodeId: string | null;
    }
  | {
      readonly status: "invalid";
      readonly asOfDate: string;
      readonly message: string;
    };

export type WindowStatus = "active" | "superseded" | "future" | "unknown";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  if (year < 1 || month < 1 || month > 12) {
    return false;
  }
  return day >= 1 && day <= daysInMonth(year, month);
}

export function buildValidityWindows(
  events: readonly FactEvent[],
): readonly FactWindow[] {
  const ordered = [...events].sort((left, right) => {
    if (left.effectiveDate < right.effectiveDate) return -1;
    if (left.effectiveDate > right.effectiveDate) return 1;
    return 0;
  });

  return ordered.map((event, index) => {
    const next = ordered[index + 1];
    const validUntil = next ? next.effectiveDate : null;
    const windowLabel = validUntil
      ? `[${event.effectiveDate}, ${validUntil})`
      : `[${event.effectiveDate}, open)`;

    return {
      ...event,
      valueLabel: `${event.amountUsd} USD`,
      validFrom: event.effectiveDate,
      validUntil,
      windowLabel,
    };
  });
}

export const SPENDING_LIMIT_EVENTS: readonly FactEvent[] = [
  {
    episodeId: "ep-1",
    factName: "Synthetic spending limit",
    amountUsd: 500,
    effectiveDate: "2026-03-10",
  },
  {
    episodeId: "ep-2",
    factName: "Synthetic spending limit",
    amountUsd: 1200,
    effectiveDate: "2026-03-20",
  },
];

export const SPENDING_LIMIT_WINDOWS: readonly FactWindow[] =
  buildValidityWindows(SPENDING_LIMIT_EVENTS);

export const DEFAULT_AS_OF_DATE = "2026-03-20";

export const SAMPLE_DATES = [
  { date: "2026-03-09", label: "2026-03-09 · Before first" },
  { date: "2026-03-10", label: "2026-03-10 · ep-1 start" },
  { date: "2026-03-19", label: "2026-03-19 · ep-1 last day" },
  { date: "2026-03-20", label: "2026-03-20 · ep-2 start" },
] as const;

export function queryFactAsOf(
  asOfDate: string,
  windows: readonly FactWindow[] = SPENDING_LIMIT_WINDOWS,
): FactQueryResult {
  if (!isValidIsoDate(asOfDate)) {
    return {
      status: "invalid",
      asOfDate,
      message: "Enter a valid YYYY-MM-DD date to resolve the fact.",
    };
  }

  const matched = windows.find(
    (window) =>
      asOfDate >= window.validFrom &&
      (window.validUntil === null || asOfDate < window.validUntil),
  );

  if (matched) {
    return {
      status: "found",
      asOfDate,
      fact: matched,
    };
  }

  return {
    status: "empty",
    asOfDate,
    label: "No fact yet",
    firstEffectiveDate: windows[0]?.validFrom ?? null,
    firstEpisodeId: windows[0]?.episodeId ?? null,
  };
}

export function getWindowStatusAsOf(
  window: FactWindow,
  asOfDate: string,
): WindowStatus {
  if (!isValidIsoDate(asOfDate)) {
    return "unknown";
  }
  if (asOfDate < window.validFrom) {
    return "future";
  }
  if (window.validUntil !== null && asOfDate >= window.validUntil) {
    return "superseded";
  }
  return "active";
}
