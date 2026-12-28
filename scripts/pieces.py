# Makes borrowed/mutopia and borrowed/mutopia-share-alike: files of notes from the sources of
# the Mutopia library.
#
#   python scripts/pieces.py <clone of MutopiaProject/MutopiaProject> <a folder for the work> borrowed/mutopia
#   python scripts/pieces.py <the same clone> <another folder for the work> borrowed/mutopia-share-alike share-alike
#
# Mutopia is a library of music that people have typed in, as sources for the
# program LilyPond, and most of it may be used freely. Its site lets no other
# web page read its files. So this script lets LilyPond make the notes (MIDI)
# of every piece in src/content/catalogue.txt that may be passed on freely, or
# with its source named. With "share-alike" it makes those of the pieces whose
# licence asks in addition that what is made of them is shared on the same
# terms: they go into a folder of their own, so that nobody takes them for
# pieces that ask for less. It needs LilyPond 2.24 and takes an hour and a half
# on four cores for both. What has been made already is not made again.
#
# The sources are programs written by strangers. They are run as nobody, with
# no way out to the network, in a folder of their own (this needs Linux, and
# to be started as root).

import collections
import fractions
import functools
import glob
import itertools
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor

CLONE, WORK, DEST = sys.argv[1:4]
SHARED_ALIKE = sys.argv[4:5] == ["share-alike"]
CATALOGUE = os.path.join(os.path.dirname(__file__), "../src/content/catalogue.txt")
# The signs of the catalogue for: given away, in the public domain, free if its source is named.
FREE = {"0", "free", "by4.0"}
# And for: free if its source is named and what is made of it is shared on the same terms.
# Each with the version of the Creative Commons licence Attribution-ShareAlike that it means.
SHARE_ALIKE = {"sa4.0": "4.0", "sa3.0": "3.0", "sa2.5": "2.5"}
WANTED = set(SHARE_ALIKE) if SHARED_ALIKE else FREE
# LilyPond's own converter. One of its rules lacks a backslash, and with today's Python it breaks off there.
CONVERTER = ["python3", "-c", r"""
import re, runpy, sys
as_before, sys.argv[0] = re.sub, "/usr/bin/convert-ly"
re.sub = lambda a, b, *c, **d: as_before(a, r"\2 \\line {" if b == "\2 \\line {" else b, *c, **d)
runpy.run_path(sys.argv[0], run_name="__main__")
"""]  # fmt: skip
# What it leaves as it was, and what version 2.24 gives up on.
REPAIRS = [
    # Repeats that are unfolded by a function which is called in another way now.
    r"s/\\(applyMusic|applymusic|apply)[[:space:]]+#unfold-repeats/\\unfoldRepeats/g",
    # A source that makes notes only where it is the one that was asked for. It compares names, and gets a whole path now.
    r"s/\(filename (\(car \(ly:input-file-line-char-column location\)\))\)/(filename (basename \1))/",
    # What is written over a bar line goes by another name now.
    r"s/'MarkEvent/'AdHocMarkEvent/g",
    # The letter q says "the same chord again" now. Some makers of organ music had given it to the heel.
    r"s/\\q([^[:alpha:]]|$)/\\heel\1/g",
    r"s/(^|\n)([[:blank:]]*)q([[:space:]]*=)/\1\2heel\3/g",
    # A voice, and then without a brace what is to be said about it.
    r's/(\\(new|context)[[:space:]]+[[:alpha:]]+([[:space:]]*=[[:space:]]*"[^"\n]*")?([[:space:]]+\\with[[:space:]]*\{[^{}]*\})?)(([[:space:]]|%[^\n]*\n)+\\(override|set)[[:space:]])/\1 {}\5/g',
    # Words for growing louder and softer, said of a note. The converter takes them for words before one.
    r"s/[-_^]\\deprecated(cresc|dim)([^[:alpha:]])/\\\1\2/g",
    # A very short note. The converter does that too, where it does not break off before.
    r"s/-\|/-!/g",
    # A word at a note without the marks around it. Together they are taken for the name of a note now.
    r's/([[:space:]][a-z]{1,4}[0-9.]*[-_^])(cresc|smorzando|º)([[:space:]])/\1"\2"\3/g; s/([-_^])\xc2\xa0/\1 /g',
    # Two scores by one typist. Bars of rest stand beside the cues for a player under a name of their own, and
    # the score for the notes only asks for what goes by another. So every player lost those bars.
    r"s/(\\keepWithTag #')midi([[:space:]]+\\include)/\1(midi score)\2/g",
    # LilyPond's sign for a remark, in the middle of what is written in the language behind it.
    r"s/(-function \([^\n]*[^{\n]\n[[:blank:]]*)%[^\n]*\n/\1\n/g",
    # When the pedal of a piano is down, typed as the notes of a drum under the staves. Nobody plays them.
    r"s/\\(new|context)[[:space:]]+RhythmicStaff[[:space:]]*<<[[:space:]]*\\stemUp[[:space:]]*\\pedals[[:space:]]*>>//g",
    # A slip of the pen in the overture to "The Magic Flute": both oboes rest a bar less than everybody else
    # rests or plays, and are ahead of them from there on.
    r"s/(a4\) r r2\n[[:blank:]]*R1\*)4(\n[[:blank:]]*f1\\p ~)/\15\2/; s/(f4 r r2\n[[:blank:]]*R1\*)9(\n[[:blank:]]*d2\.\\f)/\110\2/",
    # LilyPond can write out trills and shorten notes for the sound. The app does that itself, by the signs.
    r"s/\\articulate([^[:alpha:]])/\1/g",
    # The conductor's score of Mozart's concerto for flute and harp only wants to be printed. Its players
    # have files of their own, but nobody hears them together.
    r"s/(\\bassoNotes([[:space:]]|>>)*\\layout[[:space:]]*\{\})/\1 \\midi {}/g",
    # Its typist had the hands of the harp played by a guitar and a plucked bass, and the double bass by violins.
    r's/(PianoStaff\.midiInstrument[[:space:]]*=[[:space:]]*")acoustic (guitar \(steel\)|bass)"/\1orchestral harp"/g',
    r's/("Contrabasso"[[:space:]]*\\set Staff\.midiInstrument[[:space:]]*=[[:space:]]*")string ensemble 1"/\1contrabass"/g',
    # Words to a tune that lie in a file of their own and are called words once more in there.
    r's/\\lyricmode[[:space:]]*\{[[:space:]]*(\\lyricsto[[:space:]]*"[^"]*")[[:space:]]*(\\include[[:space:]]*"[^"]*")[[:space:]]*\}/\1 { \2 }/g',
    # Lines at the foot of a page that are put together from several.
    r's/"[[:space:]]*\+[[:space:]]*\\[[:alpha:]]+[[:space:]]*\+[[:space:]]*"//g',
    # Sources that ask for a newer LilyPond than there is here. It turns them away unread.
    r's/(\\version[[:space:]]*"2\.)2[5-9]\.[0-9]+"/\124.0"/g',
]
# Slips of the pen in single sources, by the number of the piece: what stands there, and what is meant.
# On paper most of them do not show. Each was found by holding the players of a piece against each other,
# and then looked up in its source: a horn that never meets anybody else's notes is in the wrong key, and
# two hands that end a bar apart have parted somewhere.
MENDED = {
    # "Appassionata", the second movement: the bar before the first variation's repeat stands inside it in the
    # left hand, so that hand had a bar more to go back to, and was a bar late from there to the end.
    "288": [(r"\\repeat volta 2 \{(\n[ \t]*r8 des4 ges,8 ~ \|)", r"\1 \\repeat volta 2 {")],
    # The finale of the "Moonlight" sonata: a free passage of thirty notes, typed as one little note after the
    # other in front of a quarter. It gets the time that its notes ask for, in both hands, and the bars
    # behind it the slow speed that is only printed over them.
    "276": [
        (r"a1\*3/4\^\\trill \\grace \{(\s+\\stemDown.*?gis-\.-\)\\\)\s+)\} \\once[^\n]*\|\n",
         r"a1^\\trill | \\cadenzaOn \1 \\cadenzaOff |\n"),
        (r"(<fis'' bis, gis>) \|(\s+<fisis,, fisis,-\\tweak [^>]*>)", r"\1 | s1*33/8 |\g<2>1"),
        # (Not 60: with that LilyPond begins, and it writes a speed down only where it changes.)
        (r's1\^\\markup \{"Adagio"\}', r"\\tempo 4 = 58 \g<0>"),
        (r'(\n[^\n]*cis4-2-\.\^\\p\^\\markup \{"Tempo I"\})', r"\\tempo 4 = 160 \1"),
    ],
    # Instruments that do not sound as they are written. A clarinet in A sounds three keys lower, not nine
    # keys higher, and a trumpet in D is not one in A.
    "595": [
        (r"\\transposition a'(\s+\\clarinetti)", r"\\transposition a\1"),
        (r"\\transposition e'(\s+\\corni)", r"\\transposition e\1"),
        (r"\\transposition a'(\s+\\trombe)", r"\\transposition d'\1"),
    ],
    "891": [
        (r"\\transposition a'(\s+\\(?:clarinetti|corni))", r"\\transposition a\1"),
        (r"\\transposition a'(\s+\\trombe)", r"\\transposition d'\1"),
    ],
    "899": [(r"\\transposition bes'", r"\\transposition bes")],
    "248": [
        (r"\\transposition ais'", r"\\transposition ais"),
        (r"\\transposition dis'( \\partcombine \\cornies)", r"\\transposition dis\1"),
        # The kettledrums are in E flat and B flat, as the list of the players says.
        (r"(?<=timpani =   \\relative c \{).*?(?=\n\})",
         lambda part: re.sub(r"(?<![\w\\])([eb])(?=[\d\s\\.-])", r"\1es", part[0])),
    ],
    "259": [
        (r"\\transposition ais'", r"\\transposition ais"),
        (r"\\transposition dis'( \\partcombine \\cornie)", r"\\transposition dis\1"),
    ],
    "266": [
        (r"\\transposition f'( \\partcombine \\cornif)", r"\\transposition f\1"),
        (r"\\transposition f' (?=\\timpanida)", ""),
    ],
    "1553": [
        (r"\\transpose sib mib (?=\\notePartTympani)", ""),
        # Both violins and the viola on one line for the sound, and the cello with the double bass.
        (r"\\new Staff \{ (\\SILENCE << )\\noteViolinoA \\noteViolinoB \\noteViola (\\dynMidiViolino >> \})",
         r"\\new Staff { \1\\noteViolinoA \2 \\new Staff { \1\\noteViolinoB \2 \\new Staff { \1\\noteViola \2"),
        (r"\\new Staff \{ (\\SILENCE << )\\noteCello \\noteContra (\\dynMidiCello >> \})",
         r"\\new Staff { \1\\noteCello \2 \\new Staff { \1\\noteContra \2"),
    ],
    "1634": [
        # Two violins on one line, where one cut off what the other held. And two drums, both typed as "c".
        (r"(\\set Staff\.midiInstrument = \"violin\"\s*)\\partcombine\s*(\\relative[^\n]*V1\.ily\"\})\s*(\\relative[^\n]*V2\.ily\"\})",
         r"\1\2 } \\new Staff { \1\3"),
        (r"\\new DrumStaff \{\s*\\partcombine\s*([^\n]*Tamb\.ily\")\s*([^\n]*GC\.ily\")",
         r'\\new Staff = "Tambour" { \\set Staff.instrumentName = "Tambour" \1 } '
         r'\\new Staff = "Grosse caisse" { \\set Staff.instrumentName = "Grosse caisse" \2'),
        (r"\\transpose c a (?=\{[^\n]*Mus/(?:Cl|Tp))", r"\\transpose c a, "),
        (r"\\transpose c d (?=\{[^\n]*Mus/C\d)", r"\\transpose c d, "),
        # Half way through, the trumpets change from A to D.
        (r"(\\once \\override TextScript #'padding = #2 )(c1\\f\^\\markup \\box \{\\large \\bold \"in RE\"\} ~.*)\}\s*$",
         r"\\transpose c f \\relative c'' { \1\2}}"),
    ],
    # A small violin tuned a third higher. Its part was brought to where it sounds, and then moved again.
    "1136": [(r"(\\transpose c ees \{\s+\\relative c'' \{\s+\\clef treble\s+\\key d \\major\s+\\time 4/4\s+)\\transposition ees'", r"\1")],
    "896": [(r'"Trompette Si b "', r'\g<0> \\set Staff.midiInstrument = "trumpet" \\transposition sib')],
    "1864": [(r'#"Trpt Bb"', r"\g<0> \\transposition bes")],
    "507": [(r"\\transpose do mib \\clarinette", r"{ \\transposition la \g<0> }")],
    "894": [(r"\\transpose sol sol'\\cor", r"\\transposition fa \g<0>")],
    # What LilyPond calls "orchestral strings" is number 46 in the list of all sounds, and that is a harp.
    "448": [
        (r'(\{ "Violini II?" \}\s+\\set Staff\.midiInstrument = #")orchestral strings', r"\1violin"),
        (r'(\{ "Viola" \}\s+\\set Staff\.midiInstrument = #")orchestral strings', r"\1viola"),
        (r'(\{ "Violoncello" \}\s+\\set Staff\.midiInstrument = #")orchestral strings', r"\1cello"),
        # In the bass clef a basset horn sounds a fourth higher than it is printed, not a fifth lower.
        (r"(bassetHorn = .*?\\transposition f)\b", r"\1'"),
    ],
    # Singers, whose line was given to some instrument that others play in the same piece.
    "189": [(r'(Staff = DonGiovanni <<\s+\\set Staff\.midiInstrument = #)"(?:cello|koto)"', r'\1"choir aahs"')],
    "938": [(r'midiInstrument="oboe"', r'midiInstrument="choir aahs"')],
    "1019": [(r"\\new Staff \{", r'\g<0> \\set Staff.midiInstrument = "choir aahs"')],
    "1020": [(r"\\new Staff \{", r'\g<0> \\set Staff.midiInstrument = "choir aahs"')],
    "1182": [(r'midiInstrument="oboe"', r'midiInstrument="choir aahs"')],
    "1306": [(r'midiInstrument="oboe"', r'midiInstrument="choir aahs"')],
    "1309": [(r'midiInstrument="oboe"', r'midiInstrument="choir aahs"')],
    "1313": [(r'midiInstrument="oboe"', r'midiInstrument="choir aahs"')],
    "1720": [
        (r'midiInstrument = "flute"', r'midiInstrument = "choir aahs"'),
        (r'midiInstrument = "clarinet"', r'midiInstrument = "cello"'),
    ],
    "2046": [
        (r'midiInstrument = #"flute"', r'midiInstrument = "choir aahs"'),
        (r'(\\tempo "Frisch" 4=100\s+\\Melody)(?=\s+\\new Staff \\with)', r"{ \1 }"),
    ],
    "2227": [(r'"reed organ"', '"choir aahs"')],
    "2234": [(r'"reed organ"', '"choir aahs"')],
    # Two cornetts, played by trombones, and the soprano by an oboe.
    "1697": [
        (r'(Cornetto II?"\s+\\set Staff\.midiInstrument=")trombone', r"\1trumpet"),
        (r'midiInstrument="oboe"', r'midiInstrument="choir aahs"'),
    ],
    # A glockenspiel and a xylophone.
    "785": [(r'"rock organ"', '"glockenspiel"'), (r'"reed organ"', '"xylophone"')],
    # A stop of four feet sounds an octave higher than it is written, not two. And one tune that nobody wants higher.
    "925": [(r"\\transpose do do''(?=\s+\\pieds)", r"\\transpose do do'")],
    "1274": [(r"\\new Staff\s*\{\s*\\set Staff\.midiInstrument = \"recorder\"\s*\\transpose c c' \\sopran\s*\}", "")],
    # "Which score is this?" is sung as a word in a part of its own (AS_PLAYED), and these two let no word sound.
    "1": [(r'\\remove "Lyric_performer"', "")],
    "1012": [(r"\\remove Lyric_performer", "")],
    # The version for the page has the signs. But where that for the sound holds everybody together, or has the
    # piece as a whole, it is taken, with the bars of the page wherever it writes out a trill.
    "1546": [(r"\\((?:pri|sec)(?:Haut|Bas)[A-Z]+)M\b", r"\\\1P")],
    "1547": [(r"\\((?:pri|sec)(?:Haut|Bas)[A-Z]+)M\b", r"\\\1P")],
    "1554": [
        (r"\\(clarinette|chant)Midi([AB])\b", r"\\\1Part\2"),
        (r"\\clarinetteMidiC\b", r"\\clarinettePartC"),
        # Small notes that were laid over a long one, to stand where they stand in print. Nobody sings two at once.
        (r"<< \{ mib2\. s2 \}  \{ s2 s16 .*?fab32\^\(\[ mib reb16 mib\].*?fab2\) \\stemNeutral \} >> mib4",
         r"mib2. \\grace { fab32([ mib reb16 mib]) } fab2 mib4"),
        (r"<<\s+\{ \\stemDown [^\n]*sol2\.\\trill\^\( \}\s+\{ s2 [^\n]*\}\s+>> \\set fontSize = #0\s+"
         r"\\grace \{ \\times 2/3 \{ fad16\(\[ sol la\]\) \\TUPNO \} \}",
         r"sol2.\\trill \\grace { fad16([ sol] \\times 2/3 { si16[ la sol] } \\times 2/3 { fad16[ sol la]) } }"),
    ],
    # A tune in the pedal, over a page in nine eighths: the page has it in three quarters, and only the version for
    # the sound in the time of the hands. That one gets the trills, and loses the bars in which it waits for the end.
    "726": [
        (r"\\context Voice = pedal \\pedal\b", r"\\context Voice = pedal \\transpose d d' \\pedalMidi"),
        (r"(%% Takt 15 =+\s+)fis4\.~ fis4 e8 d4\.", r"\1fis4.~\\trill fis4 e8 d4."),
        (r"fis2\.~ fis4\.", r"fis2.~\\trill fis4."),
        (r"a2\.~ a4\.(\s+g4\. r r\s+)R4\.\*30.*?r2\. r4\s+\}", r"a2.~\\trill a4.\1}"),
    ],
    # A hidden head in the middle of a triplet stands for a note that is held.
    "2168": [(r"af8 \\invisibleNote af \\revert NoteName\.no-ledgers ef", r"af4 ef8")],
    # The fifth variation was forgotten where all of them are put in a row. (Each stands by itself as well, for
    # the page. And what goes back is not written out: the app does that itself, by the signs.)
    "2000": [
        (r"\\varIV\n(\s*)\\varVI\n", r"\\varIV\n\1\\varV\n\1\\varVI\n"),
        (r"\\unfoldRepeats \\articulate\s+\\new Staff", r"\\new Staff"),
    ],
    # The coda stands on a line of its own, and only the rest was to be heard.
    "603": [
        (r"mainsection = \\relative \\new Staff", r"mainsection = \\relative"),
        (r'codasection = \\relative \\new Staff \{\s+\\set Staff\.instrument = "CODA\."', r"codasection = \\relative {"),
        (r"(\\score\s*\{\s*)\\mainsection", r"\1\\new Staff { \\mainsection \\codasection }"),
        (r"\\score\s*\{\s*\\codasection\s*\\layout \{ \}\s*\}", ""),
    ],
    # Where a minuet ends and where its trio begins, counted out in bars of silence that nobody repeats. In the
    # music everything is repeated, so the words stood in the middle of it. Now they stand at the notes.
    "261": [
        (r's2_\\markup \{ \\bold \\italic (?:Fine|\\column \{ Menuetto "da Capo" \}) \}', "s2"),
        (r's2\.\^"TRIO"', "s2."),
        (r"(bassoonMenuettoOne =.*?bes'4 f bes,)", r"\1_\\markup { \\bold \\italic Fine }"),
        (r"(bassoonMenuettoOne =.*?\\key es \\major\s+\\repeat volta 2 \{\s+\\paddingDynamics \\paddingSlur es4-\.)",
         r'\1^"TRIO"'),
        (r'(bassoonMenuettoOne =.*?\{ es r)( \\bar "\|\|")', r'\1_\\markup { \\bold \\italic "Menuetto da Capo" }\2'),
        (r"(bassoonMenuettoTwo =.*?bes, bes' r)(\s+\}\s+\\break)", r"\1_\\markup { \\bold \\italic Fine }\2"),
        (r"(bassoonMenuettoTwo =.*?\\key f \\major\s+\\repeat volta 2 \{\s+\\paddingSlur f4\\p-\.)", r'\1^"TRIO"'),
        (r"(bassoonMenuettoTwo =.*?f,4 f' r)( \\key bes \\major)", r'\1_\\markup { \\bold \\italic "Menuetto da Capo" }\2'),
    ],
    # The same notes on a staff and as tablature: two guitars, one of them an octave too high.
    "695": [
        (r"\\transpose c c' (\\partGtrA[ab])", r"\1"),
        (r'"pad 2 \(warm\)"', '"acoustic guitar (nylon)"'),
        (r"\\context TabStaff <<.*?\\partGtrAb\s*\}\s*>>", ""),
    ],
    # Forty-eight of these studies say that they are written for a horn in F, which sounds a fifth lower, and twelve forgot it.
    "1186": [
        (rf"(kopp{name} = \\relative c'+\s*\{{)", r"\1 \\transposition f")
        for name in ("Five", "Six", "Seven", "Nine", "Ten", "Eleven", "Twelve", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen")
    ],
    # The last movement: eight bars later the same again, but an octave higher, where no horn can follow.
    "25": [
        (r"r4 r8 r4 c'8(\s+b4\( c8\) b4\( c8\)\s+bes4\. ~ bes4 g8\s+a4 c8 [^|]*?R2\.\*9  \|\s+\\lipbreaker\s+)c,,8", r"r4 r8 r4 c8\1c,8"),
    ],
    # Who plays stands only in the title.
    "1842": [(r"\\new Staff \{", r'\g<0> \\set Staff.midiInstrument = "trumpet" \\set Staff.instrumentName = "Cornet"')],
    "1527": [(r"(\\score \{\s+\\new Staff)\b", r'\1 \\with { midiInstrument = "alto sax" instrumentName = "Alto Saxophone" }')],
    # A flute and a guitar, each on a page of its own, and nowhere together.
    "255": [
        (r"\\score \{\s+\{(\s+\\time 4/4\s+\\key g \\major\s+\\clef violin\s+\\relative.*?)\\midi[^\n]*\n\s*\\layout \{\}\n\}",
         r"""theFlute = {\1
\\include "giuliani_op127_1_guitar.ly"
\\score {
  <<
    \\new Staff { \\set Staff.midiInstrument = "flute" \\theFlute }
    \\new Staff <<
      \\set Staff.midiInstrument = "acoustic guitar (nylon)"
      \\global \\time 4/4 \\key g \\major
      \\context Voice = "one" { \\voiceOne \\staffBVoiceB }
      \\context Voice = "two" { \\voiceTwo \\staffBVoiceC }
    >>
  >>
  \\midi { \\tempo 4 = 84 }
}"""),
    ],
}  # fmt: skip
# What a source of LilyPond is made of, as far as the brackets go.
SIGNS = re.compile(r'%\{.*?%\}|%[^\n]*|"(?:\\.|[^"\\])*"|<<|>>|[{}]|\\[A-Za-z]+', re.S)
MOVED = re.compile(r"\\transpose\s+([a-z]+)([',]*)\s+([a-z]+)([',]*)(?=\s*(?:\\(?!set|override)|\{|<<))")
# What LilyPond does with every score before it plays it.
#
# Printed music goes back to a sign and takes another ending the second time. LilyPond plays a
# page once from top to bottom, so both endings would come one after the other, and every bar line
# behind them would stand in the wrong place. This makes it go back wherever a source has endings.
# (Repeats without them are played once. LilyPond has worked out how long everything is by then,
# and has to forget it.)
#
# And a file of notes does not say where the bar lines stand: only how long a bar is, and not that
# a piece begins with an upbeat, or that a part of it ends in the middle of a bar. LilyPond knows,
# so it writes down every bar line that it passes, with the number of the score. The number is
# also sung, as a word in a part of its own, so that each file says which score it is (with_bars
# takes the word out again).
AS_PLAYED = r"""\version "2.24.0"
% How notes are joined by beams was said in this way once. It makes no sound.
#(define (override-auto-beam-setting . rest) (if #f #f))
#(define revert-auto-beam-setting override-auto-beam-setting)
#(define override-beam-setting override-auto-beam-setting)
#(define revert-beam-setting override-auto-beam-setting)
% Two books set their titles before they have said how.
#(define-markup-command (chapter-title layout props title) (markup?) empty-stencil)
#(define-markup-command (section-title layout props title) (markup?) empty-stencil)
#(define-markup-command (piece-title layout props title) (markup?) empty-stencil)
#(define-markup-command (rehearsal-number layout props number) (markup?) empty-stencil)
#(define-markup-command (piece-title-with-number layout props number title) (markup? markup?) empty-stencil)
% A note with a dot is played short in a note file, one with a wedge lasts an eighth of a second there however long
% it is, and a sign to breathe eats half of the note before it. How long they are written could not be told from that.
% So all of them last as long as they are written. How short they are played is left to the app: it knows the signs.
staccato = #(make-articulation 'staccato 'midi-extra-velocity 4)
staccatissimo = #(make-articulation 'staccatissimo 'midi-extra-velocity 6)
portato = #(make-articulation 'portato)
dashDot = \staccato
dashBang = \staccatissimo
dashUnderscore = \portato
breathe = #(define-music-function () () (make-music 'BreathingEvent 'midi-length (lambda (len context) len)))
#(define (in-words text)
   (string-map (lambda (c) (if (char-whitespace? c) #\space c))
               (if (string? text) text (if (markup? text) (markup->string text) ""))))
% Some typists order the signs of a repeat by hand, and then no music is repeated: a word for each
% sign, and for a bracket the numbers above it as they are printed ("1.2.3.", "1-3").
#(define (times-in text)
   (append-map
    (lambda (part)
      (let ((ends (map string->number (string-tokenize part char-set:digit))))
        (if (= 2 (length ends)) (iota (- (cadr ends) (car ends) -1) (car ends)) ends)))
    (string-tokenize (in-words text) (char-set-adjoin char-set:digit #\-))))
#(define ((bar-lines number) context)
   (let ((then #f) (stood 0) (was-counted #t) (open '()))
     (define (say what . rest)
       (display (format #f "~a ~a ~a ~a\n" what number (ly:moment-main (ly:context-current-moment context))
                        (string-join (map (lambda (one) (format #f "~a" one)) rest) " "))
                (current-error-port)))
     (define (says performer event)
       (say "over all" (car (ly:event-property event 'class))
            (in-words (ly:event-property event 'text (ly:event-property event 'label "")))))
     (define (ending performer event)
       (say "ending" (if (eqv? START (ly:event-property event 'span-direction)) "begins" "ends")
            (string-join (map number->string (ly:event-property event 'volta-numbers '())) ",")))
     (define (by-hand orders)
       (let* ((brackets (filter (lambda (one) (and (pair? one) (eq? 'volta (car one)))) orders))
              (begun (append-map (lambda (one) (if (and (pair? (cdr one)) (markup? (cadr one))) (times-in (cadr one)) '()))
                                 brackets))
              (before open))
         (define (numbers some) (string-join (map number->string some) ","))
         (define (is-ordered name) (any (lambda (one) (eq? name (if (pair? one) (car one) one))) orders))
         (if (and (pair? brackets) (pair? open)) (begin (say "ending" "ends" (numbers open)) (set! open '())))
         (if (is-ordered 'end-repeat) (say "again" "ends" (max 1 (length before))))
         (if (is-ordered 'start-repeat) (say "again" "begins"))
         (if (pair? begun) (begin (say "ending" "begins" (numbers begun)) (set! open begun)))))
     (make-performer
      ;; (Not all of this is read by the app yet: where a piece goes back.)
      (listeners
       ((volta-span-event performer event) (ending performer event))
       ((volta-repeat-start-event performer event) (say "again" "begins"))
       ((volta-repeat-end-event performer event) (say "again" "ends" (ly:event-property event 'return-count 1)))
       ((mark-event performer event) (says performer event))
       ((text-mark-event performer event) (says performer event))
       ((segno-mark-event performer event) (says performer event))
       ((coda-mark-event performer event) (says performer event))
       ((dal-segno-event performer event) (says performer event))
       ((ad-hoc-jump-event performer event) (says performer event))
       ((fine-event performer event) (says performer event))
       ((section-event performer event) (says performer event))
       ((section-label-event performer event) (says performer event))
       ((tempo-change-event performer event)
        (say "speed" (ly:event-property event 'metronome-count "-")
             (let ((unit (ly:event-property event 'tempo-unit)))
               (if (ly:duration? unit) (ly:moment-main (ly:duration-length unit)) "-"))
             (in-words (ly:event-property event 'text "")))))
      ((stop-translation-timestep performer)
       (let ((orders (ly:context-property context 'repeatCommands '())))
         (if (pair? orders)
             (begin
               (by-hand orders)
               ;; (On a page they are taken back when the bar line is drawn. Here nobody draws one.)
               (ly:context-set-property! (ly:context-property-where-defined context 'repeatCommands) 'repeatCommands '()))))
       (let ((sign (ly:context-property context 'whichBar)))
         (if (and (string? sign) (not (member sign '("" "|" "-")))) (say "bar sign" sign)))
       (let ((now (ly:moment-main (ly:context-current-moment context)))
             (position (ly:context-property context 'measurePosition))
             (time (ly:context-property context 'timeSignatureFraction '(4 . 4)))
             (is-counted (eq? #t (ly:context-property context 'timing #t))))
         (if (and (ly:moment? position) (not (eqv? now then)))
             (let ((stands (ly:moment-main position)))
               ;; A bar begins where it is counted from nothing, and also where it is counted back.
               ;; (In a cadenza nothing is counted.)
               (if (or (not then)
                       (and (zero? stands) (or was-counted is-counted))
                       (and was-counted (< stands (+ stood (- now then)))))
                   (let ((said (current-error-port)))
                     (display (format #f "bar line ~a ~a ~a/~a\n" number now (car time) (cdr time)) said)
                     (force-output said)))
               (set! was-counted is-counted)
               (set! then now)
               (set! stood stands))))))))
% Some typists of guitar music wrote at a note on which string it lies, with which finger of the left
% hand it is held, or which one of the right hand plucks it, counted from the thumb. A note file has
% no place for that, so it is written down here (with_bars puts it in as a remark). Little notes come
% without: nobody could say later which of them was meant.
#(define ((at-hand number) context)
   (make-performer
    (listeners
     ((note-event performer event)
      (let ((signs (ly:event-property event 'articulations))
            (pitch (ly:event-property event 'pitch))
            (moved (ly:context-property context 'instrumentTransposition))
            (now (ly:context-current-moment context)))
        (define (said kind name)
          (let ((sign (find (lambda (one) (memq kind (ly:event-property one 'class))) signs)))
            (or (and sign (let ((what (ly:event-property sign name))) (and (integer? what) what))) "-")))
        (let ((all (list (said 'string-number-event 'string-number) (said 'fingering-event 'digit)
                         (said 'stroke-finger-event 'digit))))
          (if (and (ly:pitch? pitch) (any integer? all) (zero? (ly:moment-grace now)))
              (let ((key (+ 60 (ly:pitch-semitones pitch) (if (ly:pitch? moved) (ly:pitch-semitones moved) 0))))
                ;; (Some sources call a piece of their music "first" or "second". So those words mean nothing here.)
                (display (apply format #f "at hand ~a ~a ~a ~a ~a ~a\n" number (ly:moment-main now) key all)
                         (current-error-port))))))))))
% What else stands at the notes makes a player join them, or cut them short, or play them louder. A
% note file knows of it only by what came of it, and of a slur or an "fp" nothing at all. So this is
% written down as well: for each note whether it is slurred on to the next, and the signs at it; and
% for each staff its name on the page, and the signs at its rests, letters, wedges and words. Of each
% staff the first notes say which track of the file it became. A note that is held on under a tie is
% written down as well, for its slur is the one that counts then. And a note file has no names for its
% keys: whether a black one was typed as C sharp or as D flat is told where it changes within a staff.
#(define staves '())
#(define (staff-of number context)
   (let* ((staff (or (ly:context-find context 'Staff) context)) (known (assq staff staves)))
     (if known (cdr known)
         (let ((its (length staves)) (above (ly:context-parent staff)))
           (set! staves (acons staff its staves))
           (display (format #f "staff ~a ~a ~a ~a ~a\n" number its (ly:context-name staff)
                            (if (ly:context? above) (object-address above) 0)
                            (if (ly:context? above) (ly:context-name above) "-"))
                    (current-error-port))
           its))))
#(define named '())
#(define letters (make-hash-table))
#(define (letter-of pitch)
   (format #f "~a~a" (string-ref "CDEFGAB" (ly:pitch-notename pitch))
           (let ((sign (assv (ly:pitch-alteration pitch) '((0 . "") (1/2 . "#") (-1/2 . "b") (1 . "##") (-1 . "bb")))))
             (if sign (cdr sign) "?"))))
#(define slurs 0)
#(define ((signs number) context)
   (let ((keys '()) (marks '()) (open #f) (starts #f) (stops #f) (told 0)
         (strokes #f) (tied '()) (ties #f) (own '()) (clef #f) (silence "-"))
     (define (now) (ly:moment-main (ly:context-current-moment context)))
     (define (is-little) (not (zero? (ly:moment-grace (ly:context-current-moment context)))))
     (define is-cue (eq? 'CueVoice (ly:context-name context)))
     (define (say what . rest)
       (display (format #f "~a ~a ~a ~a ~a\n" what number (staff-of number context) (now)
                        (string-join (map (lambda (one) (format #f "~a" one)) rest) " "))
                (current-error-port)))
     (define (say-seen what event . rest)
       (apply say what (if (memq 'unseen (ly:event-property event 'tags '())) (cons "heard" rest) rest)))
     (define (wedge way event)
       (say-seen "wedge" event (if (eqv? STOP (ly:event-property event 'span-direction)) "!" way)
                 (in-words (ly:event-property event 'span-text ""))))
     (define (its-name)
       (let ((staff (staff-of number context)))
         (if (not (memv staff named))
             (begin
               (set! named (cons staff named))
               (say "name" (in-words (ly:context-property context 'instrumentName "")) "|"
                    (in-words (ly:context-property context 'shortInstrumentName "")))))))
     (define (finger digit) (format #f "f~a" digit))
     ;; (A skip that takes no time has no length at all.)
     (define (is-silent event)
       (let ((its (ly:event-property event 'length #f))) (if (ly:moment? its) (set! silence (ly:moment-main its)))))
     (define (signs-of event kind property)
       (filter-map (lambda (one) (and (memq kind (ly:event-property one 'class)) (ly:event-property one property #f)))
                   (ly:event-property event 'articulations)))
     (make-performer
      (listeners
       ((note-event performer event)
        (let ((pitch (ly:event-property event 'pitch))
              (moved (ly:context-property context 'instrumentTransposition)))
          (if (ly:pitch? pitch)
              (let ((key (+ 60 (ly:pitch-semitones pitch) (if (ly:pitch? moved) (ly:pitch-semitones moved) 0))))
                ;; (What stands at one note of a chord is not told by itself.)
                (set! keys (cons (cons key (append (signs-of event 'articulation-event 'articulation-type)
                                                   (map finger (signs-of event 'fingering-event 'digit))))
                                 keys))
                (if (is-little)
                    (begin (say "little" key (ly:moment-main (ly:event-property event 'length)))
                           (say "early" key (ly:moment-grace (ly:context-current-moment context)))))
                (if (integer? key)
                    (let ((its (+ (* 12 (staff-of number context)) (modulo key 12)))
                          (letter (letter-of (if (ly:pitch? moved) (ly:pitch-transpose pitch moved) pitch))))
                      (if (not (equal? letter (hashv-ref letters its (vector-ref '#("C" #f "D" #f "E" "F" #f "G" #f "A" #f "B") (modulo key 12)))))
                          (begin (hashv-set! letters its letter) (say "letter" key letter)))))
                (if (pair? (signs-of event 'tie-event 'class)) (set! own (cons key own)))))))
       ((tie-event performer event) (set! ties #t))
       ((tremolo-event performer event) (set! strokes (ly:event-property event 'tremolo-type #f)))
       ((fingering-event performer event)
        (let ((digit (ly:event-property event 'digit #f)))
          (if (and digit (pair? keys)) (set-cdr! (car keys) (cons (finger digit) (cdar keys))))))
       ((articulation-event performer event)
        (let ((name (ly:event-property event 'articulation-type #f)))
          (if name (set! marks (cons name marks)))))
       ((rest-event performer event) (is-silent event))
       ((skip-event performer event) (is-silent event))
       ((multi-measure-rest-event performer event) (is-silent event))
       ;; (Over a rest of whole bars a sign is an event of its own, and a fermata was a text there once.)
       ((multi-measure-articulation-event performer event)
        (let ((name (ly:event-property event 'articulation-type #f)))
          (if name (set! marks (cons name marks)))))
       ((multi-measure-text-event performer event)
        (if (string-contains (in-words (ly:event-property event 'text)) "fermata") (set! marks (cons 'fermata marks))))
       ((slur-event performer event)
        (if (eqv? START (ly:event-property event 'span-direction)) (set! starts #t) (set! stops #t)))
       ((phrasing-slur-event performer event)
        (say "phrase" (if (eqv? START (ly:event-property event 'span-direction)) "begins" "ends")))
       ((trill-span-event performer event)
        (say "trill" (if (eqv? START (ly:event-property event 'span-direction)) "begins" "ends")))
       ((text-span-event performer event)
        (say "stretch" (if (eqv? START (ly:event-property event 'span-direction)) "begins" "ends")))
       ((sustain-event performer event)
        (say "pedal" (if (eqv? START (ly:event-property event 'span-direction)) "down" "up")))
       ((arpeggio-event performer event) (set! marks (cons 'arpeggio marks)))
       ((glissando-event performer event) (set! marks (cons 'glissando marks)))
       ((breathing-event performer event) (say "breath"))
       ((ottava-event performer event) (say "ottava" (ly:event-property event 'ottava-number 0)))
       ((absolute-dynamic-event performer event)
        (say-seen "loud" event (in-words (ly:event-property event 'text))))
       ((crescendo-event performer event) (wedge "<" event))
       ((decrescendo-event performer event) (wedge ">" event))
       ((text-script-event performer event)
        (say-seen "words" event (in-words (ly:event-property event 'text)))))
      ((stop-translation-timestep performer)
       ;; (A slur that never ends is not printed. So each has a number, and those are told that end.)
       (if (and stops open)
           (begin (display (format #f "joined ~a\n" open) (current-error-port)) (set! open #f)))
       (if (and starts (not open)) (begin (set! slurs (1+ slurs)) (set! open slurs)))
       ;; (What stands at a rest, or by itself in a voice that says nothing else.)
       (if (and (null? keys) (pair? marks) (not (is-little))) (apply say "rest" silence (delete-duplicates marks)))
       (if (and (pair? keys) (not (is-little)))
           (let ((before tied)
                 (its (list (ly:context-property context 'clefGlyph "-") (ly:context-property context 'clefPosition 0)
                            (ly:context-property context 'clefTransposition 0))))
             (its-name)
             (if (not (equal? its clef)) (begin (set! clef its) (apply say "clef" its)))
             (for-each
              (lambda (one)
                (let ((is-tail (memv (car one) before)))
                  (if (or open is-tail is-cue strokes (pair? marks) (pair? (cdr one)) (< told 12))
                      (apply say "note" (car one)
                             (append (if open (list (format #f "on~a" open)) '()) (if is-tail '("tail") '())
                                     (if is-cue '("cue") '())
                                     (delete-duplicates (append marks (cdr one)))
                                     (if strokes (list (format #f "x~a" strokes)) '()))))
                  (set! told (1+ told))))
              keys)
             (set! tied (if ties (map car keys) own))))
       (set! keys '()) (set! marks '()) (set! starts #f) (set! stops #f) (set! strokes #f) (set! ties #f)
       (set! own '())))))
% A sung word that goes on with the next note has a hyphen on the page, and none in a note file. And
% nothing there says who sings: the words stand by themselves. Here they know the voice they belong to.
#(define ((goes-on number) context)
   (let ((text #f) (is-open #f))
     (make-performer
      (listeners
       ((lyric-event performer event) (set! text (in-words (ly:event-property event 'text ""))))
       ((hyphen-event performer event) (set! is-open #t)))
      ((stop-translation-timestep performer)
       (if text
           (let ((now (ly:moment-main (ly:context-current-moment context)))
                 (voice (ly:context-property context 'associatedVoiceContext #f)))
             (if (ly:context? voice)
                 (display (format #f "sung ~a ~a ~a ~a\n" number (staff-of number voice) now text) (current-error-port)))
             (if is-open (display (format #f "hyphen ~a ~a ~a\n" number now text) (current-error-port)))))
       (set! text #f) (set! is-open #f)))))
% The names of chords above a line are notes of their own in a note file, and nothing says that they are names.
#(define ((chords number) context)
   (let ((notes '()))
     (define (flag event name) (if (eq? #t (ly:event-property event name #f)) name ""))
     (make-performer
      (listeners
       ((note-event performer event)
        (let ((pitch (ly:event-property event 'pitch)))
          (if (ly:pitch? pitch)
              (set! notes (cons (format #f "~a:~a:~a:~a~a" (ly:pitch-octave pitch) (ly:pitch-notename pitch)
                                        (ly:pitch-alteration pitch) (flag event 'bass) (flag event 'inversion))
                                notes))))))
      ((stop-translation-timestep performer)
       (if (pair? notes)
           (display (format #f "chord ~a ~a ~a\n" number (ly:moment-main (ly:context-current-moment context))
                            (string-join (reverse notes) " "))
                    (current-error-port)))
       (set! notes '())))))
% Where the music goes back to a sign, a bar goes on as it did there the first time, wherever the
% ending before it stopped.
#(define (as-the-first-time)
   (let ((first #f))
     (make-music 'ApplyContext 'procedure
       (lambda (context)
         (let ((clock (ly:context-property-where-defined context 'measurePosition)))
           ;; (Where a piece begins with it, nobody counts yet.)
           (cond ((not (ly:context? clock)) (set! first ZERO-MOMENT))
                 (first (ly:context-set-property! clock 'measurePosition first))
                 (else (set! first (ly:context-property clock 'measurePosition)))))))))
#(define (going-back types music)
   (unfold-repeats types
     (music-map
      (lambda (m)
        (if (eq? 'VoltaRepeatedMusic (ly:music-property m 'name))
            (set! (ly:music-property m 'element)
                  (make-sequential-music (list (as-the-first-time) (ly:music-property m 'element)))))
        m)
      music)))
unfoldRepeats = #(define-music-function (types music) ((symbol-list-or-symbol? '()) ly:music?)
                   (going-back types music))
% A note without a sign for its octave is the one nearest to the note before. Behind two voices that
% was the last note of the first voice in LilyPond 1.8, and is the last voice's now. A few sources
% ask for the old way. Nothing complains that it is gone, but octaves are wrong then.
#(define (as-in-1-8)
   (hashq-set! music-name-to-property-table 'SimultaneousMusic
     (acons 'to-relative-callback
            (lambda (music pitch)
              (let ((first-end #f))
                (fold (lambda (voice before)
                        (let ((end (ly:make-music-relative! voice before)))
                          (if (not first-end) (set! first-end end))
                          end))
                      pitch (ly:music-property music 'elements))
                (or first-end pitch)))
            (hashq-ref music-name-to-property-table 'SimultaneousMusic))))
% LilyPond puts a tag of its own on the music of two players who share a staff. Where a source keeps
% only what has the source's tag, or none, both of them were gone without a word.
#(let ((as-before make-directed-part-combine-music))
   (set! make-directed-part-combine-music
         (lambda rest
           (music-map
            (lambda (m)
              (if (memq '$partCombine (ly:music-property m 'tags)) (set! (ly:music-property m 'tags) '()))
              m)
            (apply as-before rest)))))
% Two notes that tremble become two long ones in a note file, unless each stroke is written out. What
% stands at them ("p", a slur, "Andante") stands at the first stroke, and does not come with every one.
#(define (is-said m)
   (any (lambda (type) (music-is-of-type? m type)) '(post-event tempo-change-event mark-event)))
#(define (stroke-by-stroke music)
   (music-map
    (lambda (m)
      (if (music-is-of-type? m 'tremolo-repeated-music)
          (let* ((first (ly:music-property m 'element))
                 (next (music-filter (lambda (one) (not (is-said one))) (ly:music-deep-copy first))))
            (make-sequential-music
             (cons first (map (lambda (i) (ly:music-deep-copy next))
                              (iota (1- (ly:music-property m 'repeat-count 1)))))))
          m))
    music))
% Some letters and wedges are only there for the sound: their typist made them invisible on the page. In
% a note file nothing is ever visible, so they are looked for before: those that such an order goes for
% get a tag, from the order on until it is taken back, or for the next note where it stands there once.
#(define hideable '((AbsoluteDynamicEvent . DynamicText) (CrescendoEvent . Hairpin) (DecrescendoEvent . Hairpin)
                    (TextScriptEvent . TextScript)))
#(define (mark-unseen music)
   (define (is-hiding m)
     (let ((path (ly:music-property m 'grob-property-path)) (value (ly:music-property m 'grob-value)))
       (case (if (pair? path) (car path) (ly:music-property m 'grob-property))
         ((stencil) (if (not value) 'yes 'no))
         ((transparent) (if (eq? #t value) 'yes 'no))
         (else #f))))
   ;; What comes back is what is invisible behind the music: names of what is drawn, and which of them only once.
   (define (walk m hidden)
     (let ((name (ly:music-property m 'name)) (element (ly:music-property m 'element))
           (elements (ly:music-property m 'elements)) (signs (ly:music-property m 'articulations))
           (symbol (ly:music-property m 'symbol)))
       (define (without which) (filter (lambda (one) (not (eq? (car one) which))) hidden))
       (cond
        ((eq? 'OverrideProperty name)
         (case (is-hiding m)
           ((yes) (cons (cons symbol (eq? #t (ly:music-property m 'once))) (without symbol)))
           ((no) (without symbol))
           (else hidden)))
        ((eq? 'RevertProperty name) (if (is-hiding m) (without symbol) hidden))
        (else
         (let ((drawn (assq name hideable)))
           (if (and drawn (assq (cdr drawn) hidden))
               (set! (ly:music-property m 'tags) (cons 'unseen (ly:music-property m 'tags)))))
         (if (pair? signs) (for-each (lambda (one) (walk one hidden)) signs))
         (let ((behind
                (cond
                 ((memq name '(SimultaneousMusic EventChord)) (for-each (lambda (one) (walk one hidden)) elements) hidden)
                 (else (fold walk (if (ly:music? element) (walk element hidden) hidden) elements)))))
           (if (and (memq name '(NoteEvent EventChord RestEvent SkipEvent SkipMusic MultiMeasureRestMusic)))
               (filter (lambda (one) (not (cdr one))) behind)
               behind))))))
   (walk music '())
   music)
#(define (is-unfolded music)
   (let ((is-so #f))
     (music-map (lambda (m) (if (eq? 'UnfoldedRepeatedMusic (ly:music-property m 'name)) (set! is-so #t)) m) music)
     is-so))
#(define scores 0)
#(define (written-down score kind midis goes-back)
   (let* ((number (begin (set! scores (1+ scores)) scores))
          ;; (A bar that is printed as "the same again" makes no sound in a note file.)
          (music (unfold-repeats 'percent (stroke-by-stroke (mark-unseen (ly:score-music score)))))
          (word (make-music 'LyricEvent 'duration (ly:make-duration 7) 'text (format #f "score ~a" number)))
          (whole (ly:make-score
                  (make-simultaneous-music
                   (list (if goes-back
                             (music-map (lambda (m) (set! (ly:music-property m 'length) '()) m)
                                        (going-back '() music))
                             music)
                         (context-spec-music word 'Lyrics "which score"))))))
     (display (format #f "kind ~a ~a\n" number kind) (current-error-port))
     (if (module? (ly:score-header score)) (ly:score-set-header! whole (ly:score-header score)))
     (for-each
      (lambda (def)
        (let ((own (ly:output-def-clone def)))
          (ly:output-def-set-variable! own 'Score
            (ly:context-def-modify (ly:output-def-lookup own 'Score)
                                   #{ \with { \consists #(bar-lines number) } #}))
          (for-each
           (lambda (name)
             (let ((voice (ly:output-def-lookup own name)))
               (if (ly:context-def? voice)
                   (ly:output-def-set-variable! own name
                     (ly:context-def-modify voice #{ \with { \consists #(signs number) } #})))))
           '(Voice TabVoice CueVoice DrumVoice MensuralVoice PetrucciVoice VaticanaVoice KievanVoice
             GregorianTranscriptionVoice Dynamics))
          (ly:output-def-set-variable! own 'Lyrics
            (ly:context-def-modify (ly:output-def-lookup own 'Lyrics)
                                   #{ \with { \consists #(goes-on number) } #}))
          (ly:output-def-set-variable! own 'ChordNames
            (ly:context-def-modify (ly:output-def-lookup own 'ChordNames)
                                   #{ \with { \consists #(chords number) } #}))
          (if is-plucked
              (for-each
               (lambda (name)
                 (let ((voice (ly:output-def-lookup own name)))
                   (if (ly:context-def? voice)
                       (ly:output-def-set-variable! own name
                         (ly:context-def-modify voice #{ \with { \consists #(at-hand number) } #})))))
               '(Voice TabVoice CueVoice)))
          (ly:score-add-output-def! whole own)))
      midis)
     whole))
% Many typists wrote a piece twice: once for the page, and once for the sound, with trills in small notes
% and with letters that nobody is to see. So the version for the page is written down as well, in its own
% file: "kind" says which is which. It goes back where the other one does, and as fast.
#(define pages '())
#(define sound-defs #f)
#(define sound-goes-back #f)
#(define (as-played score handle)
   (define (defs kind)
     (filter (lambda (def) (eq? kind (ly:output-def-lookup def 'output-def-kind #f))) (ly:score-output-defs score)))
   (define (page-too one) (handle (written-down one "page" sound-defs (or goes-back sound-goes-back))))
   (if (not (ly:score-error? score))
       (let ((midis (defs 'midi)) (is-seen (pair? (defs 'layout))))
         (cond
          ((pair? midis)
           (set! sound-defs midis)
           (set! sound-goes-back (is-unfolded (ly:score-music score)))
           (for-each page-too (reverse pages))
           (set! pages '())
           (handle (written-down score (if is-seen "both" "sound") midis goes-back)))
          (asks (handle (written-down score "both" (list (ly:parser-lookup '$defaultmidi)) goes-back)))
          (sound-defs (page-too score))
          (else (set! pages (cons score pages)))))))
#(let ((as-before toplevel-score-handler))
   (set! toplevel-score-handler (lambda (score) (as-played score as-before))))
#(let ((as-before book-score-handler))
   (set! book-score-handler (lambda (book score) (as-played score (lambda (s) (as-before book s))))))
#(let ((as-before bookpart-score-handler))
   (set! bookpart-score-handler (lambda (part score) (as-played score (lambda (s) (as-before part s))))))
"""
# The pieces for an instrument that is held like a guitar, by their title and by who plays in them.
PLUCKED = re.compile(r"\bguit|\blute\b|vihuela", re.IGNORECASE)
# The same number stands in src/engine/songs/pack.ts.
SLICES = 40
LANES = 3
# These sources give LilyPond no speed in numbers, and it plays such a piece at 60 quarter notes a
# minute, whatever its page says. Others name a speed that suits a computer, a quarter or a third faster
# than people play the piece, or slower. So here are speeds in quarter notes a minute: the mark that is
# printed on the page as a mere text ("Adagio, a quarter = 66"), or the one at which a well-known piece
# takes as long as it does on records, or a usual one for the word on the page ("Allegretto", "Lent et
# douloureux"), or else for music of its kind. A list has one speed for each file of the piece.
# Where a piece changes its speed on the way and the source says so only in words ("Adagio", and then
# "Presto"), all of its speeds stand here, each with the quarter note behind which it begins.
# (931 is Für Elise for two guitars. Its source names 48, hides that on the page, and takes the
# music from the page for the piano, which has 72. In 35 and 36 the source says 7 for 70, in 351 it
# counts eighths as quarters, in 2202 half notes. And some name their speed where LilyPond does not look.)
SPEEDS = {
    "3": [None, None, 94], "22": 48, "23": 100, "25": [102, None, 164],
    "29": [{0: 90, 480: 50, 488: 90}, 28, 84], "35": 140, "36": 140, "37": 72, "38": 70, "39": 66, "45": 84,
    "50": 72, "51": 74, "61": 116, "68": 80, "81": 50, "84": 160, "99": [72, 160, None, 144, 88, 100, 52],
    "107": 63, "108": 126, "145": 70, "149": {0: 60, 40: 144}, "157": 108, "159": 56, "160": {0: 112, 147: 60},
    "164": 112, "171": 66, "172": 48, "175": 62, "189": 64, "199": 50, "200": 52, "205": 84, "209": 96,
    "210": {0: 108, 105: 50, 110: 108, 369: 50, 374: 108}, "211": 112, "213": 66,
    "236": {0: 126, 115.5: 56, 128.5: 80, 176.5: 126, 288.5: 56, 304.5: 80, 348.5: 138, 640.5: 84,
        1084.5: 126, 1174.5: 100, 1346.5: 66}, "244": 74, "246": 42, "247": 42, "249": [80, 64, 124], "252": 36,
    "254": 84, "256": 60, "257": 66, "259": 51, "260": 86, "266": 132, "268": 92, "276": [54, 168, 160],
    "284": 44, "288": 48, "295": 30, "298": [{0: 100, 24: 50}, 130, {0: 30, 32: 130, 84: 30}, 170, 240, 75], "301": [97, 41, 130], "302": 60, "303": {0: 54, 40: 104, 92: 58},
    "309": 94, "310": [None, None, 64], "314": 38, "316": 100,
    "336": [{0: 42, 45: 104, 129: 54, 186: 88, 216: 48, 225: 44, 283.5: 90}, {0: 33, 10: 120, 16: 33,
        30: 120, 36: 33, 60: 120, 66: 33, 76: 120, 82: 33}, 134], "337": [None, 40, 112, 132],
    "341": {0: 57, 182: 120, 310: 100, 376.5: 104, 412.5: 66, 428.5: 54, 454.5: 42, 476.5: 57}, "344": 34,
    "345": 80, "350": [{0: 90, 420: 112}, None, 72.5], "351": [76, 38, {0: 75, 150: 42, 178.5: 88}], "352": 80,
    "354": 60, "357": 30, "358": 204, "364": 150, "366": 42, "368": 52, "372": 72, "373": 40, "407": 140,
    "411": 58, "421": [None, 46, 104, None, 150, 86, 98], "422": 66, "426": 88, "429": 96, "430": 84, "431": 76,
    "432": 84, "439": 84, "441": 150, "446": 50, "454": 72, "455": 63, "456": 63, "457": 80, "458": 108,
    "459": 102, "461": 29, "463": {0: 126, 630: 90, 642: 126}, "468": 46, "470": 66, "471": 66, "472": 36,
    "473": 64, "474": [None, 76, 124, 36, 144, 168],
    "475": [None, 138, None, 74, *[None] * 3, 60, None, 48, None, None, 50, None, {0: 176, 188: 72,
        290: 176}, {0: 134, 453: 120, 645: 88}], "484": 120, "486": 40, "487": 176, "494": 44,
    "499": [None, 33, None], "500": 48, "509": 55, "511": 126,
    "518": [{0: 42, 104: 72}, 52, 124, 36, None, None, 96] * 2, "521": 72, "535": 64, "548": 120,
    "571": [None, 168, {0: 60, 164: 40, 196: 84}], "580": 52, "582": 94, "584": 68, "587": 66, "590": 84,
    "591": 66, "601": 66, "602": [{0: 36, 28: 56, 116: 100}, 56], "605": 90, "606": 100, "607": 92, "611": 69,
    "612": [128, None, 140, 284], "614": 54, "615": 74, "616": 72, "617": 66, "618": 68, "620": 128, "633": 72,
    "635": {0: 116, 240: 58}, "636": 78, "640": 62, "641": 66, "647": 84, "648": 116, "649": 100, "651": 70,
    "652": [42, None, None, 150], "654": [56, *[None] * 3], "674": [32, None, None], "676": 56, "678": 104,
    "682": 96, "689": 50, "697": 80, "706": 32, "708": 34, "711": [None, 72, None], "713": 40, "714": 48,
    "739": 124, "740": 184, "742": 45, "745": 114, "753": 48, "754": 60, "755": 42, "756": 29, "777": 112,
    "778": 210, "779": {0: 166, 453: 60, 457: 166}, "794": 96, "803": 176, "804": [None, 56, None], "806": 34,
    "810": 64, "894": 85, "898": 76, "900": 136, "906": 134, "912": 70, "913": 144,
    "922": {0: 32, 53: 284, 444.75: 84, 451.75: 284, 1151.5: 84, 1158.5: 284, 2435.5: 84, 2443.5: 284,
        2990.5: 72, 3022.5: 284}, "923": {0: 252, 1931.5: 90, 1943.5: 252, 1956: 90, 1968: 252}, "925": 80,
    "929": [82, 90, 90, 90, 98, 90, 82, 90, 90, 104, 98, 94, 84, 94, 78, 90, 98, 92, 88, 78], "931": 72,
    "934": {0: 92, 416: 200, 637: 92}, "941": 192, "942": 66, "943": 78, "949": 120, "953": 56,
    "954": [68, None], "956": 56, "972": {0: 168, 63.5: 56, 89.5: 144, 113: 200}, "978": 72, "979": 52,
    "980": 100, "981": 80, "982": 88, "983": 72, "986": 44, "989": 160, "995": 84, "996": 108, "997": 29,
    "999": 40, "1001": 62, "1003": 88, "1007": 56, "1008": {0: 78, 325.75: 44, 357.75: 56, 402.375: 126},
    "1009": 66, "1010": 66, "1013": 92, "1014": 120, "1015": 92, "1016": 92, "1017": 84, "1019": 88, "1020": 88,
    "1022": {0: 34, 65.375: 128, 207.375: 104, 217.125: 46, 220.875: 128, 411.375: 104, 421.125: 46,
        424.875: 128, 675.375: 104, 685.125: 46, 689.125: 128, 706.375: 104, 729.375: 128},
    "1024": {0: 88, 503: 138, 716: 50, 733.75: 138}, "1025": [{0: 44, 104: 96}, 44, 44],
    "1026": [None, 38, 134, 38, 134], "1029": 50, "1031": 96, "1032": 92, "1034": 84, "1037": 76, "1040": 60,
    "1042": [None, 98], "1043": [76, 116], "1044": [None, 96], "1050": 104, "1052": 78, "1053": 27, "1054": 28,
    "1057": 69, "1080": [74, None, 114, 42, 126, 180], "1081": 32, "1089": 36, "1131": 52,
    "1171": {0: 66, 87: 54, 183: 66}, "1172": 34, "1174": 20, "1183": 42, "1188": 118, "1194": 100, "1201": 30,
    "1212": 120, "1213": 52, "1214": 160, "1215": 103.5, "1216": {0: 240, 492: 48, 603.25: 240}, "1217": 184,
    "1218": {0: 48, 151: 120, 234: 126, 340: 48, 362.5: 120, 394: 126}, "1220": 100, "1232": 110, "1234": 84,
    "1259": 150, "1266": [None, None, 120], "1269": 50, "1274": 104, "1275": 110, "1277": 216, "1278": 104,
    "1286": 80, "1301": 104, "1305": 108, "1308": 52, "1322": 72, "1362": 88, "1373": 70, "1377": 46,
    "1382": 120, "1383": 36, "1384": 88, "1385": 72, "1386": 69, "1387": 168, "1390": 100,
    "1395": [40, *[None] * 3], "1396": [40, *[None] * 4], "1397": [60, *[None] * 3], "1398": 126,
    "1399": {0: 132, 52: 69, 66: 56, 104: 60, 205.5: 96, 309.5: 108, 424.5: 116, 456: 108, 570.5: 126},
    "1400": {0: 84, 48: 120, 76.5: 80, 240: 153, 304: 168, 401.5: 48, 529.5: 56, 700.5: 88, 821.5: 108,
        889.5: 132, 1041.5: 56}, "1401": {0: 63, 100: 112},
    "1402": {0: 60, 36: 208, 144: 60, 337.5: 138, 401.5: 96, 605.5: 112}, "1404": 96, "1405": 88, "1407": 108,
    "1411": 50, "1412": 88, "1413": 80, "1416": 88, "1419": 30, "1420": 80, "1422": 76, "1423": 63, "1424": 116,
    "1425": {0: 120, 192.5: 160}, "1426": 56, "1427": 40, "1429": 24, "1430": 66, "1431": 66, "1432": 66,
    "1433": 66, "1434": 66, "1435": 66, "1436": 66, "1437": {0: 38, 306.5: 48, 326.5: 38}, "1438": 72,
    "1439": 120, "1440": 66, "1441": 66, "1442": 66, "1443": 66, "1444": 66, "1445": 66, "1447": 66, "1448": 40,
    "1449": 24, "1451": 66, "1452": 66, "1453": 66, "1454": 66, "1455": 76, "1456": 36, "1457": 84, "1458": 34,
    "1459": {0: 60, 96: 150, 252: 60}, "1466": 138, "1467": 28, "1468": 126, "1469": 116, "1470": 76,
    "1471": 138, "1472": 116, "1473": 112, "1474": 184, "1475": 108, "1476": 108, "1477": 72, "1480": 132,
    "1481": 112, "1482": 112, "1483": 168, "1484": 102, "1485": 108, "1486": 72, "1494": 126, "1496": 112,
    "1497": [60, 54, 76, 44, 112, 112], "1498": 168, "1499": 102, "1500": 132, "1501": 112, "1502": 112,
    "1503": 24, "1504": 116, "1505": 80, "1506": 144, "1507": 144, "1508": 102, "1511": 138, "1512": 104,
    "1513": 108, "1514": {0: 138, 80: 132, 539: 184, 999: 192, 1047: 200}, "1515": 54,
    "1516": {0: 46, 160: 60, 301: 44, 308: 42}, "1517": {0: 132, 38: 186, 62: 132, 100: 186, 124: 132},
    "1518": {0: 108, 288: 40, 423: 120, 907: 138}, "1519": {0: 184, 208: 58, 253: 76, 367: 48, 400: 160},
    "1527": [72, 104, 60, 126], "1528": [72, 104, 60, 126], "1530": 126, "1533": 104, "1534": 29, "1536": 58,
    "1537": 80, "1540": 80, "1541": 80, "1542": 80, "1543": 72, "1544": 72, "1548": 32, "1550": 45, "1552": 140,
    "1556": {0: 42, 123.5: 56, 160: 144, 202: 42}, "1557": 80, "1561": 38, "1563": 54, "1572": 120, "1573": 92,
    "1576": 76, "1579": 30, "1580": 54, "1582": 31, "1583": 100, "1584": 82, "1586": 32, "1587": 31, "1588": 96,
    "1590": 52, "1591": 84, "1592": 82, "1593": 88, "1594": 63, "1595": 92, "1596": 42, "1597": 86, "1599": 100,
    "1600": 138, "1601": 60, "1602": 104, "1603": 52, "1606": 112, "1616": 56, "1620": 72, "1622": 66,
    "1627": 72, "1635": [None, 41, 120], "1636": 96, "1641": 76, "1644": [None, 76, None, None], "1647": 60,
    "1650": 54, "1653": 144, "1654": 72, "1662": 76, "1665": 84, "1667": 69, "1671": 84, "1672": 84,
    "1673": 104, "1676": 104, "1679": 63, "1680": [98, 54, 102], "1682": 104, "1689": 122,
    "1692": [60, 126, 84, 200], "1700": 56, "1708": 52, "1709": 72, "1731": 54, "1733": [54, 92, 56, 108],
    "1738": 66, "1741": 62, "1742": 60, "1744": 44, "1745": 63, "1770": 112, "1776": 84, "1777": 96, "1778": 66,
    "1780": {0: 46, 12: 76, 506.0625: 66, 516: 44, 530.0625: 96, 543: 56, 560: 40}, "1781": [108, 72, 108],
    "1794": 42, "1814": {0: 66, 72: 52, 246: 88, 594: 78}, "1832": 96, "1835": 80, "1842": 80, "1843": 66,
    "1855": [88, 144, 144], "1856": [120, 112], "1857": [116, 84], "1873": 44, "1879": 48, "1889": 88,
    "1890": 72, "1892": {0: 180, 1728: 108}, "1894": 96, "1896": 80, "1898": 69, "1901": [None, 46, None, None],
    "1935": [*[None] * 3, 136, *[None] * 3, 42], "1937": {0: 192, 277: 66}, "1951": 56, "1955": 84, "1958": 48,
    "1990": 80, "2000": 96, "2033": {0: 42, 54: 150, 170: 42}, "2049": 72, "2057": 152, "2066": 80, "2067": 70,
    "2068": 138, "2070": 37, "2072": 144, "2074": 54, "2074b": 54, "2075": 72, "2076": 112, "2077": 112,
    "2082": 112, "2083": 138, "2089": [66, 92], "2102": 68, "2114": [None, 50, *[None] * 4, 112],
    "2121": [None, 84, 54, None, None], "2131": 76, "2137": 80, "2157": 180, "2158": 108, "2174": 76,
    "2190": 90, "2195": 84, "2196": 72, "2198": 146, "2200": 58, "2202": 200, "2204": 84,
    "2208": [{0: 120, 163: 76, 179: 120, 183: 76, 191: 120, 197: 76, 207: 120, 233: 138, 271: 120, 323: 76,
        331: 120, 415: 76, 423: 120, 431: 76, 439: 120, 443: 72}, {0: 140, 190.5: 112, 295.5: 140, 471: 112,
        549: 140}], "2213": [140, None, 36, None, 136], "2221": 98, "2223": 58,
    "2224": [126, 24, None, 80, None, None, 104] * 2, "2225": 54, "2226": 46, "2228": 108, "2232": 30,
    "2233": 62, "2236": 104, "2238": 104,
}  # fmt: skip


# In these the signs for going back stand in one staff only. LilyPond would send that staff back and
# leave the others where they are, so the endings are played one after the other, as they are typed.
# (Every track of a piece has to grow by the same length. Look at it when a new one has endings.)
ONE_STAFF = set(
    "141 157 162 165 202 203 214 222 224 225 228 229 230 365 369 412 434 443 510 586 610 652 789 851 "
    "1541 1542 1543 1719 1733 2178".split()
)
# And here only the sources that are not taken say that it goes back.
GOES_BACK = {"2157"}
# Here the version for the sound has everything that comes again written out, verse after verse, and still
# the signs for going back stand in it. Whoever followed them would sing each verse twice.
WRITTEN_OUT = set("571 613 650 681 692 1001 1545 1546 1547 1552 1555 1558 1560 1581 1589".split())
# Of these the library has a source for each player and one for the whole, and whoever wants to hear
# such a piece wants it whole. (Of Dvořák's Seventh only the players' sources ask for notes. In the
# others the parts of a clarinet or a horn are written in another key, and are not found in the whole. Of the
# Christmas concerto by Corelli the source for the sound stops behind the first violin of the second movement.)
WHOLE = {
    "298": "score.ly", "459": "combined-score.ly", "1643": "JPSFotFConductorTransposed.ly", "1901": "DvorakSYMPH7_conductor.ly",
    "2157": "TenthRegScore.ly",
}  # fmt: skip


# What the parts of a piece are called, where all of its files carry the name of the whole. (The
# source has these in French, Latin and Italian, under the titles of its pages.)
NAMES = {
    "475": [
        "Promenade", "Gnomus", "Promenade II", "The Old Castle", "Promenade III",
        "Tuileries (Children Quarrel after Play)", "Bydlo", "Promenade IV", "Ballet of the Chicks in Their Shells",
        "Two Jews, One Rich and the Other Poor", "Promenade V", "Limoges. The Market (The Great News)",
        "Catacombs. A Roman Tomb", "With the Dead in a Dead Language", "The Hut on Fowl's Legs (Baba Yaga)",
        "The Great Gate of Kiev",
    ],
    "1026": [
        "Allegro", "Andantino, the flute alone", "Rondeau, the flute alone", "Andantino, the harp alone",
        "Rondeau, the harp alone",
    ],
}  # fmt: skip

# Bach wrote his fifth suite for a cello whose highest string is a tone lower, and here it stands as it is
# written: whatever lies on that string sounds a tone lower. As it sounds it is there as well (518).
# (src/engine/songs/pieces.ts leaves it out too.)
LEFT_OUT = {"2219"}
# LilyPond's files play no trill. So the typists of these wrote them out in small notes, in a version of
# the piece that is only heard. The app plays trills itself: here it takes the version for the page.
# (Not of 1553 and 1554, where a clarinet or a horn has the notes on the page that it reads and not those
# that it sounds, and not of 1546 and 1547, whose two players have a page each: what is odd there is in MENDED.)
# And of some the version for the sound lacks what the page has: singers (442), two verses of four (1578), the
# bass (1642), the time (1685).
PRINTED = set(
    "442 451 475 536 549 639 726 729 755 756 774 775 849 850 900 908 932 977 1135 1189 1192 1193 1194 1195 "
    "1196 1210 1328 1378 1550 1556 1557 1578 1579 1580 1582 1584 1586 1588 1642 1685 1688 1959 2016 2020 "
    "2045 2168 2176 2191 2195 2220 2227 2234".split()
)
# Who reads other notes than those that sound, where the source says nothing of it: by how many half steps,
# and which sound he has, by what is printed in front of his staff.
SOUNDS = {
    "2157": {
        "Flute": (0, 73), "Oboe": (0, 68), "Bassoon": (0, 70), "Eb Clarinet": (3, 71), "Clarinet": (-2, 71),
        "Bass Clarinet": (-14, 71), "Alto Sax": (-9, 65), "Tenor Sax": (-14, 66), "Baritone Sax": (-21, 67),
        "Trumpet": (-2, 56), "Solo Cornet": (-2, 56), "Cornet": (-2, 56), "Horn": (-7, 60), "Trombone": (0, 57),
        "Euphonium": (0, 58), "Basses": (0, 58), "Timpani": (0, 47), "Bells": (24, 9),
    },
}  # fmt: skip
# What a source has wrong, by the number of its staff among those with notes, or by its name there: by how many
# half steps it sounds away from what is written, or what the staff is called.
STAVES = {
    "1": {1: -12, 2: -12, 3: -12, 4: -12},
    "198": {"alt": -12, "tenor": 12},
    "251": {"monostatos": -12},
    "298": {0: "Violin 1", 1: "Violin 2", 2: "Viola", 3: "Cello"},
    "581": {"basseI": "Viola da gamba 1", "basseII": "Viola da gamba 2", "bassec": "Basso continuo"},
    "758": {"left": "Right hand", "right": "Left hand"},
    "940": {0: "Choir"},
    "1160": {"vIII": 12},
    "1940": {0: "Tenor 1", 1: "Tenor 2", 2: "Bass 1", 3: "Bass 2", 4: "Violoncello e Basso"},
    "2121": {"tenFiveVoice": 12},
    "2158": {5: "Solo soprano 1", 6: "Solo soprano 2", 7: "Solo alto", 8: "Solo bass"},
}  # fmt: skip
# (But the ballet of the chicks is printed in two halves, and only the version that is heard has it whole.)
AS_HEARD = {"475": {"11": "sound", "12": "sound", "13": "page"}}
# The source that comes first, where it is not the one that is called like the piece.
FIRST = {"1026": "DirectorScore.ly"}


def natural(name):
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", name)]


def wanted():
    """The pieces that may come with the app: their line in the catalogue, and the sources to be run."""
    library = ""
    numbers = set()
    for line in open(CATALOGUE, encoding="utf8"):
        line = line.rstrip("\n")
        if line.startswith("@"):
            library = line[1:].split(" ")[0]
            continue
        if library != "mutopia" or not line:
            continue
        title, by, place, number, licence, _, players, typist = (line.split("\t") + [""] * 8)[:8]
        # Now and then two pieces have one number, and one has none. src/engine/songs/pieces.ts does the same.
        if number in numbers:
            number += "b"
        number = number or "0"
        numbers.add(number)
        if licence not in WANTED or number in LEFT_OUT:
            continue
        folder = os.path.join(CLONE, "ftp", place)
        files = [os.path.join(at, n) for at, _, names in os.walk(folder) for n in names if n.endswith(".ly")]
        texts = [open(path, encoding="utf8", errors="replace").read() for path in files]
        parts = {os.path.basename(m) for text in texts for m in re.findall(r'\\include\s+"([^"]+)"', text)}
        mains = [path for path in files if os.path.basename(path) == WHOLE.get(number, os.path.basename(path))]
        mains = [path for path in mains if os.path.basename(path) not in parts]
        own = FIRST.get(number, os.path.basename(place) + ".ly")
        mains.sort(key=lambda path: (os.path.basename(path) != own, path))
        music = "".join(re.sub(r"%\{.*?%\}|%[^\n]*", "", text, flags=re.S) for text in texts)
        goes_back = "\\alternative" in music and not re.search(r"unfold-?repeats", music, re.I)
        goes_back = (goes_back and number not in ONE_STAFF) or number in GOES_BACK
        yield dict(id=number, title=title, by=by, licence=licence, typist=typist, folder=folder, mains=mains,
                   goes_back=goes_back, is_plucked=bool(PLUCKED.search(f"{title} {players}")), is_organ="Organ" in players)  # fmt: skip


def run(args, at, home, log):
    jail = ["timeout", "240", "unshare", "-n", "setpriv", "--reuid=65534", "--regid=65534", "--clear-groups"]
    return subprocess.run([*jail, "env", f"HOME={home}", *args], cwd=at, stdout=log, stderr=log, check=False)


def complaints(room):
    """How often LilyPond did not understand a source, or found a bar not full where the source says that it is."""
    log = open(os.path.join(room, "log"), encoding="utf8", errors="replace").read()
    # (What it calls a programming error is a doubt about itself, and no matter of the source.)
    return len(re.findall(r"(?<!programming )error: |warning: barcheck failed", log))


def expression(text, at):
    """Where the music ends that begins here: behind a name, or behind the bracket that closes it."""
    depth = 0
    for sign in SIGNS.finditer(text, at):
        if sign[0] in ("{", "<<"):
            depth += 1
        elif sign[0] in ("}", ">>"):
            depth -= 1
        elif sign[0][0] in '%"':
            continue
        if depth <= 0:
            return sign.end()
    return len(text)


def without_stops(text):
    """
    A source of music for the organ in which every line stands once, and where it is written. Typists
    imitate the stops of an organ: in the score that is only heard, a second staff plays the notes of
    another one an octave or a twelfth away, or the pedal alone sounds an octave lower. On a page that
    would be a line that nobody wrote. (Where the only staff with a line plays it higher, the music asks for that:
    a tune in the pedal, with a stop of four feet.)
    """
    heads = [(m[1], m.start(), m.end()) for m in re.finditer(r"^([A-Za-z]+)\s*=", text, re.M)]
    ends = [m.start() for m in re.finditer(r"^\s*\\(?:score|book)", text, re.M)] + [len(text)]
    told = {}
    for name, begin, end in heads:
        till = min(stop for stop in [*(b for _, b, _ in heads), *ends] if stop > begin)
        told[name] = re.sub(r"%\{.*?%\}|%[^\n]*", "", text[end:till], flags=re.S)

    def names(music):
        """The lines that some music is made of, and those that they are made of."""
        found, new = set(), {music}
        while new:
            used = {n for part in new for n in re.findall(r"\\([A-Za-z]+)", part) if n in told and n not in found}
            found |= used
            new = {told[n] for n in used}
        return {n for n in found if re.search(r"(?<![A-Za-z\\])(?!s\d|r\d)[a-z]+[',!?]*\d", told[n])}

    def bare(staff):
        """A staff without its name, its instrument and its brackets."""
        staff = re.sub(r"(\\transpose\s+\S+\s+\S+\s+)?\\set\s+\S+\s*=\s*#?(\"[^\"]*\"|\S+)", "", staff)
        return re.sub(r"\\(new|context)\s+\w+(\s*=\s*\"?\w+\"?)?|[{}<>\s]", "", staff)

    for score in reversed(list(re.finditer(r"\\score\b", text))):
        end = expression(text, score.end())
        piece = text[score.end() : end]
        if "\\midi" not in piece or re.search(r"\\(layout|paper)\b", piece):
            continue
        staves = []
        for head in re.finditer(r"\\(?:new|context)\s+Staff\b(?:\s*=\s*(?:\"[^\"]*\"|[A-Za-z]+))?\s*", piece):
            begins = head.end()
            if more := re.compile(r"\\with\s*(?=\{)").match(piece, begins):
                begins = expression(piece, more.end())
            if more := re.compile(r"\s*" + MOVED.pattern).match(piece, begins):
                begins = more.end()
            staves.append((head.start(), expression(piece, begins)))
        moves = [m for m in MOVED.finditer(piece) if any(a <= m.start() < b for a, b in staves)]
        moves = [(m, expression(piece, m.end())) for m in moves]
        there = piece
        for m, till in reversed(moves):
            there = there[: m.start()] + " " * (till - m.start()) + there[till:]
        written, cuts = names(there), []
        for m, till in moves:
            lines = names(piece[m.end() : till])
            if lines <= written:
                head = re.search(r"(\\(new|context)\s+Voice(\s*=\s*\w+)?\s*)?(\\set\s+\S+\s*=\s*#?\"[^\"]*\"\s*)*$", piece[: m.start()])
                cuts.append((head.start(), till))
            elif m[1] == m[3] and len(m[2]) - 2 * m[2].count(",") > len(m[4]) - 2 * m[4].count(","):
                cuts.append((m.start(), m.end()))
                written |= lines
        played, heard = [], set()
        for begin, till in staves:
            left = piece[begin:till]
            for a, b in reversed(cuts):
                if begin <= a < till:
                    left = left[: a - begin] + left[b - begin :]
            lines = names(left)
            is_moved = MOVED.search(left) is not None
            if (left != piece[begin:till] and lines <= heard) or (lines and not is_moved and bare(left) in played):
                cuts = [cut for cut in cuts if not begin <= cut[0] < till] + [(begin, till)]
            elif not is_moved:
                played.append(bare(left))
                heard |= lines
        for a, b in sorted(cuts, reverse=True):
            piece = piece[:a] + piece[b:]
        text = text[: score.end()] + piece + text[end:]
    return text


def mend(piece, texts):
    """Puts right in the sources of a piece what their typist did not mean."""
    slips = dict.fromkeys(range(len(MENDED.get(piece["id"], []))), 0)
    for path in texts:
        with open(path, encoding="utf8", errors="surrogateescape", newline="") as source:
            text = as_typed = source.read()
        for k in slips:
            text, found = re.subn(*MENDED[piece["id"]][k], text, flags=re.S)
            slips[k] += found
        text = without_stops(text) if piece["is_organ"] else text
        if text != as_typed:
            with open(path, "w", encoding="utf8", errors="surrogateescape", newline="") as source:
                source.write(text)
            texts[path] = text
    if not all(slips.values()):
        raise SystemExit(f"{piece['id']}: a slip that is mended here is not in its source: {slips}")


def way(piece, main, room, asks, goes_back, is_old, name, unknown=()):
    """Has LilyPond read a source in one way, and counts its complaints. Nothing comes back where no notes came."""
    shutil.rmtree(room, ignore_errors=True)
    source = os.path.join(room, "src", os.path.relpath(main, piece["folder"]))
    shutil.copytree(piece["folder"], os.path.join(room, "src"))
    subprocess.run(["chown", "-R", "nobody", room], check=True)
    paths = [os.path.join(at, file) for at, _, names in os.walk(os.path.join(room, "src")) for file in names]
    texts = {p: open(p, encoding="utf8", errors="replace").read() for p in paths if p.endswith((".ly", ".ily", ".lyi"))}
    mend(piece, texts)
    if is_old:
        said = {p: re.search(r'\\version\s*"([\d.]+)', text) for p, text in texts.items()}
        # A part that does not say how old it is, is as old as the source that takes it in.
        age = said[source] or next(filter(None, said.values()), None)
        dated, others = [p for p in texts if said[p]], [p for p in texts if not said[p]]
        with open(os.path.join(room, "converted"), "w") as log:
            # It breaks off where a source asks for the octaves of LilyPond 1.8, or says in an old way how
            # beams lie. The settings above know both by another name. And it writes "c" into sources that
            # say "do", unless they name their language in today's way.
            names = [
                r"s/\(ly:set-option 'old-relative\)/(as-in-1-8)/",
                r"s/(override|revert)-auto-beam-setting/\1-beam-setting/g",
                r's/\\include[[:space:]]*"(italiano|catalan|espanol|portugues|vlaams)\.ly"/\\language "\1"/',
            ]
            run(["sed", "-i", "-E", ";".join(names), *texts], room, room, log)
            if dated:
                run([*CONVERTER, "-e", *dated], room, room, log)
            if others and age:
                run([*CONVERTER, "-e", f"--from={age[1]}", *others], room, room, log)
            run(["sed", "-i", "-z", "-E", ";".join(REPAIRS), *texts], room, room, log)
    settings = os.path.join(room, "settings.ily")
    with open(settings, "w") as out:
        words = "".join(f"{word} = {{}}\n" for word in unknown)
        for sign, is_on in (("asks", asks), ("goes-back", goes_back), ("is-plucked", piece["is_plucked"])):
            out.write(f"#(define {sign} {'#t' if is_on else '#f'})\n")
        out.write(AS_PLAYED + words)
    args = ["lilypond", "-lWARN", "-dno-print-pages", "-dno-point-and-click", f"-dinclude-settings={settings}"]
    with open(os.path.join(room, "log"), "w") as log:
        out = ["-o", os.path.join(room, name), os.path.basename(source)]
        ran = run([*args, *out], os.path.dirname(source), room, log)
    shutil.rmtree(os.path.join(room, "src"))
    # (A source that looks for its own name finds nothing to play under another, and LilyPond is content.)
    came = any(notes(open(p, "rb").read())[0] for p in glob.glob(os.path.join(room, "*.mid*")))
    return complaints(room) + (ran.returncode > 1) if came else None


def make(piece, k, asks):
    """Lets LilyPond read one source in the way that it understands best."""
    room = os.path.join(os.path.abspath(WORK), piece["id"], str(k))
    done, asked, best = os.path.join(room, "done"), os.path.join(room, "asked"), room + ".best"
    if os.path.exists(asked if asks else done):
        return
    fewest = kept = None

    # LilyPond makes its file in any case. But a word that it does not know becomes a silent beat in
    # there, and what the word stood for is missing. So what counts is how often it complains, and
    # how often a bar is not full where the source says that it is.
    def read(*how):
        nonlocal fewest, kept
        count = way(piece, piece["mains"][k], room, asks, *how)
        if count is not None and (fewest is None or count < fewest):
            fewest, kept = count, how
            shutil.rmtree(best, ignore_errors=True)
            os.rename(room, best)
        return count

    for goes_back in [True, False] if piece["goes_back"] else [False]:
        # Most sources are ten or twenty years old. So LilyPond's own converter brings them up to date
        # first: some things mean something else today, and nothing complains about those. Then the
        # source as it stands. (And a few of the old ones only work under their own name.)
        if any(read(goes_back, *how) == 0 for how in [(True, "out"), (False, "out"), (True, "")]) or kept:
            break
    if fewest:
        # Words that nobody knows any more, most of them for the look of a page. Now they say nothing.
        log = open(os.path.join(best, "log"), encoding="utf8", errors="replace").read()
        unknown = set(re.findall(r"unknown escaped string: `\\([A-Za-z]+)'", log))
        if unknown:
            read(*kept, sorted(unknown))
    if kept:
        shutil.rmtree(room, ignore_errors=True)
        os.rename(best, room)
    for sign in [done, asked] if asks else [done]:
        open(sign, "w").close()


def number(data, at):
    """A number the way MIDI writes it, seven bits to a byte, and where it ends."""
    value = 0
    while True:
        value = value << 7 | data[at] & 127
        at += 1
        if data[at - 1] < 128:
            return value, at


def tracks_of(data):
    """Where each track of a file begins and ends."""
    at = 14
    while at < len(data):
        end = at + 8 + struct.unpack(">I", data[at + 4 : at + 8])[0]
        yield at, end
        at = end


def events(data, at, end):
    """Everything in a track: when it happens, what kind it is, and where in the file it says what."""
    time = status = 0
    at += 8
    while at < end:
        wait, at = number(data, at)
        time += wait
        if data[at] >= 128:
            status = data[at]
            at += 1
        # (A remark says its kind next. What it holds is as long as it says.)
        kind = status
        if status == 0xFF:
            kind = 0xFF00 | data[at]
            at += 1
        if status in (0xF0, 0xF7, 0xFF):
            size, at = number(data, at)
        else:
            size = 1 if status >> 4 in (12, 13) else 2
        yield time, kind, at, at + size
        at += size


SUNG, OVER, SPED, TIMED, OWN = 0xFF05, 0xFF2F, 0xFF51, 0xFF58, 0xFF7F
# What only one program understands has a place of its own in a MIDI file. All others pass it over,
# and so do the versions of this app that knew nothing of it: a plain text they would have sung.
# The byte in front stands for whoever makes no instruments to sell.
OURS = b"\x7d"


def bar_lines(log):
    """The bar lines that LilyPond passed, score by score (AS_PLAYED): when, in whole notes, and in which time."""
    lines = collections.defaultdict(list)
    for score, when, above, below in re.findall(r"^bar line (\d+) (\S+) (\d+)/(\d+)$", log, re.MULTILINE):
        lines[score].append((fractions.Fraction(when), int(above), int(below)))
    for own in lines.values():
        # (Where the time signature comes a bit too late, the first bar line stands there, and that bar has another time.)
        if len(own) > 2 and own[0][1:] != own[1][1:] and own[1][0] != (full := fractions.Fraction(*own[1][1:])) == own[2][0] / 2:
            own[:2] = [(own[0][0], *own[1][1:]), (full, *own[1][1:])]
    return lines


def at_hand(log):
    """What the typists say of how a guitar is played (AS_PLAYED), score by score: when, which key, and the remark."""
    said = collections.defaultdict(dict)
    for score, when, key, how in re.findall(r"^at hand (\d+) (\S+) (\d+) (.*)$", log, re.MULTILINE):
        said[score][fractions.Fraction(when), int(key), OURS + f"at hand {key} {how}".encode("ascii")] = True
    return said


def early_in(log):
    """When each little note begins, and when the note it leads to, score by score and key by key (AS_PLAYED).

    Only for a log that says that time went back: elsewhere they stand in the file where they belong.
    """
    early = collections.defaultdict(lambda: collections.defaultdict(list))
    if "Going back in MIDI time" in log:
        for score, when, key, before in re.findall(r"^early (\d+) \d+ (\S+) (\d+) (\S+)$", log, re.MULTILINE):
            when = fractions.Fraction(when)
            # (They last for this part of what their shapes say.)
            early[score][int(key)].append((when + fractions.Fraction(9, 40) * fractions.Fraction(before), when))
    return early


class Staff:
    """A staff as it stands in the source: its notes with the signs at them, and what is written beside them."""

    def __init__(self, parent):
        self.parent, self.notes, self.held, self.beside = parent, {}, [], []
        # The words that are sung to it and when, and the tracks of the file it became.
        self.sung, self.tracks = set(), []


# What the steps of a chord above its lowest note make of it, as the app writes its names.
KINDS = {
    "0 4 7": "", "0 3 7": "m", "0 3 6": "dim", "0 4 8": "aug", "0 5 7": "sus4", "0 2 7": "sus2", "0 7": "5",
    "0 4 7 9": "6", "0 3 7 9": "m6", "0 4 7 10": "7", "0 3 7 10": "m7", "0 4 7 11": "maj7", "0 3 7 11": "mMaj7",
    "0 3 6 9": "dim7", "0 3 6 10": "m7b5", "0 4 8 10": "7#5", "0 4 6 10": "7b5", "0 5 7 10": "7sus4", "0 2 4 7": "add9",
    "0 2 4 7 10": "9", "0 2 3 7 10": "m9", "0 2 4 7 11": "maj9", "0 1 4 7 10": "7b9", "0 3 4 7 10": "7#9",
}


def chord_name(notes):
    """The name of a chord whose notes the log gives one by one, or None where this is no chord with a common name."""
    heard, below = [], None
    for note in notes:
        octave, step, bent, *flags = note.split(":")
        bent = round(2 * float(fractions.Fraction(bent)))
        key = 12 * int(octave) + (0, 2, 4, 5, 7, 9, 11)[int(step)] + bent
        name = "CDEFGAB"[int(step)] + ("#" if bent > 0 else "b") * abs(bent)
        if flags and flags[0]:
            below = name
        else:
            heard.append((key, name))
    if not heard:
        return None
    root, name = min(heard)
    kind = KINDS.get(" ".join(map(str, sorted({(key - root) % 12 for key, _ in heard}))))
    return None if kind is None else name + kind + (f"/{below}" if below and below != name else "")


def staves_in(log):
    """What the typists wrote at the notes and beside them (AS_PLAYED), score by score and staff by staff."""
    scores, over_all = collections.defaultdict(dict), collections.defaultdict(dict)
    joined = {f"on{number}" for number in re.findall(r"^joined (\d+)$", log, re.M)}

    def signs(words):
        return ["on" if word in joined else word for word in words if word in joined or not re.match(r"on\d", word)]

    for line in log.split("\n"):
        what, *rest = line.split(" ")
        if what == "staff" and len(rest) == 5:
            scores[rest[0]][rest[1]] = Staff(rest[3])
        elif what in BESIDE and len(rest) >= 3 and rest[1] in scores[rest[0]]:
            staff, when, words = scores[rest[0]][rest[1]], fractions.Fraction(rest[2]), rest[3:]
            if what != "note":
                # (Letters that their typist made invisible are only heard.)
                said = ["heard", what, *words[1:]] if words[:1] == ["heard"] else [what, *words]
                staff.beside.append((when, " ".join(said).strip()))
            elif "tail" in words:
                staff.held.append((when, int(words[0]), signs(words[1:])))
            else:
                staff.notes.setdefault((when, int(words[0])), set()).update(signs(words[1:]))
        elif what == "sung" and len(rest) >= 4 and rest[1] in scores[rest[0]]:
            scores[rest[0]][rest[1]].sung.add((fractions.Fraction(rest[2]), " ".join(rest[3:]).strip()))
        elif what == "over" and rest[0] == "all" and len(rest) >= 4:
            said = " ".join(["all", rest[3].removesuffix("-event").removesuffix("-mark"), *rest[4:]]).strip()
            over_all[rest[1]][fractions.Fraction(rest[2]), said] = True
        elif what == "speed" and len(rest) >= 5 and any(rest[4:]):
            over_all[rest[0]][fractions.Fraction(rest[1]), " ".join(["speed", *rest[4:]]).strip()] = True
        elif what == "bar" and rest[0] == "sign" and len(rest) == 4:
            over_all[rest[1]][fractions.Fraction(rest[2]), f"bar {rest[3]}"] = True
        elif what in ("again", "ending", "hyphen") and len(rest) >= 3:
            over_all[rest[0]][fractions.Fraction(rest[1]), " ".join([what, *rest[2:]]).strip()] = True
        elif what == "chord" and len(rest) >= 3 and (called := chord_name(rest[2:])):
            over_all[rest[0]][fractions.Fraction(rest[1]), f"chord {called}"] = True
    return scores, over_all


# What is written down of each staff besides its bar lines, as far as the pack takes it.
BESIDE = {"note", "rest", "name", "clef", "loud", "wedge", "words", "trill", "breath", "little", "letter"}
# The commonest signs at a note stand where a note file says how fast its key was let go: no version
# of this app has asked for that, and other programs make next to nothing of it. The rest are remarks.
LET_GO = {"on": 1, "staccato": 2, "staccatissimo": 4, "tenuto": 8, "accent": 16, "marcato": 32, "portato": 64}


class Track:
    """A track of a file, taken apart to be written anew: what happens when, and each note with what lets it go."""

    def __init__(self, data, at, end, early=None, said=None):
        self.happens, self.struck, self.more, self.first = [], collections.defaultdict(list), [], b""
        for time, kind, start, stop in events(data, at, end):
            what = data[start:stop]
            of_kind = bytes([0xFF, kind & 0xFF]) + written(len(what)) if kind >= 0xFF00 else bytes([kind])
            self.happens.append([time, of_kind + what])
        if early:
            self.in_time(early, said)
        sounding = collections.defaultdict(list)
        for i, (time, what) in enumerate(self.happens):
            if what[0] >> 4 == 9 and what[2] > 0:
                # (When it is struck, which event lets it go and when, the signs at it, and which event strikes it.)
                note = [time, None, time, set(), i]
                self.struck[what[1]].append(note)
                sounding[what[0] & 15, what[1]].append(note)
            elif what[0] >> 4 in (8, 9) and sounding[what[0] & 15, what[1]]:
                note = sounding[what[0] & 15, what[1]].pop(0)
                note[1], note[2] = i, time

    def in_time(self, early, said):
        """Puts back what LilyPond writes too late. `early`: when each little note begins and when the note it leads to, key by key.

        They take their time from what stands in front of them. Where that is not long enough, the first of them would
        begin before it: time would have to go back in the file. So the two begin together there, and everything behind
        them comes later by as much, to the end. The note in front, whose end came before its beginning, gets its time back.
        `said`: when notes of each key begin, as far as that is known. By them it shows whether all comes later from there on.
        """
        struck = [(one[0], one[1][1]) for one in self.happens if one[1][0] >> 4 == 9 and one[1][2] > 0]
        down, cut, late, passed, beat = collections.defaultdict(list), [], 0, 0, 0

        def met(by, first):
            """How many of the next notes begin where a note of their key does, if everything comes so much too late."""
            return sum(any(abs(time - by - at) <= 1 for at in said.get(key, ())) for time, key in struck[first : first + 40])

        for _, some in itertools.groupby(self.happens, key=lambda one: one[0]):
            some, over = list(some), {}
            keys = [what[1] if what[0] >> 4 == 9 and what[2] > 0 else None for _, what in some]
            for i, (one, key) in enumerate(zip(some, keys, strict=True)):
                one[0] -= late
                if key is None:
                    if one[1][0] >> 4 in (8, 9):
                        if not down[one[1][1]]:
                            over[one[1][1]] = one
                        elif down[one[1][1]].pop(0)[0] >= one[0]:
                            one[0] = max(one[0], beat)
                    continue
                # (Where a key is struck twice at once, the little note is the one behind.)
                for at, to in early.get(key, ()) if key not in keys[i + 1 :] else ():
                    by = one[0] - at
                    # (That it is met itself then says nothing yet, but with a note that ended before it began it does.)
                    if 0 < by < 200 and met(late + by, passed) > met(late, passed) + (0 if cut else 1):
                        one[0], late, beat = at, late + by, to
                        for end in cut:
                            end[0] = to
                        cut = []
                if key in over:
                    cut.append(over.pop(key))
                else:
                    down[key].append(one)
                passed += 1
        self.happens.sort(key=lambda one: one[0])

    def near(self, key, time, room):
        """The note of a key that is struck nearest to a moment, and no further from it than so much."""
        best = min(self.struck.get(key, ()), key=lambda note: abs(note[0] - time), default=None)
        return best if best and abs(best[0] - time) < room else None

    def around(self, key, time):
        """The note of a key that sounds at a moment and was struck before it."""
        return next((note for note in reversed(self.struck.get(key, ())) if note[0] < time <= note[2]), None)

    def names(self):
        """What it is called in the source, in front of the colon and behind it."""
        name = next((what[3:] for _, what in self.happens if what[:2] == b"\xff\x03"), b"")
        return name.decode("utf8", "replace").split(":")

    def renamed(self, name):
        """Gives it another name, and prints that in front of it."""
        title = b"\xff\x03" + written(len(name)) + name.encode("ascii")
        if own := next((one for one in self.happens if one[1][:2] == b"\xff\x03"), None):
            own[1] = title
        else:
            self.happens.append([0, title])
        self.more = [(time, f"name {name} |" if text.startswith("name ") else text) for time, text in self.more]

    def moved(self, by, sound=None):
        """Lets everything sound so many half steps higher, and with another sound."""
        for one in self.happens:
            kind, *rest = one[1]
            if kind >> 4 in (8, 9):
                one[1] = bytes([kind, rest[0] + by, rest[1]])
            elif kind >> 4 == 12 and sound is not None:
                one[1] = bytes([kind, sound])
        # (Where the source names no instrument the file does not either, and a piano would play: so it is said before all else.)
        if sound is not None and not any(what[0] >> 4 == 12 for _, what in self.happens):
            channel = next(what[0] & 15 for _, what in self.happens if what[0] >> 4 == 9)
            self.first = bytes([0xC0 | channel, sound])
        self.struck = collections.defaultdict(list, {key + by: notes for key, notes in self.struck.items()})
        of_key = re.compile(r"(held|little) (\d+) ")
        # (What its keys are called is not said any more: they are others.)
        self.more = [
            (time, of_key.sub(lambda met: f"{met[1]} {int(met[2]) + by} ", text))
            for time, text in self.more
            if by == 0 or not text.startswith("letter ")
        ]

    def goes_on(self, words, room):
        """Puts a hyphen behind the sung words that go on with the next note: LilyPond leaves it out. `words`: when each stands."""
        for one in self.happens:
            if one[1][:2] == b"\xff\x05" and one[1][2] < 127:
                text = one[1][3:]
                if any(abs(when - one[0]) < room for when in words.get(text.decode("utf8", "replace").strip(), ())):
                    one[1] = b"\xff\x05" + bytes([one[1][2] + 1]) + text + b"-"

    def without_cues(self, others, room):
        """Takes out what is printed small for a player only to know where the others are, and is played by one of them."""
        gone = set()
        for key, notes in self.struck.items():
            for note in [note for note in notes if "cue" in note[3]]:
                if any(other.near(like, note[0], room) for other in others for like in range(key % 12, 128, 12)):
                    gone.update(at for at in (note[1], note[4]) if at is not None)
                    notes.remove(note)
        for at in gone:
            self.happens[at][1] = b""

    def written(self):
        for key, notes in self.struck.items():
            for time, end, _, signs, _ in notes:
                if at_end := sum(LET_GO[sign] for sign in signs if sign in LET_GO):
                    if end is not None:
                        status = self.happens[end][1][0]
                        self.happens[end][1] = bytes([0x80 | status & 15, key, at_end])
                others = sorted(sign for sign in signs if sign not in LET_GO and sign != "cue")
                if others:
                    self.more.append((time, " ".join(["note", str(key), *others])))
        remarks = [[time, remark(text)] for time, text in dict.fromkeys(self.more)]
        remarks += [[0, self.first]] if self.first else []
        everything = [*((time, 0, what) for time, what in remarks), *((time, 1, what) for time, what in self.happens if what)]
        out, now = b"", 0
        for time, _, what in sorted(everything, key=lambda one: one[:2]):
            out += written(time - now) + what
            now = time
        return b"MTrk" + struct.pack(">I", len(out)) + out


def remark(text):
    what = OURS + text.encode("utf8")
    return b"\xff\x7f" + written(len(what)) + what


def with_signs(tracks, staves, begin, whole):
    """Writes into each track what stands at the notes and beside the staff it was made of.

    Nothing says which staff became which track. But the first notes of every staff are written down,
    and all those that have a sign: the track that strikes them is the one.
    """
    room = whole / 32

    def strikes(track, note):
        when, key = note
        return track.near(key, begin + whole * when, room)

    shares = []
    for i, staff in enumerate(staves):
        for j, track in enumerate(tracks):
            met = sum(strikes(track, note) is not None for note in staff.notes)
            if staff.notes and met >= 0.8 * len(staff.notes):
                shares.append((-round(met / len(staff.notes), 2), -len(staff.notes), i, j))
    of, taken = {}, set()
    for _, _, i, j in sorted(shares):
        if i not in of and j not in taken:
            of[i] = [tracks[j]]
            taken.add(j)
    for i, staff in enumerate(staves):
        if i not in of and staff.notes:
            # Some typists have every voice of a staff play by itself, and others two staves as one.
            left, of[i] = set(staff.notes), []
            while left:
                track = max(tracks, key=lambda track: sum(strikes(track, note) is not None for note in left))
                rest = {note for note in left if strikes(track, note) is None}
                if len(left) - len(rest) < 0.1 * len(staff.notes):
                    break
                of[i].append(track)
                left = rest
            if len(left) > 0.2 * len(staff.notes):
                lost.append((piece_now[0], i, len(staff.notes)))
                of[i] = []
    for i, staff in enumerate(staves):
        mine = of.get(i, [])
        for note, signs in staff.notes.items():
            if struck := next(filter(None, (strikes(track, note) for track in mine)), None):
                struck[3].update(signs)
        # (A note that is held on under a tie is one note in the file. How its last part is joined to the next, it is.)
        for when, key, signs in sorted(staff.held, key=lambda one: one[0]):
            time = begin + round(whole * when)
            for track in mine:
                if struck := track.around(key, time):
                    struck[3].discard("on")
                    struck[3].update(sign for sign in signs if sign == "on")
                    if others := sorted(sign for sign in signs if sign not in ("on", "tail", "cue")):
                        track.more.append((time, " ".join(["held", str(key), *others])))
                    break
        # What stands between two staves goes for both of them.
        between = [one for one in staves if not one.notes and one.parent == staff.parent]
        staff.tracks = mine
        for track in mine:
            track.more.append((0, "typed"))
            for when, text in [*staff.beside, *(said for one in between for said in one.beside)]:
                track.more.append((max(0, begin + round(whole * when)), text))


def with_singers(tracks, staves, begin, whole):
    """Writes into each track of words which tracks sing them, by their number in the file.

    Only where the typist tied the words to a voice: words that were typed with lengths of their own belong to nobody.
    """
    for words in tracks:
        said = [(time, what[3:].decode("utf8", "replace").strip()) for time, what in words.happens if what[:2] == b"\xff\x05"]
        said = [(time, text) for time, text in said if text]
        if not said:
            continue
        met = {}
        for i, staff in enumerate(staves):
            sung = collections.defaultdict(list)
            for when, text in staff.sung:
                sung[text].append(begin + whole * when)
            met[i] = sum(any(abs(when - time) < whole / 32 for when in sung.get(text, ())) for time, text in said)
        best = max(met, key=met.get, default=None)
        if best is not None and met[best] > 0.6 * len(said) and staves[best].tracks:
            words.more.append((0, " ".join(["sung by", *(str(tracks.index(track)) for track in staves[best].tracks)])))


# The staves of which nobody could say which track they became: said at the end.
lost = []


def signs_for(bars):
    """The time signatures that put every bar line in its place.

    A time signature always begins a bar. So the one that holds comes again wherever a bar begins out of
    turn: behind an upbeat, or where a part of the piece ended in the middle of a bar. A first bar that
    is not full has one of its own. One that is full is followed by the same again, and so it is said.
    A bit of less than a beat behind a full bar is taken for the end of that bar, and so where it is a bar
    of its own, an upbeat in the middle of a piece, this is said as well.
    """
    signs = []
    for i, (when, *time) in enumerate(bars):
        full, beat = fractions.Fraction(*time), fractions.Fraction(1, time[1])
        is_bit = i + 1 < len(bars) and bars[i + 1][0] - when < beat
        if not signs:
            second = bars[1][0] if len(bars) > 1 else full
            own = second.denominator & (second.denominator - 1) == 0 and second < full
            signs.append((when, *(second.as_integer_ratio() if own else time)))
            if second >= full + beat:
                signs.append((when + full, *time))
            elif len(bars) == 1:
                signs.append((full, *time))
        elif len(signs) == 1 or is_bit or time != list(signs[-1][1:]) or (when - signs[-1][0]) % full:
            signs.append((when, *time))
    return signs


@functools.lru_cache(maxsize=1)
def struck_in(data):
    """When each key is struck in a file."""
    found = collections.defaultdict(list)
    for at, end in tracks_of(data):
        for time, kind, start, _ in events(data, at, end):
            if kind >> 4 == 9 and data[start + 1] > 0:
                found[data[start]].append(time)
    return found


def with_bars(data, lines, said, typed, early):
    """The file with its bar lines where LilyPond saw them, and when its first bar begins.

    What the typist said of how a note is played stands where that note is struck, and so do the signs.

    The word that says which score it is (AS_PLAYED) is taken out.
    """
    chunks, word = [], None
    for at, end in tracks_of(data):
        sung = [(time, data[start:stop]) for time, kind, start, stop in events(data, at, end) if kind == SUNG]
        if sung and sung[0][1].startswith(b"score "):
            word = sung[0]
        else:
            chunks.append((at, end))
    if not word:
        return data, 0
    # (Little notes before the first big one begin the file, and the first bar begins after them.)
    begin, whole = word[0], 4 * struct.unpack(">H", data[12:14])[0]
    score = word[1].decode("ascii").split(" ")[1]
    staves, over_all = typed
    little = {key: [(begin + int(whole * at), begin + round(whole * to)) for at, to in some] for key, some in early[score].items()}
    begun = collections.defaultdict(set, {key: {at for at, _ in some} for key, some in little.items()})
    for when, key in [note for staff in staves[score].values() if little for note in staff.notes]:
        begun[key].add(begin + round(whole * when))
    tracks = [Track(data, at, end, little, begun) for at, end in chunks]
    with_signs([track for track in tracks if track.struck], list(staves[score].values()), begin, whole)
    with_singers(tracks, list(staves[score].values()), begin, whole)
    for staff in staves[score].values():
        printed = next((text[5:] for _, text in staff.beside if text.startswith("name ")), "")
        called = re.sub(r" ?\d*( \(.*\))? \|.*", "", printed)
        for track in staff.tracks if called in SOUNDS.get(piece_now[0], {}) else []:
            track.moved(*SOUNDS[piece_now[0]][called])
    for k, track in enumerate([track for track in tracks if track.struck]):
        for which, what in STAVES.get(piece_now[0], {}).items():
            if which == k or which in track.names():
                track.renamed(what) if isinstance(what, str) else track.moved(what)
    for track in tracks:
        track.without_cues([other for other in tracks if other is not track], whole / 32)
    hyphened = collections.defaultdict(list)
    for when, text in list(over_all[score]):
        if text.startswith("hyphen "):
            hyphened[text[7:].strip()].append(begin + whole * when)
            del over_all[score][when, text]
    for track in tracks:
        track.goes_on(hyphened, whole / 32)
    # The first track holds no notes, but what goes for everybody.
    head = [(time, kind, data[start:stop]) for time, kind, start, stop in events(data, *next(tracks_of(data)))]
    for when, text in over_all[score]:
        if piece_now[0] in WRITTEN_OUT and (text.startswith(("again ", "ending ")) or re.match(r"bar .*:", text)):
            continue
        head.append((max(0, begin + round(whole * when)), OWN, OURS + text.encode("utf8")))
    signs = signs_for(lines[score])
    if signs and all(below & (below - 1) == 0 for _, _, below in signs):
        head = [one for one in head if one[1] != TIMED]
        for when, above, below in signs:
            head.append((begin + round(whole * when), TIMED, bytes([above, below.bit_length() - 1, 24, 8])))
        for when, key, what in said[score]:
            # (Behind little notes a note comes a bit later than its bar has it.)
            there = min(struck_in(data)[key], key=lambda time: abs(time - begin - whole * when), default=None)
            if there is not None and abs(there - begin - whole * when) < whole / 32:
                head.append((there, OWN, what))
    chunks = [track_of(head), *(track.written() for track in tracks[1:])]
    return data[:10] + struct.pack(">H", len(chunks)) + data[12:14] + b"".join(chunks), begin


def track_of(head):
    """A track without notes, from what stands in it: when, of what kind, and what."""
    head = sorted((one for one in head if one[1] != OVER), key=lambda one: one[0])
    out, now = b"", 0
    for time, kind, what in [*head, (head[-1][0], OVER, b"")]:
        out += written(time - now) + bytes([0xFF, kind & 0xFF]) + written(len(what)) + what
        now = time
    return b"MTrk" + struct.pack(">I", len(out)) + out


def written(value):
    """A number the way MIDI writes it."""
    out = bytes([value & 127])
    while value := value >> 7:
        out = bytes([value & 127 | 128]) + out
    return out


def notes(data, begin=0):
    """What is struck in a file and when, in eighths of a quarter from a place on, and where each speed begins and stands."""
    division = struct.unpack(">H", data[12:14])[0]
    found, speeds = collections.Counter(), []
    for at, end in tracks_of(data):
        for time, kind, start, _ in events(data, at, end):
            if kind == SPED:
                speeds.append((time / division, start))
            elif kind >> 4 == 9 and data[start + 1] > 0:
                found[round(8 * (time - begin) / division), data[start]] += 1
    return found, sorted(speeds)


def with_speed(data, speeds, own):
    """The file with its own speed from the first note on: LilyPond begins every one with 60 quarter notes a minute."""
    if isinstance(own, dict):
        at, end = next(tracks_of(data))
        head = [(time, kind, data[start:stop]) for time, kind, start, stop in events(data, at, end) if kind != SPED]
        quarter = struct.unpack(">H", data[12:14])[0]
        said = [(round(place * quarter), SPED, round(60e6 / speed).to_bytes(3, "big")) for place, speed in own.items()]
        return data[:at] + track_of([*said, *head]) + data[end:]
    if not speeds:
        return data
    first = speeds[0][1]
    if own:
        speed = round(60e6 / own).to_bytes(3, "big")
    elif int.from_bytes(data[first : first + 3], "big") != 1_000_000:
        return data
    elif len(speeds) > 1 and speeds[1][0] <= 4:
        speed = data[speeds[1][1] : speeds[1][1] + 3]
    else:
        unsped.add(piece_now[0])
        return data
    return data[:first] + speed + data[first + 3 :]


def with_name(data, name):
    """The file with a title of its own. LilyPond writes the title before everything else, where there is one."""
    length = struct.unpack(">I", data[18:22])[0]
    end = 26 + data[25] if data[22:25] == b"\x00\xff\x03" else 22
    title = b"\x00\xff\x03" + bytes([len(name)]) + name.encode("ascii")
    return data[:18] + struct.pack(">I", length - (end - 22) + len(title)) + title + data[end:]


# The pieces that keep LilyPond's 60 for want of a speed of their own: said at the end, for the list above.
unsped, piece_now = set(), [""]


def score_in(data):
    """Which score of its source a file holds: AS_PLAYED put a word in that says it."""
    for at, end in tracks_of(data):
        first = next((data[start:stop] for _, kind, start, stop in events(data, at, end) if kind == SUNG), b"")
        if first.startswith(b"score "):
            return first.decode("ascii").split(" ")[1]
    return None


def is_letter(text):
    return text.removeprefix("heard ").startswith(("loud ", "wedge "))


def with_other(staves, others, is_page):
    """Notes which letters are only printed, and which are only heard, where a piece was typed for the page and for the sound.

    `staves` are those of the version that is taken, `others` those of the other one, and `is_page` says which it is.
    """
    here, there = ({(when, text) for staff in all_ for when, text in staff.beside if is_letter(text)} for all_ in (staves, others))
    if not here and not there:
        return
    # (Where the version for the sound has no letters at all, those on the page are heard.)
    own, foreign = ("seen", "heard") if is_page else ("heard", "seen")
    if there or not is_page:
        for staff in staves:
            staff.beside = [(when, f"{own} {text}" if is_letter(text) and (when, text) not in there else text) for when, text in staff.beside]
    for other in others:
        added = [(when, f"{foreign} {text}") for when, text in other.beside if is_letter(text) and (when, text) not in here]
        # (What stands between two staves goes for both of them.)
        near = [other] if other.notes else [one for one in others if one.notes and one.parent == other.parent]
        for one in near if added else []:
            met = [len(staff.notes.keys() & one.notes.keys()) for staff in staves]
            if max(met, default=0) > 0:
                staves[met.index(max(met))].beside.extend(added)


def files_of(piece):
    """The files of a piece in the order of its parts. A part for one player is left out where the whole is there as well."""
    piece_now[0] = piece["id"]
    got = []
    is_page = piece["id"] in PRINTED
    for k in range(len(piece["mains"])):
        room = os.path.join(WORK, piece["id"], str(k))
        names = glob.glob(os.path.join(room, "*.mid*"))
        log = open(os.path.join(room, "log"), encoding="utf8", errors="replace").read() if names else ""
        lines, said, typed, early = bar_lines(log), at_hand(log), staves_in(log), early_in(log)
        # A version for the page beside one for the sound: one of them is taken, and the other is only looked at.
        # (What is only printed beside pieces that are played is an example in a book, or a riddle to be solved.)
        kinds = dict(re.findall(r"^kind (\d+) (\w+)$", log, re.M)) | AS_HEARD.get(piece["id"], {})
        if "page" in kinds.values() and len(set(kinds.values())) > 1:
            taken, left = ("page", "sound") if is_page else ("sound", "page")
            names = [name for name in names if kinds.get(score_in(open(name, "rb").read())) != left]
            for number in [number for number, kind in kinds.items() if kind == taken]:
                staves = list(typed[0][number].values())
                keys = {note for staff in staves for note in staff.notes}
                rest = {n: list(typed[0][n].values()) for n, kind in kinds.items() if kind == left}
                met = {n: len(keys & {note for staff in all_ for note in staff.notes}) for n, all_ in rest.items()}
                if number in AS_HEARD.get(piece["id"], {}):
                    continue
                if (best := max(met, key=met.get)) and met[best] >= 0.5 * len(keys):
                    with_other(staves, rest[best], is_page)
                    # The names of the chords often stand over the version for the page alone.
                    if not any(text.startswith("chord ") for _, text in typed[1][number]):
                        named = (at for at in list(typed[1][best]) if at[1].startswith("chord "))
                        typed[1][number].update(dict.fromkeys(named, True))
        for name in sorted(names, key=lambda n: natural(re.sub(r"\.midi?$", "", os.path.basename(n)))):
            data, begin = with_bars(open(name, "rb").read(), lines, said, typed, early)
            struck, speeds = notes(data, begin)
            if struck.total() >= 8:
                got.append((data, struck, speeds))

    def held_by(k):
        """The part that has everything this one has, or None."""
        mine = got[k][1]
        for j, (_, other, _) in enumerate(got):
            if j != k and (mine & other).total() >= 0.97 * mine.total():
                if other.total() > mine.total() or (other.total() == mine.total() and j < k):
                    return j
            # (Or in the key that a clarinet or a horn reads it in.)
            if other.total() > 1.5 * mine.total():
                for up in (-9, -7, -5, -3, -2, 2, 3, 5, 7, 9):
                    moved = collections.Counter({(at, key + up): n for (at, key), n in mine.items()})
                    if (moved & other).total() >= 0.97 * mine.total():
                        return j
        return None

    # (What stands in for another one takes its place among the parts.)
    holds = [held_by(k) for k in range(len(got))]
    places = {k: min([k, *(j for j, by in enumerate(holds) if by == k)]) for k, by in enumerate(holds) if by is None}
    files = [(got[k][0], got[k][2]) for k in sorted(places, key=lambda k: (places[k], k))]
    own = SPEEDS.get(piece["id"])
    if isinstance(own, list) and len(own) != len(files):
        raise SystemExit(f"{piece['id']} has {len(files)} files, and {len(own)} speeds")
    files = [with_speed(*file, own[k] if isinstance(own, list) else own) for k, file in enumerate(files)]
    names = NAMES.get(piece["id"])
    return [with_name(*file) for file in zip(files, names, strict=True)] if names else files


def zipped(files):
    """Several files in one: a zip that packs nothing, for the slice is packed as a whole."""
    out, index = b"", b""
    for k, data in enumerate(files):
        name = b"%02d.mid" % (k + 1)
        about = struct.pack("<HHHHHIIIHH", 10, 0, 0, 0, 33, zlib.crc32(data), len(data), len(data), len(name), 0)
        index += b"PK\x01\x02\x0a\x00" + about + struct.pack("<HHHII", 0, 0, 0, 0, len(out)) + name
        out += b"PK\x03\x04" + about + name + data
    count = len(files)
    return out + index + b"PK\x05\x06" + struct.pack("<HHHHIIH", 0, 0, count, count, len(index), len(out), 0)


pieces = list(wanted())
os.makedirs(WORK, exist_ok=True)

def make_all(pieces, asks):
    with ThreadPoolExecutor(LANES) as lanes:
        jobs = [(piece, k, asks) for piece in pieces for k in range(len(piece["mains"]))]
        list(lanes.map(lambda job: make(*job), jobs))


make_all(pieces, False)
# A few sources only want to be printed: nothing in them asks for a file of notes. So we ask for one.
make_all([p for p in pieces if not glob.glob(os.path.join(WORK, p["id"], "*", "*.mid*"))], True)

slices = [({}, []) for _ in range(SLICES)]
kept, slipped = [], []
for piece in pieces:
    files = files_of(piece)
    if not files:
        continue
    kept.append(piece)
    # Where an octave is counted wrongly it goes on from there, until a voice sings what no piano has.
    if any(not 21 <= key <= 108 for data in files for _, key in notes(data)[0]):
        slipped.append(piece["id"])
    data = files[0] if len(files) == 1 else zipped(files)
    places, parts = slices[int(piece["id"].rstrip("b")) % SLICES]
    places[piece["id"]] = [sum(map(len, parts)), len(data)]
    parts.append(data)
os.makedirs(DEST, exist_ok=True)
for k, (places, parts) in enumerate(slices):
    head = json.dumps(places, separators=(",", ":")).encode()
    pack = zlib.compressobj(9, zlib.DEFLATED, -15)
    whole = pack.compress(struct.pack("<I", len(head)) + head + b"".join(parts)) + pack.flush()
    with open(os.path.join(DEST, f"{k:02d}.bin"), "wb") as out:
        out.write(whole)
with open(os.path.join(DEST, "list.txt"), "w") as out:
    out.write(" ".join(sorted((p["id"] for p in kept), key=natural)) + "\n")
with open(os.path.join(DEST, "NOTICE"), "w", encoding="utf8") as out:
    if SHARED_ALIKE:
        out.write(
            "These pieces are shared under the Creative Commons licence Attribution-ShareAlike,\n"
            "each in the version that stands at the end of its line:\n"
            "https://creativecommons.org/licenses/by-sa/4.0/,\n"
            "https://creativecommons.org/licenses/by-sa/3.0/ or\n"
            "https://creativecommons.org/licenses/by-sa/2.5/.\n"
            "LilyPond made MIDI files of their sources for this app, and each of these files is\n"
            "shared under the licence of its piece. The page of each one is at\n"
            "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id= with its number.\n\n"
        )
    else:
        out.write(
            "These pieces are shared under the Creative Commons licence Attribution 4.0,\n"
            "https://creativecommons.org/licenses/by/4.0/. LilyPond made MIDI files of their\n"
            "sources for this app. The page of each one is at\n"
            "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id= with its number.\n\n"
        )
    for p in sorted((p for p in kept if p["licence"] not in ("0", "free")), key=lambda p: natural(p["id"])):
        version = f" ({SHARE_ALIKE[p['licence']]})" if SHARED_ALIKE else ""
        out.write(f"{p['id']}  {p['title']}, {p['by']}. Typed in by {p['typist'] or 'somebody unnamed'}{version}\n")
print(len(kept), "of", len(pieces), "pieces")
rooms = [os.path.join(WORK, piece["id"], str(k)) for piece in kept for k in range(len(piece["mains"]))]
doubts = [f"{os.path.relpath(room, WORK)} ({count})" for room in rooms if (count := complaints(room))]
print(len(doubts), "sources that LilyPond does not understand in full:", ", ".join(doubts))
if slipped:
    print(len(slipped), "have notes that no piano has:", " ".join(slipped))
logs = [os.path.join(room, "converted") for room in rooms if os.path.exists(os.path.join(room, "converted"))]
broken = [os.path.relpath(p, WORK) for p in logs if re.search(r"Traceback|Error while converting", open(p, errors="replace").read())]
if broken:
    print(len(broken), "sources in which the converter breaks off:", ", ".join(broken))
if lost:
    print(len(lost), "staves of which it is not clear which track they became:", " ".join(sorted({piece for piece, _, _ in lost}, key=natural)))
if unsped:
    print(len(unsped), "keep LilyPond's 60 for want of a speed:", " ".join(sorted(unsped, key=natural)))
