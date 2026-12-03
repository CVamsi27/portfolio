import { NextResponse } from "next/server";
import { authenticatedRequest } from "@/lib/supabase/auth-request";

export async function GET(request: Request) {
  if (!(await authenticatedRequest(request))) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }
  return NextResponse.json(
    {
      error:
        "Manual food logging has been retired. Nutrition syncs automatically from Health Connect or Apple Health.",
    },
    { status: 410, headers: { "Cache-Control": "private, no-store" } },
  );
}
