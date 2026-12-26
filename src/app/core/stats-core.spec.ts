import {
  bucketUnit, buildTimeline, dayKey, effortHours, isBot, niceTicks, readCatalog, readLiteral, readReleases,
} from './stats-core';

describe('stats-core', () => {
  it('reads data out of a script without running it', () => {
    const script = `
      // comment
      window.X = { a: 1, 'b-c': "d\\u00fc\\n", list: [1, , -2.5, null, true], fn: () => ({ x: [1] }), z: \`t\` };
      alert(1);`;
    expect(readLiteral(script, 'window.X =')).toEqual({
      a: 1, 'b-c': 'dü\n', list: [1, -2.5, null, true], fn: undefined, z: 't',
    });
    expect(() => readLiteral('var y = 1', 'window.X =')).toThrow();
    expect(() => readLiteral('window.X = [1, 2', 'window.X =')).toThrow();
  });

  it('reads the catalog and rejects one without maps', () => {
    const catalog = readCatalog(`window.LEARN_CATALOG = {
      categories: [{ id: "phone", title: "Phone codes", what: "…" }],
      maps: [{ key: "br", cat: "phone", topic: "Codes", country: "Brazil", iso: "BR", page: "br.html", modes: [{ lv: 2 }, {}] },
             { key: "world", cat: "phone", topic: "Flags", country: "World", page: "w.html" }] };`);
    expect(catalog.maps.map((m) => [m.iso, m.levels])).toEqual([['BR', [2, 1]], [undefined, []]]);
    expect(() => readCatalog('window.LEARN_CATALOG = { categories: [], maps: [] }')).toThrow();
  });

  it('reads the releases, newest first, as plain text', () => {
    const releases = readReleases(`var NOTES = [
      { v: "1.0", at: "2026-12-20T10:00+01:00", list: [["new", "<b>Tom &amp; Jerry</b>"], ["odd", "ignored"]] },
      { v: "1.1", at: "2026-12-21T10:00+01:00", list: [["fixed", "x"]] },
      { v: "broken", at: "soon", list: [] }];`);
    expect(releases.map((r) => r.v)).toEqual(['1.1', '1.0']);
    expect(releases[1].items).toEqual([{ kind: 'new', text: 'Tom & Jerry' }]);
  });

  it('tells bots from people and their agents', () => {
    expect(['github-actions[bot]', 'data-bot'].every(isBot)).toBe(true);
    expect(['claude[bot]', 'Daniel Zaiser', 'Abbot'].some(isBot)).toBe(false);
  });

  it('counts sittings, not the breaks between them', () => {
    const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h)).toISOString();
    // 10–12 o'clock is one sitting (0.5 + 2 h), 20 o'clock another (0.5 h).
    expect(effortHours([at(12), at(10), at(11), at(20)])).toBe(3);
    expect(effortHours([])).toBe(0);
  });

  it('uses German calendar days', () => {
    expect(dayKey('2026-12-25T23:30:00Z')).toBe('2026-12-26');
  });

  it('widens the buckets as the project gets older, and loses nothing', () => {
    expect([10, 100, 1000, 3000].map(bucketUnit)).toEqual(['day', 'week', 'month', 'year']);
    for (const today of ['2026-12-26', '2027-04-01', '2028-06-01', '2034-01-01']) {
      const t = buildTimeline({
        mapDays: ['2026-12-20', '2026-12-22', '2026-12-22'],
        commitDays: { '2026-12-19': 3, '2026-12-25': 4 },
        releases: [{ v: '1', at: '2026-12-22T10:00:00Z', items: [{ kind: 'new' }, { kind: 'fixed' }] }],
        today,
      });
      expect(t.buckets.length).toBeLessThan(65);
      expect(t.buckets.at(-1)!.maps).toBe(3);
      expect(t.buckets.reduce((n, b) => n + b.commits, 0)).toBe(7);
      expect(t.buckets.reduce((n, b) => n + b.new + b.fixed, 0)).toBe(2);
    }
  });

  it('finds round axis values for any size', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(50)).toEqual([0, 20, 40, 60]);
    for (const max of [1, 7, 99, 1234, 56_789]) {
      const ticks = niceTicks(max);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(5);
    }
  });
});
