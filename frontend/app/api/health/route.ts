import { NextResponse } from "next/server";

// GET /api/health -> { status: "ok" }
export async function GET() {
  return NextResponse.json({ status: "ok" });
}
