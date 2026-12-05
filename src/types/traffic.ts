export interface TrafficBreakdownRow {
  label: string;
  count: number;
}

/** Where a window's traffic came from and where it landed. */
export interface TrafficBreakdown {
  referrers: TrafficBreakdownRow[];
  pages: TrafficBreakdownRow[];
}
