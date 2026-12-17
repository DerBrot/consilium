import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { NotificationList, NotificationView } from "@consilium/shared";
import { api } from "../api.js";

interface NotificationsApi {
  items: NotificationView[];
  unread: number;
  /** Notifications that arrived while the page was open and are still shown as toasts. */
  toasts: NotificationView[];
  dismissToast(id: string): void;
  markRead(id: string): void;
  markAllRead(): void;
}

const NotificationsContext = createContext<NotificationsApi | null>(null);

const TOAST_MS = 6000;

/** Loads the signed-in user's notifications and listens for new ones. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<NotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<NotificationView[]>([]);

  const load = useCallback(
    () =>
      api<NotificationList>("/api/notifications").then(
        (list) => {
          setItems(list.notifications);
          setUnread(list.unread);
        },
        () => undefined, // Shown again on the next successful load.
      ),
    [],
  );

  const dismissToast = useCallback(
    (id: string) => setToasts((list) => list.filter((t) => t.id !== id)),
    [],
  );

  useEffect(() => {
    void load();
    if (typeof EventSource === "undefined") return;
    const source = new EventSource("/api/notifications/stream");
    let opened = false;
    source.onopen = () => {
      // After a reconnect, catch up on anything that arrived in between.
      if (opened) void load();
      opened = true;
    };
    source.addEventListener("notification", (event) => {
      const n = JSON.parse((event as MessageEvent<string>).data) as NotificationView;
      setItems((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 100));
      setUnread((u) => u + 1);
      setToasts((list) => [...list, n].slice(-3));
      setTimeout(() => dismissToast(n.id), TOAST_MS);
    });
    return () => source.close();
  }, [load, dismissToast]);

  const value = useMemo<NotificationsApi>(
    () => ({
      items,
      unread,
      toasts,
      dismissToast,
      markRead(id) {
        const item = items.find((n) => n.id === id);
        if (!item || item.readAt) return;
        setItems((list) =>
          list.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)),
        );
        setUnread((u) => Math.max(0, u - 1));
        void api(`/api/notifications/${id}/read`, { method: "POST" }).catch(() => undefined);
      },
      markAllRead() {
        const now = new Date().toISOString();
        setItems((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
        setUnread(0);
        void api("/api/notifications/read-all", { method: "POST" }).catch(() => undefined);
      },
    }),
    [items, unread, toasts, dismissToast],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsApi {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return value;
}
