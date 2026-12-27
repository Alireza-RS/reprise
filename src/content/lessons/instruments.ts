import type { Lesson } from './types';

// What makes the sound: strings, the voice, and the colour of a tone.

export const INSTRUMENT_LESSONS: Lesson[] = [
  {
    id: 'voice',
    title: 'How the voice makes pitch',
    short: 'Voice',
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
    id: 'steady',
    title: 'Why a held note wanders',
    short: 'Steady',
    gist: 'Breath pushes the pitch about, and the ear pulls it back, always a moment late.',
    opening:
      'Press a key and the note stays where it is. Hold the same note with your voice and look at your line: it trembles, it leans, and towards the end it often sinks. You wanted none of that. So who did it?',
    steps: [
      {
        title: 'Breath has a strength, and a glass of water can measure it',
        text: [
          'Breath is what drives the voice, so begin there. How hard it pushes can be measured in a kitchen. Put a straw into a glass of water and blow. Nothing comes out until your breath is as strong as the water that stands above the end of the straw. Then there are bubbles. The deeper the straw, the harder you have to blow, so the depth *is* the measure: a push of so many centimetres of water.',
          'A push of 10 centimetres makes a strong voice, about 80 decibels a forearm’s length from the mouth. For speaking softly it takes less, and for calling out it takes more.',
        ],
      },
      {
        title: 'Push harder, and the note climbs',
        guess: {
          prompt:
            'You hold a note and, without meaning to, your breath pushes a little harder for a moment. What does the pitch do?',
          options: [
            'It climbs',
            'It sinks',
            'It stays, and the note only gets louder',
            'It stops for a moment',
          ],
          answer: 0,
        },
        text: [
          'It gets louder, and it climbs as well. With more push the two folds swing further apart, and a fold that swings further is stretched more with every swing. You know what stretching does: it tightens them, and tighter means faster.',
          'How much has been worked out and measured. In the lower part of the voice it is 2 to 6 vibrations a second for every centimetre of water. Take 4. At the C below middle C, which is about 131 vibrations a second, that is 52 cents: half of the way to the next key, from a push that you hardly notice.',
        ],
        demo: 'breath-push',
        hint: 'Sound the note and move the straw. The folds are left as they are, and only the breath changes.',
        after: [
          'So an even note is even air, to begin with. That is also why people drift upwards when they sing louder. Those who have practised let the folds go a little at the same moment, and make up for it.',
          'The same thing can help you. If the air goes on evenly and only the folds are stretched, one note turns into the next without a gap. Singers call that *legato*.',
        ],
      },
      {
        title: 'Why it sinks at the end',
        text: [
          'Breathe in deeply and then just let go. The air rushes out by itself: a filled chest is stretched like a balloon, and wants to go back. So at the beginning of a long note you get the push for free, and even more of it than you need.',
          'With every second there is less. Once the chest is back at rest, muscles have to do all of the pushing. If they come in too late, the push drops and the note sinks with it. If they press, to save the last second, it climbs.',
          'You will hear that one should sing from the diaphragm. The diaphragm is the muscle that draws the air *in*. Two researchers measured how six trained baritones moved while they sang. The ribs made the push and steered it, the belly held everything in a good position, and the diaphragm refilled the lungs. What the singers said about their own breathing had little to do with what they did. So trust what you hear and what the line shows, more than pictures of what goes on inside.',
        ],
      },
      {
        title: 'The ear pulls it back, a moment late',
        guess: {
          prompt:
            'Somebody holds an “ah” and hears their own voice through headphones. Secretly a machine lowers what they hear. They have been asked to ignore everything. What does their voice do?',
          options: ['It goes up', 'It goes down as well', 'Nothing', 'It gets louder'],
          answer: 0,
        },
        text: [
          'It goes up. When this was first tried, 96 in 100 people did that, although they were trying not to. The ear compares the note with the one that is meant, and the voice is moved against the difference. Nobody decides to do it.',
          'But it takes time: 104 to 223 thousandths of a second before the voice begins to move. By then the note is somewhere else already. So a sung note is never quite still. It is pushed about and fetched back, all the time.',
        ],
        demo: 'ear-loop',
        hint: 'Here a note is held by a very simple machine: small pushes by chance, and an ear that answers a fifth of a second late. Take the ear away. Then let it correct too hard.',
        after: [
          'Without the ear, the note drifts off and nothing brings it back. With it, it stays close. But when each correction is too strong, it shoots past, has to be corrected the other way, and the note begins to swing. That is why trying harder does not calm a shaky note. Listen, and let it settle.',
        ],
      },
      {
        title: 'Often the ear knows, and the throat does not yet',
        text: [
          'Of somebody who misses notes people say that they have no ear. Two researchers tested it. The same people had to match a note once with the voice, and once with a slider that moved a tone up and down. With the slider they came closer, people with musical training and people without. So they could hear what was right. What was missing, most of all, was the way from hearing to the throat.',
          'That way is a skill, like finding a key without looking, and it is learned the same way: hear a note, sing it, compare. People without training also came closer when the note they had to match was their own voice, and not a voice made by a machine. To find somebody else’s note is an extra step: you have to hear past the colour of the sound. So listen for how high the app’s note is, and not for what it sounds like.',
        ],
      },
      {
        title: 'Slowly there is time for all of it',
        text: [
          'In a song every note has to be found, corrected and left again. At a slow speed there is time for that. Sixty-two people who sing only now and then were recorded with a song that everybody knows. They sang it faster than professional singers do, and with more notes missed. Then fifteen of them sang it slowly. Most of these were now as exact as the professionals. Two were not.',
          'That is why the app offers you a part of a song slowly, and faster only once it sits.',
        ],
      },
    ],
    chain: [
      'Breath drives the folds. A harder push makes them swing further, and that stretches them.',
      'So the pitch follows the push: up when you press, down when the air runs out.',
      'The ear notices, and the voice is moved back, about a fifth of a second late.',
      'A held note is therefore always a little on the move. Even air keeps the pushes small, and gentle corrections keep it from swinging.',
      'At a slow speed there is time for all of that.',
    ],
    say: {
      prompt: 'Why does a long note sink towards its end, and why does pressing not mend it?',
      points: [
        'A full chest pushes by itself, and that push gets less as it empties',
        'With less push the folds swing less far and are stretched less, so they vibrate more slowly',
        'Pressing makes the push larger than it was, and the note goes too high instead',
        'What helps is even air from the beginning, and stopping while some is left',
      ],
    },
    questions: [
      {
        prompt:
          'Somebody sings a phrase louder than the last time, and it comes out sharp. Why, most likely?',
        options: [
          'They have stopped listening',
          'More push stretches the folds further with every swing, and they vibrate faster',
          'Loud notes only sound higher',
          'Their mouth is open wider',
        ],
        answer: 1,
        explain:
          'It is 2 to 6 vibrations a second for each centimetre of water, unless the folds are let go a little at the same time.',
        because: [
          'They may listen well. The ear answers late, and the push is there at once.',
          '',
          'The line on the screen climbs as well, and a screen does not hear loudness.',
          'That changes the vowel, and leaves the note alone.',
        ],
      },
      {
        prompt: 'Your long notes sink at the end. What should you try first?',
        options: [
          'Press harder for the last second',
          'Begin softer, let the air go evenly, and stop while some is left',
          'Open the mouth wider',
          'Look at the line and pull it up',
        ],
        answer: 1,
        explain: 'It sinks because the push gives out. Spend less at the beginning, and it lasts.',
        because: [
          'Then the note climbs instead: one miss is traded for another.',
          '',
          'The mouth shapes the vowel. The pitch comes from the folds and the breath.',
          'You would always be a moment late, and there would still be no air.',
        ],
      },
      {
        prompt:
          'A held note swings slowly to both sides of where it should be, wider and wider. What is most likely going on?',
        options: [
          'Every correction is too strong, and shoots past',
          'The ear has been switched off',
          'The air has run out',
          'The note is too low for this voice',
        ],
        answer: 0,
        explain:
          'The ear answers a moment late. A strong correction is still going on when the note is back already, so it goes past it and the next one starts from the other side.',
        because: [
          '',
          'Then nothing would bring it back at all, and it would drift off to one side.',
          'Then it would sink, and not come back.',
          'That makes a note breathy or makes it stop. It does not make it swing.',
        ],
      },
      {
        prompt:
          'Somebody cannot match a note with the voice, and finds it at once with a slider. What does that tell you?',
        options: [
          'They have no ear for pitch',
          'They hear it well. What needs practice is the way from the ear to the voice',
          'The slider told them the answer',
          'They should sing louder',
        ],
        answer: 1,
        explain:
          'Both tasks need the same ear. Only one of them needs the voice, and that is the one that went wrong.',
        because: [
          'Without one they would miss it with the slider too.',
          '',
          'It had no numbers on it that would help. They had to listen until the two tones agreed.',
          'That changes the push, and with it the pitch, but not how well they aim.',
        ],
      },
    ],
    limits:
      'The machine in the demonstration is a sketch. Its delay lies within what was measured. The strength of its pushes and corrections is made up. And seeing your pitch is no cure by itself: in the experiment with the slider, neither a picture of it nor singing it again and again made people more exact on the same day. That is why the app hides the line in some exercises, and why it spreads them over weeks. Whether that works for you, your own record will show.',
    sources: [
      {
        text: 'Titze (1989), On the relation between subglottal pressure and fundamental frequency in phonation',
        doi: '10.1121/1.397562',
      },
      {
        text: 'Björklund and Sundberg (2016), Relationship between subglottal pressure and sound pressure level in untrained voices',
        doi: '10.1016/j.jvoice.2015.03.006',
      },
      {
        text: 'Holmberg, Hillman and Perkell (1988), Glottal airflow and transglottal air pressure measurements for male and female speakers in soft, normal, and loud voice',
        doi: '10.1121/1.396829',
      },
      {
        text: 'Watson and Hixon (1985), Respiratory kinematics in classical (opera) singers',
        doi: '10.1044/jshr.2801.104',
      },
      {
        text: 'Burnett, Senner and Larson (1997), Voice F0 responses to pitch-shifted auditory feedback: a preliminary study',
        doi: '10.1016/S0892-1997(97)80079-3',
      },
      {
        text: 'Hutchins and Peretz (2012), A frog in your throat or in your ear? Searching for the causes of poor singing',
        doi: '10.1037/a0025064',
      },
      {
        text: 'Dalla Bella, Giguère and Peretz (2007), Singing proficiency in the general population',
        doi: '10.1121/1.2427111',
      },
    ],
    builds: ['voice', 'cents'],
  },
  {
    id: 'sung-start',
    title: 'When a sung note begins',
    short: 'Sung',
    gist: 'Listeners hear a syllable happen at its vowel. The consonants come before the beat.',
    opening:
      'Play a key exactly with the click, and it is on the beat. Now sing “star” exactly with the click. Which part of it was exact: the s, the t or the a?',
    steps: [
      {
        title: 'A key has a moment, and a syllable has a length',
        text: [
          'A struck string is at its loudest almost at once and dies away from there. So there is one moment that everybody means when they say that the note was played.',
          'A syllable is built up. In “star” the s hisses, then the tongue shuts the mouth for the t, then a puff of air gets out, and only now do the folds begin to swing, so that there is a pitch at all. In the “star” that you will hear in the next step, this takes 200 thousandths of a second. At 120 beats a minute that is 40 percent of a beat.',
        ],
      },
      {
        title: 'The vowel is what people hear on the beat',
        guess: {
          prompt:
            'Somebody says “star, star, star” with a steady beat, and you tap along. Where will your taps fall?',
          options: [
            'At the beginning of the s',
            'Close to where the a begins',
            'At the end of the word',
            'Anywhere in it',
          ],
          answer: 1,
        },
        text: [
          'Close to the a. In the 1970s three researchers noticed something odd. When the beginnings of spoken words are spaced exactly evenly, they do not sound even. For that, a word with a long beginning has to start earlier. So each word has a moment at which it is felt to happen, and this moment is not where its sound begins. They called it the perceptual centre. It lies near the beginning of the vowel.',
        ],
        demo: 'vowel-beat',
        hint: 'Take “star” and put its beginning on the click. Then its pitch. Which of the two is together? Then do the same with “ah”.',
        after: [
          'With its beginning on the click, the singer sounds late, although they began on time to the thousandth. With its pitch on the click they sound exact, although they began early.',
        ],
      },
      {
        title: 'So the consonants go before the beat',
        text: [
          'Musicians agree on this, and it has been measured. Somebody took recordings of well-known singers with piano, and compared the moment of each piano note with the voice. Most often the note in the piano came together with the beginning of the singer’s vowel.',
          'So the time for a consonant is taken from what comes before the beat, and never from the note itself. For “ah” you begin on the click, for “me” a little before it, and for “street” a good deal before it.',
        ],
      },
      {
        title: 'And the breath before that',
        text: [
          'Breathing in takes time as well. Whoever breathes in when it is their turn is late already. So let the breath have a place of its own in the bar: in on the beat before, and sing on the next one.',
          'Then the air is waiting when the folds come together, and the note begins cleanly. Air that comes too early makes an h in front of it. Folds that are pressed shut first make a small crack. If you hear a crack, begin softer.',
        ],
      },
      {
        title: 'What the app listens for',
        text: [
          'It looks for the moment from which on there is a pitch, that is, from which on the folds swing evenly. The hiss of an s and the puff of a t have none, so they are not mistaken for the beginning. The delay of your microphone is taken off, once you have measured it.',
          'What it tells you is how far your vowels were from the beats, and not how far your words were.',
        ],
      },
      {
        title: 'Then you may be late on purpose',
        text: [
          'In the same recordings some notes came clearly before the piano, or clearly after it, and most of all in the slow songs. That was probably meant. It is one of the ways in which a singer makes a line sound like somebody talking to you.',
          'But being late says something only against a beat that you and the listener both feel. So first learn to land on it. Then leave it when you want to.',
        ],
      },
    ],
    chain: [
      'A struck key has one moment. A syllable takes time to build up.',
      'Listeners feel it happen near the beginning of its vowel.',
      'So the vowel belongs on the beat, and the consonants before it.',
      'The breath comes earlier still, on the beat before.',
      'Whoever can land on the beat can also leave it on purpose.',
    ],
    say: {
      prompt:
        'A friend begins every word exactly with the click, and still sounds late. What do you tell them?',
      points: [
        'They put the beginning of the consonant on the click',
        'People hear a syllable happen at its vowel, and that comes later',
        'The longer the consonants, the earlier the word has to begin',
        'It also takes a breath in time: in on the beat before',
      ],
    },
    questions: [
      {
        prompt: 'Four words are all to be heard exactly on the beat. Which has to begin earliest?',
        options: ['“ah”', '“me”', '“street”', '“low”'],
        answer: 2,
        explain:
          'Three consonants stand before its vowel, and all of them have to be over by then.',
        because: [
          'It begins with its vowel, so it begins on the beat.',
          'It has one short consonant.',
          '',
          'It has one consonant, and one that you can already hear the pitch in.',
        ],
      },
      {
        prompt:
          'In recordings of singers with piano, what do the notes of the piano mostly go with?',
        options: [
          'The beginning of each word',
          'The beginning of each vowel',
          'The singer’s breath',
          'The loudest moment of each word',
        ],
        answer: 1,
        explain:
          'That was measured on recordings of well-known singers. It is what musicians say they do.',
        because: [
          'Then every word with many consonants would sound late.',
          '',
          'It comes about a beat earlier.',
          'A note often swells after it has begun. Waiting for that would be late.',
        ],
      },
      {
        prompt: 'The app hears you sing “sah” and says: right on the beat. What was on the beat?',
        options: [
          'The beginning of the s',
          'The middle of the s',
          'The beginning of the “ah”',
          'The end of the note',
        ],
        answer: 2,
        explain: 'It looks for the moment at which a pitch begins, and an s has none.',
        because: [
          'A hiss has no pitch, so the app passes over it. So do your listeners.',
          'A hiss has no pitch, so the app passes over it.',
          '',
          'How long you hold it is another question.',
        ],
      },
      {
        prompt: 'After every rest you come in a little late. What should you try first?',
        options: [
          'Singing louder',
          'Breathing in on the beat before',
          'Leaving out the consonants',
          'Beginning on the click with the consonant',
        ],
        answer: 1,
        explain: 'Then the air is there when it is your turn, and the note can begin at once.',
        because: [
          'It does not begin any earlier for that.',
          '',
          'That would hide it, and the words would be gone.',
          'That is one more reason to be late: the vowel comes after it.',
        ],
      },
    ],
    limits:
      '“At the beginning of the vowel” is a good rule and not an exact law. The moment at which a syllable is felt to happen moves a little with the length of its consonants and of its vowel. The app keeps to the rule.',
    sources: [
      {
        text: 'Morton, Marcus and Frankish (1976), Perceptual centers (P-centers)',
        doi: '10.1037/0033-295X.83.5.405',
      },
      {
        text: 'Marcus (1981), Acoustic determinants of perceptual center (P-center) location',
        doi: '10.3758/BF03214280',
      },
      {
        text: 'Sundberg and Bauer-Huppmann (2007), When does a sung tone start?',
        doi: '10.1016/j.jvoice.2006.01.003',
      },
    ],
    builds: ['voice', 'beat', 'latency'],
  },
  {
    id: 'one-breath',
    title: 'Where a line breathes',
    short: 'Breath',
    gist: 'A breath says that a thought is over. Its time comes out of the note before.',
    opening:
      'Say aloud: “I walked the long way home tonight.” Now say it again, and breathe in after “long”. Not one word has changed. Why does the second one sound as if something had startled you?',
    steps: [
      {
        title: 'The body knows how long a sentence will be',
        guess: {
          prompt:
            'Somebody is about to say a long sentence. How do they breathe in before it, compared with a short one?',
          options: [
            'Deeper',
            'Just as deep',
            'Less deep, because there is no time',
            'That is different every time, without any rule',
          ],
          answer: 0,
        },
        text: [
          'Deeper. In one study six young women talked freely, each of them on several days, and every breath was measured. Before a longer stretch of talk all six took in more air. So the plan for a sentence is there before its first word is out.',
          'The place was no accident either. Most of their breaths came at the border between two clauses, where in writing there is often a comma.',
        ],
      },
      {
        title: 'So a breath tells the listener that a thought is over',
        text: [
          'Whoever listens has heard this all their life. A breath is a short silence. At the border of a thought it works like a comma. In the middle of a thought it says that something went wrong: you forgot, you were startled, or you ran out of air.',
          'A song tempts you to do it wrong, because notes are slower than talk. The line that you say in about two seconds takes six to sing. The listener still hears one sentence. So the words decide where you breathe, and not the notes. Sing on to the end of the thought.',
        ],
      },
      {
        title: 'A breath takes time, and some note has to pay for it',
        text: [
          'When singers were measured, breathing in took them 0.7 seconds. That is quick already: at rest people take longer over it.',
          'Now take a song at 72 beats a minute, with a rest of half a beat between two of its lines. That rest lasts 0.42 seconds, and the breath needs 0.7. So 0.28 seconds are missing, and they have to come from somewhere.',
        ],
        demo: 'breath-room',
        hint: 'Three places for the same breath. The hill shows when the tune sounds, and the mark shows where it breathes. Listen for the word after it: is it with the band?',
        after: [
          'Taken out of the next word, everybody hears it: the band is on the beat, and you are not. Taken out of the long note, nobody does. That note has been heard already, and only its end is missing. So let it go early, by as much as the breath needs, and the new line begins in time.',
        ],
      },
      {
        title: 'Where the air goes',
        guess: {
          prompt:
            'Trained singers and people who had never learned it sang the same song. Who let more air through in every second of singing?',
          options: ['Those who had never learned it', 'The trained singers', 'Both the same'],
          answer: 0,
        },
        text: [
          'Those who had never learned it, and by a good deal: 114 thousandths of a litre a second. The two men among the trained singers let through 52. With less than half of the air, the same breath lasts more than twice as long.',
          'A tone is made by two folds that open and shut. Where they do not quite shut, some of the air slips past and makes no tone. You hear it as a hiss, like an h inside the vowel. So when a line is too long for you, the lungs need not be too small. Perhaps the air is lost on the way.',
          'You can try it with a clock. Hold “hah” with as much h in it as you can, and then a clear “ah”, as loud as the first. Do not force it. If it feels tight, stop.',
        ],
      },
      {
        title: 'Say it first, and then sing it',
        text: [
          'That is why the first way to practise a line is to say it. Say it to somebody, as if it had happened to you. You will not breathe in the middle of it, and you will lean on the words that matter. Then sing it the same way.',
          'Once that is easy, try it across a comma. Some singers go on where everybody expects a breath, so that two lines become one sentence, and they breathe a little later. It takes a deeper breath before it, as in talk, and a tone that wastes little of it.',
        ],
      },
      {
        title: 'What the app can hear of it',
        text: [
          'It cannot hear the breath itself. It hears when your voice is silent. A consonant shuts the mouth for less than a quarter of a second or so. A longer silence inside a line is therefore taken for a breath. The app shows you where it was, and how many seconds you sang without one.',
        ],
      },
    ],
    chain: [
      'People breathe where a thought ends, and deeper before a long one.',
      'So a breath tells the listener that a thought is over.',
      'Breathing in takes time, and some note has to pay for it.',
      'Paid by the end of the long note, nobody misses it. Paid by the next word, that word comes late.',
      'A clear tone wastes less air, so the thought can be sung to its end.',
    ],
    say: {
      prompt:
        'A friend runs out of air in the middle of every line, and begins the next one late. What do you tell them?',
      points: [
        'Say the line first and find where the thought ends: there the breath belongs',
        'Breathe in before the line, and deeper for a long one',
        'Let go of the last note early, so that the breath takes no time from the next word',
        'Air that hisses makes no tone, so a clear tone makes the breath last longer',
      ],
    },
    questions: [
      {
        prompt:
          'Where would you breathe in “When the rain had stopped we walked home along the river”?',
        options: [
          'After “the rain”',
          'After “stopped”',
          'After “along”',
          'Wherever the air runs out',
        ],
        answer: 1,
        explain: 'There one thought ends and the next begins.',
        because: [
          'Then nobody knows yet what the rain did.',
          '',
          '“along” leans on “the river”. There is no border between the two.',
          'Then your lungs decide what the sentence means.',
        ],
      },
      {
        prompt:
          'At 60 beats a minute there is a rest of half a beat between two lines, and the breath takes 0.7 seconds. How much of the note before it has to go?',
        options: ['None of it', '0.2 seconds', '0.5 seconds', '0.7 seconds'],
        answer: 1,
        explain:
          'A beat lasts one second there, so the rest gives you 0.5. Taken from 0.7 it leaves 0.2.',
        because: [
          'The rest gives you 0.5 seconds, and the breath needs more than that.',
          '',
          'That much the rest gives you already.',
          'A part of the breath fits into the rest.',
        ],
      },
      {
        prompt:
          'You have no air left two words before the end of a line. What do you look at first?',
        options: [
          'Whether you can press harder at the end',
          'Whether air hisses past in your tone',
          'Whether there is room for a breath inside the last word',
          'Whether the band can play softer',
        ],
        answer: 1,
        explain:
          'That air is spent and makes no tone. What you save there carries the last two words.',
        because: [
          'With no air left there is nothing to press with.',
          '',
          'Then the word is torn in two, and the thought with it.',
          'You would hear yourself better. It would not give you any air.',
        ],
      },
      {
        prompt:
          'Why does a breath in the middle of a thought sound wrong, although the words are the same?',
        options: [
          'It takes longer than a breath at the end',
          'It is louder than other breaths',
          'The silence says that the thought is over, and it is not',
          'The word after it comes out of tune',
        ],
        answer: 2,
        explain:
          'In talk people mostly breathe at the borders of their thoughts, and that is what listeners are used to.',
        because: [
          'It takes about as long as any other.',
          'It may be just as quiet. It is the place that you notice.',
          '',
          'It can be right on its note, and the line is broken all the same.',
        ],
      },
    ],
    limits:
      'The study of talk had six people in it, all of them young women. The one of singing had eleven: seven singers of classical music, and four men who had never learned it. So take its numbers for a size and not for yours. How much air a line needs depends on the voice, on the notes and on how loud it is. And the app hears silence, not breath: if you only stop for a moment, that looks the same to it.',
    sources: [
      {
        text: 'Winkworth, Davis, Adams and Ellis (1995), Breathing patterns during spontaneous speech',
        doi: '10.1044/jshr.3801.124',
      },
      {
        text: 'Salomoni, van den Hoorn and Hodges (2016), Breathing and singing: objective characterization of breathing patterns in classical singers',
        doi: '10.1371/journal.pone.0155084',
      },
    ],
    builds: ['voice', 'steady', 'beat'],
  },
  {
    id: 'late',
    title: 'Late on purpose',
    short: 'Late',
    gist: 'The band keeps the beat, so a singer may leave it, and is back where the line ends.',
    opening:
      'On many old records the singer comes in after the beat, line after line. Do the same in the exercise “On the beat”, and the app tells you that you are late. Why is the one a mistake, and the other one beautiful?',
    steps: [
      {
        title: 'Nobody is late alone',
        text: [
          'Late is a distance, and a distance has two ends. If the whole band waited for the singer, nobody would be late. The music would have become slower, and that would be all.',
          'So it takes two who keep time differently. The bass and the drums go on evenly, as if nobody were singing. They show where the beat is, so the voice does not have to. That is what sets the voice free.',
        ],
      },
      {
        title: 'It is called stolen time, and it is old',
        text: [
          'In 1723 an Italian singer and teacher wrote down what a good voice should be able to do. In the English translation of that time, one thing on the list is “stealing the Time exactly on the true Motion of the Bass”.',
          'Look at the two halves of it. The bass keeps its true motion. And the time is stolen: one note takes it from another. Whoever takes longer here has to be quicker there, or the two will not meet again. In Italian stolen time is *tempo rubato*.',
        ],
      },
      {
        title: 'Late at the beginning, together at the end',
        guess: {
          prompt:
            'Somebody took five recordings of slow jazz songs by masters, and measured the soloist against the beat of the band. How did a phrase usually go?',
          options: [
            'It began in time and got slower and slower',
            'It began late and sped up',
            'Every note was late by the same amount',
            'It was ahead from beginning to end',
          ],
          answer: 1,
        },
        text: [
          'It began late, and then it sped up. The two tended to meet again where the phrase came to rest. There the harmony arrives, and there a listener finds out that the soloist had known all along where the beat was.',
          'It was not bent without any limit either. The small groups of notes that a tune is made of were changed only so far that one still knew them by their rhythm.',
        ],
        demo: 'free-line',
        hint: 'The band plays the same four times. Only the tune moves. The threads lead from where each word is written to where it comes. Three of the four are late. Which of these sounds meant?',
        after: [
          'Look at the threads. In “Late, and back” they get shorter from word to word, until there is none. In “Slower and slower” they get longer. Both singers are late. But one of them is coming back, and the other one is losing the band.',
        ],
      },
      {
        title: 'On the way there are places where they meet as well',
        text: [
          'Two other researchers measured soloists against the cymbal of the drummer. In slow pieces the soloists mostly came after the cymbal on the beat. On the short notes between the beats they were together with it.',
          'So somebody who plays behind the beat is not away from it all the time. They lean back on the beat, and touch the band in between.',
        ],
      },
      {
        title: 'What it takes',
        text: [
          'First the line has to sit on the beat, or you do not know what you are leaving. Then you have to keep the pace with nobody to help you. While you are away from the beat, it goes on only inside you. That is why the band and being alone both come before this in the list.',
          'Then let the beat go by before you begin. Say the small words closer together: in talk “to” and “the” are short anyway. And keep the word that the line leads to in its place.',
          'Where to wait, the words will tell you. Wait where you would wait if you told it to somebody. The same delay in every line soon sounds like a habit.',
        ],
      },
      {
        title: 'What the app looks at',
        text: [
          'In the exercise “Early or late” it does not count how far you stray. It asks two things. Did you leave the beat at all? And were you with the band again on the word that the line leads to? For that it takes the last long one. To be early is as good as to be late.',
        ],
      },
    ],
    chain: [
      'Late is a distance between two who keep time differently.',
      'The band shows the beat, so the voice does not have to.',
      'What the voice takes on one word, it gives back on others.',
      'They meet again where the line comes to rest, and so one hears that it was meant.',
    ],
    say: {
      prompt:
        'Two people sing the same line with a band, and both begin late. One sounds free, and the other one lost. What is the difference?',
      points: [
        'The free one says the small words closer together, and is with the band again where the line ends',
        'The lost one is later with every word: they have become slower, and the band has not',
        'It only works because the band goes on evenly',
        'To come back, one has to know all the time where the beat is',
      ],
    },
    questions: [
      {
        prompt:
          'A singer slows down, and the whole band slows down with them. Is the singer behind the beat?',
        options: [
          'Yes, because every note comes later than before',
          'No, the beat itself has become slower',
          'Yes, but only at the end',
          'That depends on how loud the band is',
        ],
        answer: 1,
        explain: 'Behind the beat is a distance between two. If both wait, there is none.',
        because: [
          'Later than before, yes. But not later than the band.',
          '',
          'At the end they are still together.',
          'It is easier to hear the beat of a loud band. The beat stays where it is.',
        ],
      },
      {
        prompt: 'The first word of a line comes 0.4 seconds late. What makes that sound meant?',
        options: [
          'The band waits for it',
          'All the other words are later still',
          'The word that the line leads to is with the band',
          'The first word is the loudest',
        ],
        answer: 2,
        explain:
          'Then the time has been given back, and one hears that you knew where the beat was.',
        because: [
          'Then nobody is late, and there is nothing to hear.',
          'Then you are losing the band.',
          '',
          'That draws the ear to it, and says nothing about the time.',
        ],
      },
      {
        prompt:
          'You come later with every word, and at the end by a whole beat. What has happened?',
        options: [
          'You have become slower than the band',
          'You have taken great liberties',
          'The band has become faster',
          'You have begun too early',
        ],
        answer: 0,
        explain: 'Whoever takes liberties gives the time back. Here nothing was given back.',
        because: [
          '',
          'You took the time, but you never gave it back.',
          'In these exercises it plays as evenly as a clock.',
          'Then the first words would be early, and not the last ones late.',
        ],
      },
      {
        prompt: 'Why do you sing a line alone before you are asked to be late with it?',
        options: [
          'Because the voice has to be warm first',
          'Because the microphone hears you better alone',
          'Because everybody sings more in tune alone',
          'Because whoever leaves the beat has to keep it in mind without help',
        ],
        answer: 3,
        explain: 'If the pace is only in the band, you do not find back to it.',
        because: [
          'That is good for the voice, and has nothing to do with being late.',
          'With headphones on it hears you as well beside the band.',
          'Many find it easier with somebody who plays.',
          '',
        ],
      },
    ],
    limits:
      'Five recordings are few, and all of them were slow. Others do it differently: some run ahead and then wait, and some hang back only in the middle. In the exercise you can hear these two as well, and each of them counts. How much is too much, no measurement can tell you. That is for your ears.',
    sources: [
      {
        text: 'Ashley (2002), Do[n’t] change a hair for me: the art of jazz rubato',
        doi: '10.1525/mp.2002.19.3.311',
      },
      {
        text: 'Friberg and Sundström (2002), Swing ratios and ensemble timing in jazz performance: evidence for a common rhythmic pattern',
        doi: '10.1525/mp.2002.19.3.333',
      },
      {
        text: 'Tosi (1723), Opinioni de’ cantori antichi e moderni, chapter 8. In English by Galliard as Observations on the Florid Song',
      },
    ],
    builds: ['beat', 'sung-start', 'one-breath'],
  },
  {
    id: 'between-keys',
    title: 'The notes between the keys',
    short: 'Between the keys',
    gist: 'A voice has no keys. Its notes are the heights it keeps coming back to, and some of them lie where a piano has nothing.',
    opening:
      'Count up from a home note. A piano offers you two thirds, one at 300 cents and one at 400. Somebody measured that step in fifteen pieces by a master of Persian singing, and on average it was 347. Was he out of tune?',
    steps: [
      {
        title: 'Twelve keys are a bargain',
        text: [
          'A piano has to decide. Each of its strings is tuned once, and from then on it plays this height and no other. So the octave was cut into twelve equal steps of 100 cents. There are good reasons for twelve, and a lesson of its own on them. But nothing in the air asks for it.',
          'It is a good bargain. With equal steps a tune can begin on any key and stays the same tune. The price is everything that lies between. A piano is a staircase: you can stand on one step or on the next one, and nowhere else.',
        ],
      },
      {
        title: 'A voice is a ramp',
        guess: {
          prompt:
            'A voice can stop at any height at all. How could you find out which notes a singer uses?',
          options: [
            'Write down the nearest key of a piano for every moment',
            'Look for the heights at which the voice stays, and to which it comes back',
            'Take the highest and the lowest, and cut the distance into equal parts',
            'There is no way: without keys there are no notes',
          ],
          answer: 1,
        },
        text: [
          'The folds in your throat can be stretched by any amount. There is no staircase in there, only a ramp. And yet singers do not wander up and down on it. They slide, arrive, stay, and later they come back to the same spot.',
          'So count. Let sand fall for as long as the voice sounds, always at the height where it is. Where it only passes through, hardly any sand comes down. Where it stays, and comes back to, heaps grow. Each heap is a note of this singer, wherever it stands.',
        ],
        demo: 'heaps',
        hint: 'A plain tone stands in for the voice. The lines are the keys of a piano, in cents above the home note. Pull the slider to the right and watch the heaps grow. One of them does not stand on a line.',
        after: [
          'The tone came back to the place between 300 and 400 again and again, and never stayed on the two lines beside it. And look how little the slides leave behind. A slide goes through every height there is and stays at none.',
        ],
      },
      {
        title: 'What the master sang',
        guess: {
          prompt: 'How can you tell a note between two keys from a key that was missed?',
          options: [
            'The missed one is further away from the key',
            'The missed one sounds ugly',
            'The one that is meant comes back to the same height',
            'You cannot tell them apart',
          ],
          answer: 2,
        },
        text: [
          'Somebody who aims at a key and misses it lands above it one time and below it the next. Somebody who aims at a place between two keys lands there, and the next time lands there again. How far a note is from a key says nothing. How narrow its heap is says a lot.',
          'The master of the opening is Mahmud Karimi, and the pieces are in the mode called *shur*. The step up to that third was 137 cents, and the step on from there 151. From piece to piece the two of them varied by 7 to 8 cents, less than a tenth of a half step. So he was not out of tune. He had a note there.',
        ],
        demo: 'beside-keys',
        hint: 'His eight heights beside the keys of a piano. Touch one to hear it, and then the key next to it.',
        after: [
          'Six of the eight lie within 15 cents of a key. Two do not: 347 and 836. For those a piano has nothing to offer.',
        ],
      },
      {
        title: 'Why the app has no table for this',
        text: [
          'People speak of quarter tones, as if every half step had been cut once more in the middle. Then this third would lie at 350, for everybody. But the books do not agree on it. One gives 340 cents, another one 350. And the study of this singer says itself that the steps are not fixed.',
          'So the app assumes nothing. It takes the heights out of the recording that you opened, counts them from the home note, and holds you against those. How far off you may be is up to you, and it is 50 cents to begin with. Between two keys the app allows less than that, or the key of a piano would do as well: at 347 cents it allows 37, and 300 is 47 away.',
        ],
      },
      {
        title: 'Your ear has drawers',
        text: [
          'When you try such a note for the first time, you may well end up on a key of the piano. That is not your throat, it is your ear. For years it has heard music made of twelve steps, and it puts what it hears into twelve drawers. In an experiment of 1978 trained musicians heard steps of all sizes, and heard them as the steps they knew.',
          'But the drawers are learned. In listeners without any training there was no sign of them. And the musicians could hear inside theirs after enough practice at telling steps apart. So hear the new note beside its neighbours until they are three different things to you: the key below, the note, the key above. Then hear it over a home note that keeps sounding. Then sing it.',
          'Do not aim at a number. Nobody sings 347 cents. Sing what you heard, and leave the counting to the app.',
        ],
      },
    ],
    chain: [
      'A piano has to choose some heights, and its twelve equal steps are a good choice. What lies between them it cannot play.',
      'A voice can stop anywhere. Its notes are the heights it stays at and comes back to.',
      'A height that is met again and again was meant, whether there is a key for it or not.',
      'So the app takes a singer’s heights from the recording, and measures you by those.',
      'The ear sorts what it hears into the steps it knows. New ones can be learned, by hearing them beside their neighbours.',
    ],
    say: {
      prompt:
        'A friend hears the recording and says: “He sings that third wrong, it is on no key.” What do you answer?',
      points: [
        'The keys of a piano are twelve heights that somebody chose, and a voice does not have to use them',
        'The notes of a voice are the heights to which it keeps coming back',
        'He came back to the same place in piece after piece, so he meant it',
        'Wrong would be to miss the place, above it one time and below it the next',
      ],
    },
    questions: [
      {
        prompt:
          'A singer stays at 640 cents again and again, and the heap there is narrow. What is 640?',
        options: [
          'A 600 that was missed',
          'A 700 that was missed',
          'One of this singer’s notes',
          'The middle of a slide',
        ],
        answer: 2,
        explain: 'The voice comes back to it, and that is what makes a note of a height.',
        because: [
          'Then the heap would be wide, and spread to both sides of 600.',
          'Then the heap would be wide, and spread to both sides of 700.',
          '',
          'A slide passes through and leaves no heap.',
        ],
      },
      {
        prompt: 'Why does a slide between two notes leave hardly any trace among the heaps?',
        options: [
          'It is softer than the notes',
          'It goes through many heights and stays at none',
          'The app cuts it out, because a slide is a mistake',
          'It is too quick to be heard',
        ],
        answer: 1,
        explain: 'What piles up is time, and a slide spreads its little time over the whole way.',
        because: [
          'It may be just as loud. Only the time is counted here.',
          '',
          'Slides belong to singing. Nobody takes them out.',
          'You hear it very well, and so does the app.',
        ],
      },
      {
        prompt:
          'The singer has 347 cents, and you sang 300. Your setting allows you to be 50 cents off. What does the app say?',
        options: [
          'Right, because 47 is less than 50',
          'Too low',
          'Too high',
          'Nothing, because such notes are not judged',
        ],
        answer: 1,
        explain:
          'Between two keys it allows less, here 37 cents, so that the key of a piano does not pass for the note.',
        because: [
          'That holds for notes that lie near a key. Here it would make the key as good as the note.',
          '',
          '300 is less than 347.',
          'They are judged, only with more care.',
        ],
      },
      {
        prompt:
          'You want to sing that third, and always end up on 300 or on 400. What helps the most?',
        options: [
          'To hear it beside its two neighbours until all three are different things to you',
          'To sing it louder',
          'To learn the number 347 by heart',
          'To leave it out until all the others are right',
        ],
        answer: 0,
        explain: 'It is the ear that puts it into the wrong drawer. Your throat can stop anywhere.',
        because: [
          '',
          'That changes how loud it is, and the ear still sends you to the key.',
          'A number has no sound, and your throat cannot aim at it.',
          'Then the ear never gets to know it.',
        ],
      },
    ],
    limits:
      'These are the heights of one singer in one mode, and others sing them differently. A narrow heap shows that a voice came back to a place, and not why: somebody may also sing one note too high out of habit. What is good in this music a teacher can tell you, and no count can. The heaps also grow wide where an instrument plays along, and where a whole piece slowly climbs.',
    sources: [
      {
        text: 'Shafiei (2021), An analysis of Iranian music intervals based on pitch histogram',
        doi: '10.48550/arXiv.2108.01283',
      },
      {
        text: 'Burns and Ward (1978), Categorical perception: phenomenon or epiphenomenon. Evidence from experiments in the perception of melodic musical intervals',
        doi: '10.1121/1.381737',
      },
    ],
    builds: ['cents', 'voice'],
  },
  {
    id: 'tahrir',
    title: 'What a tahrir is',
    short: 'Tahrir',
    gist: 'A voice can vibrate in two ways, with a jump between them. A tahrir makes that jump on purpose, and is back at once.',
    opening:
      'On the long notes of Persian singing the voice seems to break. There is a quick high catch, then another, then another, and after each of them the voice is exactly where it was. When the voice of a boy breaks, he cannot help it, and the note is gone. How can somebody do it on purpose, several times a second, and never lose the note?',
    steps: [
      {
        title: 'The folds have two ways to vibrate',
        text: [
          'In your throat two small folds open and close, and each time a puff of air gets through. That was the lesson on the voice. What it left out is that they can do it in two ways.',
          'Say “ah” at the height at which you talk. The folds are thick now. They touch over their whole depth, and in each vibration they stay shut for about half of the time or longer. Then say it high and light, as you would call to a small child. Now they are thin, less of them swings, and they are shut for less than half of the time.',
          'Singers call the one chest voice, and the other one head voice or falsetto. The people who measure throats just count them: the first way, and the second.',
        ],
      },
      {
        title: 'Between the two lies a jump',
        guess: {
          prompt:
            'The folds change from the first way to the second, and the pull on them stays as it was. What becomes of the note?',
          options: ['It stays where it is', 'It jumps up', 'It jumps down', 'It dies away'],
          answer: 1,
        },
        text: [
          'What is heavy swings slowly, and what is light swings fast. In the second way less of the folds swings, and so the note goes up.',
          'And it jumps. The folds vibrate in the one way or in the other, as a light is on or off. Try it: begin low on “ah” and slide up, softly, without pushing. Somewhere the voice lets go, and all at once it is higher and thinner. Opera singers spend years on hiding that place. People who yodel make music out of it.',
        ],
      },
      {
        title: 'A tahrir jumps up and falls back',
        text: [
          'Now somebody holds a long note in the first way. For an instant the folds change to the second. The note jumps up, and before you can take it for a note of its own they have changed back. Then again, and again. The tune stays below, in the full voice, and over it stands a row of short light notes. That is a *tahrir*.',
          'Two professional singers were measured, with a microphone, and with a pair of plates on the throat that feel when the folds touch. The high notes lasted from 25 to 80 thousandths of a second. The one singer jumped up by about a third each time, the other one by anything from 3 half steps to 10. So the high note is not one that has to be hit. What has to be right is the note to which the voice falls back.',
        ],
        demo: 'flips',
        hint: 'One held note, with flips on it or with a vibrato. Look at the two shapes. Then hear both of them slower.',
        after: [
          'A vibrato is no tahrir. The voice glides around the note and never leaves its way of vibrating. In ten singers of a song by Schubert it went 71 cents to either side on average, six times a second. A flip has steep sides, and goes much further.',
        ],
      },
      {
        title: 'Too quick to hear, so slow it down',
        text: [
          'At 60 beats a minute a sixteenth note lasts 250 thousandths of a second. The high notes of a tahrir are three to ten times as short as that. You hear them as a catch in the voice and not as notes. And what you do not hear you cannot copy.',
          'So slow them down. At a quarter of the speed 40 thousandths become 160, and that is a note. But a record that turns more slowly also sounds lower. So the app does it in another way. It takes the voice apart into its single vibrations, and puts each of them down several times. The phrase gets longer, its height stays, and a jump is still a jump.',
        ],
      },
      {
        title: 'How to begin, and when to stop',
        text: [
          'It is a change from one way to the other, and no push. Pressing works against it: that keeps the folds thick and shut for longer, and this is just the first way. So begin softly, near the place where your voice lets go by itself. Two flips on one held note, and then a rest.',
          'There seems to be no study on how it is learned best, and this app cannot teach it to you. It can play you a phrase as often and as slowly as you like, and show your line over the singer’s: how often you flipped, how far and how long. It never calls that right or wrong. What it judges is the tune, and the tune comes first.',
          'When it scratches or aches, stop for the day. Somebody who can do it, and hears you do it, will help you more in an hour than any page.',
        ],
      },
    ],
    chain: [
      'The folds can vibrate in two ways: thick and shut for long, or thin and shut for a short time.',
      'They do the one or the other, so between the two the voice jumps, and the thin way is higher.',
      'A tahrir jumps on purpose, falls back at once, and does it again. The tune stays below.',
      'The high notes last 25 to 80 thousandths of a second. To hear what is done there, you have to slow them down.',
      'It is a change and not a push. When it aches, stop.',
    ],
    say: {
      prompt:
        'Somebody hears a tahrir for the first time and asks you: “Is his voice breaking?” What do you answer?',
      points: [
        'It is the same jump, between the two ways in which the folds can vibrate',
        'It goes up because less of the folds swings, and what is light swings fast',
        'After less than a tenth of a second the voice is back, so the tune is not lost',
        'He does it on purpose, many times in a row. A vibrato is something else, it glides',
      ],
    },
    questions: [
      {
        prompt: 'Why does the note jump up, and not down, when the voice flips?',
        options: [
          'More air comes through',
          'Less of the folds swings, and what is light swings fast',
          'The mouth opens wider',
          'The singer aims at a higher note of the tune',
        ],
        answer: 1,
        explain: 'It is the same reason for which small bells ring higher than big ones.',
        because: [
          'More air makes a voice louder first of all.',
          '',
          'The mouth makes the vowel. It does not decide how fast the folds swing.',
          'The tune stays below. The high note is only passed on the way.',
        ],
      },
      {
        prompt:
          'A held note goes up and down by 70 cents, smoothly, six times a second. What is it?',
        options: [
          'A tahrir',
          'A vibrato',
          'A voice that is about to break',
          'A quick change between two keys of a piano',
        ],
        answer: 1,
        explain: 'It glides, and it stays within a half step. A flip jumps, and goes much further.',
        because: [
          'There the voice jumps by several half steps, and is back in less than a tenth of a second.',
          '',
          'When a voice breaks, it jumps.',
          'From key to key it would be 100 cents or more, and in steps.',
        ],
      },
      {
        prompt: 'A high note lasts 40 thousandths of a second. How long at a quarter of the speed?',
        options: ['10 thousandths', '40 thousandths', '80 thousandths', '160 thousandths'],
        answer: 3,
        explain: 'A quarter of the speed is four times the time.',
        because: [
          'Slower makes everything longer.',
          'What stays the same is its height.',
          'That would be half the speed.',
          '',
        ],
      },
      {
        prompt:
          'You try to flip, and however hard you push, the voice stays down. What do you try next?',
        options: [
          'To push harder still',
          'To breathe in as deeply as possible first',
          'To sing more softly, and nearer to the place where your voice lets go',
          'To shut your mouth',
        ],
        answer: 2,
        explain: 'Pushing keeps the folds thick, and thick is just what they should not be now.',
        because: [
          'That holds them in the first way all the more.',
          'More air is more push from below.',
          '',
          'The mouth has no part in it. All of it happens in the throat.',
        ],
      },
    ],
    limits:
      'Two singers were measured, and others may do it differently. From the sound alone nobody can say for certain in which way the folds vibrate. The app shows you what goes up steeply and is back at once, and calls that a flip.',
    sources: [
      {
        text: 'Castellengo, During and Henrich Bernardoni (2020), Electroglottographic assessment of tahrir, a Persian vocal technique. International Conference on Voice Physiology and Biomechanics',
      },
      {
        text: 'Roubeau, Henrich and Castellengo (2009), Laryngeal vibratory mechanisms: the notion of vocal register revisited',
        doi: '10.1016/j.jvoice.2007.10.014',
      },
      {
        text: 'Prame (1994), Measurements of the vibrato rate of ten singers',
        doi: '10.1121/1.410141',
      },
      {
        text: 'Prame (1997), Vibrato extent and intonation in professional Western lyric singing',
        doi: '10.1121/1.419735',
      },
    ],
    builds: ['voice'],
  },
  {
    id: 'brightness',
    title: 'Bright and dark sound',
    short: 'Bright',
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
          'Everything between the needle and the app adds a colour of its own. A room swallows some of the heights, and a small loudspeaker leaves out the depths. So the number means little by itself. It is good for setting records side by side that were heard in the same way, and the app never compares a song from a file with one that came through the room.',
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
    short: 'Strings',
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
    short: 'Tuning',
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
