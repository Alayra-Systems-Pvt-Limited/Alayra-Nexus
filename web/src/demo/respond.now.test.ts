/*
 * Copyright (c) 2026 Alayra Systems Pvt. Limited (Pakistan)
 * & Alayra Systems LLC (USA).
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * A copy of the License is in the LICENSE file at the repository root,
 * or at http://www.apache.org/licenses/LICENSE-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { demoRespond } from './respond';
import { captureMoment } from './clock';
import dataset from './dataset.json';

// The clock is held still, so "now" is the same moment for the call and for the expectation.
const NOW = Date.parse('2026-12-01T09:30:00.000Z');
beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(NOW); });
afterEach(() => { vi.restoreAllMocks(); });

// The photograph is served as if taken now. Found on the published demo: the Health page said
// "sampled 10830188s ago" and the 7-day charts were dated July.
describe('demo responder — served as of now', () => {
  const today = new Date(NOW).toISOString().slice(0, 10);

  it('serves a health sample as fresh as it was when captured', () => {
    const h = demoRespond<{ sampledAt: string; series: { ts: number }[] }>('GET', '/admin/health/overview');
    const ageAtCapture = captureMoment(dataset) - Date.parse(dataset.health.sampledAt);
    expect(NOW - Date.parse(h.sampledAt)).toBe(ageAtCapture);
    expect(NOW - Date.parse(h.sampledAt)).toBeLessThan(60_000);
    for (const p of h.series) expect(p.ts).toBeLessThanOrEqual(NOW);
  });

  it('ends the overview and every analytics series on today', () => {
    const o = demoRespond<{ series7d: { date: string }[] }>('GET', '/admin/overview');
    expect(o.series7d.at(-1)?.date).toBe(today);
    for (const period of ['today', '7d', '30d', '90d'] as const) {
      const a = demoRespond<{ byDay: { date: string }[] }>('GET', `/admin/analytics/overview?period=${period}`);
      expect(a.byDay.at(-1)?.date, period).toBe(today);
    }
  });

  it('keeps every figure exactly as captured', () => {
    const o = demoRespond<typeof dataset.overview>('GET', '/admin/overview');
    expect(o.stats).toEqual(dataset.overview.stats);
    expect(o.series7d.map(({ date: _d, ...v }) => v)).toEqual(dataset.overview.series7d.map(({ date: _d, ...v }) => v));
  });

  it('never dates an event after the moment it is served', () => {
    const audit = demoRespond<{ entries: { createdAt: string }[] }>('GET', '/admin/audit?limit=200');
    const logs  = demoRespond<typeof dataset.overview>('GET', '/admin/overview').recentLogs;
    for (const e of [...audit.entries, ...logs]) expect(Date.parse(e.createdAt)).toBeLessThanOrEqual(NOW);
  });

  it('moves the people with the photograph, and names backups by the dates beside them', () => {
    const { users } = demoRespond<{ users: { lastLoginAt: string }[] }>('GET', '/admin/users');
    for (const u of users) expect(Date.parse(u.lastLoginAt)).toBeLessThanOrEqual(NOW);
    const { backups } = demoRespond<{ backups: { filename: string; createdAt: string }[] }>('GET', '/admin/backup/archive');
    for (const b of backups) {
      expect(b.filename).toBe(`alayra-nexus-backup-${b.createdAt.slice(0, 19).replace(/[:T]/g, '-')}.nxb`);
    }
  });

  it('hands out a copy, so a page cannot change what the next one is served', () => {
    const first = demoRespond<typeof dataset.overview>('GET', '/admin/overview');
    first.stats.totalRequests = -1;
    expect(demoRespond<typeof dataset.overview>('GET', '/admin/overview').stats.totalRequests)
      .toBe(dataset.overview.stats.totalRequests);
  });
});
