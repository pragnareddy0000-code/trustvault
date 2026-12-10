import { NextResponse } from "next/server";
import { getPool } from "@/db/client";

export async function GET() {
  try {
    await getPool().query("SELECT 1");
    return NextResponse.json(
      { ok: true },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "Service unavailable" } },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}

