"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";
import type { BeRightBackLaunchStats, PostHogAnalyticsData } from "@/lib/posthog";
import type { GitHubReleasesData, RepoStats } from "@/lib/github";
import type { BeRightBackSiteStats } from "@/lib/be-right-back";
import type { TrafficBreakdown } from "@/types/traffic";

export type { PostHogAnalyticsData, GitHubReleasesData, BeRightBackSiteStats };

export interface BeRightBackAnalyticsData {
  website: PostHogAnalyticsData;
  breakdown: TrafficBreakdown;
  launch: BeRightBackLaunchStats;
  downloads: GitHubReleasesData | null;
  /** Null when BE_RIGHT_BACK_GITHUB_REPO is unset or GitHub fails. */
  repoStats: RepoStats | null;
  /** Null when BE_RIGHT_BACK_DATABASE_URL is unset or Neon fails. */
  site: BeRightBackSiteStats | null;
}

interface BeRightBackAnalyticsResponse {
  success: boolean;
  data?: BeRightBackAnalyticsData;
  error?: string;
}

interface UseBeRightBackAnalyticsOptions {
  dateRange: DateRange;
  enabled?: boolean;
}

async function fetchBeRightBackAnalytics(
  startDate: string,
  endDate: string
): Promise<BeRightBackAnalyticsData> {
  const response = await fetch(
    `/api/be-right-back/analytics?startDate=${startDate}&endDate=${endDate}`
  );

  const json: BeRightBackAnalyticsResponse = await response.json();

  if (!response.ok || !json.success) {
    throw new Error(json.error ?? "Failed to fetch Be Right Back analytics");
  }

  return json.data!;
}

export function useBeRightBackAnalytics({
  dateRange,
  enabled = true,
}: UseBeRightBackAnalyticsOptions) {
  const startDate = dateRange.from ? format(dateRange.from, "yyyy-MM-dd") : null;
  const endDate = dateRange.to ? format(dateRange.to, "yyyy-MM-dd") : null;

  return useQuery({
    queryKey: ["be-right-back-analytics", startDate, endDate],
    queryFn: () => fetchBeRightBackAnalytics(startDate!, endDate!),
    enabled: enabled && !!startDate && !!endDate,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
