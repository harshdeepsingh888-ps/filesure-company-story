import type { ReactNode } from "react";
import type { Report as ReportData } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { issueSummary, verdict } from "@/lib/story";
import KeyNumbers from "./KeyNumbers";
import Charts from "./Charts";
import Timeline from "./Timeline";
import DataIssues from "./DataIssues";

type Props = { report: ReportData; openCount: number; label: string; upload: ReactNode };

export default function Report({ report, openCount, label, upload }: Props) {
  const incorporated = report.filings.find((filing) => filing.form === "Incorporation");

  return (
    <main>
      <section className="hero">
        <div className="container">
          <p className="pill">{label}</p>
          <h1 title={report.company}>{report.company}</h1>
          <p className="hero-meta">
            {incorporated && <>Incorporated {formatDate(incorporated.filed)} · </>}
            {report.filings.length.toLocaleString("en-IN")} {report.filings.length === 1 ? "filing" : "filings"} read
            {report.skipped.length > 0 && <>, <a href="#skipped">{report.skipped.length.toLocaleString("en-IN")} skipped</a></>}
          </p>

          <div className="verdict">
            <p>{verdict(report)}</p>
            <a href="#data-issues">
              {issueSummary(report)} <span aria-hidden="true">→</span>
            </a>
          </div>
          {upload}
        </div>
      </section>

      <div className="container sections">
        {report.years.length > 0 && <KeyNumbers report={report} />}
        {report.years.length > 1 && <Charts key={openCount} years={report.years} />}
        {report.years.length < 2 && (
          <p className="card notice">
            {report.years.length === 1
              ? "There is only one year of accounts, so there is no trend to chart."
              : "There are no accounts we could use, so there are no revenue or profit figures to show."}
          </p>
        )}
        <div className="two-columns">
          <Timeline report={report} />
          <DataIssues report={report} />
        </div>
      </div>
    </main>
  );
}
