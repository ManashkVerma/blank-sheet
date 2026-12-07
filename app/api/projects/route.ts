import { db, projects, WhiteBoardData } from "@/db";
import { logger } from "@/lib/logger";
import { currentUser } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;

    if (!user || !email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { projectName, projectId } = await req.json();

    if (!projectId || !projectName) {
      return NextResponse.json(
        { error: "Project Information missing" },
        { status: 400 },
      );
    }

    const result = await db
      .insert(projects)
      .values({
        projectId,
        projectName,
        userEmail: email,
      })
      .returning();

    logger.info("Project created", { userId: user.id, projectId });

    return NextResponse.json(result[0], { status: 201 });
  } catch (error) {
    logger.error("POST /api/projects failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;

    if (!user || !email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const projectId = req.nextUrl.searchParams.get("projectId");

    if (!projectId) {
      const userProjects = await db
        .select()
        .from(projects)
        .where(eq(projects.userEmail, email));
      return NextResponse.json(userProjects, { status: 200 });
    }

    const userProject = await db
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.projectId, projectId),
          eq(projects.userEmail, email),
        ),
      );

    if (userProject.length === 0) {
      return NextResponse.json({ error: "Unauthorized User" }, { status: 403 });
    }

    const result = await db
      .select()
      .from(WhiteBoardData)
      .where(eq(WhiteBoardData.projectId, projectId));

    return NextResponse.json(
      {
        ...result[0],
        projectName: userProject[0].projectName,
      },
      { status: 200 },
    );
  } catch (error) {
    logger.error("GET /api/projects failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
