import type { Lesson } from './types';

// What makes the sound: strings, the voice, and the colour of a tone.

export const INSTRUMENT_LESSONS: Lesson[] = [
  {
    id: 'voice',
    title: 'How the voice makes pitch',
    gist: 'Air makes two folds in the throat vibrate. Faster vibration, higher note.',
    opening:
      'Say “ah” and slide from low to high. Your mouth does not have to move and your chest does not have to move, and yet something in you is going faster and faster. What is it, and how do you steer something you can hardly feel?',
    steps: [
      {
        title: 'Two folds that open and close',
        text: [
          'Behind the bump in your throat lie two small folds of tissue, side by side. For breathing they stand apart. For singing they come together, and the breath from below pushes against them until they part. A puff of air gets through, they spring back together, the pressure builds up again, and so on.',
          'It is the clicks from the first lesson, only made of puffs. Speaking, a man’s folds open around 125 times a second on average, a woman’s around 200 and a small child’s faster still. How many puffs a second is the note.',
        ],
      },
      {
        title: 'Stretching them makes the note rise',
        guess: {
          prompt:
            'To sing higher, the folds are pulled longer. But a longer string sounds lower. Why does the voice go up all the same?',
          options: [
            'Because they also get tighter, and that counts for more',
            'Because more air comes through',
            'Because the mouth opens wider',
            'It does not go up',
          ],
          answer: 0,
        },
        text: [
          'The folds behave much like strings. Long and heavy ones vibrate slowly, and tight ones fast. The part that vibrates is about 60 percent longer in men on average, and that accounts for most of the difference between men’s and women’s voices.',
          'You cannot change their size. But a small muscle tilts the voice box and stretches them, and stretched they are thinner and tighter. The tightness wins over the length, and the note climbs. That is your tuning peg.',
        ],
      },
      {
        title: 'The mouth decides the vowel, not the note',
        text: [
          'What comes from the folds is only a buzz, with a long family of harmonics. The spaces above, throat, mouth and lips, ring at certain frequencies of their own. They let harmonics near those through and hold others back. Move the tongue or the lips and those places move. That is all a vowel is.',
        ],
        demo: 'formants',
        hint: 'Keep the note and change the vowel. Then keep the vowel and change the note. Neither disturbs the other.',
        after: [
          'So there are two controls that work separately. The folds set the note. The mouth sets the vowel and much of the colour. When a note comes out wrong, the mouth is not the place to put it right.',
        ],
      },
      {
        title: 'You steer by ear',
        text: [
          'There is little in the folds that you could feel and place, the way you place a finger. You steer by listening: sing, compare it with the note in your head, correct. You have done it all your life. The tune of an ordinary sentence works the same way.',
          'That is why singing in tune can be trained, and what the trace on the screen is for. It tells you the same thing that your ear does, for the moments when you are not sure of your ear.',
        ],
      },
      {
        title: 'Your range is yours',
        text: [
          'Every voice has a stretch where it works easily, with strain at both ends. Songs were written wherever they suited somebody else, so singers move them. The app finds your easy stretch first and then suggests how far to move each song.',
        ],
        demo: 'pitch-slider',
        hint: 'Slide slowly and hum along. Notice where your voice begins to work harder. That is the edge, and there is no need to push past it.',
      },
    ],
    chain: [
      'Breath pushes the folds in the throat open, and they spring shut, over and over.',
      'How many times a second is the pitch.',
      'Stretching the folds makes them tighter, and the note goes up.',
      'The mouth and throat colour the buzz into a vowel, and leave the note alone.',
      'You steer by hearing, so singing in tune is something you can train.',
    ],
    say: {
      prompt:
        'What happens in your throat when you go from a low note to a high one, on the same “ah”?',
      points: [
        'Two folds open and close in the stream of breath, and each opening lets out a puff of air',
        'For a higher note they are stretched tighter, so they open and close more often',
        'The mouth stays the same, because it shapes the vowel and not the note',
        'You find the note by listening and correcting',
      ],
    },
    questions: [
      {
        prompt: 'What makes a sung note higher?',
        options: [
          'Singing louder',
          'Opening the mouth wider',
          'The folds in the throat vibrating faster',
          'Breathing in more air',
        ],
        answer: 2,
        explain:
          'Pitch is how often they open and close in a second. Stretching them speeds them up.',
        because: [
          'That makes each puff stronger. Untrained singers do tend to go up when they get louder, but it is not needed.',
          'That changes the vowel and the colour.',
          '',
          'That lets you hold it longer.',
        ],
      },
      {
        prompt: 'You sing “ee” and then “oo” on the same note. What stays the same?',
        options: [
          'The shape of your mouth',
          'How often the folds open and close in a second',
          'The strength of every harmonic',
          'Nothing',
        ],
        answer: 1,
        explain: 'Same note, same rate. Only the spaces above have changed shape.',
        because: [
          'That is exactly what makes “ee” into “oo”.',
          '',
          'The mouth lets different ones through. That is why it sounds different.',
          'The note does, and the note is the rate.',
        ],
      },
      {
        prompt: 'Why are men’s voices lower on average?',
        options: [
          'Their lungs are larger',
          'The vibrating part of their folds is longer',
          'They open their mouths less',
          'They speak more quietly',
        ],
        answer: 1,
        explain: 'About 60 percent longer on average, and longer things vibrate more slowly.',
        because: [
          'Lungs give the breath, not the note.',
          '',
          'The mouth decides the vowel.',
          'Loudness and height are separate.',
        ],
      },
      {
        prompt: 'You are a little flat on a held note. What helps?',
        options: [
          'Opening the mouth wider',
          'Listening against the right note, and letting the voice rise until the two agree',
          'Singing louder',
          'Holding your breath first',
        ],
        answer: 1,
        explain:
          'There is no lever to feel for. You steer by comparing what you hear with what you want.',
        because: [
          'It changes the vowel. The note stays flat.',
          '',
          'It may push the note up by accident, and then you are loud and unsure.',
          'It gives you more pressure, not a better aim.',
        ],
      },
    ],
    sources: [
      {
        text: 'Titze (1989), Physiologic and acoustic differences between male and female voices',
        doi: '10.1121/1.397959',
      },
      {
        text: 'Hillenbrand and others (1995), Acoustic characteristics of American English vowels',
        doi: '10.1121/1.411872',
      },
      {
        text: 'Peterson and Barney (1952), Control methods used in a study of the vowels. The vowels in the demonstration are the averages it gives for men.',
        doi: '10.1121/1.1906875',
      },
    ],
    builds: ['sound'],
  },
  {
    id: 'brightness',
    title: 'Bright and dark sound',
    gist: 'Same note, different mix of harmonics. Strong high harmonics sound bright.',
    opening:
      'A flute and a trumpet play the same note, equally loud. You would never mix them up. The pitch is the same and the loudness is the same. What is left to be different?',
    steps: [
      {
        title: 'The same family, in different amounts',
        text: [
          'A tone is a family of harmonics at 1, 2, 3, 4 times the lowest frequency, and so on. The places are fixed. How strong each member is, is not. That mixture is what differs. A flute is strong at the bottom and has little above. A trumpet has a great deal high up.',
        ],
        demo: 'recipes',
        hint: 'All of these are the same note. Look at the bars before you play each one, and guess how it will sound.',
      },
      {
        title: 'Brightness is where the weight lies',
        guess: {
          prompt:
            'A tone has harmonics at 200, 400 and 600 Hz with strengths 3, 2 and 1. You make the top one three times as strong. Where does the balance point move?',
          options: ['Down', 'Up', 'It stays, because the note is the same'],
          answer: 1,
        },
        text: [
          'Imagine a ruler marked in hertz, with a weight hanging at every harmonic, as heavy as that harmonic is strong. Somewhere the ruler balances. That point is called the *spectral centroid*, and it follows what people call brightness well.',
          'Work it out: multiply each frequency by its strength, add up, and divide by all the strengths. At first 600 and 800 and 600 make 2000, shared by 6: 333 Hz. With the top one three times as strong it is 600 and 800 and 1800, 3200 shared by 8: 400 Hz. The note is 200 Hz both times. Only the balance has moved.',
        ],
        demo: 'brightness',
        hint: 'Open and close the filter. The pitch stays where it is, and the balance point wanders.',
      },
      {
        title: 'It changes while the note sounds',
        text: [
          'A plucked string starts bright and gets darker as it rings, because the fast vibrations lose their energy soonest. And nearly every instrument gets brighter, not only louder, when it is played harder.',
          'That is how you can tell from a recording that somebody was shouting, even with the volume turned right down. Loudness can be changed with a knob. The mixture of harmonics gives the effort away.',
        ],
      },
      {
        title: 'What the app does with it',
        describes: 'taste',
        text: [
          'It cuts a song into short slices, finds the balance point of each, and reports the middle one. It is a number about colour, not about quality. A dark record can be warm or dull, and a bright one brilliant or shrill, and the number does not know which.',
        ],
      },
    ],
    chain: [
      'Every tone is a family of harmonics in fixed places.',
      'How strong each member is gives the sound its colour.',
      'The balance point of all those strengths follows how bright it sounds.',
      'Playing harder brightens a sound, and letting it ring darkens it.',
    ],
    say: {
      prompt:
        'How can two notes be equally high and equally loud and still sound completely different?',
      points: [
        'Each note is a whole family of harmonics, not one vibration',
        'The harmonics sit in the same places in both, and that makes the pitch the same',
        'How strong each one is differs, and that is the colour',
        'More strength high up sounds bright, less sounds dark',
      ],
    },
    questions: [
      {
        prompt:
          'Two notes have the same pitch and loudness, but one has stronger high harmonics. How does it sound?',
        options: ['Higher', 'Brighter', 'Longer', 'Slower'],
        answer: 1,
        explain:
          'The pitch is set by the rate at which the whole pattern repeats. More strength high up changes the colour to bright.',
        because: [
          'People do mix the two up, but the note you would sing back is the same.',
          '',
          'How long it lasts is a separate matter.',
          'How often it repeats is the same for both.',
        ],
      },
      {
        prompt:
          'A sound has just two harmonics, at 100 and 300 Hz, equally strong. Where is the balance point?',
        options: ['100 Hz', '150 Hz', '200 Hz', '400 Hz'],
        answer: 2,
        explain: 'Two equal weights balance half way between them: 400 shared by 2.',
        because: [
          'That is where it would be if the upper one were missing.',
          'That would need the lower one to be three times as strong.',
          '',
          'That is their sum. Divide by the number of weights.',
        ],
      },
      {
        prompt: 'Why does a plucked string sound mellower the longer it rings?',
        options: [
          'It goes out of tune',
          'Its high harmonics die away first',
          'Your ear gets tired',
          'The low harmonics get stronger',
        ],
        answer: 1,
        explain: 'What is left is mostly the bottom of the family, so the balance point sinks.',
        because: [
          'Its pitch hardly changes.',
          '',
          'It can be measured without an ear.',
          'Nothing in a ringing string gets stronger. The low ones only last longer.',
        ],
      },
      {
        prompt: 'The music next door sounds dull through the wall. Why?',
        options: [
          'The wall holds back high frequencies more than low ones',
          'The wall slows the sound down',
          'The wall lowers the pitch',
          'The neighbours have turned it down',
        ],
        answer: 0,
        explain:
          'You get the thump and lose the sparkle. The notes are the same, and the balance point is much lower.',
        because: [
          '',
          'A little, but you would not hear that.',
          'You could still sing along in the same key.',
          'Turned down but with the door open, it would still be bright.',
        ],
      },
    ],
    sources: [
      {
        text: 'Schubert and Wolfe (2006), Does timbral brightness scale with frequency and spectral centroid?',
      },
      {
        text: 'Fletcher and Rossing (1998), The Physics of Musical Instruments',
        doi: '10.1007/978-0-387-21603-4',
      },
    ],
    builds: ['octave'],
  },
  {
    id: 'string',
    title: 'Why a fretted string sounds higher',
    gist: 'A shorter string vibrates faster. Half the length is an octave up.',
    opening:
      'Look down a guitar’s neck. The frets are not evenly spaced. They crowd together towards the body, and the twelfth sits exactly half way. Who decided that?',
    steps: [
      {
        title: 'A vibrating string is a wave going back and forth',
        text: [
          'Pluck a string and you send a bump along it. It runs to the end, turns round, runs back, and starts again. Every round trip pushes the air once in the same way, so the number of round trips in a second is the note.',
          'That tells you everything that can change it. A longer string means a longer trip and a lower note. A tighter string snaps back faster, so the bump runs faster: higher. A heavier string is more sluggish: lower.',
        ],
      },
      {
        title: 'Half the string, twice the speed',
        text: [
          'Press the string on a fret, and only the part between the fret and the bridge can swing. Half the length means half the trip and twice as many trips a second: the octave. That is why the twelfth fret has to be exactly in the middle.',
        ],
        demo: 'string',
        hint: 'Shorten the string fret by fret and watch how much each one takes away.',
      },
      {
        title: 'Every fret takes the same share of what is left',
        guess: {
          prompt: 'Fret 12 is half way along the string. Where would fret 24 be?',
          options: [
            'At the very end, where the string stops',
            'Three quarters of the way along',
            'Two thirds of the way along',
          ],
          answer: 1,
        },
        text: [
          'One fret is one semitone, so each fret has to raise the frequency by the same factor, about 1.0595, and shorten the string by the same share, about 5.6 percent *of what is left*. The first fret takes 5.6 percent of the whole string. The second takes 5.6 percent of the rest, which is less. So they crowd together.',
          'Twelve frets leave half, and twelve more leave half of that. You could go on for ever and never reach the end.',
        ],
      },
      {
        title: 'Weight and tension',
        text: [
          'All six strings are the same length, so the differences between them have to come from somewhere else. To double the frequency by tension alone you would have to pull four times as hard, and a string breaks long before that. So the low strings are made heavier instead. On a classical guitar the three low ones are wound with metal wire, which adds weight without making them stiff.',
          'The tuning pegs do the fine work: a little more pull, a little higher.',
        ],
      },
      {
        title: 'You can hear the halves',
        text: [
          'Touch a string very lightly right above the twelfth fret, without pressing it down, and pluck. You hear a clear, thin octave. Your finger has stopped the swing of the whole string, which is widest just there, and has not disturbed the swing in halves, which is still at that point anyway. The harmonics from the lesson on octaves are really in there.',
        ],
      },
    ],
    chain: [
      'A plucked string sends a wave to and fro, and the round trips in a second are the pitch.',
      'Shorter, tighter or lighter all mean more round trips, and a higher note.',
      'Half the length gives double the frequency, so fret 12 is in the middle.',
      'Each fret takes away the same share of what is left, so the frets get closer together.',
    ],
    say: {
      prompt:
        'Why does a guitar’s twelfth fret sit exactly in the middle of the string, and why do the frets get closer together?',
      points: [
        'The note depends on how long the wave needs to run along the string and back',
        'Half the length means twice as many trips a second, which is an octave, twelve semitones',
        'Every fret must raise the note by the same factor, so it takes the same share of what is left',
        'What is left gets shorter, so the shares get smaller',
      ],
    },
    questions: [
      {
        prompt:
          'Pressing at the twelfth fret halves the sounding length of the string. What happens to the note?',
        options: [
          'It drops an octave',
          'It rises a semitone',
          'It rises an octave',
          'It stays the same but gets quieter',
        ],
        answer: 2,
        explain:
          'Half the way to run means twice as many trips a second, and double the frequency is an octave up.',
        because: [
          'That would need twice the length.',
          'That is what one fret does.',
          '',
          'Length changes the note. How hard you pluck changes the loudness.',
        ],
      },
      {
        prompt:
          'Two strings have the same length and tension, but one is heavier. How do they compare?',
        options: [
          'The heavier one sounds higher',
          'The heavier one sounds lower',
          'They sound the same',
          'The heavier one is only louder',
        ],
        answer: 1,
        explain: 'More weight makes the wave run more slowly, so fewer trips fit into a second.',
        because: [
          'Heavy things are harder to get moving, not easier.',
          '',
          'Then all six strings could be the same string.',
          'It may be, but the note changes as well.',
        ],
      },
      {
        prompt: 'Why are the frets not evenly spaced?',
        options: [
          'To fit the shape of the hand',
          'Each has to shorten the string by the same share of what is left, not by the same length',
          'The neck gets wider towards the body',
          'It is a tradition without a reason',
        ],
        answer: 1,
        explain:
          'Equal steps for the ear are equal ratios. The same share of a shorter string is a shorter piece.',
        because: [
          'If only. The first frets are the ones that stretch the hand most.',
          '',
          'It does, but that is about the distance between the strings.',
          'With even frets, only the very first could be in tune.',
        ],
      },
      {
        prompt:
          'The open string sounds at 110 Hz. You press it so that two thirds of it can swing. What do you hear?',
        options: ['73 Hz', '147 Hz', '165 Hz', '220 Hz'],
        answer: 2,
        explain:
          'Two thirds of the length means one and a half times the frequency: 165 Hz, a fifth higher. That is fret 7.',
        because: [
          'A shorter string cannot sound lower.',
          'That is three quarters of the length, fret 5.',
          '',
          'That is half the length, fret 12.',
        ],
      },
    ],
    limits:
      'Pressing a string down also stretches it a little and pulls the note up. That is why, on a real guitar, the bridge sits a touch further back than half and half would say. As a formula, with length L, tension T and weight per metre m, the frequency is 1/(2L) times the square root of T/m. This is Mersenne’s law, from 1636.',
    sources: [
      {
        text: 'Fletcher and Rossing (1998), The Physics of Musical Instruments',
        doi: '10.1007/978-0-387-21603-4',
      },
    ],
    builds: ['octave', 'semitone'],
  },
  {
    id: 'tuning',
    title: 'How the guitar is tuned',
    gist: 'Low to high: E A D G B E. Five semitones between neighbours, except G to B.',
    opening:
      'From string to string a guitar climbs by 5, 5, 5, 4 and 5 semitones. One of them is odd. Is that a mistake that stuck?',
    steps: [
      {
        title: 'Why steps of five',
        text: [
          'Four fingers cover four frets without moving the hand. On one string that gives you the open note and four more: five notes in a row. If the next string starts exactly five semitones higher, it carries on just where your fingers run out. No gap, and nothing twice.',
        ],
      },
      {
        title: 'Why one step of four',
        guess: {
          prompt:
            'If all five steps between the strings were five semitones, how far apart would the lowest and the highest string be?',
          options: [
            'Two octaves exactly',
            'Two octaves and one semitone',
            'Two octaves less one semitone',
          ],
          answer: 1,
        },
        text: [
          'Five fives are 25, one more than two octaves. The outer strings would be E and F, the harshest neighbours there are, and every chord across all six strings would have both in it unless you fretted one. Take one semitone out, and it is 24: from E to E, two octaves exactly.',
          'Now chords can use open strings at both ends. The price is that every shape has to bend by one fret where it crosses from G to B. Guitarists decided long ago that this was worth it.',
        ],
        demo: 'open-strings',
        hint: 'Play the open strings from low to high and listen for the one smaller step.',
      },
      {
        title: 'Each string can tune the next',
        text: [
          'Because a string is five semitones below its neighbour, its fifth fret sounds the same note as the neighbour’s open string. Press the fifth fret, pluck both, and turn the peg until they agree. From G to B it is the fourth fret. With one note right, you can tune all the others from it.',
        ],
      },
      {
        title: 'Listen for the beating',
        text: [
          'How do you know when two notes agree? When they are close but not equal they drift in and out of step, and you hear the loudness go wah, wah, wah. The number of wahs a second is exactly the difference in hertz. Turn the peg and it slows down. When it stops, you are there.',
        ],
        demo: 'beating',
        hint: 'Bring the difference down towards zero and listen to the beating slow down. Count the beats in one second and compare with the number.',
      },
      {
        title: 'Small errors pile up',
        text: [
          'Tuning each string from the one before means passing every mistake on, and adding your own. After five strings the two E’s may not agree at all. So either take every string from one good reference, or let a tuner measure each one by itself. Then go back to the first: tightening five strings bends the neck a little, and the first ones will have dropped.',
        ],
      },
      {
        title: 'The page shows it an octave higher',
        text: [
          'The low E of a guitar is about 82 Hz, far down on the bass staff. To get guitar music on to a single treble staff, it is written one octave higher than it sounds. It only matters when you play from the same page as a piano.',
        ],
      },
    ],
    chain: [
      'Four fingers cover four frets, so the next string should start five semitones higher.',
      'Five such steps would miss two octaves by a semitone, so one step is four.',
      'That gives E A D G B E, with E at both ends.',
      'The fifth fret of one string is the next open one, except from G, where it is the fourth.',
      'Two notes that nearly agree beat against each other, and the beating stops when they do agree.',
    ],
    say: {
      prompt: 'Why is a guitar tuned E A D G B E, with one step different from the rest?',
      points: [
        'Five semitones per string, so that the next string carries on where four fingers end',
        'Five steps of five would be 25, one too many for two octaves',
        'One step is made four, so both outer strings are E and full chords do not clash',
        'It is the step from G to B',
      ],
    },
    questions: [
      {
        prompt: 'Which pair of neighbouring strings is only four semitones apart?',
        options: ['E and A', 'A and D', 'D and G', 'G and B'],
        answer: 3,
        inOrder: true,
        explain: 'Every other neighbouring pair is five semitones apart. G to B is the exception.',
        because: ['Five: F, F sharp, G, G sharp, A.', 'Five.', 'Five.', ''],
      },
      {
        prompt:
          'You want to tune the open D string from the A string. Where do you press the A string?',
        options: ['Fourth fret', 'Fifth fret', 'Seventh fret', 'Twelfth fret'],
        answer: 1,
        inOrder: true,
        explain: 'Five semitones above A is D, so the fifth fret of A is the open D.',
        because: [
          'That is the rule from G to B only.',
          '',
          'The seventh fret of A is E.',
          'The twelfth fret is A again, an octave up.',
        ],
      },
      {
        prompt:
          'Two strings are meant to be the same note, and you hear three slow beats a second. How far apart are they?',
        options: ['3 cents', '3 semitones', '3 Hz', 'It cannot be known'],
        answer: 2,
        explain: 'The number of beats a second is the difference in hertz.',
        because: [
          'It depends on the note how many cents 3 Hz are.',
          'Three semitones apart you would hear two notes, not beating.',
          '',
          'You know how far. You do not know which one is too high. Turn a peg and hear whether it slows down.',
        ],
      },
      {
        prompt: 'Why would a guitar tuned in fives all the way be awkward for full chords?',
        options: [
          'The strings would be too tight',
          'Its two outer strings would be a semitone apart in name, E and F',
          'It would have too few notes',
          'It would be too high',
        ],
        answer: 1,
        explain:
          'Six open strings then run E A D G C F. Any chord with both outer strings open would grate.',
        because: [
          'Only the top two would be a semitone higher. They would bear that.',
          '',
          'It would have one semitone more.',
          'By a semitone, on two strings.',
        ],
      },
    ],
    builds: ['string', 'interval'],
  },
];
