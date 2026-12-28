import type { Lesson } from './types';

// The signs around the notes: what each kind of them asks for, and why it can
// be asked at all. Where a lesson says how this app plays a sign, or in which
// order a page goes, tests/signs.test.ts works it out.

const VERSUCH = 'https://versuch.cpebach.org/v-html/part-I';

export const SIGN_LESSONS: Lesson[] = [
  {
    id: 'touch',
    title: 'Dots, lines and hats at a note',
    short: 'At a note',
    gist: 'A dot over the head lets go early, a line holds on, and > strikes harder.',
    opening:
      'Place and shape of a note tell you which key to press and when the next one comes. Everything is said, it seems. And yet the same four notes can be tapped like drops of water or leaned on one by one, and not a single note on the page would look different. What did the page leave open?',
    steps: [
      {
        title: 'The shape says when the next note comes, not how long this one sounds',
        guess: {
          prompt:
            'Four quarter notes at 60 beats a minute, one every second. You let go of each key after half a second. What have you played?',
          options: ['Still four quarter notes', 'Four eighth notes', 'Something twice as fast'],
          answer: 0,
        },
        text: [
          'A quarter note takes one second at this speed. Look at what that second is: the way from the *beginning* of this note to the *beginning* of the next. That is what the shape fixes, and it is all that your foot can tap along to.',
          'How much of the second is filled with sound is another matter. You can hold the key until the last moment, or let go at once and leave the rest of it empty. In a program you would keep two numbers for each note: when it starts and when it stops. The shapes give you every start. When it stops, and how hard it starts, is mostly left to you.',
        ],
      },
      {
        title: 'A dot at the head: let go early',
        text: [
          'Where the page wants a say in that, it puts a small sign over or under the head. A *dot* there says: let go early. The next note still comes on its beat, so what is left of the time is silence. The Italian name is *staccato*, detached.',
          'How early is not written. This app gives such a note half of its time. Five pianists who were measured in a slow movement by Mozart gave it about 40 percent. Carl Philipp Emanuel Bach wrote in 1753: always a little less than half.',
          'Do not take it for the dot *behind* the head. That one makes the note half as long again, and so it moves the start of the next. The dot over or under the head never does.',
        ],
      },
      {
        title: 'A line at the head: all of its time',
        text: [
          'A short *line* asks for the opposite: hold this note to the very end. The name is *tenuto*, held. That sounds like nothing special, but an ordinary note is not held to the end. A finger leaves its key a moment before the next one goes down, and here that costs an ordinary note 6 percent of its time. With a line there is no gap at all.',
          'A dot *and* a line together meet in the middle: apart, but only just. Such a note gets three quarters of its time.',
        ],
        demo: 'let-go',
        hint: 'Each block is a note as it is heard: its dark edge is the beginning, and it is as wide as the note sounds. Change the sign and watch. What moves, and what stays where it is?',
      },
      {
        title: 'A wedge at the head: harder than its neighbours',
        guess: {
          prompt:
            'In a soft line, marked p, one note has the sign > at its head. How loud is that note?',
          options: [
            'A little louder than the soft notes around it',
            'As loud as the loudest note of the piece',
            'Just as loud as an f',
          ],
          answer: 0,
        },
        text: [
          'The sign > right at a head is an *accent*: begin this note harder than the ones around it. It names no loudness, only a difference. In a soft line the accented note is still rather soft, and with the next note it is over. Here it adds 2.5 decibels, a little less than one step on the ladder from pp to ff.',
          'The *hat*, ^, says the same more strongly. Its name is *marcato*, marked. And sf or sfz under a note, for *sforzando*, forced, asks for a sudden blow in the middle of whatever is going on.',
          'A difference needs something to differ from. Put an accent on every note of a bar, and none of them stands out any more: the bar is simply louder.',
        ],
      },
      {
        title: 'Short and strong are two different things, so signs add up',
        text: [
          'When a finger leaves its key, and how fast it went down, have nothing to do with each other. So a note can have a sign for each. A dot with an accent is short *and* hard. A line with an accent is hard and held to the end. Nothing contradicts anything: read them one by one.',
          'And do not take the accent for the long wedge under many notes. That one is the way from soft to loud or back again. An accent is hardly wider than a head, and it belongs to that one note.',
        ],
        demo: 'at-a-note',
        hint: 'Now the third note alone has the signs. A block is as wide as its note sounds, and as tall as it is struck hard. Change one row, then the other. Does either sign touch what the other one does?',
      },
    ],
    chain: [
      'The shape of a note fixes when the next one begins. How long this one sounds and how hard it begins are left open.',
      'A dot over or under the head says: let go early. A line says: hold it to the end.',
      'The sign > says: begin harder than the notes around it. The hat ^ says it more strongly.',
      'Length and strength are two different things, so a note can have a sign for each.',
      'None of these signs moves the beat.',
    ],
    say: {
      prompt:
        'A friend sees dots over a row of quarter notes and plays the row twice as fast. What do you tell them?',
      points: [
        'The dots shorten the sound, not the time until the next note',
        'The beat stays, and every note still begins on it',
        'What is left of the time of each note is silence',
        'A dot behind the head is another sign: it makes the note longer',
      ],
    },
    questions: [
      {
        prompt:
          'Quarter notes at 60 beats a minute, with a dot over every head. How long is it from the beginning of one to the beginning of the next?',
        options: ['Half a second', 'One second', 'One and a half seconds'],
        inOrder: true,
        answer: 1,
        explain:
          'The dot takes sound away, not time. The beat stays where it is, and what is left of the second is silence.',
        because: [
          'About that long each note sounds. The next one still waits for its beat.',
          '',
          'That would be a dot behind the head. It makes a note half as long again.',
        ],
      },
      {
        prompt: 'In a soft line one note has the sign > at its head. What do you do there?',
        options: [
          'Play it a little stronger than the notes around it',
          'Play it as loudly as you can',
          'Get louder and louder from there on',
        ],
        answer: 0,
        explain: 'An accent is a difference from the neighbours, and it is over with its note.',
        because: [
          '',
          'It names no loudness. In a soft line the accented note is still rather soft.',
          'That is the long wedge under many notes. This one is hardly wider than a head.',
        ],
      },
      {
        prompt: 'A note has a dot and the sign > at its head. How does it go?',
        options: [
          'Short, and harder than its neighbours',
          'Short, and therefore softer',
          'Long and hard, because the > wins',
        ],
        answer: 0,
        explain:
          'One sign is about when the finger leaves the key, the other about how fast it goes down. Both hold.',
        because: [
          '',
          'Short and soft are two different things. The dot says nothing about strength.',
          'Neither of them wins. They do not speak of the same thing.',
        ],
      },
      {
        prompt: 'Which sign asks you to hold a note for all of its time?',
        options: [
          'A short line at the head',
          'A dot over the head',
          'The hat, ^',
          'A dot behind the head',
        ],
        answer: 0,
        explain: 'The line is called tenuto, held.',
        because: [
          '',
          'That one lets go early.',
          'That one is about strength, not about length.',
          'That one makes the note half as long again. It changes when the next note comes.',
        ],
      },
    ],
    limits:
      'Half of its time is a rule of thumb. How short a dot is depends on the speed, the instrument and the taste of whoever plays. Some pages have a small upright wedge in its place. For Bach it meant the same as the dot, elsewhere it is meant shorter still. This app plays both alike.',
    sources: [
      {
        text: 'Bresin and Battel (2000), Articulation Strategies in Expressive Piano Performance, Journal of New Music Research 29(3)',
        doi: '10.1076/jnmr.29.3.211.3092',
      },
      {
        text: 'Carl Philipp Emanuel Bach (1753), Versuch über die wahre Art das Clavier zu spielen, part I, chapter 3, § 17',
        url: `${VERSUCH}/chapter-3/I-3-p17.html`,
      },
    ],
    builds: ['note-values', 'loudness'],
  },
  {
    id: 'slur',
    title: 'Slurs: many notes on one breath',
    short: 'Slurs',
    gist: 'Under one slur only the first note gets a new beginning.',
    opening:
      'A long curved line lies over a row of notes. It changes neither the height nor the length of a single one of them. Rub it out, and every note is still right. So what is it there for?',
    steps: [
      {
        title: 'It says which notes get a beginning of their own',
        text: [
          'Sing four notes on “la la la la”. Now sing the same four on one long “aah”. The notes are the same, and so is the rhythm. But the first time your tongue gave each of them a new beginning. The second time only the first one got one, and the other three grew out of the note before.',
          'This is what the curve says: the notes under it hang on *one breath*. Somebody with a violin takes them on one stroke of the bow and moves only the fingers of the other hand. Somebody with a flute blows once. The curve is called a *slur*, and playing like this is called *legato*, Italian for bound.',
        ],
      },
      {
        title: 'Same height, one sound: then it is a tie',
        guess: {
          prompt:
            'A curve joins two notes, and both are a G on the same line. How many times does a G begin?',
          options: ['Once', 'Twice'],
          inOrder: true,
          answer: 0,
        },
        text: [
          'You know that curve already. Between two neighbours of the *same* height it is a tie: their lengths add up, and there is only one sound. The slur looks the same, so the heads have to decide. Two notes, next to each other, at the same height: a tie. Everything else is a slur.',
          'It is no accident that they look alike. Both say: *no new beginning here*. If the next note is another one, only the finger changes. If it is the same one, there is nothing left to change, and the sound simply goes on.',
        ],
      },
      {
        title: 'A piano can only strike, so it leaves no gap',
        guess: {
          prompt:
            'In a piano a hammer strikes the string, and from then on the tone fades. What can a pianist do for four notes under a slur?',
          options: [
            'Keep each key down until the next one is down',
            'Strike the first key only',
            'Press the keys more softly',
          ],
          answer: 0,
        },
        text: [
          'A piano has no breath. Each of the four notes is struck, so each has a beginning, whatever the page says. What a pianist can do is to leave no hole between them: the finger stays on its key until the next one is down, or a moment longer.',
          'That has been measured. When pianists play legato, two keys are down together for a short while. The slower they play, the longer it is, and it differs a lot from one pianist to the next. On your keyboard it is the same: do not lift a finger before the next one has arrived.',
        ],
        demo: 'one-bow',
        hint: 'Higher notes stand higher here, and a dark edge is a new beginning. Take the slur away and put it back, first on the violin and then on the piano. What does it change on each?',
      },
      {
        title: 'Where a slur ends, something is let go',
        text: [
          'A row of notes is like a sentence, and the slurs are its words. There is no rest between two words, and still you hear where one ends. So two slurs over two notes each are something else than one slur over all four: the third note gets a beginning of its own.',
          'Leopold Mozart taught the violin, and one very gifted child. In 1756 he wrote how the notes under a slur go: the first of them a little more strongly and a little longer, the others drawn on to it and getting less. *Lean on the first, let go of the last.* In this app whoever plays with a bow or a breath makes the last one softer too, by half a step on the ladder from pp to ff.',
        ],
      },
      {
        title: 'Dots under a slur: apart, but on one breath',
        text: [
          'A dot says: let go. A slur says: stay. When both stand there they seem to quarrel, and they meet in the middle. The notes share one breath or one bow, and within it they are gently set apart. Here each of them gets three quarters of its time, as with a dot and a line. The name is *portato*, carried.',
        ],
      },
    ],
    chain: [
      'A slur changes neither height nor length. It says which notes hang on one breath.',
      'Under it only the first note gets a new beginning. The others grow out of the one before.',
      'Between two neighbours of the same height the curve is a tie, and there is only one sound.',
      'A piano has to strike every note, so there each key stays down until the next one is down.',
      'Where a slur ends you let go for a moment, as between two words.',
    ],
    say: {
      prompt:
        'A violinist and a pianist read the same slur over four notes. What does each of them do, and why is it not the same?',
      points: [
        'Under a slur only the first note gets a new beginning',
        'The violinist takes all four on one stroke of the bow',
        'In a piano a hammer strikes every note, so each of them has a beginning there',
        'The pianist leaves no gap: each key stays down until the next one is down',
      ],
    },
    questions: [
      {
        prompt:
          'Over four different notes lie two slurs, each over two of them. Which notes get a new beginning?',
        options: ['Only the first', 'The first and the third', 'All four'],
        inOrder: true,
        answer: 1,
        explain: 'Each slur is one breath, and each breath begins anew.',
        because: ['That would be one slur over all four.', '', 'That would be no slur at all.'],
      },
      {
        prompt: 'A curve joins two neighbouring notes on the same line. What does it ask for?',
        options: [
          'One sound, as long as both together',
          'Two notes, joined without a gap',
          'Two notes, the second one softer',
        ],
        answer: 0,
        explain:
          'Same height, next to each other: that is a tie. Nothing changes, so nothing begins again.',
        because: [
          '',
          'That is a slur, and a slur needs notes of different heights.',
          'Getting softer towards the end belongs to a slur, and there two sounds are needed.',
        ],
      },
      {
        prompt: 'What does a finger do under a slur, on a piano or a keyboard?',
        options: [
          'It stays on its key until the next one is down',
          'It lets go a moment before the next one',
          'It presses harder than the finger before',
        ],
        answer: 0,
        explain: 'Every key strikes anew there. But it can be done without a gap.',
        because: [
          '',
          'That is how ordinary notes go: with a small gap.',
          'A slur says nothing about pressing harder. If anything, its last note is softer.',
        ],
      },
      {
        prompt: 'Over four notes there are dots, and over the dots a slur. How do they go?',
        options: [
          'On one breath, but gently set apart',
          'As short as they can be',
          'Joined, as if the dots were not there',
        ],
        answer: 0,
        explain: 'Both signs count, and they meet in the middle. It is called portato.',
        because: [
          '',
          'That would be the dots alone. The slur holds them back.',
          'That would be the slur alone. The dots let go a little.',
        ],
      },
    ],
    limits:
      'A slur can mean two things. For a violin it is also a practical order: these notes on one stroke of the bow. In piano music it may lie over a whole sentence that no bow could hold, and then it says what belongs together. And some slurs in printed music come from an editor and not from the composer.',
    sources: [
      {
        text: 'Repp (1995), Acoustics, perception, and production of legato articulation on a digital piano, Journal of the Acoustical Society of America 97(6)',
        doi: '10.1121/1.413065',
      },
      {
        text: 'Repp (1997), Acoustics, perception, and production of legato articulation on a computer-controlled grand piano, Journal of the Acoustical Society of America 102(3)',
        doi: '10.1121/1.420110',
      },
      {
        text: 'Leopold Mozart (1756), Versuch einer gründlichen Violinschule, quoted by the National Centre for Early Music',
        url: 'https://ncem.co.uk/slurs/',
      },
    ],
    builds: ['tie', 'touch'],
  },
  {
    id: 'waiting',
    title: 'Signs that stop the clock',
    short: 'Waiting',
    gist: 'Under a half circle with a dot the count stands still until somebody goes on.',
    opening:
      'So far everything has run on a steady beat, like a clock. Then a half circle with a dot in it stands over a note, and a whole orchestra stops in the middle of the road. Nobody counts any more. How do they know when to go on?',
    steps: [
      {
        title: 'A beat is a promise, and this sign takes it back',
        text: [
          'A steady beat is a promise: you know when the next one comes before it is there. That is why many people can play together at all. The half circle with the dot takes the promise back for one note. The note goes on sounding, and nobody counts until somebody decides to go on.',
          'Its name is *fermata*, Italian for a stop, as at a bus stop. In English it is also called a pause or a hold.',
        ],
      },
      {
        title: 'It adds time, and the count does not run on',
        guess: {
          prompt:
            'In a bar of four, the note on beat three has a fermata. You hold it for as long as three beats would take. Which beat comes next?',
          options: ['Beat four', 'Beat two of the next bar', 'Beat three of the next bar'],
          answer: 0,
        },
        text: [
          'Here is the difference to a note that is simply longer. A half note takes two beats, and a metronome that runs along clicks in the middle of it. Under a fermata no beat goes by at all. The clock is stopped, and when it starts again it goes on from the very place where it stood. After a hold on three comes four, however long it took.',
          'A timer in a program has the same two ways. You can set it to a later moment, or you can pause it. A longer note sets it later. A fermata pauses it.',
        ],
        demo: 'stopped-clock',
        hint: 'Hold the third note for longer and longer. The numbers under the blocks are the count. What happens to the four? Then compare it with a note that is simply longer.',
        after: [
          'When this app plays a piece, it holds such a note half as long again as it is written, but waits at least 0.3 and never more than 1.2 seconds. It does not know what the place means, so it stays modest. You may take more.',
        ],
      },
      {
        title: 'How long? Somebody has to decide',
        text: [
          'The page does not say how long. Whoever plays alone waits as long as the place seems to ask for. Whoever plays with others has a problem: the beat that kept them together is gone. So one of them gives a sign. A head nods, a bow is lifted, somebody breathes in.',
          'Forty pianists were measured at this. They played a tune with such signs, first alone and then in pairs. In pairs they waited *shorter*, and on the notes after a wait the two were less exactly together than elsewhere.',
        ],
      },
      {
        title: 'A comma is a breath, and it costs no beat',
        guess: {
          prompt:
            'Above the staff, between two notes, stands a comma: take a breath. The next note still comes on its beat. Where does the time for the breath come from?',
          options: [
            'From the end of the note before',
            'From the beginning of the next note',
            'The beat waits for it',
          ],
          answer: 0,
        },
        text: [
          'The comma does what a comma does in a sentence: it makes a small gap. The beat goes on, so the gap has to be taken from somewhere, and it is taken from the note *before*. That one ends a little early. Here it gives away up to a quarter of a second.',
          'You find it in piano music as well. The fingers need no air there, but the music has the same gap in it.',
          'Two slanted strokes through the uppermost line are the strong form. There the sound breaks off, and the clock stops with it. It is called a *caesura*, Latin for a cut.',
        ],
      },
      {
        title: 'Between going and stopping lies slowing down',
        text: [
          'Slowing down is written *rit.*, for *ritardando*. And where a piece ends, many players slow down without any sign. That has been measured, and laid beside films of people who run and come to a stop. The two curves are strikingly alike: hardly slower at first, and then more and more, as if somebody pulled a brake with the same force all the time.',
          'So the beat has three ways to go: it keeps on, it runs out, or it stands still.',
        ],
      },
    ],
    chain: [
      'A steady beat lets everybody know when the next one comes.',
      'A fermata stops the count on one note. Afterwards it goes on from the same place.',
      'How long it lasts is not written. Together, somebody has to give a sign for going on.',
      'A comma takes a breath from the end of the note before. The beat does not wait for it.',
    ],
    say: {
      prompt: 'What is the difference between a half note and a quarter note with a fermata?',
      points: [
        'A half note lasts two beats, and they can be counted',
        'Under a fermata nobody counts: the beat stands still',
        'Afterwards the count goes on with the beat that would have come next',
        'How long it is held is not written, so somebody has to decide',
      ],
    },
    questions: [
      {
        prompt: 'What happens to the beat under a fermata?',
        options: [
          'It stands still until somebody goes on',
          'It goes on, and the note sounds over it',
          'It goes half as fast',
        ],
        answer: 0,
        explain: 'The clock is paused. Afterwards comes the beat that would have come next.',
        because: [
          '',
          'That is a longer note: the beats go by under it and can be counted.',
          'That would be slowing down, which is written with words such as rit.',
        ],
      },
      {
        prompt:
          'A comma stands above the staff between two quarter notes. When does the second one come?',
        options: ['On its beat, as without the comma', 'One beat later', 'When you are ready'],
        answer: 0,
        explain: 'The breath is taken from the end of the note before, and the beat goes on.',
        because: [
          '',
          'A silence of a whole beat would be written as a rest.',
          'That is how it goes after a fermata. A comma does not stop the clock.',
        ],
      },
      {
        prompt: 'Two people play together. Where does one of them have to give the other a sign?',
        options: [
          'For the note after a fermata',
          'For every note after a bar line',
          'For every note after a comma',
        ],
        answer: 0,
        explain:
          'Everywhere else the steady beat tells both of them when the next note comes. After a fermata there is none.',
        because: [
          '',
          'A bar line changes nothing about the beat. Both know when the next one comes.',
          'After a comma the beat is still there. Only the note before it ends a little early.',
        ],
      },
      {
        prompt: 'In a bar of three, the note on beat two has a fermata. What is counted after it?',
        options: ['One', 'Two', 'Three'],
        inOrder: true,
        answer: 2,
        explain: 'No beat went by while you waited. So after two comes three.',
        because: [
          'That would be the next bar. Beat three is still to come.',
          'That is the note you have just held.',
          '',
        ],
      },
    ],
    limits:
      'In the chorales of Bach’s time the sign often only marks where a line of the words ends and a breath is to be taken. There a long halt at each one would tear the tune apart.',
    sources: [
      {
        text: 'Zamm, Debener, Konvalinka, Sebanz and Knoblich (2020), The sound of silence: an EEG study of how musicians time pauses in individual and joint music performance, Social Cognitive and Affective Neuroscience 16(1-2)',
        doi: '10.1093/scan/nsaa096',
      },
      {
        text: 'Friberg and Sundberg (1999), Does music performance allude to locomotion? A model of final ritardandi derived from measurements of stopping runners, Journal of the Acoustical Society of America 105(3)',
        doi: '10.1121/1.426687',
      },
      {
        text: 'Virginia Tech Multimedia Music Dictionary, pause markings',
        url: 'https://dictionary.onmusic.org/appendix/topics/pause-markings',
      },
      { text: 'Wikipedia, Fermata', url: 'https://en.wikipedia.org/wiki/Fermata' },
    ],
    builds: ['meter', 'touch'],
  },
  {
    id: 'way',
    title: 'The way through a page',
    short: 'Repeats',
    gist: 'Two dots at a thick line send you back. Small words say how far, and where it ends.',
    opening:
      'You read these lines once, from top to bottom. A page of music can be different: eight bars are printed, and twelve are heard. And still everybody who reads it takes the same way through it. Who tells them?',
    steps: [
      {
        title: 'Two dots mean: once more',
        text: [
          'A thick line with two dots before it says: go back, and play that again. Where to? To the same sign the other way round, with its dots behind the line. The dots always stand on the side of the part that is meant, like a pair of brackets. If there is no such sign, you go back to the very beginning.',
          'Again means once more. You play the part twice in all, and the second time you walk past the sign. Whoever writes programs has met this: it is a loop that runs twice.',
        ],
      },
      {
        title: 'Two endings: an “if” inside the loop',
        guess: {
          prompt:
            'Over the last bar of a repeated part stands a bracket with a 1, and over the bar after it one with a 2. What do you play the second time you get there?',
          options: [
            'The bar with the 1, then the one with the 2',
            'Only the one with the 2',
            'Only the one with the 1 again',
          ],
          answer: 1,
        },
        text: [
          'Often only the last bar should differ the second time: first it leads back to the beginning, then it leads on, or home. So there are two of them, each under a bracket with a number. The number says in which round the bar is played. In the other round you jump over it.',
          'Five bars, the fourth under a 1 and the fifth under a 2, go like this: one, two, three, four, and again one, two, three, *five*.',
        ],
        demo: 'page-loop',
        hint: 'Walk through the page yourself: tap the bar that comes next. Or let it play and watch the way.',
      },
      {
        title: 'Back to the head, or back to the sign',
        text: [
          'For a longer way back there are words. *Da capo* is Italian for “from the head”, or D.C. for short: go back to the very beginning. *Dal segno* means “from the sign”, D.S. for short: go back to the bar where a certain sign stands, an S with a stroke through it and two dots.',
          'Somewhere it has to stop, or it would go round for ever. *Fine*, say fee-neh, is the end. *D.C. al Fine* means: from the head, until you come to the word Fine, even if that stands in the middle of the page. The first time you came past it, it meant nothing to you.',
        ],
      },
      {
        title: 'A sign that counts only on the second way',
        guess: {
          prompt:
            'The first time through you come past a circle with a cross in it, and “To Coda” beside it. What do you do?',
          options: ['Walk past it', 'Jump to the other sign of that kind', 'Stop there'],
          answer: 0,
        },
        text: [
          'A piece can also end with a tail of its own, in Italian *coda*. Its sign is that circle with a cross, and it stands twice: where you leave, and where the tail begins. *D.S. al Coda* means: from the S, until the cross, and from there jump to the tail.',
          'And the first time you came past the cross, nothing happened. It counts only once the words have sent you back. In a program you would set a flag at D.S. and look at it when you reach the cross.',
        ],
        demo: 'page-jumps',
        hint: 'Choose a page, think of the way first, and then walk it.',
      },
      {
        title: 'One habit stands nowhere',
        text: [
          'After such a jump back, a part with dots is often played only once. The page does not say so. It is a habit, and it is not the same in every kind of music. This app does it that way too. If you play with others, ask.',
          'And why all this, when the bars could simply be printed again? It saves paper, and once it saved the hand of whoever had to copy it. But it also tells you something: this is *the same* again. Printed twice, you would have to compare bar by bar to find that out.',
        ],
      },
    ],
    chain: [
      'Two dots at a thick line send you back to the dots that face them, or to the beginning, for one more round.',
      'A bracket with a number over some bars says in which round they are played.',
      'D.C. sends you to the beginning, and D.S. to the sign that looks like an S.',
      'From there you go on until Fine, the end, or until the cross, where you jump to the tail.',
      'Fine and the cross count only after you have been sent back.',
    ],
    say: {
      prompt:
        'Eight bars are printed. At the end of the eighth stands “D.C. al Fine”, and at the end of the fourth “Fine”. Explain the way, and how many bars are heard.',
      points: [
        'The first time you play all eight bars and walk past Fine',
        'D.C. sends you back to the very beginning',
        'Now Fine counts, and you stop after the fourth bar',
        'So twelve bars are heard, though eight are printed',
      ],
    },
    questions: [
      {
        prompt:
          'There are six bars, and at the end of the sixth stands a thick line with two dots before it. There is no other sign. How many bars do you play?',
        options: ['6', '7', '12', '18'],
        answer: 2,
        explain:
          'Back to the beginning, as no other sign says where, and through once more: 6 and 6.',
        because: [
          'That would be without the dots.',
          'It is not only the last bar that comes again. It is everything since the dots that face these, or since the beginning.',
          '',
          'Again means once more. That makes twice in all, not three times.',
        ],
      },
      {
        prompt:
          'Bar four stands under a 1 and ends with two dots at a thick line. Bar five stands under a 2. In which order do you play?',
        options: ['1 2 3 4 1 2 3 5', '1 2 3 4 1 2 3 4 5', '1 2 3 4 5 1 2 3 4 5', '1 2 3 4 5'],
        inOrder: false,
        answer: 0,
        explain: 'In the first round bar four, in the second round bar five in its place.',
        because: [
          '',
          'In the second round you jump over the bar with the 1.',
          'The dots stand at the end of bar four. That is where you go back, not after bar five.',
          'That passes the two dots without going back.',
        ],
      },
      {
        prompt:
          'Eight bars. At the end of the eighth stands “D.C. al Fine”, at the end of the fourth “Fine”. How many bars are heard?',
        options: ['4', '8', '12', '16'],
        answer: 2,
        explain: 'All eight, then from the beginning up to Fine: 8 and 4.',
        because: [
          'The first time you walk past Fine. It counts only after D.C. has sent you back.',
          'After the eighth bar you are sent back to the beginning.',
          '',
          'The second time you stop where Fine stands.',
        ],
      },
      {
        prompt: 'When do you jump at the sign of the coda?',
        options: [
          'Only after D.C. or D.S. has sent you back',
          'Every time you come past it',
          'Only the very first time',
        ],
        answer: 0,
        explain: 'The words at the end of the way back arm it. Before that it means nothing.',
        because: [
          '',
          'The first time you walk on. Otherwise the bars behind it would never be heard.',
          'It is the other way round: the first time you walk past it.',
        ],
      },
    ],
    limits:
      'Whether a part is repeated again after D.C. or D.S. is a custom and not a rule. One textbook puts it carefully: in many styles it is often not.',
    sources: [
      {
        text: 'Catherine Schmidt-Jones, Understanding Basic Music Theory, 2.09: Repeats and Other Musical Road Map Signs',
        url: 'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Understanding_Basic_Music_Theory_(Schmidt-Jones)/02%3A_Notation_-_Time/2.09%3A_Repeats_and_Other_Musical_Road_Map_Signs',
      },
    ],
    builds: ['meter'],
  },
  {
    id: 'ornaments',
    title: 'Ornaments: one sign, a handful of notes',
    short: 'Ornaments',
    gist: 'A wave, a curl or a small note stands for a few quick notes around the big one.',
    opening:
      'Over a note stands a tiny wave. One note is printed, and three are heard. The bar is full without them, and no rest makes room. Where do they come from, and who gives them their time?',
    steps: [
      {
        title: 'The sign is short, and whoever plays writes it out',
        text: [
          'An ornament is shorthand. The page gives one note and a sign, and the sign stands for a small figure around that note, always made in the same way: the note itself and its neighbours in the scale. Programmers know such a thing as a macro. It is short to write, and whoever reads it puts in the whole.',
          'What are they good for? Carl Philipp Emanuel Bach gave the answer in 1753: they connect the notes, they bring them to life, and they give a note weight where it needs some.',
        ],
      },
      {
        title: 'They have no time of their own, so they borrow it',
        guess: {
          prompt:
            'A small note stands before a big one. Count the bar, and it is full without the small one. Where does its time come from?',
          options: ['From a neighbour', 'The bar gets longer', 'From the next rest'],
          answer: 0,
        },
        text: [
          'Whatever has no time in the count can only take it from a note beside it. Sixteen pianists played a tune by Beethoven with such little notes, at seven speeds. In most cases the time came from the note *before*, and the beat was hardly disturbed.',
          'And when the tune went more slowly, most of them did not slow the little notes down as much. They are more like one movement of the hand than like a part of the count. In this app each of them takes 7 hundredths of a second, in a slow piece as in a fast one, and the note before gives them away.',
        ],
      },
      {
        title: 'A trill: to and fro between two neighbours',
        text: [
          '*tr* over a note, often with a wavy line behind it, says: go to and fro between this note and the next one above it in the scale, quickly, for as long as the note lasts. This app plays 12 to 15 notes a second.',
          'With which of the two does it begin? Always with the upper one, says Bach, and this app does it like that. After Mozart’s time most began on the printed note. A small sharp or flat beside the sign belongs to the upper note.',
        ],
      },
      {
        title: 'A wave swings up, a wave with a stroke swings down',
        text: [
          'A short wave is one single swing: the note, the one *above* it, the note again. If an upright stroke goes through the wave, the swing goes *down*: the note, the one below it, the note. The stroke points the way.',
          'A curl like an S lying on its side goes round the note: the one above, the note, the one below, the note. That is a *turn*.',
        ],
        demo: 'written-out',
        hint: 'Choose a sign. Above is what stands on the page, below what is played, higher notes higher up. Where does the time for them come from?',
      },
      {
        title: 'A wavy line before a chord, and strokes through a stem',
        text: [
          'An upright wavy line before a chord says: do not strike it all at once. Let its notes come one after the other, from the lowest up, and keep them all down. It is called *arpeggio*, from the Italian word for playing the harp.',
          'Strokes through a stem are shorthand of another kind. They cut a long note into many short ones on the same key. One stroke makes eighth notes of it, two make sixteenths, as the flags at a stem do. That is a *tremolo*, a trembling. Nothing is borrowed here: the short notes fill the long one exactly.',
        ],
      },
    ],
    chain: [
      'An ornament is a sign for a few quick notes around the printed one.',
      'They have no time of their own. They borrow it from a neighbour, and the beat stays where it is.',
      'tr goes to and fro with the note above for as long as the note lasts.',
      'A short wave swings up once. With a stroke through it, it swings down once. A curl goes round the note.',
      'A wavy line before a chord spreads it from low to high.',
    ],
    say: {
      prompt: 'The bar is full, and still three more notes fit into it. How can that be?',
      points: [
        'A sign or a small note stands for a few quick notes around the printed one',
        'They have no time of their own in the count',
        'They take it from the note before, or from the one they belong to',
        'So the beat stays where it was',
      ],
    },
    questions: [
      {
        prompt:
          'Over an E in C major stands a short wave with a stroke through it. Which notes do you play?',
        options: ['E, D, E', 'E, F, E', 'F, E, D, E', 'D, E, F'],
        answer: 0,
        explain: 'The stroke sends the swing down: the note, the one below it, the note.',
        because: [
          '',
          'That is the wave without a stroke. It swings up.',
          'That is the curl, which goes round the note.',
          'A single swing begins and ends on the printed note.',
        ],
      },
      {
        prompt: 'Two little notes stand before the note on beat two. When does that note come?',
        options: [
          'On beat two, or hardly later',
          'Two little notes later than beat two',
          'On beat three',
        ],
        answer: 0,
        explain: 'The little notes borrow their time, mostly from the note before. The beat stays.',
        because: [
          '',
          'That would move the beat for everybody. The little notes slip in before it.',
          'A whole beat is far more than such notes take.',
        ],
      },
      {
        prompt: 'Over a D in C major stands tr. Between which notes do you go to and fro?',
        options: ['D and E', 'D and C', 'D and F'],
        answer: 0,
        explain: 'A trill goes with the next note above in the scale.',
        because: [
          '',
          'That is the neighbour below. A trill takes the one above.',
          'F is two steps of the scale away. A trill takes the next one.',
        ],
      },
      {
        prompt: 'A half note has two strokes through its stem. What do you play?',
        options: [
          'The same note in sixteenths, eight times',
          'The same note twice',
          'The note and the one above it in turn',
        ],
        answer: 0,
        explain:
          'Two strokes are like two flags: sixteenths. Eight of them fill the time of a half note.',
        because: [
          '',
          'The strokes do not count the notes. They say how short each of them is.',
          'That is a trill. The strokes stay on one key.',
        ],
      },
    ],
    limits:
      'The names are a muddle. What one book calls a mordent is an inverted mordent in the next, so trust the picture and not the name. And how an ornament goes was a habit of its place and time: Bach filled a long chapter with it.',
    sources: [
      {
        text: 'Timmers, Ashley, Desain, Honing and Windsor (2002), Timing of Ornaments in the Theme from Beethoven’s Paisiello Variations, Music Perception 20(1)',
        doi: '10.1525/mp.2002.20.1.3',
      },
      {
        text: 'Carl Philipp Emanuel Bach (1753), Versuch über die wahre Art das Clavier zu spielen, part I, chapter 2, section 1, § 1: what ornaments are for',
        url: `${VERSUCH}/chapter-2/section-1/I-2-1-p1.html`,
      },
      {
        text: 'The same, section 3, § 5: where a trill begins',
        url: `${VERSUCH}/chapter-2/section-3/I-2-3-p5.html`,
      },
      { text: 'Wikipedia, Trill (music)', url: 'https://en.wikipedia.org/wiki/Trill_(music)' },
    ],
    builds: ['note-values', 'slur', 'scale'],
  },
  {
    id: 'accidentals',
    title: 'A sharp in the middle of a bar',
    short: 'Accidentals',
    gist: 'A sign before a note holds to the end of the bar, on its own line or space only.',
    opening:
      'The sharps at the beginning of a line hold for the whole piece. Then, in the middle of a bar, one single note has a sharp of its own. The same note comes again right after it, without one. Did somebody forget it?',
    steps: [
      {
        title: 'Signs at the front hold all the time, signs inside hold for one bar',
        guess: {
          prompt:
            'A bar has four notes, all of them F in the lowest space. Only the first one has a sharp before it. How many of the four are F sharp?',
          options: ['One', 'Two', 'All four'],
          inOrder: true,
          answer: 2,
        },
        text: [
          'A sharp, a flat or a natural before a single note is called an *accidental*. It holds from there to the next bar line. So nobody forgot anything: after one sharp every further note in the same place is sharp as well, until the bar ends. Then everything is again as the front of the line says.',
          'It is the same as with names in a program. The signs at the front are global: they hold everywhere. An accidental is local: it holds inside its bar, and at the bar line it is gone.',
        ],
      },
      {
        title: 'Only on its own line or space',
        text: [
          'There is one more difference. A sharp at the front, on the line of F, means *every* F, high and low. An accidental means only the line or space it stands on. The F an octave higher keeps its old name.',
          'Because that is easily overlooked, a careful editor prints a sign there all the same, often in brackets. It is a reminder and changes nothing.',
        ],
        demo: 'rest-of-bar',
        hint: 'Every note here is an F or an F sharp. Go from one to the next, and say for each of them which it is.',
      },
      {
        title: 'A natural takes it away',
        text: [
          'The third sign is the *natural*. It takes a sharp or a flat away, wherever that came from: from the front of the line, or from the same bar. What is left is the plain white key. And it follows the same rule: it holds to the bar line, and only in its own place.',
          'So reading a note means asking three things, one after the other. Is there a sign right before it? If not, was there one in this bar, in the same place? If not, what does the front of the line say?',
        ],
      },
      {
        title: 'A tie carries it over the bar line',
        text: [
          'There is one exception. A note that is tied over the bar line is still the same sound, and a sound cannot change its name half way through. So the tied note keeps its sharp in the new bar, without a new sign. The *next* note after it, in the same place, does not.',
        ],
      },
      {
        title: 'Why there is a double sharp',
        guess: {
          prompt: 'F with a double sharp is two semitones above F. Which key do you press?',
          options: ['F sharp', 'G', 'G sharp'],
          inOrder: true,
          answer: 1,
        },
        text: [
          'A small x before a note raises it by *two* semitones, and two flats lower it by two. F with an x is the key of G. Why not simply write G?',
          'Because a scale takes every letter once, and the page should climb where the music climbs. In a key where G is sharp already, the note a semitone below G sharp has to be some kind of F. Written as G, it would stand on the same line as G sharp, and the sign would have to change at every step.',
        ],
      },
      {
        title: 'A round b and a square one',
        text: [
          'The shapes have a story. In the Middle Ages only one note came in two heights: the B. The lower one was written with a round b, the higher one with a square one. The round b is our flat to this day. The square one became the natural, and the sharp came out of it as well.',
        ],
      },
    ],
    chain: [
      'A sign before a single note holds to the next bar line.',
      'It holds only on its own line or space. The signs at the front hold for a letter everywhere.',
      'A natural takes a sharp or a flat away, by the same rule.',
      'A tie carries the sign over the bar line, for that one note.',
    ],
    say: {
      prompt:
        'In one bar there are three F’s. The first has a sharp, the second stands in the same place, the third an octave higher. After the bar line comes an F like the first. Which of the four are sharp, and why?',
      points: [
        'The first, because the sign stands right before it',
        'The second, because the sign holds to the bar line',
        'Not the third: the sign holds only on its own line or space',
        'Not the last: at the bar line the sign is over',
      ],
    },
    questions: [
      {
        prompt:
          'In C major there is a sharp before the first C of a bar. Later in the same bar, on the same space, stands a C without a sign. Which key is it?',
        options: ['C', 'C sharp', 'D'],
        inOrder: true,
        answer: 1,
        explain: 'The sharp holds in its place until the bar line.',
        because: [
          'It would be C again after the bar line, or with a natural before it.',
          '',
          'One sharp raises by one semitone, and the second C is not raised twice.',
        ],
      },
      {
        prompt:
          'At the front of the line there is a sharp for F. In a bar one F has a natural before it. What about the first F of the next bar?',
        options: [
          'It is F sharp, as the front of the line says',
          'It is F, because the natural still holds',
          'It is F, because a sharp is never taken back',
        ],
        answer: 0,
        explain: 'The natural holds to the bar line. After it the front of the line counts again.',
        because: [
          '',
          'A sign inside a bar ends with the bar.',
          'It is not taken back. It was only covered until the bar line.',
        ],
      },
      {
        prompt:
          'A bar begins with a B flat on the middle line, written with a flat. Later in that bar stands a B an octave higher, without a sign. There is nothing at the front. Which key is the high one?',
        options: ['B', 'B flat', 'A'],
        inOrder: true,
        answer: 0,
        explain: 'An accidental holds on its own line or space, not an octave away.',
        because: [
          '',
          'That would be so if the flat stood at the front of the line. There it means every B.',
          'One flat lowers by one semitone, from B to B flat.',
        ],
      },
      {
        prompt:
          'An F sharp, written with a sign, is tied over the bar line to the next F. What is the F after the bar line?',
        options: [
          'F sharp, because it is still the same sound',
          'F, because the bar line ends every sign',
          'G, because the sharp counts once more',
        ],
        answer: 0,
        explain: 'A tied note is one sound. It keeps its name to the end.',
        because: [
          '',
          'That is the rule, and the tie is its one exception.',
          'The sharp does not add up. The sound goes on as it is.',
        ],
      },
    ],
    limits:
      'This is how it has been printed for a long time, but not always. In very old music a sign may hold for one note only. And some composers of the last century put a sign before every single note that needs one.',
    sources: [
      {
        text: 'Niecks (1889), The flat, sharp, and natural: a historical sketch, Proceedings of the Musical Association 16',
        doi: '10.1093/jrma/16.1.79',
      },
      {
        text: 'Wikipedia, Accidental (music)',
        url: 'https://en.wikipedia.org/wiki/Accidental_(music)',
      },
    ],
    builds: ['scale', 'key', 'tie'],
  },
  {
    id: 'triplet',
    title: 'Three in the time of two',
    short: 'Small numbers',
    gist: 'A small 3 over three notes says: share the time of two.',
    opening:
      'Whole, half, quarter, eighth, sixteenth: every shape is half of the one before. Now clap three equal claps to one beat. Everybody can do that. But which shape is a third of a beat?',
    steps: [
      {
        title: 'Halving never arrives at a third',
        text: [
          'Try it. A quarter of a beat is too little. Add a sixteenth of a beat, and you have 5 sixteenths: still too little. Add a sixty-fourth: 21 sixty-fourths, still too little. Each step brings you closer, and you never get there, because three divides no power of two.',
          'A computer has the same trouble with one tenth. What is made of halves and halves of halves cannot hold it exactly.',
        ],
      },
      {
        title: 'So the page borrows a shape and says how to count it',
        guess: {
          prompt:
            'Two eighth notes fill one beat. Three eighth notes stand under a small 3. How much time do the three take together?',
          options: ['One beat', 'One and a half beats', 'Three beats'],
          inOrder: true,
          answer: 0,
        },
        text: [
          'The way out is a small number. Three eighth notes with a *3* over them share the time that two of them would have. So each is a little shorter than its shape says: two thirds of an eighth. Such a group is a *triplet*.',
          'Two eighths fill one beat, and so three of them under a 3 fill one beat too, with a third of it for each.',
        ],
        demo: 'shared-beat',
        hint: 'Choose how many notes share the beat. The long lines are the clicks. Which note always begins together with one, and what happens to the others?',
      },
      {
        title: 'Equal means equal',
        text: [
          'The usual slip is to play two quick notes and a longer one. That is a quarter, a quarter and a half of the beat: shapes that have always been there. In a triplet all three are the same length, and the second and the third fall on places that halving never reaches.',
          'A word with three even syllables helps. Say “straw-ber-ry” once to each beat, and put a note on every syllable.',
        ],
      },
      {
        title: 'Other numbers work the same way',
        text: [
          'A 5 over five sixteenths: five in the time of four. A 6 or a 7: six or seven in the time of four. The number says how many there are, and they take the time of the next smaller number that halving can make.',
          'Where a beat falls into three by itself, as in six eighths, it is turned round. There a *2* over two eighths says: two in the time of three.',
        ],
      },
      {
        title: 'Small numbers that mean something else',
        text: [
          'Not every small number is about rhythm. A 1 to 5 at a single head names a *finger*: 1 is the thumb and 5 the little finger, in both hands. In guitar music 1 to 4 are the fingers of the left hand, counted from the one next to the thumb, and 0 is a string that is not pressed. A number at the beginning of a line counts the *bars*. A number under a bracket over whole bars is an *ending*. And an *8* with a dotted line sends the notes an octave up.',
          'What tells them apart is what they stand over: one head, one group of notes that belong together, or whole bars.',
        ],
      },
    ],
    chain: [
      'All shapes come from halving, and halving never gives a third.',
      'So three notes are written as if they were two of a kind, with a 3 over them.',
      'They share the time of those two equally, each with a third of it.',
      '5, 6 and 7 work the same way: that many in the time of four.',
    ],
    say: {
      prompt: 'Why does a triplet need a number, when there are shapes for all the other lengths?',
      points: [
        'Each shape is half of another, so there is none for a third',
        'The notes borrow the shape of something a little longer',
        'The 3 says that three of them share the time of two',
        'All three are equally long',
      ],
    },
    questions: [
      {
        prompt:
          'Three eighth notes under a 3, at 60 beats a minute with a quarter note for each beat. How long is one of them?',
        options: ['A quarter of a second', 'A third of a second', 'Half a second'],
        inOrder: true,
        answer: 1,
        explain: 'The three share one beat, which is one second here.',
        because: [
          'That is a sixteenth note: four of them to a beat.',
          '',
          'That is an ordinary eighth note: two of them to a beat.',
        ],
      },
      {
        prompt:
          'A bar of 4/4 is filled with eighth notes in groups of three, each group under a 3. How many notes is that?',
        options: ['8', '12', '16'],
        answer: 1,
        explain: 'Each group fills one beat. Four beats times three notes: 12.',
        because: [
          'That would be eighth notes without the 3: two to a beat.',
          '',
          'That would be sixteenth notes: four to a beat.',
        ],
      },
      {
        prompt: 'A 5 stands over five sixteenth notes. How much time do they take together?',
        options: [
          'As much as four sixteenths',
          'As much as five sixteenths',
          'As much as eight sixteenths',
        ],
        inOrder: true,
        answer: 0,
        explain: 'Five in the time of four, the next smaller number that halving can make.',
        because: [
          '',
          'Then no number would be needed.',
          'That would make them slower than they are written, not quicker.',
        ],
      },
      {
        prompt:
          'In piano music a small 3 stands right at a single note. What does it most likely mean?',
        options: [
          'The third finger plays it',
          'Three notes in the time of two',
          'It is the third bar',
        ],
        answer: 0,
        explain: 'At a single head a number names a finger, from 1 for the thumb to 5.',
        because: [
          '',
          'For that it would stand over a group of three.',
          'The numbers of bars stand at the beginning of a line.',
        ],
      },
    ],
    limits:
      'The rule of the next smaller number holds for what you will mostly meet. Some composers write other numbers and say in words what they mean, or print both: 5:4. And in swing, two notes that look even are played like the first two thirds and the last third of a triplet, without any number.',
    builds: ['note-values', 'meter', 'swing'],
  },
];
