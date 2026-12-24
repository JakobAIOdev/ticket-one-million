/**
 * One hand-drawn icon set: 24 grid, round ink line, flat office-colour fills.
 * Fill classes: p paper, a brass, b blue, r red, g sage, t terracotta, k solid ink.
 * Line classes: w heavy, m medium, f fine, l light (on a coloured fill).
 * Content ids resolve by name, then ALIAS, then keyword, then to a blank form, so nothing is ever empty.
 */
import { memo } from 'preact/compat';

const G: Record<string, string> = {
  // --- goods ---
  'item-paper': '<path class="p" d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/>',
  'item-form': '<path class="p" d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 11h8M8 14h8M8 17h5"/>',
  'item-stamped': '<path class="p" d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 9h5"/><circle class="r" cx="12.500" cy="15" r="3.600"/><path class="l" d="m11 15 1.200 1.200 2-2.300"/>',
  coin: '<circle class="a" cx="12" cy="12" r="9"/><circle class="f" cx="12" cy="12" r="6"/><path d="M14.400 9.700a3.200 3.200 0 1 0 .1 4.500V12h-2.200"/>',
  permit: '<path class="b" d="M4 4h16v13H4z"/><path class="p" d="M7 7h10v5H7z"/><path class="a" d="m10.400 18-1 4.200 2.600-1.300 2.600 1.300-1-4.200"/><circle class="a" cx="12" cy="16.500" r="3"/>',
  // --- people and gauges ---
  person: '<path class="t" d="M6 21v-5a6 6 0 0 1 12 0v5z"/><circle class="p" cx="12" cy="7" r="4"/>',
  people: '<path class="b" d="M13 20v-4a4.500 4.500 0 0 1 9 0v4z"/><circle class="p" cx="17.300" cy="8.200" r="3"/><path class="t" d="M2 21v-4.500a5.200 5.200 0 0 1 10.400 0V21z"/><circle class="p" cx="7.200" cy="7.500" r="3.600"/>',
  flow: '<circle class="p" cx="6" cy="7" r="2.800"/><path class="t" d="M2 20v-4a4 4 0 0 1 8 0v4z"/><path class="m" d="M13 13h8m-3.500-3.500L21 13l-3.500 3.500"/>',
  power: '<path class="a" d="M13.500 2 5 13.500h5.500L9.500 22 19 10h-6z"/>',
  mood: '<circle class="a" cx="12" cy="12" r="9"/><path d="M8 14c1.800 3 6.200 3 8 0"/><path class="w" d="M9 9.200v.4M15 9.200v.4"/>',
  'mood-mid': '<circle class="a" cx="12" cy="12" r="9"/><path d="M8.500 15.500h7"/><path class="w" d="M9 9.200v.4M15 9.200v.4"/>',
  'mood-low': '<circle class="b" cx="12" cy="12" r="9"/><path d="M8 16.500c1.800-3 6.200-3 8 0"/><path class="w" d="M9 9.200v.4M15 9.200v.4"/>',
  // --- status ---
  tick: '<path class="w" d="m5 13 4.500 4.500L19.500 6.500"/>',
  cross: '<path class="w" d="m6 6 12 12M18 6 6 18"/>',
  lock: '<path d="M8 11V7.500a4 4 0 0 1 8 0V11"/><rect class="a" x="5" y="10.500" width="14" height="10.500" rx="2"/><path class="m" d="M12 14.500v2.500"/>',
  warn: '<path class="a" d="M12 3 2.500 20h19z"/><path class="m" d="M12 9.500v5M12 17.400v.1"/>',
  jam: '<path class="p" d="M4 13 8 5l3.500 4L15 4l2 5 4 1-3 4 1 6H6l1-4z"/><path d="m9 13 3 2 3-3"/>',
  info: '<circle class="b" cx="12" cy="12" r="9"/><path class="w" d="M12 11v5.500M12 7.400v.1"/>',
  plus: '<path class="w" d="M12 5v14M5 12h14"/>', minus: '<path class="w" d="M5 12h14"/>',
  arrow: '<path class="m" d="M4 12h15m-5.500-5.500L19 12l-5.500 5.500"/>',
  up: '<path class="m" d="M12 20V5m-5.500 5.500L12 5l5.500 5.500"/>',
  pointer: '<path class="r" d="M12 2.500 20 20l-8-4-8 4z"/>',
  search: '<circle class="p" cx="10.500" cy="10.500" r="6.500"/><path class="w" d="m15.500 15.500 5.500 5.500"/>',
  clock: '<circle class="p" cx="12" cy="12" r="9"/><path d="M12 6.500V12l3.500 2.500"/>',
  // --- desk things ---
  stamp: '<path class="t" d="M9.500 14c1-3-1.500-4.500-1.500-7.300a4 4 0 0 1 8 0c0 2.800-2.500 4.300-1.500 7.300z"/><rect class="a" x="4.500" y="14" width="15" height="3.600" rx="1"/><path class="r" d="M6 17.600h12V20.500H6z"/>',
  printer: '<path class="p" d="M7 9V3h10v6"/><rect class="b" x="3" y="9" width="18" height="8" rx="1.600"/><path class="p" d="M7 14h10v7H7z"/><path d="M9.500 17.500h5"/>',
  paper: '<path class="p" d="M8 2.500h12v15H8z"/><path class="p" d="M4 6.500h12v15H4z"/>',
  layers: '<path class="g" d="m12 13 9 4.500-9 4-9-4z"/><path class="a" d="m12 8.500 9 4-9 4.500-9-4.500z"/><path class="p" d="m12 3 9 4.500-9 4.500-9-4.500z"/>',
  bind: '<path class="p" d="M7 3h13v18H7z"/><path d="M11 8h6M11 11.500h6"/><path class="m" d="M4 6h5M4 10h5M4 14h5M4 18h5"/>',
  seal: '<path class="r" d="m8.500 14-2 8 5.500-2.500 5.500 2.500-2-8"/><circle class="a" cx="12" cy="9.500" r="7"/><circle class="f" cx="12" cy="9.500" r="4.200"/><path d="m10.200 9.500 1.300 1.400 2.300-2.700"/>',
  copy: '<path class="b" d="M8 3h12v14H8z"/><path class="p" d="M4 7h12v14H4z"/><path d="M7 11h6M7 14h6M7 17h4"/>',
  clipboard: '<rect class="t" x="4" y="4" width="16" height="18" rx="2"/><path class="p" d="M7 7h10v12H7z"/><path class="a" d="M9 2.500h6V7H9z"/><path d="M9.500 11h5M9.500 14.500h5"/>',
  cabinet: '<rect class="g" x="4" y="2.500" width="16" height="19" rx="1.500"/><path d="M4 9h16M4 15.300h16M10 5.800h4M10 12.200h4M10 18.500h4"/>',
  hammer: '<path class="a" d="m13 9-9 9.300a2 2 0 0 0 2.800 2.800L16 12z"/><path class="b" d="m9 5.500 5-3 7.500 7.500-3 4-3.500-3-2.500.500-2.800-2.800.300-2.200z"/>',
  book: '<path class="b" d="M4 4.500A2.500 2.500 0 0 1 6.500 2H20v20H6.500A2.500 2.500 0 0 1 4 19.500z"/><path class="p" d="M8.500 6h8v5h-8z"/><path d="M4 19.500A2.500 2.500 0 0 1 6.500 17H20"/>',
  chart: '<path class="p" d="M3 3h18v18H3z"/><path class="t" d="M6 13h3v5H6z"/><path class="a" d="M10.500 9h3v9h-3z"/><path class="g" d="M15 6h3v12h-3z"/>',
  trophy: '<path d="M7 5H3.500c0 4 1.500 6 4.500 6.500M17 5h3.500c0 4-1.500 6-4.500 6.500"/><path class="a" d="M7 3h10v6.500a5 5 0 0 1-10 0z"/><path d="M12 14.500V18"/><path class="t" d="M7.500 18h9v3.500h-9z"/>',
  gear: '<path class="a" d="M10 2.500h4l.6 2.900 1.700.9 2.800-1 2 3.400-2.200 1.900v1.900l2.200 1.900-2 3.400-2.800-1-1.700.9-.6 2.900h-4l-.6-2.900-1.700-.9-2.800 1-2-3.400 2.200-1.900v-1.900L2.900 8.700l2-3.400 2.800 1 1.700-.9z"/><circle class="p" cx="12" cy="11.600" r="3.200"/>',
  play: '<path class="g" d="M7 3.500v17L20.500 12z"/>',
  sound: '<path class="b" d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9c1.500 1.800 1.500 4.200 0 6M18.700 6.500c3 3.200 3 7.800 0 11"/>',
  eye: '<path class="p" d="M2 12c4.500-8 15.500-8 20 0-4.500 8-15.500 8-20 0z"/><circle class="b" cx="12" cy="12" r="3.500"/>',
  mouse: '<rect class="p" x="6" y="2.500" width="12" height="19" rx="6"/><path d="M6 10h12M12 2.500V10"/>',
  mouseL: '<rect class="p" x="6" y="2.500" width="12" height="19" rx="6"/><path class="a" d="M12 2.500a6 6 0 0 0-6 6V10h6z"/><path d="M12 10h6"/>',
  mouseR: '<rect class="p" x="6" y="2.500" width="12" height="19" rx="6"/><path class="a" d="M12 2.500a6 6 0 0 1 6 6V10h-6z"/><path d="M6 10h6"/>',
  disk: '<path class="b" d="M3 3h15l3 3v15H3z"/><path class="p" d="M7 13h10v8H7zM8 3h8v5H8z"/>',
  bin: '<path class="g" d="M5 7h14l-1.500 14.500h-11z"/><path d="M3.500 7h17M9.500 7V3.500h5V7M10 11l.4 6.500M14 11l-.4 6.500"/>',
  plug: '<path class="b" d="M6 9h12v3a6 6 0 0 1-12 0z"/><path d="M9 9V3M15 9V3M12 18v4"/>',
  ticket: '<path class="p" d="M3 7h18v3.500a1.700 1.700 0 0 0 0 3.400V17H3v-3.100a1.700 1.700 0 0 0 0-3.400z"/><path d="M8 7v1.500M8 11v2M8 15.500V17M12 10.500h5M12 13.500h3.500"/>',
  cap: '<path class="b" d="M4 13c0-6 3-9 8-9s8 3 8 9z"/><path class="k" d="M3.500 13c5-1.500 12-1.500 17 0l1 4c-6-3-13-3-19 0z"/><circle class="a" cx="12" cy="8.800" r="1.900"/>',
  hat: '<path class="t" d="M7 15V7.500C7 5 17 5 17 7.500V15z"/><path class="b" d="M7 11.500h10V15H7z"/><path class="t" d="M2.500 15.500c5 2.500 14 2.500 19 0-1 5-18 5-19 0z"/>',
  // --- hands and play ---
  hand: '<path class="p" d="M7 13V6.500a1.500 1.500 0 0 1 3 0v-2a1.500 1.500 0 0 1 3 0v1a1.500 1.500 0 0 1 3 0v3a1.500 1.500 0 0 1 3 0V15a6.500 6.500 0 0 1-12 3.500l-3-5c-.8-1.500 1-2.600 2-1.500z"/><path d="M10 6.500V11M13 5.500V11M16 8.500V12"/>',
  carry: '<path class="p" d="M6 10h12v3H6zM6 6.500h12V10H6zM6 3h12v3.500H6z"/><path class="t" d="M3 13h18l-2 4.500H5z"/><path d="M8 17.500V21M16 17.500V21"/>',
  shoe: '<path class="t" d="M3 6h7l2.500 5 6 2c2 .6 2.500 2 2.500 4H3z"/><path class="p" d="M3 17h18v3H3z"/><path d="m11 11.500 2-1.500M13.500 12.800l1.700-1.600"/>',
  jump: '<path class="t" d="M4 17.500c4-3 12-3 16 0v3H4z"/><path class="m" d="M12 13V3M7.500 7.500 12 3l4.500 4.500"/>',
  throw: '<path class="p" d="m11.500 3 9 3.500-3.500 9-9-3.500z"/><path d="M3 20c.5-3.500 2-5.500 4.500-7M8 21c.3-2 1-3.300 2.300-4.300M14 8l3 1.200"/>',
  target: '<circle class="p" cx="12" cy="12" r="9"/><circle class="r" cx="12" cy="12" r="5.300"/><circle class="p" cx="12" cy="12" r="1.800"/>',
  speed: '<path class="p" d="M3 18a9.500 9.500 0 1 1 18 0z"/><path class="m" d="m12 15 4-6M6 14.500h.1M8 9.500h.1M18 14.500h.1"/>',
  star: '<path class="a" d="m12 2.500 2.900 6.100 6.600.8-4.900 4.600 1.300 6.600-5.900-3.300-5.900 3.300 1.300-6.600L2.500 9.400l6.600-.8z"/>',
  gift: '<path class="r" d="M4 11h16v10H4z"/><path class="p" d="M3 7h18v4H3zM10.500 7h3v14h-3z"/><path d="M12 7C8 7 6.500 2.500 9 2.500S12 7 12 7s.5-4.500 3-4.500S16 7 12 7z"/>',
  // --- machines and places ---
  tree: '<path class="t" d="M10.500 14h3v7.500h-3z"/><path class="g" d="M12 2.500c4 0 5 3 4.500 4.500 3 .5 4 7-.5 8H8c-4.500-1-3.500-7.500-.5-8C7 5.500 8 2.500 12 2.500z"/>',
  belt: '<rect class="b" x="2" y="13" width="20" height="6.500" rx="3.200"/><path class="w" d="M5.500 16.200h.1M12 16.200h.1M18.500 16.200h.1"/><path class="p" d="M8 4.500h8V13H8z"/>',
  split: '<path class="m" d="M12 21v-7L5 6m7 8 7-8M5 11V6h5M19 11V6h-5"/>',
  tube: '<path class="b" d="M3 21v-9a8 8 0 0 1 16 0v9h-5v-9a3 3 0 0 0-6 0v9z"/><path class="a" d="M2 17h7v2.500H2zM13 17h7v2.500h-7z"/>',
  cannon: '<path class="b" d="m3 12 12-8 4 6.500L7.500 18z"/><path class="m" d="m17 3 4 7"/><circle class="t" cx="8" cy="17.500" r="4"/>',
  box: '<path class="a" d="M3 8.500h18V21H3z"/><path class="p" d="M5 3.500h14l2 5H3z"/><path d="M9.500 13h5"/>',
  counter: '<path class="p" d="M5 3h14v9H5z"/><path class="b" d="M4 15h16v6.500H4z"/><path class="t" d="M2.500 12h19v3h-19z"/><circle class="a" cx="12" cy="7.500" r="1.800"/>',
  car: '<path class="r" d="M3 17v-4.500l2-1L7.500 6h9l2.500 5.500 2 1V17z"/><path class="p" d="M8.500 8h7l1.300 3.500H7.200z"/><circle class="p" cx="7.500" cy="17.500" r="2.300"/><circle class="p" cx="16.500" cy="17.500" r="2.300"/>',
  rope: '<path class="r" d="M7 8c2 5 8 5 10 0v3c-2 5-8 5-10 0z"/><path class="a" d="M4 5h3v16H4zM17 5h3v16h-3z"/><path d="M2.500 21h6M15.500 21h6"/>',
  slide: '<path d="M4 21V4M8 21V6M4 9h4M4 13h4M4 17h4"/><path class="b" d="M8 4c6 0 4 13 13 13v4C9 21 12 8 8 8z"/>',
  wheel: '<circle class="p" cx="12" cy="11" r="8.500"/><path d="M12 2.500v17M3.500 11h17M6 5l12 12M18 5 6 17"/><path class="t" d="m12 11-6 11h12z"/>',
  wind: '<path class="p" d="M10 12h4l2 10H8z"/><path class="t" d="M12 11 5.500 3 3 6zM12 11l9.500-3.500L19 4zM12 11l3 9 3.500-2zM12 11l-9.500 1.500 1 3.500z"/><circle class="a" cx="12" cy="11" r="1.800"/>',
  fire: '<path class="t" d="M12 2c1 4 6.500 6 6.500 12a6.500 6.500 0 0 1-13 0c0-3 1.500-4.500 2.500-6 .5 1.500 1 2 2 2.500C10 7 10.500 4.500 12 2z"/><path class="a" d="M12 12c.5 2 3 2.800 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z"/>',
  coffee: '<path class="p" d="M4 9h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.500a2.700 2.700 0 0 1 0 5.500H17M8 6c-1-1.500 1-2 0-3.500M12.500 6c-1-1.500 1-2 0-3.500M4 12.500h13"/>',
  plant: '<path class="g" d="M12 14C5 14 4 9 4.500 5.500 9 6 12 9 12 14zM12 12c0-5 3-8.500 7.500-9 .5 5-2 9-7.500 9z"/><path class="t" d="M7 15h10l-1.500 6.500h-7z"/>',
  cat: '<path class="a" d="M4.500 10 5 3l4.500 3h5L19 3l.5 7c1 7-3.500 11-7.500 11S3.500 17 4.500 10z"/><path class="w" d="M9 11.500v.6M15 11.500v.6"/><path d="m10.500 15.500 1.500 1 1.500-1M1.500 13l3 .8M22.500 13l-3 .8"/>',
  music: '<path class="m" d="M9 17V5l11-2.500V15"/><ellipse class="b" cx="6" cy="17.500" rx="3.200" ry="2.700"/><ellipse class="b" cx="17" cy="15.500" rx="3.200" ry="2.700"/>',
  horn: '<path class="a" d="M3 10h9l8-6v15l-8-6H3z"/><path d="M6 13v4.500h5V13"/>',
  confetti: '<path class="b" d="M3 21 8 9l7 7z"/><path class="r" d="M13 3h2.500v2.500H13z"/><path class="a" d="M18.500 7H21v2.500h-2.500z"/><path class="g" d="M17 14h2.500v2.500H17z"/><path d="M12.500 11.500c2-1.500 3-2.500 4-5M8 6.500V4M20 12.500h1.500"/>',
  bird: '<path class="b" d="M3 13c3 0 4-1 5.500-4C10 5.500 12 4 14.500 4 16.800 4 18 5.500 18 7l3 1.500-3 1.500c0 6-4 9-8.500 9-2 0-3-.5-3-.5L3 20l1-3.500z"/><path class="w" d="M14.700 7.500v.1"/><path d="M11 19v3M14 18v4M8 14c2 1 4 .5 5.500-1.500"/>',
  castle: '<path class="r" d="M12 7V2l4 1.500L12 5"/><path class="t" d="M3 21V7h3v2.500h2.500V7h7v2.500H18V7h3v14z"/><path class="p" d="M9.500 21v-4a2.500 2.500 0 0 1 5 0v4z"/>',
  gong: '<path d="M3 21V3h18v18M9 3v3.500M15 3v3.500"/><circle class="a" cx="12" cy="12.500" r="6"/><circle class="f" cx="12" cy="12.500" r="2.500"/>',
  intern: '<path class="g" d="M5 21v-4a7 7 0 0 1 14 0v4z"/><circle class="p" cx="12" cy="7" r="4.200"/><path class="b" d="M11 12h2l1 6-2 2-2-2z"/>',
  bus: '<rect class="a" x="2.500" y="5" width="19" height="12.500" rx="2"/><path class="p" d="M5 8h3.500v4H5zM10.200 8h3.500v4h-3.500zM15.400 8H19v4h-3.600z"/><circle class="p" cx="7" cy="18" r="2.200"/><circle class="p" cx="17" cy="18" r="2.200"/>',
  sandwich: '<path class="a" d="M3 10c0-7 18-7 18 0zM3.500 15.500h17V18c0 2-17 2-17 0z"/><path class="g" d="M2.500 10h19v3h-19z"/><path class="r" d="M3.500 13h17v2.500h-17z"/>',
  balloon: '<path class="r" d="M12 2.500c4 0 6.500 3 6.500 6.500 0 4-3.500 7.500-6.500 7.500S5.500 13 5.500 9c0-3.500 2.500-6.500 6.500-6.500z"/><path d="M12 16.500c-1.500 2 1.500 3 0 5.500M10.500 16.500h3"/>',
  jumper: '<circle class="p" cx="10" cy="5.500" r="3"/><path class="r" d="m6 11 7-1.500 3.500 4.500-3 1.500L15.500 21H12l-2.500-5L6 21H3z"/><path d="M17 7h4.500M18.500 11h3M19 15h2.500"/>',
  key: '<circle class="a" cx="7.500" cy="8" r="5"/><circle class="p" cx="7.500" cy="8" r="1.600"/><path class="m" d="m11 11.500 9 9M16 16.500l2.500-2.500M18.500 19l2-2"/>',
  globe: '<circle class="b" cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18z"/>',
  // --- research, permits, achievements ---
  pocket: '<path class="b" d="M4 4h16v9a8 8 0 0 1-16 0z"/><path d="M4 8h16"/><path class="p" d="M8.500 8V2.500h6V8"/><path class="f" d="M6.500 11v2a5.500 5.500 0 0 0 11 0v-2"/>',
  plane: '<path class="p" d="M2.500 11 21.500 3l-6 17-4-6.500z"/><path d="m21.500 3-10 10.500V20l3-3.500"/>',
  spring: '<path class="m" d="M6 21h12M7 18l10-2.500L7 13l10-2.500L7 8"/><path class="t" d="M5 3h14v5H5z"/>',
  muscle: '<path class="t" d="M3 20c-1-6 1-12 4-16l5 1-1 3.500H8.500c-.3 2-.2 3 .2 4.500 2-3 7-3.500 10-.500 3.500 4-.5 8.500-5.700 8.500-4 0-7-1-10-1z"/><path d="M12.500 16c1-1.500 2.500-2 4-1.500"/>',
  metronome: '<path class="t" d="M8.500 2.500h7L19 21.500H5z"/><path class="p" d="M7 16h10l1 5.500H6z"/><path class="m" d="m12 16 6.500-10"/><circle class="a" cx="16" cy="9.800" r="1.700"/>',
  oil: '<path class="g" d="M4 11h9l2 10H2.500z"/><path d="M6 11V8h5v3M12 12l9-7M3.500 15c-2-1-2-3 .5-3"/><path class="a" d="M20.500 8.500c1.200 1.700 1.500 3 0 3.500-1.500-.5-1.200-1.800 0-3.500z"/>',
  tray: '<path class="p" d="M6 4h12v8H6z"/><path d="M9 7h6"/><path class="t" d="M2.500 11h5l1.500 3h6l1.500-3h5v9h-19z"/>',
  bulb: '<path class="a" d="M8.500 16c0-2.500-3-3.500-3-7.500a6.500 6.500 0 0 1 13 0c0 4-3 5-3 7.500z"/><path class="p" d="M8.500 16h7v3.500l-2 2h-3l-2-2z"/><path d="m10 9.500 2 2 2-2M12 11.500V16"/>',
  tag: '<path class="a" d="M3 3h9l9.500 9.500-9 9L3 12z"/><circle class="p" cx="7.500" cy="7.500" r="1.700"/><path d="m11 14.500 4-4M11 11h.1M15 14.500h.1"/>',
  recycle: '<path class="m" d="M5 10a7.500 7.500 0 0 1 13-2.500M19 14a7.500 7.500 0 0 1-13 2.500M18.500 3v5h-5M5.500 21v-5h5"/>',
  wrench: '<path class="b" d="M14.500 9.500 4 20a2.200 2.200 0 0 1-3-3L11.500 6.500A5.500 5.500 0 0 1 18.500 2L15 5.500l3.500 3.500L22 5.500a5.500 5.500 0 0 1-7.500 4z" transform="translate(.5 .5)"/>',
  family: '<path class="b" d="M2 20v-5a4 4 0 0 1 8 0v5z"/><circle class="p" cx="6" cy="6.500" r="3"/><path class="t" d="M14 20v-5a4 4 0 0 1 8 0v5z"/><circle class="p" cx="18" cy="6.500" r="3"/><path class="a" d="M9 21v-3a3 3 0 0 1 6 0v3z"/><circle class="p" cx="12" cy="12.500" r="2.300"/>',
  crowd: '<path class="g" d="M7.500 14v-3a4.500 4.500 0 0 1 9 0v3z"/><circle class="p" cx="12" cy="4.800" r="2.800"/><path class="b" d="M1.500 21v-4a4.500 4.500 0 0 1 9 0v4z"/><circle class="p" cx="6" cy="11" r="2.800"/><path class="t" d="M13.500 21v-4a4.500 4.500 0 0 1 9 0v4z"/><circle class="p" cx="18" cy="11" r="2.800"/>',
  laminate: '<path class="p" d="M4 3h13v17H4z"/><path d="M7 8h7M7 11.500h7M7 15h4"/><path class="b" d="M12 12h9v9h-9z" fill-opacity=".75"/><path class="l" d="m14 18 4-4M16.500 19l2.500-2.500"/>',
  dice: '<rect class="p" x="3.500" y="3.500" width="17" height="17" rx="3.500"/><path class="w" d="M8 8h.1M16 8h.1M12 12h.1M8 16h.1M16 16h.1"/>',
  jar: '<path class="p" d="M6 7h12l1 3v11H5V10z"/><path class="t" d="M6 3h12v4H6z"/><circle class="a" cx="10" cy="17.500" r="2.500"/><circle class="a" cx="14.500" cy="15" r="2.500"/>',
  window: '<path class="b" d="M4 3h16v15H4z"/><path class="p" d="M7 6h10v7H7z"/><path class="t" d="M2.500 17h19v4h-19z"/><path d="M12 6v7"/>',
  door: '<path class="t" d="M5 3h10v18H5z"/><path class="p" d="m15 3 5 2.500v18L15 21z" transform="translate(0 -1)"/><path class="w" d="M11.800 12v.1"/><path d="M2.500 21H15"/>',
  megaphone: '<path class="r" d="M3 9h5l11-5.500v16L8 15H3z"/><path class="p" d="M5 15h4l1.500 6h-4z"/><path d="M21.500 9.500v4"/>',
  sign: '<path d="M12 2v20M9 22h6"/><path class="g" d="M5 4h12l3.500 3L17 10H5z"/><path class="a" d="M19 12H7l-3.500 2.500L7 17.500h12z"/>',
  chair: '<path class="t" d="M6 3h12v9H6z"/><path class="a" d="M4.500 12h15v4h-15z"/><path d="M6 16v5.500M18 16v5.500"/>',
  elbow: '<path class="t" d="M3 4.500h6l1 8 9-1.500 1.500 5L8.500 20C5.500 20.500 4 19 3.700 16z"/><path class="m" d="M13 7l2-3.500M17 8l3.500-2.500"/>',
  net: '<path d="M3 4v17M21 4v17"/><path class="p" d="M3 7c4 8 14 8 18 0v5c-4 8-14 8-18 0z"/><path class="f" d="m6 10.500 2 6M10 12.500l.500 5.300M14 12.500l-.5 5.300M18 10.500l-2 6M3.500 10c4 7 13 7 17 0"/>',
  magnet: '<path class="r" d="M3.500 4h5v8a3.500 3.500 0 0 0 7 0V4h5v8a8.500 8.500 0 0 1-17 0z"/><path class="p" d="M3.500 4h5v4h-5zM15.500 4h5v4h-5z"/>',
  backpack: '<path d="M9 5.500V3h6v2.500"/><path class="g" d="M5 10a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v11.500H5z"/><path class="a" d="M8 14h8v7.500H8z"/><path d="M9 10h6M12 14v2.500"/>',
  bed: '<path class="p" d="M4 5h16v4H4zM4 14h16v4H4z"/><path class="b" d="M10 5h10v4H10zM10 14h10v4H10z"/><path class="m" d="M3 2.500v19M21 2.500v19"/>',
  pizza: '<path class="a" d="M3.500 6.500 13 21.500 21 6C16 2.500 8 2.500 3.500 6.500z"/><path d="M5 9c4-3 10-3 14.500 0"/><circle class="r" cx="10" cy="12" r="1.600"/><circle class="r" cx="14.500" cy="12.500" r="1.600"/>',
  football: '<circle class="p" cx="12" cy="12" r="9"/><path class="k" d="m12 8 3.800 2.800-1.500 4.400H9.700l-1.500-4.400z"/><path d="M12 8V3M15.800 10.800l5-1.500M14.300 15.200l3 4.200M9.700 15.200l-3 4.200M8.200 10.800l-5-1.500"/>',
  moon: '<path class="a" d="M14 2.500a9.500 9.500 0 1 0 7.500 14A8 8 0 0 1 14 2.500z"/><path d="M18 5.500h.1M20.500 10h.1" class="w"/>',
  heart: '<path class="r" d="M12 20.500C5 16 2.500 12 2.500 8.500a4.900 4.900 0 0 1 9.500-1.500 4.900 4.900 0 0 1 9.500 1.500c0 3.500-2.500 7.500-9.500 12z"/>',
  leaf: '<path class="g" d="M4 19C2 9 9 3 21 3c0 12-6 18-15 16.500z"/><path d="M2.500 21.500C6 15 10 11 15 8.500"/>',
  crown: '<path class="a" d="M3 7l4.500 4L12 4l4.500 7L21 7l-1.500 12h-15z"/><path d="M4.800 15.500h14.400"/>',
  house: '<path class="p" d="M4.500 11h15v10.500h-15z"/><path class="t" d="M2 12 12 3l10 9z"/><path class="b" d="M10 15h4v6.500h-4z"/>',
  bug: '<path d="M4 9l3 2M20 9l-3 2M3 14.500h4M21 14.500h-4M5 20.500l3-2.500M19 20.500 16 18M9 5 7.500 2.500M15 5l1.500-2.500"/><path class="r" d="M7 12a5 5 0 0 1 10 0v4a5 5 0 0 1-10 0z"/><path class="p" d="M8.500 8a3.500 3.500 0 0 1 7 0z"/><path d="M12 9v12"/>',
};

/** Content icon ids that no drawing matches by name. */
const ALIAS: Record<string, string> = {
  press: 'printer', print: 'printer', form: 'item-form', bolt: 'power', windmill: 'wind', furnace: 'fire', gauge: 'speed', gold: 'coin', smile: 'mood', pigeon: 'bird', cup: 'coffee',
  queueJumper: 'jumper', lunchBreak: 'sandwich', inspector: 'clipboard', paperJam: 'jam', tourBus: 'bus', goldenApplicant: 'crown', windyDay: 'plane', lostChild: 'balloon',
};
const KEYWORDS: [RegExp, string][] = [
  [/cannon|launch/i, 'cannon'], [/stamp/i, 'stamp'], [/print|press/i, 'printer'], [/belt|convey/i, 'belt'], [/counter|desk/i, 'counter'], [/coin|money|tip|gold|cash/i, 'coin'],
  [/power|electr|volt/i, 'power'], [/coffee/i, 'coffee'], [/cat/i, 'cat'], [/music/i, 'music'], [/intern|staff/i, 'intern'], [/mood|happy|smile/i, 'mood'], [/people|crowd|queue/i, 'people'],
  [/walk|speed|run|fast/i, 'speed'], [/throw/i, 'throw'], [/carry|stack/i, 'carry'], [/hand|grab|reach/i, 'hand'], [/seal|medal/i, 'seal'], [/copy/i, 'copy'], [/form/i, 'item-form'], [/paper/i, 'paper'], [/permit|licen/i, 'permit'], [/time|clock/i, 'clock'], [/star|perfect/i, 'star'],
];
/** null when only the last-resort blank form would be shown; tests use this to find gaps. */
export function findIcon(id: string): string | null {
  if (G[id]) return id;
  const a = ALIAS[id]; if (a && G[a]) return a;
  for (const [re, to] of KEYWORDS) if (re.test(id)) return to;
  return null;
}
export const ICON_IDS = Object.keys(G);
/** Markup is constant and drawn above; ids never reach the markup. */
export const Icon = memo(function Icon({ id, class: c, title }: { id: string; class?: string; title?: string }) {
  return <svg class={c ? `ic ${c}` : 'ic'} viewBox="0 0 24 24" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'} dangerouslySetInnerHTML={{ __html: G[findIcon(id) ?? 'item-form']! }} />;
});
