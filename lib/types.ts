export type Unit = "rupees" | "lakhs" | "crores";

/** One filing, with its date tidied up. `raw` is exactly what the file said. */
export type Filing = {
  id: string;
  form: string;
  filed: string; // always YYYY-MM-DD
  coversFy: string | null; // the year it reports on, if any
  storyFy: string; // the year it belongs to on the timeline
  raw: Record<string, unknown>;
  supersededBy?: string; // an older version of the same accounts
  dateDisputed?: boolean; // the stated date can't be right
  showAfter?: string; // for a disputed date: the filing it should follow on the timeline
};

/** One financial year. Money is always whole rupees. */
export type Year = {
  fy: string;
  status: "reported" | "corrected" | "flagged" | "missing";
  filingId: string | null;
  revenue: number | null;
  profit: number | null;
  revenueGrowthPct: number | null; // null when there is no full year just before it
  statedUnit: Unit | null;
  usedUnit: Unit | null;
  partialFrom: string | null; // the incorporation date, if the company started partway through this year
};

export type Issue = {
  rule: string;
  // corrected: we changed a number. flagged: we left it alone, but you should know.
  // cleaned: routine tidying that changes nothing about the company.
  kind: "corrected" | "flagged" | "cleaned";
  title: string;
  found: string;
  handled: string;
  filingIds: string[];
  fys: string[];
  affectsGrowth: boolean; // touches the latest year or the one before it
};

export type Skipped = {
  position: number;
  id: string | null;
  reason: string;
  accounts?: { fy: string | null; filed: string | null }; // set for accounts, with whatever we could read
};

export type Report = {
  company: string;
  filings: Filing[]; // oldest first
  years: Year[]; // oldest first, with gaps kept in
  issues: Issue[];
  alsoChecked: string[]; // smaller checks that found nothing wrong
  skipped: Skipped[];
  unreadLatest: string | null; // e.g. "FY 2023-24 accounts", if the newest ones were skipped
  issueCount: number; // corrected + flagged, for the verdict line
  growthIssueCount: number;
};

export type CleanResult =
  | { ok: true; report: Report }
  | { ok: false; error: "wrong-structure" | "no-filings" | "no-usable-filings"; message: string };
