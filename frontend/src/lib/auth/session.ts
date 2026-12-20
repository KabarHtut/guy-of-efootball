import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "session_token";

export async function setSessionCookie(
    token: string,
    expiresAt: string
) {
    const cookieStore = await cookies();
    const expires = new Date(expiresAt);
    const maxAge = Math.floor(
        (expires.getTime() - Date.now()) / 1000
    );

    if (!Number.isFinite(maxAge) || maxAge <= 0) {
        throw new Error("Invalid expiration date for session cookie.");
    }

    cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires,
        maxAge,
    });
}

export async function getSessionToken() {
  const cookieStore = await cookies();

  return cookieStore.get(SESSION_COOKIE_NAME)?.value;
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();

  cookieStore.delete(SESSION_COOKIE_NAME);
}