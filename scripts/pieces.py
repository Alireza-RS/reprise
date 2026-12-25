# Makes borrowed/mutopia: files of notes from the free sources of the Mutopia library.
#
#   python scripts/pieces.py <clone of MutopiaProject/MutopiaProject> <a folder for the work> borrowed/mutopia
#
# Mutopia is a library of music that people have typed in, as sources for the
# program LilyPond, and most of it may be used freely. Its site lets no other
# web page read its files. So this script lets LilyPond make the notes (MIDI)
# of every piece in src/content/catalogue.txt that may be passed on freely, or
# with its source named. It needs LilyPond 2.24 and takes about an hour on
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
CATALOGUE = os.path.join(os.path.dirname(__file__), "../src/content/catalogue.txt")
# The signs of the catalogue for: given away, in the public domain, free if its source is named.
FREE = {"0", "free", "by4.0"}
# The same number stands in src/engine/songs/pack.ts.
SLICES = 40
LANES = 3
# These sources name no speed in numbers, and LilyPond plays such a piece at 60 quarter notes a
# minute, whatever its page says. So here are usual speeds, in quarter notes a minute, for the word
# on the page ("Allegretto", "Lent et douloureux"), or else for music of its kind. A list has one
# speed for each file of the piece.
SPEEDS = {
    "37": 72, "38": 70, "39": 66, "45": 84, "99": [72, 160, None, 144, 88, 100, None], "107": 63,
    "108": 126, "157": 108, "209": 96, "236": 120, "254": 84, "341": 63, "345": 80, "352": 80,
    "368": 63, "373": 40, "422": 76, "439": 84, "446": 50, "459": 120, "548": 120, "611": 69,
    "648": 84, "713": 40, "898": 96, "941": 192, "942": 66, "949": 120, "972": 120, "982": 88,
    "989": 160, "1003": 88, "1009": 66, "1010": 66, "1013": 92, "1014": 120, "1015": 92, "1016": 92,
    "1017": 84, "1019": 88, "1020": 88, "1025": 44, "1029": 50, "1034": 84, "1037": 76, "1057": 69,
    "1080": [90, None, 96, 66, 126, 126], "1437": 31, "1496": 112, "1497": [72, 54, 100, 44, 112, 112],
    "1527": [72, 104, 60, 126], "1528": [72, 104, 60, 126], "1536": 58, "1540": 80, "1541": 80,
    "1542": 80, "1543": 72, "1563": 54, "1597": 86, "1616": 56, "1620": 72, "1622": 66, "1647": 60,
    "1650": 54, "1653": 144, "1654": 72, "1662": 76, "1665": 84, "1667": 69, "1671": 84, "1672": 84,
    "1673": 104, "1676": 104, "1679": 63, "1680": [98, 72, 120], "1682": 104, "1700": 56, "1733": [54, 92, 56, 108],
    "1745": 63, "1770": 112, "1778": 66, "1780": 72, "1781": [108, 72, 108], "1835": 108, "1842": 80,
    "1843": 66, "2066": 80, "2068": 138, "2072": 144, "2075": 72, "2076": 112, "2077": 112, "2082": 112,
    "2083": 138, "2121": 72, "2204": 84, "2228": 108,
}  # fmt: skip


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
        if licence not in FREE:
            continue
        folder = os.path.join(CLONE, "ftp", place)
        files = [os.path.join(at, n) for at, _, names in os.walk(folder) for n in names if n.endswith(".ly")]
        texts = [open(path, encoding="utf8", errors="replace").read() for path in files]
        parts = {os.path.basename(m) for text in texts for m in re.findall(r'\\include\s+"([^"]+)"', text)}
        mains = [path for path in files if os.path.basename(path) not in parts]
        own = os.path.basename(place) + ".ly"
        mains.sort(key=lambda path: (os.path.basename(path) != own, path))
        yield dict(id=number, title=title, by=by, licence=licence, typist=typist, folder=folder, mains=mains)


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
    for is_old in (False, True):
        shutil.rmtree(room, ignore_errors=True)
        shutil.copytree(piece["folder"], os.path.join(room, "src"))
        subprocess.run(["chown", "-R", "nobody", room], check=True)
        source = os.path.join(room, "src", os.path.relpath(main, piece["folder"]))
        with open(os.path.join(room, "log"), "w") as log:
            if is_old:
                for at, _, names in os.walk(os.path.join(room, "src")):
                    for name in names:
                        if name.endswith((".ly", ".ily", ".lyi")):
                            run(["convert-ly", "-e", name], at, room, log)
            args = ["lilypond", "-s", "-dno-print-pages", "-dno-point-and-click", "-o", os.path.join(room, "out")]
            run([*args, os.path.basename(source)], os.path.dirname(source), room, log)
        shutil.rmtree(os.path.join(room, "src"))
        if glob.glob(os.path.join(room, "out*.mid*")):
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
    if int.from_bytes(data[first : first + 3], "big") != 1_000_000:
        return data
    if len(speeds) > 1 and speeds[1][0] <= 4:
        speed = data[speeds[1][1] : speeds[1][1] + 3]
    elif own:
        speed = round(60e6 / own).to_bytes(3, "big")
    else:
        return data
    return data[:first] + speed + data[first + 3 :]


def files_of(piece):
    """The files of a piece in the order of its parts. A part for one player is left out where the whole is there as well."""
    got = []
    for k in range(len(piece["mains"])):
        names = glob.glob(os.path.join(WORK, piece["id"], str(k), "out*.mid*"))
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
    out.write(
        "These pieces are shared under the Creative Commons licence Attribution 4.0,\n"
        "https://creativecommons.org/licenses/by/4.0/. LilyPond made MIDI files of their\n"
        "sources for this app. The page of each one is at\n"
        "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id= with its number.\n\n"
    )
    for p in sorted((p for p in kept if p["licence"].startswith("by")), key=lambda p: natural(p["id"])):
        out.write(f"{p['id']}  {p['title']}, {p['by']}. Typed in by {p['typist'] or 'somebody unnamed'}\n")
print(len(kept), "of", len(pieces), "pieces")
