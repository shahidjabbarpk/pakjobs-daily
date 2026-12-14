import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { type ComponentProps, useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BANNER_GAP, Icon, type IconName, TAB_BAR_H as BAR_H, Tap } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { useBannerHeight } from '@/lib/bannerHeight';
import { useI18n } from '@/lib/i18n';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// Shahid's order: Home, Saved right next to it, All jobs in the centre, Results, Profile.
// Private jobs has no tab of its own any more: Home's Services grid opens it.
const TABS: { name: string; icon: IconName; active: IconName; label: 'home' | 'allJobs' | 'saved' | 'alertsTab' | 'profileTab' }[] = [
  { name: 'index', icon: 'home-variant-outline', active: 'home-variant', label: 'home' },
  { name: 'saved', icon: 'heart-outline', active: 'heart', label: 'saved' },
  { name: 'search', icon: 'briefcase-search-outline', active: 'briefcase-search', label: 'allJobs' },
  { name: 'alerts', icon: 'clipboard-text-outline', active: 'clipboard-text', label: 'alertsTab' },
  { name: 'settings', icon: 'account-circle-outline', active: 'account-circle', label: 'profileTab' },
];
// screens in the tab navigator without a button of their own
const HIDDEN = ['private'];

function TabBar({ state, navigation }: BottomTabBarProps) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const savedCount = useApp((s) => Object.keys(s.saved).length);
  const unreadAlerts = useApp((s) => s.updates.filter((u) => Date.parse(u.firstSeen) > s.alertsSeenAt).length);
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const tabW = w / TABS.length;
  const current = state.routes[state.index]?.name;
  const idx = TABS.findIndex((tab) => tab.name === current);

  const bannerH = useBannerHeight((s) => s.height);
  const setBannerH = useBannerHeight((s) => s.set);
  // while typing, the bar and the ad step aside so neither sits on the keyboard
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (idx >= 0) x.value = withTiming(idx * tabW, { duration: 200 });
  }, [idx, tabW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const bottom = Math.max(insets.bottom, 12);
  return (
    <>
    {/* one banner for all tabs: it stays loaded while the user moves between pages */}
    <View pointerEvents="box-none" style={[styles.banner, { bottom: bottom + BAR_H + BANNER_GAP, display: typing ? 'none' : 'flex' },
      bannerH > 0 && { backgroundColor: c.bg }]}>
      <BottomBanner onHeight={setBannerH} />
    </View>
    <View pointerEvents="box-none" style={[styles.float, { bottom, display: typing ? 'none' : 'flex' }]}>
      <View style={[styles.bar, { borderColor: c.glassBorder, shadowColor: c.shadow }]}>
        {/* Android's BlurView doesn't actually blur, so content would show through: use a solid bar there */}
        {Platform.OS === 'ios' && <BlurView intensity={60} tint={c.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'ios' ? c.tabBar : c.card }]} />
        <View style={styles.row} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {w > 0 && idx >= 0 && (
            <Animated.View style={[styles.pillSlot, { width: tabW }, pill]}>
              <View style={[styles.pill, { backgroundColor: c.primarySoft }]} />
            </Animated.View>
          )}
          {TABS.map((tab, i) => {
            const focused = i === idx;
            const badge = tab.name === 'saved' ? savedCount : tab.name === 'alerts' ? unreadAlerts : 0;
            return (
              <Tap key={tab.name} style={styles.tab} onPress={() => {
                if (focused) return;
                // the All jobs button always opens the full list, not the filters of the last Home shortcut
                if (tab.name === 'search') navigation.navigate('search', { n: String(Date.now()) });
                else navigation.navigate(tab.name);
              }}>
                <View>
                  <Icon name={focused ? tab.active : tab.icon} size={23} color={focused ? c.primary : c.faint} />
                  {badge > 0 && (
                    <Animated.View style={[styles.count, { backgroundColor: c.danger, borderColor: c.card }]}>
                      <Text style={styles.countText}>{badge > 99 ? '99' : badge}</Text>
                    </Animated.View>
                  )}
                </View>
                <Text style={[styles.label, tf(focused ? 'bold' : 'regular'), { color: focused ? c.primary : c.faint }]} numberOfLines={1}>
                  {t(tab.label)}
                </Text>
              </Tap>
            );
          })}
        </View>
      </View>
    </View>
    </>
  );
}

export default function TabsLayout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const bannerH = useBannerHeight((s) => s.height);
  // with an ad showing, pages end above it: nothing sits behind or right against the banner
  const adSpace = bannerH ? Math.max(insets.bottom, 12) + BAR_H + BANNER_GAP + bannerH + 6 : 0;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} backBehavior="history"
      screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { paddingBottom: adSpace, backgroundColor: c.bg } }}>
      {TABS.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} />)}
      {HIDDEN.map((name) => <Tabs.Screen key={name} name={name} />)}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 14, right: 14 },
  banner: { position: 'absolute', left: 0, right: 0 },
  bar: {
    height: BAR_H, borderRadius: 26, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 6,
    shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  row: { flexDirection: 'row' },
  pillSlot: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pill: { width: 58, height: 48, borderRadius: 18 },
  tab: { flex: 1, alignItems: 'center', gap: 1, paddingVertical: 6 },
  label: { fontSize: 10.5 },
  count: { position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, paddingHorizontal: 3 },
  countText: { color: '#fff', fontSize: 9.5, fontFamily: font.bold },
});
