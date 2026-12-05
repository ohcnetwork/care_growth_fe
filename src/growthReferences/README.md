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

Both packages are © World Health Organization and published under GPL-3.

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

To regenerate a file, read the WHO table (tab-separated `sex`, `age`, `l`,
`m`, `s`; sex 1 is male, 2 female), and write its rows in age order.
