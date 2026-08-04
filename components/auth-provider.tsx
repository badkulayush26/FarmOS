'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import type { User, Session } from '@supabase/supabase-js';

type AuthContextType = {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  isLoading: true,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    const isDemo = typeof document !== 'undefined' && document.cookie.includes('farmos_demo_session=true');

    if (isDemo) {
      const demoUser: User = {
        id: 'demo-owner-id',
        app_metadata: { provider: 'email' },
        user_metadata: { full_name: 'Hukum Enterprise Owner' },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
        email: 'owner@hukumsfarm.com',
        phone: '',
        role: 'authenticated',
        updated_at: new Date().toISOString(),
      };
      setUser(demoUser);
      setSession({
        access_token: 'demo-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'demo-refresh-token',
        user: demoUser,
      });
      setIsLoading(false);
      return;
    }

    // Get initial session
    supabase.auth
      .getSession()
      .then(({ data: { session: initialSession } }) => {
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = async () => {
    document.cookie = 'farmos_demo_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    try {
      await supabase.auth.signOut();
    } catch (e) {
      // Ignore network errors on signout
    }
    window.location.href = '/auth';
  };

  return (
    <AuthContext.Provider value={{ user, session, isLoading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
