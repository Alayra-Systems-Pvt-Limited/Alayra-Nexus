/*
 * Copyright (c) 2026 Alayra Systems Pvt. Limited (Pakistan)
 * & Alayra Systems LLC (USA).
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * A copy of the License is in the LICENSE file at the repository root,
 * or at http://www.apache.org/licenses/LICENSE-2.0
 */

import { describe, it, expect } from 'vitest';
import { captureMoment, demoClock, redate } from './clock';
import dataset from './dataset.json';

const DAY_MS = 86_400_000;

describe('demo clock — the shift', () => {
  it('moves instants by the exact elapsed time and day buckets by calendar days', () => {
    // Captured at 06:14, viewed at 03:00 four calendar days later: 3.87 days elapsed, 4 days moved.
    const clock = demoClock(Date.parse('2026-07-25T06:14:10.861Z'), Date.parse('2026-07-29T03:00:00.000Z'));
    expect(clock.shiftDays).toBe(4);
    expect(clock.shiftMs).toBe(Date.parse('2026-07-29T03:00:00.000Z') - Date.parse('2026-07-25T06:14:10.861Z'));
    expect(clock.shiftMs).toBeLessThan(4 * DAY_MS);
  });

  it('is no shift at all when viewed at the moment of capture', () => {
    const t = Date.parse('2026-07-25T06:14:10.861Z');
    expect(demoClock(t, t)).toEqual({ shiftMs: 0, shiftDays: 0 });
  });
});

describe('demo clock — redate', () => {
  const clock = { shiftMs: 3 * DAY_MS + 3_600_000, shiftDays: 3 };

  it('moves ISO instants, day buckets and `ts` epoch milliseconds', () => {
    expect(redate({
      createdAt: '2026-07-20T12:40:43.845Z',
      noMillis:  '2026-07-20T12:40:43Z',
      date:      '2026-07-30',
      series:    [{ ts: 1_784_960_050_863 }],
    }, clock)).toEqual({
      createdAt: '2026-07-23T13:40:43.845Z',
      noMillis:  '2026-07-23T13:40:43.000Z',
      date:      '2026-08-02',            // across a month end
      series:    [{ ts: 1_784_960_050_863 + clock.shiftMs }],
    });
  });

  it('leaves everything that is not a time exactly as it was', () => {
    const value = {
      model:   'vendor-model-20241022',          // a date inside an id is not a time
      note:    'rotated on 2026-07-20 by Sana',  // nor is one inside a sentence
      partial: '2026-07-20T12:40',               // nor a truncated instant
      count:   1_784_960_050_863,                // an epoch-sized number under any other key
      usd:     2.502365, flag: true, none: null,
      list:    ['2026-07-20 ', 'x'],
    };
    expect(redate(value, clock)).toEqual(value);
  });

  it('returns a copy and never touches its input', () => {
    const input = { a: { createdAt: '2026-07-20T12:40:43.845Z' }, list: [{ date: '2026-07-20' }] };
    const snapshot = structuredClone(input);
    const out = redate(input, clock);
    expect(input).toEqual(snapshot);
    expect(out.a).not.toBe(input.a);
    expect(out.list).not.toBe(input.list);
  });
});

describe('demo clock — the capture moment', () => {
  it('is the health sampler’s last reading', () => {
    expect(captureMoment({ health: { sampledAt: '2026-07-25T06:14:10.861Z' } })).toBe(Date.parse('2026-07-25T06:14:10.861Z'));
  });

  // The real capture's ring buffer ends 2 ms after sampledAt; taking sampledAt alone served that
  // point 2 ms in the future.
  it('takes the newer of sampledAt and the ring buffer’s last point', () => {
    const sampledAt = Date.parse('2026-07-25T06:14:10.861Z');
    expect(captureMoment({ health: { sampledAt: '2026-07-25T06:14:10.861Z', series: [{ ts: sampledAt - 5000 }, { ts: sampledAt + 2 }] } }))
      .toBe(sampledAt + 2);
  });

  it('falls back to the end of the 7-day window when a capture has no health', () => {
    expect(captureMoment({ health: null, analytics: { '7d': { until: '2026-07-25T06:14:09.783Z' } } }))
      .toBe(Date.parse('2026-07-25T06:14:09.783Z'));
  });

  it('refuses to guess when the dataset carries neither', () => {
    expect(() => captureMoment({ health: { sampledAt: 'yesterday' } })).toThrow(/no capture moment/);
  });

  it('is the latest instant in the real dataset, so nothing is ever served from the future', () => {
    const captured = captureMoment(dataset);
    let latest = -Infinity;
    (function scan(v: unknown, key?: string): void {
      if (Array.isArray(v)) { v.forEach((x) => scan(x)); return; }
      if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) scan(x, k); return; }
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v)) latest = Math.max(latest, Date.parse(v));
      if (typeof v === 'number' && key === 'ts') latest = Math.max(latest, v);
    })(dataset);
    expect(latest).toBeLessThanOrEqual(captured);
  });
});

// "A photograph of a real gateway" (scripts/demo/buildFixtures.ts): the demo may move the moment
// the photograph was taken, never what is in it. Walks the whole dataset beside its re-dated copy
// and requires every leaf to be either an unchanged value or a time moved by exactly the clock.
describe('demo clock — the photograph principle, over the whole dataset', () => {
  const NOWS = [
    '2026-12-01T09:30:00.000Z',   // later in the UTC day than the capture (06:14)
    '2026-12-01T03:00:00.000Z',   // earlier in the UTC day than the capture
  ];

  it.each(NOWS)('changes times only, and each by exactly the shift (now %s)', (nowIso) => {
    const clock = demoClock(captureMoment(dataset), Date.parse(nowIso));
    const moved = { instants: 0, days: 0, epochs: 0, values: 0 };

    (function compare(a: unknown, b: unknown, path: string, key?: string): void {
      if (Array.isArray(a)) {
        expect(Array.isArray(b) && b.length, path).toBe(a.length);
        a.forEach((x, i) => compare(x, (b as unknown[])[i], `${path}[${i}]`));
        return;
      }
      if (a !== null && typeof a === 'object') {
        expect(Object.keys(b as object), path).toEqual(Object.keys(a));
        for (const [k, x] of Object.entries(a)) compare(x, (b as Record<string, unknown>)[k], `${path}.${k}`, k);
        return;
      }
      if (typeof a === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(a)) {
        expect(Date.parse(b as string) - Date.parse(a), path).toBe(clock.shiftMs); moved.instants++; return;
      }
      if (typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a)) {
        expect(Date.parse(b as string) - Date.parse(a), path).toBe(clock.shiftDays * DAY_MS); moved.days++; return;
      }
      if (typeof a === 'number' && key === 'ts') {
        expect((b as number) - a, path).toBe(clock.shiftMs); moved.epochs++; return;
      }
      expect(b, path).toBe(a); moved.values++;
    })(dataset, redate(dataset, clock), '$');

    // The walk really did meet every kind, so a pass is not an empty one.
    expect(moved.instants).toBeGreaterThan(100);
    expect(moved.days).toBeGreaterThan(100);
    expect(moved.epochs).toBeGreaterThan(0);
    expect(moved.values).toBeGreaterThan(1000);
  });
});
