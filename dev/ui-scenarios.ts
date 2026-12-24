/** Every screen by URL hash. Each area adds its own file ui-scenarios-<area>.ts exporting `scenes`. */
import type { UiHandle } from '@/ui';
import type { fakeHost, FakeSim } from './ui-fake';
export interface Stage { sim: FakeSim; host: ReturnType<typeof fakeHost>; ui: UiHandle }
export type Scenes = Record<string, (s: Stage) => void>;
const open = (id: Parameters<UiHandle['open']>[0]) => ({ ui }: Stage) => ui.open(id);
const areas = import.meta.glob<{ scenes: Scenes }>('./ui-scenarios-*.ts', { eager: true });
export const SCENARIOS: Scenes = Object.assign(
  Object.fromEntries((['title', 'pause', 'settings', 'coop', 'build', 'research', 'permits', 'journal', 'credits'] as const).map((id) => [id, open(id)])),
  { hud: open('none') }, ...Object.values(areas).map((a) => a.scenes),
);
