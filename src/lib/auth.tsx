import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, type User } from './api';
import { ensureSupabaseClient, getSupabaseClientSync } from './supabase';

export type ExchangeSupabaseOptions = {
  displayName?: string;
  flow?: 'signup' | 'signin' | 'verify';
  mfaCode?: string;
  recoveryCode?: string;
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  supabaseEnabled: boolean;
  refresh: () => Promise<User | null>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  exchangeSupabaseSession: (accessToken: string, options?: ExchangeSupabaseOptions) => Promise<User>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({
  user: null,
  loading: true,
  supabaseEnabled: false,
  refresh: async () => null,
  setUser: () => {},
  exchangeSupabaseSession: async () => {
    throw new Error('AuthProvider not mounted');
  },
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [supabaseEnabled, setSupabaseEnabled] = useState(() => Boolean(getSupabaseClientSync()));

  const exchangeSupabaseSession = useCallback(async (accessToken: string, options?: ExchangeSupabaseOptions): Promise<User> => {
    const res = await api.post<{ user: User }>('/api/auth/supabase/exchange', {
      accessToken,
      ...options,
    });
    setUser(res.user);
    return res.user;
  }, []);

  const refresh = useCallback(async (): Promise<User | null> => {
    try {
      const { user: currentUser } = await api.get<{ user: User }>('/api/auth/me');
      setUser(currentUser);
      return currentUser;
    } catch {
      // Only recover session from Supabase storage when not in an auth callback route.
      const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
      const onCallbackRoute = pathname === '/verify-email' || pathname === '/reset-password';
      try {
        const { client, config } = await ensureSupabaseClient();
        setSupabaseEnabled(config.enabled);
        if (client && !onCallbackRoute) {
          const { data } = await client.auth.getSession();
          const token = data?.session?.access_token;
          const confirmed = Boolean(data?.session?.user?.email_confirmed_at || (data?.session?.user as any)?.confirmed_at);
          if (token && confirmed) {
            const exchanged = await api.post<{ user: User }>('/api/auth/supabase/exchange', {
              accessToken: token,
              flow: 'signin',
            });
            setUser(exchanged.user);
            return exchanged.user;
          }
        }
      } catch {
        // Ignore silent restore errors (e.g. MFA still required or unconfirmed email).
      }
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;

    void (async () => {
      const { client, config } = await ensureSupabaseClient();
      if (!active) return;
      setSupabaseEnabled(config.enabled);

      if (client) {
        const { data } = client.auth.onAuthStateChange((event) => {
          if (!active) return;
          if (event === 'SIGNED_OUT') {
            setUser((prev) => (prev?.authProvider === 'supabase' ? null : prev));
          } else if (event === 'TOKEN_REFRESHED') {
            void (async () => {
              const sessRes = await client.auth.getSession();
              const token = sessRes.data?.session?.access_token;
              if (token) {
                await api.post('/api/auth/supabase/exchange', { accessToken: token, flow: 'signin' }).catch(() => {});
              }
            })();
          }
        });
        subscription = data.subscription;
      }

      if (active) {
        await refresh();
      }
    })();

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await api.post('/api/auth/signout').catch(() => {});
    const client = getSupabaseClientSync() ?? (await ensureSupabaseClient()).client;
    if (client) {
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    setUser(null);
  }, []);

  return (
    <Ctx.Provider value={{ user, loading, supabaseEnabled, refresh, setUser, exchangeSupabaseSession, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
