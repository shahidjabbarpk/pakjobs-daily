import type { Job } from './types';

const DAY = 86_400_000;

/** End of the last day in Pakistan time (UTC+5). */
export function deadlineMs(job: Job): number | null {
  if (!job.lastDate) return null;
  return Date.parse(`${job.lastDate}T23:59:59+05:00`);
}

export function daysLeft(job: Job, now = Date.now()): number | null {
  const end = deadlineMs(job);
  if (end == null) return null;
  return Math.floor((end - now) / DAY);
}

export type Urgency = 'closed' | 'today' | 'urgent' | 'soon' | 'ok' | 'open';

export function urgency(job: Job, now = Date.now()): Urgency {
  const end = deadlineMs(job);
  if (end == null) return 'open';
  if (end < now) return 'closed';
  const d = Math.floor((end - now) / DAY);
  if (d === 0) return 'today';
  if (d <= 3) return 'urgent';
  if (d <= 7) return 'soon';
  return 'ok';
}

export function isNew(job: Job, now = Date.now()): boolean {
  return now - Date.parse(job.firstSeen) < DAY;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function prettyDate(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function initials(name: string): string {
  return name
    .replace(/\b(of|the|and|for|&)\b/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** Progress of the application window, 0..1 (used for the deadline bar). */
export function windowProgress(job: Job, now = Date.now()): number {
  const end = deadlineMs(job);
  if (end == null) return 0;
  const start = Date.parse(job.postedDate ? `${job.postedDate}T00:00:00+05:00` : job.firstSeen);
  if (end <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

export function sortJobs(jobs: Job[], by: 'newest' | 'deadline'): Job[] {
  const copy = [...jobs];
  if (by === 'deadline') {
    const far = Number.MAX_SAFE_INTEGER;
    const now = Date.now();
    copy.sort((a, b) => {
      const ea = deadlineMs(a) ?? far;
      const eb = deadlineMs(b) ?? far;
      // closed jobs sink to the bottom
      return (ea < now ? far : ea) - (eb < now ? far : eb);
    });
  } else {
    copy.sort((a, b) =>
      (b.postedDate ?? b.firstSeen).localeCompare(a.postedDate ?? a.firstSeen) || b.firstSeen.localeCompare(a.firstSeen));
  }
  return copy;
}

/** 0300-1234567 -> 923001234567 (for wa.me links). */
export function toIntl(n: string): string {
  const d = n.replace(/\D/g, '');
  return d.startsWith('0') ? `92${d.slice(1)}` : d;
}

/** Normalises a scraped URL for opening/loading; decodeURI throws on stray '%', so fall back to the raw string. */
export function safeUrl(url: string): string {
  try {
    return encodeURI(decodeURI(url));
  } catch {
    return url.replace(/ /g, '%20');
  }
}

// Title/qualification only: descriptions mention "engineering" departments for peons and drivers too.
const ENGINEERING = /engineer|engineering|\bB\.?\s?E\b|\bDAE\b|\bSDO\b|technician|draftsman|surveyor|electrician|mechanic|\bcivil\b|electrical|mechanical|electronics|software|developer|programmer|network admin/i;

/** Jobs for engineers, sub-engineers (DAE) and technicians - the Engineers service on Home. */
export function isEngineeringJob(job: Job): boolean {
  return ENGINEERING.test(`${job.title} | ${job.qualification ?? ''}`);
}

/** Jobs posted longer ago than this are dropped, whatever their last date says (checklist #14). */
export const MAX_AGE_DAYS = 60;

/** Whole days since the job was advertised (posted date, else when the detector first saw it). */
export function ageDays(job: Job, now = Date.now()): number {
  const at = job.postedDate ? Date.parse(`${job.postedDate}T00:00:00+05:00`) : Date.parse(job.firstSeen);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.floor((now - at) / DAY));
}

/** Never listed: past its last date, or posted over MAX_AGE_DAYS ago. */
export function isStale(job: Job, now = Date.now()): boolean {
  return urgency(job, now) === 'closed' || ageDays(job, now) > MAX_AGE_DAYS;
}

/** Portal text tidied for display: no list numbering ("i:", "2)"), no blank or repeated lines. */
export function cleanDescription(text: string): string[] {
  const lines = text.split('\n')
    .map((l) => l.replace(/^\s*(?:[ivx]{1,4}|\d{1,2}|[a-z])\s*[.:)]\s+/i, '').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1);
  return [...new Set(lines)];
}

/** "Posted today" / "Posted yesterday" / "Posted 5 days ago", the same everywhere. */
export function postedAgo(job: Job, t: (k: any) => string): string {
  const d = ageDays(job);
  if (d === 0) return t('agoToday');
  if (d === 1) return t('agoYesterday');
  return t('agoDays').replace('{n}', String(d));
}

/** Date-posted filter values used by Search. */
export const DATE_FILTERS = [
  { days: 1, key: 'last24h' },
  { days: 3, key: 'last3Days' },
  { days: 7, key: 'last7Days' },
  { days: 30, key: 'last30Days' },
] as const;
