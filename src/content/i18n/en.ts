import type { Dict } from '@/shared/i18n';
import { barks } from './en/barks';
import { labels } from './en/labels';
import { machines } from './en/machines';
import { achievements, permits, upgrades } from './en/progress';
import { chapters, events, finale, objectives, ranks } from './en/story';
export const en: Dict = {
  ...machines, ...upgrades, ...permits, ...achievements,
  ...events, ...objectives, ...chapters, ...finale, ...ranks, ...barks, ...labels,
};
