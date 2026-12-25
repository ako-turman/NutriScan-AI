import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppButton from '@/components/app-button';
import AppInput from '@/components/app-input';
import ProductCard from '@/components/product-card';
import { products, type Product } from '@/data/products';

export default function ScanScreen() {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  function searchProducts() {
    Keyboard.dismiss();

    const value = query.trim().toLocaleLowerCase('ru-RU');

    if (!value) {
      setError('Введите название или тестовый штрихкод.');
      setResults([]);
      setSearched(false);
      return;
    }

    setError('');

    setResults(
      products.filter(
        (product) =>
          product.name.toLocaleLowerCase('ru-RU').includes(value) ||
          product.barcode.toLocaleLowerCase('ru-RU') === value,
      ),
    );

    setSearched(true);
  }

  function openScanner() {
    Keyboard.dismiss();
    router.push('/barcode-scanner');
  }

  function openProduct(id: string) {
    router.push({
      pathname: '/product',
      params: { id },
    });
  }

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View>
              <Text style={styles.title}>Сканер и поиск</Text>

              <Text style={styles.description}>
                Откройте демонстрацию сканирования или найдите
                продукт вручную.
              </Text>

              <View style={styles.scanCard}>
                <Text style={styles.cardTitle}>
                  Сканирование штрихкода
                </Text>

                <Text style={styles.description}>
                  Посмотрите, как будет выглядеть переход
                  от сканирования к карточке продукта.
                </Text>

                <View style={styles.buttonContainer}>
                  <AppButton
                    title="Сканировать штрихкод"
                    onPress={openScanner}
                  />
                </View>

                <Text style={styles.hint}>
                  Демонстрационный режим без камеры.
                </Text>
              </View>

              <Text style={styles.sectionTitle}>
                Поиск вручную
              </Text>

              <Text style={styles.description}>
                Тестовые продукты: яблоко, натуральный йогурт
                и овсяные хлопья.
              </Text>

              <AppInput
                label="Название или тестовый штрихкод"
                accessibilityLabel="Название продукта или штрихкод"
                placeholder="Например, яблоко или demo003"
                value={query}
                error={error}
                onChangeText={(value) => {
                  setQuery(value);
                  setSearched(false);
                  setResults([]);
                  setError('');
                }}
                returnKeyType="search"
                onSubmitEditing={searchProducts}
                autoCorrect={false}
                autoCapitalize="none"
              />

              <View style={styles.buttonContainer}>
                <AppButton
                  title="Найти продукт"
                  onPress={searchProducts}
                />
              </View>

              {searched ? (
                <Text style={styles.resultTitle}>
                  Результаты: {results.length}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {searched
                ? 'Ничего не найдено. Попробуйте «яблоко», «йогурт» или «овсяные».'
                : 'Введите название продукта и нажмите «Найти продукт».'}
            </Text>
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() => openProduct(item.id)}
            />
          )}
        />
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
    paddingBottom: 140,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#721332',
  },
  description: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 23,
    color: '#89616F',
  },
  scanCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    marginTop: 24,
  },
  cardTitle: {
    color: '#51172C',
    fontSize: 20,
    fontWeight: '600',
  },
  sectionTitle: {
    color: '#51172C',
    fontSize: 22,
    fontWeight: '600',
    marginTop: 30,
  },
  hint: {
    color: '#89616F',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 12,
  },
  buttonContainer: {
    marginTop: 16,
  },
  resultTitle: {
    marginTop: 28,
    marginBottom: 14,
    color: '#51172C',
    fontSize: 19,
    fontWeight: '600',
  },
  empty: {
    marginTop: 24,
    color: '#89616F',
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
  },
});