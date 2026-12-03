import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (authUser) => {
    if (!supabase || !authUser) {
      setProfile(null);
      return null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      console.error('[OCCMS] Profile query failed:', { code: error.code, message: error.message });
      setProfile(null);
      return null;
    }

    if (data) {
      setProfile(data);
      return data;
    }

    // Fallback: create profile if trigger had not populated it yet
    const fallbackProfile = {
      id: authUser.id,
      full_name:
        authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'OCCMS User',
      email: authUser.email,
      phone: authUser.user_metadata?.phone || null,
      role: authUser.user_metadata?.role || 'citizen',
    };

    const { data: inserted, error: insertError } = await supabase
      .from('profiles')
      .upsert(fallbackProfile, { onConflict: 'id' })
      .select()
      .single();

    if (insertError) {
      console.error('Fallback profile creation failed:', insertError.message);
      setProfile(fallbackProfile);
      return fallbackProfile;
    }

    setProfile(inserted);
    return inserted;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    async function initSession() {
      try {
        const {
          data: { session: activeSession },
        } = await supabase.auth.getSession();
        if (!isMounted) return;
        setSession(activeSession);
        const authUser = activeSession?.user ?? null;
        setUser(authUser);
        if (authUser) {
          await fetchProfile(authUser);
        }
      } catch (err) {
        console.error('[OCCMS] Auth session initialization failed:', err?.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!isMounted) return;
      try {
        setSession(newSession);
        const authUser = newSession?.user ?? null;
        setUser(authUser);
        if (authUser) {
          await fetchProfile(authUser);
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.error('[OCCMS] Auth state handler failed:', err?.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = async ({ email, password }) => {
    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) {
      await fetchProfile(data.user);
    }
    return data;
  };

  const signUp = async ({ email, password, fullName, phone, role }) => {
    const client = requireSupabase();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          phone: phone || null,
          role: role || 'citizen',
        },
      },
    });
    if (error) throw error;
    if (data.user && data.session) {
      await fetchProfile(data.user);
    }
    return data;
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (user) {
      return fetchProfile(user);
    }
    return null;
  };

  const role = profile?.role || user?.user_metadata?.role || 'citizen';

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role,
        loading,
        isAuthenticated: Boolean(user),
        isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
