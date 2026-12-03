const test = require("node:test");
const assert = require("node:assert");
const { parseQuiz, shuffleQuiz, bugReportUrl } = require("../quiz");

test("reads a quiz even when Claude wraps the JSON in a code fence", () => {
  const quiz = parseQuiz('Here you go:\n```json\n{"q": "Why?", "options": ["a", "b", "c"], "answer": 1, "why": "Because b."}\n```');
  assert.deepStrictEqual(quiz, { q: "Why?", options: ["a", "b", "c"], answer: 1, why: "Because b." });
});

test("rejects a quiz whose answer is not one of its options", () => {
  assert.throws(() => parseQuiz('{"q": "Why?", "options": ["a", "b"], "answer": 2}'), /unexpected shape/);
  assert.throws(() => parseQuiz("no json here"), /unexpected shape/);
});

test("shuffling moves the options but keeps the answer pointing at the right one", () => {
  const quiz = { q: "Why?", options: ["right", "wrong 1", "wrong 2"], answer: 0, why: "" };
  for (const r of [0, 0.4, 0.99]) {
    const shuffled = shuffleQuiz(quiz, () => r);
    assert.strictEqual(shuffled.options[shuffled.answer], "right");
    assert.deepStrictEqual([...shuffled.options].sort(), [...quiz.options].sort());
  }
  assert.notStrictEqual(shuffleQuiz(quiz, () => 0).answer, 0);
});

test("a bug report link opens a new issue with the versions filled in", () => {
  const url = new URL(bugReportUrl("https://github.com/o/r/issues", {
    version: "0.7.4", editor: "Cursor", editorVersion: "1.99.0", platform: "darwin 25.3.0",
  }));
  assert.strictEqual(url.pathname, "/o/r/issues/new");
  assert.strictEqual(url.searchParams.get("title"), "Bug: ");
  assert.match(url.searchParams.get("body"), /Branch Explainer 0\.7\.4 · Cursor 1\.99\.0 · darwin 25\.3\.0/);
});
