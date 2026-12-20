
import { NextRequest, NextResponse } from "next/server";
import { backendFetch, parseBackendResponse } from "../../../../lib/api/backend";
import { setSessionCookie } from "../../../../lib/auth/session";
import type { AuthResponse, RegisterCredentials } from "../../../../types/auth";

export async function POST(request: NextRequest) {
  try {
    const credentials =
      (await request.json()) as RegisterCredentials;

    const response = await backendFetch<AuthResponse>(
      "/api/user/register",
      {
        method: "POST",
        body: JSON.stringify(credentials),
      },
    );

    const result = await parseBackendResponse<AuthResponse>(response);

    if (!response.ok || !result.success || !result.data?.token) {
      return NextResponse.json(
        {
          success: false,
          message: result.message ?? "Unable to register.",
        },
        { status: response.status },
      );
    }

    await setSessionCookie(
      result.data.token,
      result.data.expires_at,
    );

    return NextResponse.json({
      success: true,
      data: {
        user: result.data.user,
        expires_at: result.data.expires_at,
      },
    }, { status: 201 });

  } catch (error) {
    console.error("Registration route failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process registration.",
      },
      { status: 500 },
    );
  }
}
