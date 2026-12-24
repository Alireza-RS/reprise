// What a mistake that follows a rule means, one entry for each rule: what to
// call it, why it happens, and what to do instead. The rules themselves are
// in engine/skills/patterns.ts.

import type { Clef } from '../../engine/music/notes';
import type { NoteRule, PassRule } from '../../engine/skills/patterns';

export interface PatternWords {
  /** For lists, and after "This time it was": "reading the bass clef as if it were the treble". */
  name: string;
  /** Said to the learner when it is found. */
  title: string;
  /** From first principles, as short as that allows. */
  why: string;
  /** One thing to do from now on. */
  todo: string;
  /** The lesson that goes to the bottom of it. */
  lesson: string;
}

const clefOf = (clef: Clef | null) => (clef ? ` in the ${clef} clef` : '');

/** Between a line and the next there is a space, and both are notes. */
const PLACES =
  'Each line is a note, and so is each space between two lines. From one to the next is one letter.';

export const NOTE_WORDS: Readonly<
  Record<Exclude<NoteRule, 'one-note' | 'swapped'>, (clef: Clef | null) => PatternWords>
> = {
  'bass-as-treble': () => ({
    name: 'the bass clef read as if it were the treble',
    title: 'You are reading the bass clef as if it were the treble',
    why: 'Five lines alone say how far apart notes are, and not which notes they are. The clef says that, by naming one line. The treble clef curls round the line of G. The two dots of the bass clef stand on either side of the line of F. So the same place has two names, and the one in the bass is always two letters further on: the bottom line is E in the treble and G in the bass.',
    todo: 'Look at the clef before the note. If you see the two dots, the line between them is F, and every other note is counted from there.',
    lesson: 'staff',
  }),
  'treble-as-bass': () => ({
    name: 'the treble clef read as if it were the bass',
    title: 'You are reading the treble clef as if it were the bass',
    why: 'Five lines alone say how far apart notes are, and not which notes they are. The clef says that, by naming one line. The two dots of the bass clef stand on either side of the line of F. The treble clef curls round the line of G. So the same place has two names, and the one in the treble is always two letters further back: the bottom line is G in the bass and E in the treble.',
    todo: 'Look at the clef before the note. If you see the curl, the line it goes round is G, and every other note is counted from there.',
    lesson: 'staff',
  }),
  'place-above': (clef) => ({
    name: `notes read one place too high${clefOf(clef)}`,
    title: 'You are counting one place too far',
    why: `${PLACES} The count goes wrong by one when the place it starts from is taken for the first move. From G up to B you say three names and make two moves.`,
    todo: 'Say the name of the place you start from while you are still on it. After that comes one new letter for each move.',
    lesson: 'staff',
  }),
  'place-below': (clef) => ({
    name: `notes read one place too low${clefOf(clef)}`,
    title: 'You are stopping one place too soon',
    why: `${PLACES} The count goes wrong by one when it stops at the place beside the note and not on it. The head of a note in a space touches the lines on both sides, and it is easy to take one of them for its place.`,
    todo: 'Look first whether a line runs through the head of the note, or whether it sits between two lines. Then count until you are on exactly that.',
    lesson: 'staff',
  }),
  'line-above': () => ({
    name: 'notes read one line too high in the bass clef',
    title: 'You are one line too high',
    why: `${PLACES} So from one line to the next line it is two letters, because the space between them has a note of its own. An answer that is two letters off was counted rightly, from the wrong line.`,
    todo: 'Start from the line between the two dots of the clef. It is F, the second line from the top.',
    lesson: 'staff',
  }),
  'line-below': () => ({
    name: 'notes read one line too low in the treble clef',
    title: 'You are one line too low',
    why: `${PLACES} So from one line to the next line it is two letters, because the space between them has a note of its own. An answer that is two letters off was counted rightly, from the wrong line.`,
    todo: 'Start from the line that the clef curls round. It is G, the second line from the bottom.',
    lesson: 'staff',
  }),
  'octave-above': () => ({
    name: 'the right letter, an octave too high',
    title: 'The right letter, too high up',
    why: 'A string that swings twice as fast gives a note so alike that it gets the same letter. So every letter comes back after twelve keys, and the letter alone does not say which of them is meant. The staff does: each place on it is one key and no other.',
    todo: 'Find middle C first, the C nearest to the middle of the keyboard. From there, see how far up or down the note lies on the staff, and go as far on the keys.',
    lesson: 'octave',
  }),
  'octave-below': () => ({
    name: 'the right letter, an octave too low',
    title: 'The right letter, too low down',
    why: 'A string that swings twice as fast gives a note so alike that it gets the same letter. So every letter comes back after twelve keys, and the letter alone does not say which of them is meant. The staff does: each place on it is one key and no other.',
    todo: 'Find middle C first, the C nearest to the middle of the keyboard. From there, see how far up or down the note lies on the staff, and go as far on the keys.',
    lesson: 'octave',
  }),
  'key-right': () => ({
    name: 'one white key too far to the right',
    title: 'You land one key too far to the right',
    why: 'The white keys look all the same, and counting them from C goes wrong by one when C itself is taken for the first step. The black keys need no counting. They stand in twos and threes, and every white key has a place of its own beside them.',
    todo: 'Look for the group of black keys first, two or three, and only then for the white key beside it.',
    lesson: 'keyboard',
  }),
  'key-left': () => ({
    name: 'one white key too far to the left',
    title: 'You land one key too far to the left',
    why: 'The white keys look all the same, and counting them goes wrong by one when the last step is left out. The black keys need no counting. They stand in twos and threes, and every white key has a place of its own beside them.',
    todo: 'Look for the group of black keys first, two or three, and only then for the white key beside it.',
    lesson: 'keyboard',
  }),
  groups: () => ({
    name: 'the two black keys taken for the three',
    title: 'You are taking the two black keys for the three',
    why: 'From close by, C and F look alike: a black key on the right, none on the left. So do D and G, and E and B. What tells them apart is the group they belong to. C, D and E lie around two black keys, and F, G, A and B around three.',
    todo: 'Count the black keys of the group before you choose. Two or three: that is the whole question.',
    lesson: 'keyboard',
  }),
  'no-black': () => ({
    name: 'black keys left out',
    title: 'The sharps and flats get lost',
    why: 'An octave has twelve keys and only seven letters. The five black keys borrow a name from a neighbour: F sharp is the key just right of F, and B flat the one just left of B. A sharp or a flat at the beginning of the line is written there once and holds for every note of that letter, all the way through. Nothing beside the note reminds you of it.',
    todo: 'Before the first note, read the signs at the beginning of the line and say which letters they change. Then look for one of those notes, and press its key once.',
    lesson: 'semitone',
  }),
};

export const PASS_WORDS: Readonly<Record<PassRule, PatternWords>> = {
  'after-jump': {
    name: 'slips after a jump',
    title: 'It goes wrong where the hand has to jump',
    why: 'For a step to the next key a finger is there already. For a jump the whole hand has to travel, and it can only aim at a place that the eye has found. If you look when the note is due, the hand sets off late and lands beside it.',
    todo: 'While you are still holding the note before the jump, look at the key you are going to. Then move.',
    lesson: 'interval',
  },
  'long-cut-short': {
    name: 'long notes cut short',
    title: 'Your long notes are too short',
    why: 'On the second beat of a long note there is nothing to do, and so the hand moves on. But the beat does not wait. A note of two beats takes up both of them, and the next one starts where the count of three begins.',
    todo: 'Count aloud through the long note. Move on the next number, and not when it has begun to feel long.',
    lesson: 'note-values',
  },
  'tapped-in-rest': {
    name: 'notes played into the rests',
    title: 'You are playing into the rests',
    why: 'A rest is a length like a note, and it is counted like one. The only difference is that nothing sounds. A hand that has found its swing goes on by itself, and a rest is where it has to be told not to.',
    todo: 'Say “rest” on its beat, aloud, and lift the hand as you say it.',
    lesson: 'note-values',
  },
  'tapped-held-note': {
    name: 'held notes struck again',
    title: 'You strike held notes a second time',
    why: 'A long note begins once and then only goes on, and so do two notes that are joined by a tie. The beat inside it is yours to feel and not to play.',
    todo: 'Press on the first beat of the note and stay down, while the count runs on.',
    lesson: 'tie',
  },
  ahead: {
    name: 'ahead of the beat',
    title: 'You are ahead of the beat',
    why: 'Playing in time is aiming at the next click before it has sounded. The aim is worked out from the clicks before it. When a passage feels easy, or you are anxious not to be late, it tends to come out too soon.',
    todo: 'Listen to two bars of clicks before you begin, and let a foot go with them. Then put your notes on the foot.',
    lesson: 'beat',
  },
  behind: {
    name: 'behind the beat',
    title: 'You are behind the beat',
    why: 'If you wait for the click and then play, you are late every time, because even a fast reaction to a sound takes well over a tenth of a second. The click is not a signal to start. It is a check on a beat that you carry on by yourself.',
    todo: 'Count along during the count-in, and try to hide each click under your note.',
    lesson: 'beat',
  },
  uneven: {
    name: 'uneven gaps between the notes',
    title: 'The gaps between your notes are uneven',
    why: 'The longer a gap you have to judge, the further off you are, in music as in anything else. So it helps to cut each gap into smaller ones.',
    todo: 'Count “one and two and”, also where nothing is played on the “and”. A slower tempo makes every gap longer, so count twice as fine there.',
    lesson: 'beat',
  },
  'other-key': {
    name: 'the first note missed, and the tune with it',
    title: 'You have the tune, and start it on another note',
    why: 'A tune is made of distances. Each note is measured from the one before, and so all of them hang on the first. If that is off, everything is, by just as much.',
    todo: 'Hum the first note during the count-in until yours and the one you hear melt into one. Only then begin.',
    lesson: 'transpose',
  },
  level: {
    name: 'the voice stays on one height',
    title: 'Your voice stays where it is while the tune moves',
    why: 'The pitch of a voice comes from how tightly the folds in the throat are stretched. Speaking uses only a small part of that, and a voice that is not used to singing keeps to what it knows. It is there, and it has to be let out.',
    todo: 'Slide from your lowest note to your highest and back, like a siren, before you sing the passage again.',
    lesson: 'voice',
  },
  'all-off': {
    name: 'everything a little too low or too high',
    title: 'All of it is off by the same amount',
    why: 'The distances between your notes are right, and the note they are measured from is not. While you sing, your own voice is louder than the note you measure it against, and a small error between the two is hard to hear.',
    todo: 'Give the first note more time in the count-in, and sing it softly there, so that you hear both. Many singers close one ear with a finger for this.',
    lesson: 'voice',
  },
  drift: {
    name: 'the key drifts away',
    title: 'You move away from the key little by little',
    why: 'Each note is measured from the one before. If every step down is a hair too wide, or every step up a hair too small, nobody hears it at that note, and after twenty of them you are in another key.',
    todo: 'Keep the first note in your head as the home of the tune, and check against it whenever the tune comes back to it.',
    lesson: 'key',
  },
  jumps: {
    name: 'jumps that come out too short or too wide',
    title: 'The jumps miss their note',
    why: 'A step can be felt for: the voice moves a little and listens. A jump gives it no time for that. The folds have to be set for the new note before it sounds, and for that you must have heard it in your head.',
    todo: 'Stop before the jump, imagine the note, and sing it only then. Later leave out the stop.',
    lesson: 'interval',
  },
  'top-low': {
    name: 'the highest notes stay low',
    title: 'Your highest notes stay low',
    why: 'The higher a note, the tighter the folds have to be stretched, and the more pressure of air it takes to set them going. If the breath is nearly gone when the tune climbs, neither is there.',
    todo: 'Take a breath before the climb. If the notes still will not come, move the tune a step lower. That is what singers do.',
    lesson: 'voice',
  },
  slides: {
    name: 'notes reached from below',
    title: 'You slide into your notes',
    why: 'The voice sets off before it knows where to, and finds the note on the way. A slide that is meant is a fine thing, and one that is not makes a tune sound unsure.',
    todo: 'Hear the note first, breathe in as if you were already singing it, and begin on it.',
    lesson: 'cents',
  },
  sags: {
    name: 'long notes sink at the end',
    title: 'Your long notes sink towards the end',
    why: 'The pitch follows the pressure of the air as well as the tension of the folds. As the lungs empty, the pressure falls, unless you make up for it, and the note goes down with it.',
    todo: 'Breathe earlier, and begin the phrase softer than you could, so that there is air left for its end.',
    lesson: 'steady',
  },
  unsteady: {
    name: 'held notes sway',
    title: 'Your held notes sway',
    why: 'A held note stays level only while the air behind it does. Air that comes in pushes moves the pitch up and down with every push.',
    todo: 'Sing the long notes on an “s” first, and listen for a hiss that stays the same from beginning to end. Then with the voice.',
    lesson: 'steady',
  },
  late: {
    name: 'coming in late with the voice',
    title: 'Your notes begin after the beat',
    why: 'A voice needs a moment to get going, and a syllable begins with its consonant. What the ear takes for the moment of the note is the vowel. So if the consonant starts on the beat, the note comes after it.',
    todo: 'Breathe on the beat before, and start the consonant early enough for the vowel to land on the click.',
    lesson: 'sung-start',
  },
  gaps: {
    name: 'gaps between notes that belong together',
    title: 'The voice stops between notes that belong together',
    why: 'On one breath the air can flow on while the pitch changes. When it stops for every note, each has to be started afresh, and the tune falls into pieces.',
    todo: 'Sing it once on a single “ah”, without letting the air stop. Then put the words back on top of that.',
    lesson: 'steady',
  },
};

/** The words for a rule that needs no more than its name, or null for one about certain notes. */
export function wordsFor(rule: string, clef: Clef | null = null): PatternWords | null {
  if (rule in PASS_WORDS) return PASS_WORDS[rule as PassRule];
  if (rule in NOTE_WORDS) return NOTE_WORDS[rule as keyof typeof NOTE_WORDS](clef);
  return null;
}
