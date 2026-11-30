const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { loadBranch } = require("../branch");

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
