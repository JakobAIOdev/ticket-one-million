import { t } from '@/shared/i18n';
import { cx } from '../kit/kit';
import type { Pose } from './logic';

const INK = '#2b2a33';
function Cap() {
  return <g><path d="M-46 0c-6-30 8-46 46-46s52 16 46 46z" fill="#2f5488" /><path d="M-47 -2c14-8 80-8 94 0v12c-20-7-74-7-94 0z" fill="#1f3758" /><path d="M-44 9c22-8 66-8 88 0 4 12-14 14-44 14s-48-2-44-14z" fill={INK} /><circle cy="-22" r="9" fill="#d9a63a" /><path d="M-4-22l3 3.500 5-6" fill="none" stroke-width="2.400" /></g>;
}
/** Counter 1 with its clerk, drawn like the icon set: round ink line, flat office colours, hands that float. */
export function Booth({ pose, class: c }: { pose: Pose; class?: string }) {
  return <svg class={cx('s-booth', `p-${pose}`, c)} viewBox="0 0 360 330" role="img" aria-label={t(pose === 'empty' ? 'ui.scr.fin.label' : 'ui.scr.fin.clerk')} stroke={INK} stroke-width="3.200" stroke-linejoin="round" stroke-linecap="round">
    <rect x="0" y="0" width="360" height="330" fill="#cfd8b4" stroke="none" /><path d="M0 178h360v90H0z" fill="#b9c69a" stroke="none" /><path d="M0 178h360" stroke-width="2.400" />
    {/* window with the last of the afternoon */}
    <g><path d="M258 34h76v98h-76z" fill="#f3e2bd" /><path d="M258 100c20-10 50-10 76 0v32h-76z" fill="#d9c08c" stroke="none" /><circle cx="312" cy="66" r="11" fill="#eebb48" stroke-width="2.400" /><path d="M296 34v98M258 82h76" stroke-width="2.600" /><path d="M258 34h76v98h-76z" fill="none" /><path d="M250 134h92v9h-92z" fill="#c9714a" /></g>
    {/* shelf: kettle, plant, folders */}
    <g><path d="M16 124h92v8H16z" fill="#9a6236" /><path d="M26 124V84h12v40zM38 124V78h13v46z" fill="#7fa3cc" stroke-width="2.600" /><path d="M51 124V88h10v36z" fill="#d8574a" stroke-width="2.600" />
      <path d="M74 124c-7-24-2-30 11-30s18 6 11 30z" fill="#eebb48" stroke-width="2.600" /><path d="M96 104l9-7M76 96c0-16 18-16 18 0" fill="none" stroke-width="2.600" /></g>
    <g><path d="M36 166c-8-14-20-10-22-4 8 6 14 6 22 4zM36 166c4-16 18-16 22-10-6 10-14 12-22 10zM36 172c-2-20 0-24 4-30" fill="#8fa876" stroke-width="2.600" /><path d="M22 172h30l-5 28H27z" fill="#d98a66" stroke-width="2.600" /><path d="M10 200h54v7H10z" fill="#9a6236" stroke-width="2.600" /></g>
    <g class="chair"><path d="M118 142a18 18 0 0 1 18-18h88a18 18 0 0 1 18 18v130H118z" fill="#c9714a" /><path d="M134 146h92v60h-92z" fill="#d98a66" stroke-width="2.400" /><path d="M150 176h.1M180 176h.1M210 176h.1" stroke-width="6" /></g>
    <g class="fig">
      <g class="breath">
        <path d="M126 142a54 54 0 0 1 108 0v230H126z" fill="#f2c9a0" />
        <path d="M126 214c30 14 78 14 108 0v160H126z" fill="#2f5488" /><path d="M150 221l30 26 30-26-8 34-22-8-22 8z" fill="#fbf5e4" stroke-width="2.600" /><path d="M174 246h12l6 40-12 12-12-12z" fill="#d8574a" stroke-width="2.600" />
        <path d="M126 150c-16-2-18-26-4-32 0-16 14-26 24-24-8 16-12 34-12 52zM234 150c16-2 18-26 4-32 0-16-14-26-24-24 8 16 12 34 12 52z" fill="#d6d3cb" />
        <path class="top" d="M140 100c10-22 70-22 80 0-24-8-56-8-80 0z" fill="#d6d3cb" />
        <g class="eyes"><ellipse cx="160" cy="142" rx="17" ry="19" fill="#fffdf5" /><ellipse cx="200" cy="142" rx="17" ry="19" fill="#fffdf5" /><g class="pupils"><circle cx="163" cy="145" r="6.500" fill={INK} stroke="none" /><circle cx="197" cy="145" r="6.500" fill={INK} stroke="none" /></g></g>
        <path d="M143 142c-8-2-10-3-14-3M217 142c8-2 10-3 14-3M177 142h6" fill="none" stroke-width="2.400" />
        <path class="brows" d="M148 116c6-5 14-5 20-1M192 115c6-4 14-4 20 1" fill="none" />
        <g stroke="none" fill="#d98a66" opacity=".55"><circle cx="146" cy="172" r="8" /><circle cx="214" cy="172" r="8" /></g>
        <path class="mouth" d="M168 180c7 7 17 7 24 0" fill="none" />
        <g class="cap-on" transform="translate(180 97) scale(1.180)"><Cap /></g>
      </g>
      <g class="hand hl"><ellipse cx="112" cy="258" rx="16" ry="14" fill="#f2c9a0" /><path d="M106 252c4-3 9-3 12 0" fill="none" stroke-width="2.400" /></g>
      <g class="hand hr"><path class="tool" d="M240 252c4-9-6-14-6-24a14 14 0 0 1 28 0c0 10-10 15-6 24zM226 252h44v12h-44z" fill="#d98a66" /><ellipse cx="248" cy="256" rx="16" ry="14" fill="#f2c9a0" /><path d="M242 250c4-3 9-3 12 0" fill="none" stroke-width="2.400" /></g>
    </g>
    {/* the desk between you */}
    <g><path d="M-6 266h372v70H-6z" fill="#9a6236" /><path d="M-6 266h372v13H-6z" fill="#c08a55" /><g class="paper"><path d="M150 262l66-3 8 14-82 2z" fill="#f5c02c" stroke-width="2.600" /><path d="M160 267l40-2" stroke-width="2.200" /></g>
      <path d="M44 266c0-22 34-22 34 0z" fill="#eebb48" /><path d="M61 248v-5M40 267h42" /><g><path d="M118 291h124v28H118z" fill="#d9a63a" /><text x="180" y="311" text-anchor="middle" stroke="none" fill={INK} style={{ font: '700 17px var(--type)' }}>{t('ui.scr.fin.label')}</text></g></g>
    <g class="cap-off"><Cap /></g>
  </svg>;
}
