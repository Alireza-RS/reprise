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
# pieces that ask for less. It needs LilyPond 2.24 and takes about an hour on
# four cores. What has been made already is not made again.
#
# The sources are programs written by strangers. They are run as nobody, with
# no way out to the network, in a folder of their own (this needs Linux, and
# to be started as root).

import collections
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
# What LilyPond's own converter leaves as it was, and what version 2.24 gives up on.
REPAIRS = [
    # Repeats that are unfolded by a function which is called in another way now.
    r"s/\\(applyMusic|applymusic|apply)[[:space:]]+#unfold-repeats/\\unfoldRepeats/g",
    # A source that makes notes only where it is the one that was asked for. It compares names, and gets a whole path now.
    r"s/\(filename (\(car \(ly:input-file-line-char-column location\)\))\)/(filename (basename \1))/",
]
# Printed music goes back to a sign and takes another ending the second time. LilyPond plays a
# page once from top to bottom, so both endings would come one after the other, and every bar line
# behind them would stand in the wrong place. This makes it go back wherever a source has endings.
# (Repeats without them are played once. LilyPond has worked out how long everything is by then,
# and has to forget it.)
GO_BACK = r"""\version "2.24.0"
#(define (played-out score)
   (let ((midis (filter (lambda (def) (eq? 'midi (ly:output-def-lookup def 'output-def-kind #f)))
                        (ly:score-output-defs score))))
     (if (null? midis)
         score
         (let ((whole (ly:make-score
                       (music-map (lambda (m) (set! (ly:music-property m 'length) '()) m)
                                  (unfold-repeats '() (ly:score-music score))))))
           (for-each (lambda (def) (ly:score-add-output-def! whole def)) midis)
           whole))))
#(let ((as-before toplevel-score-handler))
   (set! toplevel-score-handler (lambda (score) (as-before (played-out score)))))
#(let ((as-before book-score-handler))
   (set! book-score-handler (lambda (book score) (as-before book (played-out score)))))
#(let ((as-before bookpart-score-handler))
   (set! bookpart-score-handler (lambda (part score) (as-before part (played-out score)))))
"""
# The same number stands in src/engine/songs/pack.ts.
SLICES = 40
LANES = 3
# These sources give LilyPond no speed in numbers, and it plays such a piece at 60 quarter notes a
# minute, whatever its page says. So here are speeds in quarter notes a minute: the mark that is
# printed on the page as a mere text ("Adagio, a quarter = 66"), or a usual one for the word on the
# page ("Allegretto", "Lent et douloureux"), or else for music of its kind. A piece that changes its
# speed on the way has that of its beginning. A list has one speed for each file of the piece.
# (931 is Für Elise for two guitars. Its source names 48, hides that on the page, and takes the
# music from the page for the piano, which has 72.)
SPEEDS = {
    "37": 72, "38": 70, "39": 66, "45": 84, "99": [72, 160, None, 144, 88, 100, None], "107": 63,
    "108": 126, "157": 108, "209": 96, "211": 112, "236": 120, "254": 84, "276": [54, 168, 160],
    "341": 63, "345": 80, "352": 80, "368": 63, "373": 40, "411": 58, "422": 76, "426": 88,
    "439": 84, "441": 150, "446": 50, "454": 72, "455": 63, "456": 63, "457": 80, "458": 108,
    "459": 120, "548": 120, "590": 84, "591": 66, "607": 92, "611": 69, "648": 84, "649": 100,
    "713": 40, "898": 96, "931": 72, "941": 192, "942": 66, "949": 120, "972": 120, "978": 72, "979": 52,
    "980": 100, "981": 80, "982": 88, "983": 72, "989": 160, "995": 84, "996": 108, "1003": 88,
    "1009": 66, "1010": 66, "1013": 92, "1014": 120, "1015": 92, "1016": 92, "1017": 84, "1019": 88,
    "1020": 88, "1025": 44, "1029": 50, "1031": 96, "1034": 84, "1037": 76, "1040": 60, "1057": 69,
    "1080": [90, None, 96, 66, 126, 126], "1213": 66, "1214": 160, "1215": 103.5, "1216": 240,
    "1217": 184, "1218": 48, "1322": 72, "1382": 120, "1384": 88, "1385": 72, "1386": 69,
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
    "1781": [108, 72, 108], "1832": 96, "1835": 108, "1842": 80, "1843": 66, "1856": [120, 112],
    "1857": [116, 84], "1889": 88, "1890": 72, "1894": 96, "1896": 80, "1898": 69, "2066": 80,
    "2068": 138, "2072": 144, "2075": 72, "2076": 112, "2077": 112, "2082": 112, "2083": 138,
    "2089": [66, 92], "2121": 72, "2137": 80, "2158": 108, "2196": 72, "2204": 84, "2228": 108,
    "2232": 30,
}  # fmt: skip


# In these the signs for going back stand in one staff only. LilyPond would send that staff back and
# leave the others where they are, so the endings are played one after the other, as they are typed.
# (Every track of a piece has to grow by the same length. Look at it when a new one has endings.)
ONE_STAFF = set(
    "141 157 162 165 202 203 214 222 224 225 228 229 230 365 369 412 434 443 510 586 610 652 789 851 "
    "1541 1542 1543 1719 1733 2178".split()
)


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
        title, by, place, number, licence, _, _, typist = (line.split("\t") + [""] * 8)[:8]
        # Now and then two pieces have one number. src/engine/songs/pieces.ts does the same.
        if number in numbers:
            number += "b"
        numbers.add(number)
        # (One piece has no number in its library. The app finds a piece that comes with it by its number.)
        if licence not in WANTED or not number:
            continue
        folder = os.path.join(CLONE, "ftp", place)
        files = [os.path.join(at, n) for at, _, names in os.walk(folder) for n in names if n.endswith(".ly")]
        texts = [open(path, encoding="utf8", errors="replace").read() for path in files]
        parts = {os.path.basename(m) for text in texts for m in re.findall(r'\\include\s+"([^"]+)"', text)}
        mains = [path for path in files if os.path.basename(path) not in parts]
        own = os.path.basename(place) + ".ly"
        mains.sort(key=lambda path: (os.path.basename(path) != own, path))
        music = "".join(re.sub(r"%\{.*?%\}|%[^\n]*", "", text, flags=re.S) for text in texts)
        goes_back = "\\alternative" in music and not re.search(r"unfold-?repeats", music, re.I)
        goes_back = goes_back and number not in ONE_STAFF
        yield dict(id=number, title=title, by=by, licence=licence, typist=typist, folder=folder, mains=mains,
                   goes_back=goes_back)  # fmt: skip


def run(args, at, home, log):
    jail = ["timeout", "60", "unshare", "-n", "setpriv", "--reuid=65534", "--regid=65534", "--clear-groups"]
    subprocess.run([*jail, "env", f"HOME={home}", *args], cwd=at, stdout=log, stderr=log, check=False)


def make(piece, k):
    """Lets LilyPond read one source. If it cannot, the source is brought up to date first: many are twenty years old."""
    main = piece["mains"][k]
    room = os.path.join(os.path.abspath(WORK), piece["id"], str(k))
    done = os.path.join(room, "done")
    if os.path.exists(done):
        return
    # (Such a source also has to be run under its own name.)
    ways = [(False, "out"), (True, "out"), (True, "")]
    turns = [(*way, True) for way in ways] if piece["goes_back"] else []
    for is_old, name, goes_back in [*turns, *((*way, False) for way in ways)]:
        shutil.rmtree(room, ignore_errors=True)
        shutil.copytree(piece["folder"], os.path.join(room, "src"))
        subprocess.run(["chown", "-R", "nobody", room], check=True)
        source = os.path.join(room, "src", os.path.relpath(main, piece["folder"]))
        with open(os.path.join(room, "log"), "w") as log:
            if is_old:
                for at, _, names in os.walk(os.path.join(room, "src")):
                    for file in names:
                        if file.endswith((".ly", ".ily", ".lyi")):
                            run(["convert-ly", "-e", file], at, room, log)
                            run(["sed", "-i", "-E", ";".join(REPAIRS), file], at, room, log)
            args = ["lilypond", "-s", "-dno-print-pages", "-dno-point-and-click", "-o", os.path.join(room, name)]
            if goes_back:
                args.append("-dinclude-settings=" + os.path.abspath(os.path.join(WORK, "go-back.ily")))
            run([*args, os.path.basename(source)], os.path.dirname(source), room, log)
        shutil.rmtree(os.path.join(room, "src"))
        if glob.glob(os.path.join(room, "*.mid*")):
            break
    open(done, "w").close()


def notes(data):
    """What is struck in a file and when, in eighths of a quarter, and where each speed begins and stands."""

    def number(at):
        value = 0
        while True:
            byte = data[at]
            at += 1
            value = value << 7 | byte & 127
            if byte < 128:
                return value, at

    _, tracks, division = struct.unpack(">HHH", data[8:14])
    found, speeds, at = collections.Counter(), [], 14
    for _ in range(tracks):
        end = at + 8 + struct.unpack(">I", data[at + 4 : at + 8])[0]
        at += 8
        time = status = 0
        while at < end:
            wait, at = number(at)
            time += wait
            if data[at] >= 128:
                status = data[at]
                at += 1
            if status == 0xFF:
                kind = data[at]
                length, at = number(at + 1)
                if kind == 0x51:
                    speeds.append((time / division, at))
                at += length
            elif status in (0xF0, 0xF7):
                length, at = number(at)
                at += length
            else:
                if status >> 4 == 9 and data[at + 1] > 0:
                    found[round(8 * time / division), data[at]] += 1
                at += 1 if status >> 4 in (12, 13) else 2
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


# The pieces that keep LilyPond's 60 for want of a speed of their own: said at the end, for the list above.
unsped, piece_now = set(), [""]


def files_of(piece):
    """The files of a piece in the order of its parts. A part for one player is left out where the whole is there as well."""
    piece_now[0] = piece["id"]
    got = []
    for k in range(len(piece["mains"])):
        names = glob.glob(os.path.join(WORK, piece["id"], str(k), "*.mid*"))
        for name in sorted(names, key=lambda n: natural(re.sub(r"\.midi?$", "", os.path.basename(n)))):
            data = open(name, "rb").read()
            struck, speeds = notes(data)
            if struck.total() >= 8:
                got.append((data, struck, speeds))

    def is_held(k):
        mine = got[k][1]
        for j, (_, other, _) in enumerate(got):
            if j != k and (mine & other).total() >= 0.97 * mine.total():
                if other.total() > mine.total() or (other.total() == mine.total() and j < k):
                    return True
        return False

    files = [(data, speeds) for k, (data, _, speeds) in enumerate(got) if not is_held(k)]
    own = SPEEDS.get(piece["id"])
    if isinstance(own, list) and len(own) != len(files):
        raise SystemExit(f"{piece['id']} has {len(files)} files, and {len(own)} speeds")
    return [with_speed(*file, own[k] if isinstance(own, list) else own) for k, file in enumerate(files)]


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
with open(os.path.join(WORK, "go-back.ily"), "w") as out:
    out.write(GO_BACK)
with ThreadPoolExecutor(LANES) as lanes:
    list(lanes.map(lambda job: make(*job), [(piece, k) for piece in pieces for k in range(len(piece["mains"]))]))

slices = [({}, []) for _ in range(SLICES)]
kept = []
for piece in pieces:
    files = files_of(piece)
    if not files:
        continue
    kept.append(piece)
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
if unsped:
    print(len(unsped), "keep LilyPond's 60 for want of a speed:", " ".join(sorted(unsped, key=natural)))
