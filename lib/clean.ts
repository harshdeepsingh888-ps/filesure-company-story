import { runSmallerChecks } from "./checks";
import { formatDate, formatInr } from "./format";
import type { CleanResult, Filing, Issue, Skipped, Unit, Year } from "./types";

/** A year must be more than this many times out of line before we doubt its unit. */
export const OUT_OF_LINE = 20;

const RUPEES_PER: Record<Unit, number> = { rupees: 1, lakhs: 1e5, crores: 1e7 };
const UNITS = Object.keys(RUPEES_PER) as Unit[];

// affectsGrowth is worked out once, at the end, when the latest year is known.
type NewIssue = Omit<Issue, "affectsGrowth">;

export function cleanFilings(input: unknown): CleanResult {
  if (!isObject(input) || !Array.isArray(input.filings)) {
    return { ok: false, error: "wrong-structure", message: 'This file has no "filings" list.' };
  }
  if (input.filings.length === 0) {
    return { ok: false, error: "no-filings", message: "This file has no filings in it." };
  }

  const issues: NewIssue[] = [];
  const { filings: valid, skipped } = readFilings(input.filings, issues);
  if (valid.length === 0) {
    return { ok: false, error: "no-usable-filings", message: "None of the filings in this file could be read." };
  }

  const unique = removeDuplicates(valid, issues);
  const filings = sortOldestFirst(unique, issues);
  const years = buildYears(filings, issues);
  fixUnits(years, issues);
  flagBigJumps(years, issues);
  markPartialYear(filings, years);
  addGrowth(years);
  flagMissingReturns(filings, years, issues);
  flagLoanOrder(filings, issues);
  const alsoChecked = runSmallerChecks(input.filings, filings, issues);
  const unreadLatest = flagUnreadLatest(skipped, filings, years, issues);

  const finalIssues = markGrowthIssues(issues, years);
  const counted = finalIssues.filter((issue) => issue.kind !== "cleaned");

  return {
    ok: true,
    report: {
      company: typeof input.company === "string" && input.company.trim() ? input.company.trim() : "Unnamed company",
      filings,
      years,
      issues: finalIssues,
      alsoChecked,
      skipped,
      unreadLatest,
      issueCount: counted.length,
      growthIssueCount: counted.filter((issue) => issue.affectsGrowth).length,
    },
  };
}

// ---------- Step 1: read each record, tidy its date, skip what can't be used ----------

function readFilings(records: unknown[], issues: NewIssue[]) {
  const filings: Filing[] = [];
  const skipped: Skipped[] = [];
  const redated: string[] = [];

  records.forEach((record, index) => {
    const id = isObject(record) && typeof record.id === "string" ? record.id : null;
    const accounts =
      isObject(record) && record.form === "Accounts"
        ? { fy: isFy(record.financial_year) ? record.financial_year : null, filed: parseDate(record.filed) }
        : undefined;
    const skip = (reason: string) => skipped.push({ position: index + 1, id, reason, accounts });

    if (!isObject(record)) return skip("Not a filing record");
    if (!id) return skip("No filing ID");
    if (typeof record.form !== "string" || !record.form.trim()) return skip("No form name");

    const filed = parseDate(record.filed);
    if (!filed) return skip(`Can't read the filing date ${quote(record.filed)}`);

    const coversFy = record.financial_year ?? null;
    if (coversFy !== null && !isFy(coversFy)) return skip(`Can't read the financial year ${quote(coversFy)}`);

    if (record.form === "Accounts") {
      if (coversFy === null) return skip("Accounts with no financial year");
      if (!isNumber(record.revenue) || !isNumber(record.profit)) return skip("Revenue or profit is not a number");
      if (!isUnit(record.unit)) return skip(`Unknown unit ${quote(record.unit)}`);
    }

    if (filed !== record.filed) redated.push(id);
    filings.push({
      id,
      form: record.form.trim(),
      filed,
      coversFy,
      storyFy: coversFy ?? fyOfDate(filed),
      raw: record,
    });
  });

  if (redated.length > 0) {
    issues.push({
      rule: "date-format",
      kind: "cleaned",
      title: "Dates written in different formats",
      found: `${listIds(redated)} did not use the YYYY-MM-DD format.`,
      handled: "Read as day/month/year and converted to the same format as the rest.",
      filingIds: redated,
      fys: [],
    });
  }
  return { filings, skipped };
}

/** Accepts 2019-10-29, 29/10/2019 and 29-10-2019. Returns YYYY-MM-DD, or null if it isn't a real date. */
export function parseDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const indian = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!iso && !indian) return null;

  const [year, month, day] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : [Number(indian![3]), Number(indian![2]), Number(indian![1])];

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > daysInMonth) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Indian financial years run April to March: 2020-03-31 -> 2019-20, 2020-04-01 -> 2020-21. */
export function fyOfDate(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  return fyFromStart(month >= 4 ? year : year - 1);
}

// ---------- Step 2: remove duplicates and sort ----------

function removeDuplicates(filings: Filing[], issues: NewIssue[]): Filing[] {
  const kept: Filing[] = [];
  const byId = new Map<string, Filing[]>();
  const repeated: string[] = [];

  for (const filing of filings) {
    const sameId = byId.get(filing.id) ?? [];

    if (sameId.some((other) => fingerprint(other) === fingerprint(filing))) {
      repeated.push(filing.id);
      continue;
    }

    if (sameId.length > 0) {
      issues.push({
        rule: "id-clash",
        kind: "flagged",
        title: `${filing.id} is used for two different filings`,
        found: "The same filing ID appears with different details.",
        handled: "Kept both. Check which one is right.",
        filingIds: [filing.id],
        fys: filing.coversFy ? [filing.coversFy] : [],
      });
    }
    kept.push(filing);
    byId.set(filing.id, [...sameId, filing]);
  }

  if (repeated.length > 0) {
    issues.push({
      rule: "duplicate",
      kind: "cleaned",
      title: repeated.length === 1 ? `${repeated[0]} was listed twice` : "Some filings were listed more than once",
      found: `Extra copies of ${listIds(repeated)} have the same details as the first.`,
      handled: repeated.length === 1 ? "Counted once." : `Counted each one once and left out ${repeated.length} extra copies.`,
      filingIds: repeated,
      fys: [],
    });
  }
  return kept;
}

/** Everything in the record, with the tidied date and the keys in a fixed order. */
function fingerprint(filing: Filing): string {
  const record: Record<string, unknown> = { ...filing.raw, filed: filing.filed };
  return JSON.stringify(Object.keys(record).sort().map((key) => [key, record[key]]));
}

function sortOldestFirst(filings: Filing[], issues: NewIssue[]): Filing[] {
  let latest = "";
  const outOfOrder: string[] = [];
  for (const filing of filings) {
    if (filing.filed < latest) outOfOrder.push(filing.id);
    else latest = filing.filed;
  }

  if (outOfOrder.length > 0) {
    issues.push({
      rule: "list-order",
      kind: "cleaned",
      title: "Filings were not listed in date order",
      found: `${listIds(outOfOrder)} came after filings with a later date.`,
      handled: "Sorted by financial year, then by filing date.",
      filingIds: outOfOrder,
      fys: [],
    });
  }
  return [...filings].sort(
    (a, b) => a.storyFy.localeCompare(b.storyFy) || a.filed.localeCompare(b.filed),
  );
}

// ---------- Step 3: one row per financial year, all in rupees ----------

function buildYears(filings: Filing[], issues: NewIssue[]): Year[] {
  const accounts = filings.filter((filing) => filing.form === "Accounts");
  if (accounts.length === 0) return [];

  const units = [...new Set(accounts.map((filing) => filing.raw.unit as Unit))];
  if (units.length > 1) {
    issues.push({
      rule: "mixed-units",
      kind: "cleaned",
      title: "Accounts use different units",
      found: `Figures are given in ${units.join(", ")}.`,
      handled: "Converted everything to rupees before comparing years.",
      filingIds: accounts.map((filing) => filing.id),
      fys: [],
    });
  }

  const first = startOfFy(accounts[0].storyFy);
  const last = startOfFy(accounts[accounts.length - 1].storyFy);
  const years: Year[] = [];

  for (let start = first; start <= last; start++) {
    const fy = fyFromStart(start);
    const versions = accounts.filter((filing) => filing.coversFy === fy);
    if (versions.length === 0) {
      years.push(missingYear(fy));
      continue;
    }

    const chosen = pickVersion(versions, fy, issues);
    const unit = chosen.raw.unit as Unit;
    years.push({
      fy,
      status: "reported",
      filingId: chosen.id,
      revenue: toRupees(chosen.raw.revenue as number, unit),
      profit: toRupees(chosen.raw.profit as number, unit),
      revenueGrowthPct: null,
      statedUnit: unit,
      usedUnit: unit,
      partialFrom: null,
    });
  }

  const gaps = years.filter((year) => year.status === "missing").map((year) => year.fy);
  if (gaps.length > 0) {
    issues.push({
      rule: "missing-accounts",
      kind: "flagged",
      title: `No accounts for FY ${gaps.join(", ")}`,
      found: "There are accounts before and after, but none we could use for this period.",
      handled: "Left as a gap. We did not estimate figures or calculate growth across it.",
      filingIds: [],
      fys: gaps,
    });
  }
  return years;
}

/** When a year has several sets of accounts, use the one filed last. */
function pickVersion(versions: Filing[], fy: string, issues: NewIssue[]): Filing {
  const chosen = versions[versions.length - 1]; // already sorted by date
  const older = versions.slice(0, -1);
  if (older.length === 0) return chosen;

  for (const filing of older) filing.supersededBy = chosen.id;

  const describe = (filing: Filing) => {
    const unit = filing.raw.unit as Unit;
    const revenue = formatInr(toRupees(filing.raw.revenue as number, unit));
    const profit = formatInr(toRupees(filing.raw.profit as number, unit));
    return `${filing.id} (${formatDate(filing.filed)}): revenue ${revenue}, profit ${profit}`;
  };
  const markedRevised = chosen.raw.note === "Revised";
  issues.push({
    rule: "several-versions",
    kind: "flagged",
    title: `FY ${fy} accounts were filed ${versions.length === 2 ? "twice" : `${versions.length} times`}`,
    found: `${versions.slice(-4).map(describe).join(". ")}.`,
    handled: `Used ${chosen.id}, the latest one${markedRevised ? ', which is marked "Revised"' : ""}.`,
    filingIds: versions.map((filing) => filing.id),
    fys: [fy],
  });
  return chosen;
}

function missingYear(fy: string): Year {
  return {
    fy,
    status: "missing",
    filingId: null,
    revenue: null,
    profit: null,
    revenueGrowthPct: null,
    statedUnit: null,
    usedUnit: null,
    partialFrom: null,
  };
}

/** Rounded because 8.91 * 1e7 is not exact in floating point. */
export function toRupees(amount: number, unit: Unit): number {
  return Math.round(amount * RUPEES_PER[unit]);
}

// ---------- Step 4: the 20x unit rule ----------

/**
 * Correct a unit only when revenue is over 20 times out of line with the years on
 * BOTH sides, in the same direction, and exactly one other unit makes both revenue
 * and profit fit. The first and last years have one neighbour, so they are never corrected.
 */
function fixUnits(years: Year[], issues: NewIssue[]) {
  const filed = years.filter((year) => year.status !== "missing");

  for (let i = 1; i < filed.length - 1; i++) {
    const [before, year, after] = [filed[i - 1], filed[i], filed[i + 1]];
    const sizes = [timesBigger(before.revenue!, year.revenue!), timesBigger(after.revenue!, year.revenue!)];
    const tooSmall = sizes.every((size) => size !== null && size > OUT_OF_LINE);
    const tooBig = sizes.every((size) => size !== null && size < 1 / OUT_OF_LINE);
    if (!tooSmall && !tooBig) continue;

    const statedUnit = year.statedUnit!;
    const convert = (rupees: number, unit: Unit) =>
      Math.round((rupees / RUPEES_PER[statedUnit]) * RUPEES_PER[unit]);

    const unitsThatFit = UNITS.filter((unit) => {
      if (unit === statedUnit) return false;
      const revenue = convert(year.revenue!, unit);
      const profit = convert(year.profit!, unit);
      return [before, after].every(
        (other) => isInLine(revenue, other.revenue!) && isInLine(profit, other.profit!),
      );
    });

    const stated = `revenue ${formatInr(year.revenue!)}, against ${formatInr(before.revenue!)} in FY ${before.fy} and ${formatInr(after.revenue!)} in FY ${after.fy}`;

    if (unitsThatFit.length === 1) {
      const unit = unitsThatFit[0];
      year.revenue = convert(year.revenue!, unit);
      year.profit = convert(year.profit!, unit);
      year.usedUnit = unit;
      year.status = "corrected";
      issues.push({
        rule: "unit-corrected",
        kind: "corrected",
        title: `FY ${year.fy} accounts look like they use the wrong unit`,
        found: `As filed in ${statedUnit}, this gives ${stated}.`,
        handled: `Read the figures as ${unit}: revenue ${formatInr(year.revenue)}, profit ${formatInr(year.profit)}. This is our assumption, so check it against the original filing.`,
        filingIds: [year.filingId!],
        fys: [year.fy],
      });
    } else {
      year.status = "flagged";
      issues.push({
        rule: "out-of-line",
        kind: "flagged",
        title: `FY ${year.fy} figures are far out of line`,
        found: `The accounts give ${stated}.`,
        handled: "No single unit change explains it, so the figures are shown as filed.",
        filingIds: [year.filingId!],
        fys: [year.fy],
      });
    }
  }
}

/** Any other 20x jump between two years: say so, change nothing. */
function flagBigJumps(years: Year[], issues: NewIssue[]) {
  const filed = years.filter((year) => year.status !== "missing");

  for (let i = 1; i < filed.length; i++) {
    const [before, year] = [filed[i - 1], filed[i]];
    if (before.status === "flagged" || year.status === "flagged") continue; // already reported
    const size = timesBigger(before.revenue!, year.revenue!);
    if (size === null || (size <= OUT_OF_LINE && size >= 1 / OUT_OF_LINE)) continue;

    year.status = "flagged";
    issues.push({
      rule: "big-jump",
      kind: "flagged",
      title: `Unusually large change between FY ${before.fy} and FY ${year.fy}`,
      found: `Revenue goes from ${formatInr(before.revenue!)} to ${formatInr(year.revenue!)}.`,
      handled: "Shown as filed. There isn't enough around it to tell whether a unit is wrong.",
      filingIds: [before.filingId!, year.filingId!],
      fys: [before.fy, year.fy],
    });
  }
}

/** How many times bigger a is than b, ignoring the sign. Null if either is zero. */
function timesBigger(a: number, b: number): number | null {
  return a === 0 || b === 0 ? null : Math.abs(a) / Math.abs(b);
}

function isInLine(a: number, b: number): boolean {
  const size = timesBigger(a, b);
  return size !== null && size <= OUT_OF_LINE && size >= 1 / OUT_OF_LINE;
}

// ---------- Step 5: growth, and checks across filings ----------

/** A company incorporated in July has only July to March in its first year. */
function markPartialYear(filings: Filing[], years: Year[]) {
  const started = filings.find((filing) => filing.form === "Incorporation")?.filed;
  if (!started || started.endsWith("-04-01")) return; // 1 April is a full year
  const first = years.find((year) => year.fy === fyOfDate(started));
  if (first && first.status !== "missing") first.partialFrom = started;
}

function addGrowth(years: Year[]) {
  for (let i = 1; i < years.length; i++) {
    if (years[i - 1].partialFrom) continue; // part of a year against a full one isn't growth
    const before = years[i - 1].revenue; // null for a missing year
    const now = years[i].revenue;
    if (before === null || now === null || before <= 0) continue;
    years[i].revenueGrowthPct = Math.round((now / before - 1) * 1000) / 10;
  }
}

function flagMissingReturns(filings: Filing[], years: Year[], issues: NewIssue[]) {
  const returned = new Set(filings.filter((f) => f.form === "Annual return").map((f) => f.coversFy));
  const missing = years.map((year) => year.fy).filter((fy) => !returned.has(fy));
  if (missing.length === 0) return;

  issues.push({
    rule: "missing-returns",
    kind: "flagged",
    title: `No annual return for ${missing.length} of ${years.length} years`,
    found: `Missing for FY ${missing.join(", ")}.`,
    handled: "Shareholder numbers are shown only for the years that have a return.",
    filingIds: [],
    fys: missing,
  });
}

function flagLoanOrder(filings: Filing[], issues: NewIssue[]) {
  const sameLoan = (a: Filing, b: Filing) =>
    a.raw.lender === b.raw.lender && a.raw.amount_inr === b.raw.amount_inr;
  const registered = filings.filter((filing) => filing.form === "Loan registered");
  const byId = [...filings].sort((a, b) => idNumber(a) - idNumber(b));

  for (const repaid of filings.filter((filing) => filing.form === "Loan repaid")) {
    const matches = registered.filter((loan) => sameLoan(loan, repaid));
    if (matches.length === 0 || matches.some((loan) => loan.filed <= repaid.filed)) continue;

    const loan = matches[0];
    repaid.dateDisputed = true;
    repaid.showAfter = loan.id;
    issues.push({
      rule: "loan-order",
      kind: "flagged",
      title: "Loan shows as repaid before it was registered",
      found: `Repaid ${formatDate(repaid.filed)} (${repaid.id}), but registered ${formatDate(loan.filed)} (${loan.id}).${idHint(repaid, byId)}`,
      handled: "Kept the date as filed, marked it as disputed, and placed the repayment after the registration on the timeline. Check the repayment filing.",
      filingIds: [repaid.id, loan.id],
      fys: [],
    });
  }
}

/**
 * If the newest accounts were skipped, the figures come from an older year, so say so.
 * "Newest" means a later financial year or, if that can't be read, a later filing date.
 */
function flagUnreadLatest(skipped: Skipped[], filings: Filing[], years: Year[], issues: NewIssue[]): string | null {
  const latestFy = years.at(-1)?.fy ?? "";
  const lastFiled = filings.findLast((filing) => filing.form === "Accounts")?.filed ?? "";
  const unread = skipped.filter(({ accounts }) => {
    if (!accounts) return false;
    if (accounts.fy) return accounts.fy > latestFy;
    return latestFy === "" || (accounts.filed !== null && accounts.filed > lastFiled);
  });
  if (unread.length === 0) return null;

  const fys = [...new Set(unread.flatMap(({ accounts }) => accounts!.fy ?? []))].sort();
  const name = fys.length > 0 ? `FY ${listIds(fys)} accounts` : "newest accounts";
  const reasons = unread.slice(0, 3).map((record) => `${record.id ?? `Record ${record.position}`}: ${record.reason}`);
  issues.push({
    rule: "latest-unread",
    kind: "flagged",
    title: `We couldn't read the ${name}`,
    found: `${reasons.join(". ")}.`,
    handled: latestFy
      ? `Used FY ${latestFy}, the latest year we could read. The company's current figures may be different.`
      : "No revenue or profit is shown.",
    filingIds: [],
    fys,
  });
  return name;
}

/** Filing IDs seem to go up over time, so the neighbours' dates hint at the real one. */
function idHint(filing: Filing, byId: Filing[]): string {
  const position = byId.indexOf(filing);
  const [before, after] = [byId[position - 1], byId[position + 1]];
  if (!before || !after || before.filed > after.filed) return "";
  if (filing.filed >= before.filed && filing.filed <= after.filed) return "";
  return ` ${filing.id} falls between filings dated ${formatDate(before.filed)} and ${formatDate(after.filed)}, so the real date may be in that period.`;
}

/**
 * Latest growth uses two years, so an issue affects it only if it changes one of those,
 * or if the real latest year is missing. Most important first.
 */
function markGrowthIssues(issues: NewIssue[], years: Year[]): Issue[] {
  const growthYears = years.slice(-2).map((year) => year.fy);
  const rank = (issue: Issue) =>
    issue.affectsGrowth ? 0 : { corrected: 1, flagged: 2, cleaned: 3 }[issue.kind];
  const marked = issues.map((issue) => ({
    ...issue,
    affectsGrowth:
      issue.kind !== "cleaned" &&
      issue.rule !== "missing-returns" && // shareholder data, not revenue
      (issue.rule === "latest-unread" || issue.fys.some((fy) => growthYears.includes(fy))),
  }));
  return marked.sort((a, b) => rank(a) - rank(b));
}

// ---------- Small helpers ----------

/** "S1, S2, S3" or, for a long list, "S1, S2, S3, S4, S5 and 40 more" */
function listIds(ids: string[]): string {
  const shown = ids.slice(0, 5).join(", ");
  return ids.length > 5 ? `${shown} and ${ids.length - 5} more` : shown;
}

/** Shows a bad value from the file, cut short if it is very long. */
function quote(value: unknown): string {
  const text = String(value);
  return `"${text.length > 40 ? `${text.slice(0, 40)}…` : text}"`;
}

function idNumber(filing: Filing): number {
  return Number(filing.id.replace(/\D/g, ""));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isUnit(value: unknown): value is Unit {
  return UNITS.includes(value as Unit);
}

/** "2019-20" is valid, "2019-21" is not. */
function isFy(value: unknown): value is string {
  if (typeof value !== "string" || !/^(19|20)\d{2}-\d{2}$/.test(value)) return false;
  return value === fyFromStart(startOfFy(value));
}

function startOfFy(fy: string): number {
  return Number(fy.slice(0, 4));
}

function fyFromStart(start: number): string {
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
