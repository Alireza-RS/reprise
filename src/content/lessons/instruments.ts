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
