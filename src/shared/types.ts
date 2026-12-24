/**
 * THE CONTRACT between all modules. Owned by the lead. Pure types and constants, no logic.
 * Units: metres, seconds, radians. Y is up. North (towards the Office) is -Z.
 */

// ---------- Grid & world ----------
export const CELL = 2; // metres per grid cell
/** Cell (x, y) spans world X [x*CELL, (x+1)*CELL], Z [y*CELL, (y+1)*CELL]. */
export interface Cell { x: number; y: number }
/** 0 = north (-Z), 1 = east (+X), 2 = south (+Z), 3 = west (-X). */
export type Dir = 0 | 1 | 2 | 3;

/** Build zones, unlocked by chapter as the queue leaves them. Inclusive min, exclusive max, in cells. */
export interface Zone { id: string; chapter: number; x0: number; y0: number; x1: number; y1: number }
export const ZONES: readonly Zone[] = [
  { id: 'corner', chapter: 1, x0: -8, y0: 6, x1: 8, y1: 18 },
  { id: 'plaza', chapter: 2, x0: -18, y0: -4, x1: 18, y1: 18 },
  { id: 'park', chapter: 3, x0: -34, y0: -12, x1: 18, y1: 18 },
  { id: 'terrace', chapter: 4, x0: -34, y0: -20, x1: 34, y1: 18 },
  { id: 'forecourt', chapter: 5, x0: -40, y0: -28, x1: 40, y1: 18 },
];
/** Player spawn, world metres; looks north. */
export const SPAWN = { x: 0, z: 30 } as const;
/** Centre of the colossal Office; footprint radius about 60 m, height about 150 m. */
export const OFFICE = { x: 0, z: -150, radius: 60, height: 150 } as const;

// ---------- Items ----------
export type ItemKind = 'paper' | 'form' | 'stamped';
export type Refinement = 'laminated' | 'bound' | 'sealed';
export interface Item {
  id: number;
  kind: ItemKind;
  /** Multiplier for people covered and money earned. Starts at 1. */
  value: number;
  refinements: Refinement[];
  golden: boolean;
}

// ---------- Machines ----------
export const MACHINE_IDS = [
  // paper
  'wasteBin', 'paperTree', 'paperMill', 'pulpPlant',
  // print
  'handPress', 'printer', 'rotaryPress',
  // stamp
  'stampDesk', 'stampBot', 'stampHammer', 'stampCarousel',
  // refine
  'laminator', 'binder', 'goldSealer', 'copier',
  // transport
  'belt', 'fastBelt', 'splitter', 'merger', 'tunnel', 'tubeMail', 'formCannon', 'storage',
  // counters
  'foldingTable', 'counter', 'doubleCounter', 'driveIn', 'megaCounter',
  // flow of people
  'rope', 'walkway', 'slide', 'trampoline', 'peopleCannon',
  // power
  'hamsterWheel', 'windmill', 'fileFurnace',
  // staff & mood
  'internOffice', 'coffeeMachine', 'plant', 'officeCat', 'elevatorMusic', 'brassBand',
  // fun
  'confettiCannon', 'pigeonLoft', 'bouncyCastle', 'gong',
] as const;
export type MachineId = (typeof MACHINE_IDS)[number];

export type MachineCategory =
  | 'paper' | 'print' | 'stamp' | 'refine' | 'transport'
  | 'counter' | 'flow' | 'power' | 'staff' | 'fun';

export interface Port { dx: number; dy: number; side: Dir } // cell offset within footprint + face, at dir = 0

export interface MachineDef {
  id: MachineId;
  category: MachineCategory;
  /** Footprint at dir 0 (width along x, depth along y). Origin is the north-west cell AFTER rotation. */
  w: number; h: number;
  chapter: number;
  baseCost: number;
  costGrowth: number;
  /** Seconds per cycle; 0 when not cyclic. */
  cycle: number;
  consumes?: ItemKind;
  produces?: ItemKind;
  inputs: Port[];
  outputs: Port[];
  bufferIn: number;
  bufferOut: number;
  /** Positive = produces power, negative = uses it. */
  power: number;
  flow: number;
  mood: number;
  /** Operated by the player holding E instead of (or as well as) running alone. */
  manual: boolean;
}

/** What a machine lacks; drives the floating status icon. */
export type MachineStatus =
  | 'ok' | 'idle' | 'noInput' | 'outputBlocked' | 'noPower' | 'noPeople' | 'jammed';

export interface BeltItem { item: Item; /** 0 = entry, 1 = exit */ t: number; from: Dir }

export interface Machine {
  uid: number;
  def: MachineId;
  x: number; y: number; // north-west cell after rotation
  dir: Dir;
  level: number; // 1..5, upgraded in place
  progress: number; // 0..1 of the current cycle
  input: Item[];
  output: Item[];
  belt: BeltItem[]; // belts, splitters, mergers, tunnels only
  status: MachineStatus;
  /** Partner uid for tunnel, tubeMail, formCannon. */
  link: number | null;
}

export interface Intern { uid: number; home: number; x: number; z: number; tx: number; tz: number; carrying: Item[] }

// ---------- Progress ----------
export type UpgradeBranch = 'hands' | 'machines' | 'forms' | 'counters' | 'people' | 'staff';
export interface UpgradeDef {
  id: string; branch: UpgradeBranch; tier: number; chapter: number;
  maxLevel: number; baseCost: number; costGrowth: number;
  requires: string[];
  icon: IconId;
}
export interface PermitDef { id: string; cost: number; requires: string[]; excludes: string[]; icon: IconId }
export interface AchievementDef { id: string; icon: IconId; hidden: boolean }

/** Every display string comes from i18n keys: machine.<id>.name/.desc, upgrade.<id>.name/.desc, permit.*, achievement.*, event.*, objective.*, chapter.<n>.* */
export type IconId = string;

export type EventId =
  | 'queueJumper' | 'lunchBreak' | 'inspector' | 'paperJam'
  | 'tourBus' | 'goldenApplicant' | 'windyDay' | 'lostChild';
export interface ActiveEvent { id: EventId; remaining: number; duration: number; x: number; z: number; done: boolean }

export interface Objective {
  id: string; current: number; target: number;
  /** World position for the marker, null when the goal has no place. */
  marker: { x: number; z: number } | null;
}

export type FinalePhase = 'none' | 'need27B' | 'stamp27B' | 'handOver' | 'ending' | 'done';

export interface PlayerStats {
  carryMax: number; walkSpeed: number; jump: number; reach: number;
  throwPower: number; stampSpeed: number; perfectWindow: number;
}

export interface Rates { peoplePerSec: number; moneyPerSec: number; powerSupply: number; powerDemand: number; flowSupply: number; flowDemand: number }

/** Stable per browser/profile, e.g. "p-3f9a". Solo play uses LOCAL_PLAYER. */
export type PlayerId = string;
export const LOCAL_PLAYER: PlayerId = 'local';
export const MAX_PLAYERS = 8;
export interface PlayerState { id: PlayerId; name: string; color: number; online: boolean; carry: Item[] }

export interface GameState {
  version: number;
  time: number;
  remaining: number; // 1_000_000 → 0
  money: number;
  permits: number;
  chapter: number; // 1..6
  machines: Map<number, Machine>;
  interns: Intern[];
  upgrades: Record<string, number>;
  ownedPermits: string[];
  achievements: string[];
  /** Everyone who ever joined this save. Money, upgrades and permits are shared. */
  players: Map<PlayerId, PlayerState>;
  mood: number; // 0..100
  rates: Rates;
  /** Derived from shared upgrades, identical for all players. */
  player: PlayerStats;
  /** Seeded RNG state; part of the save. */
  rng: number;
  nextId: number;
  event: ActiveEvent | null;
  objective: Objective | null;
  finale: FinalePhase;
  shift: number; // NG+ counter, 0 = first run
  stats: { served: number; earned: number; stamped: number; perfect: number; thrown: number; built: number; shoved: number };
}

// ---------- Commands (the ONLY way to change the sim) ----------
export type StampGrade = 'miss' | 'ok' | 'perfect';
export type Command =
  | { type: 'build'; def: MachineId; x: number; y: number; dir: Dir }
  | { type: 'demolish'; uid: number }
  | { type: 'move'; uid: number; x: number; y: number; dir: Dir }
  | { type: 'link'; uid: number; to: number }
  | { type: 'levelUp'; uid: number }
  | { type: 'take'; uid: number; max: number }        // machine output/storage → hands
  | { type: 'put'; uid: number; max: number }         // hands → machine input
  | { type: 'operate'; uid: number; grade: StampGrade } // one manual cycle on a manual machine
  | { type: 'fix'; uid: number }
  | { type: 'throwHit'; people: number }               // a thrown carry item reached the queue
  | { type: 'dropCarry' }
  | { type: 'give'; to: PlayerId; max: number }        // hand carried items to a colleague
  | { type: 'join'; name: string; color: number }      // issued by the net layer
  | { type: 'leave' }
  | { type: 'shove' }
  | { type: 'eventAction' }                            // player resolved the active event
  | { type: 'buyUpgrade'; id: string }
  | { type: 'buyPermit'; id: string }
  | { type: 'finaleAction'; grade?: StampGrade }
  | { type: 'newShift' };
export type FailReason = 'money' | 'blocked' | 'zone' | 'locked' | 'full' | 'empty' | 'invalid';
export type CommandResult = { ok: true; uid?: number; count?: number } | { ok: false; reason: FailReason };

// ---------- Events out of the sim ----------
export interface SimEvents {
  built: { uid: number; player: PlayerId };
  demolished: { uid: number; def: MachineId; x: number; y: number };
  changed: { uid: number }; // moved, levelled, linked
  produced: { uid: number; kind: ItemKind };
  stamped: { uid: number; grade: StampGrade; player: PlayerId };
  /** Carry of a player changed. */
  carry: { player: PlayerId; reason: 'take' | 'put' | 'give' | 'receive' | 'throw' | 'drop' };
  players: Record<string, never>; // roster changed
  /** uid is null when served by a throw. */
  served: { uid: number | null; people: number; money: number; golden: boolean };
  launched: { from: number; to: number; item: Item }; // cannon, tube
  chapter: { chapter: number };
  upgrade: { id: string; level: number };
  permit: { id: string };
  achievement: { id: string };
  eventStart: { id: EventId };
  eventEnd: { id: EventId; success: boolean };
  objective: { id: string | null };
  finale: { phase: FinalePhase };
  loaded: Record<string, never>;
}

export interface Sim {
  readonly state: Readonly<GameState>;
  /** Fixed step, call with SIM_DT. */
  tick(dt: number): void;
  /** The player on this machine. `state.players.get(me)` always exists. */
  readonly me: PlayerId;
  /**
   * Local sim: validates and applies at once. In multiplayer (NetSim): validates locally, sends the
   * command, and it takes effect a few ticks later. So: react to EVENTS, never read state right after dispatch.
   */
  dispatch(cmd: Command): CommandResult;
  /** Applies a command for any player. Used by the net layer inside a tick boundary. */
  apply(cmd: Command, player: PlayerId): CommandResult;
  /** Same checks as apply without changing anything. */
  validate(cmd: Command, player: PlayerId): CommandResult;
  /** Cheap order-independent hash of the state, for desync detection. */
  checksum(): number;
  on<K extends keyof SimEvents>(type: K, fn: (e: SimEvents[K]) => void): () => void;
  canBuild(def: MachineId, x: number, y: number, dir: Dir, ignoreUid?: number): CommandResult;
  costOf(def: MachineId): number;
  levelCost(uid: number): number;
  upgradeCost(id: string): number;
  isUnlocked(def: MachineId): boolean;
  machineAt(x: number, y: number): Machine | undefined;
  /** Lossless: load(save()) must continue bit-identically (rng, ids, belt positions). */
  save(): string;
  load(json: string): boolean;
  reset(): void;
}
export const SIM_DT = 1 / 20;
export const TOTAL_PEOPLE = 1_000_000;

// ---------- Rendering side ----------
export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  lang: 'de' | 'en'; quality: Quality; master: number; music: number; sfx: number;
  sensitivity: number; fov: number; invertY: boolean; reducedMotion: boolean;
}

/** Every visual module implements this; the app calls update once per frame. */
export interface View { update(dt: number, alpha: number): void; dispose(): void }

/** What the player looks at. */
export type Target =
  | { kind: 'machine'; uid: number; distance: number }
  | { kind: 'queue'; x: number; z: number; distance: number }
  | { kind: 'event'; distance: number }
  | { kind: 'finale'; distance: number }
  | { kind: 'player'; id: PlayerId; distance: number }
  | null;

export interface PlayerView extends View {
  readonly position: { x: number; y: number; z: number };
  readonly yaw: number;
  readonly target: Target;
  readonly mode: 'walk' | 'build' | 'demolish' | 'link';
  /** 0..1 position of the running stamp ring, null when not stamping. */
  readonly stampRing: { t: number; window: number } | null;
  readonly locked: boolean; // pointer lock active
  startBuild(def: MachineId): void;
  cancelMode(): void;
  setEnabled(on: boolean): void; // false while a menu is open
  teleport(x: number, z: number): void;
}

/** Fast, unreliable, never part of the sim. Sent about 15x per second. */
export interface Presence {
  x: number; y: number; z: number; yaw: number; pitch: number;
  moving: boolean; airborne: boolean; mode: PlayerView['mode']; emote: EmoteId | null;
}
export type EmoteId = 'wave' | 'cheer' | 'point' | 'facepalm' | 'dance';

export type NetStatus = 'offline' | 'connecting' | 'hosting' | 'joined' | 'reconnecting' | 'error';
export type NetError = 'roomNotFound' | 'roomFull' | 'versionMismatch' | 'unreachable' | 'hostLeft';
export interface NetSession {
  readonly status: NetStatus;
  readonly error: NetError | null;
  readonly room: string | null; // short join code, e.g. "A38-KLM"
  readonly pingMs: number;
  /** Same object for the whole app lifetime; swaps between local and lockstep internally. */
  readonly sim: Sim;
  readonly presence: ReadonlyMap<PlayerId, Presence>; // others only
  host(url: string, name: string, color: number): Promise<void>;
  join(url: string, room: string, name: string, color: number): Promise<void>;
  leave(): void;
  sendPresence(p: Presence): void;
  onChange(fn: () => void): () => void;
  /** Drives sim ticks: fixed step solo, host-ordered in multiplayer. Returns the interpolation alpha. */
  advance(dt: number): number;
}

/** Other players' avatars: body, floating hands, carried stack, name tag. */
export interface AvatarsView extends View {
  pick(origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): { id: PlayerId; distance: number } | null;
}

export interface MachinesView extends View {
  /** Machine uid hit by the ray, for targeting. */
  pick(origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): { uid: number; distance: number } | null;
  setHighlight(uid: number | null): void;
  setGhost(g: { def: MachineId; x: number; y: number; dir: Dir; valid: boolean } | null): void;
  /** Data URL thumbnail rendered from the real model, for the build menu. */
  icon(def: MachineId): string;
}

export interface CrowdView extends View {
  /** Nearest queue person in front of a ray, for throwing, shoving and targeting. */
  pickPerson(origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): { x: number; y: number; z: number; distance: number; id: number } | null;
  hitPerson(id: number, dir: { x: number; z: number }, style: 'served' | 'shoved'): void;
}

export interface WorldView extends View {
  groundHeight(x: number, z: number): number;
  /** Circle vs static scenery; returns corrected position. */
  collide(x: number, z: number, radius: number): { x: number; z: number };
}

/** UI → app requests that are not sim commands. */
export interface UiHost {
  startBuild(def: MachineId): void;
  setMenuOpen(open: boolean): void;
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  save(): void; wipe(): void; exportSave(): string; importSave(s: string): boolean;
  icon(def: MachineId): string;
  player: PlayerView;
  net: NetSession;
}
export interface AudioApi {
  unlock(): void;
  setSettings(s: Settings): void;
  update(dt: number, listener: { x: number; y: number; z: number; yaw: number }): void;
  play(id: SfxId, at?: { x: number; y: number; z: number }): void;
}
export type SfxId =
  | 'uiHover' | 'uiClick' | 'uiOpen' | 'uiClose' | 'buy' | 'deny'
  | 'grab' | 'put' | 'throw' | 'step' | 'jump' | 'land' | 'shove'
  | 'stampOk' | 'stampPerfect' | 'stampMiss' | 'build' | 'demolish' | 'levelUp'
  | 'served' | 'golden' | 'cannon' | 'tube' | 'chapter' | 'achievement' | 'eventStart' | 'eventWin' | 'gong' | 'confetti' | 'meow';
