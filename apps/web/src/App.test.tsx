import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { User } from "@consilium/shared";
import { App } from "./App.js";

vi.mock("./whiteboard/Whiteboard.js", () => ({
  default: ({ userId }: { userId: string }) => <p>Whiteboard canvas of {userId}</p>,
}));

const ada: User = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "ada@example.com",
  displayName: "Ada",
  systemRole: "admin",
  emailNotifications: true,
  createdAt: "2026-12-17T10:00:00.000Z",
};
const bob: User = {
  ...ada,
  id: "00000000-0000-4000-8000-000000000002",
  displayName: "Bob",
  email: "bob@example.com",
  systemRole: "member",
};

type Handler = (method: string, body: unknown) => [number, unknown];
let routes: Record<string, Handler>;
const calls: { url: string; method: string; headers: Record<string, string>; body: unknown }[] = [];

function json(status: number, data: unknown) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  localStorage.clear();
  calls.length = 0;
  routes = {
    "/api/auth/me": () => [200, { user: null }],
    "/api/auth/status": () => [200, { signupOpen: true, firstUser: false, mailEnabled: true }],
    "/api/projects": () => [200, { projects: [] }],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, headers: init.headers as Record<string, string>, body });
      const handler = routes[url];
      if (!handler) return json(404, { error: "Not found" });
      return json(...handler(method, body));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App shell", () => {
  beforeEach(() => {
    routes["/api/auth/me"] = () => [200, { user: bob }];
  });

  it("shows planning by default and switches to the account's whiteboard", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Planning" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Whiteboard" }));
    expect(await screen.findByText(`Whiteboard canvas of ${bob.id}`)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Whiteboard" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("collapses and expands the sidebar and remembers the choice", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Collapse sidebar" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.queryByText("Consilium")).toBeNull();
    expect(screen.getByRole("button", { name: "Planning" })).toBeTruthy();
    expect(localStorage.getItem("consilium:sidebar-collapsed")).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByText("Consilium")).toBeTruthy();
  });
});

describe("signed out", () => {
  it("hides every feature behind the sign-in page", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Whiteboard" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Planning" })).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("shows only a retry when the server is offline", async () => {
    const failing = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", failing);
    render(<App />);
    expect(await screen.findByText("The server can't be reached")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Whiteboard" })).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { user: bob })),
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Whiteboard" })).toBeTruthy();
  });
});

describe("accounts", () => {
  it("signs in with the request header and shows the account", async () => {
    routes["/api/auth/login"] = (_m, body) =>
      (body as { password: string }).password === "right password"
        ? [200, { user: bob }]
        : [401, { error: "Email or password is incorrect" }];
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bob@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Email or password is incorrect");

    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "right password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Member")).toBeTruthy();
    expect(
      await screen.findByText(/ask an admin to give you the Project creator role/),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New project" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Users" })).toBeNull();

    const login = calls.find((c) => c.url === "/api/auth/login")!;
    expect(login.headers["x-consilium-request"]).toBe("1");
  });

  it("sets up the first account and offers admins the users page", async () => {
    routes["/api/auth/status"] = () => [200, { signupOpen: true, firstUser: true }];
    routes["/api/auth/register"] = () => [201, { user: ada }];
    routes["/api/users"] = () => [200, { users: [ada, bob] }];
    routes[`/api/users/${bob.id}/role`] = (_m, body) => [
      200,
      { user: { ...bob, ...(body as object) } },
    ];
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Set up Consilium" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/at least 10 characters/);

    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: "a long password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("button", { name: "New project" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    const select = await screen.findByLabelText("Role of Bob");
    fireEvent.change(select, { target: { value: "projectCreator" } });
    await vi.waitFor(() =>
      expect((screen.getByLabelText("Role of Bob") as HTMLSelectElement).value).toBe(
        "projectCreator",
      ),
    );
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body).toEqual({ systemRole: "projectCreator" });

    routes["/api/auth/logout"] = () => [200, { ok: true }];
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Users" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Whiteboard" })).toBeNull();
  });
});

describe("password reset", () => {
  it("offers a reset link and sets a new password from the emailed link", async () => {
    routes["/api/auth/forgot"] = () => [200, { ok: true }];
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Forgot your password?" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bob@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByText(/we've sent a link/)).toBeTruthy();
    expect(calls.find((c) => c.url === "/api/auth/forgot")!.body).toEqual({
      email: "bob@example.com",
    });
    cleanup();

    history.replaceState(null, "", "/#reset=abcdefghijklmnopqrstuvwxyz0123456789");
    routes["/api/auth/reset"] = () => [200, { user: bob }];
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Choose a new password" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^New password/), {
      target: { value: "a brand new password" },
    });
    fireEvent.change(screen.getByLabelText("Repeat new password"), {
      target: { value: "a brand new pasword" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save password and sign in" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/don't match/);
    fireEvent.change(screen.getByLabelText("Repeat new password"), {
      target: { value: "a brand new password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save password and sign in" }));
    expect(await screen.findByRole("heading", { name: "Planning" })).toBeTruthy();
    expect(location.hash).toBe("");
    expect(calls.find((c) => c.url === "/api/auth/reset")!.body).toEqual({
      token: "abcdefghijklmnopqrstuvwxyz0123456789",
      password: "a brand new password",
    });
  });
});
