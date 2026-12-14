import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { isNew, postedAgo, prettyDate, safeUrl, windowProgress } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { jobSaveToggled } from '@/lib/engagement';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';
import type { Job } from '@/lib/types';
import { BookmarkButton, CategoryPill, confirmAction, DeadlineBadge, Icon, NewBadge, OrgAvatar, Tag, Tap, useUrgencyColor } from './ui';

function JobCardBase({ job, index = 0 }: { job: Job; index?: number }) {
  const c = useTheme();
  const { t, qual } = useI18n();
  const saved = useApp((s) => !!s.saved[job.id]);
  const toggleSave = useApp((s) => s.toggleSave);
  const barColor = useUrgencyColor(job);
  const progress = windowProgress(job);
  // the official newspaper / website advert, when the source publishes one
  const advert = job.advertImage && /\.(jpe?g|png|webp)($|\?)/i.test(job.advertImage) ? safeUrl(job.advertImage) : null;
  const advertPdf = !!job.advertImage && !advert;
  const place = job.cities.includes('All Pakistan') ? t('allPakistan') : job.cities.slice(0, 2).join(', ');

  return (
    <Animated.View>
      <Tap
        haptic={false}
        scaleTo={0.97}
        onPress={() => router.push(`/job/${job.id}`)}
        style={[styles.card, { backgroundColor: c.card, borderColor: job.featured ? c.gold : c.border, shadowColor: c.shadow },
          c.dark && styles.cardDark, job.featured && styles.featuredCard]}
      >
        {job.featured && (
          <View style={[styles.ribbon, { backgroundColor: c.gold }]}>
            <Text style={styles.ribbonText}>⭐ {t('featured')}</Text>
          </View>
        )}
        <View style={styles.top}>
          <OrgAvatar job={job} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.pills}>
              <CategoryPill category={job.category} />
              {isNew(job) && <NewBadge />}
            </View>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={2}>{job.title}</Text>
            <Text style={[styles.org, { color: c.sub }]} numberOfLines={1}>{job.organization}</Text>
          </View>
          <BookmarkButton active={saved} onPress={() => (saved
            ? confirmAction(t('removeSavedQ'), job.title, t('cancel'), t('remove'), () => jobSaveToggled(job, toggleSave(job)))
            : jobSaveToggled(job, toggleSave(job)))} />
        </View>

        <View style={styles.tags}>
          {!!job.qualification && job.qualification !== 'Any' && <Tag icon="school-outline" label={`${t('qualification')}: ${qual(job.qualification)}`} />}
          {!!place && <Tag icon="map-marker-outline" label={place} />}
          {!!job.salary && <Tag icon="cash" label={job.salary} tint={c.ok} />}
          {!!job.grade && <Tag icon="star-four-points-outline" label={job.grade} />}
          {!!job.vacancies && <Tag icon="account-multiple-outline" label={`${t('vacancies')}: ${job.vacancies}`} />}
          {advertPdf && <Tag icon="newspaper-variant-outline" label={t('viewAdvert')} tint={c.primary} />}
        </View>

        {advert && (
          <View style={[styles.advert, { backgroundColor: c.cardAlt }]}>
            <Image source={{ uri: advert }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={250} />
            <View style={styles.advertTag}>
              <Icon name="newspaper-variant-outline" size={13} color="#fff" />
              <Text style={styles.advertTagText}>{t('viewAdvert')}</Text>
            </View>
          </View>
        )}

        <View style={[styles.divider, { backgroundColor: c.border }]} />
        <View style={styles.bottom}>
          <DeadlineBadge job={job} />
          <Text style={[styles.date, { color: c.faint }]}>
            {postedAgo(job, t)}{job.lastDate ? ` • ${t('lastDate')}: ${prettyDate(job.lastDate)}` : ''}
          </Text>
        </View>
        {!!job.lastDate && (
          <View style={[styles.track, { backgroundColor: c.cardAlt }]}>
            <View style={[styles.fill, { width: `${Math.max(4, progress * 100)}%`, backgroundColor: barColor }]} />
          </View>
        )}
      </Tap>
    </Animated.View>
  );
}

export const JobCard = memo(JobCardBase);

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16, marginBottom: 12, borderRadius: 16, padding: 14, borderWidth: 1,
    shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  cardDark: { shadowOpacity: 0.4, elevation: 4 },
  top: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  title: { fontFamily: font.semi, fontSize: 15, lineHeight: 21 },
  org: { fontFamily: font.regular, fontSize: 12.5 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 12 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 8 },
  date: { fontFamily: font.medium, fontSize: 11, flexShrink: 1, textAlign: 'right' },
  featuredCard: { borderWidth: 1.5 },
  ribbon: { position: 'absolute', top: 0, right: 52, paddingHorizontal: 8, paddingVertical: 2, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  ribbonText: { fontFamily: font.bold, fontSize: 9.5, color: '#1A1300' },
  advert: { height: 140, borderRadius: 12, marginTop: 12, overflow: 'hidden' },
  advertTag: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  advertTagText: { color: '#fff', fontFamily: font.semi, fontSize: 11 },
  track: { height: 4, borderRadius: 2, marginTop: 10, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});
