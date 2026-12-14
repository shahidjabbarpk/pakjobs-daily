import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { provinceOf } from '@/components/CityPicker';
import { Chip, Icon, Tap, useStatusBar } from '@/components/ui';
import { needsBatteryHelp, openBatterySettings } from '@/lib/battery';
import { useI18n } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { DISTRICTS, type Province, PROVINCE_NAMES } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import type { Category } from '@/lib/types';
import { font, useTheme } from '@/lib/theme';

type Step = 'lang' | 'place' | 'cats' | 'battery';

export default function Onboarding() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const set = useApp((s) => s.set);
  const [step, setStep] = useState<Step>('lang');
  const [city, setCity] = useState<string | null>(null);
  const [province, setProvince] = useState<Province | null>(null);
  const [search, setSearch] = useState('');
  const [cats, setCats] = useState<Category[]>([]);
  const toggleCat = (k: Category) => setCats((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  const finish = () => {
    // picked categories become Home's "For you" list and what new-job alerts are sent for
    set({
      onboarded: true, batteryHintShown: true, homeCity: city, alertCity: city,
      homeCategories: cats, homeScope: 'forYou', catsAsked: true, ...(cats.length ? { alertCategories: cats } : {}),
    });
    router.replace('/');
  };

  // the battery step only on phones whose battery saver blocks alerts (Xiaomi, Oppo, Vivo, Samsung...)
  const steps: Step[] = needsBatteryHelp() ? ['lang', 'place', 'cats', 'battery'] : ['lang', 'place', 'cats'];
  const at = steps.indexOf(step);
  const next = () => {
    if (step === 'place' && city) track('alert_setup', { city, from: 'onboarding' });
    const after = steps[at + 1];
    if (after) setStep(after);
    else finish();
  };
  // Back goes one step: district list to provinces, then to the previous screen
  const canBack = at > 0;
  const back = () => {
    if (step === 'place' && province) { setProvince(null); setSearch(''); return; }
    const before = steps[at - 1];
    if (before) setStep(before);
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canBack) return false;
      back();
      return true;
    });
    return () => sub.remove();
  });

  const choose = (place: string | null, label: string, onPress: () => void, arrow?: boolean) => {
    const on = arrow ? provinceOf(city) === place : city === place;
    return (
      <Tap key={label} onPress={onPress} style={[styles.place, { backgroundColor: on ? c.primary : c.card, borderColor: on ? c.primary : c.border }]}>
        <Text style={[tf(on ? 'bold' : 'regular'), { flex: 1, fontSize: 15, color: on ? '#fff' : c.text }]}>{label}</Text>
        <Icon name={arrow ? 'chevron-right' : on ? 'check-circle' : 'circle-outline'} size={20} color={on ? '#fff' : c.faint} />
      </Tap>
    );
  };
  const districts = Object.keys(DISTRICTS).filter((d) => DISTRICTS[d] === province && d.toLowerCase().includes(search.trim().toLowerCase())).sort();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 20 }]}>
        {canBack && (
          <Tap onPress={back} style={[styles.back, { top: insets.top + 8 }]}>
            <Icon name="arrow-left" size={22} color="#fff" />
          </Tap>
        )}
        <Animated.View style={styles.logo}>
          <Icon name="briefcase-variant" size={38} color={c.heroA} />
          <View style={[styles.logoDot, { backgroundColor: c.gold }]} />
        </Animated.View>
        <Animated.Text style={[styles.title, tf('bold')]}>{t('onboardTitle')}</Animated.Text>
        <Animated.Text style={[styles.sub, tf()]}>{t('onboardSub')}</Animated.Text>
        <View style={styles.dots}>
          {steps.map((s) => <View key={s} style={[styles.dot, { opacity: step === s ? 1 : 0.4, width: step === s ? 22 : 8 }]} />)}
        </View>
      </LinearGradient>

      {step !== 'battery' ? (
        <ScrollView key={step + province} contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {step === 'lang' && (
            <View>
              <Text style={[styles.label, tf('bold'), { color: c.text }]}>{t('language')}</Text>
              <View style={styles.langRow}>
                {(['en', 'ur'] as const).map((l) => (
                  <Tap key={l} onPress={() => set({ lang: l })} style={[styles.lang, { backgroundColor: lang === l ? c.primary : c.card, borderColor: lang === l ? c.primary : c.border }]}>
                    <Text style={{ fontFamily: l === 'ur' ? font.urdu : font.semi, fontSize: 15, color: lang === l ? '#fff' : c.text }}>
                      {l === 'en' ? 'English' : 'اردو'}
                    </Text>
                  </Tap>
                ))}
              </View>
            </View>
          )}
          {step === 'place' && (
            <View style={{ gap: 8 }}>
              <Text style={[styles.label, tf('bold'), { color: c.text, marginBottom: 2 }]}>📍 {province ? PROVINCE_NAMES[province] : t('pickCity')}</Text>
              {!province && choose(null, t('allPakistan'), () => setCity(null))}
              {!province && (Object.keys(PROVINCE_NAMES) as Province[]).map((p) => choose(p, PROVINCE_NAMES[p], () => {
                // Islamabad has a single district: picking the province is enough
                const only = Object.keys(DISTRICTS).filter((d) => DISTRICTS[d] === p);
                if (only.length === 1) setCity(only[0]!);
                else { setProvince(p); setCity(p); }
              }, true))}
              {province && (
                <View style={[styles.search, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Icon name="magnify" size={18} color={c.faint} />
                  <TextInput value={search} onChangeText={setSearch} placeholder={t('search')} placeholderTextColor={c.faint}
                    style={{ flex: 1, fontFamily: font.regular, color: c.text }} autoCorrect={false} />
                </View>
              )}
              {province && !search && choose(province, t('wholeProvince'), () => setCity(province))}
              {province && districts.map((d) => choose(d, d, () => setCity(d)))}
            </View>
          )}
          {step === 'cats' && (
            <View>
              <Text style={[styles.label, tf('bold'), { color: c.text, marginBottom: 4 }]}>💼 {t('pickCategories')}</Text>
              <Text style={[tf(), { color: c.sub, fontSize: 12.5, marginBottom: 10 }]}>{t('pickCategoriesHint')}</Text>
              <View style={styles.cats}>
                <Chip icon="format-list-bulleted" label={t('allJobs')} active={cats.length === 0} onPress={() => setCats([])} />
                {ALL_CATEGORIES.map((k) => <Chip key={k} label={t(`cat.${k}`)} active={cats.includes(k)} onPress={() => toggleCat(k)} />)}
              </View>
            </View>
          )}
        </ScrollView>
      ) : (
        <Animated.View style={{ padding: 22, gap: 16 }}>
          <View style={[styles.battery, { backgroundColor: c.warn + '1A' }]}>
            <Icon name="battery-heart-variant" size={44} color={c.warn} />
          </View>
          <Text style={[tf('bold'), { color: c.text, fontSize: 19, textAlign: 'center' }]}>{t('batteryTitle')}</Text>
          <Text style={[tf(), { color: c.sub, fontSize: 13.5, lineHeight: 21, textAlign: 'center' }]}>{t('batteryBody')}</Text>
          <Tap onPress={() => openBatterySettings()} style={[styles.btn, { backgroundColor: c.warn }]}>
            <Icon name="cog-outline" size={20} color="#fff" />
            <Text style={[styles.btnText, tf('bold')]}>{t('batteryOpen')}</Text>
          </Tap>
        </Animated.View>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14, backgroundColor: c.bg, borderTopColor: c.border }]}>
        <Tap onPress={finish} style={styles.skip}>
          <Text style={[tf(), { color: c.sub, fontSize: 14 }]}>{t('skip')}</Text>
        </Tap>
        <Tap onPress={next} style={{ flex: 1 }}>
          <LinearGradient colors={[c.primaryDark, c.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btn}>
            <Text style={[styles.btnText, tf('bold')]}>{t('continueBtn')}</Text>
            <Icon name="arrow-right" size={20} color="#fff" />
          </LinearGradient>
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 22, paddingBottom: 26, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, alignItems: 'center' },
  logo: { width: 76, height: 76, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logoDot: { position: 'absolute', top: 12, right: 12, width: 14, height: 14, borderRadius: 7 },
  title: { color: '#fff', fontSize: 22, textAlign: 'center', marginTop: 16 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13.5, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 16 },
  dot: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  label: { fontSize: 15, marginBottom: 10 },
  back: { position: 'absolute', left: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langRow: { flexDirection: 'row', gap: 10 },
  lang: { flex: 1, height: 50, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  battery: { width: 92, height: 92, borderRadius: 46, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  skip: { paddingHorizontal: 10, paddingVertical: 14 },
  btn: { flexDirection: 'row', gap: 8, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 16 },
});
