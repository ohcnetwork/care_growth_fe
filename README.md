# CARE Growth Charts

A frontend-only CARE plugin that adds a **Growth chart** workspace widget: a
child's weight, length/height, head circumference or BMI by age, against the
WHO percentile curves for their sex. CARE core ships none of this code or its
WHO tables. Deployments that want growth charts enable this plugin.

- **References:** the WHO Child Growth Standards (2006) from birth to 5 years,
  then the WHO Reference 2007 (weight to 10 years, length/height and BMI to
  19). Head circumference stops at 5 years.
- **Curves:** P3, P15, P50, P85 and P97, with the 3rd to 97th shaded as the
  normal range.
- **Readings:** the x-axis is the child's age at each reading, from the date
  of birth. Each reading shows its percentile, z-score (LMS method, with
  WHO's restricted z-scores beyond ±3 SD for weight and BMI) and age. Readings
  below P3 or above P97 are flagged Low or High; beyond ±3 SD, Critically low
  or high.
- **Units:** readings in g, lb or oz are read as kg, and readings in mm, m or
  in as cm. Readings in other units are counted and left out.
- **History:** the widget reads the child's readings across encounters, on an
  encounter and on patient history pages. Without access to the patient's
  history, it reads the encounter's readings.
- **Missing data:** without a date of birth, the charts are not drawn and the
  widget says why. For a recorded gender other than male or female, readings
  are charted by age without curves, as WHO has references for boys and girls
  only.

## Measurements read

| Chart                      | LOINC codes               |
| -------------------------- | ------------------------- |
| Weight for age             | 29463-7, 3141-9           |
| Length/height for age      | 3137-7, 8302-2, 8306-3    |
| Head circumference for age | 9843-4, 8287-5            |
| BMI for age                | 39156-5 (BMI as recorded) |

Only final and amended observations are read, as main codes or as components
of a panel.

## Enable

Build the plugin and host `dist/` (including `assets/remoteEntry.js`, the
chunks, the stylesheet and `locale/`). Then either:

- add a plug config, `POST /api/v1/plug_config/`:
  `{"slug": "care_growth_fe", "meta": {"name": "Growth charts", "url": "https://<host>/assets/remoteEntry.js"}}`
  (manage it at `/admin/apps`), or
- build CARE with
  `REACT_ENABLED_APPS=ohcnetwork/care_growth_fe@<host>/assets/remoteEntry.js`.

In the workspace studio, add the **Growth chart** section to an encounter or
patient history page. Its settings choose the WHO references; without a
choice, it shows weight, length/height and head circumference. Saved config:

```json
{ "indicators": ["weight_for_age", "length_for_age"] }
```

The widget type is `care_growth_fe.growth_chart`.

## How it works

The manifest registers `encounterWidgets.growth_chart` with a JSON Schema for
the studio and `supportsPatientHistory: true`. The widget receives CARE's
`patientId`, `encounterId`, `encounter` and `config` props. It reads the
patient's date of birth and gender from the encounter, or from
`GET /api/v1/patient/{id}/` on history pages, and the readings from
`GET /api/v1/patient/{id}/observation/` with `window.CARE_API_URL` and CARE's
`care_access_token` session. It needs no core change or new endpoint.

Each WHO table (one per chart and sex, 6–15 KB gzipped) is its own chunk,
loaded only when a chart needs it. The chart is plain SVG. The stylesheet is
scoped to `.care-growth-fe` and uses CARE's theme tokens. The plugin shares
React, ReactDOM and react-i18next with the host.

## Develop and test

```sh
npm install
npm run dev        # harness at http://127.0.0.1:4182/?demo=1
npm run typecheck
npm run lint
npm test           # unit tests: curves against WHO's published tables, z-scores, units, ages
npm run test:e2e   # Playwright against the harness, with the CARE API mocked
npm run build
npm run preview    # serves dist/ at http://127.0.0.1:4183 with CORS
```

Harness query parameters: `dob` (YYYY-MM-DD, empty for none), `gender`,
`indicators` (comma separated), `history=1` (no encounter) and `demo=1`
(sample readings).

## Data and licence

The plugin's code is MIT (see `LICENSE`). The WHO tables in
`src/growthReferences/` are © World Health Organization and licensed under
GPL-3 (see `src/growthReferences/COPYING`), as published in WHO's `anthro`
(GPL-3.0-only) and `anthroplus` (GPL-3.0-or-later) R packages. The README
there gives their sources, citations and the changes made to them, which
are format only.

The built plugin includes the tables, so it is distributed under GPL-3.0,
with its source at <https://github.com/ohcnetwork/care_growth_fe>.

This plugin is not affiliated with or endorsed by WHO.

## Limits

- Length and height are read as recorded. WHO's 0.7 cm adjustment for
  standing height before 2 years (or lying length after) is not applied, as
  CARE does not record how a child was measured.
- BMI is read from BMI observations; it is not worked out from weight and
  height.
- Weight-for-length/height is not charted.
- Birth weight recorded later (8339-4) is not placed at birth.
- At most 20 pages of 100 readings load.
