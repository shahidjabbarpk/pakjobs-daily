import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategorySheet } from '@/components/CategorySheet';
import { JobCard } from '@/components/JobCard';
import {
  BrandSpinner, brandRefreshControl, Chip, DeadlineBadge, EmptyState, Icon, type IconName, JobCardSkeleton, OrgAvatar, SectionTitle, Tap, useStatusBar,
  useTabBarSpace,
} from '@/components/ui';
import { BottomBanner, NativeAdCard } from '@/lib/ads';
import { NATIVE_AD_EVERY } from '@/lib/config';
import { refreshJobs } from '@/lib/feed';
import { isEngineeringJob, isNew, isStale, sortJobs, urgency } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { jobInCity, SOURCE_CHIPS } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Job } from '@/lib/types';

const CITY_CHIPS = ['Islamabad', 'Lahore', 'Karachi', 'Peshawar', 'Quetta', 'Rawalpindi', 'Multan', 'Punjab', 'Sindh', 'KPK', 'Balochistan'];

// The Services grid: every main feature one tap from Home, so a first-time
// user finds Results / Roll No / Prep etc. without hunting through tabs.
type Service = { key: string; icon: IconName; color: string; href: string; params?: Record<string, string> };
const SERVICES: Service[] = [
  { key: 'cat.govt', icon: 'bank', color: '#34A853', href: '/search', params: { govt: '1' } },
  { key: 'privateJobs', icon: 'briefcase', color: '#4285F4', href: '/private' },
  { key: 'kind.result', icon: 'trophy', color: '#FBBC05', href: '/updates', params: { kind: 'result' } },
  { key: 'kind.rollno', icon: 'card-account-details', color: '#EA4335', href: '/updates', params: { kind: 'rollno' } },
  { key: 'testPrep', icon: 'school', color: '#7C3AED', href: '/prep' },
  { key: 'cvBuilder', icon: 'file-account', color: '#0E7490', href: '/cv' },
  { key: 'lastDateSoon', icon: 'timer-sand', color: '#F97316', href: '/search', params: { sort: 'deadline', soon: '1' } },
  { key: 'pastPapers', icon: 'file-document-multiple', color: '#B45309', href: '/past-papers' },
];

type Row = { type: 'job'; job: Job; i: number } | { type: 'ad'; key: string };

/** Opens Search with exactly these filters (`n` tells Search it's a new visit, see search.tsx). */
const openSearch = (params: Record<string, string> = {}) =>
  router.push({ pathname: '/search', params: { ...params, n: String(Date.now()) } });

function greetingKey(): 'greetMorning' | 'greetAfternoon' | 'greetEvening' {
  const h = new Date(Date.now() + 5 * 3600_000).getUTCHours();
  return h < 12 ? 'greetMorning' : h < 17 ? 'greetAfternoon' : 'greetEvening';
}

export default function Home() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf, isUr } = useI18n();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const jobs = useApp((s) => s.jobs);
  const syncing = useApp((s) => s.syncing);
  const lang = useApp((s) => s.lang);
  const setApp = useApp((s) => s.set);
  const homeCity = useApp((s) => s.homeCity);
  const updates = useApp((s) => s.updates);
  const homeCategories = useApp((s) => s.homeCategories);
  const homeScope = useApp((s) => s.homeScope);
  const savedCount = useApp((s) => Object.keys(s.saved).length);
  const [bannerH, setBannerH] = useState(0);
  const catsAsked = useApp((s) => s.catsAsked);
  const onboarded = useApp((s) => s.onboarded);
  const [catSheet, setCatSheet] = useState(false);
  // users who never answered "which jobs do you want?" get asked once, right on Home
  const showCatSheet = catSheet || (onboarded && !catsAsked);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const scrollY = useSharedValue(0);

  const allLive = useMemo(() => jobs.filter((j) => urgency(j) !== 'closed' && !isStale(j)), [jobs]);
  // "For you" = the categories picked at the start: every job section on Home (latest, closing soon,
  // your city, featured, new count) shows only those. "All jobs" switches Home back to everything.
  // Category / commission tile counters stay global, so the tiles still show what exists.
  const personal = homeCategories.length > 0 && homeCategories.length < ALL_CATEGORIES.length;
  const forYou = personal && homeScope === 'forYou';
  const live = useMemo(
    () => (forYou ? allLive.filter((j) => homeCategories.includes(j.category)) : allLive),
    [allLive, forYou, homeCategories],
  );
  const latest = useMemo(() => sortJobs(live, 'newest'), [live]);
  const closing = useMemo(
    () => sortJobs(live.filter((j) => ['today', 'urgent', 'soon'].includes(urgency(j))), 'deadline').slice(0, 10),
    [live],
  );
  const sourceCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const j of allLive) m[j.source] = (m[j.source] ?? 0) + 1;
    return m;
  }, [allLive]);
  const featured = useMemo(() => live.filter((j) => j.featured).slice(0, 10), [live]);
  const cityJobs = useMemo(() => sortJobs(live.filter((j) => jobInCity(j, homeCity)), 'newest').slice(0, 12), [live, homeCity]);
  const newCount = useMemo(() => live.filter((j) => isNew(j)).length, [live]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const j of allLive) m[j.category] = (m[j.category] ?? 0) + 1;
    return m;
  }, [allLive]);

  const engCount = useMemo(() => allLive.filter(isEngineeringJob).length, [allLive]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    latest.slice(0, 40).forEach((job, i) => {
      out.push({ type: 'job', job, i });
      if ((i + 1) % NATIVE_AD_EVERY === 0) out.push({ type: 'ad', key: `ad-${i}` });
    });
    return out;
  }, [latest]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { fresh } = await refreshJobs();
      setToast(fresh.length ? `${fresh.length} ${t('foundNew')} 🎉` : `${t('upToDate')} ✓`);
    } catch {
      setToast(t('offline'));
    } finally {
      setRefreshing(false);
      setTimeout(() => setToast(null), 2600);
    }
  }, [t]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const miniHeader = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [120, 190], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [120, 190], [-10, 0], Extrapolation.CLAMP) }],
  }));
  const heroParallax = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(scrollY.value, [-100, 0, 200], [-30, 0, 60], Extrapolation.CLAMP) }],
    opacity: interpolate(scrollY.value, [0, 180], [1, 0.4], Extrapolation.CLAMP),
  }));

  const header = (
    <View>
      <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        {/* decorative crescent & star */}
        <Icon name="star-crescent" size={170} color="rgba(255,255,255,0.06)" style={styles.deco} />
        <Animated.View style={heroParallax}>
          <View style={styles.heroBar}>
            <View style={styles.logo}>
              <Icon name="briefcase-variant" size={20} color={c.heroB} />
              <View style={[styles.logoDot, { backgroundColor: c.gold }]} />
            </View>
            <Text style={[styles.brandSmall, tf('bold')]} numberOfLines={1}>{t('appName')}</Text>
            {/* EN | Urdu */}
            <View style={styles.langToggle}>
              {(['en', 'ur'] as const).map((l) => (
                <Tap key={l} onPress={() => lang !== l && setApp({ lang: l })}
                  style={[styles.langBtn, lang === l && { backgroundColor: '#fff' }]}>
                  <Text style={[styles.langText, l === 'ur' ? { fontFamily: font.urdu, fontSize: 11 } : null,
                    { color: lang === l ? c.heroB : '#fff' }]}>{l === 'en' ? 'EN' : 'اردو'}</Text>
                </Tap>
              ))}
            </View>
            <Tap style={styles.bell} onPress={() => router.push('/saved')}>
              <Icon name="heart-outline" size={21} color="#fff" />
              {savedCount > 0 && (
                <View style={[styles.bellDot, { backgroundColor: c.gold, borderColor: c.heroB }]}>
                  <Text style={[styles.bellDotText, { color: '#1A1300' }]}>{savedCount > 99 ? '99+' : savedCount}</Text>
                </View>
              )}
            </Tap>
            <Tap style={styles.bell} onPress={() => openSearch({ sort: 'newest' })}>
              <Icon name="bell-outline" size={21} color="#fff" />
              {newCount > 0 && (
                <Animated.View style={[styles.bellDot, { backgroundColor: c.danger, borderColor: c.heroB }]}>
                  <Text style={styles.bellDotText}>{newCount > 99 ? '99+' : newCount}</Text>
                </Animated.View>
              )}
            </Tap>
          </View>
          <Text style={[styles.greet, tf(), isUr && { textAlign: 'right' }]}>{t(greetingKey())} 👋  •  {live.length} {t('liveJobs').toLowerCase()}, {newCount} {t('newToday').toLowerCase()}</Text>
          <Text style={[styles.brand, tf('bold'), isUr && { textAlign: 'right' }]}>{t('tagline')}</Text>
        </Animated.View>
      </LinearGradient>

      {/* floating search pill over the hero's edge */}
      <Animated.View style={styles.searchWrap}>
        <Tap haptic={false} scaleTo={0.98} onPress={() => openSearch()}
          style={[styles.searchBar, { backgroundColor: c.card, shadowColor: c.shadow, borderColor: c.border }]}>
          <Icon name="magnify" size={21} color={c.primary} />
          <Text style={[styles.searchText, tf(), { color: c.faint }]} numberOfLines={1}>{t('searchPlaceholder')}</Text>
          <View style={[styles.filterBtn, { backgroundColor: c.primary }]}>
            <Icon name="tune-variant" size={17} color="#fff" />
          </View>
        </Tap>
      </Animated.View>

      {/* For you (picked categories) | All jobs, plus a pencil to change the categories */}
      <View style={[styles.scope, { marginTop: 14 }]}>
        {personal && <Chip icon="star-outline" label={t('forYou')} active={homeScope === 'forYou'} onPress={() => setApp({ homeScope: 'forYou' })} />}
        <Chip icon="format-list-bulleted" label={t('allJobs')} active={!forYou} onPress={() => setApp({ homeScope: 'all' })} />
        <Chip icon="pencil-outline" label={t('pickCategoriesShort')} onPress={() => setCatSheet(true)} />
      </View>

      <View style={styles.servicesHead}>
        <Text style={[styles.servicesTitle, tf('bold'), { color: c.text }]}>{t('services')}</Text>
        <Text style={[styles.servicesHint, tf(), { color: c.sub }]}>{t('servicesHint')}</Text>
      </View>
      <View style={styles.services}>
        {SERVICES.map((sv, i) => {
          const badge = sv.params?.kind ? updates.filter((u) => u.kind === sv.params!.kind && Date.now() - Date.parse(u.firstSeen) < 2 * 86_400_000).length
            : sv.params?.sort === 'deadline' ? closing.length : 0;
          return (
            <Animated.View key={sv.key} style={styles.serviceCell}>
              <Tap onPress={() => (sv.href === '/search' ? openSearch(sv.params) : router.push({ pathname: sv.href as any, params: sv.params ?? {} }))}
                style={[styles.service, { backgroundColor: c.card, borderColor: c.border, shadowColor: c.shadow }]}>
                <View style={[styles.serviceIcon, { backgroundColor: sv.color + '1F' }]}>
                  <Icon name={sv.icon} size={26} color={sv.color} />
                  {badge > 0 && <View style={[styles.toolBadge, { backgroundColor: c.danger }]}><Text style={styles.toolBadgeText}>{badge > 9 ? '9+' : badge}</Text></View>}
                </View>
                <Text style={[styles.serviceText, tf('bold'), { color: c.text }]} numberOfLines={2}>{t(sv.key as any)}</Text>
              </Tap>
            </Animated.View>
          );
        })}
      </View>

      <SectionTitle title={t('categories')} />
      <View style={styles.grid}>
        {/* Private Jobs sits in the Services grid above; its slot here is Engineers (not a feed category) */}
        {[...ALL_CATEGORIES.filter((k) => k !== 'private').map((cat) => ({ key: cat, label: t(`cat.${cat}`), ...CATEGORY_META[cat], count: counts[cat], params: { cat } as Record<string, string> })),
          { key: 'engineers', label: t('engineers'), icon: 'hard-hat', colors: ['#F59E0B', '#C2410C'] as const, count: engCount, params: { eng: '1' } }]
          .map((meta, i) => {
          const cat = meta.key;
          return (
            <Animated.View key={cat} style={styles.cell}>
              <Tap style={styles.cellInner} onPress={() => openSearch(meta.params)}>
                <LinearGradient colors={meta.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.catIcon}>
                  <Icon name={meta.icon as IconName} size={24} color="#fff" />
                  {!!meta.count && (
                    <View style={[styles.catCount, { backgroundColor: c.card }]}>
                      <Text style={[styles.catCountText, { color: meta.colors[0] }]}>{meta.count}</Text>
                    </View>
                  )}
                </LinearGradient>
                <Text style={[styles.catLabel, tf(), { color: c.text }]} numberOfLines={2}>{meta.label}</Text>
              </Tap>
            </Animated.View>
          );
        })}
      </View>

      <SectionTitle title={`🏛️ ${t('commissions')}`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
        {SOURCE_CHIPS.filter(([k]) => k !== 'user' && k !== 'njp').map(([k, label], i) => (
          <Animated.View key={k}>
            <Tap style={[styles.cityChip, { backgroundColor: c.card, borderColor: c.border }]}
              onPress={() => openSearch({ source: k })}>
              <Icon name="bank-outline" size={16} color={c.primary} />
              <Text style={[styles.cityText, { color: c.text }]}>{label}</Text>
              {!!sourceCounts[k] && <Text style={[styles.srcCount, { color: c.primary, backgroundColor: c.primarySoft }]}>{sourceCounts[k]}</Text>}
            </Tap>
          </Animated.View>
        ))}
      </ScrollView>

      <SectionTitle title={t('byCity')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
        {CITY_CHIPS.map((city, i) => (
          <Animated.View key={city}>
            <Tap style={[styles.cityChip, { backgroundColor: c.card, borderColor: c.border }]}
              onPress={() => openSearch({ city })}>
              <Icon name="map-marker-radius" size={16} color={c.primary} />
              <Text style={[styles.cityText, { color: c.text }]}>{city}</Text>
            </Tap>
          </Animated.View>
        ))}
      </ScrollView>

      {featured.length > 0 && (
        <>
          <SectionTitle title={`⭐ ${t('featuredJobs')}`} action={t('seeAll')} onAction={() => router.push('/private')} />
          <JobStrip jobs={featured} featured />
        </>
      )}

      {cityJobs.length > 0 && (
        <>
          <SectionTitle title={`📍 ${t('yourCity')} ${homeCity}`} action={t('seeAll')}
            onAction={() => openSearch({ city: homeCity! })} />
          <JobStrip jobs={cityJobs} />
        </>
      )}

      {closing.length > 0 && (
        <>
          <SectionTitle title={`⏳ ${t('closingSoon')}`} action={t('seeAll')}
            onAction={() => openSearch({ sort: 'deadline', soon: '1' })} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList} decelerationRate="fast" snapToInterval={262}>
            {closing.map((job, i) => (
              <Animated.View key={job.id}>
                <Tap style={[styles.closeCard, { backgroundColor: c.card, borderColor: c.border, shadowColor: c.shadow }]}
                  onPress={() => router.push(`/job/${job.id}`)}>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <OrgAvatar job={job} size={38} />
                    <Text style={[styles.closeOrg, { color: c.sub }]} numberOfLines={2}>{job.organization}</Text>
                  </View>
                  <Text style={[styles.closeTitle, { color: c.text }]} numberOfLines={2}>{job.title}</Text>
                  <DeadlineBadge job={job} />
                </Tap>
              </Animated.View>
            ))}
          </ScrollView>
        </>
      )}

      <SectionTitle title={`🆕 ${t('latestJobs')}`} action={t('seeAll')} onAction={() => openSearch()} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.FlatList
        data={rows}
        keyExtractor={(r) => (r.type === 'job' ? r.job.id : r.key)}
        renderItem={({ item }) => (item.type === 'job' ? <JobCard job={item.job} index={item.i} /> : <NativeAdCard />)}
        ListHeaderComponent={header}
        ListEmptyComponent={syncing ? <View>{[0, 1, 2, 3].map((k) => <JobCardSkeleton key={k} />)}</View>
          : forYou ? <EmptyState icon="briefcase-search-outline" title={t('noResults')} hint={t('allJobs')} /> : null}
        ListFooterComponent={<View style={{ height: tabSpace + bannerH + 8 }} />}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={9}
        refreshControl={brandRefreshControl(refreshing, onRefresh)}
      />

      {/* compact header that slides in once the hero scrolls away */}
      <Animated.View pointerEvents="none" style={[styles.mini, { paddingTop: insets.top + 6, backgroundColor: c.heroA }, miniHeader]}>
        <Icon name="briefcase-variant" size={18} color={c.gold} />
        <Text style={[styles.miniTitle, tf('bold')]}>{t('appName')}</Text>
        <Text style={styles.miniCount}>{live.length} {t('liveJobs').toLowerCase()}</Text>
      </Animated.View>

      {toast && (
        <Animated.View style={[styles.toast, { top: insets.top + 60, backgroundColor: c.text }]}>
          <Text style={[styles.toastText, tf(), { color: c.bg }]}>{toast}</Text>
        </Animated.View>
      )}
      <BrandSpinner visible={refreshing} top={insets.top + 64} />
      {/* automatic refresh (app opened / back from background): the list stays, a small pill says so */}
      {syncing && !refreshing && (
        <View pointerEvents="none" style={[styles.updating, { top: insets.top + 56, backgroundColor: c.card, shadowColor: c.shadow }]}>
          <ActivityIndicator size="small" color={c.primary} />
          <Text style={[tf(), { color: c.text, fontSize: 12.5 }]}>{t('updatingJobs')}</Text>
        </View>
      )}
      <CategorySheet visible={showCatSheet} onClose={() => setCatSheet(false)} />
      {/* the ad banner sits just above the floating tab bar; it takes space only once an ad loaded */}
      <View pointerEvents="box-none" style={[styles.banner, { bottom: tabSpace - 8 }]}>
        <BottomBanner onHeight={setBannerH} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 18, paddingBottom: 46, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  heroBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logoDot: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4 },
  brandSmall: { color: '#fff', fontSize: 17, flex: 1 },
  langToggle: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, padding: 3 },
  langBtn: { paddingHorizontal: 9, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  langText: { fontFamily: font.bold, fontSize: 11.5 },
  greet: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 18 },
  brand: { color: '#fff', fontSize: 21, lineHeight: 29, marginTop: 2 },
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: -3, right: -4, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  bellDotText: { color: '#fff', fontFamily: font.bold, fontSize: 9.5 },
  searchWrap: { paddingHorizontal: 16, marginTop: -28 },
  searchBar: {
    height: 56, borderRadius: 28, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 7, gap: 10,
    shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  searchText: { flex: 1, fontSize: 13.5 },
  filterBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  deco: { position: 'absolute', right: -34, top: 10, transform: [{ rotate: '-15deg' }] },
  servicesHead: { paddingHorizontal: 18, marginTop: 18 },
  servicesTitle: { fontSize: 18 },
  servicesHint: { fontSize: 12, marginTop: 1 },
  services: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, marginTop: 8 },
  serviceCell: { width: '25%', padding: 4 },
  service: {
    alignItems: 'center', gap: 7, paddingVertical: 12, paddingHorizontal: 2, borderRadius: 18, borderWidth: 1, minHeight: 104,
    shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  serviceIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  serviceText: { fontSize: 11.5, lineHeight: 15, textAlign: 'center' },
  banner: { position: 'absolute', left: 0, right: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10 },
  cell: { width: '33.33%', padding: 4 },
  cellInner: { alignItems: 'center', gap: 6, paddingVertical: 6 },
  catIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  catCount: { position: 'absolute', top: -5, right: -7, minWidth: 22, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, elevation: 2, shadowOpacity: 0.15, shadowRadius: 4 },
  catCountText: { fontFamily: font.bold, fontSize: 10.5 },
  catLabel: { fontSize: 11.5, textAlign: 'center' },
  hList: { paddingHorizontal: 16, gap: 10 },
  toolBadge: { position: 'absolute', top: -4, right: -6, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  toolBadgeText: { color: '#fff', fontFamily: font.bold, fontSize: 9.5 },
  srcCount: { fontFamily: font.bold, fontSize: 11, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, overflow: 'hidden' },
  cityChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1 },
  cityText: { fontFamily: font.medium, fontSize: 13 },
  closeCard: { width: 252, borderRadius: 20, padding: 14, gap: 10, borderWidth: 1, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2, marginBottom: 4 },
  closeOrg: { flex: 1, fontFamily: font.medium, fontSize: 11.5 },
  closeTitle: { fontFamily: font.semi, fontSize: 14.5, lineHeight: 20, minHeight: 40 },
  mini: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingBottom: 12 },
  miniTitle: { color: '#fff', fontSize: 16, flex: 1 },
  miniCount: { color: 'rgba(255,255,255,0.8)', fontFamily: font.medium, fontSize: 12 },
  scope: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 },
  updating: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 34,
    borderRadius: 17, elevation: 6, shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  toast: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, elevation: 6 },
  toastText: { fontSize: 13 },
});

/** Horizontal snap carousel of compact job cards. */
function JobStrip({ jobs, featured }: { jobs: Job[]; featured?: boolean }) {
  const c = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList} decelerationRate="fast" snapToInterval={262}>
      {jobs.map((job, i) => (
        <Animated.View key={job.id}>
          <Tap style={[styles.closeCard, { backgroundColor: c.card, borderColor: featured ? c.gold : c.border, shadowColor: c.shadow }]}
            onPress={() => router.push(`/job/${job.id}`)}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <OrgAvatar job={job} size={38} />
              <Text style={[styles.closeOrg, { color: c.sub }]} numberOfLines={2}>{job.organization}</Text>
            </View>
            <Text style={[styles.closeTitle, { color: c.text }]} numberOfLines={2}>{job.title}</Text>
            {job.salary ? <Text style={{ color: c.ok, fontFamily: font.semi, fontSize: 12.5 }} numberOfLines={1}>💰 {job.salary}</Text> : <DeadlineBadge job={job} />}
          </Tap>
        </Animated.View>
      ))}
    </ScrollView>
  );
}
