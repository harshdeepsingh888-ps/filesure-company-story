// Turns the cleaned report into the words on the page. Fixed rules, no AI text.
import { toRupees } from "./clean";
import { formatDate, formatInr } from "./format";
import type { Filing, Report, Unit, Year } from "./types";

// ---------- Verdict ----------

export function verdict(report: Report): string {
  const { unreadLatest } = report;
  const latest = report.years.at(-1); // the last year always has accounts
  if (!latest) {
    return unreadLatest
      ? `We couldn't read the ${unreadLatest}, so there is no revenue or profit to judge.`
      : "This file has no accounts, so there is no revenue or profit to judge.";
  }
  const warning = unreadLatest ? `We couldn't read the ${unreadLatest}, so this is based on FY ${latest.fy}. ` : "";
  return warning + judge(report, latest);
}

function judge(report: Report, latest: Year): string {
  const growth = latest.revenueGrowthPct;
  const profitable = latest.profit! > 0;
  const mark = report.growthIssueCount > 0 ? "*" : "";
  const revenue = `${formatInr(latest.revenue!)} in FY ${latest.fy}`;

  if (growth === null) {
    const why = report.years.at(-2)?.partialFrom
      ? "The year before was a partial year, so we don't show growth."
      : "There is no year just before it to measure growth.";
    return `${profitable ? "Profitable" : "Not profitable"}: revenue was ${revenue}. ${why}`;
  }
  if (growth > 0) {
    return `${profitable ? "Growing and profitable" : "Growing, but not profitable"}: revenue reached ${revenue}, up ${growth}%${mark}.`;
  }
  if (growth < 0) {
    return `${profitable ? "Profitable, but shrinking" : "Shrinking and not profitable"}: revenue was ${revenue}, down ${-growth}%${mark}.`;
  }
  return `${profitable ? "Steady and profitable" : "Flat and not profitable"}: revenue was ${revenue}, the same as the year before.`;
}

export function issueSummary(report: Report): string {
  const { issueCount, growthIssueCount } = report;
  if (issueCount === 0) return "No data issues found";
  const found = `${issueCount} data ${issueCount === 1 ? "issue" : "issues"} found`;
  if (growthIssueCount === 0) return `${found}, none affect growth`;
  return `${found}, ${growthIssueCount} ${growthIssueCount === 1 ? "affects" : "affect"} growth`;
}

// ---------- Key numbers ----------

export function marginPct(year: Year | undefined): number | null {
  if (!year || year.revenue === null || year.profit === null || year.revenue <= 0) return null;
  return Math.round((year.profit / year.revenue) * 1000) / 10;
}

/** When growth leans on a doubtful year, also give growth since the last year that needed no change. */
export function growthSinceSafeYear(years: Year[]): string | null {
  const latest = years.at(-1);
  const before = years.at(-2);
  if (!latest || !before || latest.status !== "reported") return null;
  if (before.status !== "corrected" && before.status !== "flagged") return null;

  const safe = years.slice(0, -2).findLast((year) => year.status === "reported" && !year.partialFrom && year.revenue! > 0);
  if (!safe) return null;
  const change = Math.round((latest.revenue! / safe.revenue! - 1) * 1000) / 10;
  return `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% since FY ${safe.fy}, using only figures as filed`;
}

// ---------- Timeline ----------

export type TimelineEvent = {
  filing: Filing;
  text: string;
  tag: string | null;
  milestone: boolean; // something that happened, rather than a yearly filing
};
export type TimelineYear = { fy: string; missing: boolean; partial: boolean; headline: string | null; note: string | null; events: TimelineEvent[] };

export function buildTimeline(report: Report): TimelineYear[] {
  const ordered = placeDisputed(report.filings);
  const byFy = new Map<string, Filing[]>(report.years.map((year) => [year.fy, []]));
  for (const filing of ordered) {
    const anchor = filing.showAfter && ordered.find((other) => other.id === filing.showAfter);
    const fy = anchor ? anchor.storyFy : filing.storyFy;
    if (!byFy.has(fy)) byFy.set(fy, []);
    byFy.get(fy)!.push(filing);
  }

  const fys = [...byFy.keys()].sort();
  return fys.map((fy) => {
    const year = report.years.find((y) => y.fy === fy);
    return {
      fy,
      missing: year?.status === "missing",
      partial: Boolean(year?.partialFrom),
      headline: year ? yearHeadline(year, report.years) : null,
      note: year ? partialYearNote(year, report.years) : null,
      events: byFy.get(fy)!.map((filing) => ({
        filing,
        text: describe(filing, year),
        tag: tagFor(filing, year),
        milestone: filing.form !== "Accounts" && filing.form !== "Annual return",
      })),
    };
  });
}

/** Move a filing with a disputed date to just after the one it must follow. */
function placeDisputed(filings: Filing[]): Filing[] {
  const ordered = filings.filter((filing) => !filing.showAfter);
  for (const filing of filings.filter((f) => f.showAfter)) {
    const anchor = ordered.findIndex((other) => other.id === filing.showAfter);
    ordered.splice(anchor + 1, 0, filing);
  }
  return ordered;
}

/** "11 Jul 2016 to 31 Mar 2017" */
export function partialPeriod(year: Year): string {
  return `${formatDate(year.partialFrom!)} to 31 Mar ${Number(year.fy.slice(0, 4)) + 1}`;
}

function partialYearNote(year: Year, years: Year[]): string | null {
  if (year.partialFrom) return `Covers only ${partialPeriod(year)}, because the company was incorporated partway through the year.`;
  const before = years[years.indexOf(year) - 1];
  if (!before?.partialFrom || year.status === "missing") return null;
  return `Growth is not shown, because FY ${before.fy} was a partial year.`;
}

function yearHeadline(year: Year, years: Year[]): string {
  if (year.status === "missing") return "No accounts in this data";

  const earlier = years.slice(0, years.indexOf(year)).filter((y) => y.revenue !== null);
  const last = earlier.at(-1);
  const revenue = formatInr(year.revenue!);
  const growth = year.revenueGrowthPct;

  let text: string;
  if (!last) text = `First accounts show revenue of ${revenue}`;
  else if (last.partialFrom && years.indexOf(last) === years.indexOf(year) - 1) text = `Revenue of ${revenue} in the first full year`;
  else if (growth === null) text = `Revenue of ${revenue}, against ${formatInr(last.revenue!)} in FY ${last.fy}`;
  else if (growth >= 100) text = `Revenue grew ${(1 + growth / 100).toFixed(1)} times to ${revenue}`;
  else if (growth > 0) text = `Revenue up ${growth}% to ${revenue}`;
  else if (growth < 0) text = `Revenue down ${-growth}% to ${revenue}`;
  else text = `Revenue level at ${revenue}`;

  if (year.profit! < 0) return `${text}, with a loss of ${formatInr(-year.profit!)}`;
  const firstProfit = last && year.profit! > 0 && earlier.every((y) => y.profit! <= 0);
  return firstProfit ? `${text}, with a first profit of ${formatInr(year.profit!)}` : text;
}

function describe(filing: Filing, year: Year | undefined): string {
  const { raw } = filing;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  const count = (value: unknown) => (typeof value === "number" ? value.toLocaleString("en-IN") : null);
  const money = (value: unknown) => (typeof value === "number" ? formatInr(value) : null);

  switch (filing.form) {
    case "Incorporation": {
      const names = Array.isArray(raw.directors) ? raw.directors.filter((n) => typeof n === "string") : [];
      const capital = money(raw.capital_inr);
      return [
        "Company incorporated",
        capital && ` with ${capital} capital`,
        names.length > 0 && `. ${names.length === 1 ? "Director" : "Directors"}: ${names.join(", ")}`,
      ].filter(Boolean).join("");
    }
    case "Accounts": {
      const used = year?.filingId === filing.id && !filing.supersededBy;
      const unit = raw.unit as Unit;
      const revenue = used ? year!.revenue! : toRupees(raw.revenue as number, unit);
      const profit = used ? year!.profit! : toRupees(raw.profit as number, unit);
      const result = profit < 0 ? `loss ${formatInr(-profit)}` : `profit ${formatInr(profit)}`;
      return `Accounts: revenue ${formatInr(revenue)}, ${result}`;
    }
    case "Annual return": {
      const holders = count(raw.shareholders);
      return holders ? `Annual return: ${holders} ${holders === "1" ? "shareholder" : "shareholders"}` : "Annual return";
    }
    case "Share allotment": {
      const [shares, raised] = [count(raw.shares), money(raw.raised_inr)];
      if (raised && shares) return `Raised ${raised} by issuing ${shares} shares`;
      return raised ? `Raised ${raised} by issuing shares` : "New shares issued";
    }
    case "Loan registered":
    case "Loan repaid": {
      const loan = [money(raw.amount_inr), "loan", text(raw.lender) && `from ${text(raw.lender)}`].filter(Boolean).join(" ");
      return `${loan[0].toUpperCase()}${loan.slice(1)} ${filing.form === "Loan repaid" ? "repaid" : "registered"}`;
    }
    case "Director left":
      return `${text(raw.name) ?? "A director"} left as director`;
    case "Director joined":
      return `${text(raw.name) ?? "A new director"} joined as director`;
    default:
      return filing.form;
  }
}

function tagFor(filing: Filing, year: Year | undefined): string | null {
  if (filing.supersededBy) return `Replaced by ${filing.supersededBy}`;
  if (filing.dateDisputed) return "Date disputed";
  if (year?.filingId === filing.id && year.status === "corrected") return "Unit corrected";
  if (year?.filingId === filing.id && year.status === "flagged") return "Check figures";
  if (filing.raw.note === "Revised") return "Revised";
  return null;
}
