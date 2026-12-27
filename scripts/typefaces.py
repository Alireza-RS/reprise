# Makes the typefaces of the pages in Farsi, borrowed/typefaces/*.woff2, out of the whole ones.
#
#   python scripts/typefaces.py <folder of fonts-irannastaliq> <folder of irfonts> borrowed/typefaces
#
# Both come from https://github.com/farsi-fonts, where the Information Technology Organization of
# Iran gives them away under the SIL Open Font License 1.1: IranNastaliq, drawn by Hossein Zahedi,
# and IRZar, with its bold. Whole, they weigh 420 KB, and everything the plugin needs has to go into
# one file. So what Farsi is not written with is left out: the Latin letters, which the app has other
# typefaces for, and the letters of other languages that use the same script. Every way in which the
# letters of Farsi join is kept. This script holds words of Farsi against the whole typeface, and stops
# where one of them comes out differently.
#
# IranNastaliq is drawn for large letters. The two dots of ت are one piece in it, and the third dot of
# ش touches them: at the size of a page they run into one blot, and the thick strokes look heavy. So
# its dots are drawn a little smaller and apart, and its thick strokes a little thinner. Fine strokes
# stay as they are, and so do the widths of all letters and the places where they join.
#
# The licence asks that a changed typeface does not go by its old name. So these are called Avaz
# Nastaliq and Avaz Zar, in the files too.
#
# It needs fonttools, brotli, uharfbuzz, numpy, scipy and pillow. The app itself needs none of this:
# the files it makes are kept in the repository.

import array
import io
import math
import os
import sys

import numpy as np
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from PIL import Image, ImageDraw
from scipy import ndimage

NASTALIQ, IRFONTS, DEST = sys.argv[1:4]
FACES = [
    (f"{NASTALIQ}/IranNastaliq.ttf", "avaz-nastaliq", "Avaz Nastaliq", "Regular"),
    (f"{IRFONTS}/ttf/IRZar.ttf", "avaz-zar", "Avaz Zar", "Regular"),
    (f"{IRFONTS}/ttf/IRZar-Bold.ttf", "avaz-zar-bold", "Avaz Zar", "Bold"),
]
LETTERS = "ءآأإؤئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيپچژکگیۀەٱ"
VOWELS = "".join(chr(sign) for sign in range(0x64B, 0x656)) + "ٰ"
FIGURES = "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩0123456789"
SIGNS = "،؛؟٪٫٬ـ«»‹›()[]{}.:!-–—…/+−×=*%'\"’‘“”•·"
# A space, one that does not break, the joiner that joins nothing, and the marks of direction.
SPACES = " \u00a0\u200c\u200d\u200e\u200f"

# Words in which the letters stand in many places beside many others.
WORDS = """
آواز سنتی، تحریر چیست، پرده‌هایی که پیانو ندارد، درآمد شور و سه‌گاه و چهارگاه و همایون و ماهور و نوا و راست‌پنج‌گاه
ابوعطا بیات ترک افشاری دشتی بیات اصفهان گوشه ردیف فرود شاهد ایست متغیر کرن سری حجاز رضوی شهناز گریلی سلمک ملانازی
هر کسی کو دور ماند از اصل خویش باز جوید روزگار وصل خویش بشنو این نی چون شکایت می‌کند از جدایی‌ها حکایت می‌کند
بلبل ز شاخ سرو به گلبانگ پهلوی می‌خواند دوش درس مقامات معنوی چه راه می‌زند این مطرب مقام‌شناس که در میان غزل قول آشنا آورد
به از روی زیباست آواز خوش که آن حظ نفس است و این قوت روح در پس آینه طوطی‌صفتم داشته‌اند آن چه استاد ازل گفت بگو می‌گویم
این جهان کوه است و فعل ما ندا سوی ما آید نداها را صدا الا یا ایها الساقی ادر کاسا و ناولها که عشق آسان نمود اول ولی افتاد مشکل‌ها
شجریان بنان مرضیه دلکش قوامی گلپایگانی ناظری قمرالملوک وزیری طاهرزاده اقبال آذر ظلی تاج اصفهانی ادیب خوانساری
مؤمن رأی مسئله هیئت خانهٔ شب صدای خواننده نغمه ضبط صفحهٔ گرامافون ژاله پژواک گنجشک چکاوک ظرف غذا قطره طبیعت عشّاق
ثانیه ۱۲۳۴۵۶۷۸۹۰ «گلها» (۱۳۴۵) حال، خوش؛ کجا؟ می‌خوانم! نمی‌خواهی: بخوان. بیا تو… گفت‌وگو جمله‌به‌جمله سینه‌به‌سینه
"""


def trimmed(path, family, style):
    """A typeface with nothing in it but Farsi, under its new name."""
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.glyph_names = False
    # (The fine adjustments to the points of a screen belong to the shapes that are changed below.)
    options.hinting = family != "Avaz Nastaliq"
    options.drop_tables += ["FFTM"]
    font = subset.load_font(path, options)
    known = font.getBestCmap()
    wanted = {ord(sign) for sign in LETTERS + VOWELS + FIGURES + SIGNS + SPACES}
    lacks = [chr(sign) for sign in wanted - known.keys() - {0xA0}]
    if lacks:
        raise SystemExit(f"{path} has no {' '.join(lacks)}")
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=wanted)
    cutter.subset(font)
    names = font["name"]
    called = {1: family, 2: style, 3: f"{family} {style}", 4: f"{family} {style}".removesuffix(" Regular")}
    called[6] = called[4].replace(" ", "")
    for entry in list(names.names):
        if entry.nameID in called or entry.nameID in (16, 17, 18):
            names.removeNames(nameID=entry.nameID)
    for number, text in called.items():
        names.setName(text, number, 3, 1, 0x409)
    return font


# ---- Nastaliq, made lighter: all lengths in units of the typeface, 2048 to its size ----

# How large the dots are now, how far the two of a pair have moved apart, and the third from them.
DOT, PAIR, THIRD = 0.85, 1.2, 44
# What a thick stroke loses on either side. Up to the first width it loses nothing, from the second on all of it.
LESS, FINE, THICK = 17, 46, 130
# From a joint on it takes so long until a stroke loses all of that. At the joint it is as it was.
JOINT = 330
# The strokes are measured on a picture that has one point for so many units.
GRAIN = 4


def box(points):
    across, up = [x for x, _ in points], [y for _, y in points]
    return min(across), min(up), max(across), max(up)


def area(points):
    """How large an outline is, below nothing where it runs clockwise."""
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2


def outlines(glyph, table):
    points, ends, flags = glyph.getCoordinates(table)
    starts = [0, *(end + 1 for end in ends)]
    return [
        ([tuple(p) for p in points[a:b]], [flag & 1 for flag in flags[a:b]])
        for a, b in zip(starts, starts[1:])
    ]


def dots_in(points):
    """2 for a pair of dots drawn as one, 1 for a single dot, 0 for a stroke."""
    left, low, right, high = box(points)
    wide, tall = right - left, high - low
    full = abs(area(points)) / (wide * tall or 1)
    if len(points) in (14, 16) and 235 <= wide <= 300 and 338 <= tall <= 397 and 0.55 < full < 0.72:
        return 1
    if len(points) in (26, 27) and 495 <= wide <= 600 and 400 <= tall <= 440 and 0.5 < full < 0.68:
        return 2
    return 0


def straight(points, flags):
    """An outline in short straight pieces, to paint it with."""
    whole = []
    for i, (point, on) in enumerate(zip(points, flags)):
        whole.append((point, on))
        after, is_on = points[(i + 1) % len(points)], flags[(i + 1) % len(points)]
        if not on and not is_on:
            whole.append((((point[0] + after[0]) / 2, (point[1] + after[1]) / 2), 1))
    first = next(i for i, (_, on) in enumerate(whole) if on)
    whole = whole[first:] + whole[:first]
    out, i = [], 0
    while i < len(whole):
        (ax, ay), (bx, by) = whole[i][0], whole[(i + 1) % len(whole)][0]
        if whole[(i + 1) % len(whole)][1]:
            out.append((ax, ay))
            i += 1
            continue
        cx, cy = whole[(i + 2) % len(whole)][0]
        for t in (0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6):
            u = 1 - t
            out.append((u * u * ax + 2 * t * u * bx + t * t * cx, u * u * ay + 2 * t * u * by + t * t * cy))
        i += 2
    return out


def joints(font):
    """Where the letters are joined to their neighbours, by the name of the sign."""
    at = {}
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = table.ExtSubTable if table.LookupType == 9 else table
            if table.LookupType != 3:
                continue
            for name, record in zip(table.Coverage.glyphs, table.EntryExitRecord):
                for anchor in (record.EntryAnchor, record.ExitAnchor):
                    if anchor:
                        at.setdefault(name, []).append((anchor.XCoordinate, anchor.YCoordinate))
    return at


def ends_of(strokes, joined):
    """The edge with which a sign meets its neighbour, for every joint: from the joint up or down to the other corner."""
    ends = []
    for x, y in joined:
        edge = [q for points, _ in strokes for p, q in points if abs(p - x) <= 60 and abs(q - y) <= 460]
        ends.append((x, min([y, *edge]), max([y, *edge])))
    return ends


def eased(share):
    """From 0 to 1 without a bend."""
    share = max(0, min(1, share))
    return share * share * (3 - 2 * share)


def thinner(strokes, joined):
    """The outlines of the strokes of a sign, every point moved towards the middle of its stroke, less so near a joint."""
    lines = [straight(points, flags) for points, flags in strokes]
    left, low, right, high = box([point for line in lines for point in line])
    left, low = left - 6 * GRAIN, low - 6 * GRAIN
    size = (int((right - left) / GRAIN) + 8, int((high - low) / GRAIN) + 8)
    turns = np.zeros(size[::-1], int)
    for line in lines:
        paper = Image.new("1", size)
        ImageDraw.Draw(paper).polygon([((x - left) / GRAIN, (y - low) / GRAIN) for x, y in line], fill=1)
        turns += np.asarray(paper) * (1 if area(line) > 0 else -1)
    deep = ndimage.distance_transform_edt(turns != 0) * GRAIN
    ends = ends_of(strokes, joined)

    def depth(x, y):
        row, column = int((y - low) / GRAIN), int((x - left) / GRAIN)
        return deep[row, column] if 0 <= row < size[1] and 0 <= column < size[0] else 0

    out = []
    for points, flags in strokes:
        moved = []
        for i, (x, y) in enumerate(points):
            others = [p for p in points[i + 1 :] + points[:i] if p != (x, y)]
            (bx, by), (ax, ay) = others[0], others[-1]
            before, after = math.hypot(x - ax, y - ay), math.hypot(bx - x, by - y)
            ux, uy, vx, vy = (x - ax) / before, (y - ay) / before, (bx - x) / after, (by - y) / after
            nx, ny = -(uy + vy), ux + vx
            turn = math.hypot(nx, ny)
            if turn < 0.3:
                moved.append((x, y))
                continue
            nx, ny = nx / turn, ny / turn
            half, side = 0, 1
            for way in (1, -1):
                most = 0
                for step in range(GRAIN, 150, GRAIN):
                    here = depth(x + way * nx * step, y + way * ny * step)
                    if here + 6 < most:
                        break
                    most = max(most, here)
                if most > half:
                    half, side = most, way
            far = min(LESS * eased((2 * half - FINE) / (THICK - FINE)) / max(0.5, ny * ux - nx * uy), 1.6 * LESS)
            for joint, foot, head in ends:
                far *= eased(math.hypot(x - joint, max(foot - y, 0, y - head)) / JOINT)
            moved.append((x + side * nx * far, y + side * ny * far))
        out.append((moved, flags))
    return out


def lighter(font):
    """Nastaliq with its dots apart and its thick strokes thinner."""
    table, joined = font["glyf"], joints(font)
    signs = [name for name in font.getGlyphOrder() if table[name].numberOfContours > 0]
    pattern, on = next(
        outline
        for name in signs
        for outline in outlines(table[name], table)
        if dots_in(outline[0]) == 1 and len(outline[0]) == 14 and area(outline[0]) < 0
    )
    left, low, right, high = box(pattern)
    middle, wide, tall = ((left + right) / 2, (low + high) / 2), right - left, high - low

    def dot(x, y, across, up, turns):
        points = [(x + (px - middle[0]) * across, y + (py - middle[1]) * up) for px, py in pattern]
        return (points, on) if (area(points) > 0) == (turns > 0) else (points[::-1], on[::-1])

    for name in signs:
        new, strokes, pairs, singles = [], [], [], []
        for points, flags in outlines(table[name], table):
            (x0, y0, x1, y1), kind = box(points), dots_in(points)
            place = ((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, area(points))
            (strokes if kind == 0 else singles if kind == 1 else pairs).append(place if kind else (points, flags))
        if strokes:
            new += thinner(strokes, joined.get(name, []))
        for x, y, w, h, turns in pairs:
            size = min(1, h / 427)
            across, up = (w - wide * size) / 2 * PAIR, (h - tall * size) / 2
            new += [dot(x + way * across, y + way * up, DOT * size, DOT * size, turns) for way in (-1, 1)]
        for x, y, w, h, turns in singles:
            beside = next((b for a, b, *_ in pairs if abs(x - a) < 200 and 200 < abs(y - b) < 480), None)
            away = 0 if beside is None else THIRD if y > beside else -THIRD
            new.append(dot(x, y + away, DOT * w / wide, DOT * h / tall, turns))
        glyph = table[name]
        glyph.coordinates = GlyphCoordinates([(round(x), round(y)) for points, _ in new for x, y in points])
        glyph.flags = array.array("B", [flag for _, flags in new for flag in flags])
        glyph.endPtsOfContours = [int(end) - 1 for end in np.cumsum([len(points) for points, _ in new])]
        glyph.numberOfContours = len(new)
    for name in font.getGlyphOrder():
        if table[name].numberOfContours:
            table[name].recalcBounds(table)
            font["hmtx"][name] = (font["hmtx"][name][0], table[name].xMin)


def written(data, text):
    """How a line comes out: how wide every sign of it is, where it stands, and what it looks like."""
    face = hb.Face(data)
    font = hb.Font(face)
    line = hb.Buffer()
    line.add_str(text)
    line.guess_segment_properties()
    hb.shape(font, line)
    out = []
    for sign, place in zip(line.glyph_infos, line.glyph_positions):
        shape = font.get_glyph_extents(sign.codepoint)
        out.append((place.x_advance, place.x_offset, place.y_offset, sign.cluster, tuple(shape) if shape else None))
    return out


for path, file, family, style in FACES:
    font = trimmed(path, family, style)
    plain = io.BytesIO()
    font.save(plain)
    with open(path, "rb") as whole:
        before = whole.read()
    for line in WORDS.strip().splitlines():
        for word in [line, *line.split()]:
            if written(before, word) != written(plain.getvalue(), word):
                raise SystemExit(f"{family} writes {word} differently")
    if family == "Avaz Nastaliq":
        lighter(font)
    font.flavor = "woff2"
    font.save(f"{DEST}/{file}.woff2")
    print(file, len(font.getGlyphOrder()), "signs", os.path.getsize(f"{DEST}/{file}.woff2"), "bytes")
