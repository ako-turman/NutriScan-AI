import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import {
  AuthSessionManager,
  type AuthRequestOptions,
  type AuthSnapshot,
} from '@/services/auth-session';

export { SessionChangedError } from '@/services/auth-session';

type AuthContextValue = AuthSnapshot & {
  restoreSession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<boolean>;
  request: (path: string, options?: AuthRequestOptions) => Promise<unknown>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [manager] = useState(() => new AuthSessionManager());
  const snapshot = useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
    manager.getSnapshot,
  );

  useEffect(() => {
    void manager.restoreSession();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void manager.restoreSession();
      }
    });

    return () => subscription.remove();
  }, [manager]);

  return (
    <AuthContext.Provider
      value={{
        ...snapshot,
        restoreSession: manager.restoreSession,
        signIn: manager.signIn,
        signOut: manager.signOut,
        request: manager.request,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider.');
  }

  return context;
}
