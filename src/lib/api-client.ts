export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> };
};

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields?: Record<string, string>;

  constructor(message: string, options: { code?: string; status?: number; fields?: Record<string, string> } = {}) {
    super(message);
    this.name = "ApiClientError";
    this.code = options.code ?? "NETWORK_ERROR";
    this.status = options.status ?? 0;
    this.fields = options.fields;
  }
}

/** Small typed fetch wrapper: unwraps `{ data }`, throws a rich ApiClientError. */
import { readStoredToken } from "./client-session";

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window === "undefined" ? null : readStoredToken();
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError("Network problem — check your connection and try again.", {
      code: "NETWORK_ERROR",
    });
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = payload as ApiErrorBody | null;
    throw new ApiClientError(body?.error?.message ?? "Something went wrong. Please try again.", {
      code: body?.error?.code,
      status: response.status,
      fields: body?.error?.fields,
    });
  }

  return (payload as { data: T } | null)?.data as T;
}
