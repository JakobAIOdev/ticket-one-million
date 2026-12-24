/** The UI's own texts, split by area under ./text. English ships; another language is one more dictionary set. */
import { register } from '@/shared/i18n';
import * as kit from './text/kit';
import * as hud from './text/hud';
import * as menus from './text/menus';
import * as screens from './text/screens';
export const UI_TEXT = { ...kit.en, ...hud.en, ...menus.en, ...screens.en };
export function registerUiText(): void { register('en', UI_TEXT); }
