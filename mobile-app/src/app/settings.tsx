import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
  const router = useRouter();

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Вернуться в профиль"
          style={styles.backButton}
          onPress={goBack}
        >
          <Text style={styles.backText}>‹ Назад</Text>
        </Pressable>

        <Text style={styles.title}>Настройки</Text>

        <Text style={styles.description}>
          Информация о приложении и переход к экрану входа.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>NutriScan AI</Text>
          <Text style={styles.cardDescription}>
            Дневник питания и поиск продуктов.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Режим работы</Text>
          <Text style={styles.cardDescription}>
            Демонстрационный вход. Поиск использует тестовые продукты, а записи
            дневника сохраняются на устройстве.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          style={styles.primaryButton}
          onPress={() => router.replace('/login')}
        >
          <Text style={styles.primaryButtonText}>Перейти на экран входа</Text>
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
    paddingRight: 20,
    marginBottom: 20,
  },
  backText: {
    color: '#721332',
    fontSize: 18,
    fontWeight: '600',
  },
  title: {
    color: '#721332',
    fontSize: 28,
    fontWeight: '700',
  },
  description: {
    color: '#89616F',
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    marginTop: 16,
  },
  cardTitle: {
    color: '#51172C',
    fontSize: 18,
    fontWeight: '600',
  },
  cardDescription: {
    color: '#89616F',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 10,
  },
  primaryButton: {
    backgroundColor: '#721332',
    borderRadius: 16,
    paddingVertical: 17,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 28,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
