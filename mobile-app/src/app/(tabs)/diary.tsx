import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDiary } from '@/context/diary-context';

export default function DiaryScreen() {
  const router = useRouter();
  const { todayEntries, totals, ready, error, retry } = useDiary();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: '#FFF4F7' }}
      edges={['top', 'left', 'right']}
    >
      <ScrollView
        contentContainerStyle={{
          padding: 24,
          paddingBottom: 120,
          width: '100%',
          maxWidth: 600,
          alignSelf: 'center',
        }}
      >
        <Text style={{ fontSize: 28, fontWeight: '700', color: '#721332' }}>
          Дневник питания
        </Text>

        <Text style={{ marginTop: 12, color: '#89616F', fontSize: 16 }}>
          Записи за сегодня
        </Text>

        {error ? (
          <View style={{ marginTop: 24 }}>
            <Text accessibilityRole="alert" style={{ color: '#A12036' }}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={retry}
              style={{ paddingVertical: 16 }}
            >
              <Text style={{ color: '#721332', fontWeight: '600' }}>
                Повторить
              </Text>
            </Pressable>
          </View>
        ) : !ready ? (
          <Text style={{ marginTop: 24, color: '#89616F' }}>
            Загрузка дневника…
          </Text>
        ) : (
          <>
            <View
              style={{
                backgroundColor: '#FFFFFF',
                padding: 22,
                borderRadius: 22,
                marginTop: 24,
                marginBottom: 20,
              }}
            >
              <Text style={{ color: '#89616F' }}>Итого за сегодня</Text>
              <Text
                style={{
                  color: '#721332',
                  fontSize: 32,
                  fontWeight: '700',
                  marginTop: 8,
                }}
              >
                {Math.round(totals.calories)} ккал
              </Text>
              <Text style={{ color: '#89616F', marginTop: 10, lineHeight: 22 }}>
                Белки: {totals.protein.toFixed(1)} г{'\n'}Жиры:{' '}
                {totals.fat.toFixed(1)} г{'\n'}Углеводы:{' '}
                {totals.carbs.toFixed(1)} г
              </Text>
            </View>

            {todayEntries.length === 0 ? (
              <Text style={{ color: '#89616F', lineHeight: 24 }}>
                Сегодня записей пока нет. Добавьте первый продукт.
              </Text>
            ) : (
              [...todayEntries].reverse().map((entry) => (
                <View
                  key={entry.id}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 18,
                    padding: 20,
                    marginBottom: 12,
                  }}
                >
                  <Text
                    style={{
                      color: '#51172C',
                      fontSize: 18,
                      fontWeight: '600',
                    }}
                  >
                    {entry.name}
                  </Text>
                  <Text style={{ color: '#89616F', marginTop: 8 }}>
                    {entry.grams} г · {Math.round(entry.calories)} ккал
                  </Text>
                  <Text style={{ color: '#89616F', marginTop: 8 }}>
                    Б: {entry.protein.toFixed(1)} г · Ж: {entry.fat.toFixed(1)}{' '}
                    г · У: {entry.carbs.toFixed(1)} г
                  </Text>
                </View>
              ))
            )}

            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate('/scan')}
              style={{
                backgroundColor: '#721332',
                padding: 16,
                borderRadius: 16,
                alignItems: 'center',
                marginTop: 24,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
                Найти продукт
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
