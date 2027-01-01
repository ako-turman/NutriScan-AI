import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { analyzeProduct, type ProductAnalysis } from '@/services/dietary-api';
import { summarizeAnalysis } from '@/services/dietary-presentation';

export default function ProductRestrictionsCard({ productId }: { productId: string }) {
  const { user, request } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const [result, setResult] = useState<ProductAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const sequence = useRef(0);

  useFocusEffect(useCallback(() => {
    let focused = true;
    function refresh() {
      const current = ++sequence.current;
      setLoading(true); setResult(null); setError(''); setExpanded(false);
      if (!userId) { setLoading(false); return; }
      void analyzeProduct(request, userId, productId).then((data) => {
        if (focused && sequence.current === current) setResult(data);
      }).catch((cause: unknown) => {
        if (focused && sequence.current === current) setError(cause instanceof Error ? cause.message : 'Не удалось проверить ограничения.');
      }).finally(() => { if (focused && sequence.current === current) setLoading(false); });
    }
    refresh();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { focused = false; sequence.current += 1; subscription.remove(); };
  }, [userId, request, productId, attempt]));

  const visible = result?.user_id === userId && result.product_id === productId ? result : null;
  const summary = visible ? summarizeAnalysis(visible) : null;
  return <View style={styles.card}>
    <Text style={styles.title}>Ваши ограничения</Text>
    {loading ? <ActivityIndicator style={styles.spacer} color="#721332" /> : visible && summary ? <>
      {summary.warnings.length ? <>
        <Text accessibilityRole="alert" style={styles.warningHeading}>Есть предупреждение</Text>
        {summary.warnings.map((message, index) => <Text key={index} style={styles.warning}>{message}</Text>)}
      </> : null}
      <Text style={styles.heading}>Состав</Text>
      <Text style={styles.text}>{visible.ingredients ?? 'Не указан.'}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.detailsButton} onPress={() => setExpanded((value) => !value)}>
        <Text style={styles.detailsLink}>{expanded ? 'Скрыть подробности' : summary.incomplete ? 'Проверено не всё · подробнее' : 'Подробнее о проверке'}</Text>
      </Pressable>
      {expanded ? <View>
        {summary.details.map((note, index) => <Text key={index} style={styles.hint}>{note}</Text>)}
        <Pressable accessibilityRole="button" style={styles.spacer} onPress={() => router.push('/profile')}><Text style={styles.link}>Изменить ограничения</Text></Pressable>
      </View> : null}
    </> : <>
      <Text accessibilityRole="alert" style={styles.warning}>{error || 'Не удалось проверить ограничения.'}</Text>
      <Pressable accessibilityRole="button" style={styles.spacer} onPress={() => setAttempt((value) => value + 1)}><Text style={styles.link}>Повторить</Text></Pressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 24, marginTop: 24 },
  title: { color: '#51172C', fontSize: 19, fontWeight: '600' },
  heading: { color: '#51172C', fontSize: 16, fontWeight: '600', marginTop: 16 },
  text: { color: '#51172C', fontSize: 15, lineHeight: 23, marginTop: 12 },
  hint: { color: '#89616F', fontSize: 13, lineHeight: 20, marginTop: 12 },
  warning: { color: '#A12036', fontSize: 15, lineHeight: 23, marginTop: 14 },
  warningHeading: { color: '#A12036', fontSize: 16, fontWeight: '600', marginTop: 16 },
  detailsButton: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
  detailsLink: { color: '#89616F', fontSize: 13 },
  link: { color: '#721332', fontSize: 15, fontWeight: '600' }, spacer: { marginTop: 18 },
});
