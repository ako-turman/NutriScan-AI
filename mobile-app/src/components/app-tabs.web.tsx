import { usePathname } from 'expo-router';
import {
  TabList,
  Tabs,
  TabSlot,
  TabTrigger,
} from 'expo-router/ui';
import { StyleSheet, Text, View } from 'react-native';

export default function AppTabs() {
  const pathname = usePathname();

  return (
    <Tabs style={styles.screen}>
      <View style={styles.content}>
        <TabSlot style={styles.slot} />
      </View>

      <TabList style={styles.tabList}>
        <TabTrigger
          name="home"
          href="/(tabs)/home"
          style={[
            styles.tab,
            pathname === '/home' && styles.selectedTab,
          ]}
        >
          <Text style={styles.tabText}>Главная</Text>
        </TabTrigger>

        <TabTrigger
          name="scan"
          href="/(tabs)/scan"
          style={[
            styles.tab,
            pathname === '/scan' && styles.selectedTab,
          ]}
        >
          <Text style={styles.tabText}>Сканер</Text>
        </TabTrigger>

        <TabTrigger
          name="diary"
          href="/(tabs)/diary"
          style={[
            styles.tab,
            pathname === '/diary' && styles.selectedTab,
          ]}
        >
          <Text style={styles.tabText}>Дневник</Text>
        </TabTrigger>

        <TabTrigger
          name="profile"
          href="/(tabs)/profile"
          style={[
            styles.tab,
            pathname === '/profile' && styles.selectedTab,
          ]}
        >
          <Text style={styles.tabText}>Профиль</Text>
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#FFF4F7',
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  slot: {
    flex: 1,
  },
  tabList: {
    flexDirection: 'row',
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E6CAD5',
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  selectedTab: {
    backgroundColor: '#F0D8E2',
  },
  tabText: {
    color: '#721332',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
});