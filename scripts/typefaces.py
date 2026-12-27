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
# The licence asks that a changed typeface does not go by its old name. So these are called Avaz
# Nastaliq and Avaz Zar, in the files too.
#
# It needs fonttools, brotli and uharfbuzz. The app itself needs none of this: the files it makes are
# kept in the repository.

import io
import os
import sys

import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont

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
    font.flavor = "woff2"
    font.save(f"{DEST}/{file}.woff2")
    print(file, len(font.getGlyphOrder()), "signs", os.path.getsize(f"{DEST}/{file}.woff2"), "bytes")
