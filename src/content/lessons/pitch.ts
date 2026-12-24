import type { Lesson } from './types';

// What a note is, why names repeat, why there are twelve, and how the
// distance between two notes is measured.
//
// Figures: equal temperament from A4 = 440 Hz; cents are 1200 times the base-2
// logarithm of a ratio. tests/lessons.test.ts works every one of them out again.

export const PITCH_LESSONS: Lesson[] = [
  {
    id: 'sound',
    title: 'What pitch is',
    short: 'Pitch',
    gist: 'A tone is a regular vibration. How fast it repeats is its pitch.',
    opening:
      'Slam a door and you hear a bang. Pluck a string and you hear a note you could sing back. Both are nothing but air being shaken. So what makes one of them a note?',
    steps: [
      {
        title: 'Sound is air being squeezed and let go',
        text: [
          'Air is a crowd of tiny particles bumping into each other. Push on some of them and they crowd together for a moment, push on their neighbours, and spring back. The push travels on, although each particle only moves a little way and returns.',
          'That travelling squeeze is sound. It crosses a room at about 343 metres a second, reaches your ear, and moves the eardrum in and out in the same pattern the air had. The ear never gets anything else: one thin skin, moving in and out. Everything you hear in music has to be in that movement.',
        ],
      },
      {
        title: 'A note is a movement that repeats',
        guess: {
          prompt:
            'Take one dry click and play it again and again, evenly, faster and faster. What happens in the end?',
          options: [
            'The clicks blur into a hiss',
            'The clicks turn into a note',
            'It only gets louder',
            'You stop hearing them',
          ],
          answer: 1,
        },
        text: [
          'At a few clicks a second you hear clicks. Somewhere past twenty or thirty a second you can no longer pick them apart, and something new is there: a low buzzing note. Nothing was added. The same click, repeated evenly and fast enough, *is* a note.',
        ],
        demo: 'click-train',
        hint: 'Start slow and speed it up. Listen for the place where separate clicks become one low tone.',
        after: [
          'This is the whole difference between the door and the string. The door shakes the air in a jumble that never repeats. The string swings back and forth the same way every time, and regular repetition is what the ear turns into pitch.',
        ],
      },
      {
        title: 'How often it repeats is how high it sounds',
        text: [
          'The number of repeats in one second is called the frequency, and one repeat a second is one hertz (Hz). Speed the repeats up and the note climbs. Slow them down and it sinks. High and low are only our words for fast and slow.',
          'You can also say it the other way round. One repeat of a 440 Hz note takes one 440th of a second, a little over 2 thousandths. One repeat of a 220 Hz note takes twice as long.',
        ],
        demo: 'wave',
        hint: 'Move the first slider and count the humps: more of them fit into the same stretch of time as the note rises. Then move the second one and watch what changes instead.',
        after: [
          'The height of the humps is how far the air is pushed, and you hear that as loudness. The spacing of the humps is the pitch. The two are separate: a note can get louder without getting higher.',
        ],
      },
      {
        title: 'One note is fixed, and the rest are measured from it',
        text: [
          'Nothing in nature says which frequency should be called A. Towns once tuned to different ones, and a flute from one could not play with an organ from another. So people agreed: the A above middle C is 440 Hz. Every other note is defined by its distance from that one, and the next lessons are about those distances.',
          'It also means that a note can sit between the names. An old record that plays slightly fast has every note a little above today’s, and there is nothing wrong with the music. Only the agreement has moved.',
        ],
      },
    ],
    chain: [
      'Sound is air being squeezed and let go, and the eardrum follows that movement.',
      'If the movement repeats evenly, faster than about 30 times a second, you hear a note.',
      'The number of repeats a second is the pitch. The size of each one is the loudness.',
      'One pitch, A at 440 Hz, is fixed by agreement, and the others are measured from it.',
    ],
    say: {
      prompt:
        'Explain to somebody who has never touched an instrument why a plucked string makes a note and a slammed door does not.',
      points: [
        'Sound is air, and then the eardrum, being pushed back and forth',
        'The string repeats the same movement evenly, and the door’s movement never repeats',
        'How many repeats there are in a second is how high the note is',
        'How big each movement is makes it louder, not higher',
      ],
    },
    questions: [
      {
        prompt:
          'One string vibrates 220 times a second and another 440 times a second. Which sounds higher?',
        options: [
          'The one at 220',
          'The one at 440',
          'They sound the same',
          'It depends on which is louder',
        ],
        answer: 1,
        explain: 'More repeats in a second is what “higher” means.',
        because: [
          'A slower vibration is a lower note. A long, thick, slow string is a bass string.',
          '',
          'They are the same letter name, because one is exactly double the other, but not the same height.',
          'Loudness is the size of each vibration, not its rate.',
        ],
      },
      {
        prompt: 'You hit the same drum harder and it sounds louder. What has changed in the air?',
        options: [
          'It repeats more often',
          'Each push is bigger',
          'The sound travels faster',
          'Nothing, you only pay more attention',
        ],
        answer: 1,
        explain: 'Loudness is how far the air is pushed each time. The rate stays where it was.',
        because: [
          'That would make it higher, not louder.',
          '',
          'Loud and soft sounds cross a room at the same speed. If they did not, music would arrive scrambled at the back of a hall.',
          'The eardrum really does move further.',
        ],
      },
      {
        prompt: 'An insect beats its wings evenly, 220 times a second. What do you hear?',
        options: [
          '220 separate taps',
          'A steady note, the A below middle C',
          'Nothing, wings are too light to make a sound',
          'A hiss with no pitch',
        ],
        answer: 1,
        explain:
          'It repeats evenly and fast enough, so it is a note, whatever is doing the moving. 220 Hz is the A below middle C.',
        because: [
          'Above about 30 a second the ear can no longer keep the taps apart.',
          '',
          'Light things move little air, so it is quiet, but you have heard a mosquito.',
          'A hiss is a movement that never repeats. A steady wing beat does.',
        ],
      },
      {
        prompt: 'A record player turns 6 percent too fast. What happens to the music?',
        options: [
          'The beat gets faster and the notes stay where they are',
          'The beat gets faster and every note sounds higher',
          'The notes get higher and the beat stays where it is',
          'It gets louder',
        ],
        answer: 1,
        explain:
          'The groove passes the needle faster, so everything in it happens more often in a second: the beats, and the vibrations inside each note. Both rise together.',
        because: [
          'The vibrations are cut into the same groove as the beats, so they speed up too.',
          '',
          'The beats are cut into the same groove as the vibrations, so they speed up too.',
          'The wiggles in the groove are no bigger than before, only quicker.',
        ],
      },
    ],
    limits:
      'The limit of about 30 a second is not a sharp one. In listening tests, a tune made of ever lower notes stopped being recognisable as a tune at around 30 Hz, and for some kinds of sound the limit lay higher.',
    sources: [
      {
        text: 'Pressnitzer, Patterson and Krumbholz (2001), The lower limit of melodic pitch',
        doi: '10.1121/1.1359797',
      },
    ],
    builds: [],
  },
  {
    id: 'octave',
    title: 'Why note names repeat: the octave',
    short: 'Octave',
    gist: 'Doubling the frequency gives the same note, higher.',
    opening:
      'A child and a man with a deep voice sing the same tune together. The child’s vibrations are about twice as fast, so by the last lesson these are quite different notes. Yet everybody would say that the two are singing the same thing. Why?',
    steps: [
      {
        title: 'A real tone is many tones at once',
        text: [
          'Pluck a string and it swings as a whole. At the same time it swings in two halves, in three thirds, in four quarters, because its ends are tied down and only movements that are still at both ends can last. The halves swing twice as fast as the whole, the thirds three times as fast, and so on.',
          'So a string tuned to 220 Hz gives out 220, 440, 660, 880, 1100 Hz and more, all together. This family, at 1, 2, 3, 4, 5 times the lowest, is called its *harmonics*. A flute or a voice has the same kind of family. Anything that repeats evenly 220 times a second can only be built from parts that fit a whole number of times into each repeat.',
        ],
        demo: 'partials',
        hint: 'Switch harmonics on one at a time and play it again. Do you hear new notes, or one note changing its colour? At the end, switch off the lowest one.',
        after: [
          'Most people hear one note that gets fuller. The ear takes in the whole family and hands you a single answer: the rate at which the pattern as a whole repeats. That is also why the note does not jump when the lowest member is missing. The pattern still repeats 220 times a second.',
        ],
      },
      {
        title: 'Twice as fast brings nothing new',
        guess: {
          prompt:
            'One string gives out 220, 440, 660, 880, 1100, 1320 and so on. A second one vibrates exactly twice as fast. How many of its harmonics are missing from the first string’s family?',
          options: ['All of them', 'Every second one', 'None of them', 'Only the lowest'],
          answer: 2,
        },
        text: [
          'The second string gives out 440, 880, 1320, 1760. Look for them in the first list: every one is already there. The higher note adds no new frequency at all. It only makes some of those that were sounding stronger.',
        ],
        demo: 'overlap',
        hint: 'Each line is a harmonic. Start with the octave: every line of the upper note stands on a line of the lower one. Then choose the uneven pair, count again, and play both.',
        after: [
          'That is why the two melt into almost one sound. Only whole-number multiples fit like this, and 2 is the smallest, so it fits best: half of all the lower note’s harmonics are shared.',
        ],
      },
      {
        title: 'So a note and its double share a name',
        text: [
          'In the music you are learning, a note and its double are treated as the same note, lower and higher. 220, 440 and 880 are all called A. The distance from a note to its double is called an *octave*.',
          'That is why seven letters are enough. They run A B C D E F G and start again, and the second A vibrates exactly twice as fast as the first. To tell the copies apart, each gets a number: A3 is 220, A4 is 440, A5 is 880. The number goes up at every C.',
        ],
      },
      {
        title: 'Distances in music multiply',
        guess: {
          prompt: 'From A at 220 up one octave is 440. What is one more octave up?',
          options: ['660', '880', '1320', '4400'],
          answer: 1,
        },
        text: [
          'Adding another 220 would give 660, and that is not an A. The octave above 440 is its double, 880. The octave from 110 to 220 is 110 Hz wide and the one from 880 to 1760 is 880 Hz wide, and to the ear both are the same distance.',
          'Keep this one. It holds for every distance in music: the ear compares by multiplying, not by adding. The next lesson builds the whole keyboard out of it.',
        ],
      },
    ],
    chain: [
      'Anything that repeats evenly is built from harmonics at 1, 2, 3, 4 times its basic rate, and so on.',
      'The harmonics of a note twice as fast are all in the lower note already.',
      'So the two blend into almost one sound, and they share one name.',
      'That distance is the octave. Going up by octaves means doubling, not adding.',
    ],
    say: {
      prompt:
        'A friend asks why a piano has so many keys called C if they all sound different. What do you say?',
      points: [
        'A tone contains a whole family of faster vibrations: 2, 3, 4 times its own rate and more',
        'A note twice as fast has a family that is already inside the lower one',
        'So together they sound almost like one note, and they are given the same name',
        'Each C vibrates twice as fast as the C below it',
      ],
    },
    questions: [
      {
        prompt: 'Middle C is about 262 Hz. About what frequency is the C one octave above it?',
        options: ['349 Hz', '392 Hz', '523 Hz', '786 Hz'],
        answer: 2,
        explain: 'An octave doubles the frequency: 262 times 2 is about 523.',
        because: [
          'That is one and a third times as fast: the F above middle C.',
          'That is one and a half times as fast: the G above middle C.',
          '',
          'That is three times as fast: an octave and then a fifth more.',
        ],
      },
      {
        prompt: 'Which of these notes has all its harmonics inside a note of 100 Hz?',
        options: ['One of 130 Hz', 'One of 150 Hz', 'One of 200 Hz', 'One of 250 Hz'],
        answer: 2,
        explain: '200, 400, 600 and so on are all whole multiples of 100, so every one is there.',
        because: [
          '130, 260 and 390 are not multiples of 100. They first meet at 1300.',
          '150 is not a multiple of 100, though 300 is: every second harmonic matches.',
          '',
          '250 is not a multiple of 100, though 500 is: every second harmonic matches.',
        ],
      },
      {
        prompt:
          'A tiny speaker can make nothing below 150 Hz. A bass plays a 100 Hz note through it, and you still hear the right note. How?',
        options: [
          'The speaker makes 100 Hz after all, only quietly',
          'Its harmonics at 200, 300, 400 still repeat 100 times a second together',
          'You are remembering what a bass sounds like',
          'The note jumps up an octave and nobody notices',
        ],
        answer: 1,
        explain:
          'The pattern made by 200, 300 and 400 together repeats 100 times a second, and that is the rate the ear reports.',
        because: [
          'It really cannot. The note does not need it to.',
          '',
          'It works with sounds you have never heard before too.',
          'With 300 in the mix it cannot be the 200 Hz note: 300 does not belong to that family.',
        ],
      },
      {
        prompt: 'Going up three octaves multiplies the frequency by how much?',
        options: ['3', '6', '8', '9'],
        answer: 2,
        explain: 'Double, double and double again: 2 times 2 times 2 is 8.',
        because: [
          'That is adding once per octave. Octaves multiply.',
          'That is 2 added three times. Each octave doubles what is already there.',
          '',
          'That is 3 times 3. Each octave is times 2.',
        ],
      },
    ],
    limits:
      'The shared harmonics are physics. Calling the two *the same note* is, at least in part, something we learn. When the Tsimane’, a people of the Bolivian Amazon who hear little Western music, sang back tones that lay outside their own range, they did not move them by whole octaves the way people in the United States did.',
    sources: [
      {
        text: 'Jacoby and others (2019), Universal and non-universal features of musical pitch perception revealed by singing',
        doi: '10.1016/j.cub.2019.08.020',
      },
    ],
    builds: ['sound'],
  },
  {
    id: 'semitone',
    title: 'Why there are twelve notes',
    short: '12 notes',
    gist: 'The octave is cut into 12 equal steps called semitones.',
    opening:
      'Between a note and its octave there are endless frequencies, and a violinist can play any of them. A piano offers you exactly twelve, and so does a guitar. Why not ten, which would be easier to count?',
    steps: [
      {
        title: 'Equal steps have to multiply',
        guess: {
          prompt:
            'You cut the octave from 220 to 440 Hz into twelve equal steps. What should “equal” mean?',
          options: [
            'Every step adds the same number of hertz',
            'Every step multiplies by the same number',
          ],
          answer: 1,
        },
        text: [
          'Adding means 220 shared by 12, about 18 Hz a step. It looks fair and sounds wrong: the first step is wide and the last one narrow, because 18 on top of 220 is a lot and 18 on top of 420 is little.',
        ],
        demo: 'add-or-multiply',
        hint: 'Play both ladders. Which one climbs evenly?',
        after: [
          'The octave has already shown that the ear compares by multiplying. So every step has to multiply by the same number, and twelve of them have to make a doubling. That number is the twelfth root of 2, about 1.0595. One step up is about 6 percent faster, wherever you start. It is called a *semitone*.',
        ],
      },
      {
        title: 'After the octave, the fifth blends best',
        text: [
          'So far ten steps would do as well as twelve. What settles it is that we want some of the notes to blend with each other. After 2 to 1, the next simplest ratio is 3 to 2: the upper note vibrates three times while the lower one vibrates twice.',
          'Take 200 and 300 Hz. The first has harmonics at 200, 400, 600, 800, 1000 and 1200. The second has 300, 600, 900 and 1200. They meet at 600 and again at 1200. This distance is called a *fifth*, and much of Western harmony is built on it.',
        ],
        demo: 'overlap-fifth',
        hint: 'Count the lines the two notes share, then play them together. Compare with the pair a semitone apart.',
      },
      {
        title: 'Twelve fifths bring you home',
        text: [
          'Go up a fifth from any note, then a fifth from there, and so on. Whenever you pass the octave, drop back down by one: halve the frequency, and the name stays the same. You keep landing on new notes. After twelve fifths you land almost exactly where you began.',
        ],
        demo: 'fifths',
        hint: 'Add one fifth at a time and watch the marks fill the octave. Look at how evenly they lie when there are five of them, when there are seven, and when there are twelve.',
        after: [
          'Twelve fifths multiply the frequency by 129.7. Seven octaves multiply it by 128. The two miss each other by about a quarter of a semitone, and that is close enough to bend into place. With five marks and with seven they also lie fairly evenly, with only two sizes of gap, and both of those are real scales: the five-note one that folk tunes love, and the seven letters.',
        ],
      },
      {
        title: 'Twelve equal steps hit the fifth almost perfectly',
        guess: {
          prompt:
            'With twelve equal steps, how far is the seventh step from a true fifth of 3 to 2?',
          options: [
            'Exactly on it',
            'About 2 hundredths of a semitone off',
            'About a quarter of a semitone off',
            'Half a semitone off',
          ],
          answer: 1,
          inOrder: true,
        },
        text: [
          'Seven equal steps multiply the frequency by 1.4983. A true fifth is 1.5. The difference is about one part in nine hundred, 2 hundredths of a semitone, and hardly anybody can hear it.',
        ],
        demo: 'divide',
        hint: 'Choose another number of steps and see how close its best fifth comes. Try ten, eleven and nineteen.',
        after: [
          'With ten steps the nearest fifth is 18 hundredths of a semitone out. With eleven it is 47. You have to go up to 29 steps before an equal division does better than twelve, and nobody wants 29 keys to an octave. That is the answer to the question at the top: twelve is by far the smallest number of equal steps that holds a fifth nearly as good as the real thing.',
        ],
      },
      {
        title: 'What it costs',
        text: [
          'It is not free. The next simple ratio, 5 to 4, is a sweet one, the major third. It should be 1.25, and four equal steps give 1.26, about 14 hundredths of a semitone too wide. Every piano and every guitar carries that small sourness in every key, and we have grown used to it.',
          'A hundredth of a semitone has a name of its own, a *cent*. When the app says that you are 12 cents sharp, you are about an eighth of a semitone too high.',
        ],
      },
    ],
    chain: [
      'The ear compares by multiplying, so equal steps multiply by the same number.',
      'After the octave (2 to 1), the distance that blends best is the fifth (3 to 2).',
      'Stacked fifths come back almost exactly to where they started after twelve of them.',
      'So twelve equal steps contain a nearly perfect fifth, and no smaller number does.',
      'One step multiplies the frequency by about 1.06. It is called a semitone.',
    ],
    say: {
      prompt: 'Why twelve? Explain it without falling back on “because the piano has twelve keys”.',
      points: [
        'Equal steps means multiplying by the same number each time, because the ear compares that way',
        'We want the fifth, 3 to 2, because after the octave it blends best',
        'Twelve is by far the smallest number of equal steps that lands almost exactly on a fifth',
        'The price is small errors elsewhere, for instance in the major third',
      ],
    },
    questions: [
      {
        prompt: 'How many semitones make one octave?',
        options: ['7', '8', '10', '12'],
        answer: 3,
        explain:
          'Twelve equal steps make the doubling. The seven letters are a choice of seven out of those twelve.',
        because: [
          'Seven is the number of letter names, and the number of semitones in a fifth.',
          'Eight is what you get counting letters from C to C with both ends included. That is where the word octave comes from.',
          'Ten steps would work as a ladder, but none of them would land near a fifth.',
          '',
        ],
      },
      {
        prompt:
          'One semitone up from 440 Hz adds about 26 Hz. What does one semitone up from 880 Hz add?',
        options: ['About 13 Hz', 'About 26 Hz', 'About 52 Hz', 'About 440 Hz'],
        answer: 2,
        explain:
          'A semitone is about 6 percent, wherever you start. 6 percent of twice as much is twice as much.',
        because: [
          'It grows with the note, it does not shrink.',
          'That would be adding the same amount. Equal steps multiply.',
          '',
          'That would be half an octave’s worth in one step.',
        ],
      },
      {
        prompt: 'What is wrong with cutting the octave into ten equal steps?',
        options: [
          'Ten steps cannot reach the octave exactly',
          'None of the ten lands close to a 3 to 2 fifth',
          'Ten notes are too few to make a tune',
          'The steps would not sound equal',
        ],
        answer: 1,
        explain:
          'You can cut an octave into any number of equal steps. With ten, the nearest one to a fifth is about 18 hundredths of a semitone off, so the notes blend worse.',
        because: [
          'Any number can: take the tenth root of 2 and use it ten times.',
          '',
          'Many tunes need only five notes.',
          'They would, as long as each multiplies by the same number.',
        ],
      },
      {
        prompt: 'Two semitones up multiplies the frequency by about how much?',
        options: ['1.06', '1.12', '1.5', '2'],
        answer: 1,
        explain: 'Once 1.0595 and again 1.0595 is about 1.12: some 12 percent faster.',
        because: [
          'That is one semitone.',
          '',
          'That is a fifth, seven semitones.',
          'That is an octave, twelve semitones.',
        ],
      },
    ],
    limits:
      'Twelve is a choice with good reasons, not a law of nature. Persian and Arabic music use steps that fall between the piano’s keys, much Indonesian gamelan music divides the octave quite differently, and for centuries European keyboards were tuned unequally on purpose. Equal steps won because they let one instrument play in every key.',
    builds: ['octave'],
  },
  {
    id: 'interval',
    title: 'Intervals: steps and jumps',
    short: 'Interval',
    gist: 'The distance between two notes, counted in semitones.',
    opening:
      'Hum the start of any tune you know. Now start it from a different note. Every single note has changed, and it is still the tune. So what you had in your memory was never the notes.',
    steps: [
      {
        title: 'What you remember is the distances',
        text: [
          'What stayed the same is how far each note lies from the one before. That distance is called an *interval*. Because the ear compares by multiplying, an interval is a ratio: a fifth up is one and a half times as fast, whether you start at 100 Hz or at 1000.',
        ],
      },
      {
        title: 'There are two ways to count it',
        guess: {
          prompt: 'C to E is called a third. How many letters is E away from C?',
          options: ['One', 'Two', 'Three', 'Four'],
          answer: 1,
          inOrder: true,
        },
        text: [
          'E is two letters on, and yet it is a *third*, because the counting includes both ends: C, D, E. C to D is a second, C to G a fifth, C to the next C an octave, which only means “eighth”. It takes getting used to. It is the reason why two thirds on top of each other make a fifth and not a sixth: the note in the middle is counted twice.',
          'Letters are not evenly spaced, so one number can hide two sizes. C to E is four semitones and D to F is three, and both are thirds. That is why there is a second count, in semitones. Four is a *major* third, three a *minor* third. The letters say how an interval is written. The semitones say how it sounds.',
        ],
        demo: 'interval',
        hint: 'Widen the gap one semitone at a time. Listen to both notes together and notice which gaps are calm and which are restless.',
      },
      {
        title: 'Some distances blend and some rub',
        text: [
          'What you just heard follows the ratios. An octave is 2 to 1, a fifth 3 to 2, a fourth 4 to 3, a major third 5 to 4, a minor third 6 to 5. The smaller the numbers, the more harmonics the two notes share. Where harmonics do not meet but come close, they get in each other’s way, and you hear a fast flutter, a roughness.',
        ],
        demo: 'overlap',
        hint: 'Go through the pairs from the octave down to the semitone. Count the shared lines first, then play them.',
        after: [
          'Rough is not the same as bad. A rough interval sounds as if it wants to go somewhere, and music needs places like that as much as it needs places to rest.',
        ],
      },
      {
        title: 'Steps hold a tune together, jumps make it stand out',
        text: [
          'Moving to the next letter is a *step*, one or two semitones. Anything wider is a *jump*. Tunes move mostly in steps, which are easy on the voice because it has little to re-tune. A jump costs something, so the ear marks it, and it is often the bit of a song you remember.',
          'There is a pattern in it too. In a large collection of Western melodies small moves went down more often than up, and large ones up more often than down. Tunes tend to leap up and walk back down.',
        ],
      },
      {
        title: 'You learn them the way you learn colours',
        text: [
          'Every interval has a look of its own, so to speak, and nobody learns it from the definition. You learn it by meeting it often next to others that are nearly the same. So begin with ones that lie far apart (second, fifth, octave) and leave the fine differences for later. The ear games go in that order.',
        ],
      },
    ],
    chain: [
      'A tune is remembered as distances between notes, not as the notes.',
      'A distance is a ratio of frequencies. It is called an interval.',
      'Counting letters, both ends included, gives its name. Counting semitones gives its size.',
      'Simple ratios share many harmonics and blend. Others rub, and seem to want to move.',
      'Most moves in a tune are steps. Jumps are rarer and stand out.',
    ],
    say: {
      prompt:
        'Why can you start a song on any note and it is still the same song? And why do two notes sometimes blend and sometimes grate?',
      points: [
        'The song is the pattern of distances, and those do not change when everything moves together',
        'A distance is a ratio, so it is the same size anywhere on the keyboard',
        'Notes in a simple ratio share harmonics and blend',
        'Notes whose harmonics nearly meet flutter against each other and sound rough',
      ],
    },
    questions: [
      {
        prompt: 'How many semitones is it from C up to the G above?',
        options: ['4', '5', '7', '8'],
        answer: 2,
        explain:
          'C sharp, D, D sharp, E, F, F sharp, G: seven. The same seven that came closest to 3 to 2.',
        because: [
          'Four semitones up is E, the major third. Perhaps you counted white keys: D, E, F, G.',
          'Five semitones up is F. Fifth is the count of letters, C D E F G, not of semitones.',
          '',
          'Eight comes from counting C itself. Count the moves, not the keys.',
        ],
      },
      {
        prompt: 'What is the interval from C up to the next A called?',
        options: ['A fifth', 'A sixth', 'A seventh', 'An octave'],
        answer: 1,
        inOrder: true,
        explain: 'Count the letters with both ends: C, D, E, F, G, A. That is six.',
        because: [
          'That is the number of moves. The name counts both ends.',
          '',
          'That would be C to B.',
          'That would be C to C.',
        ],
      },
      {
        prompt: 'A third with another third on top: how wide is the whole thing?',
        options: ['A fourth', 'A fifth', 'A sixth', 'A seventh'],
        answer: 1,
        inOrder: true,
        explain:
          'C to E, then E to G: from C to G is a fifth. The E in the middle is counted in both thirds.',
        because: [
          'Try it with letters: C, then E, then G.',
          '',
          'That is 3 and 3 added. The shared note in the middle has been counted twice.',
          'Try it with letters: C, then E, then G.',
        ],
      },
      {
        prompt: 'Which pair of notes shares the most harmonics?',
        options: [
          'Two notes in the ratio 3 to 2',
          'Two notes in the ratio 2 to 1',
          'Two notes in the ratio 5 to 4',
          'Two notes a semitone apart',
        ],
        answer: 1,
        explain:
          'The smaller the numbers, the more they share. At 2 to 1, everything in the upper note is already in the lower one.',
        because: [
          'A fifth is the runner-up: every second harmonic of the upper note is shared.',
          '',
          'A major third shares every fourth harmonic of the upper note.',
          'These nearly meet everywhere and exactly meet almost nowhere, which is why they rub.',
        ],
      },
    ],
    limits:
      'Roughness is in the sound. Whether you find it unpleasant is partly upbringing. The Tsimane’ of the Bolivian Amazon, who have little contact with Western music, heard the difference between smooth and rough chords perfectly well and rated both as equally pleasant.',
    sources: [
      {
        text: 'Plomp and Levelt (1965), Tonal consonance and critical bandwidth',
        doi: '10.1121/1.1909741',
      },
      {
        text: 'McDermott and others (2016), Indifference to dissonance in native Amazonians reveals cultural variation in music perception',
        doi: '10.1038/nature18635',
      },
      {
        text: 'Vos and Troost (1989), Ascending and descending melodic intervals',
        doi: '10.2307/40285439',
      },
    ],
    builds: ['semitone'],
  },
  {
    id: 'cents',
    title: 'Measuring pitch in cents',
    short: 'Cents',
    gist: 'A cent is a hundredth of a semitone. It lets pitch be measured without assuming a scale.',
    opening:
      'One singer is 5 Hz too low on a deep note. Another is 5 Hz too low on a high one. The first sounds badly out of tune, and nobody notices the second. The error is the same number. What is wrong with the number?',
    steps: [
      {
        title: 'Hertz is the wrong ruler for the ear',
        text: [
          'A semitone at 100 Hz is 6 Hz wide. At 1000 Hz it is 60. So 5 Hz is nearly a whole semitone down there, and less than a tenth of one up here. The ear works with ratios, and a ruler marked in hertz gets denser and denser as you go down.',
        ],
      },
      {
        title: 'A cent is a step that is the same size everywhere',
        text: [
          'So cut each semitone into a hundred equal parts, equal in the sense of the ear: every part multiplies by the same number. Each part is a *cent*. A semitone is 100 cents, an octave is 1200, and that is so at the bottom of the keyboard and at the top.',
          'To measure a distance between two frequencies, ask how many doublings lie between them and multiply by 1200. From 440 to 880 is one doubling: 1200 cents. From 200 to 300 is 0.585 of a doubling: 702 cents. (The number of doublings has a name in mathematics, the logarithm to base 2.)',
          'Those 702 cents are a true fifth. The piano’s is 700. Now you can say exactly how far out it is: 2 cents.',
        ],
      },
      {
        title: 'How small a difference can you hear?',
        guess: {
          prompt:
            'In a study of people who had never been trained to do this, classical musicians and non-musicians had to say which of two tones was higher. How much larger a difference did the non-musicians need?',
          options: ['About the same', 'Twice as large', 'More than six times as large'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'More than six times. But when some of the non-musicians went on practising, between four and eight hours were enough to bring them level. Fine hearing is far more a skill than a gift.',
        ],
        demo: 'cents',
        hint: 'Pull the second tone away a few cents at a time and notice when you first hear two notes instead of one. Then play them together.',
        after: [
          'Together is a different matter. Two tones that nearly agree drift in and out of step, and you hear the loudness beat. The number of beats a second is exactly the difference in hertz. This is how pianos were tuned long before there were machines for it.',
        ],
      },
      {
        title: 'Cents can describe what a piano cannot play',
        text: [
          'Not all music lives on twelve steps. Persian classical music has steps between a semitone and a whole tone. One scholar who measured them, Hormoz Farhat, gives two kinds, roughly 125 to 145 cents and 150 to 170, and stresses that they are flexible and not fixed. The sign that lowers a note by about a quarter tone is called *koron*, and the one that raises it is called *sori*.',
          'Round such a note to the nearest piano key and you have thrown away the very thing that makes it what it is. So the app keeps what it hears in hertz and cents, and names a piano key only at the last moment, where a name is wanted.',
        ],
      },
    ],
    chain: [
      'The ear hears ratios, so the same error in hertz is large on a low note and tiny on a high one.',
      'A cent is one hundredth of a semitone, cut so that it is the same size to the ear everywhere.',
      'An octave is 1200 cents, a true fifth 702, the piano’s fifth 700.',
      'Nothing about a cent assumes a piano, so notes between the keys can be measured too.',
    ],
    say: {
      prompt:
        'The app tells you that you sang 30 cents flat. What does that mean, and why does it not tell you hertz?',
      points: [
        'It means a bit less than a third of a semitone too low',
        'The same number of hertz means something different on a low and on a high note',
        'Cents follow ratios, as the ear does, so they mean the same everywhere',
        'They do not assume the piano’s twelve notes',
      ],
    },
    questions: [
      {
        prompt: 'How many cents are there in one octave?',
        options: ['100', '120', '1000', '1200'],
        answer: 3,
        explain: 'Twelve semitones of 100 cents each.',
        because: [
          'That is one semitone.',
          'Twelve semitones, but each has a hundred cents and not ten.',
          'That would be ten semitones.',
          '',
        ],
      },
      {
        prompt: 'A true fifth is 702 cents. The piano’s fifth is 700. What does that tell you?',
        options: [
          'The piano’s fifth is a hair too narrow',
          'The piano’s fifth is a hair too wide',
          'The piano is out of tune by two semitones',
          'Nothing, cents cannot be compared like that',
        ],
        answer: 0,
        explain:
          'It falls 2 cents short, a fiftieth of a semitone. That is the small error twelve equal steps make on purpose.',
        because: [
          '',
          '700 is less than 702, so it falls short.',
          'Two *cents*, not two semitones. A semitone is a hundred of them.',
          'They can. That is what they are for.',
        ],
      },
      {
        prompt: 'A note is 10 Hz off. On which note does it sound worst?',
        options: [
          'A low one, near 100 Hz',
          'A middle one, near 400 Hz',
          'A high one, near 2000 Hz',
          'It sounds equally bad on all of them',
        ],
        answer: 0,
        inOrder: true,
        explain: 'At 100 Hz, 10 Hz is well over a semitone. At 2000 Hz it is under a tenth of one.',
        because: [
          '',
          'There it is a bit less than half a semitone. Bad, but not the worst.',
          'There it is about 9 cents, and most people would miss it.',
          'Equal in hertz is not equal to the ear.',
        ],
      },
      {
        prompt: 'A step of 135 cents is...',
        options: [
          'smaller than a semitone',
          'exactly a semitone',
          'between a semitone and a whole tone',
          'larger than a whole tone',
        ],
        answer: 2,
        inOrder: true,
        explain:
          'A semitone is 100 cents and a whole tone 200. On a piano there is no key for it, and in Persian music there is a use for it.',
        because: [
          'A semitone is 100 cents.',
          'A semitone is 100 cents.',
          '',
          'A whole tone is 200 cents.',
        ],
      },
    ],
    sources: [
      {
        text: 'Micheyl and others (2006), Influence of musical and psychoacoustical training on pitch discrimination',
        doi: '10.1016/j.heares.2006.05.004',
      },
      {
        text: 'Farhat (1990), The Dastgah Concept in Persian Music',
        doi: '10.1017/cbo9780511470233',
      },
    ],
    builds: ['semitone'],
  },
];
