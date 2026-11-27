const { test } = require("node:test");
const assert = require("node:assert");
const { parseDiff, splitByFile, wholeFileHunk } = require("../diff");

const diff = [
  "diff --git a/app.js b/app.js",
  "index 111..222 100644",
  "--- a/app.js",
  "+++ b/app.js",
  "@@ -1,4 +1,5 @@",
  " const a = 1;",
  "-const b = 2;",
  "+const b = a + 1;",
  "+console.log(b);",
  " const c = 3;",
  "-const d = 4;",
  "@@ -20,2 +21,2 @@",
  " keep();",
  " also();",
  "",
].join("\n");

test("maps added lines to their line numbers in the new file", () => {
  const [hunk] = parseDiff(diff);
  assert.deepStrictEqual(hunk.added, [2, 3]);
});

test("groups removed lines at the new-file line they sat above", () => {
  const [hunk] = parseDiff(diff);
  assert.deepStrictEqual(hunk.removed, [
    { at: 2, lines: ["const b = 2;"] },
    { at: 5, lines: ["const d = 4;"] },
  ]);
});

test("drops hunks with no added or removed lines and ignores the file header", () => {
  const hunks = parseDiff(diff);
  assert.strictEqual(hunks.length, 1);
  assert.ok(hunks[0].text.startsWith("@@ -1,4 +1,5 @@"));
});

test("splits a branch diff per file and marks deleted files", () => {
  const branchDiff = [
    diff,
    "diff --git a/old.js b/old.js",
    "deleted file mode 100644",
    "--- a/old.js",
    "+++ /dev/null",
    "@@ -1 +0,0 @@",
    "-gone();",
  ].join("\n");
  const files = splitByFile(branchDiff);
  assert.deepStrictEqual(files.map(({ rel, deleted }) => ({ rel, deleted })), [
    { rel: "app.js", deleted: false },
    { rel: "old.js", deleted: true },
  ]);
  assert.deepStrictEqual(parseDiff(files[1].text)[0].removed, [{ at: 0, lines: ["gone();"] }]);
});

test("treats an untracked file as all added", () => {
  const hunk = wholeFileHunk("one\ntwo");
  assert.deepStrictEqual(hunk.added, [1, 2]);
  assert.strictEqual(hunk.text, "+one\n+two");
});
