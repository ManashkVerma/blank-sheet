import { db } from "@/db";
import { logger } from "@/lib/logger";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);

    return NextResponse.json(
      {
        status: "ready",
        checks: {
          database: "ok",
        },
        timestamp: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    logger.error("Readiness check failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      {
        status: "not_ready",
        checks: {
          database: "failed",
        },
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
