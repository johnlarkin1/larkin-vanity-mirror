import type { TrafficBreakdownRow } from "@/types/traffic";

interface BreakdownListProps {
  title: string;
  rows: TrafficBreakdownRow[];
  emptyLabel?: string;
}

/** A ranked list with a bar sized to each row's share of the top row. */
export function BreakdownList({ title, rows, emptyLabel = "No data" }: BreakdownListProps) {
  const max = rows[0]?.count ?? 0;
  return (
    <div className="min-w-0 space-y-2">
      <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.label} className="relative flex items-center justify-between gap-3 rounded px-2 py-1 text-sm">
              <div
                className="absolute inset-y-0 left-0 rounded bg-primary/10"
                style={{ width: `${max > 0 ? (row.count / max) * 100 : 0}%` }}
              />
              <span className="relative truncate" title={row.label}>
                {row.label}
              </span>
              <span className="relative shrink-0 font-medium tabular-nums">
                {row.count.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
