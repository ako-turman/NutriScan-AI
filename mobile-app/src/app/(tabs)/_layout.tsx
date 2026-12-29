import AppTabs from '@/components/app-tabs';
import SessionGate from '@/components/session-gate';

export default function TabsLayout() {
  return (
    <SessionGate>
      <AppTabs />
    </SessionGate>
  );
}