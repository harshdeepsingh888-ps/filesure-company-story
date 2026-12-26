import type { Year } from "@/lib/types";
import { formatInr } from "@/lib/format";
import BarChart from "./BarChart";
import { FilingLink } from "./KeyNumbers";

export default function Charts({ years }: { years: Year[] }) {
  const corrected = years.filter((year) => year.status === "corrected");
  const flagged = years.filter((year) => year.status === "flagged");

  return (
    <section aria-labelledby="charts">
      <h2 id="charts">Revenue and profit by year</h2>
      <div className="card charts">
        <BarChart title="Revenue" years={years} field="revenue" />
        <BarChart title="Profit or loss" years={years} field="profit" />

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
                    <th scope="row">{year.fy}</th>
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
