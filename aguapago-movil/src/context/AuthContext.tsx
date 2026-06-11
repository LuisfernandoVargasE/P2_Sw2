import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { registerForPushNotificationsAsync } from '../utils/notifications';

type Session = {
  id: string;
  email: string;
  rol: 'CLIENTE' | 'ADMIN';
  nombre?: string | null;
};

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  login: (session: Session) => Promise<void>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue>({
  session: null,
  loading: true,
  login: async () => undefined,
  logout: async () => undefined,
});

const STORAGE_KEY = 'aguapago-session';
const USUARIOS_SERVICE_URL =
  Constants.expoConfig?.extra?.usuariosServiceUrl ?? 'http://192.168.1.8:8081';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setSession(parsed);
        }
      } catch (error) {
        console.warn('No se pudo recuperar la sesión', error);
        await AsyncStorage.removeItem(STORAGE_KEY);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const syncPushToken = useCallback(async (usuarioId: string) => {
    try {
      const token = await registerForPushNotificationsAsync();
      if (!token) {
        return;
      }

      await fetch(`${USUARIOS_SERVICE_URL}/api/notificaciones/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          usuarioId: Number(usuarioId),
          expoPushToken: token,
        }),
      });
    } catch (error) {
      console.warn('No se pudo sincronizar el token push', error);
    }
  }, []);

  const login = useCallback(async (newSession: Session) => {
    setSession(newSession);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newSession));
  }, []);

  const logout = useCallback(async () => {
    setSession(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }, []);

  const value = useMemo(
    () => ({
      session,
      loading,
      login,
      logout,
    }),
    [session, loading, login, logout],
  );

  useEffect(() => {
    if (session?.id) {
      syncPushToken(session.id);
    }
  }, [session, syncPushToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}