import type { MachineId } from '@/shared/types';
import { table } from './build';

/** name, desc (what it does, with a wink), hint (how it works, plainly) */
const rows: Record<MachineId, [string, string, string]> = {
  wasteBin: ['Waste Paper Bin', 'Provides paper that has only been thrown away once.', 'Work it by hand to pull out paper. Higher levels give more sheets per pull.'],
  paperTree: ['Paper Tree', 'Grows A4 directly, which saves everyone the business with the sawmill.', 'Makes paper on its own, without power. Point its exit at a press, or fetch the paper.'],
  paperMill: ['Paper Mill', 'Turns a small river into paper; the river has been informed.', 'Makes paper quickly. Needs power.'],
  pulpPlant: ['Pulp Plant', 'Makes paper faster than anyone can think of something to put on it.', 'Makes paper in huge amounts. Needs a lot of power and fast belts.'],

  handPress: ['Hand Press', 'Prints forms with one lever and a good deal of shoulder.', 'Load paper, then work it by hand. Paper becomes forms.'],
  printer: ['Printer', 'Prints forms, and only mentions the cyan when it is feeling low.', 'Turns paper into forms on its own. Needs power.'],
  rotaryPress: ['Rotary Press', 'Built for newspapers, but finds forms have the better plot.', 'Turns paper into forms very quickly. Needs power.'],

  stampDesk: ['Stamp Desk', 'A desk, a stamp, and the quiet authority of both.', 'Load forms, then stamp by hand. Perfect stamps are worth more, and each one in a row adds 5%, up to 50%.'],
  stampBot: ['Stamp Bot', 'Stamps forms all day and has never once asked what they say.', 'Stamps forms on its own. Needs power.'],
  stampHammer: ['Stamp Hammer', 'Approves forms so firmly that the desk below is approved as well.', 'Stamps forms quickly. Needs power.'],
  stampCarousel: ['Stamp Carousel', 'The stamps go round in a circle, like most decisions here, but these arrive.', 'Stamps forms extremely quickly. Needs a lot of power.'],

  laminator: ['Laminator', 'Seals stamped forms in plastic, so that they outlive the matter at hand.', 'Raises the value of stamped forms by 40%, once per form. Needs power.'],
  binder: ['Binder', 'Gives a single page the spine it always wanted.', 'Raises the value of stamped forms by 50%, once per form. Needs power.'],
  goldSealer: ['Gold Sealer', 'Adds a gold seal, after which nobody dares to read the rest.', 'Raises the value of stamped forms by 75%, once per form. Needs power.'],
  copier: ['Copier', 'Makes two forms out of one, and both insist on being the original.', 'Turns 1 unstamped form into 2, each worth 75% of the original. Place it before stamping. Needs power.'],

  belt: ['Conveyor Belt', 'Moves paper from A to B without holding a meeting about it.', 'Carries goods in the direction of the arrow. Can be loaded from behind and from the sides.'],
  fastBelt: ['Express Belt', 'The same belt, except that this one has somewhere to be.', 'Works like a conveyor belt, only faster.'],
  splitter: ['Splitter', 'Treats all three exits equally, which the first one still resents.', 'Shares one belt out over three exits. Let a fast machine feed three slow ones side by side.'],
  merger: ['Merger', 'Three belts become one, and for once no one had to sign anything.', 'Joins three belts into one. Collects the goods of machines that stand side by side.'],
  tunnel: ['Belt Tunnel', 'Sends paper underground, where it has a moment to itself.', 'Place two in line, same direction, up to 8 cells apart. Goods pass under anything in between, in no time.'],
  tubeMail: ['Tube Mail', 'Whisks forms across the grounds with the sound of a satisfied vacuum cleaner.', 'Link it to a second station, at any distance. Many stations may share one, so one big counter can serve many lines.'],
  formCannon: ['Form Cannon', 'Sends forms over the heads of everyone who wanted to see them first.', 'Link it to a target machine. It moves twice as much as a tube and needs no power.'],
  storage: ['Filing Shelf', 'Things are put here so that they can be somewhere.', 'Stores 60 items per level and passes them on. In front of a counter it saves up forms for the next rush.'],

  foldingTable: ['Folding Table', 'Becomes a government office the moment somebody stands behind it.', 'Takes stamped forms and serves people. Needs flow, meaning people who step up.'],
  counter: ['Counter', 'Has a pane of glass, and with it, dignity.', 'Here a form covers 1.25x as many people as at the folding table, and faster. Needs flow.'],
  doubleCounter: ['Double Counter', 'Two windows, so that people can wonder if the other one is quicker.', 'Each form covers 1.75x as many people as at the folding table. Has two inputs. Needs flow.'],
  driveIn: ['Drive-In Counter', 'Serves citizens at walking pace, engines off, elbows out.', 'Each form covers 2x as many people as at the folding table. Needs power and plenty of flow.'],
  megaCounter: ['Mega Counter', 'So many windows that it has its own weather and a small lost property office.', 'Each form covers 4x as many people as at the folding table. Three inputs. Needs a lot of power and flow.'],

  rope: ['Queue Rope', 'A velvet suggestion that people are strangely keen to follow.', 'Gives +1 flow: one more person per second reaches the counters.'],
  walkway: ['Moving Walkway', 'People arrive without walking, and still sit down to recover.', 'Gives +6 flow. Needs power.'],
  slide: ['Slide', 'The quickest way down, and the only one people queue for twice.', 'Gives +40 flow. Needs no power.'],
  trampoline: ['Trampoline', 'Shortens the queue by using the part of it nobody had thought of: up.', 'Gives +20 flow. Needs no power.'],
  peopleCannon: ['People Cannon', 'Delivers citizens to the counter calm, punctual and slightly smoky.', 'Gives +250 flow. Needs a lot of power. You fit in as well.'],

  hamsterWheel: ['Hamster Wheel', 'The hamster runs. Nobody has told it where to, and it has not asked.', 'Supplies 5 power. All machines share the same grid.'],
  windmill: ['Windmill', 'Runs on fresh air, like most of the budget.', 'Supplies 25 power. Works anywhere.'],
  fileFurnace: ['File Furnace', 'Burns files that nobody needed, which it turns out is most of them.', 'Supplies 150 power. Needs no fuel from you.'],

  internOffice: ['Intern Office', 'Interns leave here eager and return knowing where everything is kept.', 'Interns carry goods from full machines to machines that need them. No belts required.'],
  coffeeMachine: ['Coffee Machine', 'Officially a beverage point; unofficially, the foundation of public service.', 'Raises the mood by 8. Needs power. Good mood means faster counters, faster staff and tips.'],
  plant: ['Potted Plant', 'Has attended every meeting and never once made one longer.', 'Raises the mood by 2. Needs nothing at all.'],
  officeCat: ['Office Cat', 'Head of a department that it has not named.', 'Raises the mood by 10. Each further cat costs a lot more.'],
  elevatorMusic: ['Elevator Music', 'Plays a tune everybody hums and nobody has ever chosen.', 'Raises the mood by 12. Needs power.'],
  brassBand: ['Brass Band', 'Four players, two songs, and no intention of stopping.', 'Raises the mood by 25.'],

  confettiCannon: ['Confetti Cannon', 'For small successes, and for large ones that need sweeping up.', 'Fire it by hand for a short boost to mood and tips.'],
  pigeonLoft: ['Pigeon Loft', 'Pigeons deliver forms to the far end of the queue and accept no signature.', 'Feed it stamped forms. Pigeons serve people far away, so it needs no flow.'],
  bouncyCastle: ['Bouncy Castle', 'Officially a waiting area with flexible flooring.', 'Raises the mood by 6 and gives +3 flow.'],
  gong: ['Gong', 'One strike, and the whole office remembers that it has a job.', 'Strike it by hand: everything runs 50% faster for 15 seconds. Then it needs a short rest.'],
};
export const machines = table('machine', ['name', 'desc', 'hint'], rows);
