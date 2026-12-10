"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { ApiError, apiRequest, type AccountUser } from "@/lib/api";

type AuthContextValue = {
  user: AccountUser;
  profileImage: string | null;
  unreadNotificationCount: number;
  updateProfileImage: (profileImage: string | null) => void;
  refreshNotificationCount: () => Promise<void>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notificationSyncError, setNotificationSyncError] = useState<string | null>(
    null,
  );

  const refreshUser = useCallback(async () => {
    const currentUser = await apiRequest<AccountUser>("/auth/me");
    setUser(currentUser);
    setLoadError(null);
    setSyncError(null);
  }, []);
  const refreshNotificationCount = useCallback(async () => {
    try {
      const result = await apiRequest<{ unreadCount: number }>("/alerts/count");
      setUnreadNotificationCount(result.unreadCount);
      setNotificationSyncError(null);
    } catch (error) {
      setNotificationSyncError(
        error instanceof Error
          ? `Could not refresh alerts: ${error.message}`
          : "Could not refresh alerts",
      );
    }
  }, []);
  const userId = user?.id;

  const loadUser = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await refreshUser();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setLoadError(
        error instanceof Error ? error.message : "Could not load your account",
      );
    } finally {
      setLoading(false);
    }
  }, [refreshUser, router]);

  useEffect(() => {
    let active = true;
    apiRequest<AccountUser>("/auth/me")
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
          setLoadError(null);
          void refreshNotificationCount();
          void apiRequest<{ profileImage: string | null }>(
            "/auth/me/profile-image",
          )
            .then((result) => {
              if (active) setProfileImage(result.profileImage);
            })
            .catch((error: unknown) => {
              if (!active) return;
              setSyncError(
                error instanceof Error
                  ? `Could not load profile photo: ${error.message}`
                  : "Could not load profile photo",
              );
            });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/login");
          return;
        }
        setLoadError(
          error instanceof Error ? error.message : "Could not load your account",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshNotificationCount, router]);

  useEffect(() => {
    if (!userId) return;
    const interval = window.setInterval(() => {
      void refreshUser().catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/login");
          return;
        }
        setSyncError(
          error instanceof Error ? error.message : "Could not refresh account status",
        );
      });
      void refreshNotificationCount();
    }, 10_000);

    return () => window.clearInterval(interval);
  }, [refreshNotificationCount, refreshUser, router, userId]);

  const signOut = useCallback(async () => {
    await apiRequest<{ ok: boolean }>("/auth/logout", { method: "POST" });
    setUser(null);
    setProfileImage(null);
    setUnreadNotificationCount(0);
    router.replace("/login");
  }, [router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-gray-500">
        Loading your account…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-red-700">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadUser()}
          className="rounded-full bg-navy px-6 py-3 font-semibold text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!user) return null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profileImage,
        unreadNotificationCount,
        updateProfileImage: setProfileImage,
        refreshNotificationCount,
        refreshUser,
        signOut,
      }}
    >
      {(syncError || notificationSyncError) && (
        <p
          role="status"
          className="fixed inset-x-4 top-3 z-[60] mx-auto max-w-md rounded-xl bg-amber-100 p-3 text-center text-sm text-amber-950 shadow"
        >
          {[syncError, notificationSyncError].filter(Boolean).join(" · ")}
        </p>
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function AccountHoldNotice() {
  const { user } = useAuth();
  if (!user.onHold) return null;

  return (
    <section
      role="alert"
      className="mb-4 flex items-start gap-3 rounded-3xl bg-red-900 p-5 text-white shadow-sm"
    >
      <AlertTriangle className="mt-1 shrink-0" size={24} />
      <div>
        <h2 className="text-lg font-bold">Your account is temporarily blocked</h2>
        <p className="mt-1 text-sm leading-6">
          {user.holdMessage ||
            "You can’t send money while this hold is active. Contact support for help restoring your account."}
        </p>
      </div>
    </section>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
