"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};

type AlertsResponse = {
  notifications: Notification[];
  unreadCount: number;
};

export default function AlertsPage() {
  const { refreshNotificationCount } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    try {
      const result = await apiRequest<AlertsResponse>("/alerts");
      setNotifications(result.notifications);
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not load alerts",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadAlerts(), 0);
    const interval = window.setInterval(() => void loadAlerts(), 10_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadAlerts]);

  async function markAsRead(notificationId: string) {
    setError(null);
    setSaving(true);
    try {
      await apiRequest(`/alerts/${encodeURIComponent(notificationId)}/read`, {
        method: "PATCH",
      });
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? { ...notification, readAt: new Date().toISOString() }
            : notification,
        ),
      );
      await refreshNotificationCount();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not mark alert as read",
      );
    } finally {
      setSaving(false);
    }
  }

  async function markAllAsRead() {
    setError(null);
    setSaving(true);
    try {
      await apiRequest("/alerts/read-all", { method: "PATCH" });
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, readAt })),
      );
      await refreshNotificationCount();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not mark alerts as read",
      );
    } finally {
      setSaving(false);
    }
  }

  const hasUnread = notifications.some((notification) => !notification.readAt);

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Alerts</h1>
          <p className="mt-1 text-sm text-gray-500">
            Profile updates and activity on your account
          </p>
        </div>
        {hasUnread && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void markAllAsRead()}
            className="shrink-0 rounded-full bg-pale px-4 py-2 text-sm font-semibold text-navy disabled:opacity-60"
          >
            Mark all read
          </button>
        )}
      </header>

      {loading && <p className="text-sm text-gray-500">Loading alerts…</p>}
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}
      {!loading && !error && notifications.length === 0 && (
        <section className="rounded-3xl bg-white p-5 text-center shadow-sm">
          <p className="font-semibold">No alerts yet</p>
          <p className="mt-1 text-sm text-gray-500">
            Account updates and transaction notifications will appear here.
          </p>
        </section>
      )}

      <ul className="space-y-3">
        {notifications.map((notification) => (
          <li
            key={notification.id}
            className={`rounded-3xl p-4 shadow-sm ${
              notification.readAt ? "bg-white" : "border border-blue-200 bg-blue-50"
            }`}
          >
            <div className="flex items-start gap-3">
              {!notification.readAt && (
                <span
                  aria-label="Unread"
                  className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-700"
                />
              )}
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{notification.title}</h2>
                <p className="mt-1 text-sm leading-6 text-gray-700">
                  {notification.message}
                </p>
                <p className="mt-2 text-xs text-gray-400">
                  {new Date(notification.createdAt).toLocaleString()}
                </p>
              </div>
              {!notification.readAt && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void markAsRead(notification.id)}
                  className="shrink-0 text-xs font-semibold text-navy underline disabled:opacity-60"
                >
                  Mark read
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
