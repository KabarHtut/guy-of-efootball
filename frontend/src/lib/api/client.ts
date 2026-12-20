const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is not defined in the environment variables.");
}

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly data?: unknown,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

export async function apiFetch<T>(
 endpoint: string,
 options: RequestInit = {},
): Promise<T> {
    const url = `${API_BASE_URL?.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
    
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");

    if (options.body && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(url, {
        ...options,
        headers,
    });

    const contentType = response.headers.get("content-Type");

    const data: unknown = response.headers.get("content-Type")?.includes("application/json")
        ? await response.json()
        : await response.text();

    if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof data.message === "string"
        ? data.message
        : "Something went wrong.";

    throw new ApiError(message, response.status, data);
  }

    return data as T;
}
