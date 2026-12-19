import { NextRequest, NextResponse } from "next/server";
import {
  fetchBeRightBackLaunchStats,
  fetchPostHogAnalytics,
  fetchPostHogBreakdown,
} from "@/lib/posthog";
import { fetchBeRightBackSiteStats } from "@/lib/be-right-back";
import { fetchRepoReleases, fetchRepoStats } from "@/lib/github";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const rateLimitResult = rateLimit(request);
  if (!rateLimitResult.success) {
    return NextResponse.json(
      { success: false, error: "Rate limit exceeded. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": Math.ceil(
            (rateLimitResult.resetTime - Date.now()) / 1000
          ).toString(),
        },
      }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  if (!startDate || !endDate) {
    return NextResponse.json(
      {
        success: false,
        error: "Missing required parameters: startDate and endDate are required",
      },
      { status: 400 }
    );
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(startDate) || !dateRegex.test(endDate)) {
    return NextResponse.json(
      { success: false, error: "Invalid date format. Use YYYY-MM-DD" },
      { status: 400 }
    );
  }

  try {
    // Parse repo from env var (format: "owner/repo")
    const repoSlug = process.env.BE_RIGHT_BACK_GITHUB_REPO;
    const token = process.env.GITHUB_TOKEN;

    const [owner, repo] = repoSlug?.split("/") ?? [];

    const [website, breakdown, launch, downloads, repoStats, site] = await Promise.all([
      fetchPostHogAnalytics("be-right-back", startDate, endDate),
      fetchPostHogBreakdown("be-right-back", startDate, endDate),
      fetchBeRightBackLaunchStats(startDate, endDate),
      repoSlug ? fetchRepoReleases(owner, repo, token) : Promise.resolve(null),
      repoSlug
        ? fetchRepoStats(owner, repo, token).catch((err) => {
            console.error("Error fetching Be Right Back repo stats:", err);
            return null;
          })
        : Promise.resolve(null),
      fetchBeRightBackSiteStats(startDate, endDate).catch((err) => {
        console.error("Error fetching Be Right Back site stats from Neon:", err);
        return null;
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        website,
        breakdown,
        launch,
        downloads,
        repoStats,
        site,
      },
    });
  } catch (error) {
    console.error("Be Right Back analytics error:", error);

    if (error instanceof Error) {
      if (error.message.includes("authentication failed")) {
        return NextResponse.json(
          { success: false, error: "Analytics authentication failed" },
          { status: 401 }
        );
      }
      if (error.message.includes("project not found")) {
        return NextResponse.json(
          { success: false, error: "Analytics project not found" },
          { status: 404 }
        );
      }
      if (error.message.includes("rate limit")) {
        return NextResponse.json(
          { success: false, error: "Analytics API rate limit exceeded" },
          { status: 429 }
        );
      }
    }

    return NextResponse.json(
      { success: false, error: "Failed to fetch analytics data" },
      { status: 500 }
    );
  }
}
