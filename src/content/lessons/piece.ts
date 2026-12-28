// Lessons on how a piece works: what it does with its notes. The first three
// are about several tunes at once: how hearing gets them apart again, how a
// listener follows one of them, and what a composer does so that it can. Then the sentences of a tune: where
// one ends, and why one ending is more final than another. And what comes
// back: why a piece says things again, and what a tune is known by.
//
// What is said here about hearing is what listeners did in experiments, and
// each such sentence has its source below. The counts in a piece are worked
// out from its notes by tests/works.test.ts.

import type { Lesson } from './types';

export const PIECE_LESSONS: Lesson[] = [
  {
    id: 'streams',
    title: 'How you hear several things at once',
    short: 'Streams',
    gist: 'One movement reaches the ear. What begins together is taken for one thing, and what lies close in height for one line.',
    opening:
      'Three violins play at once, and you hear three violins. But the air between them and you does not keep three sounds apart. It adds them up, and one single movement arrives at your eardrum. So where do you get three violins from?',
    steps: [
      {
        title: 'One eardrum, one movement',
        guess: {
          prompt: 'Two instruments play at the same time. How does your eardrum move?',
          options: [
            'In two ways at once, one for each instrument',
            'In one way: the two pushes added up',
            'It follows the louder one only',
          ],
          answer: 1,
        },
        text: [
          'A loudspeaker gives it away. It is one cone going in and out, and it gives you a whole orchestra. Your eardrum is no different: at any moment it is in one place. Where two sounds push the air at the same moment, the pushes add up. Where one pushes and the other pulls, they cancel in part.',
          'So one curve arrives. Nothing in it is marked as belonging to the first violin or to the second.',
        ],
        demo: 'one-wave',
        hint: 'Switch the three tones on and off, and watch the bottom curve. That curve is all an ear ever gets.',
        after: [
          'Getting the three back out of it is work. Your hearing does it without telling you, and this lesson is about how.',
        ],
      },
      {
        title: 'A single note is a bundle already',
        text: [
          'The lesson on the octave showed that one note is a family of tones: a lowest one, and others at twice, three times, four times its rate. The inner ear sorts sound by rate: each place along it answers to its own narrow range. So one note of a violin sets many places going at once, and three violins set going many more.',
          'And yet you hear one note, and not many. Hearing does not only take apart. It also *puts together* what it takes to have come from one thing. Whatever you hear as “a violin” has been put together like that, and the question is by which signs.',
        ],
      },
      {
        title: 'What begins together belongs together',
        guess: {
          prompt:
            'One of the tones that make up a note is a little out of tune, and it drags the pitch of the whole note with it. Now that one tone begins a third of a second before the others. What happens to the pitch?',
          options: [
            'It is dragged further',
            'It is dragged as before',
            'It is not dragged any more',
          ],
          answer: 2,
          inOrder: true,
        },
        text: [
          'The tones of one string begin at the same moment, because one stroke of the bow sets all of them going. Tones that come from two things hardly ever do. So the moment of beginning is a good sign of what belongs together, and hearing uses it.',
          'In the experiment of the question, the tone that was out of tune counted for less in the pitch of the note once it began 160 thousandths of a second or more before the rest. Beginning more than 300 early, it did not count at all. It was there all the time, and hearing had given it to something else.',
        ],
        demo: 'early-part',
        hint: 'Play the tone with everything beginning together. Then let part 3 begin earlier, a little at a time, and listen for whether it comes away from the others.',
        after: ['Keep this one: *beginning together glues, and beginning apart separates*.'],
      },
      {
        title: 'What lies close and follows quickly is one line',
        text: [
          'That was about one moment. Music also has to be glued along time: which note goes on from which? Take two tones in turn: low, high, low, and a rest. In experiments, listeners heard one line with a galloping rhythm when the two were close in height. With the two far apart and quick, they heard two lines instead, each with an even rhythm of its own, as if two instruments were playing. The gallop was gone, because a gallop needs both tones in one line.',
          'In between lay a wide region in which they could hear it either way, depending on what they listened for.',
        ],
        demo: 'gallop',
        hint: 'Begin 2 keys apart and listen for a gallop. Pull the tones apart, then make them quicker, and listen for whether it breaks into two even rows. In between, try to choose.',
        after: [
          'Those who study hearing call a line that goes on through time a *stream*. A tune whose notes lie close to each other holds together as one.',
          'So there are two kinds of glue. One works *across*: it makes one note out of many tones. The other works *along*: it makes one line out of many notes. How you then follow one line among several is the next lesson.',
        ],
      },
    ],
    chain: [
      'The air adds all sounds up, and one movement reaches the eardrum.',
      'Hearing takes it apart by rate, and then puts together what it takes to have come from one thing.',
      'What begins together is put together: that makes one note out of many tones.',
      'What lies close in height and follows quickly is put together as well: that makes one line, a stream, out of many notes.',
    ],
    say: {
      prompt:
        'One movement reaches your eardrum, and you hear three violins. Say in your own words how one becomes three.',
      points: [
        'Only one added-up movement reaches the ear, so the three have to be made again by hearing',
        'Tones that begin together are glued into one note, and tones that begin apart are kept apart',
        'Notes that lie close in height and follow each other quickly are glued into one line',
      ],
    },
    questions: [
      {
        prompt:
          'A flute and a violin play the same tune, and begin every note at the same moment. What does this lesson lead you to expect?',
        options: [
          'They are hard to keep apart, and may be taken for one instrument of a new colour',
          'They are easy to follow one by one, because they are different instruments',
          'The louder one hides the other completely',
        ],
        answer: 0,
        explain:
          'Beginning together is a strong glue, and here every single note has it, and the two move as one on top of that. Composers do this on purpose, to mix a colour that no instrument has by itself.',
        because: [
          '',
          'Their colours differ, and that counts against gluing. But every note begins together and moves together, and that counts for it, note after note.',
          'Being hidden is another thing. Both are there in what you hear, as one.',
        ],
      },
      {
        prompt:
          'Two tones take turns: low, high, low, rest. They are far apart and quick. What did listeners hear in the experiments?',
        options: [
          'One line with a galloping rhythm',
          'Two lines, each with an even rhythm',
          'One long tone that slides up and down',
        ],
        answer: 1,
        explain:
          'Far apart and quick, the high tones go together and the low tones go together. Each of the two rows is even. The gallop exists only while both tones are in one line.',
        because: [
          'That is what they heard with the tones close together, or slow.',
          '',
          'The tones are separate, with silence between them. Nothing slides.',
        ],
      },
      {
        prompt: 'One stroke of a bow sets many tones going. Why do you hear a single note?',
        options: [
          'Only the lowest of the tones reaches the ear',
          'The tones begin together, and hearing puts them together into one thing',
          'The ear can only take in one tone at a time',
        ],
        answer: 1,
        explain:
          'All of them reach the inner ear, each at its own place. That they began at the same moment is a sign that they came from one thing.',
        because: [
          'All of them reach it. The higher ones make the difference between a violin and a flute.',
          '',
          'It takes in many at once, and sorts them by rate.',
        ],
      },
    ],
    limits:
      'These signs were found mostly with plain tones from a machine and a few listeners at a time. Real instruments give many signs at once, and how much each of them counts in real music is less well known.',
    sources: [
      {
        text: 'Bregman (1990), Auditory Scene Analysis: The Perceptual Organization of Sound',
        doi: '10.7551/mitpress/1486.001.0001',
      },
      {
        text: 'Darwin and Ciocca (1992), Grouping in pitch perception: effects of onset asynchrony and ear of presentation of a mistuned component',
        doi: '10.1121/1.402828',
      },
      {
        text: 'van Noorden (1975), Temporal coherence in the perception of tone sequences',
        doi: '10.6100/ir152538',
      },
      {
        text: 'Bregman and Campbell (1971), Primary auditory stream segregation and perception of order in rapid sequences of tones',
        doi: '10.1037/h0031163',
      },
    ],
    builds: ['octave', 'brightness'],
  },
  {
    id: 'following',
    title: 'How you follow one line among several',
    short: 'Following',
    gist: 'Where a sound comes from, how suddenly its notes begin, and knowing what to listen for all help you to stay with one line. Which line is in front is up to you.',
    opening:
      'Three violins play at once, and you decide to follow the second. Nothing in the sound changes at that moment. So what have you just done, and what in the sound lets you do it?',
    steps: [
      {
        title: 'Where it comes from',
        guess: {
          prompt:
            'Two sentences are played at once, in the same voice and at the same pitch. They differ only in how much earlier each reaches one ear than the other. Can listeners tell which of two words belongs to the sentence they follow?',
          options: [
            'Yes, that is enough',
            'No, such a difference is far too small',
            'Only if one sentence is louder as well',
          ],
          answer: 0,
        },
        text: [
          'You have two eardrums, about 20 centimetres apart, and each gets an added-up movement of its own. Sound needs a little more than half a thousandth of a second for that distance. So what comes from your left reaches the left ear first. It gets to the right ear up to that much later, and a little weaker, because your head is in the way.',
          'In the experiment of the question the difference in time was enough. It does not do everything: in the same study, listeners could not pull one tone out of a vowel by giving it another direction. So place helps you to *stay with* something as it goes on. Which tones make up one note is settled by other signs.',
        ],
        demo: 'two-places',
        hint: 'Put on headphones for this one. The two lines have one colour and one height. Begin with both straight ahead, move them apart, and listen for whether one gets easier to follow.',
      },
      {
        title: 'How suddenly it begins',
        guess: {
          prompt:
            'Two tones inside a fuller sound grow louder, one after the other. You are to say whether the second one was higher or lower. When is that easier?',
          options: [
            'When they grow suddenly',
            'When they grow slowly, so that there is time to listen',
            'It makes no difference',
          ],
          answer: 0,
        },
        text: [
          'Beginning together glues, so a line is easier to keep apart when its notes begin at moments of their own. But a moment can be sharp or blurred. A stroke of the bow can bite, and the note is there at once. Or it can swell in, and nobody could say when exactly it began.',
          'In the experiment of the question, the more suddenly the tones grew, the better the listeners did. The researchers explain it by the way hearing answers to a sudden change: it is drawn to where something changed. So if sharply bowed notes are easier for you to pull apart than notes that swell in, this is a likely reason.',
        ],
        demo: 'sudden-part',
        hint: 'Eight tones make up one sound, and two of them grow louder, one after the other. Was the second higher or lower? Try it a few times with a sudden growth and a few times with a slow one, and compare.',
      },
      {
        title: 'One line in front, the rest behind',
        text: [
          'The usual account is that attention holds one line in front at a time. The others do not vanish. They are the background, as other voices are in a full room, and you can change which one is in front. That change happens in you. Nothing in the sound moves.',
          'Can you follow two at the same moment, or do you always keep one in front of the other? An experiment was made to decide it. The result fitted neither idea, so this is still open.',
        ],
      },
      {
        title: 'Knowing what to listen for',
        guess: {
          prompt:
            'You have just heard a short tune by itself. Now it is mixed in among other notes. When did that help listeners to find it?',
          options: [
            'Always',
            'Only when the tune lay higher or lower than the notes around it',
            'Never',
          ],
          answer: 1,
          inOrder: true,
        },
        text: [
          'With the tune and the other notes at one height, those who had just heard it did no better than the rest. As soon as it lay higher or lower, they knew it again more often. So knowing a tune does not pull it out by itself. The sound has to give you something to tell it by, and then knowing what you are after helps.',
          'That is why the page about the three birds begins with one violin alone.',
        ],
      },
      {
        title: 'Three violins with one colour and one height',
        describes: 'works',
        text: [
          'Now the birdsong in the first movement of Vivaldi’s “Spring”. Three violins play it: one kind of instrument, so the colour of the sound hardly sorts them. They play in the same region, so height hardly does either. What is left is *where* each of them sits, *when* each begins its notes, and how sharply. For the first of these you need headphones or two loudspeakers.',
          'When they begin can be counted. Of the 106 notes of the violin that comes in second, 28 begin together with a note of the first. Right after the birdsong two of the three play the very same notes, and that sign is gone.',
          'Can other people do this? Asked how many lines were playing in music of a single colour of sound, trained musicians were mostly right up to three. From four on they often counted too few. So with three violins you are at the point where it gets hard for practised listeners as well.',
        ],
      },
    ],
    chain: [
      'A sound from the side reaches the far ear a moment later and a little weaker. That tells where it comes from, and helps you to stay with it.',
      'What grows suddenly is picked out more easily than what grows slowly.',
      'One line is in front at a time, and you can choose which.',
      'Knowing the line beforehand helps, as long as the sound gives you something to tell it by.',
      'Three violins of one colour at one height leave you where they sit, when their notes begin, and how sharply.',
    ],
    say: {
      prompt:
        'Somebody asks how you can follow one violin while three are playing. Explain it without the word “concentrate”.',
      points: [
        'Two ears tell where each violin sits, and that helps to stay with it',
        'Notes that begin suddenly, at moments of their own, stand out from the others',
        'One line is in front at a time, and which one is up to the listener',
        'Hearing the line alone first helps, if something in the sound sets it apart',
      ],
    },
    questions: [
      {
        prompt:
          'You hear the three violins from one small loudspeaker instead of headphones. Which sign is gone?',
        options: [
          'When each of them begins its notes',
          'Where each of them sits',
          'How high each of them plays',
        ],
        answer: 1,
        explain:
          'Everything comes from the one loudspeaker now, so your ears find the same place for all three. When the notes begin, and how high they are, has not changed.',
        because: [
          'The notes begin at the same moments as before.',
          '',
          'The notes are as high as before.',
        ],
      },
      {
        prompt:
          'Why are three violins in the same region harder to pull apart than a flute, a cello and a drum?',
        options: [
          'Violins are quieter',
          'Colour and height would do most of the sorting, and they are nearly the same for all three',
          'Violins always begin their notes together',
        ],
        answer: 1,
        explain:
          'A flute, a cello and a drum differ in colour and in height, so nearly every sign sorts them. Three violins in one region leave only where each one sits, when its notes begin, and how sharply.',
        because: [
          'Loudness does not sort sounds into things. A quiet flute is still a flute.',
          '',
          'They need not, and in the birdsong they mostly do not: that is a sign the birdsong leaves.',
        ],
      },
      {
        prompt:
          'One note of an accompaniment is to be noticed, and it may not be louder than the others. What does this lesson suggest?',
        options: [
          'Let it begin suddenly, at a moment at which nothing else begins',
          'Let it swell in slowly',
          'Let it begin together with a note of the tune',
        ],
        answer: 0,
        explain:
          'A sudden beginning is picked out more easily than a slow one, and a moment of its own keeps the note from being glued to another.',
        because: [
          '',
          'What grew slowly was picked out less easily in the experiment.',
          'Beginning together glues: it would be taken for a part of the tune.',
        ],
      },
    ],
    limits:
      'These experiments used spoken sentences, tones from a machine and short tunes, not an orchestra. How suddenly a tone grew also mattered only where it was part of a fuller sound: in front of plain noise it made little difference. How much each of these signs counts in real music is less well known.',
    sources: [
      {
        text: 'Darwin and Hukin (1999), Auditory objects of attention: the role of interaural time differences',
        doi: '10.1037/0096-1523.25.3.617',
      },
      {
        text: 'Bregman, Ahad, Kim and Melnerich (1994), Resetting the pitch-analysis system: effects of rise times of tones in noise backgrounds or of harmonics in a complex tone',
        doi: '10.3758/bf03213894',
      },
      {
        text: 'Bregman (1990), Auditory Scene Analysis: The Perceptual Organization of Sound',
        doi: '10.7551/mitpress/1486.001.0001',
      },
      {
        text: 'Bigand, McAdams and Forêt (2000), Divided attention in music',
        doi: '10.1080/002075900750047987',
      },
      {
        text: 'Bey and McAdams (2002), Schema-based processing in auditory scene analysis',
        doi: '10.3758/bf03194750',
      },
      {
        text: 'Huron (1989), Voice denumerability in polyphonic music of homogeneous timbres',
        doi: '10.2307/40285438',
      },
    ],
    builds: ['streams'],
  },
  {
    id: 'counterpoint',
    title: 'How a composer keeps tunes apart',
    short: 'Apart',
    gist: 'Lines are easier to keep apart when they begin at different moments, keep to their own region and move their own way. Most of the old rules for writing several tunes say just that.',
    opening:
      'For centuries, pupils of composition have learned rules such as these: do not let two voices cross, and do not let two of them move side by side an octave apart. They read like table manners, and they were often handed down like that. What you know about hearing explains most of them.',
    steps: [
      {
        title: 'Three ways of being together',
        guess: {
          prompt:
            'Somebody sings a tune and strums chords on a guitar under it. How many tunes are there?',
          options: ['One, in front of a background', 'Two', 'As many as the guitar has strings'],
          answer: 0,
        },
        text: [
          'Ask of any music who has what, and you find one of three things, or a mixture of them. Everybody has the same tune: one line, however many play it. Or one has the tune and the others carry it: a line in front of a background. Or several have tunes of their own at the same time: several lines.',
          'Musicians call this the *texture* of the music. One line is *monophony*, a line over a background is *homophony*, and several lines are *polyphony*. The craft of writing several lines is *counterpoint*, which means note against note.',
        ],
      },
      {
        title: 'First lever: when the notes begin',
        text: [
          'The lesson on hearing several things at once came to this: what begins together is glued, and what begins apart is kept apart. So a composer who wants two lines to stay two lets them begin their notes at different moments. One moves while the other holds.',
          'Somebody counted it in the fifteen pieces that Bach wrote for two lines. The two begin a note at the same moment clearly less often than chance would have it. In music whose parts move as one body, they begin together more often.',
        ],
        demo: 'two-lines',
        hint: 'Play both lines with “Begin together” and “Move side by side”, and try to follow the lower one. Then change one thing at a time. In which of the four is the lower line easiest to follow?',
      },
      {
        title: 'Second lever: a region of its own, and small steps',
        guess: {
          prompt:
            'Two lines of the same colour cross: the upper one dips below the lower one and comes back. What do experiments on hearing lead you to expect?',
          options: [
            'Each line is followed through the crossing without trouble',
            'The crossing is hard to follow, because hearing stays with the notes that lie close',
            'Both lines seem to stop for a moment',
          ],
          answer: 1,
        },
        text: [
          'Notes that lie close together are put into one line. Where two lines of one colour cross, the note that lies closest to the last one belongs to the *other* line, and hearing tends to go with it. The rule against crossing guards against that. A count over 105 pieces by Bach found him markedly unwilling to let lines cross, and the more so where there were more than two.',
          'For the same reason a line moves mostly in small steps. A step keeps the next note close. A leap risks handing it to a line that lies nearer.',
        ],
      },
      {
        title: 'Why side by side at an octave is forbidden',
        text: [
          'Now the strangest of the old rules can be read. Two notes an octave apart share their tones: everything in the upper one is in the lower one already. Let two lines begin every note together and move side by side at that distance, and no sign is left that there are two. The upper line tends to stop being a tune of its own and to become a colour of the lower one. A fifth does the same, less strongly.',
          'That is a loss only where two lines are wanted. Where one strong line is wanted, it is exactly the thing to do, and composers do it all the time. It is called *doubling*. And lines that move in opposite directions are the safest of all, because the parts of one thing move together.',
        ],
      },
      {
        title: 'The same three violins, apart and then together',
        describes: 'works',
        text: [
          'Vivaldi does both within a minute of “Spring”. In the birdsong three violins share their colour and their region, and they seldom begin together: the first lever, pulled all the way. In the bars right after it, two of them play the very same notes, 24 of them, and every one of the 22 notes of the third begins together with one of theirs. Two play one tune, and the third moves with them note for note.',
          'The page of the piece ends with that step. Hear the birdsong and then those bars, and count the lines you can follow.',
        ],
      },
      {
        title: 'How many lines there can be',
        text: [
          'With one colour of sound, three lines were about what trained musicians could count. So whoever writes for four or five lines has a reason to let one of them rest now and then, and to bring it in again where it is to be noticed.',
          'The same listeners noticed a line coming in more easily than a line dropping out, and one that came in at the top or at the bottom more easily than one that came in between.',
        ],
      },
    ],
    chain: [
      'Parts are together as one line, as a line in front of a background, or as several lines: the texture.',
      'Lines tend to stay apart when their notes begin at different moments.',
      'They tend to stay apart when each keeps to a region of its own, moves in small steps and does not cross another.',
      'Side by side at an octave and beginning together, two lines tend to melt into one: forbidden where two are wanted, and done on purpose where one strong line is.',
      'Most of the old rules of counterpoint say what hearing needs.',
    ],
    say: {
      prompt:
        'A friend who writes songs wants a second tune over the first one, and both are to be heard as tunes. What would you tell them to do, and why?',
      points: [
        'Let the second tune begin its notes at other moments than the first',
        'Give it a region of its own, and do not let the two cross',
        'Let it move the other way, and never side by side at an octave or a fifth',
        'All of it because hearing glues what begins together, lies close and moves together',
      ],
    },
    questions: [
      {
        prompt:
          'Two flutes play the same tune an octave apart, every note together. How many lines does this lesson lead you to expect a listener to follow?',
        options: ['One, with a colour of its own', 'Two, because there are two players', 'None'],
        answer: 0,
        explain:
          'The tones of the upper flute are all in the family of the lower one, they begin with it, and they move with it. Every sign says one thing. This is doubling.',
        because: [
          '',
          'Hearing does not count players. It counts things that give signs of being separate, and here there are none.',
          'Nothing is hidden or cancelled. The two are heard, as one.',
        ],
      },
      {
        prompt:
          'In the pieces that Bach wrote for two lines, how often do the two begin a note at the same moment, compared with chance?',
        options: ['More often', 'About as often', 'Less often'],
        answer: 2,
        inOrder: true,
        explain:
          'Less often than the same rhythms would by chance. Notes that begin apart help to keep the lines apart, and these pieces are meant to be heard as two lines.',
        because: [
          'That would glue the two lines together, note after note.',
          'The count came out clearly below chance, in fifteen pieces.',
          '',
        ],
      },
      {
        prompt:
          'Four voices of a choir are to be heard as one body that speaks the words together. Which plan fits?',
        options: [
          'Every voice begins its notes at moments of its own',
          'All voices begin their notes together',
          'The voices cross as often as they can',
        ],
        answer: 1,
        explain:
          'Beginning together glues. It is the plan of a hymn: one line in front, the others moving with it as a background.',
        because: [
          'That keeps four lines apart: right for polyphony, and wrong for one body.',
          '',
          'Crossing makes lines hard to follow. It does not make them one.',
        ],
      },
      {
        prompt: 'Why does a line that is meant to be followed move mostly in small steps?',
        options: [
          'Leaps are harder to write down',
          'A step keeps the next note close, and what lies close is put into the same line',
          'Steps are louder than leaps',
        ],
        answer: 1,
        explain:
          'Closeness in height is what holds a line together through time. After a leap the next note may lie nearer to another line than to its own.',
        because: [
          'A leap is written as easily as a step.',
          '',
          'How far a tune moves has nothing to do with how loud it is.',
        ],
      },
    ],
    limits:
      'These counts were made in Western music of a few centuries, and above all in Bach. Other music keeps lines apart by other means, or does not want them apart at all. And a count shows what a composer did, not what he had in mind.',
    sources: [
      {
        text: 'Huron (2001), Tone and voice: a derivation of the rules of voice-leading from perceptual principles',
        doi: '10.1525/mp.2001.19.1.1',
      },
      {
        text: 'Huron (1993), Note-onset asynchrony in J. S. Bach’s two-part inventions',
        doi: '10.2307/40285582',
      },
      {
        text: 'Huron (1991), The avoidance of part-crossing in polyphonic music: perceptual evidence and musical practice',
        doi: '10.2307/40286160',
      },
      {
        text: 'Huron (1989), Voice denumerability in polyphonic music of homogeneous timbres',
        doi: '10.2307/40285438',
      },
    ],
    builds: ['streams', 'following', 'octave'],
  },
  {
    id: 'sentences',
    title: 'How a musical sentence ends',
    short: 'Sentences',
    gist: 'A tune comes in sentences. A long note or a pause marks where one ends, and the note it ends on makes the ending open or closed.',
    opening:
      'When somebody speaks, you notice where one sentence ends and the next begins, and nobody says “full stop”. A tune comes in sentences too, and nothing in it is marked “the end” either. So what is there to notice?',
    steps: [
      {
        title: 'A tune comes in pieces',
        guess: {
          prompt:
            'Babies of four and a half months heard minuets by Mozart that had been cut into pieces: either where their musical sentences end, or elsewhere. Which did they listen to for longer?',
          options: [
            'The ones cut at the ends of sentences',
            'The ones cut elsewhere',
            'Both alike: they are too young to tell',
          ],
          answer: 0,
        },
        text: [
          'A singer has to breathe, so a sung tune comes in pieces no longer than a breath. A violin never runs out of air, and tunes for it are written in such pieces all the same. They are part of how a tune is made. Musicians call each of them a *phrase*. Here they are called sentences, because they do what sentences do.',
          'In the experiment of the question, babies of four and a half and of six months listened longer to the versions that were cut where the sentences end. What they did went well together with what grown-ups judged about the same music. The researchers took this to suggest that hearing the sentences of music may not need long experience of music.',
        ],
      },
      {
        title: 'What marks an ending',
        text: [
          'How does a row of notes get cut into pieces by ear? Two researchers, Lerdahl and Jackendoff, wrote down rules for it, taken from what is known of how the eye groups things. Their first kind of rule is nearness: what lies close together is one group, and a gap separates. In a tune the gaps are gaps in time. After a long note or a pause the next note comes late, and by this rule a group ends there.',
          'Their second kind is change: where the sound becomes different all at once, a new group begins. The rules were then put to the test. Listeners with and without musical training marked where music fell into groups, in pieces from Bach to Stravinsky and in simple rows of notes made for the test. The result bore the rules out, though some marks pointed to rules that were missing. The untrained did worse with the real pieces, but the two kinds of listeners did not group in radically different ways.',
        ],
        demo: 'long-notes',
        hint: 'With all twelve notes alike, listen for whether the row has groups at all. Then make every fourth note longer, a little at a time, and find where the row falls into fours for you.',
        describes: 'works',
        after: [
          'A sentence of a tune is such a group, a few bars long. The page “Musical sentences” cuts the “Ode to Joy” at nothing but its long notes, and counts four sentences.',
        ],
      },
      {
        title: 'Open and closed',
        text: [
          'Not every ending is as final as every other. The lesson “Key and the resting note” showed that a tune has a home note, on which it comes to rest. A sentence can end there, or it can end on a long note somewhere else. Musicians call the first a *closed* ending and the second an *open* one. They compare an open ending to a comma or a question, and a closed one to a full stop. The ending of a sentence, of either kind, is a *cadence*.',
          'The tune of the “Ode to Joy” is written in G major, so G is its home note. Counted from its notes, its four sentences end on A, G, D and G: open, closed, open, closed.',
        ],
        demo: 'resolve',
        hint: 'This is the demonstration from the lesson “Key and the resting note”. Play the phrase that stops early, and then the one that comes home.',
      },
      {
        title: 'Question and answer',
        guess: {
          prompt:
            'In the “Ode to Joy”, the second sentence begins with the same 12 notes as the first. Where do the two differ?',
          options: [
            'Nowhere: it is a plain repeat',
            'In their last 3 notes: the first ends away from home, the second on the home note',
            'In their rhythm',
          ],
          answer: 1,
        },
        text: [
          'Take a sentence with an open ending, say it again, and this time close it. The two belong together like a question and its answer: the second time you know how it goes, and only the ending is new. Musicians call such a pair a *period*.',
          'The “Ode to Joy” begins with one. Of the 15 notes of its second sentence, the first 12 are those of the first, and the last 3 lead home. Then comes a third sentence that begins differently and ends open, on the lowest note of the tune. The fourth has the very same 15 notes as the second.',
        ],
        after: [
          'A question, its answer, something else, and the answer again: many songs are planned like that. It is the plan of the lesson “Why a piece comes back” in small.',
        ],
      },
      {
        title: 'Two signs that add up',
        guess: {
          prompt:
            'Musicians rated how complete a phrase was: once with only its rhythm, all on one note, and once with only its notes, all made equally long. What did the two ratings have to do with each other?',
          options: [
            'They agreed closely',
            'Nothing: each went its own way, and the two together predicted the rating of the real tune',
            'The rhythm alone decided everything',
          ],
          answer: 1,
        },
        text: [
          'So there are two kinds of signs. One is in time: a long note, a pause. The other is in the notes: coming home, or not. In the experiment of the question the two were pulled apart, and each by itself gave a rating of how complete a phrase was. The two ratings had nothing to do with each other. And the rating of the real tune was predicted accurately by a sum of the two, each with its own weight.',
          'With several voices there is a third place to look, below the tune. Under the two closed endings of the “Ode to Joy” the lowest voice is on G as well, and under the two open ones it is on D. In an experiment with endings from Mozart’s keyboard sonatas, listeners without training went mainly by the top voice, and musicians gave more weight to how the lowest voice moves.',
        ],
      },
    ],
    chain: [
      'The ear cuts a row of notes into groups: a gap in time ends a group, and a sudden change begins a new one.',
      'So a long note or a pause ends a sentence of a tune.',
      'A sentence can end on the home note or away from it: closed or open.',
      'An open sentence and a closed one that begin alike are a question and its answer.',
    ],
    say: {
      prompt:
        'Say in your own words how you can tell where a musical sentence ends, and what makes one ending more final than another.',
      points: [
        'A long note or a pause: the next note comes late, and what came before closes into a group',
        'A change can begin a new group as well',
        'An ending on the home note is closed, and an ending elsewhere is open',
        'Two sentences that begin alike, one open and one closed, are a question and its answer: a period',
      ],
    },
    questions: [
      {
        prompt: 'Which of these is a sign that a sentence of a tune has ended?',
        options: [
          'A note much longer than those before it',
          'A note that is higher than the one before it',
          'The loudest note',
        ],
        answer: 0,
        explain:
          'After a long note the next one comes late. That gap in time closes the group before it.',
        because: [
          '',
          'A tune goes up and down inside a sentence all the time.',
          'Loudness can change in the middle of a sentence as well.',
        ],
      },
      {
        prompt:
          'A tune in G major has a sentence that ends on a long A. What do musicians call this ending?',
        options: [
          'Closed, because the note is long',
          'Open, because A is not the home note',
          'Neither: only the last sentence of a tune has an ending',
        ],
        answer: 1,
        explain:
          'The long note marks that there is an ending, and the note it is on says which kind. A is not the home note of G major, so the ending is open.',
        because: [
          'The length marks the ending. It does not say which kind it is.',
          '',
          'Every sentence ends, and each ending is open or closed.',
        ],
      },
      {
        prompt: 'What is a period, in music?',
        options: [
          'A pause between two sentences',
          'Two sentences that begin alike: the first ends open, the second closed',
          'The last note of a piece',
        ],
        answer: 1,
        explain:
          'A question and its answer. The second sentence begins like the first and ends on the home note.',
        because: [
          'A pause is called a rest.',
          '',
          'The last note of a piece ends its last sentence. A period is two sentences.',
        ],
      },
      {
        prompt:
          'Musicians rated how complete phrases were: from the rhythm alone, and from the notes alone. What came out?',
        options: [
          'Only the notes counted',
          'Only the rhythm counted',
          'Each counted by itself, and for the real tune the two added up',
        ],
        answer: 2,
        inOrder: true,
        explain:
          'Rhythm and notes each gave a rating, the two ratings had nothing to do with each other, and a sum of the two predicted the rating of the whole tune.',
        because: ['The rhythm alone gave a rating too.', 'The notes alone gave a rating too.', ''],
      },
    ],
    limits:
      'The app cuts a tune only at its long notes. That is one sign of an ending among several, and in other tunes it would cut in wrong places. Musicians name an ending by its chords as well (the names to look for are *perfect* and *imperfect cadence*), and the app looks only at the last note of the tune and at the lowest voice under it. In books about form the word “sentence” also names one particular plan of eight bars. Here it only means a phrase. The experiments used music from Bach to Stravinsky, and minuets and sonatas by Mozart: they say little about music that is made in other ways. And which ending is open and which closed was read off the written notes. How final each one is to hear is a question for your own ears.',
    sources: [
      {
        text: 'Krumhansl and Jusczyk (1990), Infants’ perception of phrase structure in music',
        doi: '10.1111/j.1467-9280.1990.tb00070.x',
      },
      {
        text: 'Deliège (1987), Grouping conditions in listening to music: an approach to Lerdahl and Jackendoff’s grouping preference rules',
        doi: '10.2307/40285378',
      },
      {
        text: 'Lerdahl and Jackendoff (1983), A Generative Theory of Tonal Music (the rules of grouping that were tested)',
        doi: '10.7551/mitpress/12513.001.0001',
      },
      {
        text: 'Palmer and Krumhansl (1987), Independent temporal and pitch structures in determination of musical phrases',
        doi: '10.1037/0096-1523.13.1.116',
      },
      {
        text: 'Sears, Caplin and McAdams (2014), Perceiving the classical cadence',
        doi: '10.1525/mp.2014.31.5.397',
      },
    ],
    builds: ['key', 'streams'],
  },
  {
    id: 'returns',
    title: 'Why a piece comes back',
    short: 'Returns',
    gist: 'Music cannot be looked at again. A piece gets its shape from what it lets you hear again: the same, moved, or changed.',
    opening:
      'A painting is all there at once, and your eyes can go back to any corner of it. A piece of music is never all there. At any moment there is one moment of it, and the rest is either gone or still to come. So how can three minutes of sound have a shape at all?',
    steps: [
      {
        title: 'Only what you remember can have a shape',
        guess: {
          prompt:
            'A piece plays for three minutes. Where is its first minute while the third one plays?',
          options: [
            'Still in the air, only quieter',
            'Nowhere but in the memory of whoever listens',
            'In the notes that are playing now',
          ],
          answer: 1,
        },
        text: [
          'Sound does not stay. What was played a minute ago has left the room, and all you have of it is what you kept. So whatever a piece is as a whole, it is that in the memory of a listener. A composer who wants the whole to have a shape has to work with memory.',
          'To *recognise* means to know again. A row of sounds in which nothing ever comes again gives memory nothing to recognise: every moment is new. The simplest thing a piece can do about that is to say something a second time.',
        ],
        after: [
          'At every moment a piece has three ways to go on: the same again, something else, or the same but changed. Musicians call them *repetition*, *contrast* and *variation*, and the plan that a piece makes of them is its *form*.',
        ],
      },
      {
        title: 'Said twice, so that you have it',
        guess: {
          prompt:
            'Listeners heard one-minute pieces cut from modern music that they did not know. Some were as the composer wrote them. In others, bits had been copied so that they came twice. Which were rated as more enjoyable, more interesting and more artistic?',
          options: [
            'The ones as the composer wrote them',
            'The ones with the copied bits',
            'Both alike',
          ],
          answer: 1,
        },
        text: [
          'The opening of “Spring” by Vivaldi does it at once. Its tune has two halves, and each half is played and then played again before anything else happens. Of the 24 notes of the first half, 22 are there again the second time, and of the 24 of the second half all 24.',
          'In speech that would be odd: nobody says every sentence twice. In music it is the most ordinary thing there is. The experiment of the question gives a hint why. The listeners were no experts in that kind of music, and the repeats were cut in afterwards, they were not the composers’ own. Still the versions that repeated were rated higher on all three counts.',
        ],
        after: [
          'The second time, what you hear is no longer new to you, and you can hold it against the first time. A piece can only give you that by saying things again.',
        ],
      },
      {
        title: 'What you know a tune by',
        guess: {
          prompt:
            'Listeners heard a short tune that they did not know, and right after it a second one that began on another note. Which two cases could they hardly tell apart?',
          options: [
            'The same tune moved, and a tune with the same ups and downs but steps of other sizes',
            'The same tune moved, and a tune with other ups and downs',
            'They told all of these apart easily',
          ],
          answer: 0,
        },
        text: [
          'To hear that something comes again, you have to know it again, and it need not be the very same notes. A tune can be moved as a whole, higher or lower, with every step from note to note as large as it was. Or it can keep only its outline: where it goes up and where down, with steps of other sizes. Musicians call that outline the *contour*.',
          'In the experiment of the question, a second tune that began on the same note was known by its exact notes. When it began elsewhere, listeners could hardly tell the true tune, moved, from one that had only its ups and downs. And well-known songs were recognised more often the more of them was kept: least from their chords alone, more from their ups and downs, and most when it was also kept which steps were larger and which smaller.',
        ],
        demo: 'said-again',
        hint: 'The five notes are made up for this lesson. Play each of the four ways of saying them again, and ask yourself after each: was that the tune again?',
        after: ['So a tune can come back in other notes and still be taken for itself.'],
      },
      {
        title: 'The plan of “Spring”',
        text: [
          'Now the whole first movement. After its opening, the second half of the tune comes back four times, each time with all six parts playing. Between its returns something else is heard: birds, streams, thunder and lightning, and birds again, in the order of the poem that was printed with the music in 1725.',
          'Counted from the notes, the returns are not copies. After the birds the tune has the same 24 notes. After the streams every note is 5 keys lower: the tune moved as a whole. After the storm it keeps its rhythm and its ups and downs, but 18 of its notes are 3 keys lower and the other 6 are not, so its steps have other sizes. At the end come 21 of its 24 notes, and then all 24 once more, as at the beginning.',
          'A tune for everybody that keeps coming back like this is a *ritornello*, Italian for “little return”. The stretches between its returns are the *episodes*.',
        ],
        describes: 'works',
        after: [
          'On the page “What comes back” you can hear all of this and see the movement on one line. Then the line is put away, and you press a button whenever the tune is back.',
        ],
      },
      {
        title: 'The same plan in other clothes',
        text: [
          'Once you listen for what comes back, you meet the same few plans in many places. A song with a *chorus* is one: the chorus returns with the same words and the same tune, and the *verses* between it bring new words. A *rondo* is a piece in which one tune keeps returning between others, as the ritornello does. In a *theme and variations* the tune comes back every time, and every time changed.',
          'They differ in what returns, how often, and how much it has changed. The question to ask of any piece is the same: have I heard this before, and what is different now?',
        ],
      },
    ],
    chain: [
      'Sound does not stay, so the whole of a piece exists only in memory.',
      'Memory can only recognise what comes again, so a piece gets a shape by saying things again.',
      'A tune is known again by its exact notes, and also when it is moved as a whole or keeps only its ups and downs.',
      'So a piece can come back to its tune in other notes: “Spring” returns to its tune four times, the same, moved and changed.',
    ],
    say: {
      prompt:
        'Say in your own words why a piece of music says things again, and what can change in a tune that comes back.',
      points: [
        'Music passes and cannot be looked at again: the whole exists in memory',
        'Saying something again gives memory something to recognise',
        'A tune can come back the same, moved as a whole, or with only its rhythm and its ups and downs',
        'In “Spring” the tune that returns is the ritornello, and what lies between are the episodes',
      ],
    },
    questions: [
      {
        prompt: 'What is the contour of a tune?',
        options: [
          'How loud it is from note to note',
          'Where it goes up and where it goes down, whatever the size of the steps',
          'The exact notes it is made of',
        ],
        answer: 1,
        explain:
          'The contour is the row of ups and downs. Two tunes can share it and still have steps of other sizes.',
        because: [
          'Loudness is another thing: a tune can be played loud or soft and keeps its outline.',
          '',
          'The exact notes are more than the contour. Move the tune, and all its notes are others while its contour is what it was.',
        ],
      },
      {
        prompt:
          'In the first movement of “Spring”, after the streams, every note of the tune is 5 keys lower than at the beginning. What has happened to the steps from one note to the next?',
        options: [
          'They are all as large as they were',
          'They are all 5 keys larger',
          'Some are larger and some are smaller',
        ],
        answer: 0,
        explain:
          'If every note moves by the same amount, the distance between any two of them stays what it was. The tune has been moved as a whole.',
        because: [
          '',
          'The notes are lower, and the steps are not larger for that: both ends of every step moved by the same 5 keys.',
          'That is what happens after the storm, where the notes are not all moved by the same amount.',
        ],
      },
      {
        prompt:
          'Bits of unfamiliar modern music were copied so that they came twice. How did listeners who were no experts rate these versions, compared with what the composers wrote?',
        options: [
          'Lower',
          'The same',
          'Higher: more enjoyable, more interesting and more artistic',
        ],
        answer: 2,
        inOrder: true,
        explain: 'The versions with the repeats were rated higher on all three counts.',
        because: [
          'It was the other way round.',
          'There was a difference, and it was in favour of the versions that repeated.',
          '',
        ],
      },
      {
        prompt:
          'A song has verses and a chorus. Which of them does what the ritornello does in “Spring”?',
        options: ['The verses', 'The chorus', 'Neither of them'],
        answer: 1,
        explain:
          'The chorus is what returns, and the verses between it bring something new, as the episodes do.',
        because: [
          'The verses are what is new between the returns: they are like the episodes.',
          '',
          'The plan is the same in both: something that returns, in turns with something new.',
        ],
      },
    ],
    limits:
      'The two experiments are small, and each used one kind of music: short made-up tunes and folk songs in one, a minute each from two modern composers in the other. They say what those listeners did with that music, not what every listener does with every piece. And the counts for “Spring” are counts of written notes: they say what is on the page, and nothing about what a return is like to hear.',
    sources: [
      {
        text: 'Dowling and Fujitani (1971), Contour, interval, and pitch recognition in memory for melodies',
        doi: '10.1121/1.1912382',
      },
      {
        text: 'Margulis (2013), Aesthetic responses to repetition in unfamiliar music',
        doi: '10.2190/em.31.1.c',
      },
      {
        text: 'Everett (1996), Vivaldi: The Four Seasons and other concertos, Op. 8 (on the concertos and the poems printed with them)',
        url: 'https://openalex.org/W657162284',
      },
    ],
    builds: ['streams', 'transpose'],
  },
];
