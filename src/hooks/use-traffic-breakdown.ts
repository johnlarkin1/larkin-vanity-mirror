"use client";

import { useQuery } from "@tanstack/react-query";
import type { TrafficSourceId } from "@/lib/traffic";
import type { TrafficBreakdown } from "@/types/traffic";

interface TrafficBreakdownResponse {
  success: boolean;
  data?: TrafficBreakdown;
  error?: string;
}

/** Top referrers and pages for one site over [startDate, endDate]. Pass null to stay idle. */
export function useTrafficBreakdown(
  range: { source: TrafficSourceId; startDate: string; endDate: string } | null
) {
  return useQuery({
    queryKey: ["traffic-breakdown", range?.source, range?.startDate, range?.endDate],
    queryFn: async () => {
      const { source, startDate, endDate } = range!;
      const response = await fetch(
        `/api/traffic/breakdown?source=${source}&startDate=${startDate}&endDate=${endDate}`
      );
      const json: TrafficBreakdownResponse = await response.json();
      if (!response.ok || !json.success) {
        throw new Error(json.error ?? "Failed to fetch traffic breakdown");
      }
      return json.data!;
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
