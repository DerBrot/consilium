import { afterEach, describe as group, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { NotificationView } from "@consilium/shared";
import { NotificationsProvider } from "./NotificationsProvider.js";
import { NotificationBell } from "./NotificationBell.js";
import { describe, timeAgo } from "./text.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const base: NotificationView = {
  id: "00000000-0000-4000-8000-0000000000n1",
  userId: "00000000-0000-4000-8000-000000000002",
  kind: "taskAssigned",
  projectId: "00000000-0000-4000-8000-0000000000aa",
  taskId: "00000000-0000-4000-8000-0000000000bb",
  actorId: "00000000-0000-4000-8000-000000000001",
  readAt: null,
  createdAt: new Date().toISOString(),
  actorName: "Ada",
  projectName: "Website",
  taskTitle: "Draft logo",
  changes: [],
};

group("notification text", () => {
  it("describes each kind", () => {
    expect(describe(base)).toBe("Ada assigned you to “Draft logo”");
    expect(describe({ ...base, kind: "taskUpdated", changes: ["status", "dueDate"] })).toBe(
      "Ada changed the status and the due date of “Draft logo”",
    );
    expect(describe({ ...base, kind: "addedToProject", taskId: null, taskTitle: null })).toBe(
      "Ada added you to Website",
    );
  });

  it("formats relative times", () => {
    const now = Date.parse("2027-01-10T12:00:00Z");
    expect(timeAgo("2027-01-10T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2027-01-10T11:45:00Z", now)).toBe("15 min ago");
    expect(timeAgo("2027-01-10T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2027-01-08T12:00:00Z", now)).toBe("2 d ago");
  });
});

group("NotificationBell", () => {
  it("shows the unread count, opens a notification and marks all as read", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        calls.push(`${init.method ?? "GET"} ${url}`);
        const body =
          url === "/api/notifications"
            ? {
                notifications: [
                  base,
                  { ...base, id: "00000000-0000-4000-8000-0000000000n2", kind: "addedToProject" },
                ],
                unread: 2,
              }
            : { ok: true };
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );
    const onOpen = vi.fn();
    render(
      <NotificationsProvider>
        <NotificationBell collapsed={false} onOpen={onOpen} />
      </NotificationsProvider>,
    );
    const bell = await screen.findByRole("button", { name: "Notifications, 2 unread" });
    fireEvent.click(bell);
    fireEvent.click(screen.getByRole("button", { name: /assigned you to/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: base.id }));
    expect(calls).toContain(`POST /api/notifications/${base.id}/read`);

    fireEvent.click(screen.getByRole("button", { name: "Notifications, 1 unread" }));
    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(calls).toContain("POST /api/notifications/read-all");
  });
});
