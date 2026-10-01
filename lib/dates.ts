// Datas M4T — SEMPRE Europe/Lisbon, nunca UTC.

import { toZonedTime } from "date-fns-tz";

const TZ = "Europe/Lisbon";

/** "now" no fuso de Lisboa. */
export function nowInLisbon(): Date {
  return toZonedTime(new Date(), TZ);
}

/** Data de hoje em "YYYY-MM-DD" no fuso de Lisboa (formato para colunas date da DB). */
export function todayStr(): string {
  return new Date().toLocaleDateString("sv", { timeZone: TZ });
}
