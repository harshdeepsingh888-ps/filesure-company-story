# Company story from MCA filings

**Live link:** https://filesure-company-story-mauve.vercel.app

This page reads a JSON file of a company's MCA filings and shows a one-line verdict, key numbers, revenue and profit charts, a timeline and the problems found in the data.

It opens with the sample file, Tarangini Packaging Private Limited (a made-up company). You can also upload your own JSON file, up to 2 MB. The file is read in the browser and is not sent anywhere.

## Data issues found in the sample file

- **Corrected:** a number was changed.
- **Flagged:** no filed number was changed, but the reader should know.
- **Cleaned:** routine tidying that does not change any figures.

| Issue | Type | How it was handled |
|---|---|---|
| FY 2023-24 accounts say lakhs, but the figures only fit as crores | Corrected | Read as crores (revenue ₹8.91 crore). This is an assumption, and it affects the latest growth figure, so the page says so. |
| FY 2021-22 accounts were filed twice | Flagged | Used the later one, marked "Revised". The first is still on the timeline. |
| No accounts for FY 2020-21 | Flagged | Left as a gap. No growth is calculated across it. |
| No annual return for 6 of the 9 years | Flagged | Shareholder numbers are shown only for years that have a return. |
| Loan repaid (June 2019) before it was registered (January 2020) | Flagged | Date kept as filed and marked "Date disputed". Shown after the registration on the timeline. |
| Filing S1081 is listed twice | Cleaned | Counted once. |
| One date is written as DD/MM/YYYY | Cleaned | Converted to the same format as the rest. |
| Filings are not in date order | Cleaned | Sorted by financial year, then filing date. |
| Accounts use rupees, lakhs and crores | Cleaned | Converted to rupees before comparing years. |

Also checked, with no problems found: name spellings, directors named after leaving, filing dates against financial years, and numbers stored as text. The file has no CIN or period end dates, so those could not be checked.

A unit is corrected only when revenue is more than 20 times out of line with the years on both sides, and exactly one other unit makes both revenue and profit fit. Otherwise the figure is flagged and left as filed.

## Main decisions

- **Next.js, static export:** I use Next.js daily. The page needs no server or API routes, so it builds to plain files.
- **Timeline runs oldest first:** it is the company's story, so it starts at incorporation.
- **FY 2020-21 is shown as a gap:** guessing the figures would mislead anyone relying on them.
- **FY 2016-17 is marked as a partial year:** the company was incorporated on 11 July 2016, so growth from that year to FY 2017-18 is not shown.
- **Both charts use the same unit:** revenue and profit are side by side, so ₹ crore for both avoids misreading.
- **Darker buttons:** the page follows filesure.in's colours, but white text on the main purple was slightly below the 4.5:1 contrast guideline, so buttons use the darker purple.

## Run it locally

Needs Node.js 22.12 or later.

```
npm install
npm run dev
```

Then open http://localhost:3000.

Run the tests, which cover the data cleaning rules:

```
npm test
```

Print the cleaned data in the terminal:

```
npm run cleaned
```

## Where things are

- `lib/clean.ts`: cleaning rules
- `lib/checks.ts`: smaller checks (names, directors, dates, numbers as text)
- `lib/story.ts`: verdict and timeline wording
- `components/`: page sections
- `ai-chats/`: exported AI chats from this project
