import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { currentUser } from "@clerk/nextjs/server";
import { logger } from "@/lib/logger";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const PRIMARY_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
const ENV_FALLBACK_MODELS = process.env.GEMINI_FALLBACK_MODELS
  ?.split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const FALLBACK_MODELS =
  ENV_FALLBACK_MODELS && ENV_FALLBACK_MODELS.length > 0
    ? ENV_FALLBACK_MODELS
    : ["gemini-3.5-flash-lite"];
const MODELS_TO_TRY = Array.from(new Set([PRIMARY_MODEL, ...FALLBACK_MODELS]));
const RETRY_DELAY_MS = 500;
const MAX_ATTEMPTS_PER_MODEL = 2;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number") {
      return status;
    }
  }

  if (error instanceof Error) {
    const match = error.message.match(/\[(\d{3})\s*\]/);
    if (match) {
      return Number(match[1]);
    }
  }

  return undefined;
}

function isRetryableOrFallbackError(status?: number): boolean {
  return (
    status === undefined ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

async function generateWithFallback(systemPrompt: string, userPrompt: string) {
  let lastError: unknown;

  for (const modelName of MODELS_TO_TRY) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt,
        });

        const result = await model.generateContent(userPrompt);
        return { text: result.response.text(), modelName };
      } catch (error) {
        const status = getErrorStatus(error);
        const prevStatus = getErrorStatus(lastError);

        // Preserve earlier 503/429 errors instead of letting a fallback 404 mask them.
        if (!lastError || status !== 404 || prevStatus === 404) {
          lastError = error;
        }

        logger.warn("Gemini model attempt failed", {
          model: modelName,
          attempt,
          status,
          error: error instanceof Error ? error.message : String(error),
        });

        if (!isRetryableOrFallbackError(status)) {
          throw error;
        }

        if (status === 404) {
          break;
        }

        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          await sleep(RETRY_DELAY_MS);
        }
      }
    }
  }

  throw lastError;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const userRequestTimestamps = new Map<string, number[]>();

function isRateLimited(userId: string): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (userRequestTimestamps.get(userId) ?? []).filter(
    (ts) => ts > windowStart,
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldestInWindow = timestamps[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    userRequestTimestamps.set(userId, timestamps);
    return { limited: true, retryAfterSec };
  }

  timestamps.push(now);
  userRequestTimestamps.set(userId, timestamps);
  return { limited: false, retryAfterSec: 0 };
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { limited, retryAfterSec } = isRateLimited(user.id);
    if (limited) {
      logger.warn("Gemini rate limit exceeded", { userId: user.id });
      return NextResponse.json(
        { error: "Rate limit exceeded. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        },
      );
    }

    const { systemPrompt, userPrompt } = await req.json();

    if (!systemPrompt || !userPrompt) {
      return NextResponse.json(
        { error: "systemPrompt and userPrompt are required" },
        { status: 400 },
      );
    }

    const { text, modelName } = await generateWithFallback(
      systemPrompt,
      userPrompt,
    );

    logger.info("Gemini diagram generated", {
      userId: user.id,
      model: modelName,
      promptLength: String(userPrompt).length,
    });

    return NextResponse.json({
      success: true,
      result: text,
    });
  } catch (error) {
    const status = getErrorStatus(error);

    logger.error("Gemini generation failed", {
      status,
      error: error instanceof Error ? error.message : String(error),
    });

    if (status === 503) {
      return NextResponse.json(
        {
          success: false,
          error:
            "The AI model is currently experiencing high demand. Please try again in a moment.",
        },
        { status: 503 },
      );
    }

    if (status === 429) {
      return NextResponse.json(
        {
          success: false,
          error: "AI rate limit reached. Please try again shortly.",
        },
        { status: 429 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "Failed to generate diagram",
      },
      { status: 500 },
    );
  }
}
