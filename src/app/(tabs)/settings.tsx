import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthCard, isLoggedIn, useAuthUser } from '@/components/AuthCard';
import { CityPicker } from '@/components/CityPicker';
import { Dropdown } from '@/components/Dropdown';
import { ProfileForm } from '@/components/community';
import { askNotifications } from '@/components/NotifyPrompt';
import { Chip, confirmAction, Icon, type IconName, Tap, useStatusBar, useTabBarSpace } from '@/components/ui';
import { needsBatteryHelp, openBatterySettings } from '@/lib/battery';
import { track } from '@/lib/analytics';
import { PRIVACY_URL } from '@/lib/config';
import { openStoreListing, shareApp } from '@/lib/engagement';
import { currentUid, deleteAccount, ensureUser, signOutUser } from '@/lib/community';
import { refreshJobs } from '@/lib/feed';
import { useI18n } from '@/lib/i18n';
import { notifyNewJobs, setupNotifications } from '@/lib/notify';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

const SOURCES: [string, string, IconName][] = [
  ['National Jobs Portal', 'https://www.njp.gov.pk/', 'web'],
  ['PPSC', 'https://www.ppsc.gop.pk/', 'file-document-edit-outline'],
  ['FPSC', 'https://www.fpsc.gov.pk/', 'file-document-edit-outline'],
  ['KPPSC', 'https://www.kppsc.gov.pk/', 'file-document-edit-outline'],
  ['SPSC', 'https://spsc.gov.pk/', 'file-document-edit-outline'],
  ['BPSC', 'https://www.bpsc.gob.pk/', 'file-document-edit-outline'],
  ['NTS', 'https://www.nts.org.pk/', 'pencil-box-outline'],
  ['Join Pak Army', 'https://joinpakarmy.gov.pk/', 'shield-star-outline'],
  ['Join Pak Navy', 'https://www.joinpaknavy.gov.pk/', 'anchor'],
  ['Join PAF', 'https://www.joinpaf.gov.pk/', 'airplane'],
];

function ago(iso: string | null, t: (k: any) => string) {
  if (!iso) return '—';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return t('justNow');
  if (m < 60) return `${m} ${t('minAgo')}`;
  if (m < 48 * 60) return `${Math.round(m / 60)} ${t('hrAgo')}`;
  return `${Math.round(m / 1440)} ${t('dayAgo')}`;
}

export default function Settings() {
  useStatusBar('plain');
  const c = useTheme();
  const { t, tf, isUr } = useI18n();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const s = useApp();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [editProfile, setEditProfile] = useState(false);
  const [uid, setUid] = useState<string | null>(currentUid());
  const [copied, setCopied] = useState(false);
  const user = useAuthUser();
  const [login, setLogin] = useState(false);
  const logout = () => confirmAction(t('logoutQ'), user?.email ?? '', t('cancel'), t('logout'), async () => {
    await signOutUser().catch(() => {});
    s.set({ profile: null, admin: false });
    setUid(currentUid());
  });
  const [deleting, setDeleting] = useState(false);
  const confirmDelete = () =>
    Alert.alert(t('deleteAccount'), t('deleteAccountWarn'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteForever'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            if (!(await deleteAccount())) return;
            s.set({ profile: null, admin: false });
            setUid(currentUid());
            Alert.alert(t('deleteAccount'), t('accountDeleted'));
          } catch (e: any) {
            Alert.alert(t('deleteAccount'), e?.code === 'auth/requires-recent-login' ? t('deleteRelogin') : t('deleteFailed'));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  const copyId = async () => {
    const id = uid ?? (await ensureUser().catch(() => null));
    if (!id) return;
    setUid(id);
    await Clipboard.setStringAsync(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const checkNow = async () => {
    setChecking(true);
    setResult(null);
    try {
      const { fresh } = await refreshJobs();
      await notifyNewJobs(fresh);
      setResult(fresh.length ? `${fresh.length} ${t('foundNew')}` : t('upToDate'));
    } catch {
      setResult(t('offline'));
    } finally {
      setChecking(false);
    }
  };

  const toggleCat = (k: (typeof ALL_CATEGORIES)[number]) =>
    s.set({ alertCategories: s.alertCategories.includes(k) ? s.alertCategories.filter((x) => x !== k) : [...s.alertCategories, k] });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: tabSpace }}
      showsVerticalScrollIndicator={false}>
      <Text style={[styles.h1, tf('bold'), { color: c.text }, isUr && { textAlign: 'right' }]}>{t('profileTab')}</Text>

      <Card>
        <Label icon="translate" text={t('language')} />
        <View style={styles.segment}>
          {(['en', 'ur'] as const).map((l) => (
            <Tap key={l} onPress={() => s.set({ lang: l })}
              style={[styles.segBtn, { backgroundColor: s.lang === l ? c.primary : c.cardAlt }]}>
              <Text style={[l === 'ur' ? { fontFamily: font.urdu } : { fontFamily: font.semi }, styles.segText, { color: s.lang === l ? '#fff' : c.text }]}>
                {l === 'en' ? 'English' : 'اردو'}
              </Text>
            </Tap>
          ))}
        </View>
      </Card>

      <Card>
        <Label icon="map-marker-radius" text={t('pickCity')} />
        <CityPicker value={s.homeCity} onChange={(city) => { s.set({ homeCity: city, alertCity: city }); if (city) { track('alert_setup', { city, from: 'profile' }); askNotifications(); } }} />
      </Card>

      <Card>
        <Label icon="shield-account-outline" text={t('account')} />
        {isLoggedIn(user) ? (
          <>
          <View style={[styles.row, { backgroundColor: c.cardAlt }]}>
            <Icon name={user!.email?.endsWith('@gmail.com') ? 'google' : 'email-outline'} size={18} color={c.primary} />
            <Text style={[styles.rowText, { color: c.text }]} numberOfLines={1}>{user!.email ?? user!.name}</Text>
            <Tap onPress={logout} style={[styles.logout, { borderColor: c.danger + '55' }]}>
              <Text style={[tf('bold'), { color: c.danger, fontSize: 12.5 }]}>{t('logout')}</Text>
            </Tap>
          </View>
          <Tap onPress={confirmDelete} disabled={deleting} style={styles.deleteAcc}>
            {deleting ? <ActivityIndicator size="small" color={c.danger} /> : <Icon name="account-remove-outline" size={16} color={c.danger} />}
            <Text style={[tf('bold'), { color: c.danger, fontSize: 12.5 }]}>{t('deleteAccount')}</Text>
          </Tap>
          </>
        ) : login ? (
          <View style={{ marginHorizontal: -16, marginTop: -14 }}><AuthCard onDone={() => { setLogin(false); setUid(currentUid()); }} /></View>
        ) : (
          <>
            <Text style={[tf(), { color: c.sub, fontSize: 12.5, marginBottom: 10 }]}>{t('guestMode')}</Text>
            <Tap onPress={() => setLogin(true)} style={[styles.row, { backgroundColor: c.primary, justifyContent: 'center' }]}>
              <Icon name="login" size={18} color="#fff" />
              <Text style={[tf('bold'), { color: '#fff', fontSize: 14 }]}>{t('authLogin')} / {t('authSignup')}</Text>
            </Tap>
          </>
        )}
      </Card>

      <Card>
        <Label icon="account-circle-outline" text={t('profileTitle')} />
        {s.profile && !editProfile ? (
          <Tap onPress={() => setEditProfile(true)} style={[styles.row, { backgroundColor: c.cardAlt }]}>
            <Icon name="account" size={18} color={c.primary} />
            <Text style={[styles.rowText, { color: c.text }]}>{s.profile.name}{s.profile.whatsapp ? ` • ${s.profile.whatsapp}` : ''}</Text>
            <Icon name="pencil-outline" size={18} color={c.faint} />
          </Tap>
        ) : (
          <View style={{ marginHorizontal: -16, marginTop: -14 }}><ProfileForm onDone={() => setEditProfile(false)} /></View>
        )}
        <Tap onPress={() => router.push('/my-posts')} style={[styles.row, { backgroundColor: c.cardAlt, marginTop: 10 }]}>
          <Icon name="briefcase-account-outline" size={18} color={c.primary} />
          <Text style={[styles.rowText, tf(), { color: c.text }]}>{t('myPosts')}</Text>
          <Icon name="chevron-right" size={20} color={c.faint} />
        </Tap>
        <Tap onPress={() => router.push('/post-job')} style={[styles.row, { backgroundColor: c.cardAlt, marginTop: 10 }]}>
          <Icon name="briefcase-plus-outline" size={18} color={c.primary} />
          <Text style={[styles.rowText, tf(), { color: c.text }]}>{t('postJob')}</Text>
          <Icon name="chevron-right" size={20} color={c.faint} />
        </Tap>
        {s.admin && (
          <Tap onPress={() => router.push('/admin')} style={[styles.row, { backgroundColor: c.gold + '26', marginTop: 10 }]}>
            <Icon name="shield-crown-outline" size={18} color={c.gold} />
            <Text style={[styles.rowText, tf('bold'), { color: c.text }]}>{t('admin')}</Text>
            <Icon name="chevron-right" size={20} color={c.faint} />
          </Tap>
        )}
      </Card>

      <Card>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Label icon="bell-ring-outline" text={t('notifications')} />
            <Text style={[styles.hint, tf(), { color: c.sub }]}>{t('notificationsHint')}</Text>
          </View>
          <Switch
            value={s.notify}
            onValueChange={async (v) => {
              s.set({ notify: v });
              if (!v || Platform.OS === 'web') return;
              // switched on but Android blocks PakJobs (permission denied twice): send the user to the phone settings
              if (!(await setupNotifications().catch(() => false))) {
                Alert.alert(t('notifications'), t('notifBlocked'), [
                  { text: t('cancel'), style: 'cancel' },
                  { text: t('openSettings'), onPress: () => Linking.openSettings() },
                ]);
              }
            }}
            trackColor={{ true: c.primary, false: c.border }}
            thumbColor="#fff"
          />
        </View>
        {s.notify && (
          <Animated.View>
            <Text style={[styles.sub, tf('bold'), { color: c.sub }]}>{t('alertFor')}</Text>
            <View style={styles.wrap}>
              {ALL_CATEGORIES.map((k) => (
                <Chip key={k} label={t(`cat.${k}`)} active={s.alertCategories.includes(k)} onPress={() => toggleCat(k)} />
              ))}
            </View>
            <Text style={[styles.sub, tf('bold'), { color: c.sub }]}>{t('city')}</Text>
            <CityPicker value={s.alertCity} onChange={(v) => { s.set({ alertCity: v }); if (v) { track('alert_setup', { city: v, from: 'alerts' }); askNotifications(); } }} />
          </Animated.View>
        )}
      </Card>

      {needsBatteryHelp() && (
        <Card>
          <Label icon="battery-heart-variant" text={t('batteryTitle')} />
          <Text style={[styles.hint, tf(), { color: c.sub, marginTop: -4, marginBottom: 10 }]}>{t('batteryBody')}</Text>
          <Tap onPress={() => openBatterySettings()} style={[styles.checkBtn, { backgroundColor: c.warn }]}>
            <Icon name="cog-outline" size={18} color="#fff" />
            <Text style={[styles.checkText, tf('bold')]}>{t('batteryOpen')}</Text>
          </Tap>
        </Card>
      )}

      <Card>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Label icon="clipboard-text-clock-outline" text={t('updatesAlerts')} />
            <Text style={[styles.hint, tf(), { color: c.sub }]}>{t('updatesAlertsHint')}</Text>
          </View>
          <Switch value={s.notifyUpdates} onValueChange={(v) => s.set({ notifyUpdates: v })} trackColor={{ true: c.primary, false: c.border }} thumbColor="#fff" />
        </View>
      </Card>

      <Card>
        <View style={styles.between}>
          <View style={{ flex: 1 }}><Label icon="weather-night" text={t('darkMode')} /></View>
          <Switch value={s.theme === 'dark'} onValueChange={(v) => s.set({ theme: v ? 'dark' : 'light' })}
            trackColor={{ true: c.primary, false: c.border }} thumbColor="#fff" />
        </View>
      </Card>

      <Card>
        <Tap onPress={checkNow} disabled={checking} style={[styles.checkBtn, { backgroundColor: c.primary }]}>
          {checking ? <ActivityIndicator color="#fff" /> : <Icon name="radar" size={20} color="#fff" />}
          <Text style={[styles.checkText, tf('bold')]}>{checking ? t('checking') : t('checkNow')}</Text>
        </Tap>
        {result && <Animated.Text style={[styles.result, tf(), { color: c.primary }]}>{result}</Animated.Text>}
        <Text style={[styles.hint, tf(), { color: c.sub, textAlign: 'center', marginTop: 8 }]}>
          {t('lastChecked')}: {ago(s.lastChecked ?? s.updatedAt, t)}
        </Text>
      </Card>

      <Card>
        <Label icon="shield-check-outline" text={t('sources')} />
        {/* one dropdown instead of ten rows; picking a source opens its website */}
        <Dropdown label={t('sources')} icon="web" value={null}
          options={SOURCES.map(([name, url, icon]) => ({ value: url, label: name, icon }))}
          onChange={(url) => { if (url) WebBrowser.openBrowserAsync(url); }} />
      </Card>

      <Card>
        <Label icon="information-outline" text={t('disclaimerTitle')} />
        <Text style={[styles.disclaimer, tf(), { color: c.sub }]}>{t('disclaimer')}</Text>
        <Tap onPress={() => shareApp(t('shareAppMsg'))} style={[styles.row, { backgroundColor: c.cardAlt, marginTop: 12 }]}>
          <Icon name="share-variant-outline" size={18} color={c.primary} />
          <Text style={[styles.rowText, tf(), { color: c.text }]}>{t('shareApp')}</Text>
          <Icon name="chevron-right" size={18} color={c.faint} />
        </Tap>
        {Platform.OS === 'android' && (
          <Tap onPress={openStoreListing} style={[styles.row, { backgroundColor: c.cardAlt, marginTop: 8 }]}>
            <Icon name="star-outline" size={18} color={c.gold} />
            <Text style={[styles.rowText, tf(), { color: c.text }]}>{t('rateApp')}</Text>
            <Icon name="open-in-new" size={16} color={c.faint} />
          </Tap>
        )}
        <Tap onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} style={[styles.row, { backgroundColor: c.cardAlt, marginTop: 8 }]}>
          <Icon name="shield-lock-outline" size={18} color={c.primary} />
          <Text style={[styles.rowText, tf(), { color: c.text }]}>{t('privacy')}</Text>
          <Icon name="open-in-new" size={16} color={c.faint} />
        </Tap>
        <Tap onPress={copyId} haptic={false} style={{ marginTop: 12 }}>
          <Text style={[styles.version, { color: c.faint, marginTop: 0 }]} numberOfLines={1}>
            {t('yourId')}: {uid ?? '—'} {copied ? `✓ ${t('copied')}` : '⧉'}
          </Text>
        </Tap>
        <Text style={[styles.version, { color: c.faint }]}>PakJobs Daily v{Constants.expoConfig?.version}</Text>
      </Card>
    </ScrollView>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>{children}</View>;
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  const c = useTheme();
  const { tf, isUr } = useI18n();
  return (
    <View style={[styles.label, isUr && { flexDirection: 'row-reverse' }]}>
      <View style={[styles.labelIcon, { backgroundColor: c.primarySoft }]}><Icon name={icon} size={17} color={c.primary} /></View>
      <Text style={[styles.labelText, tf('bold'), { color: c.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 48, borderRadius: 12 },
  rowText: { flex: 1, fontFamily: font.medium, fontSize: 14 },
  deleteAcc: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10, paddingVertical: 4 },
  logout: { paddingHorizontal: 12, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 26, paddingHorizontal: 16, marginBottom: 12 },
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 20, padding: 16, borderWidth: 1 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  labelIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  labelText: { fontSize: 15, flexShrink: 1 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hint: { fontSize: 12, marginTop: -6 },
  sub: { fontSize: 12, marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segment: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14 },
  checkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52, borderRadius: 16 },
  checkText: { color: '#fff', fontSize: 14.5 },
  result: { textAlign: 'center', marginTop: 10, fontSize: 14 },
  disclaimer: { fontSize: 12.5, lineHeight: 20 },
  version: { fontFamily: font.regular, fontSize: 11, marginTop: 12, textAlign: 'center' },
});
