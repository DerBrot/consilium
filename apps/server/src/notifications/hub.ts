import type { NotificationView } from "@consilium/shared";

type Listener = (notification: NotificationView) => void;

/**
 * Delivers new notifications to the browser tabs a user has open right now. Kept in memory,
 * so it works for a single server process (which is what the self-hosting setup runs).
 */
export class NotificationHub {
  private readonly listeners = new Map<string, Set<Listener>>();

  subscribe(userId: string, listener: Listener): () => void {
    const set = this.listeners.get(userId) ?? new Set();
    set.add(listener);
    this.listeners.set(userId, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(userId);
    };
  }

  publish(notification: NotificationView): void {
    for (const listener of this.listeners.get(notification.userId) ?? []) listener(notification);
  }

  /** Number of open connections, for tests. */
  connections(userId: string): number {
    return this.listeners.get(userId)?.size ?? 0;
  }
}
