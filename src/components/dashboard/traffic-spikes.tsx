"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { ArrowRight, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BreakdownList } from "@/components/data-display/breakdown-list";
import { useTrafficBreakdown } from "@/hooks/use-traffic-breakdown";
import {
  TRAFFIC_SOURCES,
  findSpikes,
  type TrafficDay,
  type TrafficSpike,
  type TrafficSourceId,
} from "@/lib/traffic";
import { cn } from "@/lib/utils";

const MAX_LISTED_SPIKES = 8;
/** Days on each side of the selected day in the "week" window. */
const WEEK_HALF = 3;

interface TrafficSpikesProps {
  days: TrafficDay[];
  isLoading?: boolean;
}

interface Selection {
  source: TrafficSourceId;
  /** The day shown as "that day"; for a spike, its peak. */
  date: string;
  /** The spike's first and last day, when the selection is a multi-day spike. */
  start?: string;
  end?: string;
}

const sourceById = (id: TrafficSourceId) => TRAFFIC_SOURCES.find((s) => s.id === id)!;
const prettyDate = (date: string) => format(parseISO(date), "EEE, MMM d");

interface TooltipEntry {
  dataKey: TrafficSourceId;
  value: number;
  color: string;
}

function TrafficTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const rows = [...payload].sort((a, b) => b.value - a.value);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-xl">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label} · click to drill in</div>
      {rows.map((row) => (
        <div key={row.dataKey} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
            {sourceById(row.dataKey).name}
          </span>
          <span className="font-medium tabular-nums">{row.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export function TrafficSpikes({ days, isLoading }: TrafficSpikesProps) {
  const { resolvedTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : "light";

  const present = TRAFFIC_SOURCES.filter((s) => days.some((d) => d[s.id] !== undefined));
  const [hidden, setHidden] = useState<Set<TrafficSourceId>>(new Set());
  const visible = present.filter((s) => !hidden.has(s.id));

  const spikes = useMemo(() => findSpikes(days), [days]);
  const spikeKeys = useMemo(() => new Set(spikes.map((s) => `${s.source}:${s.date}`)), [spikes]);
  const selectSpike = (spike: TrafficSpike) => setPicked({ ...spike });
  const visibleSpikes = spikes.filter((s) => !hidden.has(s.source));

  const [picked, setPicked] = useState<Selection | null>(null);
  const selection: Selection | null =
    picked ?? (spikes[0] ? { ...spikes[0] } : null);
  const [wide, setWide] = useState(false);

  const shift = (date: string, n: number) => format(addDays(parseISO(date), n), "yyyy-MM-dd");
  const breakdownWindow = selection && {
    source: selection.source,
    startDate: wide ? shift(selection.date, -WEEK_HALF) : (selection.start ?? selection.date),
    endDate: wide ? shift(selection.date, WEEK_HALF) : (selection.end ?? selection.date),
  };
  const isRun = selection?.start !== undefined && selection.start !== selection.end;
  const breakdown = useTrafficBreakdown(breakdownWindow);

  const totals = new Map(
    present.map((s) => [s.id, days.reduce((sum, d) => sum + (d[s.id] ?? 0), 0)])
  );

  const toggle = (id: TrafficSourceId) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectDay = (label: string | number | undefined) => {
    const day = days.find((d) => d.label === label);
    if (!day || visible.length === 0) return;
    const top = [...visible].sort((a, b) => (day[b.id] ?? 0) - (day[a.id] ?? 0))[0];
    setPicked({ source: top.id, date: day.date });
  };

  if (isLoading && days.length === 0) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[300px] w-full" />
        </CardContent>
      </Card>
    );
  }

  const selectedDay = selection ? days.find((d) => d.date === selection.date) : undefined;
  const selectedSource = selection ? sourceById(selection.source) : null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Traffic</CardTitle>
        <CardDescription>
          Daily visits per site. A ringed dot marks a spike: {"≥"}3x the median of the two weeks
          before it. Click any day or spike to see where the traffic came from.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {present.map((s) => {
            const off = hidden.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s.id)}
                aria-pressed={!off}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-opacity",
                  off && "opacity-40"
                )}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color[mode] }} />
                <span>{s.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {(totals.get(s.id) ?? 0).toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>

        <div className="h-[260px] sm:h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={days}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              onClick={(state) => selectDay(state?.activeLabel)}
              className="cursor-pointer"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.1} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "currentColor", fillOpacity: 0.6 }}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "currentColor", fillOpacity: 0.6 }}
                tickLine={false}
                axisLine={false}
                width={40}
                tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
              />
              <Tooltip
                content={<TrafficTooltip />}
                cursor={{ stroke: "currentColor", strokeOpacity: 0.3, strokeDasharray: "4 4" }}
              />
              {visible.map((s) => (
                <Line
                  key={s.id}
                  type="monotone"
                  dataKey={s.id}
                  stroke={s.color[mode]}
                  strokeWidth={2}
                  isAnimationActive={false}
                  activeDot={{ r: 4, stroke: "var(--background)", strokeWidth: 2 }}
                  dot={(props: { cx?: number; cy?: number; payload?: TrafficDay; index?: number }) => {
                    const { cx, cy, payload, index } = props;
                    const isSpike = payload && spikeKeys.has(`${s.id}:${payload.date}`);
                    if (!isSpike || cx === undefined || cy === undefined) {
                      return <g key={`${s.id}-${index}`} />;
                    }
                    return (
                      <circle
                        key={`${s.id}-${index}`}
                        cx={cx}
                        cy={cy}
                        r={5}
                        fill={s.color[mode]}
                        stroke="var(--background)"
                        strokeWidth={2}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          selectSpike(spikes.find((x) => x.source === s.id && x.date === payload.date)!);
                        }}
                      />
                    );
                  }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="space-y-2">
            <h4 className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5" />
              Biggest spikes
            </h4>
            {visibleSpikes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No spikes in this range.</p>
            ) : (
              <ul className="space-y-1">
                {visibleSpikes.slice(0, MAX_LISTED_SPIKES).map((spike) => {
                  const source = sourceById(spike.source);
                  const active = selection?.source === spike.source && selection.date === spike.date;
                  return (
                    <li key={`${spike.source}:${spike.date}`}>
                      <button
                        type="button"
                        onClick={() => selectSpike(spike)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                          active && "bg-muted"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: source.color[mode] }} />
                          <span className="truncate">
                            {source.name} · {format(parseISO(spike.date), "MMM d")}
                            {spike.start !== spike.end && (
                              <span className="text-muted-foreground">
                                {" "}
                                ({differenceInCalendarDays(parseISO(spike.end), parseISO(spike.start)) + 1} days)
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {spike.value.toLocaleString()}{" "}
                          <span className="text-xs">vs ~{Math.round(spike.baseline)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="min-w-0 space-y-4 rounded-lg border p-4">
            {!selection || !selectedSource ? (
              <p className="text-sm text-muted-foreground">Click a day on the chart to drill in.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-medium">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selectedSource.color[mode] }} />
                      <select
                        aria-label="Site"
                        value={selection.source}
                        onChange={(e) =>
                          setPicked({ source: e.target.value as TrafficSourceId, date: selection.date })
                        }
                        className="rounded border bg-background px-1 py-0.5 text-sm"
                      >
                        {present.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-muted-foreground">
                        {wide
                          ? `week around ${prettyDate(selection.date)}`
                          : isRun
                            ? `${prettyDate(selection.start!)} to ${prettyDate(selection.end!)}`
                            : prettyDate(selection.date)}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {(selectedDay?.[selection.source] ?? 0).toLocaleString()} {selectedSource.unit} on {format(parseISO(selection.date), "MMM d")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setWide((w) => !w)}>
                      {wide ? "That day" : `±${WEEK_HALF} days`}
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={selectedSource.href}>
                        Open {selectedSource.name}
                        <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
                {breakdown.isLoading ? (
                  <Skeleton className="h-40 w-full" />
                ) : breakdown.isError ? (
                  <p className="text-sm text-destructive">{breakdown.error.message}</p>
                ) : (
                  <div className="grid gap-6 md:grid-cols-2">
                    <BreakdownList title="Referrers" rows={breakdown.data?.referrers ?? []} />
                    <BreakdownList
                      title={selectedSource.unit === "sessions" ? "Landing pages" : "Pages"}
                      rows={breakdown.data?.pages ?? []}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
