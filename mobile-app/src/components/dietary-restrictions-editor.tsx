import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/services/api-client';
import { loadRestrictions, saveRestrictions, type DietaryValues, type Restrictions } from '@/services/dietary-api';
import { textFromRestrictions, valuesFromText, type RestrictionsText } from '@/services/dietary-presentation';

export default function DietaryRestrictionsEditor({ disabled = false }: { disabled?: boolean }) {
  const { user, request } = useAuth();
  const userId = user?.id ?? null;
  const [saved, setSaved] = useState<Restrictions | null>(null);
  const [draft, setDraft] = useState<RestrictionsText | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [conflict, setConflict] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const epoch = useRef(0);
  const submitting = useRef(false);

  function fill(data: Restrictions) {
    setSaved(data);
    setDraft(textFromRestrictions(data));
  }
  useEffect(() => {
    const current = ++epoch.current;
    setLoading(true); setSaved(null); setDraft(null); setError(''); setSuccess(''); setConflict(false);
    if (!userId) { setLoading(false); return; }
    void loadRestrictions(request, userId).then((data) => {
      if (epoch.current === current) fill(data);
    }).catch((cause: unknown) => {
      if (epoch.current === current) setError(cause instanceof Error ? cause.message : 'Не удалось загрузить ограничения.');
    }).finally(() => { if (epoch.current === current) setLoading(false); });
    return () => { epoch.current += 1; };
  }, [attempt, request, userId]);

  const locked = disabled || loading || saving;
  function changed() { setError(''); setSuccess(''); }
  async function save() {
    if (!draft || !saved || !userId || locked || submitting.current || conflict) return;
    let values: DietaryValues;
    try { values = valuesFromText(draft, saved.legacy_note); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Проверьте введённые ограничения.'); return; }
    Keyboard.dismiss();
    submitting.current = true; setSaving(true); changed();
    const current = epoch.current;
    try {
      const result = await saveRestrictions(request, userId, values, saved.version);
      if (current !== epoch.current) return;
      fill(result); setSuccess('Сохранено.');
    } catch (cause) {
      if (current !== epoch.current) return;
      setError(cause instanceof Error ? cause.message : 'Не удалось сохранить ограничения.');
      if (cause instanceof ApiError && cause.status === 409) setConflict(true);
    } finally {
      submitting.current = false;
      if (current === epoch.current) setSaving(false);
    }
  }
  function reload() {
    Alert.alert('Загрузить сохранённые ограничения?', 'Несохранённые изменения этого блока будут заменены.', [
      { text: 'Отмена', style: 'cancel' }, { text: 'Загрузить', onPress: () => setAttempt((value) => value + 1) },
    ]);
  }

  return <View style={styles.card}>
    <Text style={styles.title}>Аллергии и предпочтения</Text>
    {loading ? <ActivityIndicator style={styles.spacer} color="#721332" /> : draft && saved ? <>
      <Text style={styles.label}>На что у вас аллергия?</Text>
      <TextInput accessibilityLabel="Продукты, на которые у вас аллергия" multiline style={styles.input}
        placeholder="Например: молоко, мёд" placeholderTextColor="#89616F" value={draft.allergies}
        editable={!locked} onChangeText={(value) => { setDraft({ ...draft, allergies: value, noKnownAllergies: false }); changed(); }}
        maxLength={2000} autoCapitalize="none" autoCorrect={false} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: draft.noKnownAllergies, disabled: locked }}
        disabled={locked} style={styles.checkRow} onPress={() => {
          setDraft({ ...draft, allergies: '', noKnownAllergies: !draft.noKnownAllergies }); changed();
        }}>
        <Text style={[styles.checkMark, draft.noKnownAllergies && styles.checked]}>{draft.noKnownAllergies ? '☑' : '☐'}</Text>
        <Text style={styles.checkLabel}>Нет известных аллергий</Text>
      </Pressable>

      <Text style={styles.label}>Пищевые предпочтения</Text>
      <TextInput accessibilityLabel="Ваши пищевые предпочтения" multiline style={styles.input}
        placeholder="Например: без свинины, веганское питание" placeholderTextColor="#89616F" value={draft.preferences}
        editable={!locked} onChangeText={(value) => { setDraft({ ...draft, preferences: value, noPreferences: false }); changed(); }}
        maxLength={2000} autoCapitalize="none" autoCorrect={false} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: draft.noPreferences, disabled: locked }}
        disabled={locked} style={styles.checkRow} onPress={() => {
          setDraft({ ...draft, preferences: '', noPreferences: !draft.noPreferences }); changed();
        }}>
        <Text style={[styles.checkMark, draft.noPreferences && styles.checked]}>{draft.noPreferences ? '☑' : '☐'}</Text>
        <Text style={styles.checkLabel}>Нет дополнительных предпочтений</Text>
      </Pressable>
      <Text style={styles.hint}>Перечисляйте через запятую. Пустое поле — не указано.</Text>
      <Pressable accessibilityRole="button" disabled={locked || conflict} accessibilityState={{ disabled: locked || conflict }}
        style={[styles.button, (locked || conflict) && styles.disabled]} onPress={save}>
        <Text style={styles.buttonText}>{saving ? 'Сохранение…' : 'Сохранить ограничения'}</Text>
      </Pressable>
      {conflict ? <Pressable accessibilityRole="button" disabled={locked} onPress={reload} style={styles.spacer}><Text style={styles.link}>Загрузить текущие значения</Text></Pressable> : null}
    </> : <Pressable accessibilityRole="button" disabled={locked} onPress={() => setAttempt((value) => value + 1)} style={styles.spacer}><Text style={styles.link}>Повторить загрузку</Text></Pressable>}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {success ? <Text accessibilityRole="alert" style={styles.success}>{success}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, marginTop: 22 },
  title: { color: '#51172C', fontSize: 19, fontWeight: '600' },
  label: { color: '#51172C', fontSize: 15, fontWeight: '600', marginTop: 22, marginBottom: 10 },
  input: { backgroundColor: '#FFF4F7', borderWidth: 1, borderColor: '#E6CAD5', borderRadius: 14, padding: 14, minHeight: 88, color: '#51172C', fontSize: 16, textAlignVertical: 'top' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 8 },
  checkMark: { color: '#89616F', fontSize: 23 }, checked: { color: '#721332' },
  checkLabel: { color: '#89616F', fontSize: 13, flexShrink: 1 },
  hint: { color: '#89616F', fontSize: 12, lineHeight: 18, marginTop: 8 }, spacer: { marginTop: 18 },
  button: { backgroundColor: '#721332', borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 20 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 }, link: { color: '#721332', fontSize: 15, fontWeight: '600' },
  error: { color: '#A12036', fontSize: 14, lineHeight: 21, marginTop: 14 },
  success: { color: '#721332', fontSize: 14, marginTop: 12 },
});
