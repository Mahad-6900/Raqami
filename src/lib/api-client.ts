export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = RequestInit & { signal?: AbortSignal };

async function request<T>(url: string, init?: RequestOptions): Promise<T> {
  const hasBody = init?.body !== undefined;
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
    credentials: "same-origin",
  });

  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError("The server returned an unreadable response.", response.status);
  }

  if (!response.ok) {
    const message =
      (json as { error?: string } | null)?.error ?? `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status);
  }

  const payload = json as { ok?: boolean; data?: T } | null;
  return (payload?.data ?? (payload as T)) as T;
}

export const api = {
  get: <T>(url: string, options?: { signal?: AbortSignal }) =>
    request<T>(url, { method: "GET", signal: options?.signal }),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "POST", body: JSON.stringify(body ?? {}) }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: "PATCH", body: JSON.stringify(body ?? {}) }),
  delete: <T>(url: string) => request<T>(url, { method: "DELETE" }),
};

export function newIdempotencyKey(prefix = "idem"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
