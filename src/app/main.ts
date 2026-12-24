import * as THREE from 'three';
import '@/content/i18n';
import { createAudio } from '@/audio';
import { createCrowd } from '@/crowd';
import { createMachines } from '@/machines';
import { createNet } from '@/net';
import { createAvatars } from '@/net/avatars';
import { createPlayer } from '@/player';
import { createSim } from '@/sim';
import { mountUi } from '@/ui';
import { notifySaved } from '@/ui/hud';
import { screen } from '@/ui/store';
import { configureRenderer, createComposer, createWorld } from '@/world';
import type { RenderCtx } from '@/shared/render';
import { SPAWN, type UiHost } from '@/shared/types';
import { createSaver } from './saver';
import { cleanSettings, keepBroken, readSave, readSettings, writeSave, writeSettings } from './storage';

const AUTOSAVE_S = 15;

function start(): void {
  let settings = readSettings();
  const canvas = document.getElementById('game') as HTMLCanvasElement, uiRoot = document.getElementById('ui')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  configureRenderer(renderer, settings.quality);
  const ctx: RenderCtx = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(settings.fov, 1, 0.05, 2000), renderer,
    quality: settings.quality, sunDir: new THREE.Vector3(-0.62, 0.52, 0.58).normalize(),
  };

  // Simulation. Everybody gets net.sim, never the local one.
  const local = createSim((Math.random() * 2 ** 31) | 0);
  const saved = readSave();
  if (saved && !local.load(saved)) { keepBroken(saved); local.reset(); }
  const net = createNet(local), sim = net.sim;

  // Views. The world comes first because it sets up light and haze for all materials.
  const world = createWorld(ctx, sim), composer = createComposer(ctx), audio = createAudio(sim);
  const crowd = createCrowd(ctx, sim, world), machines = createMachines(ctx, sim), avatars = createAvatars(ctx, net, world);
  const player = createPlayer(ctx, sim, world, machines, crowd, avatars, audio, canvas);

  const saver = createSaver({ net, read: readSave, write: writeSave, saved: notifySaved }, saved);
  const applySettings = (): void => {
    renderer.setPixelRatio(1); configureRenderer(renderer, settings.quality);
    composer.setQuality(settings.quality); player.setSettings(settings); audio.setSettings(settings); resize();
  };
  const resize = (): void => {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    renderer.setSize(w, h, false); composer.setSize(w, h);
    ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix();
  };

  /** Until the title screen is left for the first time the camera drifts over the plaza. */
  let playing = false;
  const host: UiHost = {
    settings, player, net,
    startBuild: (def) => player.startBuild(def),
    setMenuOpen(open) { if (!open) { playing = true; saver.play(); } player.setEnabled(!open); },
    updateSettings(patch) { settings = host.settings = cleanSettings(settings, patch); writeSettings(settings); applySettings(); },
    save: () => saver.save(), icon: (def) => machines.icon(def),
    wipe() { net.leave(); sim.reset(); player.teleport(SPAWN.x, SPAWN.z); saver.save(true); },
    exportSave: () => net.ownSave(),
    importSave(s) {
      if (net.status !== 'offline' || net.world !== 'own') return false;
      const before = sim.save();
      if (!sim.load(s)) { sim.load(before); return false; }
      saver.save(true); return true;
    },
  };
  const ui = mountUi(uiRoot, sim, host, audio);
  applySettings();
  addEventListener('resize', resize);
  addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock());
  addEventListener('pagehide', () => saver.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) saver.save(); else saver.shown(); });
  // A timer instead of the frame loop: a host in a background tab gets no frames but keeps working for the others.
  setInterval(() => { if (!document.hidden || net.status === 'hosting') saver.save(); }, AUTOSAVE_S * 1000);

  // Everybody starts at the same spot; newcomers step to the side instead of standing inside a colleague.
  let there = false;
  net.onChange(() => {
    if (net.world === 'own') { there = false; return; }
    // The host is gone for good: say so at once, since nothing done from here on is saved unless the player keeps it.
    if (there && net.status === 'offline' && net.error && screen.value !== 'title' && screen.value !== 'finale') ui.open('coop');
    if (net.status === 'offline') there = false;
    if (there || net.status !== 'joined') return;
    there = true;
    const taken = [...net.presence.values()], free = (x: number): boolean => taken.every((p) => Math.hypot(p.x - x, p.z - SPAWN.z) > 1.2);
    const seat = [...sim.state.players.values()].filter((p) => p.online).map((p) => p.id).sort().indexOf(sim.me);
    const spots = [1, -1, 2, -2, 3, -3, 4, -4].map((i) => SPAWN.x + i * 1.6);
    const order = spots.map((_, i) => spots[(i + Math.max(0, seat)) % spots.length]!);
    player.teleport(order.find(free) ?? SPAWN.x, SPAWN.z);
  });

  const ear = { x: 0, y: 0, z: 0, yaw: 0 };
  let last = performance.now(), title = 0;
  const frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    const alpha = net.advance(ui.paused && (net.status === 'offline' || net.status === 'error') ? 0 : dt); // alone, title and pause stop the clock
    player.update(dt, alpha);
    if (!playing) {
      title += settings.reducedMotion ? 0 : dt;
      const a = Math.sin(title * 0.05) * 0.5;
      ctx.camera.position.set(Math.sin(a) * 62, 13 + Math.sin(title * 0.08) * 2, 12 + Math.cos(a) * 46); ctx.camera.lookAt(0, 27, -120);
    }
    for (const c of ctx.camera.children) c.visible = playing; // no hands on the title screen
    world.update(dt, alpha); crowd.update(dt, alpha); machines.update(dt, alpha); avatars.update(dt, alpha);
    net.sendPresence(player.presence());
    ear.x = player.position.x; ear.y = player.position.y; ear.z = player.position.z; ear.yaw = player.yaw;
    audio.update(dt, ear); ui.update(dt); composer.render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Test hook: only in dev builds or with ?debug, for the automated playthrough.
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
    Object.assign(window, { __game: { sim, net, player, host, ui, ctx, machines, crowd, stop() { saver.stop(); } } });
  }
}

if (matchMedia('(hover: none) and (pointer: coarse)').matches) {
  const n = document.createElement('p');
  n.textContent = 'Ticket 1,000,000 needs a computer with mouse and keyboard. Please come back at a desk.';
  n.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:10;margin:0;padding:14px 18px;font:600 16px/1.4 system-ui;color:#2b2a33;background:#f5c02c;border-radius:8px;text-align:center;pointer-events:none';
  document.body.append(n);
}
try { start(); } catch (e) {
  console.error(e);
  const p = document.createElement('p');
  p.textContent = 'The Office of Everything is closed: this browser could not start 3D graphics (WebGL 2). Please try a current browser with hardware acceleration switched on.';
  p.style.cssText = 'position:fixed;inset:0;margin:auto;height:fit-content;max-width:32em;padding:2em;font:18px/1.5 system-ui;color:#2b2a33;background:#fbf5e4;border-radius:8px';
  document.body.append(p);
}
