import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import seed from '../data/seed.json';
import bundledPapers from '../../data/papers.json';
import { isStale } from './format';
import { Storage } from './kv';
import type { Lang } from './i18n';
import type { Category, Feed, Job, Paper, Profile, Update } from './types';
import type { CvData } from './cv';

export const ALL_CATEGORIES: Category[] = ['govt', 'psc', 'armed', 'banking', 'police', 'education', 'health', 'it', 'private'];

interface AppState {
  jobs: Job[];
  updatedAt: string | null;   // feed generation time
  lastChecked: string | null; // last successful refresh on this device
  seenIds: string[];          // ids already notified/shown, for new-job detection
  saved: Record<string, Job>;
  reminders: Record<string, string>; // jobId -> scheduled notification id
  lang: Lang;
  theme: 'system' | 'light' | 'dark'; // 'system' is legacy and now means light
  notify: boolean;
  alertCategories: Category[];
  alertCity: string | null;
  updates: Update[];          // results / roll no slips / schedules
  papers: Paper[];            // official past papers, refreshed with the updates
  seenUpdateIds: string[];
  notifyUpdates: boolean;
  cv: CvData | null;
  quizBest: Record<string, number>; // subject -> best score %
  homeCity: string | null;    // user's district, picked on first launch
  profile: Profile | null;    // cached copy of the Firestore profile (name + WhatsApp)
  admin: boolean;
  batteryHintShown: boolean;
  onboarded: boolean;
  lastInterstitial: number;
  syncing: boolean;           // a job refresh is in flight (not persisted) - drives skeleton loaders
  updatesSyncing: boolean;    // same, for results / roll-no notices
  alertsSeenAt: number;       // last time the Alerts tab was opened; newer updates show a badge
  savesTotal: number;         // jobs ever saved, for the in-app review prompt (lib/engagement.ts)
  reviewAskedAt: number | null;
  homeCategories: Category[]; // picked in onboarding; Home's "For you" list. Empty = all categories
  homeScope: 'forYou' | 'all';
  notifAsked: boolean;        // the one automatic notification-permission prompt has been shown
  blockedUids: string[];      // users this person blocked: their comments are hidden (App Store guideline 1.2)
  usageMs: number;            // foreground time in the app, for the review prompt (lib/engagement.ts)
  catsAsked: boolean;         // user has answered "which jobs do you want?" (categories or All)
  notifSnoozedAt: number | null; // last answer to the "allow job alerts?" popup
  notifWanted: boolean;       // the user just set up an alert: show the popup now (not persisted)
  pendingAlerts: string[];    // matching new jobs waiting for the next digest
  jobAlertsAt: number[];      // when the recent job digests were sent
  noticeAlertAt: number;      // last results / roll-no alert

  /** Merge a fresh feed in; returns the jobs never seen before on this device. */
  ingest: (feed: Feed) => Job[];
  toggleSave: (job: Job) => boolean;
  set: (patch: Partial<AppState>) => void;
}

const seedFeed = seed as Feed;
// expired and old jobs never reach any screen: they are dropped here, not just hidden
const liveJobs = (list: Job[]) => list.filter((j) => !isStale(j));

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      jobs: liveJobs(seedFeed.jobs),
      updatedAt: seedFeed.updatedAt,
      lastChecked: null,
      seenIds: seedFeed.jobs.map((j) => j.id),
      saved: {},
      reminders: {},
      savesTotal: 0,
      reviewAskedAt: null,
      lang: deviceLang(),
      theme: 'light',
      notify: true,
      alertCategories: [...ALL_CATEGORIES],
      alertCity: null,
      updates: [],
      papers: bundledPapers.papers as Paper[],
      seenUpdateIds: [],
      notifyUpdates: true,
      cv: null,
      quizBest: {},
      homeCity: null,
      profile: null,
      admin: false,
      batteryHintShown: false,
      onboarded: false,
      lastInterstitial: 0,
      syncing: false,
      updatesSyncing: false,
      alertsSeenAt: Date.now(),
      homeCategories: [],
      homeScope: 'forYou',
      notifAsked: false,
      catsAsked: false,
      notifSnoozedAt: null,
      notifWanted: false,
      pendingAlerts: [],
      jobAlertsAt: [],
      noticeAlertAt: 0,
      usageMs: 0,
      blockedUids: [],

      ingest: (feed) => {
        const seen = new Set(get().seenIds);
        const live = liveJobs(feed.jobs);
        const fresh = live.filter((j) => !seen.has(j.id));
        // keep saved copies in sync with the latest data
        const saved = { ...get().saved };
        for (const j of feed.jobs) if (saved[j.id]) saved[j.id] = normalizeJob(j);
        const ids = feed.jobs.map((j) => j.id);
        set({
          jobs: live,
          updatedAt: feed.updatedAt,
          lastChecked: new Date().toISOString(),
          // remember ids for a while after they leave the feed so they never re-alert
          seenIds: [...new Set([...ids, ...get().seenIds])].slice(0, 3000),
          saved,
        });
        return fresh;
      },
      toggleSave: (job) => {
        const saved = { ...get().saved };
        const now = !saved[job.id];
        if (now) saved[job.id] = normalizeJob(job);
        else delete saved[job.id];
        set({ saved });
        return now;
      },
      set: (patch) => set(patch),
    }),
    {
      name: 'pakjobs-app',
      version: 2,
      migrate: (persisted: any, from) => {
        const s = persisted ?? {};
        if (from < 2) {
          // v1.0.7: new-job alerts are ON by default for everyone, and every install gets one
          // automatic permission prompt (most users skipped it in onboarding, so almost nobody had alerts)
          s.notify = true;
          s.notifAsked = false;
          // users from before v1.0.7 never picked categories: Home asks them once
          s.catsAsked = false;
          // older saved copies could miss fields JobCard / job detail read (crash when opened)
          const saved: Record<string, Job> = {};
          for (const [id, j] of Object.entries((s.saved ?? {}) as Record<string, Job>)) if (j && typeof j === 'object') saved[id] = normalizeJob({ ...j, id });
          s.saved = saved;
        }
        return s;
      },
      storage: createJSONStorage(() => Storage),
      // jobs have their own key (below): otherwise every small tap rewrote the whole job list
      partialize: ({ ingest, toggleSave, set, syncing, updatesSyncing, notifWanted, jobs, ...rest }) => rest,
    },
  ),
);

/** Urdu when the phone itself is in Urdu, otherwise English (checklist #4). */
function deviceLang(): Lang {
  try {
    return /^ur/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'ur' : 'en';
  } catch {
    return 'en';
  }
}

/** Fills the fields the UI relies on, so a half-saved or old job can never crash a screen. */
export function normalizeJob(j: Job): Job {
  return {
    ...j,
    title: j.title ?? '',
    organization: j.organization ?? '',
    category: (ALL_CATEGORIES.includes(j.category) ? j.category : 'govt') as Category,
    cities: Array.isArray(j.cities) ? j.cities : [],
    qualification: j.qualification ?? null,
    url: j.url ?? '',
    firstSeen: j.firstSeen ?? j.postedDate ?? new Date().toISOString(),
  };
}

const JOBS_KEY = 'pakjobs-jobs';
let storedJobs: Job[] | null = null; // the list as last written to disk
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let jobsLoaded: Promise<void> | null = null;

/** Writes the job list now if it changed (the background task calls this before the OS stops it). */
export async function flushJobs(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const { jobs } = useApp.getState();
  if (jobs === storedJobs) return;
  await Storage.setItem(JOBS_KEY, JSON.stringify(jobs));
  storedJobs = jobs;
}

function loadJobs(): Promise<void> {
  jobsLoaded ??= (async () => {
    try {
      const raw = await Storage.getItem(JOBS_KEY);
      const list = raw ? (JSON.parse(raw) as Job[]) : null;
      if (Array.isArray(list)) {
        storedJobs = list;
        useApp.setState({ jobs: liveJobs(list) });
      } else {
        await flushJobs(); // first run with the new key: moves the list out of the old settings blob
      }
    } catch {}
    useApp.subscribe((s, prev) => {
      if (s.jobs === prev.jobs) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { flushJobs().catch(() => {}); }, 1500);
    });
  })();
  return jobsLoaded;
}

/** Settings and the job list are both back from disk. */
export function waitForHydration(): Promise<void> {
  return settingsHydrated().then(loadJobs);
}

function settingsHydrated(): Promise<void> {
  if (useApp.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = useApp.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
  });
}
