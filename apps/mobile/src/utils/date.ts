// JS Date#getTimezoneOffset returns negative values east of UTC (e.g. -420 for UTC+7).
export function getDeviceTimezoneOffsetMinutes(): number {
  return -new Date().getTimezoneOffset();
}

export function toYearMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTimeHHmm(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) {
    return '--:--';
  }
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatWorkDuration(
  clockInIso: string | null | undefined,
  clockOutIso: string | null | undefined,
  isEn = false,
): string {
  if (!clockInIso || !clockOutIso) {
    return '-';
  }
  const startMs = new Date(clockInIso).getTime();
  const endMs = new Date(clockOutIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return '-';
  }

  const totalMinutes = Math.floor((endMs - startMs) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return isEn ? `${hours}h ${minutes}m` : `${hours}j ${minutes}m`;
}
