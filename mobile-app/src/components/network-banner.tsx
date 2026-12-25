import { useNetInfo } from '@react-native-community/netinfo';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function NetworkBanner() {
  const { isConnected, isInternetReachable } = useNetInfo();

  const offline = isConnected === false || isInternetReachable === false;

  if (!offline) {
    return null;
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.banner}>
      <Text accessibilityRole="alert" style={styles.title}>
        Нет интернета
      </Text>

      <Text style={styles.description}>
        Дневник и поиск по тестовым продуктам доступны. Проверьте подключение.
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#721332',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 8,
  },
  description: {
    color: '#FFFFFF',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 4,
  },
});
