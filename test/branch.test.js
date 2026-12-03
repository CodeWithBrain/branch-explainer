const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { loadBranch, writeBlob, promoteExplained, sinceSeen } = require("../branch");

const ignore = require("../package.json").contributes.configuration.properties["branchExplainer.ignore"].default;

const repoWithStaleFork = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "be-branch-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const commit = (file, text) => {
    fs.writeFileSync(path.join(root, file), text);
    git("add", file);
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", file);
    return git("rev-parse", "HEAD");
  };

  git("init", "-q", "-b", "work");
  const stale = commit("old.js", "old\n");
  for (let i = 0; i < 5; i++) commit(`master-${i}.js`, `${i}\n`);
  const fresh = git("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/master", stale);
  git("update-ref", "refs/remotes/upstream/master", fresh);
  commit("feature.js", "feature\n");
  commit("README.md", "docs\n");
  commit("style.css", "a{}\n");
  return root;
};

test("compares with the closest master, not a stale fork", async () => {
  const branch = await loadBranch(repoWithStaleFork(), { baseBranch: "", ignore });
  assert.strictEqual(branch.ref, "upstream/master");
  assert.deepStrictEqual(branch.files.map((f) => f.rel), ["feature.js"]);
  assert.strictEqual(branch.ignored, 2);
});

test("an explicit base branch is used as given", async () => {
  const branch = await loadBranch(repoWithStaleFork(), { baseBranch: "origin/master", ignore });
  assert.strictEqual(branch.ref, "origin/master");
  assert.strictEqual(branch.files.length, 6);
});

test("counts the branch commits and marks uncommitted files, listed first", async () => {
  const root = repoWithStaleFork();
  const clean = await loadBranch(root, { baseBranch: "", ignore });
  assert.strictEqual(clean.commits, 3);
  assert.strictEqual(clean.uncommitted, 0);

  fs.writeFileSync(path.join(root, "feature.js"), "feature v2\n");
  fs.writeFileSync(path.join(root, "new.js"), "new\n");
  const dirty = await loadBranch(root, { baseBranch: "", ignore });
  assert.strictEqual(dirty.uncommitted, 2);
  assert.deepStrictEqual(dirty.files.map((f) => [f.rel, f.uncommitted]), [["feature.js", true], ["new.js", true]]);
});

test("after a new commit, only what changed since the last explanation is shown", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "be-seen-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const commit = (files) => {
    Object.entries(files).forEach(([file, text]) => fs.writeFileSync(path.join(root, file), text));
    git("add", ...Object.keys(files));
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "c");
  };
  git("init", "-q", "-b", "master");
  commit({ "base.js": "base\n" });
  git("checkout", "-q", "-b", "work");
  const xyz = Array.from({ length: 20 }, (_, i) => `line ${i}`);
  commit({ "xyz.js": `${xyz.join("\n")}\n`, "abc.js": "abc\n" });

  const explained = {};
  const seen = {};
  const first = await loadBranch(root, { baseBranch: "master", ignore });
  for (const file of first.files) explained[file.rel] = { blob: await writeBlob(root, file.rel), head: first.head };

  xyz[15] = "line 15 changed in review";
  commit({ "xyz.js": `${xyz.join("\n")}\n` });

  const second = await loadBranch(root, { baseBranch: "master", ignore });
  assert.strictEqual(promoteExplained(explained, seen, second.files, second.head), true);
  const fresh = await sinceSeen(root, second.files, seen);
  assert.strictEqual(fresh.narrowed, true);
  assert.deepStrictEqual(fresh.files.map((f) => f.rel), ["xyz.js"]);
  assert.deepStrictEqual(fresh.files[0].hunks.map((h) => h.added), [[16]]);
  assert.deepStrictEqual([fresh.files[0].added, fresh.files[0].removed], [1, 1]);
});

test("a file stays in view while its content is the one just explained", async () => {
  const root = repoWithStaleFork();
  const data = await loadBranch(root, { baseBranch: "", ignore });
  const explained = { "feature.js": { blob: await writeBlob(root, "feature.js"), head: data.head } };
  const seen = {};
  assert.strictEqual(promoteExplained(explained, seen, data.files, data.head), false);
  const fresh = await sinceSeen(root, data.files, seen);
  assert.strictEqual(fresh.narrowed, false);
  assert.deepStrictEqual(fresh.files.map((f) => f.rel), ["feature.js"]);
});
