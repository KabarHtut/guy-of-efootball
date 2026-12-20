
import { NextResponse } from "next/server";
import { backendFetch, parseBackendResponse } from "../../../../lib/api/backend";
import {
  clearSessionCookie,
  getSessionToken,
} from "../../../../lib/auth/session";
import type { AuthUserResponse } from "../../../../types/auth";

export async function GET() {
  try {
    const token = await getSessionToken();

    if (!token) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
      );
    }

    const response = await backendFetch<AuthUserResponse>(
      "/api/user/me",
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const result = await parseBackendResponse<AuthUserResponse>(response);

    if (response.status === 401) {
      await clearSessionCookie();
    }

    return NextResponse.json(result, {
      status: response.status,
    });

  } catch (error) {
    console.error("Current user route failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to retrieve current user.",
      },
      { status: 500 },
    );
  }
}
