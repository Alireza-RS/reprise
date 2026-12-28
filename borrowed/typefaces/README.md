# The typefaces that come with the app

`src/styles/fonts.css` names all of them.

## The Folio and Nocturne looks

`cormorant-garamond-*`, `playfair-display-*` and `dm-mono-*` are Cormorant Garamond, Playfair
Display and DM Mono as Google Fonts gives them away, unchanged, taken from the packages of
[Fontsource](https://fontsource.org) in version 5.3.1. All three are under the SIL Open Font
License 1.1, and the texts are in `public/licences/`.

## The pages in Farsi

`avaz-nastaliq.woff2` is for titles and poems, and `avaz-zar.woff2` with its bold for
everything that is read or pressed. `src/styles/farsi.css` sets them.

They were made out of IranNastaliq, drawn by Hossein Zahedi, and IRZar, which the
Information Technology Organization of Iran gives away under the SIL Open Font License 1.1
([farsi-fonts](https://github.com/farsi-fonts)). Whole, the three files weigh 420 KB. Only
the letters, figures and signs of Farsi are left in them, with every way in which its letters
join, and they weigh 196. No letter is changed and no dot is moved. The licence asks that a
changed typeface goes by another name.

`scripts/typefaces.py` makes them. It holds words against the whole typefaces and stops
where one comes out differently. It also writes down the titles, names and verses of the app
itself as shapes (`nastaliq.json`), which `src/ui/Nastaliq.tsx` draws: the letters
of a screen have soft or coloured edges, and calligraphy is cut by a reed. The licence is in `public/licences/avaz-nastaliq-OFL.txt`
and `public/licences/avaz-zar-OFL.txt`.
