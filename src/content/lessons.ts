// The "why" behind every skill, from first principles. Each lesson is data:
// a few short paragraphs, the name of one small demonstration (drawn by the
// interface where sound can show the idea), and one question that tests it.
//
// Every number here was checked when it was written:
//  - Note frequencies follow equal temperament from A4 = 440 Hz
//    (f = 440 * 2^((n - 69) / 12) for MIDI note n).
//  - The speed of sound is for dry air at 20 degrees Celsius.
//  - The string formula is Mersenne's law.

export interface LessonQuestion {
  prompt: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** Shown after answering, right or wrong. */
  explain: string;
}

export interface Lesson {
  id: string;
  title: string;
  /** One line for lists and for the "why" link under a drill. */
  gist: string;
  paragraphs: string[];
  /** Which demonstration the interface draws, or null where sound has nothing to show. */
  demo: string | null;
  /** What to try in the demonstration. */
  demoHint?: string;
  question: LessonQuestion;
  /** Lessons this one builds on. */
  builds: string[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'sound',
    title: 'What pitch is',
    gist: 'A tone is a regular vibration. How fast it repeats is its pitch.',
    paragraphs: [
      'Sound is air pressure rising and falling. When something pushes the air back and forth at a steady rate (a string, a reed, the folds in your throat), you hear a tone instead of a noise.',
      'How many times a second the pattern repeats is the frequency, measured in hertz (Hz). A faster repeat sounds higher. That is all "high" and "low" mean.',
      'One note is fixed by agreement so that instruments match: the A above middle C is 440 Hz. Every other note is measured from it.',
    ],
    demo: 'pitch-slider',
    demoHint:
      'Drag slowly and listen to the tone rise as the number of vibrations per second rises.',
    question: {
      prompt:
        'One string vibrates 220 times a second and another 440 times a second. Which sounds higher?',
      options: [
        'The one at 220',
        'The one at 440',
        'They sound the same',
        'It depends on loudness',
      ],
      answer: 1,
      explain:
        'More vibrations per second means a higher pitch. Loudness is the size of the vibration, not its rate.',
    },
    builds: [],
  },
  {
    id: 'octave',
    title: 'Why note names repeat: the octave',
    gist: 'Doubling the frequency gives the same note, higher.',
    paragraphs: [
      'Double a frequency and the ear hears the same note again, higher: 220, 440 and 880 Hz are all called A. The distance between a note and its double is an octave.',
      'The reason is in the tone itself. A string or a voice does not vibrate at one rate only. It also vibrates at 2, 3, 4 and more times its basic rate, all at once. These are its harmonics. The harmonics of the 440 note (440, 880, 1320 ...) are all already inside the 220 note (220, 440, 660, 880 ...), so the two fuse almost into one sound.',
      'That is why seven letter names are enough: after G the pattern starts again at A, one octave up.',
    ],
    demo: 'two-tones',
    demoHint:
      'Play the octave pair together, then the uneven pair. The octave blends; the other pair grinds.',
    question: {
      prompt: 'Middle C is about 262 Hz. About what frequency is the C one octave above it?',
      options: ['349 Hz', '392 Hz', '523 Hz', '786 Hz'],
      answer: 2,
      explain: 'An octave doubles the frequency: 262 times 2 is about 523.',
    },
    builds: ['sound'],
  },
  {
    id: 'semitone',
    title: 'Twelve steps to the octave',
    gist: 'The octave is cut into 12 equal steps called semitones.',
    paragraphs: [
      'Keyboards and guitars divide each octave into 12 steps, called semitones. "Equal" here means equal ratio: each step multiplies the frequency by the same number.',
      'Twelve of those steps must multiply to exactly 2, so one step is the twelfth root of 2, about 1.0595. Going up one semitone raises the frequency by about 6 percent wherever you start.',
      'A cent is a hundredth of a semitone. When the app says a note is "12 cents sharp", it is about an eighth of a semitone too high.',
    ],
    demo: 'semitone-steps',
    demoHint: 'Step up twelve times from 220 Hz and watch the number land on 440.',
    question: {
      prompt: 'How many semitones make one octave?',
      options: ['7', '8', '10', '12'],
      answer: 3,
      explain:
        'Seven letter names, but twelve semitones: five of the steps between letters are split by a black key.',
    },
    builds: ['octave'],
  },
  {
    id: 'keyboard',
    title: 'How the keyboard is laid out',
    gist: 'C is the white key just left of each pair of black keys.',
    paragraphs: [
      'Every key is one semitone from its nearest neighbour, counting black and white together. The white keys carry the letters A to G, over and over.',
      'The black keys come in twos and threes. That uneven pattern is the map: C is the white key just to the left of every group of two black keys. Between E and F, and between B and C, there is no black key, because those white keys are already only a semitone apart.',
      'Middle C is the C nearest the middle of a piano, about 262 Hz. On a 61-key keyboard it is the third C from the left. Musicians number it C4.',
    ],
    demo: 'keys',
    demoHint:
      'Press the keys and read their names. Find each C by the pair of black keys to its right.',
    question: {
      prompt: 'How do you find a C on the keyboard?',
      options: [
        'It is the white key just left of a group of two black keys',
        'It is the white key just left of a group of three black keys',
        'It is the white key between two black keys of a group of three',
        'It is any white key with no black key beside it',
      ],
      answer: 0,
      explain: 'Left of the two black keys is C. Left of the three black keys is F.',
    },
    builds: ['semitone'],
  },
  {
    id: 'staff',
    title: 'How the staff shows pitch',
    gist: 'Each line and each space is one letter. The clef says which.',
    paragraphs: [
      'The staff is five lines. A note head sits on a line or in a space, and each move from a line to the next space, or a space to the next line, is one letter name: one white key.',
      'Lines alone would not say which notes they are, so a clef pins one line down. The treble clef is an old letter G whose curl wraps the second line from the bottom: that line is the G above middle C. The bass clef is an old letter F whose two dots sit either side of the second line from the top: that line is the F below middle C.',
      'Middle C falls between the two staves, on a short line of its own (a ledger line) just below the treble staff, or just above the bass staff.',
    ],
    demo: 'staff',
    demoHint: 'Move the note up and down. Each step changes the letter by one.',
    question: {
      prompt:
        'The bottom line of the treble staff is E. Which note sits in the space just above it?',
      options: ['D', 'F', 'G', 'A'],
      answer: 1,
      explain: 'Line to the next space is one letter up: E, then F.',
    },
    builds: ['keyboard'],
  },
  {
    id: 'beat',
    title: 'Beat and tempo',
    gist: 'Tempo counts beats per minute. One beat lasts 60 divided by that number, in seconds.',
    paragraphs: [
      'Music is measured against a steady pulse, the beat: the thing your foot taps.',
      'Tempo is how many beats fit in a minute (BPM). At 60 BPM a beat lasts one second. At 120 it lasts half a second. In general one beat lasts 60 divided by the tempo: at 116 BPM that is about 0.52 seconds.',
      'Which pulse counts as "the" beat is partly a choice. Tap twice as fast or half as fast and it still fits, which is why tempo tools show the half and the double beside their answer.',
    ],
    demo: 'metronome',
    demoHint: 'Change the tempo and watch the length of one beat change.',
    question: {
      prompt: 'At 120 beats a minute, how long does one beat last?',
      options: ['A quarter of a second', 'Half a second', 'One second', 'Two seconds'],
      answer: 1,
      explain: '60 seconds shared among 120 beats is half a second each.',
    },
    builds: [],
  },
  {
    id: 'meter',
    title: 'Bars and the time signature',
    gist: 'Beats come in groups with a stress on the first. The top number counts them.',
    paragraphs: [
      'Beats are heard in groups, with a little extra weight on the first: ONE two three four, ONE two three four. Each group is a bar, and bar lines on the staff mark where each one ends.',
      'The time signature at the start says how the groups are built. The top number is how many beats are in a bar. The bottom number says which note length counts as one beat: 4 means a quarter note.',
      'So 4/4 is four quarter-note beats in a bar, and 3/4, the waltz, is three.',
    ],
    demo: 'meter',
    demoHint: 'Switch between three and four in a bar and count along with the stressed click.',
    question: {
      prompt: 'In 3/4 time, how many beats are in each bar?',
      options: ['2', '3', '4', '6'],
      answer: 1,
      explain: 'The top number counts the beats in a bar.',
    },
    builds: ['beat'],
  },
  {
    id: 'note-values',
    title: 'How long notes last',
    gist: 'Each note shape lasts half as long as the one before. A dot adds half again.',
    paragraphs: [
      'Note shapes show length. When a quarter note is one beat, a half note is two beats and a whole note is four. Going the other way, an eighth note is half a beat.',
      'Each shape is half the one before it, which is where the names come from: a whole, a half, a quarter, an eighth.',
      'A dot after a note adds half of its own length. A dotted half note is 2 + 1 = 3 beats. A dotted quarter is 1 + a half = one and a half beats.',
    ],
    demo: 'values',
    demoHint: 'Play each length against the click and count the beats it covers.',
    question: {
      prompt: 'A quarter note is one beat. How many beats does a dotted half note last?',
      options: ['2', '2 and a half', '3', '4'],
      answer: 2,
      explain: 'A half note is 2 beats, and the dot adds half of that: 2 + 1 = 3.',
    },
    builds: ['meter'],
  },
  {
    id: 'tie',
    title: 'Ties',
    gist: 'A tie joins two notes of the same pitch into one longer sound.',
    paragraphs: [
      'A tie is a curved line between two notes of the same pitch. Play the first and keep holding through the second. Their lengths add up.',
      'Ties exist because a single shape cannot write every length. Five beats is a whole note tied to a quarter. A sound that starts in one bar and carries into the next must be written as two notes with a tie across the bar line.',
    ],
    demo: 'tie',
    demoHint: 'Hear the same two notes played separately and then tied.',
    question: {
      prompt:
        'A half note is tied to a quarter note of the same pitch. How many beats does the sound last?',
      options: ['1', '2', '3', '4'],
      answer: 2,
      explain: '2 beats and 1 beat joined make one sound of 3 beats.',
    },
    builds: ['note-values'],
  },
  {
    id: 'scale',
    title: 'The major scale',
    gist: 'One pattern of whole and half steps, started from any note.',
    paragraphs: [
      'A scale is a ladder of notes inside the octave. The major scale climbs by this pattern: whole, whole, half, whole, whole, whole, half. A half step is one semitone and a whole step is two.',
      'Start on C and the pattern lands on the white keys only: C D E F G A B C. The keyboard was built around this scale, which is why C major needs no black keys.',
      'Start anywhere else and you need black keys to keep the pattern. From G the seventh note has to be F sharp, or the last two steps come out in the wrong order.',
    ],
    demo: 'scale',
    demoHint: 'Pick a starting note and hear the same pattern from there.',
    question: {
      prompt: 'The major scale from G runs G A B C D E ? G. Which note keeps the pattern?',
      options: ['F', 'F sharp', 'G flat below F', 'E sharp'],
      answer: 1,
      explain: 'The pattern needs a whole step from E, which is F sharp, then a half step up to G.',
    },
    builds: ['semitone'],
  },
  {
    id: 'key',
    title: 'Key and the resting note',
    gist: 'A tune has a home note. The key is named after it.',
    paragraphs: [
      'A tune built from one scale has a home: the first note of that scale, called the tonic. Phrases pull towards it and most tunes end on it. It is the note that sounds finished.',
      'The key of a tune is named after its tonic and scale: "C major" means the major scale that rests on C.',
      'The key signature, the sharps or flats written at the start of each line, lists the black keys that scale needs, so they do not have to be marked on every note.',
    ],
    demo: 'resolve',
    demoHint:
      'Play the phrase that stops early, then the one that comes home. The first one hangs.',
    question: {
      prompt: 'A tune in C major most often ends on which note?',
      options: ['C', 'D', 'F', 'B'],
      answer: 0,
      explain: 'The tonic of C major is C, the note the scale rests on.',
    },
    builds: ['scale'],
  },
  {
    id: 'mode',
    title: 'Major and minor',
    gist: 'The third note decides: four semitones above home is major, three is minor.',
    paragraphs: [
      'The quickest way to tell major from minor is the third note of the scale. In major it is four semitones above the tonic (C up to E). In minor it is three (C up to E flat).',
      'That one semitone changes the colour of everything built on the scale. Most listeners hear major as brighter and minor as darker.',
      'A minor uses exactly the white keys of C major but rests on A. Two keys that share their notes like this are called relatives, and an automatic key guess can confuse them for that reason.',
    ],
    demo: 'triads',
    demoHint:
      'Switch the middle note between major and minor and listen to the chord change colour.',
    question: {
      prompt: 'How many semitones above the tonic is the third note of a minor scale?',
      options: ['2', '3', '4', '5'],
      answer: 1,
      explain: 'Three semitones is the minor third. Four is the major third.',
    },
    builds: ['key'],
  },
  {
    id: 'interval',
    title: 'Intervals: steps and jumps',
    gist: 'The distance between two notes, counted in semitones.',
    paragraphs: [
      'An interval is the distance between two notes. Its name counts the letters it spans, both ends included: C to D is a second, C to E a third, C to G a fifth, C to the next C an octave.',
      'In semitones: a major second is 2, a major third 4, a fourth 5, a fifth 7, an octave 12. The fifth is the next simplest ratio after the octave: the upper note vibrates almost exactly 3 times for every 2 of the lower.',
      'Moving to the next letter is a step. Anything wider is a jump. Most melodies move mostly by step, which is what makes them easy to sing.',
    ],
    demo: 'interval',
    demoHint: 'Widen the gap one semitone at a time and hear each interval.',
    question: {
      prompt: 'How many semitones is it from C up to the G above?',
      options: ['4', '5', '7', '8'],
      answer: 2,
      explain: 'C to G is a fifth: C sharp, D, D sharp, E, F, F sharp, G is seven semitones.',
    },
    builds: ['semitone'],
  },
  {
    id: 'chord',
    title: 'Chords',
    gist: 'A chord takes every other note of the scale: first, third, fifth.',
    paragraphs: [
      'A chord is several notes sounded together. The basic kind, a triad, takes every other note of the scale: the first, third and fifth. From C that is C, E and G. From G it is G, B and D.',
      'They blend because of their ratios. The three notes of a major chord vibrate close to 4, 5 and 6 times in the same stretch of time, so they are like neighbouring harmonics of one low note.',
      'In a tune in C, the C chord is home and the G chord is away. G pulls back to C because its B is one semitone below C and leans up into it.',
    ],
    demo: 'chords',
    demoHint: 'Play C, then G, then C again. Hear G lean back towards C.',
    question: {
      prompt: 'Which three notes make a G major chord?',
      options: ['G A B', 'G B D', 'G C E', 'G B flat D'],
      answer: 1,
      explain: 'First, third and fifth of the G major scale: G, B, D.',
    },
    builds: ['interval', 'scale'],
  },
  {
    id: 'latency',
    title: 'Why the app asks you to calibrate',
    gist: 'Sound and computers both add delay. The app measures yours instead of guessing.',
    paragraphs: [
      'Sound crosses a room at about 343 metres a second, so every metre between a speaker and your ear adds about 3 thousandths of a second.',
      'A computer adds more. It handles sound in small blocks, so a click leaves the speaker a little after the program asked for it, and a tap or a sung note reaches the program a little after it happened. Wireless headphones add far more again.',
      'The program cannot see all of that delay, so it measures: you tap along to clicks and it keeps the usual gap for that input. People also tend to tap slightly ahead of a click, so the number describes you and your device together. The app uses it only to judge your timing against your own normal.',
    ],
    demo: 'delay',
    demoHint:
      'Add delay between the flash and the click until they feel apart. Small delays are hard to notice but still move a timing score.',
    question: {
      prompt:
        'Sound travels about 343 metres a second. About how long does it take to cross 3.4 metres?',
      options: ['1 millisecond', '10 milliseconds', '100 milliseconds', '1 second'],
      answer: 1,
      explain: '3.4 divided by 343 is about 0.01 seconds, which is 10 milliseconds.',
    },
    builds: ['beat'],
  },
  {
    id: 'voice',
    title: 'How the voice makes pitch',
    gist: 'Air makes two folds in the throat vibrate. Faster vibration, higher note.',
    paragraphs: [
      'Breath from the lungs passes two small folds of tissue in the larynx and sets them vibrating. Their rate is the pitch you sing. Stretching them thinner and tighter makes them vibrate faster, and the note rises.',
      'The mouth and throat then shape the sound, the way the body of a guitar shapes the sound of its strings. Shaping changes the vowel and the colour, not the note.',
      'Every voice has its own span of comfortable notes. That is why singers move songs: the same tune, shifted to where the voice sits. The app measures your span first and picks the shift for you.',
    ],
    demo: 'pitch-slider',
    demoHint:
      'Slide through the range and hum along. Notice where your voice has to strain: that is the edge of your range.',
    question: {
      prompt: 'What makes a sung note higher?',
      options: [
        'Singing louder',
        'Opening the mouth wider',
        'The vocal folds vibrating faster',
        'Breathing in more air',
      ],
      answer: 2,
      explain:
        'Pitch is the rate of vibration of the vocal folds. Loudness and mouth shape change other things.',
    },
    builds: ['sound'],
  },
  {
    id: 'transpose',
    title: 'Moving a tune to another key',
    gist: 'Shift every note by the same amount and the tune is unchanged.',
    paragraphs: [
      'A tune is its pattern of distances, not its particular notes. Move every note up or down by the same number of semitones and every distance stays the same, so it is still the same tune.',
      'In frequencies, every note is multiplied by the same number. Up two semitones multiplies everything by about 1.12.',
      'This is called transposing. It is how a song is fitted to a voice, and why the same song can be sung by a low and a high voice.',
    ],
    demo: 'transpose',
    demoHint: 'Shift the phrase up and down. The shape stays; only the height changes.',
    question: {
      prompt: 'A tune that starts on C is moved up two semitones. What note does it start on now?',
      options: ['B', 'C sharp', 'D', 'E'],
      answer: 2,
      explain: 'Two semitones above C: C sharp, then D.',
    },
    builds: ['interval', 'key'],
  },
  {
    id: 'brightness',
    title: 'Bright and dark sound',
    gist: 'Same note, different mix of harmonics. Strong high harmonics sound bright.',
    paragraphs: [
      'A tone is a stack of harmonics at 1, 2, 3, 4 and more times its basic frequency. The basic frequency gives the note. The balance of the stack gives the colour.',
      'When the high harmonics are strong the sound is bright, like a trumpet or a plucked steel string. When they are weak it is dark or mellow, like a flute or a hummed note.',
      'One number follows this well: the spectral centroid. Take all the frequencies present, weight each by how much energy it carries, and find the balance point. The app reports that balance point as brightness.',
    ],
    demo: 'brightness',
    demoHint:
      'Keep the note the same and open the filter. The pitch does not move; the colour does.',
    question: {
      prompt:
        'Two notes have the same pitch and loudness, but one has stronger high harmonics. How does it sound?',
      options: ['Higher', 'Brighter', 'Longer', 'Slower'],
      answer: 1,
      explain:
        'The pitch is set by the basic frequency. Extra energy high in the stack changes the colour to bright.',
    },
    builds: ['octave'],
  },
  {
    id: 'onset',
    title: 'How the app hears a note start',
    gist: 'A new note adds energy suddenly. The app looks for those jumps.',
    paragraphs: [
      'When a key is struck, a string plucked or a syllable begun, new energy arrives all at once across many frequencies. Between notes the sound only fades or holds.',
      'The app cuts the sound into slices of a few hundredths of a second, measures how much energy each frequency band holds in each slice, and adds up the increases from one slice to the next. A sharp peak in that sum is a note starting. The name for it is spectral flux.',
      'Counting those peaks per second gives a measure of how busy a piece is. Their spacing gives the tempo. Soft starts, like a bowed string or a sung vowel, are harder to catch than a drum.',
    ],
    demo: null,
    question: {
      prompt:
        'Why is the start of a drum hit easier for the app to catch than the start of a softly sung vowel?',
      options: [
        'The drum is lower in pitch',
        'The drum adds a lot of energy all at once',
        'The voice has no harmonics',
        'The drum lasts longer',
      ],
      answer: 1,
      explain:
        'The detector looks for sudden rises in energy. A drum rises in an instant; a soft vowel swells gradually.',
    },
    builds: ['brightness'],
  },
  {
    id: 'key-estimate',
    title: 'How the app guesses a key',
    gist: 'It adds up the energy in each of the 12 note names and matches the pattern.',
    paragraphs: [
      'A piece in a key uses some notes far more than others: the tonic and the fifth most, notes outside the scale least.',
      'The app folds every octave together and adds up how much sound energy lands on each of the twelve note names over the clip. That gives twelve numbers. It then compares them with the typical pattern for each of the 24 major and minor keys and picks the best match.',
      'It is a guess, and it says how sure it is. Relative keys such as C major and A minor share all their notes and are easily confused, and drums or a detuned record blur the picture.',
    ],
    demo: null,
    question: {
      prompt: 'Why might the app confuse C major with A minor?',
      options: [
        'They have the same tempo',
        'They use the same seven notes',
        'They are an octave apart',
        'A minor has no tonic',
      ],
      answer: 1,
      explain:
        'They are relative keys: the same notes, resting on a different one. Only the balance between the notes tells them apart.',
    },
    builds: ['key', 'mode'],
  },
  {
    id: 'model',
    title: 'How the taste model works, and when to believe it',
    gist: 'A weighted sum turned into a chance, checked on songs it has not seen.',
    paragraphs: [
      'Each measured song is a handful of numbers: tempo, busyness, brightness, loudness, swing, major or minor. The model gives each number a weight, adds them up, and squeezes the total into a chance between 0 and 1 that you like the song. Fitting means choosing the weights that best match your verdicts.',
      'A model always looks good on the songs it was fitted to. The honest test is to hide some songs, fit on the rest, and predict the hidden ones. The app does this by hiding one whole record at a time, because your likes follow the record strongly and a model could otherwise just learn which record a song is on.',
      'There is also a floor to beat. If you like two songs in three, then "always guess liked" is right two times in three with no model at all. A model is only worth something if it beats that on hidden songs.',
    ],
    demo: null,
    question: {
      prompt:
        'You like two songs in three. A model is right on 60 percent of hidden songs. What does that tell you?',
      options: [
        'It is a good model',
        'It does worse than always guessing "liked"',
        'It needs fewer songs',
        'It proves tempo decides your taste',
      ],
      answer: 1,
      explain:
        'Always guessing "liked" would be right about 67 percent of the time. 60 percent is below that floor.',
    },
    builds: ['brightness'],
  },
  {
    id: 'swing',
    title: 'Swing',
    gist: 'Straight splits the beat evenly. Swing splits it long then short.',
    paragraphs: [
      'Two eighth notes share a beat. Played straight, each gets half. Played with swing, the first is held longer and the second is squeezed in late.',
      'Books often describe swing as two thirds and one third of the beat, but players do not hold to one number: the split is usually closer to even at fast tempos and more lopsided at slow ones.',
      'So the app measures the split instead of assuming it: where, on average, the in-between notes fall inside the beat.',
    ],
    demo: 'swing',
    demoHint:
      'Move the split from even towards long and short. Somewhere past the middle it starts to swing.',
    question: {
      prompt: 'In straight eighth notes, how is the beat divided?',
      options: [
        'Into two equal halves',
        'Into a long and a short part',
        'Into three equal parts',
        'It is not divided',
      ],
      answer: 0,
      explain: 'Straight means even. Swing is the long and short version.',
    },
    builds: ['note-values'],
  },
  {
    id: 'flow',
    title: 'Rap flow on a grid',
    gist: 'Four beats, each cut in four: sixteen slots a bar for syllables to land on.',
    paragraphs: [
      'In 4/4 each beat can be cut into four sixteenth notes, which gives sixteen slots in a bar. Rap rhythm can be written down as which of those slots carries a syllable.',
      'Once it is on the grid you can see what the ear only senses: where the stresses fall, which slots the rhymes land on, and whether the pattern repeats from bar to bar or shifts.',
      'The app builds the grid from your own taps: first the beat, to learn where the bars are, then each syllable. It needs your calibration, because the grid slots are only a tenth to a fifth of a second apart at ordinary tempos.',
    ],
    demo: 'grid16',
    demoHint: 'Switch slots on and off and play the bar against the click.',
    question: {
      prompt: 'How many sixteenth-note slots are there in one bar of 4/4?',
      options: ['4', '8', '12', '16'],
      answer: 3,
      explain: 'Four beats, each cut into four.',
    },
    builds: ['note-values', 'latency'],
  },
  {
    id: 'string',
    title: 'Why a fretted string sounds higher',
    gist: 'A shorter string vibrates faster. Half the length is an octave up.',
    paragraphs: [
      "A string's frequency depends on three things: its sounding length, how tightly it is stretched, and how heavy it is. Shorter, tighter or lighter all mean faster vibration and a higher note.",
      'Pressing a string against a fret shortens the part that vibrates. Halving the length doubles the frequency, which is an octave: the twelfth fret sits at the middle of the string. Each fret on the way shortens the string by the amount that raises it one semitone.',
      'The tuning pegs change the tension. The low strings are thicker and heavier so they can sound low without hanging slack.',
    ],
    demo: 'string',
    demoHint:
      'Shorten the string fret by fret. At fret 12 the length is half and the note is the octave.',
    question: {
      prompt:
        'Pressing at the twelfth fret halves the sounding length of the string. What happens to the note?',
      options: [
        'It drops an octave',
        'It rises a semitone',
        'It rises an octave',
        'It stays the same but gets quieter',
      ],
      answer: 2,
      explain: 'Half the length vibrates twice as fast, and double the frequency is one octave up.',
    },
    builds: ['octave', 'semitone'],
  },
  {
    id: 'tuning',
    title: 'How the guitar is tuned',
    gist: 'Low to high: E A D G B E. Five semitones between neighbours, except G to B.',
    paragraphs: [
      'The six strings, from the thickest to the thinnest, are tuned E, A, D, G, B, E. The two E strings are two octaves apart.',
      'Each string is five semitones above the one before it, except the step from G to B, which is four. The five-semitone spacing puts the next string within reach of the little finger: the note at the fifth fret of one string is the next open string (the fourth fret, from G to B). That is also the classic way to tune by ear.',
      'Guitar music is written an octave higher than it sounds, so that it sits on one treble staff.',
    ],
    demo: 'open-strings',
    demoHint: 'Play the open strings from low to high and listen for the one smaller step.',
    question: {
      prompt: 'Which pair of neighbouring strings is only four semitones apart?',
      options: ['E and A', 'A and D', 'D and G', 'G and B'],
      answer: 3,
      explain: 'Every other neighbouring pair is five semitones apart. G to B is the exception.',
    },
    builds: ['string', 'interval'],
  },
  {
    id: 'strum',
    title: 'Strumming and the beat',
    gist: 'The hand swings down and up without stopping. The pattern is which swings touch the strings.',
    paragraphs: [
      'Think of the strumming hand as a pendulum. It swings down on each beat and up in between, evenly, whether or not it touches the strings.',
      'A strumming pattern is then only a choice of which swings to sound. The swings you leave silent keep your place in the bar for you.',
      'This is why stopping the hand to wait is the usual cause of losing time: the pendulum was the clock.',
    ],
    demo: 'strum',
    demoHint: 'Listen to the pattern against the click: the down strokes sit on the clicks.',
    question: {
      prompt: 'With a steady down and up swing in eighth notes, which strokes land on the beat?',
      options: ['The down strokes', 'The up strokes', 'Both', 'Neither'],
      answer: 0,
      explain: 'Down on the beat, up in between.',
    },
    builds: ['note-values'],
  },
  {
    id: 'cents',
    title: 'Measuring pitch in cents',
    gist: 'A cent is a hundredth of a semitone. It lets pitch be measured without assuming a scale.',
    paragraphs: [
      'A cent is one hundredth of a semitone, so an octave is 1200 cents. The distance in cents between two frequencies is 1200 times the base-2 logarithm of their ratio. Doubling the frequency gives exactly 1200.',
      "Cents make it possible to describe pitches that fall between piano keys. That matters for the voice, which slides and shades, and for musical traditions whose scale steps are not the piano's. In Persian classical music some steps lie between a semitone and a whole tone, and their size differs between performers and pieces.",
      'So for that music the app does not snap what it hears to a grid. It measures each sung pitch in cents from the resting note and shows how often each distance was actually sung.',
    ],
    demo: 'cents',
    demoHint:
      'Pull the second tone away a few cents at a time and notice when you first hear two notes instead of one.',
    question: {
      prompt: 'How many cents are there in one octave?',
      options: ['100', '120', '1000', '1200'],
      answer: 3,
      explain: 'Twelve semitones of 100 cents each.',
    },
    builds: ['semitone'],
  },
  {
    id: 'spacing',
    title: 'Why the app brings things back',
    gist: 'Recalling something just before it fades is what makes it last.',
    paragraphs: [
      'A new skill fades quickly at first and more slowly later. Left alone, much of it is gone within days.',
      'Pulling it back out of memory strengthens it more than hearing or reading it again, and each successful recall slows the next fade. So the gaps between reviews can grow: here about 1, 3, 7, 14, 27 and 49 days for something you keep getting right.',
      'The app aims to ask while you still have about a 97 percent chance of remembering. Only your first try of the day counts as the review, because a second try minutes later is recalling the answer you just saw, not the skill.',
    ],
    demo: 'forgetting',
    demoHint:
      'Move the days and see how the chance of recall falls, and how much slower it falls after each review.',
    question: {
      prompt: 'Which makes a skill last longer?',
      options: [
        'Repeating it ten times in a row today',
        'Recalling it once today and again after a gap of days',
        'Reading about it carefully',
        'Waiting until it is completely forgotten',
      ],
      answer: 1,
      explain:
        'Spaced recall beats massed repetition for long-term memory. Waiting too long means relearning from the start.',
    },
    builds: [],
  },
];

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

export function lessonById(id: string): Lesson | null {
  return BY_ID.get(id) ?? null;
}
