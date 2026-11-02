// Datas M4T — SEMPRE Europe/Lisbon, nunca UTC.

import { toZonedTime } from "date-fns-tz";

const TZ = "Europe/Lisbon";

/** "now" no fuso de Lisboa. */
export function nowInLisbon(): Date {
  return toZonedTime(new Date(), TZ);
}

/** "02/11/2026, 14:05" no fuso de Lisboa, a partir de um ISO/timestamptz. */
export function formatDateTimeLisbon(iso: string): string {
  return new Date(iso).toLocaleString("pt-PT", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Data de hoje em "YYYY-MM-DD" no fuso de Lisboa (formato para colunas date da DB). */
export function todayStr(): string {
  return new Date().toLocaleDateString("sv", { timeZone: TZ });
}
