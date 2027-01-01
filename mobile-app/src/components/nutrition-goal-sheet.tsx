import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/services/api-client';
import {
  loadNutritionTarget, requestNutritionEstimate, saveNutritionTarget, valuesFromDraft,
  type CalorieLimits, type NutritionTarget, type TargetDraft, type TargetValues,
} from '@/services/nutrition-api';
import { loadProfileFromApi, type ServerProfile } from '@/services/profile-api';

type Props = {
  onClose: () => void;
  onSaved: (target: NutritionTarget) => void;
  onOpenProfile: () => void;
};

const emptyDraft: TargetDraft = { calories: '', protein: '20', fat: '30', carbs: '50' };

export default function NutritionGoalSheet({ onClose, onSaved, onOpenProfile }: Props) {
  const { user, request } = useAuth();
  const userId = user?.id ?? null;
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<ServerProfile | null>(null);
  const [draft, setDraft] = useState<TargetDraft>(emptyDraft);
  const [revision, setRevision] = useState<string | null>(null);
  const [range, setRange] = useState<CalorieLimits | null>(null);
  const [basis, setBasis] = useState<number | null>(null);
  const [review, setReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(false);
  const lock = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setError('');
    setConfirmed(false);
    setProfile(null);
    setDraft(emptyDraft);
    setRevision(null);
    setRange(null);
    setBasis(null);
    setReview(false);
    async function load() {
      if (!userId) return;
      try {
        const [savedProfile, target] = await Promise.all([
          loadProfileFromApi(request, userId), loadNutritionTarget(request, userId),
        ]);
        if (!active) return;
        setProfile(savedProfile);
        if (target) {
          setDraft({
            calories: String(target.calories_kcal),
            protein: String(target.distribution_percent.protein),
            fat: String(target.distribution_percent.fat),
            carbs: String(target.distribution_percent.carbs),
          });
          setBasis(target.basis_maintenance_kcal);
          setReview(target.requires_review);
          if (!target.requires_review) {
            setRevision(target.profile_revision);
            setRange(target.adjustment_limits);
          }
        }
      } catch (failure) {
        if (active) setLoadError(failure instanceof Error ? failure.message : 'Не удалось загрузить настройки цели.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, request, attempt]);

  const busy = calculating || saving;
  function change(field: keyof TargetDraft, value: string) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setError('');
  }
  function showMethod() {
    Alert.alert('Как считаем',
      'EER 2023 даёт ориентир калорийности для поддержания текущего веса. Расчёт применяется к взрослым от 19 лет вне беременности и грудного вскармливания.\n\n' +
      'Начальные доли БЖУ: 20% / 30% / 50%. Их можно изменить. Белки и углеводы: 4 ккал/г, жиры: 9 ккал/г.\n\n' +
      'В общем режиме ручная коррекция ограничена ±20% от оценки, минимумом 1000 ккал; при недостаточной массе снижение относительно оценки недоступно. Это ограничения этой версии, а не гарантия индивидуальной безопасности.\n\n' +
      'Цель снижения или набора в профиле не назначает дефицит автоматически. Для индивидуального или лечебного питания нужен отдельный подбор.');
  }

  async function calculate() {
    if (lock.current || !confirmed || !profile || !mounted.current) return;
    lock.current = true;
    setCalculating(true);
    setError('');
    try {
      const estimate = await requestNutritionEstimate(request, { confirmedGeneralAdult: confirmed });
      if (!mounted.current) return;
      setBasis(estimate.maintenance_kcal);
      setRevision(estimate.profile_revision);
      setRange(estimate.adjustment_limits);
      setReview(false);
      setDraft({
        calories: String(estimate.maintenance_kcal), protein: '20', fat: '30', carbs: '50',
      });
      if (!estimate.adjustment_limits) {
        setError('Для этих параметров настройка цели в общем режиме недоступна. Нужен индивидуальный подбор.');
      }
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Не удалось получить расчёт.');
    } finally {
      lock.current = false;
      if (mounted.current) setCalculating(false);
    }
  }

  async function save() {
    if (lock.current || !userId || !confirmed || !revision || !mounted.current) return;
    setError('');
    let values: TargetValues;
    try { values = valuesFromDraft(draft, range); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Проверьте значения цели.');
      return;
    }
    lock.current = true;
    setSaving(true);
    try {
      const target = await saveNutritionTarget(request, userId, values, revision, confirmed);
      if (mounted.current) onSaved(target);
    } catch (failure) {
      if (mounted.current) {
        if (failure instanceof ApiError && failure.status === 409) {
          setRevision(null); setRange(null); setReview(true);
        }
        setError(failure instanceof Error ? failure.message : 'Не удалось сохранить цель.');
      }
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => { if (!saving) onClose(); }}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.frame}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>Дневная цель КБЖУ</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Закрыть настройку цели" disabled={saving} onPress={onClose} style={styles.close}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 24 }}>
              {loading ? <ActivityIndicator color="#721332" style={styles.spinner} /> : loadError ? (
                <>
                  <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text>
                  <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={styles.outlineButton}>
                    <Text style={styles.link}>Повторить загрузку</Text>
                  </Pressable>
                </>
              ) : !profile ? (
                <>
                  <Text style={styles.hint}>Сначала заполните и сохраните параметры профиля.</Text>
                  <Pressable accessibilityRole="button" style={styles.button} onPress={onOpenProfile}>
                    <Text style={styles.buttonText}>Открыть профиль</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable accessibilityRole="button" onPress={showMethod} style={styles.methodButton}>
                    <Text style={styles.link}>Как считаем</Text>
                  </Pressable>
                  {review ? <Text style={styles.hint}>Параметры профиля изменились. Повторите расчёт перед сохранением новой цели.</Text> : null}
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmed, disabled: busy }} disabled={busy} onPress={() => setConfirmed(value => !value)} style={styles.confirmation}>
                    <Text style={styles.check}>{confirmed ? '✓' : '○'}</Text>
                    <Text style={styles.confirmationText}>Мне подходят условия: возраст от 19 лет, вне беременности и грудного вскармливания.</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy || !confirmed} onPress={calculate} style={[styles.outlineButton, (busy || !confirmed) && styles.disabled]}>
                    {calculating ? <ActivityIndicator color="#721332" /> : null}
                    <Text style={styles.link}>{calculating ? 'Считаем…' : 'Заполнить по расчёту'}</Text>
                  </Pressable>
                  {basis !== null ? <Text style={styles.basis}>Оценка поддержания: {basis.toLocaleString('ru-RU')} ккал</Text> : null}
                  <Text style={styles.label}>Ваша цель, ккал в сутки</Text>
                  <TextInput accessibilityLabel="Дневная цель в килокалориях" value={draft.calories} onChangeText={value => change('calories', value)} keyboardType="number-pad" editable={!busy} maxLength={5} style={styles.input} placeholder="Сначала выполните расчёт" placeholderTextColor="#89616F" />
                  <Text style={styles.sectionTitle}>Распределение энергии, %</Text>
                  <View style={styles.shares}>
                    {([
                      { field: 'protein', label: 'Белки' },
                      { field: 'fat', label: 'Жиры' },
                      { field: 'carbs', label: 'Углеводы' },
                    ] as const).map(item => (
                      <View key={item.field} style={styles.share}>
                        <Text style={styles.shareLabel}>{item.label}</Text>
                        <TextInput accessibilityLabel={`${item.label}, процент энергии`} value={draft[item.field]} onChangeText={value => change(item.field, value)} keyboardType="decimal-pad" editable={!busy} maxLength={7} style={styles.input} />
                      </View>
                    ))}
                  </View>
                  {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !confirmed || !revision || !range, busy: saving }} disabled={busy || !confirmed || !revision || !range} onPress={save} style={[styles.button, (busy || !confirmed || !revision || !range) && styles.disabled]}>
                    {saving ? <ActivityIndicator color="#FFFFFF" /> : null}
                    <Text style={styles.buttonText}>{saving ? 'Сохраняем…' : 'Сохранить цель'}</Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(40, 12, 25, 0.35)' },
  frame: { width: '100%', maxHeight: '94%', flexShrink: 1 },
  sheet: { backgroundColor: '#FFF4F7', borderTopLeftRadius: 28, borderTopRightRadius: 28, flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 22, gap: 12 },
  title: { color: '#51172C', fontSize: 22, fontWeight: '700', flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#721332', fontSize: 32 },
  scroll: { flexShrink: 1 },
  spinner: { padding: 32 },
  hint: { color: '#89616F', fontSize: 14, lineHeight: 21, marginBottom: 12 },
  error: { color: '#A12036', fontSize: 14, lineHeight: 21, marginTop: 16 },
  methodButton: { alignSelf: 'flex-start', paddingVertical: 8 },
  link: { color: '#721332', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  confirmation: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14 },
  check: { color: '#721332', fontSize: 22, width: 24, textAlign: 'center' },
  confirmationText: { flex: 1, color: '#51172C', fontSize: 14, lineHeight: 21 },
  outlineButton: { borderWidth: 1, borderColor: '#721332', borderRadius: 14, padding: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  basis: { color: '#89616F', fontSize: 14, lineHeight: 21, marginTop: 14 },
  label: { color: '#51172C', fontSize: 15, fontWeight: '600', marginTop: 22, marginBottom: 8 },
  sectionTitle: { color: '#51172C', fontSize: 16, fontWeight: '600', marginTop: 22, marginBottom: 10 },
  shares: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  share: { flexGrow: 1, flexBasis: 80 },
  shareLabel: { color: '#89616F', fontSize: 13, marginBottom: 8 },
  input: { color: '#51172C', backgroundColor: '#FFFFFF', borderColor: '#E6CAD5', borderWidth: 1, borderRadius: 14, padding: 14, fontSize: 16 },
  button: { backgroundColor: '#721332', borderRadius: 16, padding: 17, marginTop: 24, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
