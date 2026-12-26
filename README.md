# CIN & LLPIN Checker

Client-side web app for checking the format and encoded MCA codes of Indian CINs and LLPINs. Built with Vite, React, TypeScript, and Tailwind CSS. No backend, no API calls, no data leaves the browser.

## What it does

- Validates a single identifier or a pasted batch (one per line or comma-separated).
- Normalizes whitespace, surrounding quotes, trailing commas, and letter casing.
- Deduplicates repeated lines after normalization (including mixed-case values and hyphenated vs. unhyphenated LLPINs).
- Filters results by `All`, `Valid`, `Warnings`, `Invalid`, and `Duplicates` (plus `Other (FCRN)` when present), with search by ID, state/ROC, or message.
- Paginates results at 50 rows per page (table on desktop, stacked cards under 768px).
- Expands each row to show character-by-character boxes, highlighting only the segment(s) with an error or warning and showing the reason.
- Exports filtered results (or duplicates) to CSV and copies only the invalid lines.

## Rules checked

### CIN (21 characters)

- **Length:** Must be exactly 21 characters. Shorter/longer values resembling a CIN (e.g., 20 or 22 characters) are flagged with the exact length error.
- **Position 1 — Listing status:** Must be `L` (Listed) or `U` (Unlisted).
- **Positions 2–6 — NIC code:** Must be 5 digits. Displayed raw without an industry name lookup table.
- **Positions 7–8 — State / ROC code:** Checked against verified MCA codes in `src/data/mcaCodes.ts`, including:
  - All 28 states and Union Territories (`CT` for Chhattisgarh, with a hint if `CG` is entered; `SK` for Sikkim; `LH` for Ladakh; merged UTs `DD`/`DN`).
  - Paired legacy/current codes: `OR`/`OD` (Odisha), `TG`/`TS` (Telangana), `UR`/`UT` (Uttarakhand).
  - City/sub-ROC codes: `PN` (Pune, Maharashtra), `TZ` (Coimbatore, Tamil Nadu).
  - The 5 ROC codes added under MCA Notification `S.O. 4850(E)` (effective 16 Feb 2026): `DC` (Delhi-II), `UW` (UP-II, Noida), `MR` (Mumbai-II, Navi Mumbai), `ME` (Nagpur), `WR` (Kolkata-II). Pairing these with a pre-2026 year raises a warning.
- **Positions 9–12 — Incorporation year:** Must be 4 digits between `1850` and the current year. Future years fail validation.
- **Positions 13–15 — Company type:** Must be one of `PTC`, `PLC`, `OPC`, `NPL`, `FTC`, `FLC`, `GOI`, `SGC`, `GAP`, `GAT`, `ULL`, `ULT`. `FLC` includes a note because reference guides describe it inconsistently.
- **Positions 16–21 — Registration number:** Must be 6 digits and cannot be `000000`.
- **Cross-field warning:** `L` paired with `PTC` or `OPC` raises a warning (equity-listed companies are normally `PLC`; privately placed debt-listed private companies normally remain `U` under Rule 2A).

### LLPIN

- Matches 3 uppercase letters, an optional hyphen, and 4 digits (e.g., `AAA-1234` or `AAA1234`).
- Normalizes missing hyphens to `AAA-1234` with an informational note.
- Rejects `0000` as the numeric sequence.

### FCRN (recognized, not validated as CIN/LLPIN)

- Matches `F` followed by 5 digits (e.g., `F01304`) and labels it as a Foreign Company Registration Number (Form FC-1 / Section 380).

## Limitations

This app only checks **format and encoded MCA codes**. It does **not** connect to the Ministry of Corporate Affairs (MCA) and cannot verify:

- Whether an entity exists or matches a given company name.
- Live status (Active, Strike Off, Dissolved, Amalgamated, etc.).
- Whether an entity changed its listing status, state, or class after incorporation.

Always verify live status and entity details on the official MCA portal (`https://www.mca.gov.in`).

## Local commands

Requires Node.js (tests use the built-in Node test runner with TypeScript stripping, e.g., Node 24+).

```bash
npm install      # install dependencies
npm run dev      # start local Vite dev server
npm test         # run unit tests (src/lib/*.test.ts)
npm run build    # type-check (tsc --noEmit) and build dist/
npm run preview  # preview the production build locally
```

## Deployment

Standard static Vite build (`npm run build` outputs `dist/`). Works out of the box on Vercel or Netlify with no backend configuration.
