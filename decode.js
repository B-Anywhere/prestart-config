#!/usr/bin/env node
import { decodeCompactAscii } from "./index.js";

const args = process.argv.slice(2);
const input = args.length > 0 ? args.join("").trim() : (await readStdin()).trim();
process.stdout.write(decodeCompactAscii(input) + "\n");

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}