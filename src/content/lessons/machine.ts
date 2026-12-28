import type { Lesson } from './types';

// How the app itself works things out: what it hears, what it guesses, and
// how it decides what to ask you next.

export const MACHINE_LESSONS: Lesson[] = [
  {
    id: 'start',
    title: 'What happens when you press Start',
    short: 'Start',
    gist: 'What is about to fade comes back, something new is added, and you hear why it works.',
    opening:
      'Somebody is to teach you music. They cannot see you, they know nothing about you, and they have five minutes a day. Every day they have to decide what you do in these five minutes. That is the job of this app. How would you go about it?',
    steps: [
      {
        title: 'It can only go by what you do',
        guess: {
          prompt: 'A program cannot look into your head. What can it find out about you?',
          options: [
            'What you answer, and how long you take',
            'How much talent you have',
            'What you play when it is not listening',
          ],
          answer: 0,
        },
        text: [
          'What it asked, what you did, and how long you took: it never gets more than that. So nearly everything in here is a question that wants an answer. Which note is this? Tap this rhythm. Sing this line.',
          'And the verdict comes *at once*, while you still know what you did. That is what a book cannot do. A book explains, and then it leaves you alone with your mistake. Read a note wrongly for a week, and what you have practised for a week is the mistake.',
        ],
      },
      {
        title: 'Some of its ears know, others have to guess',
        describes: 'setup',
        text: [
          'A keyboard that is joined to the app by a cable reports each key: which one, when, and how hard. Nothing is guessed there. A microphone brings nothing but shaken air, and the app has to work out which note that was. With one note at a time this can be done: one key, your voice, one string of a guitar. With several at once it becomes a guess. And if you have neither of the two, you press the keys on the screen, and tap with the space bar or a finger.',
          'What all of them tell is *which* note and *when*. None of them tells whether it was beautiful, and none of them sees your hands. That part stays with you, or with a teacher beside you.',
          'What needs something that you do not have with you is simply left out.',
        ],
      },
      {
        title: 'First what is about to fade, then something new',
        guess: {
          prompt:
            'You have five minutes. A few things that you learned last week are about to slip away, and something new is waiting too. What comes first?',
          options: ['What is about to slip away', 'What is new', 'Whatever is easiest'],
          answer: 0,
        },
        text: [
          'What is new will still be new tomorrow, so it can wait. What is about to slip away cannot. Lose it, and you learn it all over again. So a session goes first through what has to come back now. If that leaves room, something new is added, and only a little of it. And somewhere in it is a piece of a lesson, if possible about something that you have just done.',
          'When does a thing have to come back? That is worked out for each one by itself, from how it has gone so far. The next lesson is about that.',
        ],
        demo: 'five-weeks',
        hint: 'Somebody made up practises five minutes a day for five weeks and gets one answer in twenty wrong. The app plans each of these sessions the way it plans yours. Choose a day. What fills the first sessions, and what fills the later ones?',
        after: [
          'On the first day everything is new. In the later weeks most of the time goes to what comes back. And yet no session takes longer than six minutes, although there is more and more to look after. How can that be? What has held for long is asked for less and less often.',
        ],
      },
      {
        title: 'All of it goes into one list',
        describes: 'settings',
        text: [
          'Every answer is written into a list, one after the other. What you know, what is due today, what seems to be missing: none of that is kept anywhere. It is worked out from the list, each time anew, as the balance of an account is worked out from what went in and out.',
          'So this list is what there is to look after. In Obsidian it lies in a folder of your vault, and you choose which. On the web page it lies in the browser until you choose a folder on your disk for it, in the settings. The app sends it nowhere.',
        ],
      },
      {
        title: 'The session is an offer, and nothing is locked',
        text: [
          'Every song, every lesson and every game is open at any time, whether the app thinks you are ready for it or not. What you practise on a page of its own goes into the same list, and the next session knows of it.',
          'And if you stay away for two weeks, no mountain is waiting for you. The session is as long as ever and takes what needs it most. The rest has its turn on the days after.',
          'This habit has given the app its name, too. In music, a *reprise* is a part that comes back.',
        ],
      },
    ],
    chain: [
      'A program cannot look into your head. It has only your answers.',
      'So it asks, hears what you do, and says at once whether it was right.',
      'A session goes first through what is about to fade. Something new comes when there is room.',
      'What has held for long is asked for less often, so the sessions stay short.',
      'What you know is worked out from the list of your answers, and nothing in the app is locked.',
    ],
    say: {
      prompt:
        'A friend asks: “What does this do that a good book does not?” Explain how it decides what you practise today.',
      points: [
        'It asks, hears what you do, and says at once whether it was right',
        'It keeps every answer, and works out from them what you know',
        'What is about to fade comes first, something new when there is room',
        'What has held for long comes back less and less often, so a session stays short',
      ],
    },
    questions: [
      {
        prompt: 'What does a session begin with?',
        options: ['What is about to fade', 'Something new', 'A piece of a lesson'],
        answer: 0,
        explain:
          'New things can wait for a day without any harm. What is slipping away would have to be learned again.',
        because: [
          '',
          'It comes when what is due has found its place.',
          'It comes later, if possible right after what it explains.',
        ],
      },
      {
        prompt: 'You have not practised for two weeks. What does the next session look like?',
        options: [
          'As long as ever, with what needs it most',
          'Longer, until everything has been caught up with',
          'It begins again with the very first notes',
        ],
        answer: 0,
        explain:
          'Much has become due in the meantime. The session takes the most urgent of it, and the rest has its turn on the days after.',
        because: [
          '',
          'That would be the mountain that makes people give up.',
          'What you knew two weeks ago is not gone. The app asks and sees what has held.',
        ],
      },
      {
        prompt: 'You play three keys at once. Which of its ears has to guess which ones they were?',
        options: ['The microphone', 'The cable of the keyboard', 'The keys on the screen'],
        answer: 0,
        explain:
          'The air brings all three as one shaking. The cable and the screen report each key by itself.',
        because: [
          '',
          'The keyboard says of each key which one it is.',
          'There the app itself has drawn the keys, and knows which ones you touched.',
        ],
      },
      {
        prompt:
          'Today you would rather play a song than do the session, and so you do. What becomes of the session?',
        options: [
          'The next one takes into account what you practised',
          'It has to be made up for tomorrow',
          'The song stays locked until the session is done',
        ],
        answer: 0,
        explain:
          'All practice goes into one list, wherever in the app it was. The next session is worked out from all of it.',
        because: [
          '',
          'Nothing piles up. Tomorrow has a session of the usual length.',
          'Nothing is locked.',
        ],
      },
    ],
    limits:
      'How well it judges a real person has not been measured. It has only been tried on learners that were made up, like the one in the figure. And of what you play while it is not listening it knows nothing: an evening at the piano without it leaves no trace in its list.',
    builds: [],
  },
  {
    id: 'onset',
    title: 'How the app hears a note start',
    short: 'Starts',
    gist: 'A new note adds energy suddenly. The app looks for those jumps.',
    opening:
      'A microphone gives the app nothing but a list of numbers, tens of thousands a second: where a small membrane was. Nobody has marked where the notes begin. How would you find the places?',
    steps: [
      {
        title: 'One sound in a quiet room is easy',
        text: [
          'Clap once, or pluck one string. Cut the sound into very short slices, about a thousandth and a half of a second each, and measure how loud each slice is. If one is at least three times as loud as the moment before it, something has started. This is what the app does when you tap a rhythm into the microphone, and with a clean clap it is right to within a few thousandths of a second.',
        ],
      },
      {
        title: 'In a full recording, loudness hides more than it shows',
        text: [
          'Now take a record. A second note starts while the first is still ringing, over a bass and a voice, and the total hardly grows. Something new has happened, and the loudness has slept through it.',
        ],
      },
      {
        title: 'So look at every pitch separately',
        describes: 'taste',
        guess: {
          prompt:
            'One note is ringing loudly and a softer one is struck. Where does the new note show most clearly?',
          options: [
            'In the overall loudness',
            'In frequencies that were quiet until then',
            'In the loud note getting quieter',
            'Nowhere',
          ],
          answer: 1,
        },
        text: [
          'Cut the sound into slices of a few hundredths of a second, and split each slice by frequency, much as your ear does. The harmonics of the new note light up in places that were dark a moment ago, even if the old note is louder.',
          'Now compare each slice with the one before, one frequency at a time. Where the energy has grown, keep the growth. Where it has shrunk, count nothing, because a note dying away is not a note starting. Add up all the growth. That one number per slice is called the *spectral flux*.',
        ],
        demo: 'flux',
        hint: 'Three sounds: a drum, a plucked note over another that is still ringing, and a soft hum that swells. Compare the loudness on top with the growth underneath.',
      },
      {
        title: 'Peaks are starts',
        text: [
          'Where the growth shoots up, a note has begun. The app does not compare it with a fixed line. A line that suits a loud chorus would miss every note of a quiet verse. It compares each peak with what surrounds it, a little before and a little after.',
        ],
      },
      {
        title: 'Some starts have no exact moment',
        text: [
          'A drum has its full strength within a few thousandths of a second. A softly sung “mmm” may take a tenth of a second to grow, and if you ask when exactly it began, there is no true answer, for the app or for a listener. This is why the app is strict about time when you tap and generous when you sing.',
        ],
      },
      {
        title: 'A speck of dust is the sharpest start of all',
        text: [
          'On an old record every speck of dust makes a click. For a moment every frequency jumps at once, which is just what the app is looking for. What gives the click away is how short it is. It is over within a thousandth of a second, and before and after it the music goes on as if nothing had been. No drum and no string can do that.',
          'So the app looks for such breaks first, cuts them out, and draws the wave across the gap as it was going.',
        ],
      },
      {
        title: 'What starts are good for',
        text: [
          'Count them, and you know how busy a piece is. Put them next to the written rhythm, and you know whether you came early or late.',
          'And they show the beat. Take the whole row of starts, lay a copy over it, and push the copy along. After some distance the two fit again, and that distance is a beat. They fit after two beats as well, and nearly as well after half of one. That is why a program now and then counts exactly twice or half as fast as you do.',
        ],
      },
    ],
    chain: [
      'One sound in a quiet room is a jump in loudness.',
      'In a full recording other sounds hide that jump.',
      'Split by frequency, the new energy shows up where it was quiet before.',
      'Add up the growth from slice to slice, and ignore what fades.',
      'A peak that stands out from its surroundings is the start of a note.',
      'The distance after which the row of starts fits onto itself again is the beat.',
      'Soft starts have no sharp peak, because they have no sharp moment.',
    ],
    say: {
      prompt: 'How can a program find where notes begin in a recording, and when does it struggle?',
      points: [
        'For a single clap it is enough to look for a jump in loudness',
        'In a full recording it splits each short slice by frequency, and adds up how much each one grew',
        'A sudden jump means a new note, even under a louder one',
        'Soft beginnings, like a hum, grow slowly and give no clear jump',
      ],
    },
    questions: [
      {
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
          'The app looks for sudden growth. A drum grows in an instant, a soft vowel little by little.',
        because: [
          'High drums are just as easy.',
          '',
          'It has a great many. They only arrive slowly.',
          'It is over much sooner.',
        ],
      },
      {
        prompt: 'Why does the app ignore frequencies whose energy went down?',
        options: [
          'It cannot measure them',
          'A sound that fades is not a new note',
          'They are too low to matter',
          'To save time',
        ],
        answer: 1,
        explain:
          'If the fading of old notes were counted too, it could cancel out the arrival of a new one.',
        because: [
          'It measures them, and then leaves them out of the sum.',
          '',
          'They can be anywhere, high or low.',
          'It would be just as quick to add them.',
        ],
      },
      {
        prompt: 'Why not simply call it a note when the loudness passes a fixed line?',
        options: [
          'Loudness cannot be measured',
          'The line would be wrong for either the loud or the quiet parts',
          'Notes are never loud',
          'It would find notes too early',
        ],
        answer: 1,
        explain:
          'Set it high and you miss the quiet verse. Set it low and the loud chorus never drops below it.',
        because: [
          'It is the easiest thing to measure of all.',
          '',
          'Some are.',
          'It would miss them, or never see them end.',
        ],
      },
    ],
    sources: [
      {
        text: 'Bello and others (2005), A tutorial on onset detection in music signals',
        doi: '10.1109/tsa.2005.851998',
      },
    ],
    builds: ['brightness'],
  },
  {
    id: 'key-estimate',
    title: 'How the app guesses a key',
    short: 'Guess',
    gist: 'It adds up the energy in each of the 12 note names and matches the pattern.',
    opening:
      'Play the app half a minute of a record, and it says “probably E flat major”. It has no ear and no idea of home. What did it do?',
    steps: [
      {
        title: 'Forget the octave',
        describes: 'taste',
        text: [
          'Every bit of sound has a frequency, and every frequency lies near one of the twelve note names. The app puts all of a name into one box, whether it was a deep C or a high one. For a key only the name matters, because notes an octave apart play the same part in it.',
          'At the end there are twelve boxes, each with a number: how much of this name there was.',
        ],
      },
      {
        title: 'A key has a profile',
        text: [
          'In a piece in C major there is a lot of C and G, a good deal of E, some of the other white keys, and little of the black ones. That is what a home does: it is used more. Draw the twelve numbers as bars and you get a skyline.',
        ],
        demo: 'key-bars',
        hint: 'Choose a tune and look at its skyline. Before you look at the answer, say which note is home.',
      },
      {
        title: 'Compare with twenty-four patterns',
        guess: {
          prompt:
            'The skyline of G major looks like that of C major. What do you have to do to turn one into the other?',
          options: [
            'Flip it over',
            'Slide it round by seven places',
            'Make it taller',
            'Nothing, they are the same',
          ],
          answer: 1,
        },
        text: [
          'There are only two typical skylines, one for major and one for minor. Every other key is one of them, slid round to a new home. Twelve homes times two make 24 patterns. The app lays each of them over your twelve bars and picks the one that matches best.',
          'For written notes it takes the two skylines from how well listeners say each note fits. A record needs more care. A string that plays a C sounds its harmonics as well, and the third of them is a G. So for the app a G counts as a G, and a little as the C that it may belong to. And it listens to the bass once more by itself, because the bass comes home more often than anybody else.',
        ],
      },
      {
        title: 'Where it goes wrong',
        text: [
          'Keys that share most of their notes have skylines that nearly match. So when the app misses, it usually misses by a neighbour: the relative minor, which has the same seven notes, or the key a fifth away, which has six of them.',
          'Drums add noise to all the boxes at once. And a record that runs a little fast or slow puts every note between two boxes, so that its energy is split between two names. The app checks for that and slides its boxes to where the notes are.',
        ],
      },
      {
        title: 'How sure is it?',
        text: [
          'It looks at how far the best match is ahead of the second best. Far ahead, and it names the key. Neck and neck, and it says “perhaps”. On records made up for testing, of which everything was known, it was right nine times in ten where it was sure, and only half the time where it said “perhaps”.',
          'Then your ear has the last word. Hum the note that feels like home and find it on the keyboard.',
        ],
      },
    ],
    chain: [
      'All the sound is sorted into twelve boxes, one for each note name, whatever the octave.',
      'A key uses its home and fifth most and foreign notes least, which gives a typical skyline.',
      'The app compares the boxes with 24 such skylines and takes the closest.',
      'Keys that share notes look alike, so the likeliest mistake is a neighbour.',
      'The lead over the second best says how much to trust it.',
    ],
    say: {
      prompt:
        'How does a program guess what key a song is in, and what mistake would you expect from it?',
      points: [
        'It adds up how much there is of each of the twelve note names',
        'It compares that with the typical pattern of each of the 24 keys',
        'The best match wins, and a close second means it is unsure',
        'It mixes up keys that share notes, above all relatives such as C major and A minor',
      ],
    },
    questions: [
      {
        prompt: 'Why might the app confuse C major with A minor?',
        options: [
          'They have the same tempo',
          'They use the same seven notes',
          'They are an octave apart',
          'A minor has no home note',
        ],
        answer: 1,
        explain:
          'They are relatives. Only how often each note is used can tell them apart, and that may be close.',
        because: [
          'A key has no tempo.',
          '',
          'C and A are three semitones apart.',
          'It has one: A.',
        ],
      },
      {
        prompt: 'A song is in C major. Which wrong answer is the least likely?',
        options: ['A minor', 'G major', 'F major', 'F sharp major'],
        answer: 3,
        explain:
          'F sharp major shares only two of its seven notes with C major. The other three share six or all seven.',
        because: [
          'It shares all seven notes. This is the likeliest mistake.',
          'It shares six of seven.',
          'It shares six of seven.',
          '',
        ],
      },
      {
        prompt: 'Why does the app put high and low C’s into the same box?',
        options: [
          'It cannot tell them apart',
          'They play the same part in a key',
          'High notes are too quiet to count',
          'To have fewer numbers on the screen',
        ],
        answer: 1,
        explain:
          'Home is home in every octave. Keeping them apart would only spread the evidence thin.',
        because: [
          'It can, and it does when it follows your playing.',
          '',
          'They count like all the others.',
          'It would be worth it even if nobody ever saw them.',
        ],
      },
    ],
    sources: [
      {
        text: 'Krumhansl and Kessler (1982), Tracing the dynamic changes in perceived tonal organization',
        doi: '10.1037/0033-295x.89.4.334',
      },
    ],
    builds: ['key', 'mode'],
  },
  {
    id: 'opening',
    title: 'What fifteen seconds can tell',
    short: 'Openings',
    gist: 'Enough for whatever stays the same all through a song, and nothing of what comes later.',
    opening:
      'The needle drops, and after a few bars you know whether you want to go on. The song has three minutes, and you have heard a twelfth of it. Is that a verdict or a prejudice?',
    steps: [
      {
        title: 'Colour is there at once',
        guess: {
          prompt:
            'People hear a snippet of a record and say which of ten kinds of music it is. How short can the snippet be, if they are to do better than guessing?',
          options: ['A quarter of a second', 'About two seconds', 'About ten seconds'],
          answer: 0,
          inOrder: true,
        },
        text: [
          'A quarter of a second was enough, and that surprised even those who ran the experiment. It is less than one beat of most songs. There is no tune in it, no rhythm and hardly a word.',
          'What there is, is colour: which instruments, how hard they are played, how the room sounds around them. Colour is in every slice of the sound, so a single slice already has it. In another experiment people heard four tenths of a second of a well-known song, and in more than a quarter of the trials they could name both the singer and the title.',
        ],
      },
      {
        title: 'A beat has to come round before it is a beat',
        text: [
          'Tempo is different. It is not in any one moment. A beat is something that comes back, so you have to wait until it has. One knock says nothing. Two knocks give a gap, and only the third shows that the gap is the same again.',
          'And the longer you count, the more exactly you know it. Say you count the beats of a stretch and are wrong by half a beat at its end. In 15 seconds that makes 2 beats a minute, because a minute holds four such stretches. In 5 seconds it makes 6.',
        ],
      },
      {
        title: 'A key needs enough notes',
        text: [
          'A first chord of C, E and G can be home in C major. It can just as well be a step on the way in G major or in F major, which both have those three notes. Every new note rules something out: one F sharp, and of the three only G major is left.',
          'At three notes a second, fifteen seconds hold 45 notes. That is several turns for each of the seven notes of a scale, and plenty for a skyline.',
        ],
      },
      {
        title: 'What comes later is not in it',
        guess: {
          prompt:
            'After fifteen seconds of a quiet piece the trumpets come in, and the drums get busy. Which numbers will have to change?',
          options: [
            'How fast the beat goes, and the key',
            'How many notes begin in a second, and how bright it sounds',
            'All of them',
          ],
          answer: 1,
        },
        text: [
          'The players change, and the piece does not. Its beat and its key belong to the whole of it, and the opening has given them away. How busy and how bright it is belongs to whoever is playing just now, and the opening knows nothing of players who have not come in yet.',
        ],
        demo: 'so-far',
        hint: 'Forty seconds of music made up for this page. Let the app listen. Then move the slider and see what it would have said if it had stopped there.',
        after: [
          'The tempo is there after a few seconds. The first guess of the key is wrong, because the piece does not begin on its home chord, and it comes right once more chords have been heard. After ten seconds all four lines lie flat, and you would think you knew the piece. Then the trumpets come in, and two of the lines begin to climb.',
        ],
      },
      {
        title: 'Longer is surer, but ever more slowly',
        guess: {
          prompt:
            'Chance makes every count wobble a little. How much longer do you have to listen to halve the wobble?',
          options: ['Twice as long', 'Four times as long', 'Ten times as long'],
          answer: 1,
          inOrder: true,
        },
        text: [
          'Toss a coin 100 times and you get 50 heads, give or take 5. Toss it 400 times and you get 200, give or take 10. The give or take has only doubled while the tosses were four times as many, because lucky and unlucky ones cancel out. As a share of all tosses it has halved, from 5 in 100 to 2.5.',
          'It is the same with anything you count in music. Going from 15 seconds to a whole minute costs four times the patience and halves the wobble. The first seconds teach you most.',
        ],
      },
      {
        title: 'So is it enough? That can be counted',
        text: [
          'Liking is quick. When people rated snippets of classical and jazz pieces, three quarters of a second was enough for a rating close to the one they gave after ten seconds. But if a song wins you with its chorus, with its words or with the way it builds up, its opening cannot know that.',
          'So the app does not take it for granted. Under “Judge a song” it asks you after fifteen seconds and again at the end, and counts how often the two agree. “What you like” does the same with itself: it tries to foretell your verdicts from the openings alone, then from the whole songs, and shows which came closer.',
          'There is nothing magic about fifteen. At 120 beats a minute it is seven and a half bars of four, and the openings of seven songs, a whole side of a record, take less than two minutes.',
        ],
      },
    ],
    chain: [
      'The colour of a sound is in every slice of it, so a moment is enough to hear it.',
      'A beat is something that comes back, so it takes a few beats to find and many to count exactly.',
      'A key shows only when enough different notes have been heard.',
      'A longer stretch makes a count surer, but it takes four times as much to halve the wobble.',
      'What only comes later is not in the opening, however well one listens.',
    ],
    say: {
      prompt: 'What can you know of a song after fifteen seconds, what can you not, and why?',
      points: [
        'The colour of the sound is there at once, because it is in every slice',
        'The beat and the key take longer, because they only show in many notes together',
        'What stays the same all through the song can be had from a piece of it',
        'What comes later, such as a chorus or another instrument, cannot',
      ],
    },
    questions: [
      {
        prompt: 'You hear half a second of a record. What can you most likely tell?',
        options: [
          'Its tempo',
          'Its key',
          'Whether it is a string quartet or a rock band',
          'Whether it ends loudly',
        ],
        answer: 2,
        explain:
          'That is colour, and colour is in every slice. Everything else here needs more notes or a later moment.',
        because: [
          'For a tempo something has to come round, and in half a second hardly one beat has gone by.',
          'One chord fits several keys.',
          '',
          'The ending has not been heard yet.',
        ],
      },
      {
        prompt:
          'You count beats for ten seconds and are wrong by half a beat at the end. How far out is your tempo?',
        options: [
          'Half a beat a minute',
          'Three beats a minute',
          'Five beats a minute',
          'Thirty beats a minute',
        ],
        answer: 1,
        inOrder: true,
        explain:
          'A minute holds six stretches of ten seconds, so the slip counts six times: 3 beats a minute.',
        because: [
          'That would be so if you had counted for the whole minute.',
          '',
          'Half a beat counts six times here, and not ten.',
          'That would be a slip of half a beat in every second.',
        ],
      },
      {
        prompt:
          'You have counted over 15 seconds, and want to halve the wobble of chance in your count. How long do you have to listen in all?',
        options: ['30 seconds', '60 seconds', '150 seconds'],
        answer: 1,
        explain:
          'Four times the sound for half the wobble. That is why the first seconds teach you most.',
        because: [
          'That takes away less than a third of the wobble.',
          '',
          'That would bring it down to less than a third.',
        ],
      },
      {
        prompt:
          'The app foretells your verdicts from the openings as well as from the whole songs. What follows?',
        options: [
          'What it can use of your taste was in the openings already',
          'The rest of a song does not matter to you',
          'Its ear is broken',
          'Fifteen seconds are enough for any question about a song',
        ],
        answer: 0,
        explain:
          'It says something about the numbers the app has. A chorus, a voice or the words may matter to you all the same, and those it cannot count.',
        because: [
          '',
          'It may matter a great deal, in ways the app does not measure.',
          'Then it would foretell nothing from either.',
          'Only for this one, and only as well as the app can answer it.',
        ],
      },
    ],
    limits:
      'In the experiments people heard kinds of music that they had met before. How much a snippet says about music you have never come across is another question.',
    sources: [
      {
        text: 'Gjerdingen and Perrott (2008), Scanning the dial: The rapid recognition of music genres',
        doi: '10.1080/09298210802479268',
      },
      {
        text: 'Krumhansl (2010), Plink: “Thin slices” of music',
        doi: '10.1525/mp.2010.27.5.337',
      },
      {
        text: 'Belfi and others (2018), Rapid timing of musical aesthetic judgments',
        doi: '10.1037/xge0000474',
      },
    ],
    builds: ['beat', 'key', 'brightness', 'key-estimate'],
  },
  {
    id: 'luck',
    title: 'How luck makes a pattern',
    short: 'Luck',
    gist: 'Deal the verdicts out again at random, and see how often luck does as well.',
    opening:
      'In 2011 three psychologists played music to students. Those who had heard “When I’m Sixty-Four” by the Beatles turned out to be nearly a year and a half younger than those who had heard another tune. Every number was real, and the difference passed the usual test for luck. A song cannot make anybody younger. So what had happened?',
    steps: [
      {
        title: 'Two heaps are never quite alike',
        text: [
          'Toss a coin for each of sixteen songs, and sort them into two heaps, heads and tails. Now compare the heaps. One will be a little faster, a little brighter, a little older. It could hardly be otherwise: two heaps that came out exactly alike would be the strange thing.',
          'So “the songs you like are slower” says nothing yet. The question is whether they are slower by more than a coin would have made them.',
        ],
      },
      {
        title: 'Let luck show what it can do',
        guess: {
          prompt:
            'How could you find out how wide a gap luck alone makes, with the songs you have and without any formula?',
          options: [
            'Measure the tempo more exactly',
            'Shuffle your verdicts, lay them on the songs again, and look at the gap',
            'Ask other people for their verdicts',
            'Leave out the songs you are not sure of',
          ],
          answer: 1,
        },
        text: [
          'Suppose your verdicts had nothing to do with tempo. Then it was luck which song got which verdict, and they might as well have fallen in any other order. So let them. Shuffle your eight likes and eight dislikes like cards, lay them on the songs again, and compare the heaps. That gap is the work of luck and of nothing else. Then shuffle again, and again.',
        ],
        demo: 'deal-again',
        hint: 'Sixteen made-up songs by tempo: a dot for each liked one, a cross for each other. Deal once or twice and watch the middles jump. Then deal a few hundred times. The dashed lines mark how far apart the real heaps are.',
        after: [
          'The bars show what luck can do with these songs. The wide gap comes up about 5 times in 1,000, so luck is a poor explanation for it. The small gap comes up in more than half of all deals, and there is nothing to explain.',
          'That share is the number the app gives you with every finding. It deals your verdicts out 2,000 times.',
        ],
      },
      {
        title: 'Look often enough, and something stands out',
        guess: {
          prompt:
            'Twenty things are measured about your songs, and none of them has anything to do with your taste. How likely is it that at least one looks so striking that luck does it only once in twenty times?',
          options: ['1 in 20', 'About 1 in 3', 'About 2 in 3'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'Each of them has 19 chances in 20 of looking dull. For all twenty to look dull, that has to come true twenty times in a row, and nineteen twentieths multiplied by itself twenty times is 0.36. In the other 64 cases of 100 something stands out, and of course it is what stands out that you notice.',
        ],
        demo: 'twenty-looks',
        hint: 'Twenty things about twenty-eight songs, everything thrown with dice. The height says how often a liked song has more of it than another one. Inside the band lies what luck does 19 times in 20. Deal again until you see a diamond.',
        after: [
          'Somebody who was shown only the diamond would believe it. So the app always works out how many findings as striking as this one luck makes among all the things it looked at. If that is less than 0.05, it calls the finding *clear*. Up to one half it is *a lead*. Above that the app says *no more than luck*.',
        ],
      },
      {
        title: 'Ten songs of one record are one witness',
        text: [
          'Say you dislike a whole record of ten songs, and all ten are slow. That looks like ten witnesses against slow songs. But one singer sang them, in one week, in one room. Perhaps it was the voice you disliked, or the strings. All you really have is one record that you dislike, and that happens to be slow.',
          'So the app lets every record speak once. Inside a record it deals the verdicts out among that record’s own songs. And each record as a whole gets a coin, which decides whether it speaks for the difference or against it. Six records, each liked or disliked as a whole, give the coins 64 ways to fall, and in 2 of them all six agree. So the most that six such records can ever say is 1 in 32, however many songs are on them.',
        ],
      },
      {
        title: 'A pattern has to prove itself on new songs',
        text: [
          'A pattern that was picked out of a list because it stood out cannot be proved by the same list. Write it down, and then judge songs that you have not judged yet. New songs know nothing of what you found. If it holds for them too, it was no luck.',
          'And the students who got younger? The psychologists had done it on purpose, to show how easy it is. They had played three pieces and told of two. They had asked a whole row of questions and told of two. They had looked at the result after every ten students or so, and had not settled beforehand when to stop. Each of these was one more look, and they told only of the one that stood out.',
        ],
      },
    ],
    chain: [
      'Two heaps sorted by luck are never quite alike, so a difference alone says nothing.',
      'Dealing the verdicts out again at random shows how wide a gap luck makes.',
      'The share of deals with a gap as wide as the real one says how easily luck explains it.',
      'Whoever looks at many things finds something striking, so the number of looks counts.',
      'Songs of one record share their reasons, so a record is one witness.',
      'A pattern picked out of a list has to prove itself on songs that were not in it.',
    ],
    say: {
      prompt:
        'A friend says: “I went through my list, and the songs I like are slower.” What do you ask before you believe it?',
      points: [
        'How often luck alone makes a gap that wide when the verdicts are dealt out at random',
        'How many other things were looked at before this one stood out',
        'Whether the songs come from many records or from a few',
        'Whether it also holds for songs that were not in the list',
      ],
    },
    questions: [
      {
        prompt:
          'You deal the verdicts out 1,000 times, and in 300 of them the gap is at least as wide as the real one. What do you make of it?',
        options: [
          'Luck makes such a gap easily, so there is nothing to explain yet',
          'Your taste is 30 percent of the reason',
          'The gap is real, because it came up 300 times',
          'You need to deal more often',
        ],
        answer: 0,
        explain:
          'A gap that luck makes in 3 of 10 deals needs no other explanation. That does not prove that there is none. It only cannot be seen in this list.',
        because: [
          '',
          'The number says how often luck does it, and not how much of the gap is taste.',
          'Those 300 were made by luck. The more of them there are, the less the real one means.',
          'That would make the 300 more exact, and no smaller.',
        ],
      },
      {
        prompt:
          'A program compares 20 things and shows you the one that luck would make once in 20 times. What is it worth?',
        options: [
          'It is 95 percent certain',
          'Little, because among 20 things luck makes about one like it',
          'A great deal, because the program found it by itself',
        ],
        answer: 1,
        explain: 'Twenty times one in twenty is one. So one such find is just what luck brings.',
        because: [
          'If it had been the only thing looked at, it would count for more. Even then the number says how easily luck does it, and not how certain it is.',
          '',
          'Programs find patterns in dice as well. You have just seen it.',
        ],
      },
      {
        prompt:
          'All the songs you dislike are from one record, and all of them are slow. What do you know?',
        options: [
          'That you dislike slow songs',
          'That you dislike one record, and that it is slow',
          'That you dislike its singer',
        ],
        answer: 1,
        explain:
          'Tempo, singer, orchestra and room all changed together. One record cannot tell them apart, and songs from other records can.',
        because: [
          'Perhaps. But the same songs say just as much against the singer or the strings.',
          '',
          'Perhaps. But the same songs say just as much against the tempo.',
        ],
      },
      {
        prompt: 'What is the best test of a pattern that you have found in your list?',
        options: [
          'Go through the same list with a better program',
          'Judge new songs, and see whether it holds for them',
          'Take out the songs that do not fit',
          'Look for a second thing that fits as well',
        ],
        answer: 1,
        explain:
          'The new songs were not there when the pattern was picked, so it cannot have been picked to fit them.',
        because: [
          'The luck is in the list, and a better program finds it again.',
          '',
          'Then any pattern fits.',
          'Among many things there is always a second one.',
        ],
      },
    ],
    limits:
      'Dealing again answers one question only: how easily luck makes a gap like this one. It does not say whether the gap is large enough to matter, and in a short list a real one can stay hidden.',
    sources: [
      {
        text: 'Simmons, Nelson and Simonsohn (2011), False-positive psychology',
        doi: '10.1177/0956797611417632',
      },
      {
        text: 'Ernst (2004), Permutation methods: A basis for exact inference',
        doi: '10.1214/088342304000000396',
      },
      {
        text: 'Hurlbert (1984), Pseudoreplication and the design of ecological field experiments',
        doi: '10.2307/1942661',
      },
    ],
    builds: ['beat', 'brightness'],
  },
  {
    id: 'model',
    title: 'How the taste model works, and when to believe it',
    short: 'Taste',
    gist: 'A weighted sum turned into a chance, checked on songs it has not seen.',
    opening:
      'A program looks at your likes and dislikes, finds a rule, and reports that the rule is right for 9 songs out of 10. How impressed should you be?',
    steps: [
      {
        title: 'The rule is a weighted sum',
        describes: 'taste',
        text: [
          'Each measured song is a handful of numbers: how fast, how busy, how bright, how old, and whether it is in major or minor. The model gives each of them a weight, a plus if more of it goes with your liking and a minus if it goes against, and adds everything up.',
          'A sum can be any number, and a chance has to lie between 0 and 1. So the sum is squeezed: 0 becomes 50 percent, 2 becomes 88, minus 2 becomes 12, and however far you go you never quite reach 0 or 100.',
        ],
        demo: 'squeeze',
        hint: 'Move the sum and watch the chance. Near the middle a small push changes a lot, and far out it changes hardly anything.',
      },
      {
        title: 'Fitting means choosing the weights',
        text: [
          'The program starts with all the weights at zero, compares its chances with your verdicts, and nudges each weight in the direction that makes the verdicts less surprising. It does that until nudging no longer helps. It understands nothing about music. It only finds which mixture of the numbers goes with your yes.',
        ],
      },
      {
        title: 'Any model looks good on what it has seen',
        guess: {
          prompt:
            'You toss a coin for each of 20 songs, heads for like. Then you give a model 15 random numbers about every song and let it fit. How many of the 20 will it get right?',
          options: ['About 10', 'About 13', 'Nearly all of them'],
          answer: 2,
          inOrder: true,
        },
        text: [
          'Nearly all of them, although there is nothing to find. With enough knobs to turn, there is always some setting that happens to fit. It has learned the answers by heart, and it knows nothing about the next song.',
        ],
        demo: 'hidden-test',
        hint: 'The verdicts here are coin tosses. Give the model more and more numbers to work with, and watch both bars.',
        after: [
          'The score on the songs it has seen climbs to the top. The score on hidden songs stays at one half, because a coin cannot be predicted. Only the second bar tells you anything.',
          'So the app never gives its model more than one number for every five songs of your rarer verdict, however much it has measured. With twenty dislikes that makes four.',
        ],
      },
      {
        title: 'So some songs are hidden',
        text: [
          'The app puts some songs aside, fits on the rest, and then predicts the ones it has never seen. It does this again and again until every song has been hidden once.',
          'It hides a whole record at a time, not single songs. Likes run along records: if you love one song on an album, you probably like the next one too. Hide only one, and the model could simply recognise the album.',
          'You can see it happen. The page “What you like” does it both ways and shows them side by side. If the model is much better when only single songs are hidden, it has learned your records and not your taste.',
        ],
      },
      {
        title: 'And it has to beat the lazy guess',
        text: [
          'Suppose you like two songs out of three. Then “you will like it”, said every time without looking, is right 67 times in 100. A model with 67 percent has found nothing at all. Only what lies above that is worth something.',
          'And a small lead can be luck. So the app looks only at the songs where the two disagree, and asks whether a coin would have been right as often as the model.',
          'So the answer to the question at the top is: it depends. Right on songs it had already seen? Not impressed. Right on hidden ones, and better than the lazy guess by more than luck? Then yes.',
        ],
      },
    ],
    chain: [
      'A model weighs a few numbers about each song and turns the sum into a chance.',
      'Fitting finds the weights that agree best with the verdicts it is shown.',
      'With enough numbers it can agree with anything, even with coin tosses.',
      'So it is judged only on songs that were hidden, a whole record at a time.',
      'And it counts only as far as it beats always guessing the more common answer.',
    ],
    say: {
      prompt:
        'Somebody shows you a program that is “95 percent right”. Which two questions do you ask?',
      points: [
        'Was it tested on examples that it had never seen?',
        'A model can learn the examples it was fitted to by heart',
        'How often would you be right by always giving the most common answer?',
        'Only what lies above that is worth anything',
      ],
    },
    questions: [
      {
        prompt:
          'You like two songs in three. A model is right on 60 percent of hidden songs. What does that tell you?',
        options: [
          'It is a good model',
          'It does worse than always guessing “liked”',
          'It needs fewer songs',
          'It proves that tempo decides your taste',
        ],
        answer: 1,
        explain:
          'Always guessing “liked” would be right about 67 percent of the time. 60 lies below that.',
        because: [
          'More than half sounds good, but half is not the mark to beat here.',
          '',
          'Fewer songs would make it worse.',
          'It proves nothing, except that it has found nothing yet.',
        ],
      },
      {
        prompt: 'Why is a model’s score on the songs it was fitted to worth so little?',
        options: [
          'The songs are too well known',
          'With enough numbers it can match any verdicts, even random ones',
          'It is always zero',
          'It is worth just as much as any other',
        ],
        answer: 1,
        explain:
          'It may have learned the answers and not the rule. Only new songs can show the difference.',
        because: [
          'The model has never heard of any of them.',
          '',
          'It is usually very high, and that is the trouble.',
          'Compare the two bars in the demonstration.',
        ],
      },
      {
        prompt: 'Why does the app hide a whole record at a time and not one song?',
        options: [
          'It is quicker',
          'Songs on a record resemble each other, so one could give the others away',
          'Records are easier to name',
          'A record has only one tempo',
        ],
        answer: 1,
        explain:
          'If the model has seen the rest of the album, it may recognise the album instead of your taste.',
        because: ['It is, but that is not the reason.', '', 'The names are not used.', 'Rarely.'],
      },
    ],
    sources: [
      {
        text: 'Hastie, Tibshirani and Friedman (2009), The Elements of Statistical Learning',
        doi: '10.1007/978-0-387-84858-7',
      },
    ],
    builds: ['brightness', 'luck'],
  },
  {
    id: 'gap',
    title: 'A slip or a gap',
    short: 'Slips',
    gist: 'One wrong answer proves little. Two in a row, and what they were, say a lot.',
    opening:
      'You press a wrong key. A patient teacher says nothing, once. When it happens again, the teacher stops you, asks one small question, and then explains something you had not known you were missing. What did the second mistake tell them that the first did not?',
    steps: [
      {
        title: 'A wrong answer has two possible stories',
        guess: {
          prompt:
            'You have got a note right twenty times. Now you get it wrong. What is most likely?',
          options: [
            'You never really knew it',
            'You know it, and something slipped',
            'You have forgotten it',
          ],
          answer: 1,
        },
        text: [
          'You know it, and something slipped: the eye was already on the next bar, or the finger brushed the key beside. That is one story. In the other you never quite had it, and what went right until now was help or luck. From outside both look exactly the same: a wrong key.',
          'But they need opposite things. After a slip, an explanation only gets in the way. Where something is missing, trying again and again only practises the mistake.',
        ],
      },
      {
        title: 'Count a hundred people',
        text: [
          'Suppose the app is 95 percent sure that you know a note. Picture a hundred people of whom it is just as sure: 95 of them know the note, and 5 do not. Now all of them are asked.',
          'Of the 95 who know it, about one in ten slips, so 9 or 10 of them get it wrong. Of the 5 who do not, about one in four guesses right, so 3 or 4 get it wrong. That makes about 13 wrong answers, and most of them come from people who *know* the note.',
          'So after one wrong answer the app is less sure than it was, but still fairly sure: about 75 percent. It says that this was probably a slip, and asks again later. That is all.',
        ],
        demo: 'belief',
        hint: 'Every dot is somebody who knows the note, every cross somebody who does not. Let it go wrong, and see who is left of them. Then once more. Then start again, and mix right and wrong as you like.',
        after: [
          'Only those are left who would have given the same answer as you. How many of *them* know the note: that is how sure the app is now. A little is added every time, because a try also teaches something.',
        ],
      },
      {
        title: 'Twice in a row is another matter',
        guess: {
          prompt: 'Of a hundred people who know a note, how many get it wrong twice in a row?',
          options: ['About 20', 'About 10', 'About 1'],
          answer: 2,
        },
        text: [
          'About one. Ten of them slip, and of those ten, one slips again. Among people who do *not* know it, three in four go wrong, and three in four of those go wrong again: more than half of them.',
          'So two misses in a row are more than fifty times as likely from somebody who does not know the note. The scales tip, and the app does what the teacher does. After the first miss it does next to nothing, and after the second it begins to look.',
        ],
      },
      {
        title: 'What was wrong says more than that it was wrong',
        guess: {
          prompt:
            'The five lines that notes stand on can be read in two ways. A sign at the front, the clef, says which. Under the bass clef somebody reads G as E, A as F, and B as G. What is missing?',
          options: ['Three notes', 'Care', 'One thing: which clef it is'],
          answer: 2,
        },
        text: [
          'One thing. All three are two letters too low, and that is exactly what comes out when somebody reads a bass staff as if it were a treble staff. Learning the three notes again would not help. One sentence about the clef puts all of them right.',
          'Here is the difference in a nutshell. Slips scatter: now too high, now too low, now the neighbour. A wrong idea is *faithful*. It goes wrong the same way every time.',
          'In the 1970s John Seely Brown and Richard Burton searched the answers of 1,300 school pupils for such ideas. One of those they describe takes the smaller digit from the larger in every column, whichever is on top. Many of the sums come out wrong, and the pupil was careful with each of them.',
        ],
      },
      {
        title: 'The gap may lie further down',
        text: [
          'Playing two bars in time rests on playing them note by note. That rests on finding the keys, and that on reading the notes. When the two bars go wrong, any of these could be the cause, and practising the bars would not cure it.',
          'So the app goes down and asks about the things underneath, one at a time, the shakiest first, with a question or two for each. What holds is not the cause. The lowest thing that does not hold is.',
          'If everything underneath holds, what is missing is the step itself: the jump from one key to the next, or the speed. Then the one bar that went wrong is tried by itself.',
        ],
      },
      {
        title: 'Then it has to hold',
        text: [
          'Once something is found, the app explains that one thing and nothing else, and has you try it on a few fresh examples. Right afterwards almost anybody gets them right, so that proves nothing. It is asked again on the next days, and it counts as closed only when it has been right at the first try on two later days.',
          'And all of it stays a bet. Every answer moves the belief, up or down, for as long as you play. On the map of what you know you can open any field and see which tries brought it to where it is.',
        ],
      },
    ],
    chain: [
      'A wrong answer can come from a slip or from a gap, and from outside both look the same.',
      'Where something is known well, one wrong answer is probably a slip.',
      'Two in a row are rare for somebody who knows it, and common for somebody who does not.',
      'Slips scatter. A wrong idea goes wrong the same way every time.',
      'The cause may lie further down, in something the skill rests on. So the app asks there.',
      'A gap counts as closed when it has held on two later days.',
    ],
    say: {
      prompt:
        'A child you help keeps getting the same kind of sum wrong. “Just be more careful,” says somebody. What would you do first, and why?',
      points: [
        'One wrong answer can be a slip and says little; the same kind again and again says a lot',
        'Look at what was answered, and not only at how many were wrong',
        'Mistakes that all go the same way come from a wrong idea that is followed carefully',
        'Check what the sum rests on, to find the lowest thing that is missing',
      ],
    },
    questions: [
      {
        prompt:
          'You have known a note for weeks. Today you get it wrong, once. What does the app make of it?',
        options: [
          'It was probably a slip, so it asks again later',
          'You have forgotten it, so it teaches it again',
          'You never knew it',
          'One answer says nothing, so nothing changes',
        ],
        answer: 0,
        explain:
          'Among people who know a note well, the few who slip still outnumber those who never had it.',
        because: [
          '',
          'If you had, the next answers would show it as well.',
          'Weeks of right answers are hard to explain by guessing.',
          'It does say something. The app is a little less sure than before.',
        ],
      },
      {
        prompt:
          'Somebody who knows a thing misses it one time in ten, somebody who does not, about three times in four. How much more often does the second miss it twice in a row?',
        options: ['About 7 times as often', 'About 15 times as often', 'About 56 times as often'],
        answer: 2,
        explain:
          'A single miss is 7.5 times as likely for the one who does not know it. Two of them multiply: 7.5 times 7.5 is about 56.',
        because: ['That is for a single miss.', 'The two misses multiply. They do not add up.', ''],
      },
      {
        prompt:
          'Somebody plays D for every C, E for every D and F for every E. What is most likely?',
        options: [
          'Three notes have to be learned again',
          'One thing is wrong: the place they count from',
          'They are nervous',
          'They need a slower tempo',
        ],
        answer: 1,
        explain:
          'Every answer is one white key too high. Show them where C lies, and all three are right.',
        because: [
          'They would learn each of them from the same wrong place.',
          '',
          'Nerves scatter. These all go the same way.',
          'They would play the same wrong keys, only more calmly.',
        ],
      },
      {
        prompt:
          'A bar goes wrong twice. Asked one at a time, every note in it is read and found at once. What is missing?',
        options: [
          'Reading the notes',
          'Getting from one note to the next',
          'Nothing, it was bad luck twice',
          'The whole song',
        ],
        answer: 1,
        explain:
          'What lies underneath holds, so the gap is in the step itself: a jump, a change of fingers, or the speed.',
        because: [
          'Each of them was read rightly when it was asked alone.',
          '',
          'Twice in a row is rare where a thing is known.',
          'The bars around it may be fine.',
        ],
      },
    ],
    limits:
      'One in ten and one in four are starting values, not measurements of you. The app changes the second with the kind of question: a guess among seven letters is right one time in seven, and a whole passage is hardly ever right by luck. And it can be wrong. Tried on made-up players who know everything and only slip, once in twenty answers, it still named a gap that was not there about once in fifteen sessions. That costs a minute, and the days after put it right.',
    sources: [
      {
        text: 'Corbett and Anderson (1995), Knowledge tracing: Modeling the acquisition of procedural knowledge',
        doi: '10.1007/BF01099821',
      },
      {
        text: 'Brown and Burton (1978), Diagnostic models for procedural bugs in basic mathematical skills',
        doi: '10.1207/s15516709cog0202_4',
      },
      {
        text: 'Norman (1981), Categorization of action slips',
        doi: '10.1037/0033-295X.88.1.1',
      },
    ],
    builds: [],
  },
  {
    id: 'spacing',
    title: 'Why the app brings things back',
    short: 'Spacing',
    gist: 'Recalling something just before it fades is what makes it last.',
    opening:
      'You practise something ten times in a row until it is perfect. Two days later it is gone. You did not practise too little. So what went wrong?',
    steps: [
      {
        title: 'Forgetting is fast, then slow',
        text: [
          'Something new fades quickly at first and more slowly later. More than a hundred years ago Hermann Ebbinghaus measured it on himself with lists of nonsense syllables, and a careful repeat of his experiment in 2015 found the same curve: most of the loss comes in the first day.',
        ],
        demo: 'forgetting',
        hint: 'With one review, move the days and watch the chance of recall fall. Then set two, three and four reviews and move the days again.',
      },
      {
        title: 'Pulling it out strengthens it, putting it in again does not',
        guess: {
          prompt:
            'Two groups read a text. One reads it again and again, the other reads it once and then tries to recall it. Who remembers more a week later?',
          options: ['The ones who read it again', 'The ones who recalled it', 'Both the same'],
          answer: 1,
        },
        text: [
          'The ones who recalled it, and by a clear margin. Five minutes after studying it is the other way round, and that is the trap: reading again feels better *now*. What feels like learning and what lasts are two different things.',
          'So the app does not show you the answer and ask you to repeat it. It asks first.',
        ],
      },
      {
        title: 'The harder the recall, the more it does',
        text: [
          'Bringing something back right after you learned it costs nothing and gains next to nothing. It is still lying on the table. Bringing it back when it has begun to fade takes effort, and the effort is what makes the next fading slower. Wait too long, and there is nothing left to pull out.',
          'So the best moment is late, but not too late. The app aims to ask while you still have about a 97 percent chance.',
        ],
      },
      {
        title: 'So the gaps grow',
        text: [
          'Every success slows down the forgetting, so the next gap can be longer. For something you keep getting right the app waits 1 day, then 2, 4, 7, 13 and 22. Six short tries, spread over seven weeks, do more than sixty on one afternoon.',
          'Miss it, and it comes back sooner. That is no punishment. It only means that the gap was too long for this one.',
        ],
      },
      {
        title: 'Only the first try of the day counts',
        text: [
          'If you miss something and try it again two minutes later, you are recalling the answer you have just seen, not the skill. It is good practice, and the app lets you do it, but it says nothing about next week. So only the first try of each day moves the schedule.',
          'It also mixes the kinds of drill. In a row of the same thing you know what is coming, and half of the work is done for you. Mixed, you have to work out each time what is being asked, as you do when you make music. It feels harder, and it is.',
        ],
      },
    ],
    chain: [
      'What you have just learned fades fast at first, then more slowly.',
      'Pulling it out of memory makes it last. Looking at it again mostly feels as if it did.',
      'Recall helps most when it takes some effort, just before it would fail.',
      'Each success slows the fading, so the gaps grow: 1, 2, 4, 7, 13, 22 days.',
      'Only the first try of a day shows what has lasted.',
    ],
    say: {
      prompt:
        'A friend practises one thing for an hour the day before it is needed. What would you tell them, and why?',
      points: [
        'Most of what is learned in one go fades within a day or two',
        'Recalling it on several days makes it last, because each recall slows the forgetting',
        'It should feel a little hard, since effortless repetition does little',
        'Growing gaps between the days are enough, and take less time in all',
      ],
    },
    questions: [
      {
        prompt: 'Which makes a skill last longer?',
        options: [
          'Repeating it ten times in a row today',
          'Recalling it once today and again after a gap of days',
          'Reading about it carefully',
          'Waiting until it is completely forgotten',
        ],
        answer: 1,
        explain:
          'Recall with gaps beats repetition in one go. The gap lets it fade a little, and bringing it back is what strengthens it.',
        because: [
          'After the second time it is no longer recall. It is still lying on the table.',
          '',
          'Reading feels like learning. Being able to do it without the page is learning.',
          'Then you start again from the beginning.',
        ],
      },
      {
        prompt:
          'You miss a note, see the answer, and get it right a minute later. Why does the app not count that as a review?',
        options: [
          'It thinks you cheated',
          'You recalled what you had just seen, and that says nothing about next week',
          'It only counts mistakes',
          'A minute is too long',
        ],
        answer: 1,
        explain: 'It is worth doing. It just cannot tell anybody whether the note has stuck.',
        because: [
          'Trying again is just what you should do.',
          '',
          'It counts the first try of the day, right or wrong.',
          'It is far too short.',
        ],
      },
      {
        prompt: 'Why do the gaps between reviews get longer?',
        options: [
          'The app loses interest',
          'Each successful recall makes the forgetting slower',
          'There are more and more things to review',
          'Because longer gaps are easier',
        ],
        answer: 1,
        explain: 'What would have faded in a day lasts two, then four, then a week.',
        because: [
          'Never.',
          '',
          'It does keep the pile small, but it is a result and not the reason.',
          'They are harder, and that is the use of them.',
        ],
      },
      {
        prompt:
          'Practising three different things mixed up feels harder than one after another. What does that mean?',
        options: [
          'It works less well',
          'You have to work out each time what is asked, and that is part of the skill',
          'You are tired',
          'The three do not belong together',
        ],
        answer: 1,
        explain:
          'In studies of practice, mixing usually looks worse on the day and better afterwards.',
        because: [
          'On the day it looks that way. Later it is often the other way round.',
          '',
          'It feels like this when you are fresh, too.',
          'That is why it helps to mix them: real music does not come sorted.',
        ],
      },
    ],
    limits:
      'The day numbers come from a model fitted to the flashcards of about ten thousand users of the program Anki. Flashcards hold facts, and movements may fade at another speed. That is why the app compares its forecast with what you really remember. Once you have answered a hundred times on a later day, it begins to shorten the waits if you forget faster than that, and to stretch them if things hold longer. It does so slowly, because there is little to see: at these waits somebody who forgets twice as fast gets only one or two more in a hundred wrong. Mixing helps in many studies and not in all of them, and for music there are fewer studies than for sport.',
    sources: [
      {
        text: 'Murre and Dros (2015), Replication and analysis of Ebbinghaus’ forgetting curve',
        doi: '10.1371/journal.pone.0120644',
      },
      {
        text: 'Roediger and Karpicke (2006), Test-enhanced learning',
        doi: '10.1111/j.1467-9280.2006.01693.x',
      },
      {
        text: 'Cepeda and others (2006), Distributed practice in verbal recall tasks',
        doi: '10.1037/0033-2909.132.3.354',
      },
      {
        text: 'Shea and Morgan (1979), Contextual interference effects on a motor skill',
        doi: '10.1037/0278-7393.5.2.179',
      },
      {
        text: 'Carter and Grahn (2016), Optimizing music learning: how blocked and interleaved practice schedules affect advanced performance',
        doi: '10.3389/fpsyg.2016.01251',
      },
      {
        text: 'Ye, Su and Cao (2022), A stochastic shortest path algorithm for optimizing spaced repetition scheduling',
        doi: '10.1145/3534678.3539081',
      },
    ],
    builds: [],
  },
];
