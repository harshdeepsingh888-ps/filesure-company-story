import type { Report } from "@/lib/types";
import { formatInr } from "@/lib/format";
import { growthSinceSafeYear, marginPct } from "@/lib/story";

export default function KeyNumbers({ report }: { report: Report }) {
  const latest = report.years.at(-1)!;
  const before = report.years.at(-2);
  const growth = latest.revenueGrowthPct;
  const growthIssue = report.issues.find((issue) => issue.affectsGrowth);
  const sinceSafeYear = growthSinceSafeYear(report.years);
  const margin = marginPct(latest);
  const marginBefore = marginPct(before);

  return (
    <section aria-labelledby="key-numbers">
      <h2 id="key-numbers">
        Key numbers <small>FY {latest.fy}{report.unreadLatest && ", the latest we could read"}, from filing <FilingLink id={latest.filingId!} /></small>
      </h2>
      <dl className="stats card">
        <div>
          <dt>Revenue</dt>
          <dd>{formatInr(latest.revenue!)}</dd>
        </div>
        <div>
          <dt>{latest.profit! < 0 ? "Loss" : "Profit"}</dt>
          <dd>{formatInr(Math.abs(latest.profit!))}</dd>
        </div>
        <div>
          <dt>Revenue growth</dt>
          <dd>
            {growth === null ? "Not available" : `${growth > 0 ? "+" : ""}${growth}%`}
            {growth !== null && growthIssue && (
              <a href={`#issue-${growthIssue.rule}`} aria-label="See the data issue behind this figure">*</a>
            )}
          </dd>
          <dd className="stat-note">
            {growth !== null ? `On FY ${before!.fy}` : before?.partialFrom ? `FY ${before.fy} was a partial year` : "No accounts for the year before"}
            {before?.status === "corrected" && ", where we corrected the unit"}
            {sinceSafeYear && <span>{sinceSafeYear}</span>}
          </dd>
        </div>
        <div>
          <dt>Profit margin</dt>
          <dd>{margin === null ? "Not available" : `${margin}%`}</dd>
          {marginBefore !== null && <dd className="stat-note">{marginBefore}% the year before</dd>}
        </div>
      </dl>
    </section>
  );
}

export function FilingLink({ id }: { id: string }) {
  return <a href={`#filing-${id}`}>{id}</a>;
}
