"use client";

import { useState } from "react";
import sample from "@/data/filings.json";
import { cleanFilings } from "@/lib/clean";
import { readUpload } from "@/lib/readUpload";
import type { Report as ReportData } from "@/lib/types";
import Report from "./Report";
import UploadBar from "./UploadBar";

const sampleResult = cleanFilings(sample);
if (!sampleResult.ok) throw new Error(sampleResult.message);
const sampleReport = sampleResult.report;

// fileName is null for the sample. openCount goes up each time, so the charts start fresh.
type Shown = { report: ReportData; fileName: string | null; openCount: number };
type Problem = { fileName: string; title: string; detail: string };

export default function CompanyPage() {
  const [shown, setShown] = useState<Shown>({ report: sampleReport, fileName: null, openCount: 0 });
  const [problem, setProblem] = useState<Problem | null>(null);

  function show(report: ReportData, fileName: string | null) {
    setShown((previous) => ({ report, fileName, openCount: previous.openCount + 1 }));
    setProblem(null);
  }

  async function openFile(file: File) {
    const result = await readUpload(file);
    if (result.ok) {
      show(result.report, file.name);
    } else {
      // Keep the current report on screen and explain what went wrong.
      setProblem({ fileName: file.name, title: result.title, detail: result.detail });
    }
  }

  return (
    <Report
      report={shown.report}
      openCount={shown.openCount}
      label={shown.fileName === null ? `Sample company. ${sample.note}` : `Your file: ${shown.fileName}`}
      upload={
        <UploadBar
          onFile={openFile}
          onShowSample={shown.fileName === null ? null : () => show(sampleReport, null)}
          problem={problem}
          company={shown.report.company}
        />
      }
    />
  );
}
