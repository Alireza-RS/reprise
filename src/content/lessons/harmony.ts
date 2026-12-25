import type { Lesson } from './types';

// Scales, keys, chords: which notes go together, and why one of them is home.

export const HARMONY_LESSONS: Lesson[] = [
  {
    id: 'scale',
    title: 'The major scale',
    short: 'Scale',
    gist: 'One pattern of whole and half steps, started from any note.',
    opening:
      'Play the white keys from C up to the next C, and it sounds complete. Play them from D up to the next D, and it sounds like something else. They are the same seven keys. What changed?',
    steps: [
      {
        title: 'A scale is a choice',
        text: [
          'Twelve notes are more than a tune wants. If all of them turn up equally often, none of them means anything in particular. So most music picks a smaller set and mostly stays inside it. Lined up from low to high, such a set is a *scale*, a ladder inside the octave.',
        ],
      },
      {
        title: 'Seven notes that lean on each other',
        text: [
          'Stack fifths, the best blend after the octave: F C G D A E B. Seven notes, and each has a neighbour in the stack that it blends with. Push them all into one octave and sort them, starting from C: C D E F G A B. That is the major scale of C, the white keys.',
        ],
        demo: 'chain',
        hint: 'Stop after seven notes and look at the keyboard. Which gaps are wide and which are narrow?',
      },
      {
        title: 'Two sizes of step make the pattern',
        text: [
          'Sorted, the seven are not evenly spaced. A *whole step* is two semitones, a *half step* one. From C the ladder goes: whole, whole, half, whole, whole, whole, half. That adds up to 2 and 2 and 1 and 2 and 2 and 2 and 1: twelve, one octave.',
          'The unevenness is useful. If all steps were the same size, no note would sound different from the others. The two half steps are landmarks for the ear, just as the gaps between the black keys are for the eye.',
          'This also answers the question at the top. Start from D, and the half steps come after the second and the sixth note instead of after the third and the seventh. Same keys, other pattern, other scale. A scale is not the keys. It is the pattern, measured from the note it starts on.',
        ],
      },
      {
        title: 'Keep the pattern and you can start anywhere',
        guess: {
          prompt:
            'Build the major pattern from G. The white keys G A B C D E fit so far. The next step has to be a whole one. Which key is that?',
          options: ['F', 'F sharp', 'G', 'A flat'],
          answer: 1,
        },
        text: [
          'From E, a whole step is two semitones. F is only one away, so you need the black key above it, F sharp. Then a half step takes you home to G, as it should.',
          'That is all that sharps and flats in a scale are for. They are neither decoration nor difficulty. They are what you have to press to get the same pattern from another starting note.',
        ],
        demo: 'scale',
        hint: 'Pick a starting note and compare the row of steps: it never changes. The keys do.',
      },
      {
        title: 'Every letter once',
        text: [
          'F sharp and G flat are the same key. Why is it called F sharp in G major? Because a scale uses each letter exactly once, so that each note gets a line or a space of its own on the staff. G A B C D E F♯ has all seven letters. With G flat there would be two kinds of G and no F.',
        ],
      },
    ],
    chain: [
      'A scale is a small set of notes chosen from the twelve.',
      'Seven stacked fifths, sorted into one octave, give the major scale.',
      'Its steps are uneven: whole, whole, half, whole, whole, whole, half.',
      'The pattern is the scale. Start it elsewhere, and black keys are what keep it intact.',
      'Each letter is used once, and that decides between a sharp and a flat.',
    ],
    say: {
      prompt: 'Why does C major have no black keys while G major has one?',
      points: [
        'A major scale is a pattern of steps: whole, whole, half, whole, whole, whole, half',
        'From C the white keys happen to have exactly that pattern',
        'From G the seventh note would come out a semitone too low, so F becomes F sharp',
        'The black key is there to keep the pattern the same',
      ],
    },
    questions: [
      {
        prompt: 'The major scale from G runs G A B C D E ? G. Which note keeps the pattern?',
        options: ['F', 'F sharp', 'G flat', 'E sharp'],
        answer: 1,
        explain:
          'The pattern needs a whole step from E, which is F sharp, then a half step up to G.',
        because: [
          'That is a half step from E and leaves a whole step to G: the two are the wrong way round.',
          '',
          'It is the same key, but then the letter F would be missing and G would come twice.',
          'E sharp is the same key as F.',
        ],
      },
      {
        prompt: 'Where are the two half steps in a major scale?',
        options: [
          'Between 1 and 2, and between 4 and 5',
          'Between 3 and 4, and between 7 and 8',
          'Between 2 and 3, and between 6 and 7',
          'Wherever there is a black key',
        ],
        answer: 1,
        explain: 'In C major that is E to F and B to C, the white keys with nothing in between.',
        because: [
          'Try it in C: C to D and F to G both have a black key between them.',
          '',
          'That is where they fall if you start the white keys from D. It is a scale too, but not the major one.',
          'It is the other way round: a black key between two white ones makes the step a whole one.',
        ],
      },
      {
        prompt: 'The major scale from F runs F G A ? C D E F. Which note is missing?',
        options: ['B', 'B flat', 'A sharp', 'C flat'],
        answer: 1,
        explain: 'After the third note comes a half step: A to B flat. Then a whole step to C.',
        because: [
          'A to B is a whole step, but the pattern asks for a half step here.',
          '',
          'It is the same key, but there would be two kinds of A and no B.',
          'C flat is the same key as B.',
        ],
      },
      {
        prompt: 'Why do the white keys from D to D not sound like a major scale?',
        options: [
          'They contain a wrong note',
          'The half steps fall in other places, counted from D',
          'D is too high to start on',
          'There are only six of them',
        ],
        answer: 1,
        explain:
          'The keys are the same as in C major. Seen from D the pattern is whole, half, whole, whole, whole, half, whole.',
        because: [
          'Every one of them is in C major. No note is wrong by itself.',
          '',
          'The pattern can start on any key.',
          'There are seven, and then D again.',
        ],
      },
    ],
    builds: ['semitone'],
  },
  {
    id: 'key',
    title: 'Key and the resting note',
    short: 'Key',
    gist: 'A tune has a home note. The key is named after it.',
    opening:
      'Sing do, re, mi, fa, so, la, ti, and stop. It is almost unbearable. How can a note that nobody has played be missing?',
    steps: [
      {
        title: 'One note becomes home',
        text: [
          'A tune does not treat its notes alike. One of them gets the long notes, the strong beats and the endings, and the ear keeps count without being asked. After a few bars that note feels like the place where things come to rest. It is called the *tonic*, or simply home.',
          'This has been measured. Listeners heard a few chords and then a single note, and said how well it fitted. The home note came out on top, then the other two notes of its chord, then the rest of the scale, and last the five notes that are not in it.',
        ],
      },
      {
        title: 'Every other note leans',
        guess: {
          prompt: 'In C major, which note pulls towards C most strongly?',
          options: ['D, a whole step above', 'G, a fifth above', 'B, a half step below'],
          answer: 2,
        },
        text: [
          'Once there is a home, every other note is somewhere in relation to it, and some of them cannot stand still. The strongest is the seventh, *ti*. It is a half step below home, very nearly there, and it wants to go up. The fourth note leans in the same way, down a half step on to the third.',
        ],
        demo: 'resolve',
        hint: 'Play the phrase that stops early, and wait for a moment. Then play the one that comes home.',
        after: [
          'This is what much of music is made of: going away, leaning, coming back. A phrase that stops elsewhere sounds like a comma. A phrase that reaches home sounds like a full stop.',
        ],
      },
      {
        title: 'The key names two things at once',
        text: [
          '“C major” says which notes the tune uses, the major scale, and which one of them is home, C. You need both. The seven white keys are the set for C major, and for A minor as well. Only the home tells you which of the two you are in.',
        ],
      },
      {
        title: 'The key signature saves ink',
        guess: {
          prompt:
            'At the start of the line stands one sharp, on the top line of the staff, F. Later you meet an F an octave lower. What do you play?',
          options: ['F', 'F sharp'],
          answer: 1,
        },
        text: [
          'In G major every F has to be F sharp. Instead of writing it each time, you write one sharp at the start of each line, on the place for F, and it holds for every F, high or low, to the end of the piece. That is the *key signature*.',
          'Nothing there: C major or A minor. One sharp: G major or E minor. One flat: F major or D minor.',
        ],
      },
      {
        title: 'One fifth up, one sharp more',
        text: [
          'Go up a fifth from C and you are in G, with one sharp. Another fifth, D, has two. A has three. It is the stack of fifths again. C major is F C G D A E B. Move the whole window up by one, and F drops out at the bottom while F sharp comes in at the top. All the other six notes stay.',
          'That is why tunes slip so easily into the key a fifth away. It is nearly the same place.',
        ],
      },
    ],
    chain: [
      'A tune favours one note until it feels like home: the tonic.',
      'Other notes lean towards it, most of all the one a half step below.',
      'A key is a set of notes together with a home among them.',
      'The key signature lists the black keys that set needs, once for the whole line.',
      'Keys a fifth apart differ in one single note.',
    ],
    say: {
      prompt: 'What does it mean when somebody says that a song is “in G”?',
      points: [
        'G is the note where the song comes to rest',
        'The other notes come from the scale built on G',
        'Some of them pull towards G, most of all F sharp just below it',
        'The key signature shows one sharp, because that scale needs F sharp',
      ],
    },
    questions: [
      {
        prompt: 'A tune in C major most often ends on which note?',
        options: ['C', 'D', 'F', 'B'],
        answer: 0,
        explain: 'C is the tonic of C major, the note where the tune comes to rest.',
        because: [
          '',
          'D sits right above home and leans back down to it.',
          'F leans down to E.',
          'B is the note that wants to move most of all. Ending there leaves everybody hanging.',
        ],
      },
      {
        prompt:
          'A piece uses only white keys, and every phrase comes to rest on A. Which key is it in?',
        options: ['C major', 'A major', 'A minor', 'It has no key'],
        answer: 2,
        explain: 'The notes alone allow C major or A minor. The home decides, and it is A.',
        because: [
          'The notes fit, but the home does not.',
          'A major needs three black keys: C sharp, F sharp and G sharp.',
          '',
          'It rests on one note again and again. That is what having a key means.',
        ],
      },
      {
        prompt: 'How many notes does G major not share with C major?',
        options: ['None', 'One', 'Two', 'Five'],
        answer: 1,
        inOrder: true,
        explain: 'Only F and F sharp differ. The other six are the same.',
        because: [
          'Then the pattern of steps would be broken in one of them.',
          '',
          'Two is the difference between C major and D major.',
          'Five is the number of black keys.',
        ],
      },
      {
        prompt: 'What does one sharp at the start of a line tell you?',
        options: [
          'The first note is sharp',
          'Every F in the piece is played as F sharp',
          'Every note is played a semitone higher',
          'The piece is hard',
        ],
        answer: 1,
        explain: 'It stands on the place for F and holds for every F, high or low.',
        because: [
          'A sharp for a single note stands right in front of that note.',
          '',
          'Then the tune would only be in another key, and there would be no need to write anything.',
          'One sharp is about as easy as it gets.',
        ],
      },
    ],
    sources: [
      {
        text: 'Krumhansl and Kessler (1982), Tracing the dynamic changes in perceived tonal organization',
        doi: '10.1037/0033-295x.89.4.334',
      },
    ],
    builds: ['scale'],
  },
  {
    id: 'mode',
    title: 'Major and minor',
    short: 'Mode',
    gist: 'The third note decides: four semitones above home is major, three is minor.',
    opening:
      'Take a chord of three notes and move the middle one by the smallest step the piano has. The outer two stay. A window seems to close somewhere. How can one semitone do that much?',
    steps: [
      {
        title: 'The third gives it away',
        text: [
          'Major and minor share the notes that carry the most weight: home, the fourth and the fifth. They part at the third. In *major* it lies four semitones above home, C to E. In *minor* it lies three above, C to E flat.',
          'In plain minor the sixth and seventh notes are a semitone lower as well. But the third is the one you hear first, because it sits in the home chord itself.',
        ],
        demo: 'triads',
        hint: 'Switch the middle note back and forth. Listen to the outer two: they do not move at all.',
      },
      {
        title: 'What the ear finds in each',
        text: [
          'The three notes of a major chord vibrate nearly in the ratio 4 to 5 to 6. Those are three neighbours in the harmonics of a single low note, and that note is C again, two octaves down. Everything in the chord points to the same place.',
          'A minor chord is nearly 10 to 12 to 15. Those numbers too belong to the harmonics of one note, but they lie far up in its family, and the note is not C. For C, E flat and G it is an A flat, far below, that nobody is playing. Many theorists hear in this why minor sounds less settled. It is a good story, and not a proven one.',
        ],
        demo: 'overlap-chords',
        hint: 'Compare the lines of the major and the minor chord. Where do two or three of them stand on top of each other?',
      },
      {
        title: 'Is minor sad?',
        guess: {
          prompt:
            'Researchers played major and minor to people in remote villages in Papua New Guinea who had heard little Western music. Did they hear major as the happier one?',
          options: [
            'Yes, clearly',
            'There was hardly any sign of it',
            'They heard it the other way round',
          ],
          answer: 1,
        },
        text: [
          'There was hardly any sign of it. So the feeling is, for a large part, something we have learned. In the West, minor has been put together with sad words and slow tempos for centuries, and children pick that up early.',
          'Other things push at least as hard. Slow, low and quiet sounds sad in major too. A fast dance in minor does not make anybody cry.',
        ],
      },
      {
        title: 'Relatives: the same notes, another home',
        text: [
          'Play the white keys and rest on C: C major. Play the same white keys and rest on A: A minor. Not one note is different. Every major key has such a *relative* minor, three semitones below its home, and the two share a key signature.',
        ],
        demo: 'two-homes',
        hint: 'Both phrases use only white keys. Listen to where each one settles.',
        after: [
          'This is also why anybody who guesses a key from the notes alone, person or program, mixes up relatives. You have to ask where it comes to rest.',
        ],
      },
    ],
    chain: [
      'Major and minor differ first of all in the third: four semitones above home, or three.',
      'A major chord fits the harmonics of its own lowest note. A minor chord does not fit as simply.',
      'That minor is sad is largely learned, and tempo and loudness matter at least as much.',
      'Every major key shares all its notes with a minor key three semitones lower.',
    ],
    say: {
      prompt:
        'How can you tell major from minor, and why are C major and A minor so easy to confuse?',
      points: [
        'Look at the third note above home: four semitones is major, three is minor',
        'C major and A minor use exactly the same seven notes',
        'The difference is which of them the music comes to rest on',
        'Happy and sad are a habit and a hint, not the definition',
      ],
    },
    questions: [
      {
        prompt: 'How many semitones above home is the third note of a minor scale?',
        options: ['2', '3', '4', '5'],
        answer: 1,
        explain: 'Three semitones is the minor third. Four is the major third.',
        because: [
          'That is the second note, the same in both.',
          '',
          'That is major.',
          'That is the fourth note, the same in both.',
        ],
      },
      {
        prompt: 'A chord has the notes D, F and A. Is it major or minor?',
        options: ['Major', 'Minor', 'Neither', 'It depends on the key'],
        answer: 1,
        explain: 'D up to F is three semitones: D sharp, E, F. A minor third, so D minor.',
        because: [
          'For D major the middle note would have to be F sharp, four semitones up.',
          '',
          'It has a third and a fifth above D, so it is one of the two.',
          'The key says what the chord does. What it is, its own notes decide.',
        ],
      },
      {
        prompt: 'Which minor key uses the same notes as G major?',
        options: ['G minor', 'E minor', 'D minor', 'B minor'],
        answer: 1,
        explain: 'Three semitones below G lies E. E minor has one sharp too, F sharp.',
        because: [
          'It has the same home but different notes: two flats.',
          '',
          'That is the relative of F major.',
          'That is the relative of D major. You went up instead of down, and four semitones instead of three.',
        ],
      },
      {
        prompt: 'What tells C major from A minor when both use only the white keys?',
        options: [
          'The tempo',
          'The note on which the music comes to rest',
          'The number of sharps',
          'The highest note',
        ],
        answer: 1,
        explain: 'Same notes, same key signature. Only the home differs.',
        because: [
          'Both can be fast or slow.',
          '',
          'Both have none.',
          'It can be any note in either.',
        ],
      },
    ],
    sources: [
      {
        text: 'Smit, Milne, Sarvasy and Dean (2022), Emotional responses in Papua New Guinea show negligible evidence for a universal effect of major versus minor music',
        doi: '10.1371/journal.pone.0269597',
      },
    ],
    builds: ['key'],
  },
  {
    id: 'chord',
    title: 'Chords',
    short: 'Chords',
    gist: 'A chord takes every other note of the scale: first, third, fifth.',
    opening:
      'Drop your hand on three white keys side by side, and it sounds like an accident. Leave out one key between each, and from almost anywhere it sounds like music. What is so good about skipping?',
    steps: [
      {
        title: 'Every other note',
        text: [
          'Take a scale. Pick a note, skip one, take the next, skip one, take the next: first, third, fifth. From C that is C E G. From G it is G B D. From A it is A C E. Such a group of three is a *triad*, and nearly every chord in a songbook is one, or one with something added.',
          'Skipping matters because neighbours rub. The harmonics of two notes one or two semitones apart nearly meet all the way up, and that flutter is what you hear as roughness. At three or four semitones most of it has gone.',
        ],
      },
      {
        title: 'Why three notes sound like one thing',
        text: [
          'The notes of a major triad vibrate nearly 4, 5 and 6 times in the same stretch of time. Those are neighbours in the family of harmonics of one low note. Your ear has met that family in every single tone it has ever heard, so it takes the three for one thing with one bottom, and that bottom, the *root*, gives the chord its name.',
        ],
        demo: 'overlap-chords',
        hint: 'Look for places where lines from different notes stand on top of each other. Then play it, and try to hear three notes. It takes some effort.',
      },
      {
        title: 'Three chords cover a whole key',
        guess: {
          prompt:
            'Take the triads on C, on F and on G. How many of the seven white-key notes do the three contain together?',
          options: ['Five', 'Six', 'All seven'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'C E G, F A C and G B D: all seven letters are in there. So whatever note a tune in C comes to, at least one of the three contains it. That is why thousands of songs get by with three chords, and why keyboard and guitar books begin with them.',
          'Built on the white keys, those three are major. The triads on D, E and A are minor, and the one on B is neither: its fifth is a semitone too small.',
        ],
      },
      {
        title: 'Chords pull, because their notes do',
        text: [
          'In a tune in C the C chord is home, and the G chord is away. Look at what has to move to get back. G stays. B goes up a half step to C, and that is the leaning note from the lesson on keys. D slips to C or to E. Two small moves, and you are home.',
          'Put an F on top of the G chord and there are two leaning notes, B up to C and F down to E. This is G seven, written G7, and it pulls harder still.',
        ],
        demo: 'chords',
        hint: 'Play C, then G, and wait. Then G7 and wait. Then let it go home.',
      },
      {
        title: 'The same chord in another order',
        text: [
          'C E G, E G C and G C E are all C chords. Turning the notes round is called an *inversion*. The name stays, the colour shifts a little, and the point of it is laziness of the good kind: from C E G to the G chord you can jump, or you can leave G where it is and move two fingers by one key each, to B D G. Good players look for the version that is already under the hand.',
        ],
      },
    ],
    chain: [
      'Take every other note of a scale: first, third and fifth make a triad.',
      'Skipping keeps the notes far enough apart not to rub.',
      'In a major triad they are neighbours in one family of harmonics, so they fuse, with a root.',
      'Three triads, on the first, fourth and fifth notes, hold every note of the key.',
      'The chord on the fifth pulls home, because its third lies a half step below home.',
    ],
    say: {
      prompt:
        'Why can so many songs be played with only three chords, and why does G want to go back to C?',
      points: [
        'The chords on the first, fourth and fifth notes contain all seven notes of the key between them',
        'So one of them always fits the tune',
        'The G chord contains B, a half step below C, and that note leans up',
        'Going home takes only small moves, and the ear hears them coming',
      ],
    },
    questions: [
      {
        prompt: 'Which three notes make a G major chord?',
        options: ['G A B', 'G B D', 'G C E', 'G B flat D'],
        answer: 1,
        explain: 'First, third and fifth of the G major scale: G, B, D.',
        because: [
          'Those are three neighbours. Skip one each time.',
          '',
          'That is a C chord with G at the bottom.',
          'B flat is three semitones above G. That makes it G minor.',
        ],
      },
      {
        prompt: 'You hear a chord with the notes F, A and C. What is it called?',
        options: ['F major', 'F minor', 'A minor', 'C major'],
        answer: 0,
        explain:
          'F is the root: skip G to A, skip B to C. From F to A is four semitones, so it is major.',
        because: [
          '',
          'For F minor the middle note would be A flat.',
          'A minor is A, C and E.',
          'C major is C, E and G.',
        ],
      },
      {
        prompt: 'How many notes do the chords C major and A minor have in common?',
        options: ['None', 'One', 'Two', 'All three'],
        answer: 2,
        inOrder: true,
        explain:
          'C E G and A C E share C and E. That is why one often slides in where you expect the other.',
        because: [
          'Write them out: C E G and A C E.',
          'E is in both as well as C.',
          '',
          'G is only in one of them, and A only in the other.',
        ],
      },
      {
        prompt: 'In a tune in C, why does G7 pull home harder than G?',
        options: [
          'It is louder, because it has more notes',
          'Its added F leans down to E, as well as B leaning up to C',
          'Seven is a lucky number',
          'It contains the note C',
        ],
        answer: 1,
        explain:
          'Two notes, each a half step from where it wants to go, one from below and one from above.',
        because: [
          'One more note hardly makes it louder.',
          '',
          'The seven only says that the added note is the seventh letter counted from G.',
          'G, B, D and F: there is no C in it. That is part of why it is not at rest.',
        ],
      },
    ],
    limits:
      'The numbers 4, 5 and 6 are what the piano comes close to, not what it plays. Its major third is 14 hundredths of a semitone too wide. The chord still fuses, because the ear is generous.',
    builds: ['interval', 'scale'],
  },
  {
    id: 'transpose',
    title: 'Moving a tune to another key',
    short: 'New key',
    gist: 'Shift every note by the same amount and the tune is unchanged.',
    opening:
      'A song lies too high for you. You could strain, or you could give up, or you could move it. But if you change every note in it, how can it still be the same song?',
    steps: [
      {
        title: 'A tune is a list of distances',
        text: [
          'Write a tune down as moves: up 2 semitones, up 2 more, back to the start, up 7. Nothing in that list says where to begin. Start on any key you like, follow it, and the tune comes out. That is why a whole pub can sing the same song without agreeing on a note first.',
        ],
        demo: 'transpose',
        hint: 'Move the phrase up and down. The drawing slides as a whole and never bends.',
      },
      {
        title: 'The same number of semitones for every note',
        guess: {
          prompt: 'You move a tune up by adding 50 Hz to every note. Is it still the same tune?',
          options: ['Yes, every note moved by the same amount', 'No, its distances have changed'],
          answer: 1,
        },
        text: [
          'Adding hertz bends it. 200 and 300 Hz are a fifth apart, 3 to 2. Add 50 to both and you have 250 and 350, which is 7 to 5 and not a fifth at all. The ear compares by multiplying, so everything has to be *multiplied* by the same number, and that is what a fixed number of semitones does. Up two semitones is times 1.12. Down three is times 0.84.',
        ],
        demo: 'add-hertz',
        hint: 'Add more and more hertz and play it. The pale line is the tune as it was.',
      },
      {
        title: 'Home moves along, and the black keys change',
        text: [
          'Move a tune in C up two semitones, and home is D. The scale round it moves too: E becomes F sharp, and B becomes C sharp. That is why a song can be easy under the fingers in one key and awkward in the next, although a listener hears nothing but the same tune a little higher.',
          'It works for chords in the same way. C, F and G become D, G and A. Their roles do not change: home, the fourth, the fifth.',
        ],
      },
      {
        title: 'How far to move it for your voice',
        text: [
          'Take two spans: from the lowest to the highest note of the song, and from the lowest to the highest note you can sing with ease. Slide the first inside the second. If the song spans 12 semitones and you have 17, there are six places where it fits, and one of them puts most of the tune where your voice sounds best.',
          'If the song is wider than you are, no shift will do. Then something has to give: one phrase an octave lower, or another song for now.',
          'When men and women sing together they usually shift by a whole octave without a thought. Then even the letters stay the same.',
        ],
      },
    ],
    chain: [
      'A tune is its pattern of distances, not its particular notes.',
      'Move every note by the same number of semitones, and every distance stays as it was.',
      'In hertz that means multiplying, not adding.',
      'The key, the chords and the black keys move along, and their roles stay.',
      'For a voice, slide the song’s span inside your own.',
    ],
    say: {
      prompt:
        'A song is too high for you. Explain how to move it, and why it will still be the same song.',
      points: [
        'Move every single note down by the same number of semitones',
        'The distances between the notes do not change, and those are what the ear recognises',
        'The home note and the chords move by the same amount',
        'Choose the shift so that the song’s highest and lowest notes lie inside your easy range',
      ],
    },
    questions: [
      {
        prompt:
          'A tune that starts on C is moved up two semitones. What note does it start on now?',
        options: ['B', 'C sharp', 'D', 'E'],
        answer: 2,
        explain: 'Two semitones above C: C sharp, then D.',
        because: [
          'That is one semitone down.',
          'That is one semitone up.',
          '',
          'That is four semitones up. Two white keys, but two whole steps.',
        ],
      },
      {
        prompt: 'The notes C, E and G are all moved up five semitones. What are they now?',
        options: ['F, A and C', 'G, B and D', 'F, G and C', 'D, F sharp and A'],
        answer: 0,
        explain: 'Five up from C is F, from E is A, from G is C. A C chord has become an F chord.',
        because: [
          '',
          'That is seven semitones up.',
          'Check the middle one: five up from E is A.',
          'That is two semitones up.',
        ],
      },
      {
        prompt: 'Why does adding 100 Hz to every note spoil a tune?',
        options: [
          'It makes it too high to hear',
          'The ear goes by ratios, and adding changes them',
          'It makes the tune louder',
          'It does not, adding is exactly how you transpose',
        ],
        answer: 1,
        explain:
          '200 and 400 are an octave. 300 and 500 are not. To keep a ratio you have to multiply.',
        because: [
          '100 Hz more is no trouble for the ear.',
          '',
          'Loudness has nothing to do with it.',
          'Adding *semitones* is. A semitone is a ratio, so adding semitones multiplies the frequency.',
        ],
      },
      {
        prompt:
          'The highest note of a song is 3 semitones above your comfortable top, and its lowest is 6 above your bottom. What do you do?',
        options: [
          'Move only the high notes down by 3',
          'Move the whole song down, by 3 to 6 semitones',
          'Move the whole song up by 3',
          'It cannot be sung',
        ],
        answer: 1,
        explain:
          'Down 3 brings the top into range. There is room for 6 at the bottom, so anything from 3 to 6 works.',
        because: [
          'Then the distances change, and it is no longer that tune.',
          '',
          'That makes the top even worse.',
          'It fits. It is only sitting in the wrong place.',
        ],
      },
    ],
    builds: ['interval', 'key'],
  },
  {
    id: 'degree',
    title: 'Chords as numbers',
    short: 'Numbers',
    gist: 'What a chord does comes from where it stands in the key, so it is counted and not named.',
    opening:
      'Your book has a song in C. It lies too high for you, so you play it in G. Every single chord has changed its name, and yet nobody would call it another song. Something about the chords must have stayed the same. What?',
    steps: [
      {
        title: 'The letters change, the places stay',
        text: [
          'In C the song goes C, F, G, C. In G it goes G, C, D, G. Now count each chord from the home note along the scale. In C, F is the fourth note and G the fifth. In G, C is the fourth and D the fifth. Both times the song goes first, fourth, fifth, first.',
          'It has to be so. Moving a song shifts everything by the same number of semitones, so every distance from home stays as it was. The letter tells you which keys to press. The *number* tells you what the chord does.',
          'Musicians write these numbers as Roman numerals, large for a major chord and small for a minor one: I, IV, V, I. The chord on the second note of a major key is minor, so it is ii, and the one on the sixth is vi.',
        ],
        demo: 'numbers',
        hint: 'Change the key and watch which of the two rows stays as it is. Then play it: higher or lower, but the same walk.',
      },
      {
        title: 'The scale decides which numbers are large',
        guess: {
          prompt:
            'Build a chord on each of the seven white keys, with nothing but white keys. How many of the seven are major?',
          options: ['Two', 'Three', 'Four', 'All seven'],
          answer: 1,
          inOrder: true,
        },
        text: [
          'Three: C, F and G. A chord is major when its middle note lies four semitones above the root, and minor when it lies three above. The steps of the scale are not all the same size, so from C, F and G two steps make four semitones, and from D, E and A only three. The one on B is small as well, and its fifth is too narrow besides, which the little circle in vii° stands for.',
          'The scale has the same pattern of steps in every major key. So this row is the same in every major key too: I, ii, iii, IV, V, vi, vii°. You learn it once.',
        ],
      },
      {
        title: 'What it does comes from its notes',
        text: [
          'Hold each chord against home, C E G. The vi is A C E: two of its three notes are at home already. It can stand where home was expected, and the tune hardly notices. The same goes for iii.',
          'The IV is F A C. Only C is there, so you hear that you have gone somewhere. The V is G B D, and it too shares only one note with home. But it also holds B, a half step below C, and that is the note that leans.',
          'So a number is short for a job. Near home: iii and vi. Away: ii and IV. Leaning on home: V and vii°, the two that hold the note a half step below it.',
        ],
      },
      {
        title: 'Half of it is notes, the other half is habit',
        guess: {
          prompt:
            'The app has counted the chords of 148 old songs in major. In how many of them does V go straight home to I at least once?',
          options: ['In about half', 'In about three quarters', 'In every one'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'In all 148. From IV straight to I goes a good half of them, 84. If only the lean of that half step counted, it would be like this in any music.',
          'It is not. In 100 rock songs from the 1950s to the 1990s, two researchers found that IV was the most common chord after I, and that it was especially common right before home. Same notes, other habits.',
          'Your ear picks up such habits without being told. A simulated network that did nothing but hear chords and keys came to expect much the same as listeners do. So when V makes you wait for I, part of that is the half step, and part is every song you have ever heard.',
        ],
      },
      {
        title: 'Numbers let you lay songs side by side',
        text: [
          'A song in E flat and one in G have hardly a letter in common. Turn both into numbers and you may see that they walk the same way. Then what your hands and your ear have learned in the first, they already know in the second. Only the starting key is new.',
          'That is also how musicians talk when a song has to be moved on the spot. Somebody calls out *one, six, two, five*, and everybody plays it in the key of the evening.',
        ],
        describes: 'chords',
      },
    ],
    chain: [
      'Moving a song changes the letters of its chords, but not how far each one stands from home.',
      'So a chord is counted: a Roman numeral for the note of the key it stands on, large for major, small for minor.',
      'The pattern of the scale makes I, IV and V large in every major key.',
      'What a chord does comes from its notes: how many are at home already, and whether one lies a half step below home.',
      'What the ear expects next is learned as well, from all the songs it has heard.',
    ],
    say: {
      prompt:
        'Why can C in one song and G in another be the same chord to a musician? And what does V do that IV does not?',
      points: [
        'Counted from the home note of their songs, both are the first chord',
        'Moving a song shifts everything alike, so the places in the key do not change',
        'The number stands for what the chord does, the letter only for the keys to press',
        'V holds the note a half step below home, and that note leans up; IV does not have it',
      ],
    },
    questions: [
      {
        prompt: 'Which chord is V in G major?',
        options: ['C', 'D', 'E minor', 'B minor'],
        answer: 1,
        explain:
          'Count from G: G, A, B, C, D. The chord on D is D, F sharp, A, and it is major like every V in a major key.',
        because: [
          'C is the fourth note from G. That is IV.',
          '',
          'E is the sixth. That is vi.',
          'B is the third. That is iii.',
        ],
      },
      {
        prompt:
          'A song in C goes C, A minor, F, G. A friend plays it in G. What does the friend play?',
        options: ['G, E minor, C, D', 'G, A minor, C, D', 'G, E minor, F, D', 'D, B minor, G, A'],
        answer: 0,
        explain:
          'As numbers it is I, vi, IV, V. In G the sixth note is E, the fourth is C and the fifth is D.',
        because: [
          '',
          'A is only the second note in G. The song has the sixth chord there.',
          'F is not even in G major. The fourth note from G is C.',
          'That is the song in D.',
        ],
      },
      {
        prompt: 'Which chord can best stand in for I without the tune noticing much?',
        options: ['IV', 'V', 'vi', 'vii°'],
        answer: 2,
        explain:
          'Two of the three notes of vi are in I as well. In C that is A minor with C and E.',
        because: [
          'Only one of its notes is at home.',
          'It has one note in common with home, and another that leans on it. That is the opposite of rest.',
          '',
          'None of its notes is at home, and one of them leans on it.',
        ],
      },
      {
        prompt: 'Why is the chord on the second note of a major key written small, as ii?',
        options: [
          'Because songs use it less',
          'Because its middle note lies only three semitones above its root',
          'Because it is played softer',
          'Because it stands between two others',
        ],
        answer: 1,
        explain:
          'From the second note of the scale, two steps up are a whole and a half step: three semitones. That makes the chord minor, and minor is written small.',
        because: [
          'How often it is used has nothing to do with how it is written.',
          '',
          'The numeral says nothing about loudness.',
          'So does the chord on the fourth note, and it is large.',
        ],
      },
    ],
    limits:
      'A song may move its home on the way, and from there on the chords have to be counted from the new one. And sometimes it is open which chord is home. The two researchers numbered their 100 songs separately, and they agreed on more than nine chords in ten, but not on all.',
    sources: [
      {
        text: 'de Clercq and Temperley (2011), A corpus analysis of rock harmony',
        doi: '10.1017/s026114301000067x',
      },
      {
        text: 'Tillmann, Bharucha and Bigand (2000), Implicit learning of tonality: a self-organizing approach',
        doi: '10.1037/0033-295x.107.4.885',
      },
    ],
    builds: ['chord', 'transpose'],
  },
];
