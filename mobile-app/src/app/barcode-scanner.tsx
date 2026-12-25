import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { products } from '@/data/products';

export default function BarcodeScannerScreen() {
  const router = useRouter();

  // Берём продукт из существующих тестовых данных.
  const exampleProduct =
    products.find((product) => product.id === 'yogurt') ?? products[0];

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/scan');
    }
  }

  function showExample() {
    if (!exampleProduct) return;

    router.push({
      pathname: '/product',
      params: { id: exampleProduct.id },
    });
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          style={styles.backButton}
          onPress={goBack}
        >
          <Text style={styles.backText}>‹ Назад к поиску</Text>
        </Pressable>

        <Text style={styles.title}>Сканирование</Text>

        <View style={styles.badge}>
          <Text style={styles.badgeText}>ДЕМОНСТРАЦИОННЫЙ РЕЖИМ</Text>
        </View>

        <Text style={styles.description}>
          Это макет сканера. Камера не включается, реальный штрихкод не
          распознаётся.
        </Text>

        <View style={styles.preview}>
          <View style={styles.scanFrame}>
            <Text style={styles.frameTitle}>Область штрихкода</Text>

            <View
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.barcode}
            >
              {[3, 6, 2, 4, 7, 2, 5, 3, 6, 2, 4, 3].map((width, index) => (
                <View key={index} style={[styles.bar, { width }]} />
              ))}
            </View>

            <Text style={styles.frameHint}>
              Иллюстрация, не настоящий штрихкод
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Пример результата</Text>

          <Text style={styles.description}>
            {exampleProduct
              ? `Кнопка ниже откроет тестовый продукт «${exampleProduct.name}». Затем можно указать порцию и добавить его в дневник.`
              : 'Тестовые продукты не найдены. Вернитесь к поиску.'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={!exampleProduct}
          style={[
            styles.primaryButton,
            !exampleProduct && styles.disabledButton,
          ]}
          onPress={showExample}
        >
          <Text style={styles.primaryButtonText}>Показать пример продукта</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          style={styles.secondaryButton}
          onPress={goBack}
        >
          <Text style={styles.backText}>Вернуться к поиску</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF4F7',
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: 24,
    paddingBottom: 60,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 12,
    marginBottom: 20,
  },
  backText: {
    color: '#721332',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    color: '#51172C',
    fontSize: 30,
    fontWeight: '700',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0D8E2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 16,
  },
  badgeText: {
    color: '#721332',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  description: {
    color: '#89616F',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
  },
  preview: {
    backgroundColor: '#F0D8E2',
    borderRadius: 26,
    padding: 24,
    marginTop: 24,
    minHeight: 230,
    justifyContent: 'center',
  },
  scanFrame: {
    borderWidth: 2,
    borderColor: '#721332',
    borderRadius: 18,
    paddingVertical: 24,
    paddingHorizontal: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  frameTitle: {
    color: '#51172C',
    fontSize: 16,
    fontWeight: '600',
  },
  barcode: {
    flexDirection: 'row',
    gap: 5,
    height: 70,
    marginVertical: 20,
    alignItems: 'stretch',
  },
  bar: {
    backgroundColor: '#51172C',
  },
  frameHint: {
    color: '#89616F',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginTop: 20,
  },
  cardTitle: {
    color: '#51172C',
    fontSize: 19,
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: '#721332',
    borderRadius: 16,
    padding: 17,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  secondaryButton: {
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 6,
  },
  disabledButton: {
    opacity: 0.5,
  },
});
