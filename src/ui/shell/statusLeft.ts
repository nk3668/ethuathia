import { STATUSES } from '../../content';

/** How long a status has to run, as shown beside it: its turns and `unit`, or "until spent" (ETH-306). */
export function statusLeft(statusId: string, remaining: number, unit = ''): string {
  if (STATUSES.has(statusId) && STATUSES.get(statusId).untilSpent === true) return 'until spent';
  return `${remaining}${unit}`;
}
