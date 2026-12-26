import type { Lesson } from './types';

// Where the notes are: on the keyboard and on the page.

export const NOTATION_LESSONS: Lesson[] = [
  {
    id: 'keyboard',
    title: 'How the keyboard is laid out',
    short: 'Keyboard',
    gist: 'C is the white key just left of each pair of black keys.',
    opening:
      'Look at the black keys: two, a gap, three, a gap, two, a gap. As if somebody had forgotten a few. If all the steps are equal, why not simply alternate white and black?',
    steps: [
      {
        title: 'Every key is one semitone from the next',
        text: [
          'Count white and black together, and there are twelve keys before the pattern repeats, one for each semitone of the octave. A black key is not a special kind of note. It is one more step in the same even ladder, set back and made narrow so that a hand can reach an octave.',
        ],
      },
      {
        title: 'Seven of the twelve have names of their own',
        text: [
          'The lesson on twelve notes stacked up fifths. After seven of them you have seven different notes that lie fairly evenly in the octave: enough to sing nearly any tune. Those are the seven with plain letters, A to G, and they are the white keys.',
        ],
        demo: 'chain',
        hint: 'Add one fifth at a time, starting from F. The first seven fill the white keys. Where does the eighth one go?',
        after: [
          'Keep going and the next five land in the gaps between the white ones. Those are the black keys. A black key takes its name from a neighbour: the one above F is F sharp, and because it is also the one below G, it is G flat as well.',
        ],
      },
      {
        title: 'Why two of the gaps are empty',
        guess: {
          prompt:
            'From one C to the next there are seven spaces between neighbouring white keys, and five black keys to put in them. How many spaces stay empty?',
          options: ['None', 'One', 'Two', 'Three'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'Seven steps have to add up to twelve semitones. If five of the steps are two semitones wide and two are one semitone wide, it works out: 5 times 2 and 2 times 1 make 12. The wide ones have room for a black key in the middle. The narrow ones have not.',
          'The narrow ones are E to F and B to C. Those white keys are next-door neighbours already, a single semitone apart. Between those two places the black keys fall into a group of two and a group of three.',
        ],
      },
      {
        title: 'The uneven pattern is your map',
        text: [
          'If white and black alternated all the way, every spot would look like every other, and you could never tell where you were, by eye or by touch. Because the two groups differ, each place in the pattern comes only once in an octave.',
          'So learn two places. *C is the white key just left of the two black ones. F is the white key just left of the three.* Everything else is at most two white keys away from one of them.',
        ],
        demo: 'keys',
        hint: 'Find every C by looking only at the black keys. Then every F. Then try to name the others from there.',
      },
      {
        title: 'Which C is middle C',
        text: [
          'Middle C is the C nearest the middle of a piano, about 262 Hz. Musicians number it C4, because on a full piano it is the fourth C from the left. A keyboard with 61 keys starts higher up, so there it is the third C from the left.',
          'Right-hand music mostly lives above it and left-hand music below it. That makes it the best key to find first, and the one to put your thumb on when you are lost.',
        ],
      },
    ],
    chain: [
      'All keys, white and black, are one semitone apart.',
      'Seven stacked fifths give the seven letters, the white keys. Five more give the black ones.',
      'Seven steps must make twelve semitones, so two of them are narrow: E to F and B to C.',
      'No black key fits there, and that makes the pattern of twos and threes.',
      'The pattern shows you where you are: C is left of the two, F is left of the three.',
    ],
    say: {
      prompt: 'Somebody asks why there is no black key between E and F. What do you tell them?',
      points: [
        'Every key is one semitone from the next, whatever its colour',
        'E and F are already one semitone apart, so nothing fits in between',
        'The seven letters are unevenly spaced: five wide steps and two narrow ones',
        'That unevenness is useful, because it shows you where you are',
      ],
    },
    questions: [
      {
        prompt: 'How do you find a C on the keyboard?',
        options: [
          'It is the white key just left of a group of two black keys',
          'It is the white key just left of a group of three black keys',
          'It is the white key in the middle of a group of two black keys',
          'It is any white key with no black key on its left',
        ],
        answer: 0,
        explain: 'Left of the two black keys is C. Left of the three black keys is F.',
        because: [
          '',
          'That is F, the other landmark.',
          'That is D.',
          'C has none on its left, but neither has F. You need the group on its right to tell them apart.',
        ],
      },
      {
        prompt: 'Which two pairs of neighbouring white keys have no black key between them?',
        options: [
          'C to D and G to A',
          'E to F and B to C',
          'A to B and D to E',
          'F to G and B to C',
        ],
        answer: 1,
        explain:
          'Those two pairs are only one semitone apart, so there is nothing to put between them.',
        because: [
          'C sharp and G sharp are in between.',
          '',
          'A sharp and D sharp are in between.',
          'B to C is right, but F sharp lies between F and G.',
        ],
      },
      {
        prompt: 'How many semitones is it from F up to the next B?',
        options: ['4', '5', '6', '7'],
        answer: 2,
        explain: 'F to G, G to A and A to B are three wide steps of two semitones each.',
        because: [
          'Count the black keys too: F sharp, G, G sharp, A, A sharp, B.',
          'That would take you to B flat.',
          '',
          'That would take you to C. There is no narrow step between F and B.',
        ],
      },
      {
        prompt:
          'You are looking at the white key in the middle of a group of two black keys. Which is it?',
        options: ['C', 'D', 'E', 'G'],
        answer: 1,
        explain: 'C is to the left of the pair, E to the right, and D sits between the two.',
        because: [
          'C is the white key just left of the pair.',
          '',
          'E is the white key just right of the pair.',
          'G is inside the group of three.',
        ],
      },
    ],
    builds: ['semitone'],
  },
  {
    id: 'staff',
    title: 'How the staff shows pitch',
    short: 'Staff',
    gist: 'Each line and each space is one letter. The clef says which.',
    opening:
      'Five lines and a dot somewhere on them. A beginner counts up from the bottom. Somebody who reads music just sees the note. What have they learned to see?',
    steps: [
      {
        title: 'The staff is a graph',
        text: [
          'Time runs from left to right and pitch from bottom to top. That is all it is: a drawing of the tune. When the tune climbs, the notes go up the page. When a note repeats, they stay level. You can see the shape of a melody before you can name a single note of it.',
        ],
      },
      {
        title: 'One place on the staff is one letter',
        text: [
          'A note sits on a line or in a space. Every move from a line to the space next to it, or from a space to the line next to it, is one letter, which means one white key.',
          'Notice what this drawing leaves out. E to F is one place and F to G is one place, although the first is one semitone and the second is two. The staff counts letters, not semitones. It is a trade: seven places to an octave instead of twelve keep the picture small enough to take in at a glance. What is lost has to be written in front of the note: a sharp (♯) for one semitone up, a flat (♭) for one down.',
        ],
      },
      {
        title: 'A clef pins one line down',
        guess: {
          prompt:
            'Five bare lines do not say which notes they are. What is the least you would have to be told to read them?',
          options: [
            'The name of every line',
            'The name of one line',
            'The names of the lowest and the highest line',
            'The key the tune is in',
          ],
          answer: 1,
        },
        text: [
          'One is enough, because the rest follow by counting. That is the whole job of a clef, and the two common ones are letters that have grown decorations over the centuries.',
          'The treble clef is a G. Its curl wraps round the second line from the bottom, and that line is the G above middle C. The bass clef is an F. Its two dots stand on either side of the second line from the top, and that line is the F below middle C.',
        ],
        demo: 'staff',
        hint: 'Go to the line the clef points at. Then step away from it, one place at a time, and say the letter before you look.',
      },
      {
        title: 'Middle C hangs between the two staves',
        text: [
          'Put the bass staff underneath the treble staff. The top line of the lower one is A, and the bottom line of the upper one is E. Between them there is only room for B, C and D. Middle C gets a short line of its own, a *ledger line*, exactly half way: one line below the treble staff, or one line above the bass staff. It is the same key both times.',
          'So you can think of piano music as one tall graph of eleven lines, with the middle one rubbed out to make it easier on the eye.',
        ],
      },
      {
        title: 'Reading fast means landmarks and distances',
        text: [
          'Counting up from the bottom line always works and is always slow. People who read fluently know a few places cold: treble G, middle C, bass F. Everything else they read as a distance from the note before. Same place: play it again. Next door: next key. Line to line, or space to space: skip one.',
          'That is how this app teaches it. Single notes first, until the landmarks need no thinking, and then short passages, where the distances do most of the work.',
        ],
      },
    ],
    chain: [
      'The staff is a graph: time to the right, pitch upwards.',
      'Each line and each space is one letter. Sharps and flats carry what the letters cannot.',
      'A clef names one line, and the others follow by counting.',
      'Middle C lies on its own short line, exactly between the two staves.',
      'Fluent readers know a few landmarks and read the rest as distances.',
    ],
    say: {
      prompt:
        'Explain to somebody who has never seen written music how those dots say which key to press.',
      points: [
        'Higher on the page is higher in pitch, and left to right is time',
        'Neighbouring places (line, space, line) are neighbouring letters',
        'The clef names one line: treble marks a G, bass marks an F',
        'From that line you count, or better, you measure from the note before',
      ],
    },
    questions: [
      {
        prompt:
          'The bottom line of the treble staff is E. Which note sits in the space just above it?',
        options: ['D', 'F', 'G', 'A'],
        answer: 1,
        explain: 'From a line to the next space is one letter up: E, then F.',
        because: [
          'D is one letter down: the space just below that line.',
          '',
          'G is the next *line*, two letters up.',
          'A is the next space after that one.',
        ],
      },
      {
        prompt: 'Which line does the treble clef name, and what is it called?',
        options: [
          'The bottom line, E',
          'The second line from the bottom, G',
          'The middle line, B',
          'The top line, F',
        ],
        answer: 1,
        explain: 'The clef is an old letter G, and its curl wraps round the line that is G.',
        because: [
          'It is E, but you know that only by counting down from the G.',
          '',
          'It is B, two letters up from the G line.',
          'It is F, but the clef that names an F line is the bass clef.',
        ],
      },
      {
        prompt:
          'A note sits on the middle line, and the next one sits on the line above it. How far did the tune move?',
        options: ['One letter', 'Two letters', 'Three letters', 'It stayed'],
        answer: 1,
        inOrder: true,
        explain:
          'Line to line passes over the space in between. In the treble clef that is B, C, D: from B to D, a third.',
        because: [
          'One letter is from a line to the space next to it.',
          '',
          'It feels like three because three letters take part: B, C, D. The move is two.',
          'Then the notes would be level.',
        ],
      },
      {
        prompt:
          'On the staff E to F and F to G look equally far. How far apart are they on the keyboard?',
        options: [
          'Equally far there too',
          'E to F is one semitone and F to G is two',
          'E to F is two semitones and F to G is one',
          'Both are three semitones',
        ],
        answer: 1,
        explain:
          'The staff counts letters. E and F are next-door neighbours, while a black key sits between F and G.',
        because: [
          'The staff counts letters, and letters are not evenly spaced.',
          '',
          'There is no black key between E and F.',
          'No two neighbouring white keys are ever that far apart.',
        ],
      },
      {
        prompt:
          'The top line of the bass staff is A. Which note is on the first ledger line above it?',
        options: ['B', 'Middle C', 'D', 'E'],
        answer: 1,
        explain: 'A on the line, B in the space, C on the next line: middle C.',
        because: [
          'B sits in the space between the two lines.',
          '',
          'D is the space above the ledger line.',
          'E is the bottom line of the treble staff.',
        ],
      },
    ],
    sources: [
      {
        text: 'Furneaux and Land (1999), The effects of skill on the eye-hand span during musical sight-reading',
        doi: '10.1098/rspb.1999.0943',
      },
    ],
    builds: ['keyboard'],
  },
  {
    id: 'loudness',
    title: 'Loud and soft on the page',
    short: 'Loud, soft',
    gist: 'p is soft, f is loud, and a wedge is the way from one to the other.',
    opening:
      'Under the notes stand letters: p, mf, ff. No page says how many decibels that is, and two pianists play the same f at different strengths. What use is a sign that does not say how loud?',
    steps: [
      {
        title: 'Two Italian words make six steps',
        text: [
          'The p is short for *piano*, Italian for soft, and the f for *forte*, loud. An m in front is short for *mezzo*, half. The same letter twice means more of it. So there is a ladder of six steps in common use: pp, p, mp, mf, f, ff.',
          'The instrument has its name from there. A harpsichord plucks its strings, and plucks them almost equally hard however you press the key. Around 1700, in Florence, Bartolomeo Cristofori built one that strikes them with hammers instead, and so answers to the hand. A writer of the time called it *gravicembalo col piano, e forte*: a harpsichord with soft and loud. Of that long name one word is left.',
        ],
      },
      {
        title: 'A letter says louder than before, not how loud',
        text: [
          'A letter is a step on a ladder, not an amount. Only the order is sure: an f is louder than the mf before it. How far apart the steps lie is left to the player, the instrument and the room.',
          'That is enough, because what you hear is the *change*. A tune that has been soft for a minute and then turns loud startles you, on a small piano as in a big hall. Nobody in the hall could have said how many decibels it was.',
          'So a letter stands only where something changes, and holds until the next one. Twenty notes with a single f under the first are all loud.',
        ],
      },
      {
        title: 'Equal steps for the ear are equal multiplications',
        guess: {
          prompt:
            'In this app each step up the ladder doubles the power of the sound. From pp to ff there are five steps. How many times the power is that?',
          options: ['5 times', '10 times', '32 times', '100 times'],
          answer: 2,
        },
        text: [
          'The ear compares by how many times, not by how much more. You met that with height: every semitone multiplies the frequency by the same number. With loudness it is the same. Here each step doubles the power, which engineers call 3 decibels, and five doublings make 2 times 2 times 2 times 2 times 2: 32.',
          'And yet ff does not sound 32 times as loud as pp. Listeners who had to say when a tone was twice as loud said so when it had about ten times the power. By that measure ff sounds not quite three times as loud as pp here. The ear squeezes an enormous range into a few steps, and so a ladder of six letters is enough for it.',
        ],
        demo: 'ladder',
        hint: 'Go up the ladder one step at a time. Then jump from pp to ff. Which of the two is a surprise?',
      },
      {
        title: 'A wedge is the way between two steps',
        text: [
          'A long wedge under the notes that opens to the right says: get louder, bit by bit, from here to there. Its Italian name is *crescendo*, growing. One that closes is a *diminuendo*, getting less.',
          'It begins at the loudness you are at and leads to the letter where it ends. If there is no letter, one or two steps are meant.',
          'The easy mistake is to be loud at once where the wedge begins. Where it begins its two lines still touch, and *there you are as soft as before*. All of the growing is still to come.',
        ],
      },
      {
        title: 'What is fed can grow, and what is struck can only fade',
        guess: {
          prompt:
            'You strike a key of a piano and hold it down. How can you make that note louder while it sounds?',
          options: [
            'By pressing the key harder',
            'By putting the pedal down',
            'Not at all: it can only fade',
          ],
          answer: 2,
          inOrder: true,
        },
        text: [
          'Whatever sounds gives its energy away, as sound and as warmth. The string of a piano gets all of its energy in one blow that is over in a few thousandths of a second. From then on it only loses. Pressing harder on a key that is down changes nothing, because the hammer has long left the string.',
          'A bow, a breath and a voice work differently. They *feed* the tone for as long as it lasts, and they can feed it more from one moment to the next. So a violin, a horn or a singer can hold one single note and let it grow until it lifts you off your chair.',
        ],
        demo: 'one-note',
        hint: 'Let the violin hold the note, then the horn, then the piano. The line under the wedge is measured while they sound.',
        after: [
          'On a piano a crescendo is therefore made of many notes, each struck a little harder than the last. The page draws the same wedge for both, and means the same by it: only the way to do it is another one.',
        ],
      },
      {
        title: 'Played louder is also brighter',
        text: [
          'There is something that no volume knob can do. Strike a string harder or blow a horn harder, and the high vibrations in the tone grow more than the low ones. It gets not only stronger but brighter, and your ear knows that. A trumpet far away reaches you faintly, and still you hear that somebody is playing it with all their might.',
          'When listeners had to say how loud single notes had been *played*, from very soft to very loud, the colour of the tone counted as much as its strength.',
        ],
      },
    ],
    chain: [
      'p is short for soft and f for loud, and six such letters make a ladder.',
      'A letter tells you to be louder or softer than before, and holds until the next one.',
      'The ear hears equal steps where the power is multiplied by the same number each time.',
      'A wedge leads from one step to another, and begins where you already are.',
      'What is fed as it sounds can grow within one note. What is struck once can only fade.',
    ],
    say: {
      prompt:
        'A friend at the piano finds a wedge that opens under one long note, and asks how to play that. What do you tell them?',
      points: [
        'A wedge that opens means getting louder from where it begins to where it ends',
        'The string of a piano gets all of its energy at once, so its note can only fade',
        'A bow, a breath or a voice goes on feeding the tone, so there one note can grow',
        'On a piano it takes several notes for that, each a little louder than the one before',
      ],
    },
    questions: [
      {
        prompt: 'Which of these goes from soft to loud?',
        options: [
          'pp, p, mp, mf, f, ff',
          'mp, p, pp, mf, f, ff',
          'pp, p, mp, f, mf, ff',
          'p, pp, mp, mf, ff, f',
        ],
        answer: 0,
        explain:
          'An m means half: mp is only half as soft as p, so it is louder, and mf is only half as loud as f.',
        because: [
          '',
          'Twice the letter is more of it, so pp is the softest of all.',
          'Half loud comes before loud.',
          'Twice the letter is more of it: pp is softer than p, and ff louder than f.',
        ],
      },
      {
        prompt:
          'There is an f under the first note of a line, and no letter under the twelve that follow. How loud are those?',
        options: [
          'As loud as the first, until another letter comes',
          'Of ordinary loudness, because the f is for one note',
          'A little softer each time, because nothing keeps them up',
        ],
        answer: 0,
        explain: 'A letter stands where something changes, and holds until the next one.',
        because: [
          '',
          'A sign for one single note is an accent, the small wedge right at its head.',
          'Getting softer would need a wedge that closes.',
        ],
      },
      {
        prompt:
          'If each step doubles the power of the sound, how many times the power of p has f, with mp and mf in between?',
        options: ['3 times', '4 times', '6 times', '8 times'],
        answer: 3,
        explain: 'From p to f there are three steps: to mp, to mf, to f. Three doublings are 8.',
        because: [
          'Three is the number of steps, and each of them multiplies.',
          'That is two doublings, as far as mf.',
          'Three times two adds the steps up. They multiply.',
          '',
        ],
      },
      {
        prompt: 'Why can a singer let one note grow, and a pianist cannot?',
        options: [
          'The breath goes on feeding the tone, and a hammer strikes the string only once',
          'A voice is stronger than the string of a piano',
          'The key of a piano cannot be pressed far enough down',
          'A pianist needs both hands for it',
        ],
        answer: 0,
        explain:
          'What sounds loses energy all the time. It can only grow where more is put in than is lost.',
        because: [
          '',
          'A piano is easily louder than a voice. It is about what comes after the beginning.',
          'However far it goes, the hammer has left the string by then.',
          'A second hand can only strike another string, or the same one anew.',
        ],
      },
    ],
    limits:
      'How far apart the letters lie is a choice of this app: 3 decibels a step. Players differ, and each of them differs from one piece to the next. When the app plays louder it plays the same recording stronger, and not brighter, so its ff is tamer than that of an orchestra. An organist cannot blow harder either: there a note grows when pipes are added, or when the shutters in front of them are opened.',
    sources: [
      {
        text: 'Powers (2003), The Piano: The Pianofortes of Bartolomeo Cristofori, 1655 to 1731, The Metropolitan Museum of Art',
      },
      { text: 'Stevens (1955), The measurement of loudness', doi: '10.1121/1.1908048' },
      {
        text: 'Fabiani and Friberg (2011), Influence of pitch, loudness, and timbre on the perception of instrument dynamics',
        doi: '10.1121/1.3633687',
      },
    ],
    builds: ['sound', 'semitone', 'staff'],
  },
];
