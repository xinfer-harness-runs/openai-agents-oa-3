import v8ToIstanbul from "v8-to-istanbul";
import coverage from "istanbul-lib-coverage";
import report from "istanbul-lib-report";
import reports from "istanbul-reports";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const map = coverage.createCoverageMap(json("coverage/coverage-final.json"));
// Convert each Chromium execution separately, preserving unexecuted source files
// from Vitest and merging hits from repeated visits in either language.
const browser = coverage.createCoverageMap({});
for (const functions of json("dist/executions.json")) {
  const converter = v8ToIstanbul(
    resolve("dist/main.js"),
    0,
    {},
    (file) => !resolve("dist", file).startsWith(resolve("src/web") + "/"),
  );
  await converter.load();
  converter.applyCoverage(functions);
  browser.merge(converter.toIstanbul());
}
assert(browser.files().length > 0, "Missing browser data");
assert(
  browser.getCoverageSummary().functions.total > 0,
  "Missing browser function counts",
);
map.merge(browser);
const context = report.createContext({ dir: "coverage", coverageMap: map });
for (const format of ["json-summary", "text"])
  reports.create(format).execute(context);
const { pct } = map.getCoverageSummary().lines;
assert(pct >= 80, "Line coverage was " + pct + "%");
