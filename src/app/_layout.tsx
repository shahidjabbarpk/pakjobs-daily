import '@/lib/background'; // defines the background task at module scope
import { NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold } from '@expo-google-fonts/noto-nastaliq-urdu';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, useFonts } from '@expo-google-fonts/poppins';
import * as Notifications from 'expo-notifications';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { startAds } from '@/lib/ads';
import { track } from '@/lib/analytics';
import { startUsageTimer } from '@/lib/engagement';
import { registerBackgroundDetector } from '@/lib/background';
import { isAdmin } from '@/lib/community';
import { refreshJobs } from '@/lib/feed';
import { refreshUpdates } from '@/lib/updates';
import { NotifyPrompt } from '@/components/NotifyPrompt';
import { prepareNotifications } from '@/lib/notify';
import { useApp, waitForHydration } from '@/lib/store';
import { useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// a screen opened from a notification or link still has Home underneath, so Back works
export const unstable_settings = { initialRouteName: '(tabs)' };

// one tap = one screen: a double tap must not open the same page twice
const push = router.push.bind(router);
let lastPush = { key: '', at: 0 };
router.push = (href, options) => {
  // `n` is a per-tap stamp (see search.tsx), so it is left out of the comparison
  const key = JSON.stringify(href, (k, v) => (k === 'n' ? undefined : v));
  if (key === lastPush.key && Date.now() - lastPush.at < 800) return;
  lastPush = { key, at: Date.now() };
  push(href, options);
};

function useNotificationTaps(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const openJob = (r: Notifications.NotificationResponse | null) => {
      const data = r?.notification.request.content.data;
      // handled once: otherwise the same tap re-opens the job whenever the app restarts its JS
      if (r) {
        Notifications.clearLastNotificationResponse();
        track('notification_open', { kind: typeof data?.jobId === 'string' ? 'job' : 'other' });
      }
      if (typeof data?.jobId === 'string') router.push(`/job/${data.jobId}`);
      else if (typeof data?.screen === 'string') router.push(data.screen as any);
      // "N new jobs" opens exactly those jobs
      else if (Array.isArray(data?.jobIds)) router.push({ pathname: '/search', params: { ids: data.jobIds.join(','), n: String(Date.now()) } });
      else if (r) router.push({ pathname: '/search', params: { fresh: '1', n: String(Date.now()) } });
    };
    // cold start from a notification tap, then taps while running
    Notifications.getLastNotificationResponseAsync().then(openJob).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(openJob);
    return () => sub.remove();
  }, [enabled]);
}

const RESUME_REFRESH_GAP_MS = 30 * 60 * 1000;

/**
 * Coming back to the app refreshes quietly once the list is over 30 minutes old. The old list stays
 * on screen meanwhile (ingest swaps it only when the new feed is in).
 */
function useAutoRefresh(enabled: boolean) {
  const state = useRef(AppState.currentState);
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (next) => {
      const wasAway = state.current !== 'active';
      state.current = next;
      const { lastChecked } = useApp.getState();
      if (next !== 'active' || !wasAway || (lastChecked && Date.now() - Date.parse(lastChecked) < RESUME_REFRESH_GAP_MS)) return;
      refreshJobs().catch(() => {});
      refreshUpdates().catch(() => {});
    });
    return () => sub.remove();
  }, [enabled]);
}

export default function RootLayout() {
  const c = useTheme();
  const [loaded] = useFonts({
    Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold,
    NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold,
  });

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  const [hydrated, setHydrated] = useState(false);
  const onboarded = useApp((s) => s.onboarded);
  const segments = useSegments();

  useEffect(() => {
    waitForHydration().then(() => {
      setHydrated(true);
      // fresh jobs + private posts on every launch; admin flag for the moderation panel
      refreshJobs().catch(() => {});
      refreshUpdates().catch(() => {});
      isAdmin().then((admin) => useApp.getState().set({ admin })).catch(() => {});
      if (Platform.OS === 'web') return;
      startAds();
      startUsageTimer();
      // alerts are ON by default; the permission popup comes later (NotifyPrompt)
      prepareNotifications()
        .catch(() => {})
        .then(() => registerBackgroundDetector())
        .catch(() => {});
    });
  }, []);

  const ready = loaded && hydrated;
  useAutoRefresh(hydrated);
  useNotificationTaps(ready && onboarded);
  useEffect(() => {
    if (ready && !onboarded && segments[0] !== 'onboarding') router.replace('/onboarding');
  }, [ready, onboarded, segments]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      {/* no <StatusBar> component here: it re-applied its style on every navigation and hid the clock
          on white screens. Each screen sets its own style with useStatusBar(). */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="job/[id]" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="post-job" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="my-posts" />
        <Stack.Screen name="admin" />
        <Stack.Screen name="updates" />
        <Stack.Screen name="prep" />
        <Stack.Screen name="quiz/[subject]" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="cv" />
        <Stack.Screen name="exam/[key]" />
        <Stack.Screen name="past-papers" />
        <Stack.Screen name="paper" />
      </Stack>
      <NotifyPrompt />
    </GestureHandlerRootView>
  );
}
