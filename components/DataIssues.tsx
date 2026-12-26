import type { Issue, Report } from "@/lib/types";
import { issueSummary } from "@/lib/story";
import { FilingLink } from "./KeyNumbers";

const MAX_ISSUES = 10;
const MAX_IDS = 6;
const MAX_SKIPPED = 8;

const LABEL = { corrected: "Corrected", flagged: "Flagged", cleaned: "Cleaned" };

export default function DataIssues({ report }: { report: Report }) {
  const issues = report.issues.filter((issue) => issue.kind !== "cleaned");
  const cleaned = report.issues.filter((issue) => issue.kind === "cleaned");

  return (
    <section id="data-issues" aria-labelledby="data-issues-title">
      <h2 id="data-issues-title">Data issues we found and how we handled them</h2>
      <p className="section-intro">{issueSummary(report)}.</p>

      {report.skipped.length > 0 && (
        <div className="card issue" id="skipped">
          <p className="issue-tags"><span className="tag tag-flagged">Skipped</span></p>
          <h3>{report.skipped.length === 1 ? "1 record" : `${report.skipped.length} records`} we couldn&apos;t use</h3>
          <ul className="cleaned-list">
            {report.skipped.slice(0, MAX_SKIPPED).map((record) => (
              <li key={record.position}><strong>{record.id ?? `Record ${record.position}`}:</strong> {record.reason}</li>
            ))}
          </ul>
          {report.skipped.length > MAX_SKIPPED && <p>And {report.skipped.length - MAX_SKIPPED} more.</p>}
        </div>
      )}

      {issues.slice(0, MAX_ISSUES).map((issue, index) => <IssueCard issue={issue} key={index} />)}
      {issues.length > MAX_ISSUES && (
        <details>
          <summary>Show {issues.length - MAX_ISSUES} more issues</summary>
          {issues.slice(MAX_ISSUES).map((issue, index) => <IssueCard issue={issue} key={index} />)}
        </details>
      )}

      {cleaned.length > 0 && (
        <div className="card issue">
          <p className="issue-tags"><span className="tag">{LABEL.cleaned}</span></p>
          <h3>Routine tidying that changes no figures</h3>
          <ul className="cleaned-list">
            {cleaned.map((issue, index) => (
              <li key={index}><strong>{issue.title}.</strong> {issue.handled}</li>
            ))}
          </ul>
        </div>
      )}

      {report.alsoChecked.length > 0 && (
        <p className="also-checked">
          <strong>Also checked:</strong> {report.alsoChecked.join(", ")}. No problems found. CIN and period end dates
          are not part of these files, so we could not check them.
        </p>
      )}
    </section>
  );
}

function IssueCard({ issue }: { issue: Issue }) {
  const ids = issue.filingIds.slice(0, MAX_IDS);
  const more = issue.filingIds.length - ids.length;

  return (
    <article className="card issue" id={`issue-${issue.rule}`}>
      <p className="issue-tags">
        <span className={`tag tag-${issue.kind}`}>{LABEL[issue.kind]}</span>
        {issue.affectsGrowth && <span className="tag">Affects growth</span>}
      </p>
      <h3>{issue.title}</h3>
      <p><strong>Found:</strong> {issue.found}</p>
      <p><strong>What we did:</strong> {issue.handled}</p>
      {ids.length > 0 && (
        <p className="issue-filings">
          {issue.filingIds.length === 1 ? "Filing" : "Filings"}{" "}
          {ids.map((id, i) => <span key={i}>{i > 0 && ", "}<FilingLink id={id} /></span>)}
          {more > 0 && ` and ${more} more`}
        </p>
      )}
    </article>
  );
}
