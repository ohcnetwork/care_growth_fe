# WHO growth references

The LMS tables that growth charts read readings against
(`src/lib/growthReference.ts`). Each chart loads only the file
for its indicator and the child's sex.

## Source

- **WHO Child Growth Standards (2006)**, birth to 5 years, by day of age:
  `weianthro.txt`, `lenanthro.txt`, `hcanthro.txt` and `bmianthro.txt` from
  WHO's [`anthro`](https://github.com/WorldHealthOrganization/anthro) R
  package (`data-raw/growthstandards/`, commit `02aa59c`).
- **WHO Reference 2007**, 5 to 19 years (weight to 10 years), by month of
  age: `wfawho2007.txt`, `hfawho2007.txt` and `bfawho2007.txt` from WHO's
  [`anthroplus`](https://github.com/WorldHealthOrganization/anthroplus) R
  package (`data-raw/growthstandards/`, commit `4a303d4`).

The values are WHO's, unchanged. Cite them as:

- WHO Multicentre Growth Reference Study Group. _WHO Child Growth Standards:
  Length/height-for-age, weight-for-age, weight-for-length,
  weight-for-height and body mass index-for-age: Methods and development._
  Geneva: World Health Organization, 2006.
- de Onis M, Onyango AW, Borghi E, Siyam A, Nishida C, Siekmann J.
  Development of a WHO growth reference for school-aged children and
  adolescents. _Bull World Health Organ_ 2007;85:660–7.

## Licence

The JSON files in this directory are © World Health Organization and are
licensed under the GNU General Public License version 3 (see `COPYING`),
as published in WHO's packages:

- The `days` rows, from birth to 5 years (weight, length/height, head
  circumference and BMI for age), come from `anthro` (License: GPL-3) and are
  GPL-3.0-only.
- The `months` rows, from 5 to 19 years (weight, length/height and BMI for
  age), come from `anthroplus` (License: GPL (>= 3)) and are
  GPL-3.0-or-later.

A file with both parts is distributed as a whole under GPL-3.0. This plugin
is not affiliated with or endorsed by WHO.

## Changes

2026-12-05: converted from WHO's tab-separated tables to JSON. The values
are unchanged:

- the rows were split by sex into one file per sex, and the `sex` column
  dropped;
- the rows were written in age order, and the `age` column dropped: a row's
  position gives its age (`days` from 0, `months` from `from`);
- the `loh` column (L for lying length, H for standing height) of
  `lenanthro.txt` and `bmianthro.txt` was dropped, leaving L, M and S;
- the daily table (`anthro`) and the monthly table (`anthroplus`) were put
  in one file, as `days` and `months`;
- numbers are JSON numbers, so trailing zeros are not written (`0.08390` is
  `0.0839`).

## Format

`<indicator>.<sex>.json`, where sex is `male` or `female`:

```json
{
  "days": [[L, M, S], ...],
  "months": { "from": 60, "lms": [[L, M, S], ...] }
}
```

`days[n]` is the LMS row for an age of `n` days (0–1826). `months.lms[n]` is
the row for `from + n` months; head circumference has no `months`. Units are
kg, cm and kg/m².

To regenerate a file, read the WHO tables (tab-separated `sex`, `age`, `l`,
`m`, `s`, and `loh` in `lenanthro.txt` and `bmianthro.txt`; sex 1 is male, 2
female), and write each sex's L, M and S in age order.
