import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JobCard } from '@/components/JobCard';
import { CityPicker } from '@/components/CityPicker';
import { WebJobs } from '@/components/WebJobs';
import { Dropdown } from '@/components/Dropdown';
import { Chip, EmptyState, Icon, type IconName, JobCardSkeleton, Tap, useStatusBar, useTabBarSpace } from '@/components/ui';
import { NativeAdCard } from '@/lib/ads';
import { NATIVE_AD_EVERY } from '@/lib/config';
import { ageDays, DATE_FILTERS, isEngineeringJob, isNew, isStale, sortJobs, urgency } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { refreshJobs } from '@/lib/feed';
import { jobMatchesPlace, SOURCE_CHIPS } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category, Job } from '@/lib/types';

const QUALS = ['Middle', 'Matric', 'Intermediate', 'DAE', 'Bachelor', 'Masters', 'MPhil', 'PhD'];
const GOVT_ALL = '__govt';
const ENG = '__eng';
const RANK = Object.fromEntries(QUALS.map((q, i) => [q, i]));
type Row = { type: 'job'; job: Job; i: number } | { type: 'ad'; key: string };

export default function Search() {
  useStatusBar('plain');
  const c = useTheme();
  const { t, tf, qual, isUr } = useI18n();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const params = useLocalSearchParams<{ cat?: string; city?: string; sort?: string; source?: string; q?: string; govt?: string; eng?: string; soon?: string; mine?: string; fresh?: string; ids?: string; n?: string }>();
  const homeCategories = useApp((s) => s.homeCategories);
  const jobs = useApp((s) => s.jobs);
  const syncing = useApp((s) => s.syncing);

  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | null>(null);
  const [qualF, setQualF] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [sort, setSort] = useState<'newest' | 'deadline'>('newest');
  const [govtOnly, setGovtOnly] = useState(false);
  const [engOnly, setEngOnly] = useState(false);
  const [soonOnly, setSoonOnly] = useState(false); // Last Date Soon: closing within 7 days
  const [postedWithin, setPostedWithin] = useState<string | null>(null); // days, as a Dropdown value
  const [mineOnly, setMineOnly] = useState(false); // Home's "For you" categories
  const [freshOnly, setFreshOnly] = useState(false); // New today
  const [ids, setIds] = useState<string | null>(null); // the jobs of one "N new jobs" alert
  const listRef = useRef<FlatList<Row>>(null);
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshJobs();
    } catch {
      Alert.alert(t('offline'), '', [{ text: t('cancel'), style: 'cancel' }, { text: t('retry'), onPress: () => { onRefresh(); } }]);
    } finally {
      setRefreshing(false);
    }
  };
  const [webHits, setWebHits] = useState<number | null>(null);

  // deep links from Home (services, category tiles, city chips). Search is a tab that stays mounted,
  // so each visit replaces the previous visit's filters instead of piling onto them; `n` makes a
  // repeat tap on the same tile count as a new visit.
  // applied while rendering, not in an effect: the new page never flashes the previous visit's list
  const [visit, setVisit] = useState<string>();
  if (params.n && params.n !== visit) {
    setVisit(params.n);
    setCat((params.cat as Category) || null);
    setCity(params.city || null);
    setSort(params.sort === 'deadline' ? 'deadline' : 'newest');
    setSource(params.source || null);
    setQ(params.q || '');
    setGovtOnly(params.govt === '1');
    setEngOnly(params.eng === '1');
    setSoonOnly(params.soon === '1');
    setQualF(null);
    setPostedWithin(null);
    setMineOnly(params.mine === '1');
    setFreshOnly(params.fresh === '1');
    setIds(params.ids || null);
  }
  // each visit starts at the top instead of wherever the last visit was scrolled to
  useEffect(() => { listRef.current?.scrollToOffset({ offset: 0, animated: false }); }, [params.n]);

  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const wanted = ids ? new Set(ids.split(',')) : null;
    const list = jobs.filter((j) => {
      if (wanted && !wanted.has(j.id)) return false;
      if (freshOnly && !isNew(j)) return false;
      if (mineOnly && !homeCategories.includes(j.category)) return false;
      if (isStale(j)) return false;
      if (postedWithin != null && ageDays(j) > Number(postedWithin)) return false;
      if (govtOnly && (j.source === 'user' || j.category === 'private')) return false;
      if (engOnly && !isEngineeringJob(j)) return false;
      if (soonOnly && !['today', 'urgent', 'soon'].includes(urgency(j))) return false;
      if (cat && j.category !== cat) return false;
      if (source && j.source !== source) return false;
      // "Matric" shows jobs whose minimum requirement is Matric or lower
      if (qualF && j.qualification && j.qualification !== 'Any' && (RANK[j.qualification] ?? 0) > RANK[qualF]!) return false;
      if (city && !jobMatchesPlace(j, city)) return false;
      if (words.length) {
        const hay = `${j.title} ${j.organization} ${j.cities.join(' ')} ${j.grade ?? ''} ${j.source} ${j.qualification ?? ''} ${j.jobType ?? ''} ${j.advertNo ?? ''}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    return sortJobs(list, sort);
  }, [jobs, q, cat, qualF, city, source, sort, govtOnly, engOnly, soonOnly, postedWithin, ids, freshOnly, mineOnly, homeCategories]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    results.forEach((job, i) => {
      out.push({ type: 'job', job, i });
      if ((i + 1) % NATIVE_AD_EVERY === 0) out.push({ type: 'ad', key: `ad-${i}` });
    });
    return out;
  }, [results]);

  // typed searches also cover private jobs from the web, unless a government-only filter is on
  const webSearch = q.trim().length >= 2 && !govtOnly && !engOnly && !source && !ids && !freshOnly && !mineOnly && (!cat || cat === 'private');

  const active = [cat, qualF, city, source, q, govtOnly, engOnly, soonOnly, postedWithin, ids, freshOnly, mineOnly].filter(Boolean).length;
  const clear = () => { setQ(''); setCat(null); setQualF(null); setCity(null); setSource(null); setGovtOnly(false); setEngOnly(false); setSoonOnly(false); setPostedWithin(null); setIds(null); setFreshOnly(false); setMineOnly(false); };

  const filters = (
    <View>
      <View style={[styles.head, { paddingTop: insets.top + 12, backgroundColor: c.bg }]}>
        <Text style={[styles.h1, tf('bold'), { color: c.text }, isUr && { textAlign: 'right' }]}>{govtOnly ? t('cat.govt') : t('allJobs')}</Text>
        <View style={[styles.input, { backgroundColor: c.card, borderColor: c.border }]}>
          <Icon name="magnify" size={20} color={c.faint} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={govtOnly ? t('searchGovt') : t('searchPlaceholder')}
            placeholderTextColor={c.faint}
            style={[styles.inputText, { color: c.text, textAlign: isUr && !q ? 'right' : 'left' }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
        </View>
      </View>

      {/* one line of dropdowns instead of four rows of chips */}
      <View style={styles.dropdowns}>
        {ids && <Chip icon="bell-outline" label={t('newAlerts')} active onPress={() => setIds(null)} />}
        {freshOnly && <Chip icon="new-box" label={t('newToday')} active onPress={() => setFreshOnly(false)} />}
        {mineOnly && <Chip icon="star-outline" label={t('forYou')} active onPress={() => setMineOnly(false)} />}
        <Dropdown label={t('category')} icon="shape-outline" value={engOnly ? ENG : govtOnly ? GOVT_ALL : cat}
          options={[{ value: GOVT_ALL, label: t('allGovt'), icon: 'bank-outline' }, { value: ENG, label: t('engineers'), icon: 'hard-hat' },
            ...ALL_CATEGORIES.map((k) => ({ value: k, label: t(`cat.${k}`), icon: CATEGORY_META[k].icon as IconName }))]}
          onChange={(v) => { setGovtOnly(v === GOVT_ALL); setEngOnly(v === ENG); setCat(v && v !== GOVT_ALL && v !== ENG ? (v as Category) : null); }} />
        <Dropdown label={t('commissionShort')} icon="bank-outline" value={source}
          options={SOURCE_CHIPS.map(([k, label]) => ({ value: k, label }))} onChange={setSource} />
        <Dropdown label={t('qualification')} icon="school-outline" value={qualF}
          options={QUALS.map((k) => ({ value: k, label: qual(k) }))} onChange={setQualF} />
        <CityPicker inline value={city} onChange={setCity} />
        <Dropdown label={t('datePosted')} icon="calendar-range" value={postedWithin}
          options={DATE_FILTERS.map((d) => ({ value: String(d.days), label: t(d.key) }))} onChange={setPostedWithin} />
        <Chip icon="timer-sand" label={t('within7Days')} active={soonOnly} onPress={() => setSoonOnly(!soonOnly)} />
      </View>

      <View style={styles.summary}>
        <Animated.Text key={results.length} style={[styles.count, { color: c.text }]}>
          {results.length} <Text style={[tf(), { color: c.sub, fontSize: 13 }]}>{t('results')}</Text>
        </Animated.Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Chip icon="sort-calendar-descending" label={t('newest')} active={sort === 'newest'} onPress={() => setSort('newest')} />
          <Chip icon="timer-sand" label={t('deadline')} active={sort === 'deadline'} onPress={() => setSort('deadline')} />
        </View>
      </View>
      <View style={[styles.summary, { marginTop: 0 }]}>
        <View />
        {active > 0 && (
          <Tap onPress={clear} style={styles.toggle}>
            <Icon name="filter-remove-outline" size={18} color={c.danger} />
            <Text style={[tf(), { color: c.danger, fontSize: 12.5 }]}>{t('clear')} ({active})</Text>
          </Tap>
        )}
      </View>
    </View>
  );

  return (
    <FlatList
      ref={listRef}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} />}
      style={{ flex: 1, backgroundColor: c.bg }}
      data={rows}
      keyExtractor={(r) => (r.type === 'job' ? r.job.id : r.key)}
      renderItem={({ item }) => (item.type === 'job' ? <JobCard job={item.job} index={item.i} /> : <NativeAdCard />)}
      ListHeaderComponent={filters}
      ListEmptyComponent={syncing && !jobs.length
        ? <View>{[0, 1, 2].map((k) => <JobCardSkeleton key={k} />)}</View>
        : webSearch && webHits ? null : <EmptyState icon="file-search-outline" title={t('noResults')} hint={t('noResultsHint')} />}
      ListFooterComponent={
        <View>
          {webSearch && <WebJobs industry={null} area={city} query={q} onHits={setWebHits} />}
          <View style={{ height: tabSpace }} />
        </View>
      }
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={6}
      maxToRenderPerBatch={8}
      windowSize={7}
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingBottom: 4 },
  h1: { fontSize: 26, marginBottom: 12 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: 16, paddingHorizontal: 14, borderWidth: 1 },
  inputText: { flex: 1, fontFamily: font.regular, fontSize: 14 },
  dropdowns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginTop: 12 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 16, marginBottom: 10 },
  count: { fontFamily: font.bold, fontSize: 20 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
});
