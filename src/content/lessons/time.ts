import type { Lesson } from './types';

// Beat, bar, length, and what players do with them.
//
// Every length in here is 60 divided by the tempo, and a part of that.

export const TIME_LESSONS: Lesson[] = [
  {
    id: 'beat',
    title: 'Beat and tempo',
    short: 'Beat',
    gist: 'Tempo counts beats per minute. One beat lasts 60 divided by that number, in seconds.',
    opening:
      'Put on a song and your foot starts to tap. Nobody told it when. The drummer may be playing four times as many notes as you tap, and some songs have no drummer. What is your foot following?',
    steps: [
      {
        title: 'The beat is in you, not in the sound',
        text: [
          'Music gives you events: a drum hit, a plucked string, a syllable. When they fall at even distances, or in places that fit an even grid, your brain finds the grid and begins to expect the next line of it. That expecting is the *beat*. It goes on through a silence, which shows that it is not simply something you hear.',
        ],
        demo: 'beat-gap',
        hint: 'Nod along. The clicks stop for four beats and come back. Were you still nodding, and did the first click after the gap meet you?',
      },
      {
        title: 'Tempo is how often it comes',
        text: [
          'Count the beats in a minute and you have the *tempo*, in beats per minute or BPM. It is the same idea as pitch, only slow enough to count: 440 Hz is 440 repeats a second, and 120 BPM is 2 repeats a second.',
          'To get the length of one beat, share out the minute: 60 seconds divided by the tempo. At 60 that is one second. At 120 it is half a second. At 80 it is three quarters of a second, and at 116 about 0.52.',
        ],
        demo: 'metronome',
        hint: 'Work out the length of a beat in your head first. Then move the slider there and check.',
      },
      {
        title: 'The same music fits more than one beat',
        guess: {
          prompt:
            'A song is marked 90 beats a minute. A friend taps along, steadily and happily, at 180. Who is wrong?',
          options: ['The friend', 'The label', 'Neither', 'Both'],
          answer: 2,
        },
        text: [
          'Every steady pulse comes with one twice as fast and one half as fast, and all of them fit the music. People settle on the one that is comfortable to move to. In studies where people tap along, the favourite tends to lie around 120 to 130 a minute, about two a second.',
        ],
        demo: 'pulse-fit',
        hint: 'The tune stays the same. Change the click under it. Which one would you walk to?',
        after: [
          'So a tempo tool can honestly give you half or double of what you expect. This one shows you all of them.',
        ],
      },
      {
        title: 'Keeping time is aiming, not reacting',
        text: [
          'If you waited for each click and then tapped, you would be late every time. Even a fast reaction to a sound takes well over a tenth of a second. But people who tap along with a steady click do not come late. On average they come a little early, by a few hundredths of a second. They are not answering the last click. They are aiming at the next.',
          'That is what you train with a metronome: the aim. The click is only there to show you how far off your last guess was.',
        ],
      },
    ],
    chain: [
      'When sounds fit an even grid, the brain finds the grid and expects its next line. That is the beat.',
      'Tempo is how many beats there are in a minute. One beat lasts 60 divided by the tempo.',
      'Half as fast and twice as fast fit too. Which one counts is partly a choice.',
      'Playing in time means predicting the next beat, so the click is a check and not a signal.',
    ],
    say: {
      prompt: 'Why does it not work to play in time by listening for the click and then playing?',
      points: [
        'Reacting takes well over a tenth of a second, so you would always be late',
        'The beat is a prediction that your brain makes from what came before',
        'You aim at the next click, and it tells you how good the aim was',
        'That is why you can keep going when the click stops',
      ],
    },
    questions: [
      {
        prompt: 'At 120 beats a minute, how long does one beat last?',
        options: ['A quarter of a second', 'Half a second', 'One second', 'Two seconds'],
        answer: 1,
        inOrder: true,
        explain: '60 seconds shared among 120 beats is half a second each.',
        because: [
          'That would be 240 beats a minute.',
          '',
          'That is 60 beats a minute.',
          'That is 120 divided by 60. It is the other way round: more beats a minute means shorter ones.',
        ],
      },
      {
        prompt: 'At 75 beats a minute, how long does one beat last?',
        options: ['0.6 seconds', '0.75 seconds', '0.8 seconds', '1.25 seconds'],
        answer: 2,
        explain: '60 divided by 75 is 0.8.',
        because: [
          'That is 100 beats a minute.',
          'The tempo is a count, not a length. Divide 60 by it.',
          '',
          'That is 75 divided by 60. It should be the other way round.',
        ],
      },
      {
        prompt: 'A tempo tool says 70. You feel the song at 140. What is most likely?',
        options: [
          'The tool has made a mistake',
          'You have made a mistake',
          'You both follow the same grid, at half and at full speed',
          'The song changes its tempo',
        ],
        answer: 2,
        explain:
          'One is exactly double the other, so every one of its beats falls together with one of yours.',
        because: [
          'It would be one if it said 95. A half or a double fits every event in the song.',
          'If your foot fits the music, you are not wrong.',
          '',
          'It might, but it does not need to for this to happen.',
        ],
      },
      {
        prompt:
          'People tapping to a steady click land slightly early on average. What does that show?',
        options: [
          'They are impatient',
          'They react very quickly',
          'They predict the click instead of waiting for it',
          'The click is delayed',
        ],
        answer: 2,
        explain:
          'You cannot react to something before it happens. Coming early is only possible if you knew when it was due.',
        because: [
          'Impatience would make them earlier and earlier. This is a small, steady offset.',
          'A reaction, however quick, comes after.',
          '',
          'It also happens when the click is exactly on time.',
        ],
      },
    ],
    limits:
      'Why the taps come early is not settled. One idea is that the touch of the finger takes longer to register than the click does, so the two are lined up inside the head and not on the table.',
    sources: [
      {
        text: 'Repp (2005), Sensorimotor synchronization: a review of the tapping literature',
        doi: '10.3758/bf03206433',
      },
      { text: 'Moelants (2002), Preferred tempo reconsidered' },
    ],
    builds: [],
  },
  {
    id: 'meter',
    title: 'Bars and the time signature',
    short: 'Bars',
    gist: 'Beats come in groups with a stress on the first. The top number counts them.',
    opening:
      'Let a computer play one click over and over, all of them exactly alike and exactly evenly spaced. After a while many people hear tick, tock, tick, tock. So where does the tock come from?',
    steps: [
      {
        title: 'The mind groups what is equal',
        text: [
          'It comes from you. Faced with a row of identical sounds, people hear groups, most often twos, with one of each pair feeling heavier. It can be seen in recordings of the brain: when one sound in such a row is changed, the response differs depending on whether it was an odd or an even one, although nothing in the sound tells them apart.',
        ],
        demo: 'groups',
        hint: 'Play the plain row first and wait for groups to appear. Then stress every second, third or fourth click and hear how the groups obey.',
      },
      {
        title: 'Music settles the matter by marking the first',
        text: [
          'Music does not leave the grouping to chance. Something marks the first beat of each group: a louder note, a bass note, a new chord, the start of a phrase. ONE two three, ONE two three. Such a group is a *bar*, and the bar lines on the staff stand where one ends and the next begins.',
          'A bar line makes no sound and asks for no pause. It is there for the eye, like the spaces between words.',
        ],
      },
      {
        title: 'The time signature says what a bar is made of',
        text: [
          'Two numbers stand at the start of a piece. The top one is how many beats there are in a bar. The bottom one says which note shape counts as one beat: 4 for a quarter note, 8 for an eighth note. Read 3/4 as “three quarter notes”, not as a sum to work out.',
          'So 4/4 is four quarter notes in a bar, the most common of all. 3/4 is three, the waltz.',
        ],
        demo: 'meter',
        hint: 'Switch between three and four in a bar. Count aloud, and say ONE where the higher click falls.',
      },
      {
        title: 'A tune can begin before its first bar',
        text: [
          'Say “the sun is up”. The weight falls on *sun*, and “the” only leads up to it. Many tunes start the same way, with a note or two before the first heavy beat. That is a *pickup*. A bar begins on its heavy beat, so there has to be a line right before it, and the pickup is left standing in front of that line.',
          'The next row has no line at its start, because nothing stands there that would have to be kept apart from the bar. The line between the last bar of one row and the first bar of the next is drawn once, at the end of the upper row.',
          'Nor does the line between two equal bars stand in the middle of the row. The row does not begin with a bar. First come the clef, the sharps or flats if there are any, the time signature, and here the pickup. The bars share what is left, and the line is in the middle of that.',
        ],
        demo: 'pickup',
        hint: 'Count along with the numbers. The click is higher on every 1. Then take the pickup away and see which line goes with it.',
      },
      {
        title: 'The other beats are not all alike either',
        guess: {
          prompt: 'In a bar of four, which beat is the second heaviest?',
          options: ['Beat two', 'Beat three', 'Beat four', 'They are all equal'],
          answer: 1,
          inOrder: true,
        },
        text: [
          'Four splits into two and two, so beat three begins the second half and carries a smaller stress: ONE two Three four. A bar of three has no half-way point. Only the first is heavy, and the other two swing round to it again. That is why you can march to four and not to three.',
          'Pop and rap play against this. The snare drum mostly hits on two and four, the light beats. It works because you feel the heavy ones underneath without being given them.',
        ],
      },
      {
        title: 'Same length, different pulse',
        text: [
          'A bar of 3/4 and a bar of 6/8 both hold six eighth notes. What differs is the grouping. 3/4 is three groups of two: ONE and two and three and. 6/8 is two groups of three: ONE two three FOUR five six. One sways in three, the other rocks in two. That is why the bottom number is needed at all: the length alone does not tell you how to feel it.',
        ],
      },
    ],
    chain: [
      'Even identical sounds are heard in groups. Grouping is something the mind does.',
      'Music steers it by marking the first beat of every group. The group is a bar.',
      'The top number says how many beats a bar has, the bottom one which note is one beat.',
      'A bar begins on its heavy beat. What leads up to the first one stands in front of the first line.',
      'Within a bar beats have different weights, and music can go with them or against them.',
    ],
    say: {
      prompt: 'What do the two numbers at the start of a piece tell you, and what are they for?',
      points: [
        'The top number is how many beats there are in each bar',
        'The bottom number says which note shape is one beat: 4 means a quarter note',
        'The first beat of a bar carries the weight',
        'They tell you how to group and feel the music, not only how long a bar is',
      ],
    },
    questions: [
      {
        prompt: 'In 3/4 time, how many beats are in each bar?',
        options: ['2', '3', '4', '7'],
        answer: 1,
        explain: 'The top number counts the beats in a bar.',
        because: [
          'You may be thinking of 6/8, which rocks in two.',
          '',
          'The 4 says which note is one beat: a quarter note.',
          'The two numbers say different things and are never added.',
        ],
      },
      {
        prompt: 'What does the 8 in 6/8 tell you?',
        options: [
          'There are eight beats in a bar',
          'The notes being counted are eighth notes',
          'The piece has eight bars',
          'It should be played at twice the speed of 6/4',
        ],
        answer: 1,
        explain: 'Six eighth notes to a bar, felt as two groups of three.',
        because: [
          'The top number counts them: six.',
          '',
          'The time signature describes one bar, not the whole piece.',
          'Speed is set by the tempo. The signature says nothing about it.',
        ],
      },
      {
        prompt: 'A bar of 3/4 and a bar of 6/8 hold the same six eighth notes. What is different?',
        options: [
          'How loud they are',
          'How fast they are',
          'How they are grouped: three twos, or two threes',
          'Nothing, they are two ways to write the same thing',
        ],
        answer: 2,
        explain:
          '3/4 has three weights in a bar and 6/8 has two. You feel it in your body at once.',
        because: [
          'Loudness is written with other signs.',
          'Speed is set by the tempo.',
          '',
          'On paper they are equally long. To a dancer they are two different dances.',
        ],
      },
      {
        prompt:
          'A computer plays identical clicks, exactly evenly, and you hear tick, tock. Where does the difference come from?',
        options: [
          'From the echo in the room',
          'From you: the mind groups equal sounds',
          'From the computer playing unevenly',
          'From the word “tock”, which you have learned',
        ],
        answer: 1,
        explain:
          'People hear groups in perfectly even, identical sounds, and the brain responds differently to the odd and the even ones.',
        because: [
          'It happens through headphones as well.',
          '',
          'They are even to within a sample. It happens all the same.',
          'The word probably comes from the experience, and not the other way round.',
        ],
      },
    ],
    sources: [
      {
        text: 'Brochard and others (2003), The “ticktock” of our internal clock',
        doi: '10.1111/1467-9280.24441',
      },
      {
        text: 'London (2012), Hearing in Time',
        doi: '10.1093/acprof:oso/9780199744374.001.0001',
      },
    ],
    builds: ['beat'],
  },
  {
    id: 'note-values',
    title: 'How long notes last',
    short: 'Lengths',
    gist: 'Each note shape lasts half as long as the one before. A dot adds half again.',
    opening:
      'Its place on the staff says how high a note is. Nothing says how long. How would you write down length, if all you could change was the shape?',
    steps: [
      {
        title: 'Length is written by cutting in half',
        text: [
          'The solution that won is to keep halving. One long note, the *whole note*, is cut into two *half notes*, each of those into two *quarter notes*, each of those into two *eighth notes*. Every shape lasts exactly half as long as the one before.',
          'Each cut adds something to the drawing. A whole note is an open oval. Give it a stem: half note. Fill it in: quarter note. Add a flag, or a beam that ties it to its neighbour: eighth note. One more flag: sixteenth. The more ink, the shorter.',
          'British books say semibreve, minim, crotchet, quaver and semiquaver for the same five.',
        ],
        demo: 'values',
        hint: 'Each row fills the same four beats. Play a row and count how many clicks each note covers.',
      },
      {
        title: 'The shape is a proportion, not a time',
        guess: {
          prompt: 'How many seconds does a quarter note last?',
          options: ['One', 'Half of one', 'A quarter of one', 'It depends on the tempo'],
          answer: 3,
          inOrder: true,
        },
        text: [
          'A quarter note has no length of its own. Where the bottom number of the time signature is 4 it is one beat, and a beat is as long as the tempo makes it: a second at 60, half a second at 120.',
          'The page stores the proportions, and the tempo turns them into time. That is why you can practise something at half speed without changing one thing that is written, and it is still the same music.',
        ],
      },
      {
        title: 'Names come from the bar, counting goes by the beat',
        text: [
          'In 4/4 a whole note fills the whole bar, a half note half of it, a quarter note a quarter. That is where the names come from. When you play, you count beats: whole note 4, half note 2, quarter note 1, eighth note a half.',
          'Count eighth notes by putting “and” in between: one and two and three and four and. The numbers are where your foot comes down. The *ands* are where it is up.',
        ],
      },
      {
        title: 'A dot adds half',
        text: [
          'Halving alone cannot write three beats. The dot can. A dot behind a note adds half of *that note’s own length*. A half note is 2, its dot adds 1: 3 beats. A quarter note is 1, its dot adds a half: one and a half.',
          'A dotted note usually travels with a short one that fills up the beat. A dotted quarter and an eighth make two beats together, long and short. That pair is everywhere, and it is the first thing that makes a rhythm stop sounding like counting.',
        ],
      },
      {
        title: 'Silence is written too',
        text: [
          'Every shape has a partner that stands for the same length of silence, a *rest*. A rest is not a gap in the rhythm. It is part of it. Count straight through it, because the next note is placed from the beat and not from the last sound you made.',
        ],
      },
    ],
    chain: [
      'Lengths are written by halving: whole, half, quarter, eighth, sixteenth.',
      'A shape is a proportion. The tempo turns it into seconds.',
      'With a quarter note as the beat: whole 4, half 2, quarter 1, eighth a half.',
      'A dot adds half of the note’s own length, so 2 becomes 3 and 1 becomes one and a half.',
      'Rests write silence with the same lengths.',
    ],
    say: {
      prompt: 'What does a quarter note tell you about time, and what does it not tell you?',
      points: [
        'It says how long the note is compared with the others: half of a half note, twice an eighth',
        'Where the bottom number is 4, it lasts one beat',
        'It does not say how many seconds: the tempo decides that',
        'A dot makes it half as long again',
      ],
    },
    questions: [
      {
        prompt: 'A quarter note is one beat. How many beats does a dotted half note last?',
        options: ['2', '2 and a half', '3', '4'],
        answer: 2,
        explain: 'A half note is 2 beats, and the dot adds half of that: 2 and 1 make 3.',
        because: [
          'That is the half note without its dot.',
          'The dot adds half of the note, not half a beat.',
          '',
          'That is a whole note. The dot adds half of the length, it does not double it.',
        ],
      },
      {
        prompt: 'How many eighth notes last as long as one dotted quarter note?',
        options: ['2', '3', '4', '6'],
        answer: 1,
        explain: 'A quarter is two eighths, and the dot adds half of a quarter, one more.',
        because: [
          'That is a quarter note without the dot.',
          '',
          'That is a half note.',
          'That is a dotted half note.',
        ],
      },
      {
        prompt: 'A bar of 4/4 holds a half note and a quarter note. What is missing?',
        options: [
          'Nothing, the bar is full',
          'One beat, as a note or as a rest',
          'Two beats',
          'Half a beat',
        ],
        answer: 1,
        explain: '2 and 1 make 3, and a bar of 4/4 always holds exactly 4, in sound or in silence.',
        because: [
          'That is three beats out of four.',
          '',
          'The half note is 2 and the quarter note is 1.',
          'The half note is 2 and the quarter note is 1.',
        ],
      },
      {
        prompt: 'You turn the metronome down from 120 to 60. What happens to a quarter note?',
        options: [
          'It turns into a half note',
          'It keeps its shape and lasts twice as long',
          'It keeps its length and changes its shape',
          'Nothing at all',
        ],
        answer: 1,
        explain:
          'The page does not change. One beat was half a second and is now a whole one, and the quarter note is still one beat.',
        because: [
          'It lasts as long as a half note did before, but it is still written, and counted, as one beat.',
          '',
          'The shape is printed on the page. The metronome cannot reach it.',
          'It is still one beat, but the beat has doubled.',
        ],
      },
    ],
    builds: ['meter'],
  },
  {
    id: 'tie',
    title: 'Ties',
    short: 'Ties',
    gist: 'A tie joins two notes of the same pitch into one longer sound.',
    opening:
      'Sing “aah” for five beats. Now write it down as one note. You cannot: a whole note is four, a dotted whole note is six, and there is no shape in between. Yet you have just sung it.',
    steps: [
      {
        title: 'Some lengths have no shape',
        text: [
          'Halving gives you 4, 2, 1 and a half. Dots give you 6, 3 and one and a half. Between them are holes: 5, for one, and two and a half.',
          'A *tie* fills them. It is a curved line from one note to the next of the *same* pitch, and it says: do not start again, keep holding. The lengths add up. Five beats are a whole note tied to a quarter note.',
        ],
        demo: 'tie',
        hint: 'The same two notes, first played one after the other, then tied. Count how many starts you hear.',
      },
      {
        title: 'Some sounds cross the bar line',
        guess: {
          prompt:
            'A sound starts on beat four of a 4/4 bar and lasts two beats. How can it be written?',
          options: [
            'As a half note on beat four',
            'As a quarter note tied to a quarter note in the next bar',
            'As two separate quarter notes',
            'It cannot be written',
          ],
          answer: 1,
        },
        text: [
          'A bar of 4/4 holds four beats and not one more. A sound that runs over the edge is written as two notes, one on each side of the line, joined by a tie. You press once and hold. The bar line goes by while the note is ringing.',
        ],
      },
      {
        title: 'A tie can keep the beat visible',
        text: [
          'Sometimes a single shape would fit and a tie is used all the same, so that the eye can still find the beats inside the bar. It is kindness to the reader, and it changes nothing in the sound.',
          'It mostly happens when a note starts between two beats and is held through the next one. That is called *syncopation*: the beat arrives, and nothing new happens on it. Your foot has to supply it. It is the small push that makes so much music move.',
        ],
      },
      {
        title: 'The same curve can mean something else',
        text: [
          'Between two notes of *different* pitch the same curve is a *slur*: play both, and join them smoothly without a gap. So look at the heads of the notes. Same place on the staff: a tie, one sound. Different places: a slur, two sounds.',
        ],
      },
    ],
    chain: [
      'Shapes and dots leave holes: there is no single note of five beats.',
      'A tie joins two notes of the same pitch into one sound, and their lengths add.',
      'It carries a sound across a bar line, and it can show where a hidden beat falls.',
      'A curve between different pitches is a slur, and means smooth, not held.',
    ],
    say: {
      prompt: 'Why does written music need ties, when there are already long notes?',
      points: [
        'Some lengths, such as five beats, have no single note shape',
        'A bar can only hold its own number of beats, so a sound that crosses the line has to be split',
        'Tied notes are played once and held for both lengths together',
        'It only counts as a tie when both notes have the same pitch',
      ],
    },
    questions: [
      {
        prompt:
          'A half note is tied to a quarter note of the same pitch. How many beats does the sound last?',
        options: ['1', '2', '3', '4'],
        answer: 2,
        explain: '2 beats and 1 beat joined make one sound of 3 beats.',
        because: [
          'That is the second note alone.',
          'That is the first note alone. The tie says keep holding through the second.',
          '',
          'That would be two half notes.',
        ],
      },
      {
        prompt: 'A curved line joins a C to the E after it. What does it mean?',
        options: [
          'Hold the C through both notes',
          'Play both, joined smoothly',
          'Play them at the same time',
          'Leave the E out',
        ],
        answer: 1,
        explain: 'The pitches differ, so it is a slur, and a slur means smooth.',
        because: [
          'That would be a tie, and a tie needs two notes of the same pitch.',
          '',
          'Notes to be played together are written on top of each other.',
          'Nothing in the notation for a curve ever removes a note, except the second start of a tied one.',
        ],
      },
      {
        prompt:
          'Three G’s stand in a row: a quarter note, a half note and a quarter note, all tied together. How many times do you press the key?',
        options: ['Once', 'Twice', 'Three times', 'Four times'],
        answer: 0,
        inOrder: true,
        explain: 'One start, held for 1 and 2 and 1: four beats.',
        because: [
          '',
          'Both curves say keep holding.',
          'Without the ties it would be three.',
          'Four is how many beats it lasts.',
        ],
      },
      {
        prompt: 'Why is a two-beat sound that starts on beat four not written as a half note?',
        options: [
          'Half notes may only stand on beat one',
          'The bar would hold five beats',
          'It would be too loud',
          'Nobody would know its pitch',
        ],
        answer: 1,
        explain:
          'Three beats have gone, and a half note needs two more. A bar of 4/4 has room for one.',
        because: [
          'A half note can start on beat one, two or three. There it fits.',
          '',
          'Length and loudness have nothing to do with each other.',
          'Its place on the staff tells the pitch, whatever the shape.',
        ],
      },
    ],
    builds: ['note-values'],
  },
  {
    id: 'two-hands',
    title: 'Two hands, one rhythm',
    short: 'Hands',
    gist: 'Nobody follows two rhythms at once. Laid over each other they are one.',
    opening:
      'You can play the right hand without thinking. You can play the left hand without thinking. Then both together, and everything falls apart. Not one note was added. So what is it that you cannot do yet?',
    steps: [
      {
        title: 'It is not your hands',
        guess: {
          prompt:
            'Two different rhythms run at the same time. Somebody only listens, moves nothing at all, and says when one of the two has stopped. Is that easy?',
          options: ['Yes, without hands it is easy', 'No, it is hard as well'],
          answer: 1,
        },
        text: [
          'It looks like a question of fingers: the left hand wants to do what the right hand does. But take the hands away and the trouble stays. In experiments people had difficulty with two conflicting rhythms when they tapped both of them with one hand, and even when they only had to listen for the end of one.',
          'What is hard is *following two rhythms at once*. Two that fit into each other, one twice as fast as the other, are no trouble: then there is only one to follow.',
        ],
      },
      {
        title: 'So make one out of two',
        text: [
          'Do not try to follow better. Leave yourself only one thing to follow. Lay the two rhythms over each other and read across: at every moment where something begins, it is the right hand’s turn, the left hand’s, or both. That is a single row, and a single row is something you can learn like any other rhythm.',
        ],
        demo: 'two-hands',
        hint: 'Hear each hand alone, then both. Watch the tiles at the bottom while both are playing, and say along: both, right, left, right.',
        after: [
          'Three against two sounds like the hardest thing in the world as two rhythms. As one it is four places long: *both*, right, left, right. “Nice cup of tea” has the same rhythm.',
          'This is also what practised players do. When musicians tapped three with one hand against two with the other, the small unevennesses in their taps hung together as they would in one pattern. Two hands that each kept their own time would have wavered separately.',
        ],
      },
      {
        title: 'The row is new, even when both hands know their part',
        guess: {
          prompt:
            'For four days people practised short runs of key presses, each hand by itself. Then they played the same runs with both hands at once. How much did the practice help?',
          options: ['Nearly as much as on one hand', 'About half as much', 'Hardly at all'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'Hardly anything carried over, in either direction. When it was pointed out how the runs belonged together, about a tenth did.',
          'That is no reason to leave out the single hands: a finger has to know its key before it can be on time. But it is a reason not to wait until each hand is perfect. “Right hand perfect, left hand perfect, now together” leaves the real work until last. As soon as both hands roughly know their keys, play the row itself, as slowly as you like.',
        ],
      },
      {
        title: 'How close together is together?',
        guess: {
          prompt:
            'Skilled pianists played Chopin on a piano that measures every hammer. How far apart did notes sound that are written at the same moment?',
          options: [
            'Not at all',
            'About three hundredths of a second',
            'About three tenths of a second',
          ],
          answer: 1,
          inOrder: true,
        },
        text: [
          'The tune came about 30 thousandths of a second before the rest. Mostly nobody had meant it to. Their fingers reached the keys almost together, but the tune was played louder, and a key that is struck harder throws its hammer faster, so that it arrives first.',
          'From 15 to 20 thousandths on, a listener can say which of two sounds came first. So good playing is close and not exact, and the app counts anything within 30 as together.',
        ],
        demo: 'together',
        hint: 'Start at 0 and push the two notes apart. When do you hear that there are two? When can you say which one was first?',
      },
      {
        title: 'What follows for practising',
        text: [
          'First without any clock: the app waits at every tile until all of its keys are down. You can stop and think as long as you like, because at this point it is the order that is learned, not the speed.',
          'Then in time, slowly, and faster only when it holds. Each hand is counted by itself, and both have to get through. Otherwise a strong right hand would cover up a left one that is only guessing.',
        ],
      },
    ],
    chain: [
      'Two rhythms at once are hard to follow, even for somebody who only listens.',
      'Laid over each other they are one row of moments: both, right or left.',
      'What the hands learned separately hardly carries over, so the row has to be practised itself.',
      'First in the right order at any speed, then in time.',
      'Together means within a few hundredths of a second, which is as close as good pianists are.',
    ],
    say: {
      prompt:
        'Somebody plays each hand of a song well, and both together fall apart. Why, and what would you tell them to do?',
      points: [
        'It is not the fingers: following two different rhythms at once is hard even by ear',
        'The two can be laid over each other, and then there is one row: both, right or left',
        'Practising the hands separately hardly prepares that row, so it needs practice of its own',
        'Slowly enough to get every moment right, and only then faster',
      ],
    },
    questions: [
      {
        prompt:
          'In 4/4 the right hand plays on every beat, the left hand on one and three. How does one bar read as a single row?',
        options: [
          'Both, right, both, right',
          'Right, left, right, left',
          'Both, both, both, both',
          'Right, right, right, right, then left, left',
        ],
        answer: 0,
        explain:
          'On one and three something begins in both hands, on two and four only in the right one.',
        because: [
          '',
          'That would be hands that take turns. Here the right one never pauses.',
          'The left hand holds its note on two and four. Nothing begins there.',
          'Those are the two lines one after the other. The row has them in the order in which they happen.',
        ],
      },
      {
        prompt: 'Why is it that a conflicting rhythm is hard even when you tap it with one hand?',
        options: [
          'Because one hand gets tired sooner',
          'Because the trouble is in following two rhythms, not in moving two hands',
          'Because it has to be faster',
          'It is not, with one hand it is easy',
        ],
        answer: 1,
        explain:
          'The trouble was still there with one hand, and even without any. What helps is to hear the two as one.',
        because: [
          'The effect is there from the first bar.',
          '',
          'It can be as slow as you like.',
          'That was tried. It was hard as well.',
        ],
      },
      {
        prompt:
          'You know the keys of both hands for four bars, but they are not perfect yet. What is the best next step?',
        options: [
          'Polish each hand until it is perfect',
          'Both hands together at full speed',
          'Both hands together, as slowly as you need',
          'Go on to the next four bars',
        ],
        answer: 2,
        explain:
          'Playing together is a skill of its own, and what the single hands have learned hardly carries over. So begin with it early, and slowly.',
        because: [
          'More of what is already there. In the experiment hardly anything of it carried over to both hands.',
          'Then you practise falling apart. The order comes first, the speed later.',
          '',
          'You can. These four bars would still have to be put together.',
        ],
      },
      {
        prompt: 'Why did the pianists’ tune notes sound a little before the others?',
        options: [
          'They counted wrongly',
          'The tune was louder, and a hammer that is thrown harder arrives sooner',
          'The right hand is always quicker than the left',
          'The piano was out of tune',
        ],
        answer: 1,
        explain:
          'At the keys the fingers were nearly together. The difference came about on the way of the hammer to the string.',
        because: [
          'It was the same with 22 skilled pianists.',
          '',
          'At the keys the hands were almost exactly together.',
          'That changes how high a note is, not when it comes.',
        ],
      },
    ],
    limits:
      'The experiment with single hands used short runs of key presses over four days, not pieces of music over months. And skilled drummers do show signs of two rhythms that run side by side, more between a hand and a foot than between the two hands, and more so when they play fast.',
    sources: [
      {
        text: 'Klapp and others (1985), On marching to two different drummers: perceptual aspects of the difficulties',
        doi: '10.1037/0096-1523.11.6.814',
      },
      {
        text: 'Jagacinski and others (1988), Tests of parallel versus integrated structure in polyrhythmic tapping',
        doi: '10.1080/00222895.1988.10735455',
      },
      {
        text: 'Yokoi, Bai and Diedrichsen (2017), Restricted transfer of learning between unimanual and bimanual finger sequences',
        doi: '10.1152/jn.00387.2016',
      },
      {
        text: 'Goebl (2001), Melody lead in piano performance: expressive device or artifact?',
        doi: '10.1121/1.1376133',
      },
      {
        text: 'Hirsh (1959), Auditory perception of temporal order',
        doi: '10.1121/1.1907782',
      },
      {
        text: 'Jagacinski and others (2016), Parallel streams versus integrated timing in multilimb pattern generation',
        doi: '10.1037/xhp0000263',
      },
    ],
    builds: ['note-values', 'meter'],
  },
  {
    id: 'swing',
    title: 'Swing',
    short: 'Swing',
    gist: 'Straight splits the beat evenly. Swing splits it long then short.',
    opening:
      'Two drummers play the same line of written eighth notes. One sounds like a sewing machine. The other makes you want to get up. The page is identical. What did the second one move?',
    steps: [
      {
        title: 'Only the in-between note moves',
        text: [
          'Two eighth notes share a beat. Played *straight*, the second one falls exactly half way. In *swing* the first one is held longer and the second comes late. The notes on the beat stay where they are, so the beat itself does not wobble. All the life is in where the in-between note goes.',
        ],
        demo: 'swing',
        hint: 'Start at 50 percent, which is straight. Push the second note later, a little at a time, and stop where it starts to swing.',
        after: [
          'At 67 percent the long part is twice the short one: two to one, the same as counting three to a beat and leaving out the middle. At 75 percent it is three to one, and it begins to gallop.',
        ],
      },
      {
        title: 'Why a late note pulls you forward',
        text: [
          'Half way between two beats, a note belongs to neither. Move it later, and it is closer to the beat that is coming than to the one that has gone, so the ear hears it as the run-up to the next one: *da*-DUM, *da*-DUM. Every beat gets a small push from behind.',
        ],
      },
      {
        title: 'There is no single right amount',
        guess: {
          prompt: 'When a jazz drummer plays faster and faster, what happens to the swing?',
          options: [
            'It gets stronger',
            'It stays at two to one',
            'It gets closer to even',
            'It turns round, short then long',
          ],
          answer: 2,
        },
        text: [
          'Books often say two thirds and one third. Measured on records, drummers did nothing of the kind. At slow tempos the long note could be about three and a half times the short one, and at very fast ones the two were nearly equal.',
          'From medium tempos upwards the short note stayed at about a tenth of a second. That explains the rest. At 200 beats a minute a beat lasts three tenths, so the split is two tenths and one: two to one. At 300 a beat lasts two tenths, and there is nothing left to make long.',
        ],
      },
      {
        title: 'So the app measures it',
        text: [
          'Instead of assuming two to one, the app looks at where the in-between notes fall, on average, and gives you that place in percent of the beat: 50 is straight, 67 is two to one. If you want to copy a player’s feel, copy that number, at that tempo.',
        ],
      },
    ],
    chain: [
      'Two eighth notes share a beat. Straight means even halves.',
      'Swing leaves the note on the beat alone and moves the in-between one later.',
      'Late, it leans on the next beat, and that is felt as a push forward.',
      'The amount depends on the player and the tempo: strong when slow, nearly even when fast.',
    ],
    say: {
      prompt: 'What exactly does a player do to make straight eighth notes swing?',
      points: [
        'The notes on the beat stay exactly where they are',
        'The note between the beats comes later than half way, so it goes long, short',
        'The late note leans into the next beat, which feels like being pushed on',
        'How late depends on the tempo: the faster, the closer to even',
      ],
    },
    questions: [
      {
        prompt: 'In straight eighth notes, how is the beat divided?',
        options: [
          'Into two equal halves',
          'Into a long and a short part',
          'Into three equal parts',
          'It is not divided',
        ],
        answer: 0,
        explain: 'Straight means even. Swing is the long and short version.',
        because: [
          '',
          'That is swing.',
          'Three equal parts are triplets. Leave out the middle one and you get a two to one swing.',
          'Eighth notes come two to a beat, so it is.',
        ],
      },
      {
        prompt:
          'The first note takes 67 percent of the beat. How much longer is it than the second?',
        options: ['One and a half times', 'Twice', 'Three times', 'The same'],
        answer: 1,
        explain: '67 percent against 33 percent is about two to one.',
        because: [
          'That is 60 percent against 40.',
          '',
          'That is 75 percent against 25.',
          'That is 50 percent each, straight.',
        ],
      },
      {
        prompt:
          'What happens to the notes that fall on the beat when you go from straight to swing?',
        options: [
          'They come later too',
          'They come earlier',
          'They stay exactly where they were',
          'They get louder',
        ],
        answer: 2,
        explain: 'Only the note in between moves. That is why you can swing to a steady click.',
        because: [
          'Then the beat itself would drag.',
          'Then the beat itself would rush.',
          '',
          'They may, but that is not what makes it swing.',
        ],
      },
      {
        prompt: 'Why can swing hardly be heard at very fast tempos?',
        options: [
          'Fast music is never jazz',
          'The beat is so short that both notes need about a tenth of a second',
          'Drummers get tired',
          'The metronome is less exact',
        ],
        answer: 1,
        explain:
          'The short note does not get much shorter than about a tenth of a second. At 300 beats a minute that is already half the beat.',
        because: [
          'Some of the fastest playing on record is jazz.',
          '',
          'They do, but the split is even from the first bar.',
          'It is just as exact at any speed.',
        ],
      },
    ],
    sources: [
      {
        text: 'Friberg and Sundström (2002), Swing ratios and ensemble timing in jazz performance',
        doi: '10.1525/mp.2002.19.3.333',
      },
      {
        text: 'Honing and de Haas (2008), Swing once more: relating timing and tempo in expert jazz drumming',
        doi: '10.1525/mp.2008.25.5.471',
      },
    ],
    builds: ['note-values'],
  },
  {
    id: 'flow',
    title: 'Rap flow on a grid',
    short: 'Flow',
    gist: 'Four beats, each cut in four: sixteen slots a bar for syllables to land on.',
    opening:
      'Read a verse aloud and it is a paragraph. The same words from the rapper hit like a drum part. Not one word is different. So where is the difference written down?',
    steps: [
      {
        title: 'A bar has sixteen places to land',
        text: [
          'Rap is mostly in 4/4. Cut each of the four beats into four and you get sixteen slots, all the same length. At 90 beats a minute a beat lasts two thirds of a second, and a slot about 167 thousandths. That is roughly the speed of quick, clear syllables, and it is why this grid suits speech so well.',
          'Now a verse can be written down as a drum part: which slots carry a syllable, and which stay empty.',
        ],
        demo: 'grid16',
        hint: 'Switch slots on and off and play the bar. Then clear everything except the first slot of each group and hear how flat it sounds.',
      },
      {
        title: 'Some slots are heavier than others',
        text: [
          'The four beats are the strong slots. The slot half way between two beats is weaker, and the two on either side of it are weaker still. Words have weight too: in “tomorrow” the middle syllable is the heavy one. Flow is what you get by laying one pattern of weights on top of the other.',
          'Heavy syllables on heavy slots sound solid and square, like a nursery rhyme. Move the heavy syllables off the beat and the line starts to pull against the drums.',
        ],
      },
      {
        title: 'Rhymes mark the place',
        text: [
          'A rhyme is a syllable that the ear picks out, so where it lands matters more than anything else. If the rhymes fall on the same slot in every bar, often beat four, you feel the lines close like a door. Move the rhyme one slot earlier, or put two extra ones in the middle of the bar, and the door opens somewhere you did not expect.',
        ],
      },
      {
        title: 'Against the beat, but not too much',
        guess: {
          prompt:
            'Drum patterns with no, some, or a great deal of playing against the beat: which made listeners want to move the most?',
          options: ['None', 'Some', 'A great deal'],
          answer: 1,
          inOrder: true,
        },
        text: [
          'Some. In a study with funk drum breaks, both the wish to move and the pleasure were greatest in the middle. With nothing against the beat there is nothing to feel. With too much, the beat itself gets lost, and then there is nothing to be against. The study used drums, not rap, but the idea carries over: keep enough on the beat that the rest can lean on it.',
        ],
      },
      {
        title: 'Real flow bends the grid',
        describes: 'songs',
        text: [
          'Nobody lands exactly in the slots. Some rappers sit a little behind the beat all the time, and that *is* their sound. The slot says where a syllable belongs, and the voice bends it by a few hundredths of a second.',
          'You can see and try all of this on “Skip the one”, among the songs. Its picture has a row for every bar, with each syllable where it belongs, its rhymes marked with letters, and the bass drum and the snare as dots below. Let it play, say the words along, and say each one as it lights up. The first beat of the last two bars is left empty on purpose.',
        ],
      },
    ],
    chain: [
      'Four beats, each cut in four, give sixteen equal slots in a bar.',
      'A flow is which slots carry syllables, which of them are stressed, and which rhyme.',
      'Stress on the beat sounds solid. Stress off the beat pulls against it.',
      'A middling amount of pull moves people most, because the beat is still there to pull against.',
      'Living flow also sits a little before or behind the slots.',
    ],
    say: {
      prompt: 'What makes a rapped line different from the same line read aloud?',
      points: [
        'The syllables are placed on a grid of sixteen slots in a bar',
        'Which slots carry the stressed syllables decides how it feels against the beat',
        'Rhymes land in chosen slots and mark out the shape of the lines',
        'Speech has its own rhythm, but it does not keep to a steady beat',
      ],
    },
    questions: [
      {
        prompt: 'How many sixteenth-note slots are there in one bar of 4/4?',
        options: ['4', '8', '12', '16'],
        answer: 3,
        explain: 'Four beats, each cut into four.',
        because: [
          'Those are the beats.',
          'Those are the eighth notes, two to a beat.',
          'That would be a bar of three beats.',
          '',
        ],
      },
      {
        prompt: 'At 90 beats a minute, about how long is one slot?',
        options: [
          '40 thousandths of a second',
          '90 thousandths of a second',
          '167 thousandths of a second',
          '667 thousandths of a second',
        ],
        answer: 2,
        explain: 'A beat lasts 60 divided by 90, 0.667 seconds. A quarter of that is 0.167.',
        because: [
          'That would be faster than anybody can speak.',
          'Ninety is the tempo, not a length.',
          '',
          'That is a whole beat. A slot is a quarter of it.',
        ],
      },
      {
        prompt: 'A stressed syllable lands one slot before beat three. What does that do?',
        options: [
          'It ends the bar early',
          'It pulls against the beat, because the weight comes before the strong place',
          'It makes the bar longer',
          'Nothing, one slot cannot be heard',
        ],
        answer: 1,
        explain:
          'The listener expects the weight on the beat. Getting it early is felt as a push. This is syncopation.',
        because: [
          'The bar goes on for its full sixteen slots, whatever you put in them.',
          '',
          'A bar always has sixteen.',
          'It is a sixth of a second at 90. You would hear it at once.',
        ],
      },
      {
        prompt: 'Why does the app ask you to tap the beat before the syllables?',
        options: [
          'To warm up your fingers',
          'To find out where the bars are, so that each syllable can be given its slot',
          'To measure how loud you tap',
          'Because syllables cannot be tapped without a beat',
        ],
        answer: 1,
        explain:
          'The same taps mean something quite different depending on where beat one is. The grid has to be laid down first.',
        because: [
          'It may do that as well.',
          '',
          'Loudness is not used for this.',
          'They can, but then nobody knows which slots they were.',
        ],
      },
    ],
    sources: [
      {
        text: 'Witek and others (2014), Syncopation, body-movement and pleasure in groove music',
        doi: '10.1371/journal.pone.0094446',
      },
      {
        text: 'Ohriner (2019), Flow: The Rhythmic Voice in Rap Music',
        doi: '10.1093/oso/9780190670412.001.0001',
      },
    ],
    builds: ['note-values', 'latency'],
  },
  {
    id: 'latency',
    title: 'Why the app asks you to calibrate',
    short: 'Delay',
    gist: 'Sound and computers both add delay. The app measures yours instead of guessing.',
    opening:
      'You tap exactly on the click, and a program tells you that you were 90 thousandths of a second late. You were not. Where did the time go?',
    steps: [
      {
        title: 'Sound has to travel',
        text: [
          'Sound crosses a room at about 343 metres a second, so every metre between a speaker and your ear costs about 3 thousandths of a second. Two players ten metres apart on a stage hear each other nearly 30 thousandths late. That is one reason why orchestras watch a conductor.',
        ],
      },
      {
        title: 'Computers work in batches',
        text: [
          'A sound card needs tens of thousands of numbers a second. A program cannot hand them over one at a time, so it fills a small block and passes that on. A click that is “now” for the program leaves the speaker when its block comes round. On the way in, from the microphone, the same thing happens again.',
          'On a good set-up all of this costs ten or twenty thousandths of a second. On some phones it is far more, and wireless headphones can add well over a hundred.',
        ],
        demo: 'delay',
        hint: 'Add delay between the flash and the click until they fall apart. Notice how much you can add before you see it, although every bit of it would count against your timing.',
      },
      {
        title: 'From one number you cannot tell two causes apart',
        guess: {
          prompt:
            'Ten taps come 85, 92, 88, 90, 87, 91, 89, 93, 86 and 89 thousandths after the click. What is the likeliest story?',
          options: [
            'A player who drags badly',
            'A fixed delay in the set-up, and a very steady player',
            'A broken clock',
            'A player who is getting slower and slower',
          ],
          answer: 1,
        },
        text: [
          'The program knows when it asked for the click and when your tap was reported. In between lies your timing plus every delay on the way, added into one number, and no single tap can tell you which part is which.',
          'But they behave differently. The delay is the same every time. Your playing varies a little from tap to tap. Take the middle of many gaps, here 89, and you have the part that does not change. What is left over, here never more than 4 either way, is you.',
        ],
      },
      {
        title: 'Your own habit is in there too',
        text: [
          'People who tap to a click tend to come a few hundredths of a second ahead of it without noticing. That is also the same every time, so it ends up in the same number. And that is fine. The app does not ask whether you are at zero. It asks whether you are where *you* are when it feels right to you.',
        ],
      },
      {
        title: 'When to measure again',
        text: [
          'The number belongs to one set-up. Change the headphones or the device and it is wrong. The app keeps a separate one for touch, for the computer’s keys, for the cable and for the microphone, and it tells you when all your taps have moved away from it together. That is the sign of a new delay. A person does not get worse by the same amount on every tap.',
        ],
      },
    ],
    chain: [
      'Sound needs time to travel, and a computer handles it in blocks, so there is always a delay.',
      'A single tap contains your timing and the delay, mixed.',
      'The delay is the same every time and your playing is not. The middle of many taps shows the fixed part.',
      'The app takes that off, and judges what is left against your own usual place.',
    ],
    say: {
      prompt: 'Why can the app not simply compare your tap with the click and be done?',
      points: [
        'The click reaches your ear, and your tap reaches the program, a little late',
        'One gap holds your timing and those delays added together',
        'The delay is the same each time, so the middle of many taps shows it',
        'A new device or new headphones mean a new delay, and measuring again',
      ],
    },
    questions: [
      {
        prompt:
          'Sound travels about 343 metres a second. About how long does it take to cross 3.4 metres?',
        options: ['1 thousandth of a second', '10 thousandths', '100 thousandths', '1 second'],
        answer: 1,
        inOrder: true,
        explain: '3.4 divided by 343 is about 0.01 seconds, 10 thousandths.',
        because: [
          'In that time sound goes 34 centimetres.',
          '',
          'In that time sound goes 34 metres.',
          'In that time sound goes 343 metres.',
        ],
      },
      {
        prompt: 'Why does calibrating use the middle of many taps and not a single one?',
        options: [
          'Many taps make the delay smaller',
          'The delay is in every tap alike, and the unevenness of single taps drops out',
          'The computer needs time to warm up',
          'The first tap is always wrong',
        ],
        answer: 1,
        explain:
          'What stays the same through many taps is the set-up and your habit. What changes is chance, and in the middle it cancels out.',
        because: [
          'Nothing about tapping changes the delay. It only becomes visible.',
          '',
          'It does not. The delay is there from the first sound.',
          'It is no worse than the others. It only cannot tell you anything alone.',
        ],
      },
      {
        prompt:
          'Your measured number is 70 thousandths. You tap 75 after the click. How are you doing?',
        options: [
          '75 late, which is bad',
          '5 behind your usual place, which is in time',
          '5 ahead of your usual place',
          'It cannot be said',
        ],
        answer: 1,
        explain:
          'Take off the 70 that are always there. 5 thousandths is less than anybody would notice.',
        because: [
          '70 of those are the set-up and your habit, not a mistake.',
          '',
          '75 is after 70, so it is behind.',
          'This is exactly what the number is for.',
        ],
      },
      {
        prompt:
          'You change to wireless headphones, and suddenly every tap is marked late. What happened?',
        options: [
          'You lost your sense of rhythm',
          'The click now reaches you later, and the old number no longer fits',
          'The headphones play the click slower',
          'The app needs more practice data',
        ],
        answer: 1,
        explain:
          'You tap with what you hear, and you now hear it later. When all taps move by the same amount, the set-up has changed. Measure again.',
        because: [
          'You would become uneven, not later by the same amount each time.',
          '',
          'The tempo is the same. The whole row of clicks has moved.',
          'It needs a new measurement, and that takes half a minute.',
        ],
      },
    ],
    sources: [
      {
        text: 'Repp (2005), Sensorimotor synchronization: a review of the tapping literature',
        doi: '10.3758/bf03206433',
      },
    ],
    builds: ['beat'],
  },
  {
    id: 'strum',
    title: 'Strumming and the beat',
    short: 'Strum',
    gist: 'The hand swings down and up without stopping. The pattern is which swings touch the strings.',
    opening:
      'Watch somebody strum who plays well. Even where you hear nothing, the hand is moving. It goes past the strings and misses them on purpose. Why not simply stop and wait?',
    steps: [
      {
        title: 'The arm is the clock',
        text: [
          'Waiting is hard to time. You would have to measure out a silence in your head and start the arm again at the right moment, every time. A swing is easy: anything that swings back and forth keeps its own time, like a child on a playground swing. So let the arm swing evenly and never stop it. Now it is not you who keeps the time. The arm does.',
        ],
      },
      {
        title: 'Down on the beat, up in between',
        text: [
          'With two swings to a beat, the down stroke falls on the beat and the up stroke falls half way, on the “and”: down up down up, one and two and. In eighth notes that is one stroke for each. The foot does the same thing: down on the number, up on the “and”. Hand and foot go together.',
        ],
        demo: 'strum',
        hint: 'Follow the arrows with your hand, also through the pale ones. Pale arrows are swings that miss the strings.',
      },
      {
        title: 'A pattern is a choice of which swings to sound',
        guess: {
          prompt:
            'A bar of eighth notes has eight swings. How many different patterns could you make by choosing which of them touch the strings?',
          options: ['8', '16', '64', '256'],
          answer: 3,
        },
        text: [
          'Each of the eight either sounds or does not: 2 times 2, eight times over, is 256. All the strumming patterns in the songbooks are among them. They are not 256 different movements. They are one movement and 256 choices of when to touch.',
          'That also tells you how to learn a new one. Do not learn it as down, down-up, up-down-up. Keep the arm going, and learn which strokes to let through.',
        ],
      },
      {
        title: 'The missing stroke is what gives it lift',
        text: [
          'The pattern in the demonstration leaves out the down stroke on beat three. The hand goes down and misses, and the up stroke just before and the one just after ring instead. The beat is there in the arm and not in the sound, which is the same syncopation as a note tied across a beat.',
        ],
      },
      {
        title: 'When it goes wrong',
        text: [
          'It nearly always goes wrong the same way: the left hand is late with a chord, and the right hand stops to wait for it. That stops the clock. Keep the arm swinging and strum whatever is there, even half a chord. A wrong chord in time still sounds like music. A right chord late does not.',
        ],
      },
    ],
    chain: [
      'An even swing keeps time by itself, and a pause has to be measured.',
      'So the arm swings all the time: down on the beat, up in between.',
      'A pattern is only a choice of which swings touch the strings.',
      'Stop the arm and you have stopped the clock.',
    ],
    say: {
      prompt:
        'A beginner stops the strumming hand whenever a pattern has a gap. What do you tell them?',
      points: [
        'The arm is the clock, and stopping it means having to guess when to start again',
        'Swing evenly all the time: down on the beat, up between beats',
        'In a gap the hand goes past the strings without touching them',
        'So a pattern is a choice of which strokes to let through',
      ],
    },
    questions: [
      {
        prompt: 'With a steady down and up swing in eighth notes, which strokes land on the beat?',
        options: ['The down strokes', 'The up strokes', 'Both', 'Neither'],
        answer: 0,
        explain: 'Down on the beat, up in between.',
        because: [
          '',
          'The up strokes fall half way between, on the “and”.',
          'There are two strokes to a beat, and only one of them can be on it.',
          'Then you would be a quarter of a beat out.',
        ],
      },
      {
        prompt: 'What should the hand do where the pattern has a silent stroke?',
        options: [
          'Stop above the strings',
          'Make the same swing and miss the strings',
          'Strum very quietly',
          'Rest on the strings',
        ],
        answer: 1,
        explain: 'The swing goes on. That is what puts the next stroke in the right place.',
        because: [
          'Then you have to time the restart yourself.',
          '',
          'You would hear it, and the lift would be gone.',
          'That is a sound of its own, a mute, and it stops the swing.',
        ],
      },
      {
        prompt:
          'A pattern goes down on one, down on two, up after two, up after three, down on four, up after four. Which of these strokes is missed on purpose?',
        options: [
          'The down stroke on beat three',
          'The down stroke on beat one',
          'The up stroke after three',
          'The down stroke on beat four',
        ],
        answer: 0,
        explain:
          'After the up that follows two, the hand has to come down for beat three before it can go up again. It comes down past the strings.',
        because: ['', 'That one sounds.', 'That one sounds.', 'That one sounds.'],
      },
      {
        prompt: 'You cannot get to the next chord in time. What keeps the music going best?',
        options: [
          'Pausing until the chord is ready',
          'Keeping the strum going and letting the chord arrive late',
          'Playing the bar again',
          'Speeding up to win some time',
        ],
        answer: 1,
        explain: 'Listeners forgive a smudged chord far more easily than a beat that disappears.',
        because: [
          'That stops the clock for everybody.',
          '',
          'Then the bar comes round a beat or more late.',
          'It gives you even less time for the next one.',
        ],
      },
    ],
    builds: ['note-values'],
  },
];
