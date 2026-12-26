import type { Year } from "@/lib/types";
import { formatInr } from "@/lib/format";
import { partialPeriod } from "@/lib/story";
import BarChart from "./BarChart";
import { FilingLink } from "./KeyNumbers";

const UNITS = [{ name: "crore", size: 1e7 }, { name: "lakh", size: 1e5 }];

export default function Charts({ years }: { years: Year[] }) {
  const corrected = years.filter((year) => year.status === "corrected");
  const partial = years.find((year) => year.partialFrom);
  const flagged = years.filter((year) => year.status === "flagged");

  // One unit for both charts, so the numbers can be compared directly.
  const biggest = Math.max(...years.flatMap((year) => [Math.abs(year.revenue ?? 0), Math.abs(year.profit ?? 0)]));
  const unit = UNITS.find(({ size }) => biggest >= 2 * size) ?? { name: "", size: 1 };

  return (
    <section aria-labelledby="charts">
      <h2 id="charts">Revenue and profit by year</h2>
      <p className="section-intro">
        Both charts are in <strong>₹{unit.name && ` ${unit.name}`}</strong>. Bar heights use a separate scale in each chart.
      </p>
      <div className="card charts">
        <BarChart title="Revenue" years={years} field="revenue" unit={unit} />
        <BarChart title="Profit or loss" years={years} field="profit" unit={unit} />

        {partial && (
          <p className="chart-note">
            FY {partial.fy} is a partial year ({partialPeriod(partial)}), so we don&apos;t measure growth from it.
          </p>
        )}
        {corrected.map((year) => (
          <p className="chart-note" key={year.fy}>
            * FY {year.fy}: filed in {year.statedUnit}, read as {year.usedUnit}.{" "}
            <a href="#issue-unit-corrected">Why we changed it</a>
          </p>
        ))}
        {flagged.length > 0 && (
          <p className="chart-note">
            * FY {flagged.map((year) => year.fy).join(", ")}: shown as filed, but far out of line with other years.
          </p>
        )}

        <details>
          <summary>View as a table</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">FY</th>
                  <th scope="col">Revenue</th>
                  <th scope="col">Profit</th>
                  <th scope="col">Growth</th>
                  <th scope="col">Filing</th>
                </tr>
              </thead>
              <tbody>
                {years.map((year) => (
                  <tr key={year.fy}>
                    <th scope="row">{year.fy}{year.partialFrom && " (partial)"}</th>
                    {year.status === "missing" ? (
                      <td colSpan={4} className="table-gap">No accounts in this data</td>
                    ) : (
                      <>
                        <td>{formatInr(year.revenue!)}{year.status !== "reported" && "*"}</td>
                        <td>{formatInr(year.profit!)}{year.status !== "reported" && "*"}</td>
                        <td>{year.revenueGrowthPct === null ? "–" : `${year.revenueGrowthPct}%`}</td>
                        <td><FilingLink id={year.filingId!} /></td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}
