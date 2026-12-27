# The typefaces of the pages in Farsi

`avaz-nastaliq.woff2` is for titles and poems, and `avaz-zar.woff2` with its bold for
everything that is read or pressed. `src/styles/farsi.css` sets them.

They were made out of IranNastaliq, drawn by Hossein Zahedi, and IRZar, which the
Information Technology Organization of Iran gives away under the SIL Open Font License 1.1
([farsi-fonts](https://github.com/farsi-fonts)). Whole, the three files weigh 420 KB. Only
the letters, figures and signs of Farsi are left in them, with every way in which its letters
join, and they weigh 208. The Nastaliq is also drawn lighter than it was: its dots are smaller
and further apart, for the three of ش ran into each other at the size of a page, and its thick
strokes are a little thinner. The licence asks that a changed typeface goes by another name.

`scripts/typefaces.py` makes them. It holds words against the whole typefaces and stops
where one comes out differently. The licence is in `public/licences/avaz-nastaliq-OFL.txt`
and `public/licences/avaz-zar-OFL.txt`.
