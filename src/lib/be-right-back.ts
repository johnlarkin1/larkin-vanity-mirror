// Read-only stats from the Be Right Back website's Neon database:
// the /download/dmg counter and the /play arcade leaderboard.

import { neon } from "@neondatabase/serverless";
import { eachDayOfInterval, format, parseISO } from "date-fns";

export interface ArcadeGameStats {
  game: string;
  runs: number;
  players: number;
  wins: number;
  bestScore: number;
}

export type ArcadeDailyPoint = {
  date: string;
  runs: number;
};

export interface BeRightBackSiteStats {
  /** All-time clicks on berightback.xyz/download/dmg. Counts bots too. */
  dmgDownloads: number;
  arcade: {
    totalRuns: number;
    players: number;
    games: ArcadeGameStats[];
    timeSeries: ArcadeDailyPoint[];
  };
}

/** Returns null when BE_RIGHT_BACK_DATABASE_URL is unset. */
export async function fetchBeRightBackSiteStats(
  startDate: string,
  endDate: string
): Promise<BeRightBackSiteStats | null> {
  const url = process.env.BE_RIGHT_BACK_DATABASE_URL;
  if (!url) return null;

  const sql = neon(url);
  const from = `${startDate} 00:00:00`;
  const to = `${endDate} 23:59:59.999`;

  const [counterRows, gameRows, totalRows, dailyRows] = await Promise.all([
    sql`SELECT value FROM counters WHERE name = 'dmg_downloads'`,
    sql`
      SELECT game,
             count(*)::int AS runs,
             count(DISTINCT initials)::int AS players,
             count(*) FILTER (WHERE won)::int AS wins,
             max(score)::int AS best_score
      FROM play_scores
      WHERE posted_at BETWEEN ${from} AND ${to}
      GROUP BY game
      ORDER BY runs DESC`,
    sql`
      SELECT count(*)::int AS runs, count(DISTINCT initials)::int AS players
      FROM play_scores
      WHERE posted_at BETWEEN ${from} AND ${to}`,
    sql`
      SELECT to_char(posted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, count(*)::int AS runs
      FROM play_scores
      WHERE posted_at BETWEEN ${from} AND ${to}
      GROUP BY day
      ORDER BY day`,
  ]);

  const runsByDay = new Map(dailyRows.map((row) => [String(row.day), Number(row.runs)]));

  return {
    dmgDownloads: counterRows.length ? Number(counterRows[0].value) : 0,
    arcade: {
      totalRuns: totalRows[0]?.runs ?? 0,
      players: totalRows[0]?.players ?? 0,
      games: gameRows.map((row) => ({
        game: String(row.game),
        runs: row.runs,
        players: row.players,
        wins: row.wins,
        bestScore: row.best_score,
      })),
      timeSeries: eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) }).map(
        (day) => ({
          date: format(day, "MM/dd"),
          runs: runsByDay.get(format(day, "yyyy-MM-dd")) ?? 0,
        })
      ),
    },
  };
}
