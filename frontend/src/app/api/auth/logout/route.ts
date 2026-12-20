
import { NextResponse } from "next/server";
import { backendFetch } from "../../../../lib/api/backend";
import {
  clearSessionCookie,
  getSessionToken,
} from "../../../../lib/auth/session";

export async function POST() {
  try {
    const token = await getSessionToken();

    if (token) {
      await backendFetch("/api/user/logout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    }

    await clearSessionCookie();

    return NextResponse.json({
      success: true,
      message: "Logged out successfully.",
    });

  } catch (error) {
    console.error("Logout route failed:", error);

    // Remove the local session even if the backend is unavailable.
    await clearSessionCookie();

    return NextResponse.json(
      {
        success: false,
        message: "Local session cleared, but backend logout could not be confirmed.",
      },
      { status: 502 },
    );
  }
}
