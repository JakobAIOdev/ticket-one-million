import { h, render } from 'preact';
import { ICON_IDS, Icon } from '@/ui/icons';
import { Bar, Btn, Card, Check, Field, Key, Price, Segmented, Slider, Stamp, Tape } from '@/ui/kit/kit';
import type { Scenes } from './ui-scenarios';
/** Sheet of all parts and icons, for judging the set as a whole. */
export const scenes: Scenes = {
  kit: ({ ui }) => {
    ui.open('none');
    const no = () => {};
    const el = document.createElement('div'); el.className = 'wn'; el.style.cssText = 'padding:2rem;display:grid;grid-template-columns:1fr 26rem;gap:1.5rem;align-items:start;background:#e8cf9a'; document.body.append(el);
    render([
      h(Card, { title: 'Icons', clip: 1.5 }, h('div', { style: 'display:grid;grid-template-columns:repeat(14,1fr);gap:.7rem .2rem;padding:1rem' }, ICON_IDS.map((id) => h('div', { style: 'text-align:center;font-size:.6rem' }, h(Icon, { id, class: 'big' }), h('div', null, id))))),
      h('div', { style: 'display:grid;gap:1.2rem;justify-items:start' }, h(Tape, null, 'Stamp automaton'), h(Tape, { color: '#94482a' }, 'Chapter 3'), h(Stamp, { size: 2 }, 'Approved'), h(Stamp, { tone: 'blue', size: 1.4, tilt: 5 }, 'Received'),
        h('div', { style: 'display:flex;gap:.7rem;flex-wrap:wrap' }, h(Btn, null, 'Plain'), h(Btn, { tone: 'blue' }, 'Blue'), h(Btn, { tone: 'brass' }, h(Price, { value: 18700 })), h(Btn, { tone: 'red' }, 'Red'), h(Btn, { off: true }, 'Off'), h(Btn, { size: 'sm' }, 'Small ', h(Key, null, 'E')), h(Btn, { size: 'lg', tone: 'blue' }, 'Large')),
        h(Card, { ruled: true, clip: -2, title: 'Index card', class: 'w', style: { width: '22rem' } }, h('p', { style: { padding: '.6rem .8rem 3rem', lineHeight: '1.5rem' } }, 'Ruled like the real thing, with a red head line.')),
        h('div', { style: 'width:22rem;display:grid;gap:.8rem' }, h(Bar, { value: 0.6 }), h(Slider, { value: 60, min: 0, max: 100, step: 1, onInput: no, label: 'x' }), h(Segmented, { value: 'b', options: [{ id: 'a', label: 'Low' }, { id: 'b', label: 'Medium' }], onPick: no, label: 'q' }), h(Check, { on: true, onToggle: no, label: 'c' }), h(Field, { label: 'Name' }, h('input', { class: 'k-input', placeholder: 'Clerk' })))),
    ], el);
    const st = document.createElement('style'); st.textContent = '.big{width:2.5rem;height:2.5rem}'; document.head.append(st);
  },
};
