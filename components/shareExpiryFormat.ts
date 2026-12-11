export function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) return "Expired";

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    const secs = Math.max(1, Math.ceil(diffMs / 1000));
    return `Expires in ${secs} s`;
  }

  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;

  if (days >= 7) {
    return `Expires on ${new Date(expiresAtIso).toLocaleString()}`;
  }
  if (days > 0) {
    return hours > 0 ? `Expires in ${days} d ${hours} h` : `Expires in ${days} d`;
  }
  if (hours > 0) {
    return mins > 0 ? `Expires in ${hours} h ${mins} min` : `Expires in ${hours} h`;
  }
  return `Expires in ${mins} min`;
}
