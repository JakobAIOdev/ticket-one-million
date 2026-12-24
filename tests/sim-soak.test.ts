import { expect, test } from 'vitest';
import { CHAPTER_END } from '@/shared/queuePath';
import { ZONES, type MachineId } from '@/shared/types';
import { createSim } from '@/sim';
import { checkInvariants, checkPromises, int, pick, planLine, Player, rng, st, verdict } from './sim-kit';

/**
 * Three random players work on a host while a second client executes the same commands. The client is
 * replaced by a freshly loaded one again and again, as if somebody joined at that very moment.
 */
const TICKS = 8500;
/** Another run of luck: SOAK_SEED=7 npx vitest run tests/sim-soak.test.ts */
const LUCK = 1000 * Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SOAK_SEED ?? 0);
const total = { flights: 0, hauls: 0, events: 0, loads: 0, ticks: 0, served: 0, byChapter: [] as number[], machines: 0, finales: 0, done: {} as Record<string, number> };

test.each([1, 2, 3, 4, 5])('lockstep, conservation and dry runs, starting in chapter %i', (chapter) => {
  const host = createSim(chapter * 77 + LUCK), r = rng(chapter + LUCK), names = ['local', 'p-anna', 'p-ben'];
  const s0 = st(host); s0.chapter = chapter; s0.money = 1e15; s0.permits = 9; s0.nextEvent = 20;
  s0.remaining = CHAPTER_END[chapter - 1]! + (chapter === 5 ? 60_000 : 400);
  for (const n of names) host.apply({ type: 'join', name: n, color: 5 }, n);
  // A few complete lines from the start, so that belts, flights and interns are busy from the first minute.
  const zone = ZONES[chapter - 1]!, extras = { hamsterWheel: 0, windmill: 3, fileFurnace: 6, internOffice: 10, slide: 13, rope: 16 };
  for (const [def, dx] of Object.entries(extras) as [MachineId, number][]) for (let k = 0, y = zone.y0; k < 3 && y < 14; k++, y += 4) {
    const b = host.apply({ type: 'build', def, x: zone.x0 + dx, y, dir: 0 }, 'local');
    if (b.ok) for (let l = 1; l < 5; l++) host.apply({ type: 'levelUp', uid: b.uid! }, 'local');
  }
  if (chapter > 1) for (let x = zone.x0 + 3; x < zone.x1 - 4; x += 7) for (const q of planLine(r, chapter, x, 17)) host.apply({ type: 'build', ...q }, 'local');
  let client = createSim(5); expect(client.load(host.save())).toBe(true);
  const players = names.map((_, i) => new Player(rng(chapter * 100 + i + LUCK), 60 + chapter * 35));
  let next = 300;
  for (let t = 0; t < TICKS; t++) {
    const s = st(host);
    if (t === 4000 && chapter === 5) for (const q of [host, client]) st(q).remaining = Math.min(st(q).remaining, 1);
    for (let k = r() < 0.5 ? 1 + int(r, 2) : 0; k > 0; k--) {
      const i = int(r, 3), who = r() < 0.01 ? pick(r, ['nobody', '', '__proto__']) : names[i]!, c = players[i]!.next(host, who);
      const deep = r() < 0.07, before = deep ? host.save() : '', sum = deep ? 0 : host.checksum();
      const dry = host.validate(c, who), label = `tick ${t} ${who} ${JSON.stringify(c)}`;
      if (deep ? host.save() !== before : host.checksum() !== sum) throw new Error(`validate changed the state: ${label}`);
      const real = host.apply(c, who);
      if (verdict(dry) !== verdict(real)) throw new Error(`validate says ${verdict(dry)}, apply ${verdict(real)}: ${label}`);
      if (real.ok) total.done[c.type] = (total.done[c.type] ?? 0) + 1;
      if (verdict(client.apply(c, who)) !== verdict(real)) throw new Error(`client disagrees: ${label}`);
      if (deep || real.ok) checkInvariants(st(host));
    }
    host.tick(0.05); client.tick(0.05);
    if (host.checksum() !== client.checksum()) throw new Error(`checksums differ at tick ${t}`);
    if (t % 10 === 0) { checkInvariants(st(host)); checkPromises(host); }
    const flying = s.flights.length > 0, hauling = s.jobs.some((j) => j.phase === 2), event = s.event !== null && !s.event.done;
    if (t >= next && (flying || hauling || event || r() < 0.05)) {
      const json = host.save(); if (client.save() !== json) throw new Error(`saves differ at tick ${t}`);
      client = createSim(int(r, 99)); if (!client.load(json)) throw new Error(`own save refused at tick ${t}`);
      if (client.save() !== json) throw new Error(`load changed the save at tick ${t}`);
      total.loads++; if (flying) total.flights++; if (hauling) total.hauls++; if (event) total.events++;
      next = t + 60 + int(r, 200);
    }
  }
  expect(client.save()).toBe(host.save());
  const s = st(host); total.ticks += TICKS; total.served += s.stats.served; total.byChapter.push(Math.round(s.stats.served)); total.machines = Math.max(total.machines, s.machines.size); if (s.finale !== 'none' || s.shift > 0) total.finales++;
}, 30_000);

test('the soak has really seen everything', () => {
  console.log('soak', JSON.stringify(total));
  expect(total.ticks).toBeGreaterThanOrEqual(40_000);
  for (const k of ['flights', 'hauls', 'events', 'served', 'finales'] as const) expect(total[k], k).toBeGreaterThan(0);
  for (const type of ['build', 'demolish', 'move', 'link', 'levelUp', 'take', 'put', 'operate', 'throwHit', 'dropCarry', 'give', 'join', 'leave', 'shove', 'buyUpgrade', 'buyPermit'])
    expect(total.done[type] ?? 0, type).toBeGreaterThan(0);
});
