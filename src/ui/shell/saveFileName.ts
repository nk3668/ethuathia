/** `ethuathia-save-2026-11-17-1405.json`, for an exported save. */
export function saveFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `ethuathia-save-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}
