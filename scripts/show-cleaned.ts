// Prints the cleaned data for checking by hand, and saves it to data/cleaned.json.
// Usage: npm run cleaned            (uses data/filings.json)
//        npm run cleaned my.json
import { readFileSync, writeFileSync } from "node:fs";
import { cleanFilings } from "../lib/clean";

const path = process.argv[2] ?? "data/filings.json";
const result = cleanFilings(JSON.parse(readFileSync(path, "utf8")));

if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}

const { report } = result;
const inLakhs = (rupees: number | null) => (rupees === null ? "-" : (rupees / 1e5).toFixed(1));

console.log(`\n${report.company}\n\nYEARS (in lakhs)`);
console.table(
  report.years.map((y) => ({
    fy: y.fy,
    revenue: inLakhs(y.revenue),
    profit: inLakhs(y.profit),
    "growth %": y.revenueGrowthPct ?? "-",
    status: y.status,
    unit: y.statedUnit === y.usedUnit ? y.statedUnit ?? "-" : `${y.statedUnit} -> ${y.usedUnit}`,
    from: y.filingId ?? "-",
  })),
);

console.log("\nFILINGS (oldest first)");
console.table(
  report.filings.map((f) => ({
    fy: f.storyFy,
    filed: f.filed,
    id: f.id,
    form: f.form,
    note: f.supersededBy ? `replaced by ${f.supersededBy}` : f.dateDisputed ? "date disputed" : "",
  })),
);

console.log(`\nISSUES: ${report.issueCount} found, ${report.growthIssueCount} affects growth`);
for (const issue of report.issues) {
  console.log(`\n[${issue.kind}${issue.affectsGrowth ? ", affects growth" : ""}] ${issue.title}`);
  console.log(`  Found:   ${issue.found}\n  Handled: ${issue.handled}`);
}
console.log(`\nSKIPPED: ${report.skipped.length}`);

writeFileSync("data/cleaned.json", JSON.stringify(report, null, 2) + "\n");
console.log("Saved to data/cleaned.json");
