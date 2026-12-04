/**
 * Firefox release-cycle dates, overlaid on the History timeseries so a newly
 * appeared or spiking hang can be lined up against a Firefox train (a release,
 * or the day a version reaches Beta or Nightly, is a common cause of a
 * regression or a fresh signature showing up).
 *
 * The overlay reads Mozilla's Firefox Trains calendar when enabled. The
 * embedded dates, from the calendar, release notes, and Mozilla's channel
 * meeting, are available while the request loads or if it fails.
 * Dates are "YYYYMMDD" to match the artifact's build-date strings.
 *
 * Each train exposes the three calendar milestones the site shows: the day it
 * enters Nightly, the day it enters Beta, and its release (GA) day. Dates for
 * active trains may be partial. Nearby milestones can share a chart marker.
 */

export interface FirefoxTrain {
  /** Major version number, e.g. "150". */
  version: string;
  /** Day this version opened on Nightly ("YYYYMMDD"). */
  nightly?: string;
  /** Day this version entered Beta ("YYYYMMDD"). */
  beta?: string;
  /** Release (GA) day ("YYYYMMDD"). */
  release?: string;
}

const FIREFOX_TRAINS: FirefoxTrain[] = [
  { version: "135", nightly: "20241126", beta: "20250107", release: "20250204" },
  { version: "136", nightly: "20250107", beta: "20250204", release: "20250304" },
  { version: "137", nightly: "20250204", beta: "20250304", release: "20250401" },
  { version: "138", nightly: "20250304", beta: "20250401", release: "20250429" },
  { version: "139", nightly: "20250401", beta: "20250429", release: "20250527" },
  { version: "140", nightly: "20250429", beta: "20250527", release: "20250624" },
  { version: "141", nightly: "20250527", beta: "20250624", release: "20250722" },
  { version: "142", nightly: "20250624", beta: "20250722", release: "20250819" },
  { version: "143", nightly: "20250722", beta: "20250819", release: "20250916" },
  { version: "144", nightly: "20250819", beta: "20250916", release: "20251014" },
  { version: "145", nightly: "20250916", beta: "20251014", release: "20251111" },
  { version: "146", nightly: "20251014", beta: "20251111", release: "20251209" },
  { version: "147", nightly: "20251111", beta: "20251209", release: "20260113" },
  { version: "148", nightly: "20251209", beta: "20260113", release: "20260224" },
  { version: "149", nightly: "20260113", beta: "20260225", release: "20260324" },
  { version: "150", nightly: "20260224", beta: "20260325", release: "20260421" },
  { version: "151", nightly: "20260324", beta: "20260422", release: "20260519" },
  { version: "152", nightly: "20260421", beta: "20260520", release: "20260616" },
  { version: "153", nightly: "20260519", beta: "20260617", release: "20260721" },
  { version: "154", nightly: "20260616", beta: "20260722", release: "20260818" },
  { version: "155", nightly: "20260721", beta: "20260817", release: "20260901" },
  { version: "156", nightly: "20260816", beta: "20260827", release: "20260915" },
  { version: "157", nightly: "20260827", beta: "20260910", release: "20260929" },
  { version: "158", nightly: "20260910", beta: "20260924", release: "20261013" },
  { version: "159", nightly: "20260924", beta: "20261012", release: "20261027" },
  { version: "160", nightly: "20261008", beta: "20261026", release: "20261110" },
  { version: "161", nightly: "20261022", beta: "20261109", release: "20261124" },
  { version: "162", nightly: "20261105", beta: "20261123", release: "20261208" },
  { version: "163", nightly: "20261119", beta: "20261207" },
  { version: "164", nightly: "20261203" },
];

export type ReleasePhase = "release" | "beta" | "nightly";

const CALENDAR_FIELDS = {
  nightly: "nightly_start",
  beta: "beta_start",
  release: "release_date",
} as const;

function calendarDate(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const date = value.match(/^\d{4}-\d{2}-\d{2}(?=$|[ T])/)?.[0];
  if (!date) return;
  const utc = new Date(`${date}T00:00:00Z`);
  if (Number.isFinite(utc.getTime()) && utc.toISOString().startsWith(date)) {
    return date.replaceAll("-", "");
  }
}

export async function fetchFirefoxTrains(): Promise<FirefoxTrain[]> {
  // The `from` parameter retains past trains and includes upcoming schedules.
  const url = `https://whattrainisitnow.com/api/firefox/calendar/future/?from=${FIREFOX_TRAINS[0].version}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Firefox release calendar returned HTTP ${response.status}`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Invalid Firefox release calendar");
  }

  const trains = new Map(FIREFOX_TRAINS.map((train) => [train.version, train]));
  let hasMilestones = false;
  for (const [key, value] of Object.entries(payload)) {
    const version = key.match(/^([1-9]\d*)\.0$/)?.[1];
    if (!version || !value || typeof value !== "object") continue;

    const row = value as Record<string, unknown>;
    const train: FirefoxTrain = { ...trains.get(version), version };
    for (const phase of Object.keys(CALENDAR_FIELDS) as ReleasePhase[]) {
      const date = calendarDate(row[CALENDAR_FIELDS[phase]]);
      if (date) {
        train[phase] = date;
        hasMilestones = true;
      }
    }
    if (train.nightly || train.beta || train.release) trains.set(version, train);
  }
  if (!hasMilestones) throw new Error("Firefox release calendar contained no milestones");
  return [...trains.values()];
}

/** Display metadata per phase; `rank` orders stacked labels (release first). */
export const PHASE_META: Record<
  ReleasePhase,
  { label: string; color: string; rank: number }
> = {
  release: { label: "Release", color: "#d76e00", rank: 0 }, // --orange
  beta: { label: "Beta", color: "#0250bb", rank: 1 }, // --blue
  nightly: { label: "Nightly", color: "#058b00", rank: 2 }, // --green
};

/** One train milestone falling on a given chart column. */
export interface ReleaseEvent {
  version: string;
  phase: ReleasePhase;
}

/** All milestones landing on a single sample-date column. */
export interface ReleaseColumnMarker {
  /** Index into the chart's category axis (the sample-date columns). */
  index: number;
  /** The sample date this column represents ("YYYYMMDD"). */
  date: string;
  /** Milestones on this day, release first, then beta, then nightly. */
  events: ReleaseEvent[];
}

/**
 * Place the train milestones (Nightly / Beta / Release) that fall inside a
 * window of sorted "YYYYMMDD" sample dates onto that axis, grouped by column so
 * a day carrying several milestones is drawn once with stacked labels. A
 * milestone landing between two sample days snaps to the first sample on or
 * after it. Milestones outside the window are dropped.
 */
export function releaseMarkersForDates(
  dates: string[],
  trains: FirefoxTrain[] = FIREFOX_TRAINS,
): ReleaseColumnMarker[] {
  if (dates.length === 0) {
    return [];
  }
  const first = dates[0];
  const last = dates[dates.length - 1];
  const snap = (date: string): number | null => {
    if (date < first || date > last) {
      return null;
    }
    const i = dates.findIndex((d) => d >= date);
    return i < 0 ? dates.length - 1 : i;
  };

  const byIndex = new Map<number, ReleaseColumnMarker>();
  const add = (version: string, phase: ReleasePhase, date?: string) => {
    if (!date) return;
    const index = snap(date);
    if (index == null) {
      return;
    }
    let marker = byIndex.get(index);
    if (!marker) {
      marker = { index, date: dates[index], events: [] };
      byIndex.set(index, marker);
    }
    marker.events.push({ version, phase });
  };

  for (const train of trains) {
    add(train.version, "nightly", train.nightly);
    add(train.version, "beta", train.beta);
    add(train.version, "release", train.release);
  }

  // Several trains can have nearby milestones. Coalesce close columns so the
  // chart draws a single line with stacked labels for those milestones.
  const MERGE_GAP = 2;
  const sorted = [...byIndex.values()].sort((a, b) => a.index - b.index);
  const merged: ReleaseColumnMarker[] = [];
  for (const marker of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && marker.index - prev.index <= MERGE_GAP) {
      prev.events.push(...marker.events);
    } else {
      merged.push({ index: marker.index, date: marker.date, events: [...marker.events] });
    }
  }
  for (const marker of merged) {
    marker.events.sort((a, b) => PHASE_META[a.phase].rank - PHASE_META[b.phase].rank);
  }
  return merged;
}
