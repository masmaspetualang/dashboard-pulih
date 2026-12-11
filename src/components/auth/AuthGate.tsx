import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "../../app/queryClient";
import { supabase } from "../../lib/supabase";
import type { Profile } from "../../types/models";
import { DashboardLayout } from "../layout/DashboardLayout";
import { SignInPage } from "./SignInPage";

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const clearLoginError = useCallback(() => setLoginError(null), []);
  const [dark, setDark] = useState(
    () => localStorage.getItem("pulih-theme") === "dark",
  );
  useEffect(() => {
    if (!supabase) {
      setAuthLoaded(true);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoaded(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, value) => {
      setSession(value);
      setAuthLoaded(true);
      void queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("pulih-theme", dark ? "dark" : "light");
  }, [dark]);
  const profile = useQuery({
    queryKey: ["current-profile", session?.user.id],
    enabled: !!session && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("profiles")
        .select("id,full_name,email,role")
        .eq("id", session!.user.id)
        .single();
      if (error) throw error;
      return data as Pick<Profile, "id" | "full_name" | "email" | "role">;
    },
  });
  const hasAdminAccess = !!profile.data && ["admin", "superadmin"].includes(profile.data.role);
  const shouldRejectSession = !!session && !profile.isLoading && (profile.isError || !hasAdminAccess);

  useEffect(() => {
    if (!shouldRejectSession || !supabase) return;
    const message =
      profile.isError || !profile.data
        ? "Akun tidak dapat diverifikasi. Silakan coba lagi atau hubungi administrator."
        : "Akun ini tidak memiliki izin untuk masuk ke dashboard admin.";
    void supabase.auth.signOut().then(({ error }) => {
      if (error) console.error("Failed to sign out account without admin access:", error.message);
      setLoginError(message);
    });
  }, [profile.data, profile.isError, shouldRejectSession]);

  if (!authLoaded)
    return (
      <div className="splash">
        <PyramidLoader />
      </div>
    );
  if (!session) return <SignInPage loginError={loginError} onLoginErrorShown={clearLoginError} />;
  if (profile.isLoading)
    return (
      <div className="splash">
        <PyramidLoader />
      </div>
    );
  if (shouldRejectSession)
    return (
      <div className="splash">
        <PyramidLoader />
      </div>
    );
  if (!profile.data)
    return (
      <div className="splash">
        <PyramidLoader />
      </div>
    );
  return (
    <DashboardLayout
      user={profile.data}
      dark={dark}
      onToggleTheme={() => setDark((value) => !value)}
      onSignOut={() => {
        void supabase?.auth.signOut();
      }}
    >
      {children}
    </DashboardLayout>
  );
}

function PyramidLoader() {
  return (
    <div className="pyramid-loader" role="status" aria-label="Memuat dashboard">
      <div className="wrapper">
        <span className="side side1" />
        <span className="side side2" />
        <span className="side side3" />
        <span className="side side4" />
        <span className="shadow" />
      </div>
    </div>
  );
}
