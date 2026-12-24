import type { Dict } from '@/shared/i18n';
import type { EventId } from '@/shared/types';
import { lines, table } from './build';

const eventRows: Record<EventId, [string, string, string, string, string]> = {
  queueJumper: ['Queue Jumper', 'A man in a long coat is strolling past everyone and studying the clouds.', 'Send him back', 'He is at the back now. The queue gives you a small, orderly round of applause.', 'He got through. At the counter they asked him for his ticket.'],
  lunchBreak: ['Lunch Break', 'The staff have sat down. Coffee would get them up again, and faster than before.', 'Bring coffee', 'Coffee delivered. The staff work faster for a while.', 'They finished their sandwiches in peace and are back at work.'],
  inspector: ['Inspection', 'An inspector has arrived to see how things are done. She brought her own chair.', 'Show her around', 'She wrote something down and underlined it. You have been rewarded.', 'She inspected the car park instead and found it adequate.'],
  paperJam: ['Paper Jam', 'One machine has stopped and is humming as if nothing had happened.', 'Clear the jam', 'Out came the paper, a comb and half a memo. It is running again.', 'The machine coughed it up on its own and would like it not mentioned.'],
  tourBus: ['Tour Bus', 'A coach party wants to see an authentic queue. They tip well.', 'Wave them in', 'They are joining in by the dozen and photographing the forms.', 'The bus drove on. The roundabout is also said to be lovely.'],
  goldenApplicant: ['Golden Applicant', 'Someone dressed entirely in gold is waiting, with remarkable patience.', 'Serve them', 'A golden form is yours. Their handshake left a little glitter.', 'They left, faintly shimmering, to try the Office of Something Else.'],
  windyDay: ['Windy Day', 'A gust has got into the files. Loose paper is worth money if you can catch it.', 'Catch paper', 'Caught. The rest is now international post.', 'The wind has filed everything under "hedge".'],
  lostChild: ['Lost Child', 'A small boy has been separated from his parents and is holding up well. They are not.', 'Take him back', 'Reunited. The whole queue sniffed at once, and the mood is up.', 'His parents found him. He had been explaining the numbers to people.'],
};
export const events = table('event', ['name', 'desc', 'action', 'win', 'lose'], eventRows);

const objectiveRows: Record<string, [string, string]> = {
  // chapter 1
  pullPaper: ['Pull paper from the bin {target} times', 'Go to the waste paper bin and reach in. Nobody is watching.'],
  printForms: ['Print {target} times', 'Put your paper into the hand press and pull the lever.'],
  stampForms: ['Stamp {target} times', 'Take the forms to the stamp desk. Stamp when the ring meets its mark.'],
  serveFirst: ['Serve {target} people', 'Hand in stamped forms at the folding table.'],
  firstUpgrade: ['Research an upgrade', 'Open the Research tab and spend your first Groschen.'],
  throwForms: ['Throw {target} forms at people', 'Aim at someone and throw a stamped form. Air mail covers 1.5x as many people as the folding table.'],
  levelMachine: ['Raise a machine by one level', 'Look at a machine and upgrade it. The stamp desk is a good start.'],
  perfectStamps: ['Make {target} perfect stamps', 'Stamp exactly when the ring reaches its mark. A row of perfect stamps makes each one worth more.'],
  serve100: ['Serve {target} people', 'Keep paper, forms and stamps moving. A second folding table helps.'],
  autoBin: ['Research Self-Emptying Bins', 'You will find it in the Research tab, under Machines.'],
  chapter1: ['Serve {target} people to clear the corner', 'Upgrades let presses and desks work alone. Belts can link them. Then the queue moves back and frees the plaza.'],
  // chapter 2
  hamster: ['Build a hamster wheel', 'It supplies the power for your first real machines.'],
  paperTree: ['Build a paper tree', 'It makes paper without you, and it needs no power. Fetch it from there, or let it feed the press.'],
  printer: ['Build a printer', 'Put it close to the paper tree. It turns paper into forms by itself.'],
  stampBot: ['Build a stamp bot', 'It belongs right behind the printer and stamps what comes out.'],
  selfWork: ['Teach the press and the desk to work alone', 'Two upgrades: Self-Pulling Levers and Ghost Stampers. No muscles, no wages.'],
  firstBelt: ['Deliver {target} goods by belt', 'Lead a belt into the next machine. The arrows show where goods travel.'],
  handsFree: ['Serve someone without lifting a finger', 'Paper, printing, stamping, counter: once all four are connected, just watch.'],
  realCounter: ['Build a proper counter', 'Lead the belt from the stamp bot into its input.'],
  serve1500: ['Serve {target} people', 'Watch the symbols above the machines. They show what is missing.'],
  callPeople: ['Improve the flow {target} times', 'Every queue rope counts, and so does every level of Loudspeaker.'],
  secondLine: ['Have {target} printers', 'A splitter shares paper between them. Check that the power still suffices.'],
  serve5000: ['Serve {target} people', 'Find the slowest step in your line and double it.'],
  chapter2: ['Serve {target} people to clear the plaza', 'Raise machine levels, or build a second line beside the first.'],
  // chapter 3
  internOffice: ['Build an intern office', 'Interns carry goods to machines that need them, even without belts.'],
  paperMill: ['Build a paper mill', 'It replaces almost four paper trees, but it needs power.'],
  shareOut: ['Build a splitter and a merger', 'One mill can feed three printers: splitter in front, printers side by side, merger behind.'],
  windmill: ['Build a windmill', 'It supplies as much power as five hamsters.'],
  goodMood: ['Raise the mood to {target}', 'Plants, coffee and an office cat all help. Interns wear it down a little.'],
  stampHammer: ['Build a stamp hammer', 'It stamps as fast as three bots. Swap it into your busiest line.'],
  laminate: ['Laminate {target} forms', 'Place a laminator between stamping and counter. Each form gains 40% value.'],
  doubleCounter: ['Build a double counter', 'It has two inputs, so feed it from two belts.'],
  serve40k: ['Serve {target} people', 'If counters stand idle, raise the flow. If they lack forms, raise production.'],
  chapter3: ['Serve {target} people to clear the park', 'Research new forms: each one then covers more people.'],
  // chapter 4
  peopleFlow: ['Reach a flow of {target} people per second', 'The queue is farther away now. Slides and trampolines bring whole crowds without any power.'],
  rotaryPress: ['Build a rotary press', 'It prints as much as ten printers. One paper mill will not be enough for it.'],
  copyForms: ['Copy {target} forms', 'Place a copier between printing and stamping. More forms, slightly less original.'],
  tubeOrCannon: ['Send a form by tube or cannon', 'Build tube mail or a form cannon and link it to its target.'],
  furnace: ['Build a file furnace', 'It supplies far more power than a windmill. The big machines will need it.'],
  driveIn: ['Build a drive-in counter', 'A form covers far more people here than at a folding table.'],
  tubeHub: ['Link {target} tube stations', 'Swap the old counters at the end of your lines for tubes, all linked to one station at the drive-in.'],
  bindForms: ['Bind {target} forms', 'Place a binder after stamping. It works on laminated forms too.'],
  serve250k: ['Serve {target} people', 'The cases get thicker up here, so a form covers fewer people. Refinement and big counters make up for it.'],
  chapter4: ['Serve {target} people to clear the terraces', 'Copiers, higher levels and express belts will carry you through.'],
  // chapter 5
  peopleCannon: ['Build a people cannon', 'It gives more flow than six slides, and wants power in return.'],
  pulpPlant: ['Build a pulp plant', 'It feeds three rotary presses at once. Use a splitter and express belts.'],
  stampCarousel: ['Build a stamp carousel', 'Send all your forms through it. It keeps up.'],
  goldSeal: ['Seal {target} forms in gold', 'Place a gold sealer after stamping. No other refinement adds more.'],
  megaCounter: ['Build a mega counter', 'No counter gets more out of a form. Send it everything you have, by belt or by tube.'],
  serve700k: ['Serve {target} people', 'Check which runs short first: forms, flow or power. Then fix that one.'],
  chapter5: ['Serve {target} people to clear the forecourt', 'Raise your biggest machines to level 5 and strike the gong now and then.'],
  // chapter 6
  chapter6: ['Serve everyone who is left', 'The way to Counter 1 is almost clear. Keep everything running.'],
  finaleTalk: ['Go to Counter 1', 'It is your turn, ticket 1,000,000. Stand in the light and look up: the clerk is waiting above you.'],
  finalePrint: ['Make a golden Form 27B', 'Your own factory can print it. Follow the marker.'],
  finaleStamp: ['Stamp Form 27B by hand', 'Carry it back into the light at Counter 1 and look up. Just one more stamp, so take the time you need.'],
  finaleHandOver: ['Your form is being processed', 'For once, there is nothing for you to do.'],
};
export const objectives: Dict = {
  ...table('objective', ['name', 'hint'], objectiveRows),
  ...Object.fromEntries(Object.entries(objectiveRows).map(([id, [name]]) => [`objective.${id}`, name])),
};

export const chapters = table('chapter', ['name', 'intro', 'line1', 'line2'], {
  1: ['The End of the Line', 'You have drawn number 1,000,000. There is a table nobody is using.', 'Someone has to be last. You are doing it very well.', 'The clerk who set up that table went to look for a chair. It was a while ago.'],
  2: ['The Plaza', 'The queue has moved back. There is room for something with a plug.', 'People have begun to look at their watches again, with interest.', 'The fountain was approved. The water is still in review.'],
  3: ['The Park', 'Grass, benches, and a sign that explains both.', 'The ducks have tickets as well. Low numbers, too.', 'The interns have found the pond. They are drawing up a rota.'],
  4: ['The Terraces', 'The queue goes uphill from here. Paper may have to fly.', 'From up here you can see where you started. It has a plaque now.', 'Somebody asked where the stairs are. Somebody else pointed at the slide.'],
  5: ['The Tower', 'The Office fills the sky. Its windows have begun to notice you.', 'On the upper floors they still believe it is morning.', 'There is a notice on the lift. People are queueing to read it.'],
  6: ['Counter 1', 'A hundred thousand people, one spiral, and a light on at the top.', 'The queue has gone quiet. Some of them are combing their hair.', 'At the very top, someone is straightening a small brass sign.'],
});

/** The official at Counter 1. The last line of `ending` belongs to the player's new job. */
export const finale: Dict = {
  ...lines('finale.need27B', [
    'Ticket 1,000,000. Good afternoon. You are missing Form 27B.',
    'It has to be golden. The regulation is clear, if a little optimistic.',
    'No, I have none here. We ran out shortly before I started.',
    'But I can see your factory from here. It could print one.',
    'And stamp it by hand, please. It is the sort of form that notices.',
    'There is no hurry. I am open until it is done.',
  ]),
  ...lines('finale.stamp27B', [
    'So that is what they look like. I only know it from the drawing.',
    'Now the stamp. Inside the box, if you would.',
    'Nobody is waiting behind you. That must feel strange.',
  ]),
  ...lines('finale.handOver', [
    'Complete. Legible. Dry. Thank you.',
    'Do you know what a 27B is for? People never ask.',
    'It names my successor. I have asked for one every day for thirty-one years.',
    'Here, the cap. It runs large. One day you stop noticing.',
    'The chair squeaks when you lean left. I always found it good company.',
  ]),
  ...lines('finale.ending', [
    'I looked down at that queue every morning. I never once saw the end of it.',
    'Then somebody at the very back put up a table.',
    'I watched the whole thing, you know. I may have cheered. It is not on file.',
    'The kettle is yours now. The plant likes to hear how the day went.',
    'I think I shall go and stand somewhere without a number.',
    'Oh. Someone has just drawn 1,000,001. They look nervous. Be kind.',
    'Next, please.',
  ]),
  ...lines('finale.done', [
    'A postcard from the lake: "No queue here. I started one. Lovely people."',
    'The factory is still yours. So is the chair.',
    'A new shift begins whenever you like. The ticket machine has been refilled.',
  ]),
};

export const ranks = lines('rank', [
  'Applicant', 'Clerk on Probation', 'Clerk', 'Clerk with Own Mug', 'Senior Clerk',
  'Keeper of the Good Stapler', 'Head of Subsection', 'Deputy Director of Queues', 'Director of Everything Else', 'The Office Itself',
]);
