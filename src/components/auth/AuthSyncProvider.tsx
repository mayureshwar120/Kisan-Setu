"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/api/authClient";
import { remoteKisanSetuClient } from "@/lib/api/kisansetuApi";
import { useAppStore } from "@/lib/store/useAppStore";

export function AuthSyncProvider() {
  const hydrateFromServer = useAppStore((s) => s.hydrateFromServer);
  const setAuthProviders = useAppStore((s) => s.setAuthProviders);
  const setAuthLoading = useAppStore((s) => s.setAuthLoading);
  const setBackendDatabaseStatus = useAppStore((s) => s.setBackendDatabaseStatus);
  const setDemoMode = useAppStore((s) => s.setDemoMode);

  useEffect(() => {
    let active = true;

    async function sync() {
      const healthPromise = remoteKisanSetuClient.getHealth().catch(() => null);

      try {
        const [session, health] = await Promise.all([
          authClient.getSession(),
          healthPromise,
        ]);
        if (!active) return;

        if (health?.database) {
          setBackendDatabaseStatus(health.database.status);
          // Never mix demo data with live PostgreSQL data when a live DB is connected
          if (health.database.connected) {
            setDemoMode(false);
          }
        } else {
          setBackendDatabaseStatus("UNAVAILABLE");
        }

        setAuthProviders(session.providers);

        if (session.authenticated && session.user) {
          const meData = await authClient.getMyData().catch(() => null);
          if (!active) return;
          hydrateFromServer(
            meData?.user ?? session.user,
            session.providers,
            meData?.data ?? null
          );
        } else {
          hydrateFromServer(null, session.providers, null);
        }
      } catch {
        const health = await healthPromise;
        if (!active) return;
        setBackendDatabaseStatus(health?.database?.status ?? "UNAVAILABLE");
        setAuthLoading(false);
      }
    }

    void sync();

    return () => {
      active = false;
    };
  }, [
    hydrateFromServer,
    setAuthLoading,
    setAuthProviders,
    setBackendDatabaseStatus,
    setDemoMode,
  ]);

  return null;
}
