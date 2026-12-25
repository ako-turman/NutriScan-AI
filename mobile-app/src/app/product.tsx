import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppButton from '@/components/app-button';
import AppInput from '@/components/app-input';
import { useDiary } from '@/context/diary-context';
import { products } from '@/data/products';

export default function ProductScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{
    id?: string | string[];
  }>();

  const productId = Array.isArray(id) ? id[0] : id;
  const product = products.find((item) => item.id === productId);

  const { addEntry, ready, saving, error, retry } = useDiary();

  const [gramsText, setGramsText] = useState('100');
  const [message, setMessage] = useState('');
  const submitting = useRef(false);

  const normalizedWeight = gramsText.trim().replace(',', '.');
  const grams = Number(normalizedWeight);

  const validGrams =
    /^\d+(\.\d+)?$/.test(normalizedWeight) &&
    Number.isFinite(grams) &&
    grams > 0 &&
    grams <= 10000;

  const weightError = validGrams
    ? ''
    : 'Введите вес больше 0 и не больше 10 000 г.';

  const factor = validGrams ? grams / 100 : 0;

  const buttonTitle = error
    ? 'Дневник недоступен'
    : !ready
      ? 'Загрузка дневника…'
      : 'Добавить в дневник';

  function goBack() {
    Keyboard.dismiss();

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/scan');
    }
  }

  async function saveProduct() {
    if (
      !product ||
      submitting.current ||
      saving ||
      !ready ||
      error
    ) {
      return;
    }

    if (!validGrams) {
      setMessage('Введите вес больше 0 и не больше 10 000 г.');
      return;
    }

    Keyboard.dismiss();
    submitting.current = true;
    setMessage('');

    try {
      await addEntry(product, grams);
    } catch (cause) {
      setMessage(
        cause instanceof Error
          ? cause.message
          : 'Не удалось сохранить запись.',
      );

      submitting.current = false;
      return;
    }

    submitting.current = false;
    router.navigate('/diary');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Pressable
            accessibilityRole="button"
            style={styles.backButton}
            onPress={goBack}
          >
            <Text style={styles.backText}>‹ Назад</Text>
          </Pressable>

          {product ? (
            <>
              <Text style={styles.label}>КАРТОЧКА ПРОДУКТА</Text>

              <Text style={styles.title}>{product.name}</Text>

              <Text style={styles.description}>
                Демонстрационный продукт. Показатели рассчитаны
                для указанной порции.
              </Text>

              <AppInput
                label="Вес порции, г"
                accessibilityLabel="Вес порции в граммах"
                value={gramsText}
                onChangeText={(value) => {
                  setGramsText(value);
                  setMessage('');
                }}
                error={weightError}
                keyboardType="decimal-pad"
                placeholder="100"
                editable={!saving}
              />

              <View style={styles.card}>
                <Text style={styles.muted}>
                  Энергетическая ценность
                </Text>

                <Text style={styles.energy}>
                  {validGrams
                    ? Math.round(product.calories * factor)
                    : '—'}{' '}
                  ккал
                </Text>

                <View style={styles.row}>
                  <Text style={styles.muted}>Белки</Text>

                  <Text style={styles.value}>
                    {validGrams
                      ? (product.protein * factor).toFixed(1)
                      : '—'}{' '}
                    г
                  </Text>
                </View>

                <View style={styles.row}>
                  <Text style={styles.muted}>Жиры</Text>

                  <Text style={styles.value}>
                    {validGrams
                      ? (product.fat * factor).toFixed(1)
                      : '—'}{' '}
                    г
                  </Text>
                </View>

                <View style={styles.row}>
                  <Text style={styles.muted}>Углеводы</Text>

                  <Text style={styles.value}>
                    {validGrams
                      ? (product.carbs * factor).toFixed(1)
                      : '—'}{' '}
                    г
                  </Text>
                </View>
              </View>

              <Text style={styles.description}>
                Тестовый штрихкод: {product.barcode}
              </Text>

              {error ? (
                <View style={styles.errorCard}>
                  <Text
                    accessibilityRole="alert"
                    style={styles.error}
                  >
                    {error}
                  </Text>

                  <View style={styles.buttonContainer}>
                    <AppButton
                      title="Повторить загрузку"
                      onPress={retry}
                    />
                  </View>
                </View>
              ) : null}

              {message ? (
                <Text
                  accessibilityRole="alert"
                  style={styles.error}
                >
                  {message}
                </Text>
              ) : null}

              <View style={styles.buttonContainer}>
                <AppButton
                  title={buttonTitle}
                  onPress={saveProduct}
                  loading={saving || (!ready && !error)}
                  disabled={!ready || !validGrams || Boolean(error)}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.title}>Продукт не найден</Text>

              <Text style={styles.description}>
                Вернитесь к поиску и выберите продукт ещё раз.
              </Text>

              <View style={styles.buttonContainer}>
                <AppButton
                  title="Вернуться к поиску"
                  onPress={() => router.replace('/scan')}
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF4F7',
  },
  keyboard: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingBottom: 60,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 12,
    paddingRight: 20,
    marginBottom: 20,
  },
  backText: {
    color: '#721332',
    fontSize: 18,
    fontWeight: '600',
  },
  label: {
    color: '#89616F',
    fontSize: 11,
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  title: {
    color: '#51172C',
    fontSize: 30,
    fontWeight: '700',
  },
  description: {
    color: '#89616F',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    marginTop: 28,
  },
  muted: {
    color: '#89616F',
    fontSize: 16,
    flexShrink: 1,
  },
  energy: {
    color: '#721332',
    fontSize: 38,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 16,
    rowGap: 4,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F0D8E2',
  },
  value: {
    color: '#51172C',
    fontSize: 17,
    fontWeight: '600',
  },
  error: {
    color: '#A12036',
    marginTop: 14,
    fontSize: 14,
    lineHeight: 21,
  },
  errorCard: {
    marginTop: 12,
  },
  buttonContainer: {
    marginTop: 24,
  },
});