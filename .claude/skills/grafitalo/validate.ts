// Checks a session record written by the grafitalo skill the way the app reads it on import:
// parseRecord (the file), parseOp (each op, every catalog on, as restore does) and applyOp from an empty board
// (ids, zone kinds, references). The app skips a failing op with a warning; here any failure is an error.
// Run from the repo root: apps/server/node_modules/.bin/tsx .claude/skills/grafitalo/validate.ts <file.json>
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseOp, parseRecord } from "../../../packages/contract/src/index.ts";
import { applyOp, emptyBoard } from "../../../packages/board/src/model.ts";
import { CATALOG_IDS } from "../../../packages/icons/src/index.ts";

const file = process.argv[2];
if (!file) {
  console.error("usage: validate.ts <record.json>");
  process.exit(2);
}

const errors: string[] = [];
const notes: string[] = [];
let json: unknown;
try {
  json = JSON.parse(readFileSync(resolve(file), "utf8"));
} catch (e) {
  console.error(`not JSON: ${(e as Error).message}`);
  process.exit(1);
}

const p = parseRecord(json);
if (!p.ok) {
  console.error(`not a grafito record: ${p.error}`);
  process.exit(1);
}
const rec = p.record;
if (rec.appMode !== "live") errors.push("appMode must be \"live\" (the skill writes live records)");
else {
  let board = emptyBoard();
  let ops = 0;
  if (rec.totals.requests !== rec.requests.length) errors.push(`totals.requests is ${rec.totals.requests}, there are ${rec.requests.length} requests`);
  rec.requests.forEach((r, k) => {
    const where = `requests[${k}] (n=${r.n})`;
    if (r.n !== k + 1) notes.push(`${where}: n should be ${k + 1}`);
    if (!r.batch.trim()) errors.push(`${where}: batch is empty (it is the subtitle of the replay)`);
    if (!r.ops.length) errors.push(`${where}: no ops`);
    r.ops.forEach((raw, j) => {
      const at = `${where} ops[${j}] ${raw.name}`;
      const parsed = parseOp(raw, CATALOG_IDS);
      if (!parsed.ok) { errors.push(`${at}: ${parsed.error}`); return; }
      const applied = applyOp(board, parsed.op);
      board = applied.board;
      ops++;
      for (const w of applied.warnings) errors.push(`${at}: ${w}`);
    });
    if (r.ops[r.ops.length - 1]?.name !== "update_summary") notes.push(`${where}: does not end with update_summary`);
  });
  if (!board.zones.length) errors.push("the final board has no zones");
  if (board.summary.trim() !== rec.summary.trim()) notes.push("summary differs from the last update_summary");
  const kinds = board.zones.map((z) => `${z.id}:${z.kind}`).join(", ");
  console.log(`${rec.requests.length} requests, ${ops} ops applied; zones: ${kinds}; ${board.elements.length} elements, ${board.connections.length} connections`);
}

for (const n of notes) console.log(`note: ${n}`);
for (const e of errors) console.error(`error: ${e}`);
if (errors.length) process.exit(1);
console.log("OK: Grafito imports this file without warnings.");
