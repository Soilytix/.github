// Each fixture <rule>.bad.* must raise <rule>; each <rule>.clean.* must raise nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const check = join(here, "..", "check.mjs");
const run = (file, ...flags) => spawnSync("node", [check, ...flags, join(here, "fixtures", file)], { encoding: "utf8" });
const WARN = new Set(["mono-eyebrow", "pill-tab", "card-inception", "fingernail-pseudo"]);

for (const file of readdirSync(join(here, "fixtures"))) {
  const [rule, kind] = file.split(".");
  test(file, () => {
    const r = run(file);
    if (kind === "clean") {
      assert.equal(r.stdout, "", r.stdout);
      assert.equal(r.status, 0);
      return;
    }
    assert.match(r.stdout, new RegExp(`\\[${rule}\\]`), r.stdout || r.stderr);
    assert.match(r.stdout, / — fix: /);
    assert.equal(r.status, WARN.has(rule) ? 0 : 1);
    if (WARN.has(rule)) assert.equal(run(file, "--strict").status, 1);
  });
}
