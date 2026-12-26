"use client";

import { useEffect, useRef, useState } from "react";
import type { Year } from "@/lib/types";
import { formatInr } from "@/lib/format";

const PLOT_HEIGHT = 130; // px, for the tallest bar (plus the deepest loss)
const LABEL_SPACE = 20; // px, room for the number above or below a bar

type Props = { title: string; years: Year[]; field: "revenue" | "profit"; unit: { name: string; size: number } };

export default function BarChart({ title, years, field, unit }: Props) {
  // Hover, tap or tab to a year to see its full figure above the bars.
  const [activeFy, setActiveFy] = useState(years.at(-1)!.fy);
  const active = years.find((year) => year.fy === activeFy) ?? years.at(-1)!;

  // If the chart is wider than the screen, start at the latest year.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const values = years.map((year) => year[field] ?? 0);
  const highest = Math.max(0, ...values);
  const lowest = Math.min(0, ...values);
  const pxPerRupee = PLOT_HEIGHT / (highest - lowest || 1);

  const spaceBelow = lowest < 0 ? LABEL_SPACE : 0;
  const zeroLine = LABEL_SPACE + highest * pxPerRupee; // px from the top
  const height = PLOT_HEIGHT + LABEL_SPACE + spaceBelow;

  const short = (value: number) => {
    const digits = unit.name === "crore" ? 2 : 1;
    const text = (value / unit.size).toLocaleString("en-IN", { maximumFractionDigits: digits });
    return value !== 0 && Number(text) === 0 ? "~0" : text; // too small to show in this unit
  };

  return (
    <figure className="chart">
      <figcaption>
        <h3>{title} <small>₹{unit.name && ` ${unit.name}`}</small></h3>
        <p aria-live="polite">{readout(active, field)}</p>
      </figcaption>

      <div className="chart-scroll" ref={scroller}>
        <div className="chart-plot" style={{ height }}>
          <div className="chart-zero" style={{ top: zeroLine }} />
          {years.map((year) => {
            const value = year[field];
            const isActive = year.fy === active.fy;
            const events = {
              onMouseEnter: () => setActiveFy(year.fy),
              onFocus: () => setActiveFy(year.fy),
              onClick: () => setActiveFy(year.fy),
              "aria-label": readout(year, field),
            };

            if (value === null) {
              return (
                <button key={year.fy} type="button" className="chart-gap" {...events}>
                  <span>No accounts</span>
                </button>
              );
            }

            const barHeight = Math.max(2, Math.abs(value) * pxPerRupee);
            const isLoss = value < 0;
            const colour = field === "revenue" ? "bar-revenue" : isLoss ? "bar-loss" : "bar-profit";
            const doubtful = year.status !== "reported";
            return (
              <button key={year.fy} type="button" className={isActive ? "chart-column active" : "chart-column"} {...events}>
                <span className="chart-value" style={{ top: isLoss ? zeroLine + barHeight + 2 : zeroLine - barHeight - 18 }}>
                  {short(value)}{doubtful && "*"}
                </span>
                <span
                  className={`bar ${colour}${isLoss ? " bar-down" : ""}${doubtful ? " bar-doubtful" : ""}`}
                  style={{ height: barHeight, top: isLoss ? zeroLine : zeroLine - barHeight }}
                />
              </button>
            );
          })}
        </div>
        <div className="chart-years" aria-hidden="true">
          {years.map((year) => <span key={year.fy}>{year.fy.slice(2)}</span>)}
        </div>
      </div>
    </figure>
  );
}

function readout(year: Year, field: "revenue" | "profit"): string {
  const value = year[field];
  if (value === null) return `FY ${year.fy}: no accounts in this data`;
  const amount = field === "profit" && value < 0 ? `loss of ${formatInr(-value)}` : formatInr(value);
  const growth = year.revenueGrowthPct;
  const change = field === "revenue" && growth !== null ? `, ${growth >= 0 ? "up" : "down"} ${Math.abs(growth)}%` : "";
  const note = year.status === "corrected" ? " (unit corrected)" : year.status === "flagged" ? " (check this figure)" : "";
  const partial = year.partialFrom ? " (partial year)" : "";
  return `FY ${year.fy}${partial}: ${amount}${change}${note}`;
}
