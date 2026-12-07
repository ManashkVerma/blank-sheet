import { db } from "@/db";
import { WhiteBoardData, projects } from "@/db/schema";
import { logger } from "@/lib/logger";
import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const { projectId, elements, files, appState, thumbnail } = await req.json();

    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;

    if (!user || !email) {
      return NextResponse.json(
        { error: "Unauthorized user" },
        { status: 401 },
      );
    }

    if (!projectId) {
      return NextResponse.json(
        { error: "Project information missing!" },
        { status: 400 },
      );
    }

    // Verify the authenticated user owns this project before writing whiteboard state
    const ownedProject = await db
      .select({ projectId: projects.projectId })
      .from(projects)
      .where(
        and(
          eq(projects.projectId, projectId),
          eq(projects.userEmail, email),
        ),
      );

    if (ownedProject.length === 0) {
      logger.warn("Forbidden whiteboard write attempt", {
        userId: user.id,
        projectId,
      });
      return NextResponse.json(
        { error: "Forbidden: you do not own this project" },
        { status: 403 },
      );
    }

    const result = await db
      .insert(WhiteBoardData)
      .values({
        projectId,
        elements,
        appState,
        files,
      })
      .onConflictDoUpdate({
        target: WhiteBoardData.projectId,
        set: {
          elements,
          appState,
          files,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (thumbnail) {
      await db
        .update(projects)
        .set({ thumbnail })
        .where(
          and(
            eq(projects.projectId, projectId),
            eq(projects.userEmail, email),
          ),
        );
    }

    logger.info("Whiteboard saved", { userId: user.id, projectId });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    logger.error("Whiteboard save error", {
      error: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
