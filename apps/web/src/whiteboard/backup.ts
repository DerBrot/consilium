import type { BoardExport } from "@consilium/shared";

export function backupFileName(date = new Date()): string {
  return `consilium-board-${date.toISOString().slice(0, 10)}.json`;
}

/** Starts a download of the board backup in the browser. */
export function downloadBackup(data: BoardExport): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName();
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function readBackupFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text());
}
