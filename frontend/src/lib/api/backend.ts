
const BACKEND_URL = process.env.BACKEND_URL ?? '';

if (!BACKEND_URL) {
  throw new Error("BACKEND_URL is not configured.");
}

export async function backendFetch<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<Response> {
  const url = `${BACKEND_URL.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;

  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });
}

export async function parseBackendResponse<T>(
  response: Response,
): Promise<T> {
  return response.json() as Promise<T>;
}
