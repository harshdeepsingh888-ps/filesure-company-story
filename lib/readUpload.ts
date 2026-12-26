import { cleanFilings } from "./clean";
import type { Report } from "./types";

export const MAX_FILE_MB = 2;

export type UploadResult =
  | { ok: true; report: Report }
  | { ok: false; title: string; detail: string };

/** Reads a chosen file in the browser. Nothing is sent anywhere. */
export async function readUpload(file: File): Promise<UploadResult> {
  const sizeMb = file.size / 1024 / 1024;
  if (sizeMb > MAX_FILE_MB) {
    return problem(
      "This file is too large",
      `It is ${sizeMb.toFixed(1)} MB and the limit is ${MAX_FILE_MB} MB. Try a file with one company's filings.`,
    );
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return problem("We couldn't open this file", "It may have been moved or deleted. Please choose it again.");
  }
  if (text.trim() === "") return problem("This file is empty", "There is nothing in it to read.");

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const line = lineOfError(error, text);
    return problem(
      "This isn't a valid JSON file",
      line
        ? `Something is wrong near line ${line}. Look for a missing comma, quote or bracket.`
        : "It may be another type of file, or it may have been cut off part way.",
    );
  }

  const result = cleanFilings(data);
  if (result.ok) return result;
  switch (result.error) {
    case "no-filings":
      return problem("There are no filings in this file", 'The "filings" list is there, but it is empty.');
    case "wrong-structure":
      return problem("We couldn't find any filings", 'The file is valid JSON, but it has no "filings" list.');
    case "no-usable-filings":
      return problem("We couldn't use any of these filings", "Each filing needs an ID, a form name and a filing date.");
  }
}

function problem(title: string, detail: string): UploadResult {
  return { ok: false, title, detail };
}

/** Browsers word JSON errors differently: some give a line, some a position, some neither. */
function lineOfError(error: unknown, text: string): number | null {
  const message = error instanceof Error ? error.message : "";
  const line = message.match(/line (\d+)/);
  if (line) return Number(line[1]);
  const position = message.match(/position (\d+)/);
  return position ? text.slice(0, Number(position[1])).split("\n").length : null;
}
