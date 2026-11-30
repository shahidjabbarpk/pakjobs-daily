import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Category } from '@/lib/types';
import { Chip, Tap } from './ui';

/**
 * "Which jobs do you want?" - categories for Home's "For you", or All jobs.
 * Opens by itself once for users who never answered it, and from Home's edit chip.
 */
export function CategorySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const current = useApp((s) => s.homeCategories);
  const set = useApp((s) => s.set);
  const [cats, setCats] = useState<Category[]>(current);
  useEffect(() => { if (visible) setCats(current); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k: Category) => setCats((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  const save = () => {
    const all = cats.length === 0 || cats.length === ALL_CATEGORIES.length;
    set({ homeCategories: all ? [] : cats, homeScope: 'forYou', catsAsked: true, ...(all ? {} : { alertCategories: cats }) });
    onClose();
  };
  const close = () => { set({ catsAsked: true }); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 16 }]}>
        <Text style={[tf('bold'), { color: c.text, fontSize: 18 }]}>💼 {t('pickCategories')}</Text>
        <Text style={[tf(), { color: c.sub, fontSize: 12.5, marginTop: 4, marginBottom: 14 }]}>{t('pickCategoriesHint')}</Text>
        <View style={styles.wrap}>
          <Chip icon="format-list-bulleted" label={t('allJobs')} active={cats.length === 0} onPress={() => setCats([])} />
          {ALL_CATEGORIES.map((k) => <Chip key={k} label={t(`cat.${k}`)} active={cats.includes(k)} onPress={() => toggle(k)} />)}
        </View>
        <Tap onPress={save} style={[styles.btn, { backgroundColor: c.primary }]}>
          <Text style={[tf('bold'), { color: '#fff', fontSize: 15 }]}>{t('continueBtn')}</Text>
        </Tap>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
});
