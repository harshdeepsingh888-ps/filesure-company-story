import { describe, expect, test } from "vitest";
import sample from "../data/filings.json";
import { cleanFilings, fyOfDate, parseDate, toRupees } from "./clean";

const LAKH = 100_000;

function clean(filings: unknown[]) {
  const result = cleanFilings({ company: "Test Co", filings });
  if (!result.ok) throw new Error(result.message);
  return result.report;
}

/** Accounts in lakhs for back-to-back years starting FY 2015-16. */
function accounts(...rows: { revenue: number; profit: number; unit?: string }[]) {
  return rows.map((row, i) => ({
    id: `S${i + 1}`,
    form: "Accounts",
    filed: `${2016 + i}-10-30`,
    financial_year: `${2015 + i}-${16 + i}`,
    unit: "lakhs",
    ...row,
  }));
}

describe("the Tarangini file", () => {
  const result = cleanFilings(sample);
  if (!result.ok) throw new Error(result.message);
  const { report } = result;
  const year = (fy: string) => report.years.find((y) => y.fy === fy)!;

  test("every year ends up in rupees, with 2020-21 left as a gap", () => {
    expect(report.years.map((y) => [y.fy, y.revenue, y.profit])).toEqual([
      ["2016-17", 1_840_000, -310_000],
      ["2017-18", 9_640_000, 410_000],
      ["2018-19", 21_470_000, 1_820_000],
      ["2019-20", 19_830_000, -2_260_000],
      ["2020-21", null, null],
      ["2021-22", 41_290_000, 2_980_000],
      ["2022-23", 63_800_000, 5_400_000],
      ["2023-24", 89_100_000, 7_700_000],
      ["2024-25", 112_460_000, 10_230_000],
    ]);
  });

  test("only 2023-24 has its unit corrected", () => {
    expect(report.years.filter((y) => y.status === "corrected").map((y) => y.fy)).toEqual(["2023-24"]);
    expect(year("2023-24")).toMatchObject({ statedUnit: "lakhs", usedUnit: "crores" });
    expect(report.years.filter((y) => y.status === "flagged")).toEqual([]);
  });

  test("no growth figure is calculated across the gap", () => {
    expect(year("2021-22").revenueGrowthPct).toBeNull();
    expect(year("2024-25").revenueGrowthPct).toBe(26.2);
  });

  test("uses the revised 2021-22 accounts and keeps the original", () => {
    expect(year("2021-22").filingId).toBe("S1171");
    expect(report.filings.find((f) => f.id === "S1166")?.supersededBy).toBe("S1171");
  });

  test("counts S1081 once, even though its two dates are written differently", () => {
    expect(report.filings.filter((f) => f.id === "S1081")).toHaveLength(1);
    expect(report.filings).toHaveLength(18);
  });

  test("keeps the loan repayment date but marks it as disputed", () => {
    expect(report.filings.find((f) => f.id === "S1190")).toMatchObject({ filed: "2019-06-30", dateDisputed: true });
  });

  test("counts for the verdict line", () => {
    expect(report.issueCount).toBe(5);
    expect(report.growthIssueCount).toBe(1);
  });
});

describe("the 20x unit rule", () => {
  const statuses = (rows: ReturnType<typeof accounts>) => clean(rows).years.map((y) => y.status);

  test("leaves fast but believable growth alone", () => {
    expect(statuses(accounts({ revenue: 18, profit: 1 }, { revenue: 96, profit: 4 }, { revenue: 900, profit: 40 })))
      .toEqual(["reported", "reported", "reported"]);
  });

  test("also corrects a year that is too big", () => {
    const report = clean(accounts(
      { revenue: 400, profit: 30 }, { revenue: 500, profit: 35, unit: "crores" }, { revenue: 600, profit: 40 },
    ));
    expect(report.years[1]).toMatchObject({ status: "corrected", usedUnit: "lakhs", revenue: 500 * LAKH });
  });

  test("a loss does not stop the correction", () => {
    expect(statuses(accounts({ revenue: 400, profit: 30 }, { revenue: 5, profit: -0.3 }, { revenue: 600, profit: 40 })))
      .toEqual(["reported", "corrected", "reported"]);
  });

  test("only flags when revenue would fit but profit would not", () => {
    const report = clean(accounts({ revenue: 400, profit: 30 }, { revenue: 5, profit: 30 }, { revenue: 600, profit: 40 }));
    expect(report.years[1]).toMatchObject({ status: "flagged", revenue: 5 * LAKH });
  });

  test("only flags the latest year, because it has one neighbour", () => {
    const report = clean(accounts({ revenue: 400, profit: 30 }, { revenue: 500, profit: 35 }, { revenue: 6, profit: 0.4 }));
    expect(report.years[2]).toMatchObject({ status: "flagged", revenue: 6 * LAKH });
    expect(report.growthIssueCount).toBe(1);
  });
});

describe("dates, money and bad records", () => {
  test("reads day/month/year and rejects impossible dates", () => {
    expect(parseDate("29/10/2019")).toBe("2019-10-29");
    expect(parseDate("05/04/2019")).toBe("2019-04-05");
    expect(parseDate("2019-02-30")).toBeNull();
    expect(parseDate("last week")).toBeNull();
  });

  test("the financial year changes on 1 April", () => {
    expect(fyOfDate("2020-03-31")).toBe("2019-20");
    expect(fyOfDate("2020-04-01")).toBe("2020-21");
  });

  test("converts to whole rupees", () => {
    expect(toRupees(8.91, "crores")).toBe(89_100_000);
    expect(toRupees(1124.6, "lakhs")).toBe(112_460_000);
  });

  test("the same ID with different details is flagged, not merged", () => {
    const [a] = accounts({ revenue: 100, profit: 5 });
    const report = clean([a, { ...a, revenue: 120 }]);
    expect(report.filings).toHaveLength(2);
    expect(report.issues.map((i) => i.rule)).toContain("id-clash");
  });

  test("skips records it can't read and says why", () => {
    const [good, badUnit] = accounts({ revenue: 100, profit: 5 }, { revenue: 1, profit: 1, unit: "millions" });
    const report = clean([good, badUnit, "oops", { id: "S9", form: "Loan registered", filed: "soon" }]);
    expect(report.filings).toHaveLength(1);
    expect(report.skipped.map((s) => s.position)).toEqual([2, 3, 4]);
  });

  test("says so when the latest accounts can't be read", () => {
    const [a, b, c] = accounts({ revenue: 100, profit: 5 }, { revenue: 120, profit: 6 }, { revenue: 1, profit: 1, unit: "millions" });
    const report = clean([a, b, c]);
    expect(report.unreadLatest).toBe("FY 2017-18 accounts");
    expect(report.growthIssueCount).toBe(1);
    expect(clean([a, b, { ...c, financial_year: "last year" }]).unreadLatest).toBe("newest accounts");
  });

  test("an unreadable older year does not count as the latest", () => {
    const [a, b, c] = accounts({ revenue: 100, profit: 5 }, { revenue: 1, profit: 1, unit: "millions" }, { revenue: 120, profit: 6 });
    const report = clean([a, b, c]);
    expect(report.unreadLatest).toBeNull();
    expect(report.years.map((y) => y.status)).toEqual(["reported", "missing", "reported"]);
  });

  test("explains files it can't use instead of crashing", () => {
    expect(cleanFilings(null)).toMatchObject({ ok: false, error: "wrong-structure" });
    expect(cleanFilings({ filings: [] })).toMatchObject({ ok: false, error: "no-filings" });
    expect(cleanFilings({ filings: ["x"] })).toMatchObject({ ok: false, error: "no-usable-filings" });
  });
});
