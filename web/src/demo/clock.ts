/*
 * Copyright (c) 2026 Alayra Systems Pvt. Limited (Pakistan)
 * & Alayra Systems LLC (USA).
 *
 * Alayra Nexus™ is a trademark of Alayra Systems. Use of the name or logo
 * is not granted by the software license below.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * A copy of the License is in the LICENSE file at the repository root,
 * or at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF
 * ANY KIND, either express or implied. See the License for details.
 */

// Moves the demo's photograph to the present.
//
// dataset.json is a photograph of a real gateway (scripts/demo/buildFixtures.ts), and a photograph
// carries the moment it was taken. Served as-is it ages: the Health page said "sampled 10830188s
// ago", and every chart's dates sat in July. This re-dates the photograph as if it had been taken
// just now. It moves times and nothing else: every count, token total, cost and label is served
// exactly as captured, and every gap between two moments is exactly what it was.
//
// Two kinds of time appear in the dataset, and each moves by its own rule:
//
//   instants      ISO strings ("2026-07-20T12:40:43.845Z") and epoch milliseconds under a `ts` key.
//                 Each moves by the exact distance from the capture moment to now, so the newest
//                 instant is never in the future and every "x ago" is the age it had at capture.
//
//   day buckets   "2026-07-25" — the UTC days the charts are drawn over. Each moves by whole days,
//                 so the capture day becomes today and the series ends today, as a live gateway's
//                 does. Moving a calendar day by a fraction of a day would have no meaning.
//
// Pure functions of their inputs, with no clock of their own: the caller passes `now`, which keeps
// every rule here testable at any fixed moment.

const DAY_MS = 86_400_000;

/** A whole instant as the gateway serialises one (Date#toISOString). Embedded dates are not matched. */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
/** A UTC day bucket, as the analytics series key their days. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Keys whose numeric value is an epoch-millisecond instant (the health sampler's ring buffer). */
const EPOCH_MS_KEYS: ReadonlySet<string> = new Set(['ts']);

/** How far to move the photograph: instants by `shiftMs`, day buckets by `shiftDays`. */
export interface DemoClock {
  readonly shiftMs: number;
  readonly shiftDays: number;
}

/** The UTC day number of an instant (days since 1970-01-01). */
function utcDay(ms: number): number {
  return Math.floor(ms / DAY_MS);
}

/**
 * The shift that makes a photograph taken at `capturedAt` read as taken at `now`.
 *
 * `shiftDays` is the calendar distance between the two UTC days, not the elapsed time rounded:
 * captured at 06:14 and viewed at 03:00 four days later is 3.87 days elapsed but 4 calendar days,
 * and it is the calendar that decides which bucket is "today".
 */
export function demoClock(capturedAt: number, now: number): DemoClock {
  return { shiftMs: now - capturedAt, shiftDays: utcDay(now) - utcDay(capturedAt) };
}

/**
 * The moment the photograph was taken: the health sampler's latest reading — its `sampledAt` or the
 * newest point in its ring buffer, whichever is later (they differ by milliseconds) — because health
 * is the final aggregate buildFixtures captures. Falls back to the end of the 7-day analytics window
 * if a capture ever comes back without health. Throws rather than guess when there is no valid
 * instant, because a wrong capture moment would quietly put every date on the demo in the wrong place.
 */
export function captureMoment(dataset: {
  health?: { sampledAt?: string | null; series?: ReadonlyArray<{ ts?: number | null }> | null } | null;
  analytics?: Record<string, { until?: string } | undefined>;
}): number {
  const instant = (iso: unknown): number => (typeof iso === 'string' && INSTANT.test(iso) ? Date.parse(iso) : NaN);
  const health = [
    instant(dataset.health?.sampledAt),
    ...(dataset.health?.series ?? []).map((p) => (typeof p.ts === 'number' ? p.ts : NaN)),
  ].filter(Number.isFinite);
  if (health.length) return Math.max(...health);

  const until = instant(dataset.analytics?.['7d']?.until);
  if (Number.isFinite(until)) return until;
  throw new Error('The demo dataset carries no capture moment (health.sampledAt, health.series or analytics.7d.until).');
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function shiftInstant(iso: string, ms: number): string {
  return new Date(Date.parse(iso) + ms).toISOString();
}

/**
 * A copy of `value` with every time moved by `clock`, and everything else untouched.
 *
 * Always a copy, never the dataset itself, so a page that mutates what it was handed cannot change
 * what the next page is served.
 */
export function redate<T>(value: T, clock: DemoClock): T {
  return walk(value, undefined, clock) as T;
}

function walk(value: unknown, key: string | undefined, clock: DemoClock): unknown {
  if (Array.isArray(value)) return value.map((v) => walk(v, undefined, clock));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, k, clock);
    return out;
  }
  if (typeof value === 'string') {
    if (INSTANT.test(value)) return shiftInstant(value, clock.shiftMs);
    if (DAY.test(value))     return shiftDay(value, clock.shiftDays);
    return value;
  }
  if (typeof value === 'number' && key !== undefined && EPOCH_MS_KEYS.has(key)) {
    return value + clock.shiftMs;
  }
  return value;
}
