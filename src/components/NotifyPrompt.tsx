import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { registerBackgroundDetector } from '@/lib/background';
import { useI18n } from '@/lib/i18n';
import { setupNotifications } from '@/lib/notify';
import { useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { Icon, Tap } from './ui';

const AFTER_USE_MS = 2 * 60_000;
const SNOOZE_MS = 3 * 86_400_000;
const launchedAt = Date.now();

/** The user just asked for an alert: explain and ask now. */
export const askNotifications = () => useApp.getState().set({ notifWanted: true });

/** "Allow job alerts?" after about two minutes of use; "Not now" keeps it away for three days. */
export function NotifyPrompt() {
  const c = useTheme();
  const { t, tf } = useI18n();
  const onboarded = useApp((s) => s.onboarded);
  const notify = useApp((s) => s.notify);
  const usageMs = useApp((s) => s.usageMs);
  const snoozedAt = useApp((s) => s.notifSnoozedAt);
  const set = useApp((s) => s.set);
  const wanted = useApp((s) => s.notifWanted);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' || !wanted) return;
    set({ notifWanted: false });
    Notifications.getPermissionsAsync().then((p) => { if (!p.granted) setVisible(true); }).catch(() => {});
  }, [wanted, set]);

  useEffect(() => {
    if (Platform.OS === 'web' || visible || !onboarded || !notify || usageMs < AFTER_USE_MS) return;
    // not right on opening, even for people who used the app before
    if (Date.now() - launchedAt < 55_000 || (snoozedAt && Date.now() - snoozedAt < SNOOZE_MS)) return;
    Notifications.getPermissionsAsync().then((p) => { if (!p.granted) setVisible(true); }).catch(() => {});
  }, [onboarded, notify, usageMs, snoozedAt, visible]);

  const later = () => { set({ notifSnoozedAt: Date.now() }); setVisible(false); };
  const allow = async () => {
    later();
    const before = await Notifications.getPermissionsAsync().catch(() => null);
    if (before && !before.canAskAgain) { Linking.openSettings().catch(() => {}); return; }
    if (await setupNotifications().catch(() => false)) registerBackgroundDetector().catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={later}>
      <View style={styles.backdrop}>
        <View style={[styles.box, { backgroundColor: c.bg }]}>
          <View style={[styles.icon, { backgroundColor: c.primarySoft }]}><Icon name="bell-ring-outline" size={34} color={c.primary} /></View>
          <Text style={[tf('bold'), styles.title, { color: c.text }]}>{t('notifAskTitle')}</Text>
          <Text style={[tf(), styles.body, { color: c.sub }]}>{t('notifAskBody')}</Text>
          <Tap onPress={allow} style={[styles.allow, { backgroundColor: c.primary }]}>
            <Text style={[tf('bold'), { color: '#fff', fontSize: 18 }]}>{t('allow')}</Text>
          </Tap>
          <Tap onPress={later} style={styles.later}>
            <Text style={[tf(), { color: c.faint, fontSize: 13 }]}>{t('notNow')}</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: { alignSelf: 'stretch', borderRadius: 24, padding: 22, alignItems: 'center', gap: 10 },
  icon: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, textAlign: 'center' },
  body: { fontSize: 13.5, textAlign: 'center', lineHeight: 21 },
  allow: { alignSelf: 'stretch', height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  later: { paddingVertical: 8, paddingHorizontal: 20 },
});
