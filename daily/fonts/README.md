# Daily reading font

`noto-sans-sc-reading.woff2` is a self-hosted subset of official Noto Sans SC,
instantiated at genuine weight 400. The derived family is named Daily Noto Sans SC.
It contains 1354 non-ASCII codepoints used by the current generated archive and
its bilingual UI, and is 188,524 bytes. Latin continues to use the existing licensed
Wotfard. No remote font requests are made by readers.

Upstream: https://github.com/google/fonts/tree/main/ofl/notosanssc

Downloaded on 2026-10-27:
- https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf
- https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/OFL.txt

Source TTF SHA-256: `a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da`

Copyright 2014–2021 Adobe; SIL Open Font License 1.1, copied in `OFL.txt`.
The original full 17.8 MB variable font is not shipped. The subset is renamed and
retains the upstream copyright/license metadata. It is not sold separately.

## Updating the subset

Ordinary daily publishing requires only Python's standard library. New glyphs
not in this subset use the explicit system fallback stack (PingFang SC, Hiragino
Sans GB, Microsoft YaHei, Noto Sans CJK SC, sans-serif), so later editions remain
readable. Wotfard remains first for Latin glyphs.

To refresh coverage, obtain the official source above, run `python3 build.py`,
then use an environment with `fonttools` and `brotli` installed:

```
python3 daily/scripts/subset_reading_font.py --family sans /path/to/NotoSansSC.ttf
python3 build.py
```

The helper updates the font URL hash in daily.css; the build then updates the
stylesheet hash in generated HTML. Commit all three together. Update
this file's size and coverage, and verify actual loaded fonts in browser DevTools.
The helper is offline and is not imported by the site build or collector.

## Chinese reading paragraphs: Noto Serif SC

The current serif subset is 240,664 bytes with 1354 non-ASCII codepoints.
Only `.daily-reading p` uses the self-hosted `noto-serif-sc-reading.woff2` at
real weight 400. The derived family is Daily Noto Serif SC. Latin still uses
Wotfard first; headings, date controls and metadata retain their sans-serif stack.
Fallback for new Chinese characters is Songti SC, STSong, Noto Serif CJK SC,
Source Han Serif SC, serif. This is a deliberate Song-style body-text choice;
the prior Noto Sans SC font was very close to the system's Noto Sans CJK SC.

Official upstream: https://github.com/google/fonts/tree/main/ofl/notoserifsc

Downloaded on 2026-10-27:
- https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf
- https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/OFL.txt

Source TTF SHA-256: `050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9`

The source is 25,125,512 bytes and is not shipped. Its SIL OFL 1.1 license and
copyright notice are retained in `NotoSerifSC-OFL.txt` and the font metadata.

After new edition text is merged, regenerate HTML first, refresh both subsets,
and rebuild to update stylesheet cache hashes:

```
python3 build.py
python3 daily/scripts/subset_reading_font.py --family serif /path/to/NotoSerifSC.ttf
python3 daily/scripts/subset_reading_font.py --family sans /path/to/NotoSansSC.ttf
python3 build.py
```

The script requires an explicit family so a Serif source cannot accidentally be
published under the Sans filename. Regular publication does not download fonts
or require fontTools; until refreshed, new glyphs use the documented system stack.

Coverage audited for the 2026-11-12 edition: both subsets include all 1176 Chinese
characters in the generated archive, including every Chinese character introduced
by the new edition. U+0160 (Latin capital S with caron) is absent from these CJK
source fonts but covered by Wotfard. U+2080 (subscript zero), absent from both
CJK sources and Wotfard, remains on the existing fallback stack. The source TTF
SHA-256 values were reverified against the provenance above.

2026-11-14 refresh: official-source checksums reverified; both subsets rebuilt via the repository script after HTML generation, then HTML rebuilt. Both cmap tables cover all 822 unique Han characters in the new reading prose.

2026-11-18 refresh: both official source SHA-256 values reverified; generated HTML, rebuilt both subsets, and rebuilt HTML again. Both regular-weight subsets cover all 1224 Han characters in the archive, including 21 newly introduced Han characters. Serif: 223,880 bytes; Sans: 175,876 bytes; each contains 1263 codepoints.

2026-11-19 refresh: verified both upstream source checksums and rebuilt both regular-weight subsets after generating this edition, then rebuilt HTML. Both cmap tables cover all 1253 unique Han characters in the archive, including 29 new Han characters. Serif: 229,596 bytes; Sans: 179,976 bytes; 1293 codepoints each. Browser Rendered Fonts inspection was blocked by the browser organization policy; static coverage does not substitute for that pending check.

2026-11-20 refresh: verified both official-source checksums, built HTML, rebuilt both genuine weight-400 subsets, and rebuilt HTML. Both cmaps cover all 1283 archive Han characters, including 30 new characters. Serif: 235,484 bytes; Sans: 184,728 bytes; 1324 codepoints each. Actual Rendered Fonts remains unverified because browser organization policy blocks DevTools; static glyph coverage and computed CSS are not substitutes.

2026-11-21 refresh: verified both official-source checksums, generated HTML, rebuilt both genuine weight-400 subsets and rebuilt HTML. Both cmaps cover all 1304 archive Han characters, including 21 new characters. Serif: 239,004 bytes; Sans: 187,636 bytes; 1345 codepoints each. Actual per-glyph Rendered Fonts remains unverified under the reported DevTools organization policy; static coverage is not a substitute.

2026-11-24 refresh: verified both official-source checksums, generated HTML, rebuilt both genuine weight-400 subsets and rebuilt HTML. Both cmaps cover all 1311 archive Han characters, including 7 new characters. Serif: 240,664 bytes; Sans: 188,524 bytes; 1354 codepoints each. Actual per-glyph Rendered Fonts remains unverified under the reported DevTools organization policy; static coverage is not a substitute.

2026-11-25 refresh: both official-source SHA-256 values verified; rebuilt HTML and both genuine weight-400 subsets, then rebuilt HTML again. Both cmaps cover all 1318 archive Han characters, including 7 newly introduced. Serif: 241,644 bytes; Sans: 189,584 bytes; 1364 codepoints each. This is static coverage, not a per-glyph browser check.

2026-11-26 refresh: both official-source SHA-256 values verified; generated the archive, rebuilt both genuine weight-400 subsets, and rebuilt HTML with updated asset hashes. Both cmaps cover all 1328 Han characters in the archive, including 10 newly introduced. Serif: 243,212 bytes; Sans: 190,700 bytes; 1376 codepoints each. Per-glyph browser inspection is not claimed.

2026-12-01 refresh: verified both official-source SHA-256 values and rebuilt both weight-400 subsets from the new archive. Both cmaps cover all 1333 Han codepoints in the archive, including 702 used in the new entry. Serif: 244,008 bytes; Sans: 191,372 bytes; 1381 codepoints each. Glyph coverage was validated statically; per-glyph browser inspection is not claimed.

2026-12-02 refresh: both official-source SHA-256 values verified; rebuilt both
400-weight subsets and regenerated the archive with updated asset hashes. Serif:
245,060 bytes; Sans: 192,328 bytes, each with 1,387 codepoints. Both cmap tables
cover every Han character in the generated archive. Local headless rendered-font
inspection could not run because the Chromium executable was unavailable.

2026-12-06 refresh: verified both official source checksums and regenerated both
weight-400 subsets after building the new edition. Each subset covers 1,392
codepoints, including all Han characters in the generated archive. Serif:
246,440 bytes; Sans: 193,228 bytes.

2026-12-07 refresh: verified both official source checksums and regenerated both
weight-400 subsets after building the new edition. Each subset covers 1,401
codepoints, including all 1,340 Han characters in the generated archive. Serif:
247,652 bytes; Sans: 194,244 bytes. This reports static glyph coverage.

2026-12-08 refresh: verified both official source checksums and regenerated both
weight-400 subsets from the updated archive. Each cmap covers all 1,351 Han
characters, including 11 new characters. Serif: 249,436 bytes; Sans:
195,788 bytes. This is static glyph coverage.

2026-12-09 refresh: verified both official source checksums and regenerated both
weight-400 subsets. Each cmap covers all 1,359 Han characters in the
archive, including 8 newly introduced characters. Serif: 251,068
bytes; Sans: 197,016 bytes. This reports static glyph coverage.

2026-12-10 refresh: checked both official source hashes and rebuilt both
weight-400 subsets. Both static cmaps cover the 1,365 archive Han characters,
including six newly introduced characters. Serif: 251,884 bytes; Sans:
197,604 bytes. Browser per-glyph inspection is not claimed.

2026-12-11 refresh: verified the two official-source checksums, rebuilt the weight-400 subsets, and regenerated the archive. Both cmaps cover all 1369 Han characters in the archive, including four newly introduced ones. Serif: 252,504 bytes; Sans: 198,092 bytes; 1432 codepoints each. These counts are static glyph coverage.

2026-12-12 refresh: verified both upstream SHA-256 values, rebuilt both
weight-400 subsets, and rebuilt the archive. Each cmap covers all 1385 Han
characters in the generated archive, including four new ones; both contain 1437
codepoints. Serif: 253,564 bytes; Sans: 198,688 bytes.

2026-12-15 refresh: verified both upstream hashes and rebuilt both weight-400
subsets. Each cmap covers all 1388 archive Han characters (three new) and
contains 1442 codepoints. Serif: 254,260 bytes; Sans: 199,404 bytes.

2026-12-16 refresh: verified both official source hashes and rebuilt both
weight-400 subsets. Each cmap covers all 1395 archive Han characters and
contains 1449 codepoints. Serif: 255,192 bytes; Sans: 200,104 bytes.

2026-12-17 refresh: verified both official source hashes, rebuilt the two
400-weight subsets, and checked their coverage against all Han characters in
the generated archive. Each subset contains 1462 codepoints.

2026-12-18 refresh: verified both official source SHA-256 hashes, rebuilt
the two regular-weight subsets, and regenerated the archive. Both cmap
tables cover all 1,417 Han codepoints in the archive; each subset has
1,472 codepoints. Serif: 259,056 bytes; Sans: 203,452 bytes.

2026-12-19 refresh: verified both official source hashes, rebuilt both regular-weight
subsets, and regenerated the archive. Both cmaps cover all 1,420 archive Han
codepoints and contain 1,475 codepoints each. Serif: 259,876 bytes; Sans: 203,804 bytes.

2026-12-31 refresh: both official source SHA-256 values reverified; generated HTML, rebuilt both regular-weight subsets and regenerated HTML with updated asset hashes. Both cmap tables cover all 1,428 Han characters used in the archive and each contains 1,484 codepoints. Serif: 261,564 bytes; Sans: 205,032 bytes. These are static glyph checks; local rendered-font inspection was unavailable because the Chromium executable was missing.

2026-12-31 historical archive backfill: both official source SHA-256 hashes reverified; regular-weight subsets rebuilt and checked against all 1,449 Han characters in the updated archive. Serif: 1,508 codepoints, 265,468 bytes; Sans: 1,508 codepoints, 208,064 bytes.

2027-01-01 refresh: verified both official source SHA-256 checksums, rebuilt both weight-400 subsets and regenerated the daily page. Both cmap tables cover all 1,456 Han characters in the archive (seven newly introduced); each contains 1,515 codepoints. Serif: 266,904 bytes; Sans: 209,156 bytes.

2027-01-02 refresh: both official source SHA-256 hashes verified; regenerated the archive, refreshed the regular-weight font subsets, and regenerated HTML with new asset hashes. Both cmaps cover 1,459 Han characters in the archive, including three new codepoints (暗、良、铰). Each subset has 1,518 codepoints. Serif: 267,228 bytes; Sans: 209,500 bytes. Local Chromium was unavailable, so the cmap verification alone is not a rendered-font inspection.
