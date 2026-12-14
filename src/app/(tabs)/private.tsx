import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dropdown } from '@/components/Dropdown';
import { JobCard } from '@/components/JobCard';
import { WebJobs } from '@/components/WebJobs';
import {
  BrandSpinner, brandRefreshControl, Chip, EmptyState, Icon, JobCardSkeleton, Tap, useStatusBar, useTabBarSpace,
} from '@/components/ui';
import { NativeAdCard } from '@/lib/ads';
import { NATIVE_AD_EVERY } from '@/lib/config';
import { communityReady } from '@/lib/community';
import { refreshJobs } from '@/lib/feed';
import { ageDays, DATE_FILTERS, isStale } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { jobInArea } from '@/lib/places';
import { INDUSTRIES, jobIndustry } from '@/lib/industries';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';
import type { Job } from '@/lib/types';

type Row = { type: 'job'; job: Job; i: number } | { type: 'ad'; key: string };

export default function PrivateJobs() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf, isUr } = useI18n();
  const [q, setQ] = useState('');
  const insets = useSafeAreaInsets();
  const jobs = useApp((s) => s.jobs);
  const homeCity = useApp((s) => s.homeCity);
  const [area, setArea] = useState<string | null>(homeCity);
  // this screen stays mounted: follow a city changed in Settings or on Home
  useEffect(() => setArea(homeCity), [homeCity]);
  const [industry, setIndustry] = useState<string | null>(null);
  const [postedWithin, setPostedWithin] = useState<string | null>(null); // days
  const [refreshing, setRefreshing] = useState(false);
  // matching jobs from the web (Careerjet); null while that section is off or offline
  const [webHits, setWebHits] = useState<number | null>(null);
  const syncing = useApp((s) => s.syncing);
  const tabSpace = useTabBarSpace();

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return jobs
    // employers' own posts plus private-company ads found on the official portals
    .filter((j) => (j.source === 'user' || j.category === 'private') && !isStale(j) && jobInArea(j, area)
      && (!industry || jobIndustry(j) === industry)
      && (postedWithin == null || ageDays(j) <= Number(postedWithin))
      && words.every((w) => `${j.title} ${j.organization} ${j.cities.join(' ')} ${j.jobType ?? ''}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.firstSeen.localeCompare(a.firstSeen));
  }, [jobs, area, industry, q, postedWithin]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    list.forEach((job, i) => {
      out.push({ type: 'job', job, i });
      if ((i + 1) % NATIVE_AD_EVERY === 0) out.push({ type: 'ad', key: `ad-${i}` });
    });
    return out;
  }, [list]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshJobs().catch(() => {});
    setRefreshing(false);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => (r.type === 'job' ? r.job.id : r.key)}
        renderItem={({ item }) => (item.type === 'job' ? <JobCard job={item.job} index={item.i} /> : <NativeAdCard />)}
        refreshControl={brandRefreshControl(refreshing, onRefresh)}
        ListHeaderComponent={
          <View>
            <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={[styles.hero, { paddingTop: insets.top + 14 }]}>
              <View style={styles.heroRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.h1, tf('bold')]}>{t('privateJobs')}</Text>
                  <Text style={[styles.sub, tf()]}>{list.length + (webHits ?? 0)} {t('liveJobs').toLowerCase()}</Text>
                </View>
                <Tap onPress={() => router.push('/my-posts')} style={styles.heroBtn}>
                  <Icon name="account-box-outline" size={22} color="#fff" />
                </Tap>
              </View>
              <Animated.View>
                <Tap onPress={() => router.push('/post-job')} style={styles.postBtn}>
                  <Icon name="briefcase-plus" size={22} color={c.heroB} />
                  <Text style={[styles.postText, tf('bold'), { color: c.heroB }]}>{t('postJob')}</Text>
                  <Text style={styles.free}>{t('free')}</Text>
                </Tap>
              </Animated.View>
              <Icon name="briefcase-variant" size={150} color="rgba(255,255,255,0.08)" style={styles.deco} />
            </LinearGradient>
            <View style={[styles.input, { backgroundColor: c.card, borderColor: c.border }]}>
              <Icon name="magnify" size={20} color={c.faint} />
              <TextInput value={q} onChangeText={setQ} placeholder={t('searchPrivate')} placeholderTextColor={c.faint}
                style={[styles.inputText, { color: c.text, textAlign: isUr && !q ? 'right' : 'left' }]}
                returnKeyType="search" autoCorrect={false} />
              {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
            </View>
            <View style={styles.filters}>
              <Chip icon="earth" label={t('allPakistan')} active={!area} onPress={() => setArea(null)} />
              {homeCity && <Chip icon="map-marker" label={homeCity} active={area === homeCity} onPress={() => setArea(homeCity)} />}
              {/* every field including Other, in one searchable list */}
              <Dropdown label={t('category')} icon="view-grid-outline" value={industry} searchable
                options={INDUSTRIES.map((i) => ({ value: i.key, label: t(`ind.${i.key}` as any), icon: i.icon }))}
                onChange={setIndustry} />
              <Dropdown label={t('datePosted')} icon="calendar-range" value={postedWithin}
                options={DATE_FILTERS.map((d) => ({ value: String(d.days), label: t(d.key) }))} onChange={setPostedWithin} />
            </View>
            <Animated.View style={[styles.warn, { backgroundColor: c.danger + '12' }]}>
              <Icon name="shield-alert-outline" size={16} color={c.danger} />
              <Text style={[tf(), { color: c.danger, fontSize: 12, flex: 1 }]}>{t('scamWarning')}</Text>
            </Animated.View>
          </View>
        }
        // with no posts of our own the web jobs below fill the list, so only say "nothing here" when they are missing too
        ListEmptyComponent={syncing
          ? <View>{[0, 1, 2].map((k) => <JobCardSkeleton key={k} />)}</View>
          : webHits ? null : <EmptyState icon="briefcase-search-outline" title={t('nothingHere')} hint={communityReady() ? t('postJob') : t('communityOff')} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListFooterComponent={<View><WebJobs industry={industry} area={area} query={q} onHits={setWebHits} /><View style={{ height: tabSpace }} /></View>}
        showsVerticalScrollIndicator={false}
      />
      <BrandSpinner visible={refreshing} top={insets.top + 12} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 18, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  h1: { color: '#fff', fontSize: 24 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  heroBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  postBtn: { marginTop: 16, height: 54, borderRadius: 27, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  postText: { color: '#0E7490', fontSize: 16 },
  free: { fontFamily: font.bold, fontSize: 10, color: '#fff', backgroundColor: '#00C853', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  deco: { position: 'absolute', right: -30, top: 0 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 16, paddingHorizontal: 14, borderWidth: 1, marginHorizontal: 16, marginTop: 14 },
  inputText: { flex: 1, fontFamily: font.regular, fontSize: 14 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginTop: 12 },
  warn: { flexDirection: 'row', gap: 8, alignItems: 'center', marginHorizontal: 16, marginVertical: 12, padding: 10, borderRadius: 12 },
});
