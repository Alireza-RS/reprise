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
# Nothing is changed about the shape of a letter or the place of a dot: they stay as they were drawn.
#
# Windows draws the letters of a page with coloured fringes at their edges, and light letters on a dark
# page a fifth thicker than they are. Text to be read can bear that. A line of calligraphy cannot, for
# its edges are cut by a reed. So the words that the app itself writes in Nastaliq are also written down
# as shapes, borrowed/typefaces/nastaliq.json, which a browser fills exactly, on every screen. The
# typeface is there for what somebody else has written, such as the name of a recording.
#
# The licence asks that a changed typeface does not go by its old name. So these are called Avaz
# Nastaliq and Avaz Zar, in the files too.
#
# It needs fonttools, brotli, uharfbuzz and skia-pathops. The app itself needs none of this: the files
# it makes are kept in the repository.

import io
import json
import os
import sys

import pathops
import uharfbuzz as hb
from fontTools import subset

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


# What the app itself writes in Nastaliq: titles, names, and the halves of the verses. What is new on a
# page is added here too: a test in tests/farsi.test.ts says when something is missing.
DRAWN = """
آواز سنتی نت اصلی دستگاه درآمد تحریر
نت‌هایی که پیانو نداره تحریر چیه
درآمد ماهور شور سه‌گاه چهارگاه همایون نوا راست‌پنج‌گاه ابوعطا بیات ترک افشاری دشتی اصفهان
محمدرضا شجریان همایون شجریان حمیرا هایده سهراب پورناظری
بماندند یک مجلس اندر شگفت همی هرکسی رای دیگر گرفت
رفیقان قدر یکدیگر بدانیـد اجل سنگست و آدم مثل شیشه
با من صنما دل یک دله کن گر سـر ننهم آنگه گله کن
هر کسی کو دور ماند از اصل خویش باز جوید روزگـار وصل خویش
در پس آینه طوطی‌صفتم داشـته‌اند آن چه استاد ازل گفت بگو، می‌گویم
چه راه می‌زند این مطرب مقام شناس که در میان غـزل قول آشنا آورد
بلبل ز شاخ سرو به گلبانگ پهلوی می‌خواند دوش درس مقامات معنوی
نت توی گلوته یه جمله، یه نفس برگشتن به نت اصلی درآمد چیه ضرب آواز توی شعره دستگاه چیه تحریر رو چطور یاد می‌گیرن اوج و فرود از اول تا آخر
غزل گفتی و در سفتی بیا و خوش بخوان حافظ که بر نظـم تو افشاند فلـک عقد ثریا را
دو دهـان داریم گویـا هم‌چـو نی یک دهان پنهان‌ست در لب‌های وی
آتش است این بانگ نای و نیست باد هر که این آتـش ندارد نیست بـاد
ما به فلک بوده‌ایم یار ملک بوده‌ایم باز همان جا رویم جمله که آن شهر ماست
بشنو این نی چون شکایت می‌کند از جدایی‌ها حکـایت می‌کند
بخت جوان دارد آن که با تو قرین است پیر نگردد که در بهشت بـرین است
گر دشمنم ایذا کند و دوست ملامت من فارغم از هر چه بگویند که هستم
مطرب عشق عجب ساز و نوایی دارد نقـش هر نغمه که زد راه به جایی دارد
ما ز بالاییم و بالا می‌رویم ما ز دریاییم و دریا می‌رویم
ماجرای من و معشوق مرا پایان نیست هر چه آغـاز ندارد نپذیرد انجـام
بگذار تا مقابل روی تو بگذریم دزدیده در شمایل خوب تو بنگریم
فاش می‌گویم و از گفته خود دلشادم بنده عشقم و از هر دو جهان آزادم
صلاح کار کجا و من خـراب کجا ببین تفاوت ره کز کجاست تا به کجا
اگر ز کوی تو بویی به من رسـاند باد به مژده جان و جهان را به باد خواهم داد
شب فراق که داند که تا سحر چندست مگر کسی که به زندان عشق در بندست
آن نه روی است که من وصف جمالش دانم این حدیث از دگری پرس که من حیـرانم
گو خلق بدانند که من عاشق و مستـم آوازه درست است که من توبه شکستم
تو همچو صبحی و من شـمع خلوت سحرم تبسمی کن و جان بین که چون همی‌سپرم
مناجات در شور همایون بیات ترک افشاری دشتی مخالف سه‌گاه
جاش کجاست؟
ثنـا و حمد بی‌پایان خدا را که صنعش در وجود آورد ما را
بودم بر آن که عشق تو پنهان کنم ولیک شهـری تمام غلغله و ماجرای توست
ای خدا این وصل را هجران مکن سرخوشان عشق را نالان مـکن
الهی سینه‌ای ده آتـش افروز در آن سینه دلی وان دل همه سوز
ای حیات دل هر زنده دلی سرخ رویی ده هر جا خجـلی
"""
# So many units of a drawing are as long as the letters are large.
FINE = 1024


def trimmed(path, family, style):
    """A typeface with nothing in it but Farsi, under its new name."""
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.glyph_names = False
    # (Shifted to the points of a screen the strokes of a reed would be bent.)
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


def outline(sign, among):
    """A letter as strings for the "d" of a path, each with the place where it starts, y downwards."""
    whole = pathops.Path()
    among[sign].draw(whole.getPen(glyphSet=among))
    # (All outer lines run the same way round then, so that the letters of a word may lie over each other.)
    whole.simplify(fix_winding=True, keep_starting_points=True)
    lines, at, bend = [], (0, 0), None

    def scaled(point):
        return round(point[0] * FINE / 2048), round(-point[1] * FINE / 2048)

    def told(*points):
        text = ""
        for x, y in points:
            for n in (x - at[0], y - at[1]):
                text += str(n) if n < 0 or not text else f" {n}"
        return text

    for verb, points in whole.segments:
        if verb == "moveTo":
            at, bend = scaled(points[0]), None
            lines += [*at, ""]
        elif verb == "lineTo":
            here = scaled(points[0])
            if here != at:
                lines[-1] += "l" + told(here)
            at, bend = here, None
        elif verb == "qCurveTo":
            for k, control in enumerate(points[:-1]):
                last = k == len(points) - 2
                after = points[k + 1]
                end = scaled(after if last else ((control[0] + after[0]) / 2, (control[1] + after[1]) / 2))
                by = scaled(control)
                # Where a bend goes on as smoothly as it came, the path need not say where it is drawn to.
                on = bend and (2 * at[0] - bend[0], 2 * at[1] - bend[1])
                if on and abs(on[0] - by[0]) <= 1 and abs(on[1] - by[1]) <= 1:
                    lines[-1] += "t" + told(end)
                    by = on
                else:
                    lines[-1] += "q" + told(by, end)
                at, bend = end, by
        elif verb in ("closePath", "endPath"):
            lines[-1] += "z"
        else:
            raise SystemExit(f"{sign} has a {verb}")
    return lines


def drawn(data, font):
    """Every word of DRAWN: how wide it is, how far it reaches up, and which outlines stand where in it."""
    face = hb.Face(data)
    pen, among, order = hb.Font(face), font.getGlyphSet(), font.getGlyphOrder()
    shapes, tops, places, words = [], [], {}, {}
    for line in DRAWN.strip().splitlines():
        letters = [place for word in reversed(line.split()) for place in [*written(data, word), None]]
        whole = [place for place in written(data, line)]
        # A word has to look the same alone as it does in its line.
        gap = written(data, " ")[0][0]
        if sum(place[0] for place in whole) != sum(place[0] if place else gap for place in letters) - gap:
            raise SystemExit(f"{line} cannot be drawn word by word")
        for word in line.split():
            text = hb.Buffer()
            text.add_str(word)
            text.guess_segment_properties()
            hb.shape(pen, text)
            across, up, high, own = 0, 0, 0, []
            for sign, place in zip(text.glyph_infos, text.glyph_positions):
                name = order[sign.codepoint]
                if name not in places:
                    places[name] = len(shapes)
                    shapes.append(outline(name, among))
                    shape = pen.get_glyph_extents(sign.codepoint)
                    tops.append(shape.y_bearing if shape else 0)
                if shapes[places[name]]:
                    x, y = across + place.x_offset, up + place.y_offset
                    own += [places[name], round(x * FINE / 2048), round(-y * FINE / 2048)]
                    high = max(high, y + tops[places[name]])
                across, up = across + place.x_advance, up + place.y_advance
            words[word] = [round(across * FINE / 2048), round(high * FINE / 2048), *own]
    return {"fine": FINE, "gap": round(gap * FINE / 2048), "shapes": shapes, "words": words}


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
        with open(f"{DEST}/nastaliq.json", "w", encoding="utf-8") as shapes:
            json.dump(drawn(plain.getvalue(), font), shapes, ensure_ascii=False, separators=(",", ":"))
            shapes.write("\n")
    font.flavor = "woff2"
    font.save(f"{DEST}/{file}.woff2")
    print(file, len(font.getGlyphOrder()), "signs", os.path.getsize(f"{DEST}/{file}.woff2"), "bytes")
