import { CSRF_HEADER } from "@consilium/shared";

/** An error answer from the server, or `status` 0 when the server can't be reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Calls the Consilium server. Cookies go along automatically (same origin), and every request
 * carries the header the server requires for anything that changes data.
 */
export async function api<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: {
        [CSRF_HEADER]: "1",
        ...(options.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: options.body === undefined ? null : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, "The server can't be reached.");
  }
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    const fallback =
      response.status === 429
        ? "Too many attempts. Please wait a minute and try again."
        : response.status >= 500
          ? "The server can't be reached."
          : "Something went wrong.";
    throw new ApiError(response.status, data?.error ?? fallback);
  }
  return data as T;
}
