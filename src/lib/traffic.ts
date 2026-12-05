// Builds the Overview's combined daily-traffic series and finds spikes in it.
// Pure functions: safe to import from client components.

import { eachDayOfInterval, format } from "date-fns";
import type { DateRange } from "react-day-picker";

export type TrafficSourceId =
  | "blog"
  | "be-right-back"
  | "tennis-scorigami"
  | "walk-in-the-parquet"
  | "odozi"
  | "afuera"
  | "vanity-mirror";

export interface TrafficSource {
  id: TrafficSourceId;
  name: string;
  href: string;
  /** GA counts sessions; PostHog counts pageviews. */
  unit: "sessions" | "pageviews";
  color: { light: string; dark: string };
}

// Fixed categorical order from the dataviz reference palette, one slot per site.
export const TRAFFIC_SOURCES: TrafficSource[] = [
  { id: "blog", name: "Blog", href: "/blog", unit: "sessions", color: { light: "#257de0", dark: "#338ced" } },
  { id: "be-right-back", name: "Be Right Back", href: "/be-right-back", unit: "pageviews", color: { light: "#f47230", dark: "#e76624" } },
  { id: "tennis-scorigami", name: "Tennis Scorigami", href: "/tennis-scorigami", unit: "pageviews", color: { light: "#00b894", dark: "#00a888" } },
  { id: "walk-in-the-parquet", name: "Walk in the Parquet", href: "/walk-in-the-parquet", unit: "sessions", color: { light: "#f2a600", dark: "#d28e05" } },
  { id: "odozi", name: "Odozi", href: "/odozi", unit: "pageviews", color: { light: "#ee7fac", dark: "#e24d8b" } },
  { id: "afuera", name: "Afuera", href: "/afuera", unit: "pageviews", color: { light: "#008a17", dark: "#0aac23" } },
  { id: "vanity-mirror", name: "Vanity Mirror", href: "/vanity-mirror", unit: "sessions", color: { light: "#6a4ce2", dark: "#9887ef" } },
];

/** One day; each source id maps to its count, absent when the source has no data. */
export type TrafficDay = { date: string; label: string } & Partial<Record<TrafficSourceId, number>>;

/** A run of consecutive spike days for one source, reported at its peak. */
export interface TrafficSpike {
  source: TrafficSourceId;
  /** The peak day. */
  date: string;
  start: string;
  end: string;
  value: number;
  baseline: number;
}

/** Days before a point that form its baseline. */
const BASELINE_DAYS = 14;
/** A spike is at least this many times the baseline... */
const SPIKE_RATIO = 3;
/** ...and at least this many visits above it, so 1 -> 4 visits is not a spike. */
const SPIKE_MIN_DELTA = 15;

/**
 * Joins per-source series into one row per day of the range.
 * Sources report dates as MM/DD, so a range past one year maps a label to its latest day.
 */
export function buildTrafficDays(
  dateRange: DateRange,
  series: Partial<Record<TrafficSourceId, Array<{ date: string; visitors: number }>>>
): TrafficDay[] {
  if (!dateRange.from || !dateRange.to) return [];
  const days: TrafficDay[] = eachDayOfInterval({ start: dateRange.from, end: dateRange.to }).map(
    (d) => ({ date: format(d, "yyyy-MM-dd"), label: format(d, "MM/dd") })
  );
  const byLabel = new Map(days.map((day) => [day.label, day]));

  for (const [id, points] of Object.entries(series) as [TrafficSourceId, typeof series[TrafficSourceId]][]) {
    if (!points?.length) continue;
    for (const day of days) day[id] = 0;
    for (const point of points) {
      const day = byLabel.get(point.date);
      if (day) day[id] = point.visitors;
    }
  }
  return days;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Runs of days where a source jumps well above the median of the two weeks before the run.
 * Largest jump first.
 */
export function findSpikes(days: TrafficDay[]): TrafficSpike[] {
  const spikes: TrafficSpike[] = [];
  for (const { id } of TRAFFIC_SOURCES) {
    let run: TrafficSpike | null = null;
    for (let i = BASELINE_DAYS; i < days.length; i++) {
      const value = days[i][id];
      if (value === undefined) break;
      // A run keeps the baseline from before its first day, so day two of a spike is judged against normal traffic.
      const baseline: number =
        run?.baseline ?? median(days.slice(i - BASELINE_DAYS, i).map((d) => d[id] ?? 0));
      const isSpike = value - baseline >= SPIKE_MIN_DELTA && value >= SPIKE_RATIO * Math.max(baseline, 1);
      if (!isSpike) {
        run = null;
        continue;
      }
      const date = days[i].date;
      if (!run) {
        run = { source: id, date, start: date, end: date, value, baseline };
        spikes.push(run);
      } else {
        run.end = date;
        if (value > run.value) Object.assign(run, { date, value });
      }
    }
  }
  return spikes.sort((a, b) => b.value - b.baseline - (a.value - a.baseline));
}
