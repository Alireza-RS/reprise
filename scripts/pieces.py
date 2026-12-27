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
    # Trills and short notes can be played as they are meant. But whoever has that done also has every other
    # note end an eighth of its length early, and one that is set apart a quarter. Those are no lengths for a page.
    r"s/(\\include[[:space:]]*\"articulate\.ly\")/\1 #(define ac:normalFactor '(1 . 1)) #(define ac:portatoFactor '(1 . 1))/g",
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
    "1553": [(r"\\transpose sib mib (?=\\notePartTympani)", "")],
    "1634": [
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
#(define ((bar-lines number) context)
   (let ((then #f) (stood 0) (was-counted #t))
     (make-performer
      ((stop-translation-timestep performer)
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
#(define scores 0)
#(define (as-played score)
   (let ((midis (filter (lambda (def) (eq? 'midi (ly:output-def-lookup def 'output-def-kind #f)))
                        (ly:score-output-defs score))))
     (if (and asks (null? midis)) (set! midis (list (ly:parser-lookup '$defaultmidi))))
     (and (pair? midis)
          (not (ly:score-error? score))
          (let* ((number (begin (set! scores (1+ scores)) scores))
                 (music (ly:score-music score))
                 (word (make-music 'LyricEvent 'duration (ly:make-duration 7)
                                   'text (format #f "score ~a" number)))
                 (whole (ly:make-score
                         (make-simultaneous-music
                          (list (if goes-back
                                    (music-map (lambda (m) (set! (ly:music-property m 'length) '()) m)
                                               (going-back '() music))
                                    music)
                                (context-spec-music word 'Lyrics "which score"))))))
            (if (module? (ly:score-header score)) (ly:score-set-header! whole (ly:score-header score)))
            (for-each
             (lambda (def)
               (let ((own (ly:output-def-clone def)))
                 (ly:output-def-set-variable! own 'Score
                   (ly:context-def-modify (ly:output-def-lookup own 'Score)
                                          #{ \with { \consists #(bar-lines number) } #}))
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
            whole))))
#(let ((as-before toplevel-score-handler))
   (set! toplevel-score-handler (lambda (score) (let ((s (as-played score))) (if s (as-before s))))))
#(let ((as-before book-score-handler))
   (set! book-score-handler (lambda (book score) (let ((s (as-played score))) (if s (as-before book s))))))
#(let ((as-before bookpart-score-handler))
   (set! bookpart-score-handler (lambda (part score) (let ((s (as-played score))) (if s (as-before part s))))))
"""
# The pieces for an instrument that is held like a guitar, by their title and by who plays in them.
PLUCKED = re.compile(r"\bguit|\blute\b|vihuela", re.IGNORECASE)
# The same number stands in src/engine/songs/pack.ts.
SLICES = 40
LANES = 3
# These sources give LilyPond no speed in numbers, and it plays such a piece at 60 quarter notes a
# minute, whatever its page says. So here are speeds in quarter notes a minute: the mark that is
# printed on the page as a mere text ("Adagio, a quarter = 66"), or a usual one for the word on the
# page ("Allegretto", "Lent et douloureux"), or else for music of its kind. A piece that changes its
# speed on the way has that of its beginning. A list has one speed for each file of the piece.
# (931 is Für Elise for two guitars. Its source names 48, hides that on the page, and takes the
# music from the page for the piano, which has 72. In 35 and 36 the source says 7 for 70, in 351 it
# counts eighths as quarters, in 2202 half notes. And some name their speed where LilyPond does not look.)
SPEEDS = {
    "35": 140, "36": 140, "37": 72, "38": 70, "39": 66, "45": 84, "99": [72, 160, None, 144, 88, 100, None], "107": 63,
    "108": 126, "157": 108, "209": 96, "211": 112, "236": 120, "254": 84, "276": [54, 168, 160],
    "341": 63, "345": 80, "352": 80, "368": 63, "373": 40, "411": 58, "422": 76, "426": 88,
    "439": 84, "441": 150, "446": 50, "454": 72, "455": 63, "456": 63, "457": 80, "458": 108,
    "459": 120, "475": [*[None] * 7, 60, *[None] * 4, 60, *[None] * 3], "548": 120, "590": 84, "591": 66, "607": 92, "611": 69, "648": 84, "649": 100, "651": 70, "711": [None, 72, None],
    "351": [70, None, None], "713": 40, "898": 96,
    "929": [82, 90, 90, 90, 98, 90, 82, 90, 90, 104, 98, 94, 84, 94, 78, 90, 98, 92, 88, 78], "931": 72, "941": 192, "942": 66, "943": 78, "949": 120, "972": 120, "978": 72, "979": 52,
    "980": 100, "981": 80, "982": 88, "983": 72, "989": 160, "995": 84, "996": 108, "999": 40, "1003": 88,
    "1009": 66, "1010": 66, "1013": 92, "1014": 120, "1015": 92, "1016": 92, "1017": 84, "1019": 88,
    "1020": 88, "1025": 44, "1029": 50, "1031": 96, "1032": 92, "1034": 84, "1037": 76, "1040": 60, "1057": 69,
    "1080": [90, None, 96, 66, 126, 126], "1213": 66, "1214": 160, "1215": 103.5, "1216": 240,
    "1217": 184, "1218": 48, "1322": 72, "1362": 88, "1382": 120, "1383": 50, "1384": 88, "1385": 72, "1386": 69,
    "1387": 168, "1390": 100, "1399": 132, "1400": 84, "1401": 63, "1402": 60, "1404": 96,
    "1405": 88, "1407": 108, "1411": 50, "1412": 88, "1413": 80, "1416": 88, "1419": 30, "1420": 80,
    "1422": 76, "1423": 63, "1424": 116, "1425": 120, "1426": 56, "1429": 24, "1430": 66,
    "1431": 66, "1432": 66, "1433": 66, "1434": 66, "1435": 66, "1436": 66, "1437": 31, "1438": 72,
    "1439": 120, "1440": 66, "1441": 66, "1442": 66, "1443": 66, "1444": 66, "1445": 66, "1447": 66,
    "1448": 40, "1449": 24, "1451": 66, "1452": 66, "1453": 66, "1454": 66, "1455": 76, "1456": 36,
    "1457": 84, "1458": 34, "1459": 92, "1466": 138, "1467": 28, "1468": 126, "1469": 116,
    "1470": 76, "1471": 138, "1472": 116, "1473": 112, "1474": 184, "1475": 108, "1476": 108,
    "1477": 72, "1480": 132, "1481": 112, "1482": 112, "1483": 168, "1484": 102, "1485": 108,
    "1486": 72, "1494": 126, "1496": 112, "1497": [72, 54, 100, 44, 112, 112], "1498": 168,
    "1499": 102, "1500": 132, "1501": 112, "1502": 112, "1503": 24, "1504": 116, "1505": 80,
    "1506": 144, "1507": 144, "1508": 102, "1511": 138, "1512": 104, "1513": 108, "1514": 138,
    "1515": 54, "1516": 60, "1517": 120, "1518": 108, "1519": 184, "1527": [72, 104, 60, 126],
    "1528": [72, 104, 60, 126], "1530": 126, "1533": 104, "1536": 58, "1537": 80, "1540": 80,
    "1541": 80, "1542": 80, "1543": 72, "1563": 54, "1572": 120, "1573": 63, "1576": 76, "1591": 84,
    "1592": 66, "1593": 88, "1594": 63, "1595": 92, "1597": 86, "1599": 100, "1600": 138,
    "1601": 60, "1602": 104, "1606": 112, "1616": 56, "1620": 72, "1622": 66, "1627": 72,
    "1641": 76, "1647": 60, "1650": 54, "1653": 144, "1654": 72, "1662": 76, "1665": 84, "1667": 69,
    "1671": 84, "1672": 84, "1673": 104, "1676": 104, "1679": 63, "1680": [98, 72, 120],
    "1682": 104, "1692": [60, 126, 84, 200], "1700": 56, "1731": 54, "1733": [54, 92, 56, 108],
    "1741": 54, "1742": 60, "1744": 44, "1745": 63, "1770": 112, "1778": 66, "1780": 72,
    "1781": [108, 72, 108], "1794": 50, "1832": 96, "1835": 108, "1842": 80, "1843": 66, "1855": [88, 144, 144], "1856": [120, 112],
    "1857": [116, 84], "1889": 88, "1890": 72, "1894": 96, "1896": 80, "1898": 69, "2066": 80,
    "2068": 138, "2072": 144, "2075": 72, "2076": 112, "2077": 112, "2082": 112, "2083": 138,
    "2089": [66, 92], "2121": 72, "2137": 80, "2158": 108, "2196": 72, "2202": 200, "2204": 84, "2228": 108,
    "2232": 30,
}  # fmt: skip


# In these the signs for going back stand in one staff only. LilyPond would send that staff back and
# leave the others where they are, so the endings are played one after the other, as they are typed.
# (Every track of a piece has to grow by the same length. Look at it when a new one has endings.)
ONE_STAFF = set(
    "141 157 162 165 202 203 214 222 224 225 228 229 230 365 369 412 434 443 510 586 610 652 789 851 "
    "1541 1542 1543 1719 1733 2178".split()
)
# Of these the library has a source for each player and one for the whole, and whoever wants to hear
# such a piece wants it whole. (Of Dvořák's Seventh only the players' sources ask for notes. In the
# others the parts of a clarinet or a horn are written in another key, and are not found in the whole.)
WHOLE = {
    "459": "combined-score.ly", "1643": "JPSFotFConductorTransposed.ly", "1901": "DvorakSYMPH7_conductor.ly",
    "2157": "TenthRegScoreTransposed.ly",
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
        goes_back = goes_back and number not in ONE_STAFF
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
    return lines


def at_hand(log):
    """What the typists say of how a guitar is played (AS_PLAYED), score by score: when, which key, and the remark."""
    said = collections.defaultdict(dict)
    for score, when, key, how in re.findall(r"^at hand (\d+) (\S+) (\d+) (.*)$", log, re.MULTILINE):
        said[score][fractions.Fraction(when), int(key), OURS + f"at hand {key} {how}".encode("ascii")] = True
    return said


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


def with_bars(data, lines, said):
    """The file with its bar lines where LilyPond saw them, and when its first bar begins.

    What the typist said of how a note is played stands where that note is struck.

    The word that says which score it is (AS_PLAYED) is taken out.
    """
    chunks, word = [], None
    for at, end in tracks_of(data):
        sung = [(time, data[start:stop]) for time, kind, start, stop in events(data, at, end) if kind == SUNG]
        if sung and sung[0][1].startswith(b"score "):
            word = sung[0]
        else:
            chunks.append(data[at:end])
    if not word:
        return data, 0
    # (Little notes before the first big one begin the file, and the first bar begins after them.)
    begin, whole = word[0], 4 * struct.unpack(">H", data[12:14])[0]
    score = word[1].decode("ascii").split(" ")[1]
    signs = signs_for(lines[score])
    if signs and all(below & (below - 1) == 0 for _, _, below in signs):
        head = [(time, kind, data[start:stop]) for time, kind, start, stop in events(data, *next(tracks_of(data)))]
        head = [one for one in head if one[1] not in (OVER, TIMED)]
        for when, above, below in signs:
            head.append((begin + round(whole * when), TIMED, bytes([above, below.bit_length() - 1, 24, 8])))
        for when, key, what in said[score]:
            # (Behind little notes a note comes a bit later than its bar has it.)
            there = min(struck_in(data)[key], key=lambda time: abs(time - begin - whole * when), default=None)
            if there is not None and abs(there - begin - whole * when) < whole / 32:
                head.append((there, OWN, what))
        head.sort(key=lambda one: one[0])
        out, now = b"", 0
        for time, kind, what in [*head, (head[-1][0], OVER, b"")]:
            out += written(time - now) + bytes([0xFF, kind & 0xFF]) + written(len(what)) + what
            now = time
        chunks[0] = b"MTrk" + struct.pack(">I", len(out)) + out
    return data[:10] + struct.pack(">H", len(chunks)) + data[12:14] + b"".join(chunks), begin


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


def files_of(piece):
    """The files of a piece in the order of its parts. A part for one player is left out where the whole is there as well."""
    piece_now[0] = piece["id"]
    got = []
    for k in range(len(piece["mains"])):
        room = os.path.join(WORK, piece["id"], str(k))
        names = glob.glob(os.path.join(room, "*.mid*"))
        log = open(os.path.join(room, "log"), encoding="utf8", errors="replace").read() if names else ""
        lines, said = bar_lines(log), at_hand(log)
        for name in sorted(names, key=lambda n: natural(re.sub(r"\.midi?$", "", os.path.basename(n)))):
            data, begin = with_bars(open(name, "rb").read(), lines, said)
            struck, speeds = notes(data, begin)
            if struck.total() >= 8:
                got.append((data, struck, speeds))

    def is_held(k):
        mine = got[k][1]
        for j, (_, other, _) in enumerate(got):
            if j != k and (mine & other).total() >= 0.97 * mine.total():
                if other.total() > mine.total() or (other.total() == mine.total() and j < k):
                    return True
            # (Or in the key that a clarinet or a horn reads it in.)
            if other.total() > 1.5 * mine.total():
                for up in (-9, -7, -5, -3, -2, 2, 3, 5, 7, 9):
                    moved = collections.Counter({(at, key + up): n for (at, key), n in mine.items()})
                    if (moved & other).total() >= 0.97 * mine.total():
                        return True
        return False

    files = [(data, speeds) for k, (data, _, speeds) in enumerate(got) if not is_held(k)]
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
if unsped:
    print(len(unsped), "keep LilyPond's 60 for want of a speed:", " ".join(sorted(unsped, key=natural)))
