import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FileNode } from "@consilium/shared";
import { SaveAsTaskDialog } from "./SaveAsTaskDialog.js";

const P1 = "00000000-0000-4000-8000-0000000000a1";
const P2 = "00000000-0000-4000-8000-0000000000a2";
const ME = "00000000-0000-4000-8000-000000000001";
const TASK = "00000000-0000-4000-8000-0000000000c1";

const summary = (id: string, name: string, role: string, memberCount: number) => ({
  id,
  name,
  role,
  memberCount,
  description: "",
  createdBy: ME,
  createdAt: "",
  updatedAt: "",
  openTaskCount: 0,
});

const calls: { url: string; method: string; body: unknown; headers: Record<string, string> }[] = [];

beforeEach(() => {
  localStorage.clear();
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = typeof init.body === "string" ? JSON.parse(init.body) : (init.body ?? undefined);
      calls.push({ url, method, body, headers: init.headers as Record<string, string> });
      const reply = (status: number, data: unknown) =>
        new Response(JSON.stringify(data), { status });
      if (url === "/api/projects") {
        return reply(200, {
          projects: [summary(P1, "Read only", "viewer", 3), summary(P2, "Website", "editor", 4)],
        });
      }
      if (url === `/api/projects/${P2}`) {
        return reply(200, {
          project: summary(P2, "Website", "editor", 4),
          role: "editor",
          members: [{ userId: ME, displayName: "Ada", role: "editor" }],
          folders: [{ id: "f1", projectId: P2, parentId: null, name: "Launch", position: 0 }],
          tasks: [],
        });
      }
      if (url === `/api/projects/${P2}/tasks`) {
        return reply(201, {
          task: { id: TASK, projectId: P2, title: (body as { title: string }).title },
        });
      }
      if (url.endsWith("/attachments")) {
        return reply(201, { attachment: { id: "a1" } });
      }
      return reply(404, { error: "Not found" });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const file = {
  id: "00000000-0000-4000-8000-0000000000f1",
  kind: "file",
  fileName: "Plan ü.pdf",
  mimeType: "application/pdf",
  sizeBytes: 2048,
  blobKey: "blob-1",
} as FileNode;

describe("save as task", () => {
  it("shows where the data goes and only sends it on confirm", async () => {
    const loadFile = vi.fn(async () => new Blob(["pdf"], { type: "application/pdf" }));
    const onClose = vi.fn();
    render(
      <SaveAsTaskDialog
        draft={{ title: "Call the printer", description: "flyers", files: [file] }}
        loadFile={loadFile}
        onClose={onClose}
      />,
    );
    // Only projects the user may write to are offered.
    const select = (await screen.findByRole("combobox", { name: "Project" })) as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Website"]);
    expect(await screen.findByRole("option", { name: "Launch" })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("1 file (2 KB)");
    expect(screen.getByRole("note").textContent).toContain("all 4 members");
    expect(calls.every((c) => c.method === "GET")).toBe(true);

    fireEvent.change(screen.getByRole("combobox", { name: "Folder" }), {
      target: { value: "f1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    expect(await screen.findByRole("heading", { name: "Task created" })).toBeTruthy();
    const created = calls.find((c) => c.method === "POST" && c.url.endsWith("/tasks"))!;
    expect(created.body).toMatchObject({
      title: "Call the printer",
      description: "flyers",
      folderId: "f1",
    });
    const upload = calls.find((c) => c.url.endsWith("/attachments"))!;
    expect(upload.headers["x-file-name"]).toBe(encodeURIComponent("Plan ü.pdf"));
    expect(loadFile).toHaveBeenCalledWith("blob-1");
    expect(screen.getByRole("link", { name: "Open task" }).getAttribute("href")).toBe(
      `#project=${P2}&task=${TASK}`,
    );
    expect(localStorage.getItem("consilium:last-task-project")).toBe(P2);
  });

  it("sends nothing when cancelled or a file is left out", async () => {
    const onClose = vi.fn();
    render(
      <SaveAsTaskDialog
        draft={{ title: "x", description: "", files: [file] }}
        loadFile={async () => undefined}
        onClose={onClose}
      />,
    );
    await screen.findByRole("option", { name: "Launch" });
    fireEvent.click(screen.getByRole("checkbox", { name: /Plan ü.pdf/ }));
    expect(screen.getByRole("note").textContent).not.toContain("file");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });
});
