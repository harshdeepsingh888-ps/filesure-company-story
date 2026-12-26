// Smaller checks across the whole file. Each one either adds a flagged issue
// or adds its name to the "Also checked" line under Data issues.
import { formatDate } from "./format";
import type { Filing, Issue } from "./types";

type NewIssue = Omit<Issue, "affectsGrowth">;
type Problem = { id: string; text: string; fy?: string };

const NUMBER_FIELDS = ["revenue", "profit", "capital_inr", "raised_inr", "amount_inr", "shares", "shareholders"];

/** `records` is the list as uploaded, so it still has the ones we had to skip. */
export function runSmallerChecks(records: unknown[], filings: Filing[], issues: NewIssue[]): string[] {
  const byDate = [...filings].sort((a, b) => a.filed.localeCompare(b.filed));
  const passed: string[] = [];

  const check = (rule: string, name: string, title: string, handled: string, problems: Problem[]) => {
    if (problems.length === 0) {
      passed.push(name);
      return;
    }
    const more = problems.length > 3 ? ` And ${problems.length - 3} more.` : "";
    issues.push({
      rule,
      kind: "flagged",
      title,
      found: `${problems.slice(0, 3).map((problem) => problem.text).join(". ")}.${more}`,
      handled,
      filingIds: problems.map((problem) => problem.id),
      fys: problems.flatMap((problem) => problem.fy ?? []),
    });
  };

  check(
    "name-mismatch", "name spellings", "A name doesn't match the earlier filings",
    "Shown as filed. It may be a spelling difference or a missing filing.",
    unmatchedNames(byDate),
  );
  check(
    "director-after-leaving", "directors named after leaving", "A director is named after leaving",
    "Shown as filed. Check whether they rejoined.",
    namedAfterLeaving(byDate),
  );
  check(
    "filed-before-year-end", "filing dates against financial years", "Filed before the financial year ended",
    "Kept as filed. Either the date or the financial year is probably wrong.",
    filedBeforeYearEnd(byDate),
  );
  check(
    "number-as-text", "numbers stored as text", "A number is stored as text",
    "Not used. We did not guess the number.",
    numbersAsText(records),
  );
  return passed;
}

/** People leaving who never joined, and repayments to a lender with no registered loan. */
function unmatchedNames(filings: Filing[]): Problem[] {
  const directors = new Set(filings.flatMap((f) => (f.form === "Director left" ? [] : namesIn(f))));
  const lenders = new Set(filings.filter((f) => f.form === "Loan registered").map((f) => f.raw.lender));
  const knowsFirstDirectors = filings.some((f) => f.form === "Incorporation" && namesIn(f).length > 0);

  const problems: Problem[] = [];
  for (const { id, form, raw } of filings) {
    if (form === "Director left" && knowsFirstDirectors) {
      for (const name of namesIn({ raw }).filter((n) => !directors.has(n))) {
        problems.push({ id, text: `${name} left (${id}), but no filing shows them joining` });
      }
    }
    if (form === "Loan repaid" && typeof raw.lender === "string" && !lenders.has(raw.lender)) {
      problems.push({ id, text: `${raw.lender} was repaid (${id}), but no loan from them is registered` });
    }
  }
  return problems;
}

function namedAfterLeaving(filings: Filing[]): Problem[] {
  const leftOn = new Map<string, string>();
  const problems: Problem[] = [];
  for (const filing of filings) {
    for (const name of namesIn(filing)) {
      const left = leftOn.get(name);
      if (filing.form === "Director joined") leftOn.delete(name);
      else if (left && left < filing.filed) {
        problems.push({ id: filing.id, text: `${name} left on ${formatDate(left)} but is named in ${filing.id}` });
      } else if (filing.form === "Director left") leftOn.set(name, filing.filed);
    }
  }
  return problems;
}

function filedBeforeYearEnd(filings: Filing[]): Problem[] {
  return filings.flatMap(({ id, form, filed, coversFy }) => {
    if (!coversFy) return [];
    const yearEnd = `${Number(coversFy.slice(0, 4)) + 1}-03-31`;
    if (filed > yearEnd) return [];
    const text = `${id} covers FY ${coversFy}, which ended ${formatDate(yearEnd)}, but was filed ${formatDate(filed)}`;
    return { id, text, fy: form === "Accounts" ? coversFy : undefined };
  });
}

function numbersAsText(records: unknown[]): Problem[] {
  return records.flatMap((record, index) => {
    if (typeof record !== "object" || record === null) return [];
    const fields = Object.entries(record).filter(([key, value]) => NUMBER_FIELDS.includes(key) && typeof value === "string");
    const id = "id" in record && typeof record.id === "string" ? record.id : `Record ${index + 1}`;
    return fields.map(([key, value]) => ({ id, text: `${id} has ${key} as "${String(value).slice(0, 40)}"` }));
  });
}

function namesIn({ raw }: Pick<Filing, "raw">): string[] {
  const names = Array.isArray(raw.directors) ? [...raw.directors, raw.name] : [raw.name];
  return names.filter((name): name is string => typeof name === "string" && name.trim() !== "").map((name) => name.trim());
}
