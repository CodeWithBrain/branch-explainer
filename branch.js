const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const { parseDiff, splitByFile, wholeFileHunk } = require("./diff");

const MAX_UNTRACKED_BYTES = 512 * 1024;

const git = (args, cwd) =>
  new Promise((resolve, reject) => {
    execFile("git", args, { cwd, maxBuffer: 200 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(new Error(stderr.trim() || error.message));
      else resolve(stdout);
    });
  });

const gitRoot = async (dir) => (await git(["rev-parse", "--show-toplevel"], dir)).trim();

const gitDir = async (root) => (await git(["rev-parse", "--absolute-git-dir"], root)).trim();

const BASE_REFS = ["refs/remotes/*/master", "refs/remotes/*/main", "refs/heads/master", "refs/heads/main"];

const refRank = (ref) => (ref.startsWith("origin/") ? 0 : ref.startsWith("upstream/") ? 1 : ref.includes("/") ? 2 : 3);

const commitsAhead = (root, ref) =>
  git(["rev-list", "--count", `${ref}..HEAD`], root).then((out) => ({ ref, ahead: Number(out.trim()) }), () => null);

const findBase = async (root, baseBranch) => {
  if (baseBranch) {
    if (!(await commitsAhead(root, baseBranch))) throw new Error(`${baseBranch} does not exist`);
    return baseBranch;
  }
  const refs = lines(await git(["for-each-ref", "--format=%(refname:short)", ...BASE_REFS], root));
  const found = (await Promise.all(refs.map((ref) => commitsAhead(root, ref)))).filter(Boolean);
  if (!found.length) throw new Error("no master or main branch found; set branchExplainer.baseBranch");
  found.sort((a, b) => a.ahead - b.ahead || refRank(a.ref) - refRank(b.ref));
  return found[0].ref;
};

const withRange = (hunk) => {
  const start = hunk.added.length ? hunk.added[0] : hunk.removed[0].at;
  const end = hunk.added.length ? hunk.added.at(-1) : start;
  return { ...hunk, start, end };
};

const summarise = (rel, deleted, hunks) => ({
  rel,
  deleted,
  hunks,
  added: hunks.reduce((n, h) => n + h.added.length, 0),
  removed: hunks.reduce((n, h) => n + h.removed.reduce((m, r) => m + r.lines.length, 0), 0),
});

const untrackedFile = (root, rel) => {
  const full = path.join(root, rel);
  const stat = fs.statSync(full);
  if (!stat.isFile() || stat.size > MAX_UNTRACKED_BYTES) return summarise(rel, false, []);

  const content = fs.readFileSync(full, "utf8");
  if (content.includes("\0")) return summarise(rel, false, []);
  return summarise(rel, false, [withRange(wholeFileHunk(content.replace(/\n$/, "")))]);
};

const lines = (text) => text.split("\n").filter(Boolean);

const loadBranch = async (root, { baseBranch, ignore }) => {
  const ref = await findBase(root, baseBranch);
  const base = (await git(["merge-base", "HEAD", ref], root)).trim();
  const branch = (await git(["rev-parse", "--abbrev-ref", "HEAD"], root)).trim();
  const keep = ["--", ".", ...ignore.map((glob) => `:(exclude,glob)${glob}`)];
  const diff = ["diff", "--no-color", "--no-ext-diff", "--no-renames"];

  const [allStat, diffText, allUntracked, keptUntracked, dirtyText, commits] = await Promise.all([
    git([...diff, "--numstat", base], root),
    git([...diff, "-U3", base, ...keep], root),
    git(["ls-files", "--others", "--exclude-standard"], root),
    git(["ls-files", "--others", "--exclude-standard", ...keep], root),
    git(["diff", "--name-only", "--no-renames", "HEAD", ...keep], root).catch(() => ""),
    git(["rev-list", "--count", `${base}..HEAD`], root),
  ]);

  const tracked = splitByFile(diffText).map(({ rel, deleted, text }) =>
    summarise(rel, deleted, parseDiff(text).map(withRange)),
  );
  const untracked = lines(keptUntracked).map((rel) => untrackedFile(root, rel));
  const dirty = new Set([...lines(dirtyText), ...lines(keptUntracked)]);
  const files = [...tracked, ...untracked]
    .map((file) => ({ ...file, uncommitted: dirty.has(file.rel) }))
    .sort((a, b) => b.uncommitted - a.uncommitted || a.rel.localeCompare(b.rel));
  const ignored = lines(allStat).length + lines(allUntracked).length - files.length;
  const uncommitted = files.filter((file) => file.uncommitted).length;

  return { branch, ref, base, files, ignored, commits: Number(commits.trim()), uncommitted };
};

const fileAtBase = (root, base, rel) => git(["show", `${base}:${rel}`], root);

module.exports = { gitRoot, gitDir, loadBranch, fileAtBase };
