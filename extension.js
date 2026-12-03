const vscode = require("vscode");
const { spawn, execFile } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { gitRoot, gitDir, loadBranch, fileAtBase, writeBlob, promoteExplained, sinceSeen } = require("./branch");
const { panelHtml } = require("./panel");
const { pagesFor, shotFile, captureShot } = require("./shots");
const { parseQuiz, shuffleQuiz, bugReportUrl } = require("./quiz");
const manifest = require("./package.json");

const MAX_LINES_SENT = 400;
const FILE_LINES_SENT = 200;
const SYSTEM_PROMPT = "You explain code to developers in simple words. Follow the requested format exactly and keep it short.";
const COMPILED_FILES = [
  /\.min\.(js|css)$/,
  /\.map$/,
  /(^|\/)(dist|build|out)\//,
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock)$/,
];
const COMPILED_NOTE = "Compiled build file: no explanation is generated, to save tokens.";
const isCompiled = (rel) => COMPILED_FILES.some((pattern) => pattern.test(rel));
const CLAUDE_TIMEOUT_MS = 120000;
const RELOAD_DELAY_MS = 400;

const config = () => vscode.workspace.getConfiguration("branchExplainer");
const sha1 = (text) => crypto.createHash("sha1").update(text).digest("hex");

const addedType = vscode.window.createTextEditorDecorationType({
  isWholeLine: true,
  backgroundColor: new vscode.ThemeColor("diffEditor.insertedLineBackground"),
  overviewRulerColor: new vscode.ThemeColor("editorGutter.addedBackground"),
  overviewRulerLane: vscode.OverviewRulerLane.Left,
});

const removedType = vscode.window.createTextEditorDecorationType({
  isWholeLine: true,
  borderStyle: "solid",
  borderWidth: "2px 0 0 0",
  borderColor: new vscode.ThemeColor("editorGutter.deletedBackground"),
  overviewRulerColor: new vscode.ThemeColor("editorGutter.deletedBackground"),
  overviewRulerLane: vscode.OverviewRulerLane.Left,
});

const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
const lensEmitter = new vscode.EventEmitter();
const repos = new Map();
const pending = new Map();
const progress = new Map();
const timers = new Map();
const watchers = [];
let enabled = true;
let claudePath = null;
let currentRoot = null;
let selected = null;
let view = null;

const readStore = (storePath) => {
  const empty = { explanations: {}, understood: {}, fileInfo: {}, started: {}, explained: {}, seen: {}, quizzes: {} };
  if (!fs.existsSync(storePath)) return empty;
  try {
    const data = JSON.parse(fs.readFileSync(storePath, "utf8"));
    return data.explanations ? { ...empty, ...data } : { ...empty, explanations: data };
  } catch (error) {
    vscode.window.showWarningMessage(`Branch Explainer: starting a new cache (${error.message})`);
    return empty;
  }
};

const saveStore = (repo) => fs.writeFileSync(repo.storePath, JSON.stringify(repo.store));

const allHunks = (repo) => repo.data.files.flatMap((file) => file.hunks.map((hunk) => ({ file, hunk })));

const meter = (repo) => {
  const hunks = allHunks(repo);
  return { total: hunks.length, understood: hunks.filter(({ hunk }) => repo.store.understood[hunk.key]).length };
};

// A branch with nothing uncommitted opens on a start card until its owner starts it, so a
// finished branch does not greet them with its old changes.
const isStarted = (repo) => Boolean(repo.data && (repo.data.uncommitted || repo.store.started[repo.data.branch]));

const noteExplained = async (repo, file) => {
  const { branch, head } = repo.data;
  const explained = (repo.store.explained[branch] ??= {});
  const mark = explained[file.rel];
  if (mark && mark.blob === file.blob && mark.head === head) return;
  if (!file.hunks.length || !file.hunks.every((h) => isCompiled(file.rel) || repo.store.explanations[h.key])) return;
  const blob = file.deleted ? null : await writeBlob(repo.root, file.rel).catch(() => undefined);
  if (blob !== file.blob) return;
  explained[file.rel] = { blob, head };
  saveStore(repo);
};

const showScope = (repo, whole) => {
  repo.whole = whole;
  repo.data.files = whole ? repo.data.all : repo.data.fresh;
  render();
};

const startBranch = (repo) => {
  repo.store.started[repo.data.branch] = true;
  saveStore(repo);
  render();
};

const find = (root, rel, key) => {
  const repo = repos.get(root);
  const file = repo?.data?.files.find((f) => f.rel === rel);
  const hunk = file?.hunks.find((h) => h.key === key);
  return hunk ? { repo, file, hunk } : null;
};

const entryFor = (fsPath) => {
  for (const repo of repos.values()) {
    if (!repo.data || !fsPath.startsWith(repo.root + path.sep)) continue;
    if (!isStarted(repo)) return null;
    const rel = path.relative(repo.root, fsPath).split(path.sep).join("/");
    const file = repo.data.files.find((f) => f.rel === rel);
    return file ? { repo, file } : null;
  }
  return null;
};

const decorate = (editor) => {
  const entry = enabled ? entryFor(editor.document.uri.fsPath) : null;
  const hunks = entry ? entry.file.hunks : [];
  const last = editor.document.lineCount - 1;
  const range = (n) => editor.document.lineAt(Math.min(Math.max(n - 1, 0), last)).range;

  editor.setDecorations(addedType, hunks.flatMap((h) => h.added.map(range)));
  editor.setDecorations(removedType, hunks.flatMap((h) => h.removed.map((r) => range(r.at))));
};

const updateStatus = () => {
  const repo = repos.get(currentRoot);
  if (!repo?.data) {
    statusItem.hide();
    return;
  }
  const { files, branch, ref, ignored } = repo.data;
  const added = files.reduce((n, f) => n + f.added, 0);
  const removed = files.reduce((n, f) => n + f.removed, 0);
  const { total, understood } = meter(repo);
  const pct = total ? Math.round((understood / total) * 100) : 100;

  statusItem.text = `$(git-branch) ${branch}  $(files) ${files.length}  +${added} −${removed}  🧠 ${pct}%`;
  statusItem.tooltip = `Branch Explainer: ${files.length} files changed vs ${ref}${ignored ? ` (${ignored} skipped files hidden)` : ""}. ${understood}/${total} changes understood. Click to open.`;
  statusItem.command = "branchExplainer.panel.focus";
  statusItem.show();
};

const previewPages = () => config().get("previewPages") ?? [];

const shotState = (repo, file) => {
  if (!config().get("localUrl")) return null;
  const pages = pagesFor(file.rel, previewPages());
  if (!pages.length) return null;
  const out = shotFile(path.dirname(repo.storePath), file);
  const src = fs.existsSync(out) && view ? view.webview.asWebviewUri(vscode.Uri.file(out)).toString() : null;
  const size = fs.existsSync(`${out}.txt`) ? fs.readFileSync(`${out}.txt`, "utf8") : "";
  const live = config().get("liveUrl") ? pages : [];
  return { src, size, pages: live, capturing: pending.has(`shot:${file.rel}`) };
};

const ensureShot = (repo, file) => {
  const key = `shot:${file.rel}`;
  const out = shotFile(path.dirname(repo.storePath), file);
  if (!config().get("localUrl") || !pagesFor(file.rel, previewPages()).length || fs.existsSync(out) || pending.has(key)) return;
  const job = captureShot(path.dirname(repo.storePath), file, {
    localUrl: config().get("localUrl"),
    chromePath: config().get("chromePath"),
    previewPages: previewPages(),
  }).finally(() => {
    pending.delete(key);
    postState();
  });
  pending.set(key, job);
  postState();
};

const postState = () => {
  if (!view) return;
  const repo = repos.get(currentRoot);
  if (!repo) {
    view.webview.postMessage({ type: "state", empty: "No git repository is open." });
    return;
  }
  if (!repo.data) {
    view.webview.postMessage({ type: "state", empty: repo.error ?? "Loading…" });
    return;
  }

  const { files, all, branch, ref, ignored, commits, narrowed } = repo.data;
  if (!isStarted(repo)) {
    view.webview.postMessage({ type: "state", start: { branch, ref, ignored, commits, files: all.length } });
    return;
  }
  const { total, understood } = meter(repo);
  const sel = selected?.root === repo.root ? find(selected.root, selected.rel, selected.key) : null;
  const state = sel ? progress.get(sel.hunk.key) ?? {} : {};
  const infoState = sel ? progress.get(fileInfoKey(sel.file)) ?? {} : {};

  view.webview.postMessage({
    type: "state",
    branch,
    ref,
    ignored,
    scope: narrowed ? { whole: Boolean(repo.whole), all: all.length, fresh: repo.data.fresh.length } : null,
    totals: {
      files: files.length,
      added: files.reduce((n, f) => n + f.added, 0),
      removed: files.reduce((n, f) => n + f.removed, 0),
      hunks: total,
      understood,
    },
    files: files.map((f) => ({
      rel: f.rel,
      added: f.added,
      removed: f.removed,
      deleted: f.deleted,
      uncommitted: f.uncommitted,
      hunks: f.hunks.length,
      understood: f.hunks.filter((h) => repo.store.understood[h.key]).length,
      active: sel?.file === f,
      info: repo.store.fileInfo[f.rel] ?? null,
    })),
    current: sel && {
      shot: shotState(repo, sel.file),
      key: sel.hunk.key,
      rel: sel.file.rel,
      start: sel.hunk.start,
      end: sel.hunk.end,
      diff: sel.hunk.text,
      explanation: repo.store.explanations[sel.hunk.key] ?? null,
      loading: Boolean(state.loading),
      error: state.error ?? null,
      understood: Boolean(repo.store.understood[sel.hunk.key]),
      quiz: quizView(repo, sel.hunk),
      position: sel.file.hunks.indexOf(sel.hunk) + 1,
      of: sel.file.hunks.length,
      fileInfo: {
        text: repo.store.fileInfo[sel.file.rel] ?? null,
        loading: Boolean(infoState.loading),
        error: infoState.error ?? null,
      },
    },
  });
};

const render = () => {
  vscode.window.visibleTextEditors.forEach(decorate);
  lensEmitter.fire();
  updateStatus();
  postState();
};

const reload = async (root) => {
  const repo = repos.get(root);
  try {
    const data = await loadBranch(root, { baseBranch: config().get("baseBranch"), ignore: config().get("ignore") });
    const explained = (repo.store.explained[data.branch] ??= {});
    const seen = (repo.store.seen[data.branch] ??= {});
    if (promoteExplained(explained, seen, data.files, data.head)) saveStore(repo);
    const fresh = await sinceSeen(root, data.files, seen);
    [...data.files, ...fresh.files].forEach((file) => file.hunks.forEach((hunk) => { hunk.key = sha1(`${file.rel}\n${hunk.text}`); }));
    repo.data = { ...data, all: data.files, fresh: fresh.files, narrowed: fresh.narrowed, files: repo.whole ? data.files : fresh.files };
    repo.error = null;
    repo.data.files.forEach((file) => noteExplained(repo, file).catch(() => {}));
    if (data.uncommitted && !repo.store.started[data.branch]) {
      repo.store.started[data.branch] = true;
      saveStore(repo);
    }
  } catch (error) {
    repo.data = null;
    repo.error = `Could not load the branch: ${error.message}`;
  }
  render();
};

const scheduleReload = (root) => {
  clearTimeout(timers.get(root));
  timers.set(root, setTimeout(() => reload(root), RELOAD_DELAY_MS));
};

// A checkout, commit or stage from the terminal saves no editor file, so watch git itself:
// HEAD changes on a branch switch, index on a commit or stage.
const watchGit = (root, dir) => {
  try {
    const watcher = fs.watch(dir, (event, name) => {
      if (!name || /^(HEAD|index)$/.test(name)) scheduleReload(root);
    });
    watcher.on("error", () => {});
    watchers.push(watcher);
  } catch {
    // The window-focus and save reloads still apply.
  }
};

const repoForDir = async (dir) => {
  const root = await gitRoot(dir).catch(() => null);
  if (!root) return null;
  if (!repos.has(root)) {
    const dir = await gitDir(root);
    const storePath = path.join(dir, "branch-explainer.json");
    repos.set(root, { root, storePath, store: readStore(storePath), data: null, error: null });
    watchGit(root, dir);
    await reload(root);
  }
  return repos.get(root);
};

const resolveClaude = async () => {
  const configured = config().get("claudePath");
  if (configured) return configured;
  if (claudePath) return claudePath;

  const shell = process.env.SHELL || "/bin/zsh";
  claudePath = await new Promise((resolve) => {
    execFile(shell, ["-lc", "command -v claude"], { cwd: os.homedir() }, (error, stdout) => resolve(error ? "claude" : stdout.trim() || "claude"));
  });
  return claudePath;
};

const firstLines = (text, max) => {
  const lines = text.split("\n");
  return lines.length > max
    ? `${lines.slice(0, max).join("\n")}\n… (${lines.length - max} more lines not shown)`
    : text;
};

const askClaude = (rel, hunkText) => runClaude([
  `A developer is reviewing their own branch. Below is one change from ${rel}, as a git diff hunk:`,
  "lines starting with + were added, lines starting with - were removed.",
  `Explain it in ${config().get("language")}, in simple, clear words that a junior developer can follow.`,
  "First line: 'TL;DR: ' and one short sentence. Then at most 4 bullets starting with '- ' and one fitting emoji each:",
  "what the new code does, why it is likely there, and what the removed code used to do. Under 90 words. Output nothing else.",
].join(" "), firstLines(hunkText, MAX_LINES_SENT));

const askQuiz = (rel, hunkText) => runClaude([
  `A developer has just read an explanation of one change from ${rel}, given below as a git diff hunk.`,
  `Write one multiple-choice question, in ${config().get("language")}, that checks whether they understood what the change does or why.`,
  "Ask in plain words what the change does or why it is there. Do not ask them to compute values or recall names or line numbers.",
  "Give 3 short options with exactly one correct, and check that the option you mark as correct really is.",
  'Output only JSON, nothing else: {"q": "the question", "options": ["a", "b", "c"], "answer": index of the correct option from 0, "why": "one sentence on why it is correct"}.',
].join(" "), firstLines(hunkText, MAX_LINES_SENT));

const askFileInfo = (rel, content) => runClaude([
  `A developer wants to understand a file in their project: ${rel}. Its first lines are below.`,
  `Answer in ${config().get("language")}, in simple, clear words that a junior developer can follow.`,
  "First line: 'TL;DR: ' and one short sentence saying what this file is.",
  "Then at most 3 bullets starting with '- ' and one fitting emoji each:",
  "why this file exists, what its job is in the app, and what uses it. Under 70 words. Output nothing else.",
].join(" "), firstLines(content, FILE_LINES_SENT));

const runClaude = async (prompt, body) => {
  const args = ["-p", "--tools", "", "--no-session-persistence", "--strict-mcp-config", "--system-prompt", SYSTEM_PROMPT];
  const model = config().get("model");
  if (model) args.push("--model", model);
  args.push(prompt);

  const bin = await resolveClaude();

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: os.tmpdir() });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), CLAUDE_TIMEOUT_MS);

    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`could not start "${bin}" (${error.message}). Set branchExplainer.claudePath.`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && out.trim()) resolve(out.trim());
      else reject(new Error(err.trim() || `claude exited with code ${code}`));
    });
    child.stdin.end(body);
  });
};

const explain = (repo, file, hunk) => {
  if (isCompiled(file.rel)) return Promise.resolve(COMPILED_NOTE);
  const cached = repo.store.explanations[hunk.key];
  if (cached) return Promise.resolve(cached);

  if (!pending.has(hunk.key)) {
    progress.set(hunk.key, { loading: true });
    postState();
    const job = askClaude(file.rel, hunk.text)
      .then((text) => {
        repo.store.explanations[hunk.key] = text;
        saveStore(repo);
        progress.delete(hunk.key);
        noteExplained(repo, file).catch(() => {});
        return text;
      }, (error) => {
        progress.set(hunk.key, { error: error.message });
        throw error;
      })
      .finally(() => {
        pending.delete(hunk.key);
        postState();
      });
    pending.set(hunk.key, job);
  }
  return pending.get(hunk.key);
};

const quizKey = (hunk) => `quiz:${hunk.key}`;

// The answer stays on this side until the developer picks an option.
const quizView = (repo, hunk) => {
  const quiz = repo.store.quizzes[hunk.key];
  const state = progress.get(quizKey(hunk)) ?? {};
  if (!quiz) return state.loading || state.error ? { loading: Boolean(state.loading), error: state.error ?? null } : null;
  const answered = quiz.picked !== undefined;
  return {
    q: quiz.q,
    options: quiz.options,
    picked: answered ? quiz.picked : null,
    answer: answered ? quiz.answer : null,
    why: answered ? quiz.why : null,
  };
};

const makeQuiz = (repo, file, hunk) => {
  const key = quizKey(hunk);
  if (isCompiled(file.rel) || repo.store.quizzes[hunk.key] || pending.has(key)) return;
  progress.set(key, { loading: true });
  postState();
  const job = askQuiz(file.rel, hunk.text)
    .then((text) => shuffleQuiz(parseQuiz(text)))
    .then((quiz) => {
      repo.store.quizzes[hunk.key] = quiz;
      saveStore(repo);
      progress.delete(key);
    }, (error) => progress.set(key, { error: error.message }))
    .finally(() => {
      pending.delete(key);
      postState();
    });
  pending.set(key, job);
};

const quizMe = (key, fresh) => {
  const found = selected && find(selected.root, selected.rel, key);
  if (!found) return;
  if (fresh) delete found.repo.store.quizzes[key];
  progress.delete(quizKey(found.hunk));
  makeQuiz(found.repo, found.file, found.hunk);
};

// A right answer counts as understanding the change, so it fills the meter.
const pickAnswer = (key, index) => {
  const repo = repos.get(currentRoot);
  const quiz = repo?.store.quizzes[key];
  if (!quiz || quiz.picked !== undefined || !quiz.options[index]) return;
  quiz.picked = index;
  saveStore(repo);
  if (index === quiz.answer && !repo.store.understood[key]) toggleUnderstood(key);
  else render();
};

const reportBug = () => vscode.env.openExternal(vscode.Uri.parse(bugReportUrl(manifest.bugs.url, {
  version: manifest.version,
  editor: vscode.env.appName,
  editorVersion: vscode.version,
  platform: `${process.platform} ${os.release()}`,
})));

const fileInfoKey = (file) => `file:${file.rel}`;

const describeFile = (repo, file) => {
  if (isCompiled(file.rel)) return Promise.resolve(COMPILED_NOTE);
  const cached = repo.store.fileInfo[file.rel];
  if (cached) return Promise.resolve(cached);

  const key = fileInfoKey(file);
  if (!pending.has(key)) {
    progress.set(key, { loading: true });
    postState();
    const content = file.deleted
      ? fileAtBase(repo.root, repo.data.base, file.rel)
      : fs.promises.readFile(path.join(repo.root, file.rel), "utf8");
    const job = content
      .then((text) => askFileInfo(file.rel, text))
      .then((text) => {
        repo.store.fileInfo[file.rel] = text;
        saveStore(repo);
        progress.delete(key);
        return text;
      }, (error) => {
        progress.set(key, { error: error.message });
        throw error;
      })
      .finally(() => {
        pending.delete(key);
        postState();
      });
    pending.set(key, job);
  }
  return pending.get(key);
};

const showHunk = async (root, rel, key) => {
  const found = find(root, rel, key);
  if (!found) return;
  const { repo, file, hunk } = found;
  currentRoot = root;
  selected = { root, rel, key };

  if (!file.deleted) {
    const document = await vscode.workspace.openTextDocument(path.join(root, rel));
    const editor = await vscode.window.showTextDocument(document, { preview: false });
    const last = document.lineCount - 1;
    const range = new vscode.Range(Math.min(hunk.start - 1, last), 0, Math.min(hunk.end - 1, last), 0);
    editor.selection = new vscode.Selection(range.start, range.start);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  await vscode.commands.executeCommand("branchExplainer.panel.focus");
  render();
  describeFile(repo, file).catch(() => postState());
  ensureShot(repo, file);
  explain(repo, file, hunk).catch(() => postState());
};

const nextHunk = () => {
  const repo = repos.get(currentRoot);
  if (!repo?.data) return;
  if (!isStarted(repo)) startBranch(repo);
  const hunks = allHunks(repo);
  if (!hunks.length) {
    vscode.window.showInformationMessage("Branch Explainer: this branch has no changes.");
    return;
  }
  const from = hunks.findIndex(({ hunk }) => hunk.key === selected?.key);
  const ordered = [...hunks.slice(from + 1), ...hunks.slice(0, from + 1)];
  const next = ordered.find(({ hunk }) => !repo.store.understood[hunk.key]) ?? ordered[0];
  showHunk(repo.root, next.file.rel, next.hunk.key);
};

const nextFile = () => {
  const repo = repos.get(currentRoot);
  const files = repo?.data?.files.filter((f) => f.hunks.length) ?? [];
  if (!files.length) return;
  if (!isStarted(repo)) startBranch(repo);
  const from = files.findIndex((f) => f.rel === selected?.rel);
  const next = files[(from + 1) % files.length];
  const target = next.hunks.find((h) => !repo.store.understood[h.key]) ?? next.hunks[0];
  showHunk(repo.root, next.rel, target.key);
};

const toggleUnderstood = (key) => {
  const repo = repos.get(currentRoot);
  if (!repo?.data) return;
  const before = meter(repo);
  if (repo.store.understood[key]) delete repo.store.understood[key];
  else repo.store.understood[key] = true;
  saveStore(repo);
  render();

  const after = meter(repo);
  if (after.total && after.understood === after.total && before.understood < after.total) {
    view?.webview.postMessage({ type: "celebrate" });
    vscode.window.showInformationMessage("🎉 Branch mastered: you have reviewed every change on this branch.");
  }
};

const explainAgain = (key) => {
  const repo = repos.get(currentRoot);
  const found = selected && find(selected.root, selected.rel, key);
  if (!repo || !found) return;
  delete repo.store.explanations[key];
  saveStore(repo);
  explain(found.repo, found.file, found.hunk).catch(() => postState());
};

const openFile = (rel) => {
  const repo = repos.get(currentRoot);
  const file = repo?.data?.files.find((f) => f.rel === rel);
  if (!file) return;
  const target = file.hunks.find((h) => !repo.store.understood[h.key]) ?? file.hunks[0];
  if (target) showHunk(repo.root, file.rel, target.key);
  else if (!file.deleted) vscode.window.showTextDocument(vscode.Uri.file(path.join(repo.root, rel)));
};

const openShot = () => {
  const found = selected && find(selected.root, selected.rel, selected.key);
  if (!found) return;
  const out = shotFile(path.dirname(found.repo.storePath), found.file);
  if (!fs.existsSync(out)) return;
  vscode.commands
    .executeCommand("vscode.open", vscode.Uri.file(out), { preview: false, viewColumn: vscode.ViewColumn.Beside })
    .then(() => vscode.commands.executeCommand("workbench.action.toggleMaximizeEditorGroup"))
    .then(undefined, () => {});
};

const onMessage = (message) => {
  if (message.type === "ready") postState();
  if (message.type === "reload") repos.forEach((_, root) => reload(root));
  if (message.type === "start" && repos.get(currentRoot)?.data) startBranch(repos.get(currentRoot));
  if (message.type === "scope" && repos.get(currentRoot)?.data) showScope(repos.get(currentRoot), message.key === "whole");
  if (message.type === "switch") {
    vscode.commands.executeCommand("git.checkout").then(() => repos.forEach((_, root) => scheduleReload(root)), () => {});
  }
  if (message.type === "live") vscode.env.openExternal(vscode.Uri.parse(config().get("liveUrl").replace(/\/$/, "") + message.path));
  if (message.type === "zoom") openShot();
  if (message.type === "next") nextHunk();
  if (message.type === "nextFile") nextFile();
  if (message.type === "open") openFile(message.rel);
  if (message.type === "understood") toggleUnderstood(message.key);
  if (message.type === "again") explainAgain(message.key);
  if (message.type === "quiz") quizMe(message.key, false);
  if (message.type === "quizAgain") quizMe(message.key, true);
  if (message.type === "pick") pickAnswer(message.key, Number(message.index));
  if (message.type === "bug") reportBug();
};

const provideHover = async (document, position) => {
  const entry = enabled ? entryFor(document.uri.fsPath) : null;
  if (!entry) return null;

  const lineNumber = position.line + 1;
  const hunk = entry.file.hunks.find((h) => h.added.includes(lineNumber) || h.removed.some((r) => r.at === lineNumber));
  if (!hunk) return null;

  const md = new vscode.MarkdownString();
  md.isTrusted = { enabledCommands: ["branchExplainer.showHunk"] };
  const removedHere = hunk.removed.find((r) => r.at === lineNumber);
  if (removedHere) {
    md.appendMarkdown("**🗑 Removed above this line:**\n");
    md.appendCodeblock(removedHere.lines.join("\n"), document.languageId);
  }

  const text = await explain(entry.repo, entry.file, hunk).catch((error) => `😵 Could not explain this change: ${error.message}`);
  const args = encodeURIComponent(JSON.stringify([entry.repo.root, entry.file.rel, hunk.key]));
  md.appendMarkdown(`**💡 Branch Explainer**\n\n${text}\n\n[📖 Open in panel](command:branchExplainer.showHunk?${args})`);
  return new vscode.Hover(md);
};

const provideCodeLenses = (document) => {
  const entry = enabled ? entryFor(document.uri.fsPath) : null;
  if (!entry) return [];

  return entry.file.hunks.map((hunk) => {
    const line = Math.min(hunk.start, document.lineCount) - 1;
    const removed = hunk.removed.reduce((n, r) => n + r.lines.length, 0);
    const title = entry.repo.store.understood[hunk.key]
      ? "✅ Understood"
      : `💡 Explain  +${hunk.added.length} −${removed}`;
    return new vscode.CodeLens(new vscode.Range(line, 0, line, 0), {
      title,
      command: "branchExplainer.showHunk",
      arguments: [entry.repo.root, entry.file.rel, hunk.key],
    });
  });
};

const explainFile = async () => {
  const editor = vscode.window.activeTextEditor;
  const entry = editor && entryFor(editor.document.uri.fsPath);
  if (!entry || !entry.file.hunks.length) {
    vscode.window.showInformationMessage("Branch Explainer: this file has no changes on this branch.");
    return;
  }

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Branch Explainer", cancellable: true },
    async (report, token) => {
      for (const [i, hunk] of entry.file.hunks.entries()) {
        if (token.isCancellationRequested) return;
        report.report({ message: `explaining change ${i + 1} of ${entry.file.hunks.length}…` });
        await explain(entry.repo, entry.file, hunk).catch((error) => vscode.window.showErrorMessage(`Branch Explainer: ${error.message}`));
      }
    },
  );
};

const onActiveEditor = async (editor) => {
  if (!editor || editor.document.uri.scheme !== "file") return;
  const repo = await repoForDir(path.dirname(editor.document.uri.fsPath));
  if (repo) currentRoot = repo.root;
  render();
};

const activate = async (context) => {
  const nonce = crypto.randomBytes(16).toString("hex");

  context.subscriptions.push(
    addedType,
    removedType,
    statusItem,
    lensEmitter,
    vscode.window.registerWebviewViewProvider("branchExplainer.panel", {
      resolveWebviewView: (webviewView) => {
        view = webviewView;
        webviewView.webview.options = {
          enableScripts: true,
          localResourceRoots: (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri),
        };
        webviewView.webview.html = panelHtml(nonce, webviewView.webview.cspSource);
        webviewView.webview.onDidReceiveMessage(onMessage);
        webviewView.onDidDispose(() => { view = null; });
      },
    }),
    vscode.languages.registerHoverProvider({ scheme: "file" }, { provideHover }),
    vscode.languages.registerCodeLensProvider({ scheme: "file" }, { provideCodeLenses, onDidChangeCodeLenses: lensEmitter.event }),
    vscode.window.onDidChangeActiveTextEditor(onActiveEditor),
    vscode.window.onDidChangeVisibleTextEditors(() => vscode.window.visibleTextEditors.forEach(decorate)),
    vscode.window.onDidChangeWindowState((state) => { if (state.focused) repos.forEach((_, root) => scheduleReload(root)); }),
    vscode.workspace.onDidSaveTextDocument((document) => {
      const entryRoot = [...repos.keys()].find((root) => document.uri.fsPath.startsWith(root + path.sep));
      if (entryRoot) scheduleReload(entryRoot);
    }),
    vscode.commands.registerCommand("branchExplainer.showHunk", showHunk),
    vscode.commands.registerCommand("branchExplainer.next", nextHunk),
    vscode.commands.registerCommand("branchExplainer.nextFile", nextFile),
    vscode.commands.registerCommand("branchExplainer.refresh", () => repos.forEach((_, root) => reload(root))),
    vscode.commands.registerCommand("branchExplainer.explainFile", explainFile),
    vscode.commands.registerCommand("branchExplainer.reportBug", reportBug),
    vscode.commands.registerCommand("branchExplainer.toggle", () => {
      enabled = !enabled;
      render();
      vscode.window.showInformationMessage(`Branch Explainer ${enabled ? "on" : "off"}`);
    }),
  );

  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const repo = await repoForDir(folder.uri.fsPath);
    if (repo && !currentRoot) currentRoot = repo.root;
  }
  await onActiveEditor(vscode.window.activeTextEditor);
};

module.exports = { activate, deactivate: () => watchers.forEach((watcher) => watcher.close()) };
