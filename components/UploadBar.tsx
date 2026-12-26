import { useRef } from "react";
import { MAX_FILE_MB } from "@/lib/readUpload";

const EXAMPLE = `{
  "company": "Your Company Private Limited",
  "filings": [
    {
      "id": "S1042",
      "form": "Accounts",
      "filed": "2018-10-30",
      "financial_year": "2017-18",
      "unit": "lakhs",
      "revenue": 96.4,
      "profit": 4.1
    }
  ]
}`;

type Props = {
  onFile: (file: File) => void;
  onShowSample: (() => void) | null; // null when the sample is already showing
  problem: { fileName: string; title: string; detail: string } | null;
  company: string;
};

export default function UploadBar({ onFile, onShowSample, problem, company }: Props) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="upload">
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Filings JSON file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so the same file can be chosen again after a fix
          if (file) onFile(file);
        }}
      />
      <div className="upload-row">
        <button type="button" className="button" onClick={() => input.current?.click()}>
          Upload filings JSON
        </button>
        {onShowSample && (
          <button type="button" className="button button-plain" onClick={onShowSample}>
            Back to the sample
          </button>
        )}
        <p>Up to {MAX_FILE_MB} MB. Your file stays on this device.</p>
      </div>

      <div role="alert">
        {problem && (
          <div className="upload-problem">
            <strong>{problem.title}</strong>
            <p>{problem.detail}</p>
            <p className="upload-file">{problem.fileName} was not opened. You are still seeing {company}.</p>
          </div>
        )}
      </div>

      <details>
        <summary>What should the file look like?</summary>
        <pre>{EXAMPLE}</pre>
      </details>
    </div>
  );
}
