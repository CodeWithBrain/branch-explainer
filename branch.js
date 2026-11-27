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

const findBase = async (root, baseBranch) => {
  const candidates = baseBranch ? [baseBranch] : ["origin/master", "origin/main", "master", "main"];
  for (const ref of candidates) {
    const found = await git(["rev-parse", "--verify", "--quiet", ref], root).then(() => true, () => false);
    if (found) return ref;
  }
  throw new Error(`none of ${candidates.join(", ")} exists`);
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

  const [allStat, diffText, allUntracked, keptUntracked] = await Promise.all([
    git([...diff, "--numstat", base], root),
    git([...diff, "-U3", base, ...keep], root),
    git(["ls-files", "--others", "--exclude-standard"], root),
    git(["ls-files", "--others", "--exclude-standard", ...keep], root),
  ]);

  const tracked = splitByFile(diffText).map(({ rel, deleted, text }) =>
    summarise(rel, deleted, parseDiff(text).map(withRange)),
  );
  const untracked = lines(keptUntracked).map((rel) => untrackedFile(root, rel));
  const files = [...tracked, ...untracked].sort((a, b) => a.rel.localeCompare(b.rel));
  const ignored = lines(allStat).length + lines(allUntracked).length - files.length;

  return { branch, ref, base, files, ignored };
};

const fileAtBase = (root, base, rel) => git(["show", `${base}:${rel}`], root);

module.exports = { gitRoot, gitDir, loadBranch, fileAtBase };
