import { NextRequest, NextResponse } from "next/server";
import { fetchGABreakdown } from "@/lib/google-analytics";
import { fetchPostHogBreakdown, type PostHogProject } from "@/lib/posthog";
import { rateLimit } from "@/lib/rate-limit";
import type { TrafficSourceId } from "@/lib/traffic";
import type { TrafficBreakdown } from "@/types/traffic";

const GA_PROPERTY_ENV: Partial<Record<TrafficSourceId, string>> = {
  blog: "BLOG_GA_PROPERTY_ID",
  "walk-in-the-parquet": "WALK_IN_THE_PARQUET_GA_PROPERTY_ID",
  "vanity-mirror": "VANITY_MIRROR_GA_PROPERTY_ID",
};

const POSTHOG_SOURCES: TrafficSourceId[] = ["be-right-back", "tennis-scorigami", "odozi", "afuera"];

function fetchBreakdown(
  source: TrafficSourceId,
  startDate: string,
  endDate: string
): Promise<TrafficBreakdown> {
  if (POSTHOG_SOURCES.includes(source)) {
    return fetchPostHogBreakdown(source as PostHogProject, startDate, endDate);
  }
  const envName = GA_PROPERTY_ENV[source]!;
  const propertyId = process.env[envName];
  if (!propertyId) throw new Error(`Missing ${envName} environment variable`);
  return fetchGABreakdown(propertyId, startDate, endDate);
}

/** Top referrers and pages for one site in a date window: /api/traffic/breakdown?source=&startDate=&endDate= */
export async function GET(request: NextRequest) {
  const rateLimitResult = rateLimit(request);
  if (!rateLimitResult.success) {
    return NextResponse.json(
      { success: false, error: "Rate limit exceeded. Please try again later." },
      { status: 429 }
    );
  }

  const params = request.nextUrl.searchParams;
  const source = params.get("source") as TrafficSourceId | null;
  const startDate = params.get("startDate");
  const endDate = params.get("endDate");
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  if (!source || !(source in GA_PROPERTY_ENV || POSTHOG_SOURCES.includes(source))) {
    return NextResponse.json({ success: false, error: "Unknown source" }, { status: 400 });
  }
  if (!startDate || !endDate || !dateRegex.test(startDate) || !dateRegex.test(endDate)) {
    return NextResponse.json(
      { success: false, error: "startDate and endDate are required as YYYY-MM-DD" },
      { status: 400 }
    );
  }

  try {
    const data = await fetchBreakdown(source, startDate, endDate);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error(`Traffic breakdown error for ${source}:`, error);
    const message = error instanceof Error && error.message.startsWith("Missing")
      ? error.message
      : "Failed to fetch traffic breakdown";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
