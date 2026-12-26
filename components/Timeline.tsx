import type { Report } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { buildTimeline, type TimelineEvent } from "@/lib/story";

const SHOWN_PER_YEAR = 12; // a busier year folds the rest away

export default function Timeline({ report }: { report: Report }) {
  return (
    <section aria-labelledby="timeline">
      <h2 id="timeline">The company&apos;s story</h2>
      <p className="section-intro">
        Oldest first. Accounts and annual returns sit under the year they cover, so they are dated later.
      </p>
      <ol className="timeline">
        {buildTimeline(report).map((year) => (
          <li key={year.fy} className={year.missing ? "timeline-year missing" : "timeline-year"}>
            <h3>FY {year.fy} {year.partial && <span className="tag">Partial year</span>}</h3>
            {year.headline && <p className="timeline-headline">{year.headline}</p>}
            {year.note && <p className="timeline-note">{year.note}</p>}
            <Events events={year.events.slice(0, SHOWN_PER_YEAR)} />
            {year.events.length > SHOWN_PER_YEAR && (
              <details>
                <summary>Show {(year.events.length - SHOWN_PER_YEAR).toLocaleString("en-IN")} more</summary>
                <Events events={year.events.slice(SHOWN_PER_YEAR)} />
              </details>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Events({ events }: { events: TimelineEvent[] }) {
  return (
    <ul>
      {events.map(({ filing, text, tag, milestone }, index) => (
        <li key={index} id={`filing-${filing.id}`} className={milestone ? "event milestone" : "event"}>
          <p>
            {text}{" "}
            {tag && <span className={filing.dateDisputed || tag === "Check figures" ? "tag tag-flagged" : "tag"}>{tag}</span>}
          </p>
          <p className="event-meta">{formatDate(filing.filed)} · {filing.id}</p>
        </li>
      ))}
    </ul>
  );
}
