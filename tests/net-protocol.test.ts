import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Command, Presence } from '../src/shared/types';
import { idFromKey, loadKey, sha256 } from '../src/net/identity';
import { relayUrl } from '../src/net/link';
import {
  cleanName, encodeTicks, isPlayerId, normalizeLocal, packPresence, parseCommand, parseGuestMsg, parseHostMsg, parsePresence,
} from '../src/net/protocol';
import { Bucket, normalizeRoom, parseControl, parseHello } from '../src/net/wire';
import { addressKey } from '../server/relay';

const VALID: Command[] = [
  { type: 'build', def: 'belt', x: -3, y: 9, dir: 3 }, { type: 'demolish', uid: 1 }, { type: 'move', uid: 1, x: 0, y: 0, dir: 0 },
  { type: 'link', uid: 1, to: 2 }, { type: 'levelUp', uid: 4 }, { type: 'take', uid: 1, max: 5 }, { type: 'put', uid: 1, max: 5 },
  { type: 'operate', uid: 1, grade: 'perfect' }, { type: 'fix', uid: 3 }, { type: 'throwHit', people: 2.5 }, { type: 'dropCarry' },
  { type: 'give', to: 'p-abcd2345', max: 1 }, { type: 'shove' }, { type: 'eventAction' }, { type: 'buyUpgrade', id: 'hands.reach-2' },
  { type: 'buyPermit', id: 'permitA38' }, { type: 'finaleAction' }, { type: 'finaleAction', grade: 'ok' }, { type: 'newShift' },
];

describe('protocol', () => {
  it('passes every valid command unchanged and drops unknown keys', () => {
    for (const c of VALID) {
      expect(parseCommand(JSON.parse(JSON.stringify(c)))).toEqual(c);
      expect(Object.keys(parseCommand({ ...c, extra: 1, player: 'local' }) ?? {}).sort()).toEqual(Object.keys(c).sort());
    }
  });
  it('refuses broken commands', () => {
    const bad: unknown[] = [
      null, 1, 'x', [], {}, { type: 'nope' }, { type: 'constructor' }, { type: ['build'] },
      { type: 'build', def: '__proto__', x: 0, y: 0, dir: 0 }, { type: 'build', def: 'belt', x: 0.5, y: 0, dir: 0 },
      { type: 'build', def: 'belt', x: 1e9, y: 0, dir: 0 }, { type: 'build', def: 'belt', x: 0, y: 0, dir: 4 },
      { type: 'build', def: 'belt', x: null, y: 0, dir: 0 }, { type: 'demolish' }, { type: 'demolish', uid: -1 }, { type: 'demolish', uid: '1' },
      { type: 'take', uid: 1, max: 1e6 }, { type: 'take', uid: 1, max: NaN }, { type: 'operate', uid: 1, grade: 'great' },
      { type: 'throwHit', people: Infinity }, { type: 'throwHit', people: -1 }, { type: 'give', to: '__proto__', max: 1 },
      { type: 'buyUpgrade', id: '__proto__' }, { type: 'buyUpgrade', id: 'constructor' }, { type: 'buyUpgrade', id: 'toString' },
      { type: 'buyUpgrade', id: '' }, { type: 'buyPermit', id: 'x'.repeat(49) }, { type: 'finaleAction', grade: 1 },
      { type: 'join', name: 'x', color: 1 }, { type: 'leave' },
    ];
    for (const b of bad) expect(parseCommand(b), JSON.stringify(b)).toBeNull();
    expect(parseCommand({ type: 'join', name: 'x', color: 1 }, true)).toEqual({ type: 'join', name: 'x', color: 1 });
    expect(parseCommand({ type: 'join', name: 'a\u0000b', color: 1 }, true)).toBeNull();
    expect(parseCommand({ type: 'join', name: 'x', color: 2 ** 24 }, true)).toBeNull();
    expect(normalizeLocal({ type: 'put', uid: 1, max: Infinity })).toEqual({ type: 'put', uid: 1, max: 1000 });
  });
  it('cleans names', () => {
    expect(cleanName('  Ann\u0000\n\u202Ea \u200B Lee  ')).toBe('Ann a Lee');
    expect(cleanName('x'.repeat(99))).toHaveLength(20);
    expect(cleanName('😀'.repeat(30))).toBe('😀'.repeat(20));
    expect(cleanName('a\ud800b')).toBe('a b');
    expect(cleanName({})).toBe('');
    expect(cleanName('<b>Bo</b>')).toBe('<b>Bo</b>'); // text stays text, the UI must not render it as HTML
  });
  it('round-trips presence and refuses nonsense', () => {
    const p: Presence = { x: 1.25, y: 0, z: -30.5, yaw: 3, pitch: -1, moving: true, airborne: false, mode: 'build', emote: 'dance' };
    expect(parsePresence(JSON.parse(JSON.stringify(packPresence(p))))).toEqual(p);
    const wire = packPresence(p);
    for (let i = 0; i < wire.length; i++) for (const v of [NaN, null, '1', 1e9, {}]) expect(parsePresence(wire.map((w, j) => (j === i ? v : w)))).toBeNull();
    expect(parsePresence([])).toBeNull();
  });
  it('checks messages in both directions', () => {
    const text = encodeTicks(10, 3, [[0, 'local', { type: 'shove' }], [2, 'p-abcd2345', { type: 'join', name: 'B', color: 2 }]], [[11, 5]]);
    expect(parseHostMsg(text)).toMatchObject({ n: 10, c: 3, h: [[11, 5]] });
    expect(encodeTicks(10, 3, [], []).length).toBeLessThan(30);
    for (const bad of ['', 'null', '[]', '{"t":"k","n":1,"c":1e9}', '{"t":"k","n":1,"c":1,"q":[[1,"local",{"type":"shove"}]]}',
      '{"t":"k","n":1,"c":1,"q":[[0,"__proto__",{"type":"shove"}]]}', '{"t":"snap","s":1,"n":1,"len":99999999999,"parts":1,"me":"local"}',
      '{"t":"snap","s":1,"n":1,"len":10,"parts":2,"me":"local"}', '{"t":"sc","s":1,"i":0,"d":5}', '{"t":"P","l":[["local",[1]]]}']) {
      expect(parseHostMsg(bad), bad).toBeNull();
    }
    for (const bad of ['{"t":"c","c":[]}', `{"t":"c","c":[${'{"type":"shove"},'.repeat(16)}{"type":"shove"}]}`, '{"t":"hi","key":"x"}', '{"t":"k","n":1,"c":1}', '{"t":"a","s":-1,"i":0}']) {
      expect(parseGuestMsg(bad), bad).toBeNull();
    }
    expect(parseControl('{"t":"err","e":"other"}')).toBeNull();
    expect(parseHello('{"t":"join","r":1,"v":"1.1","room":"a38 klm"}')).toEqual({ t: 'join', r: 1, v: '1.1', room: 'A38-KLM' });
  });
  it('identity, room codes, addresses', () => {
    for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'y'.repeat(200)]) {
      expect(Buffer.from(sha256(s)).toString('hex')).toBe(createHash('sha256').update(s).digest('hex'));
    }
    expect(isPlayerId(idFromKey('ab'.repeat(16)))).toBe(true);
    expect(loadKey({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } })).toMatch(/^[0-9a-f]{32}$/);
    expect(['A38KLM', 'a38-klm', 'AAAAAA', 'A38-KLMN', '', 5].map(normalizeRoom)).toEqual(['A38-KLM', 'A38-KLM', null, null, null, null]);
    expect(relayUrl('localhost')).toBe('ws://localhost:8790/');
    expect(relayUrl('https://example.org/relay')).toBe('wss://example.org/relay');
    expect(relayUrl('ws://10.0.0.1:80')).toBe('ws://10.0.0.1/');
    expect([relayUrl(''), relayUrl('javascript:alert(1)'), relayUrl('ftp://x')]).toEqual([null, null, null]);
    expect(addressKey('::ffff:10.0.0.1')).toBe('10.0.0.1');
    expect(addressKey('2001:db8:1:2:3:4:5:6')).toBe(addressKey('2001:db8:1:2::9'));
    expect(addressKey('2001:db8:1:3::1')).not.toBe(addressKey('2001:db8:1:2::1'));
  });
  it('token bucket', () => {
    const b = new Bucket(10, 2, 0);
    expect([b.take(0), b.take(0), b.take(0), b.take(100), b.take(100)]).toEqual([true, true, false, true, false]);
  });
});
