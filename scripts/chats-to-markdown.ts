// Turns each Claude Code session file (.jsonl) in ai-chats into a readable .md next to it.
// It copies my messages and Claude's replies word for word, in order. The .jsonl is not changed.
// Usage: npm run chats
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const FOLDER = "ai-chats";

type Block = { type: string; text?: string };
type Entry = {
  type: string;
  timestamp?: string;
  isMeta?: boolean; // added by the app, not typed by me
  isCompactSummary?: boolean; // the app's own summary of a long chat
  isSidechain?: boolean; // a helper agent, not this chat
  message?: { content: string | Block[] };
  attachment?: { type: string; commandMode?: string; prompt?: string | Block[] };
};

for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".jsonl"))) {
  const lines = readFileSync(`${FOLDER}/${file}`, "utf8").split("\n").filter(Boolean);
  const entries: Entry[] = lines.map((line) => JSON.parse(line));

  let markdown = `# Claude Code session\n\nMade from \`${file}\` by \`scripts/chats-to-markdown.ts\`. `;
  markdown += "Messages are word for word. Tool calls, their output and Claude's thinking are only in the .jsonl file. Times are in UTC.\n";
  let speaker = "";
  let count = 0;

  for (const entry of entries) {
    const message = readMessage(entry);
    if (!message) continue;
    if (message.speaker !== speaker || speaker === "User") {
      markdown += `\n---\n\n# ${message.speaker} (${entry.timestamp!.slice(0, 16).replace("T", " ")})\n`;
      speaker = message.speaker;
    }
    markdown += `\n${message.text}\n`;
    count++;
  }

  const output = file.replace(/\.jsonl$/, ".md");
  writeFileSync(`${FOLDER}/${output}`, markdown);
  console.log(`${output}: ${count} messages`);
}

function readMessage(entry: Entry): { speaker: "User" | "Claude"; text: string } | null {
  if (entry.isMeta || entry.isCompactSummary || entry.isSidechain) return null;

  // A message I sent while Claude was still working is stored as an attachment.
  const queued = entry.attachment?.type === "queued_command" && entry.attachment.commandMode === "prompt";
  const content = queued ? entry.attachment!.prompt : entry.message?.content;
  if (!content || (!queued && entry.type !== "user" && entry.type !== "assistant")) return null;

  const blocks: Block[] = typeof content === "string" ? [{ type: "text", text: content }] : content;
  const parts = blocks.flatMap((block) => {
    if (block.type === "text") return block.text ?? [];
    return block.type === "image" ? "_[image attached]_" : [];
  });
  if (parts.length === 0) return null; // only tool calls or tool output
  return { speaker: entry.type === "assistant" ? "Claude" : "User", text: parts.join("\n\n") };
}
