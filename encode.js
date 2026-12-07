#!/usr/bin/env node
import { encodeCompactAscii } from "./index.js";

const args = process.argv.slice(2);
const levelFlagIdx = args.indexOf("--level");
let level = 6;

if (levelFlagIdx !== -1 && args[levelFlagIdx + 1] !== undefined) {
  level = Number(args[levelFlagIdx + 1]);
  args.splice(levelFlagIdx, 2);
}

const input = args.length > 0 ? args.join(" ") : await readStdin();
process.stdout.write(encodeCompactAscii(input, level) + "\n");

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}