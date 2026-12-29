import { Redirect } from 'expo-router';

import SessionGate from '@/components/session-gate';

export default function Index() {
  return (
    <SessionGate>
      <Redirect href="/(tabs)/home" />
    </SessionGate>
  );
}