const css = `
  :root { --add: var(--vscode-gitDecoration-addedResourceForeground, #3fb950); --del: var(--vscode-gitDecoration-deletedResourceForeground, #f85149); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; font-family: var(--vscode-font-family); font-size: 13px; color: var(--vscode-foreground); background: transparent; overflow-x: hidden; }
  section { margin-bottom: 14px; }
  .empty { padding: 24px 8px; text-align: center; opacity: 0.8; }
  .hero { padding: 12px; border-radius: 10px; background: linear-gradient(135deg, rgba(153, 0, 153, 0.25), rgba(14, 87, 242, 0.18)); }
  .branch { font-weight: 700; font-size: 14px; word-break: break-all; }
  .hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
  .hero-top button { font-size: 11px; padding: 2px 8px; white-space: nowrap; }
  .vs { opacity: 0.7; font-size: 11px; margin: 2px 0 8px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 2px 8px; border-radius: 999px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); font-size: 11px; }
  .chip.add { background: transparent; color: var(--add); border: 1px solid var(--add); }
  .chip.del { background: transparent; color: var(--del); border: 1px solid var(--del); }
  .chip.muted { opacity: 0.7; }
  .meter { padding: 12px; border-radius: 10px; border: 1px solid var(--vscode-panel-border); }
  .meter-top { display: flex; justify-content: space-between; font-size: 13px; }
  .bar { height: 10px; margin: 8px 0 4px; border-radius: 999px; background: var(--vscode-input-background); overflow: hidden; }
  .fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #990099, #F14B6A, #FFBB29); transition: width 0.6s ease; }
  .meter-sub { font-size: 11px; opacity: 0.75; margin-bottom: 10px; }
  button { font: inherit; border: 1px solid var(--vscode-button-border, transparent); border-radius: 6px; padding: 5px 10px; cursor: pointer; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button:hover { filter: brightness(1.15); }
  button.primary { color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  .meter button { width: 100%; }
  .card { padding: 12px; border-radius: 10px; border: 1px solid var(--vscode-panel-border); background: var(--vscode-editorWidget-background); animation: pop 0.25s ease; }
  .card.done { border-color: var(--add); }
  .card.hint { text-align: center; opacity: 0.8; }
  .card.start p { margin: 0; line-height: 1.5; }
  .card.start button { flex: 1; }
  .scope { display: flex; gap: 6px; margin-top: 10px; }
  .scope button { flex: 1; font-size: 11px; }
  @keyframes pop { from { transform: scale(0.97); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  .card-head { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-size: 11px; }
  .file { font-weight: 600; word-break: break-all; }
  .pos { opacity: 0.7; white-space: nowrap; }
  .diff { font-family: var(--vscode-editor-font-family); font-size: 11px; border-radius: 6px; overflow: auto; max-height: 180px; background: var(--vscode-editor-background); margin-bottom: 10px; }
  .diff div { white-space: pre; padding: 0 6px; }
  .diff .add { background: var(--vscode-diffEditor-insertedLineBackground); }
  .diff .del { background: var(--vscode-diffEditor-removedLineBackground); }
  .diff .ctx { opacity: 0.6; }
  .explain { line-height: 1.5; }
  .explain ul { margin: 0; padding-left: 18px; }
  .explain li { margin-bottom: 6px; }
  .explain p { margin: 0 0 6px; }
  .explain code { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); padding: 0 3px; border-radius: 3px; }
  .tldr { padding: 6px 8px; margin-bottom: 8px; border-radius: 6px; background: rgba(255, 187, 41, 0.15); font-weight: 600; }
  .thinking { display: flex; align-items: center; gap: 8px; opacity: 0.85; }
  .dots i { display: inline-block; width: 6px; height: 6px; margin-right: 3px; border-radius: 50%; background: currentColor; animation: bounce 1s infinite; }
  .dots i:nth-child(2) { animation-delay: 0.15s; }
  .dots i:nth-child(3) { animation-delay: 0.3s; }
  @keyframes bounce { 0%, 80%, 100% { transform: translateY(0); opacity: 0.4; } 40% { transform: translateY(-5px); opacity: 1; } }
  .error { color: var(--del); }
  .shot { margin: 0 0 10px; padding: 8px; border-radius: 10px; border: 1px solid var(--vscode-panel-border); background: var(--vscode-editorWidget-background); }
  .shot { cursor: zoom-in; }
  .shot img { display: block; width: 100%; max-width: 260px; margin: 0 auto; border-radius: 8px; border: 1px solid var(--vscode-panel-border); }
  .shot figcaption { font-size: 11px; opacity: 0.75; text-align: center; margin-top: 6px; }
  .live button { font-size: 11px; }
  .fileinfo { padding: 8px 10px; margin-bottom: 10px; border-radius: 8px; background: rgba(14, 87, 242, 0.12); line-height: 1.5; }
  .fi-title { font-weight: 700; font-size: 11px; margin-bottom: 4px; opacity: 0.85; }
  .fileinfo .tldr { background: transparent; padding: 0; margin-bottom: 4px; }
  .fileinfo ul { margin: 0; padding-left: 18px; }
  .fileinfo code { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); padding: 0 3px; border-radius: 3px; }
  .actions { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
  .quiz { margin-top: 10px; padding: 10px; border-radius: 8px; border: 1px dashed var(--vscode-panel-border); }
  .quiz .q { font-weight: 600; margin-bottom: 8px; line-height: 1.4; }
  .quiz .opt { display: block; width: 100%; text-align: left; margin-bottom: 6px; line-height: 1.4; }
  .quiz .opt.right { border-color: var(--add); color: var(--add); }
  .quiz .opt.wrong { border-color: var(--del); color: var(--del); }
  .quiz .opt:disabled { cursor: default; filter: none; }
  .verdict { margin: 4px 0 6px; line-height: 1.5; }
  .foot { text-align: center; margin-top: 6px; }
  .foot button { font-size: 11px; background: transparent; color: var(--vscode-foreground); border-color: var(--vscode-panel-border); opacity: 0.8; }
  h3 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.7; }
  .file-row { display: flex; align-items: center; gap: 6px; padding: 4px 6px; border-radius: 6px; cursor: pointer; }
  .file-row:hover { background: var(--vscode-list-hoverBackground); }
  .file-row.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name small { opacity: 0.6; }
  .nums { font-family: var(--vscode-editor-font-family); font-size: 11px; white-space: nowrap; }
  .nums .add { color: var(--add); }
  .nums .del { color: var(--del); }
  .confetti { position: fixed; top: -12px; width: 7px; height: 11px; border-radius: 2px; animation: fall 2.4s ease-in forwards; pointer-events: none; }
  @keyframes fall { to { top: 105vh; transform: rotate(720deg) translateX(40px); opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) { .card, .fill, .dots i { animation: none; transition: none; } }
`;

const script = `
  const vscode = acquireVsCodeApi();
  const app = document.getElementById("app");
  const LEVELS = [[100, "👑", "Branch mastered"], [75, "🔥", "Almost there"], [50, "🧠", "Past halfway"], [25, "🚶", "Making progress"], [0, "🐣", "Getting started"]];
  const THINKING = ["Reading the code… 📖", "Thinking it through… 🤔", "Finding simple words… ✍️", "Almost done… ⏳"];
  const DIFF_LINES = 40;
  let thinkingTimer = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const inline = (s) => esc(s).replace(/\`([^\`]+)\`/g, "<code>$1</code>").replace(/\\*\\*([^*]+)\\*\\*/g, "<b>$1</b>");

  const renderExplanation = (text) => {
    const out = [];
    let list = [];
    const flush = () => { if (list.length) { out.push("<ul>" + list.join("") + "</ul>"); list = []; } };
    for (const raw of text.split("\\n")) {
      const line = raw.trim();
      if (!line) continue;
      const bullet = line.match(/^[-*•]\\s+(.*)$/);
      if (bullet) { list.push("<li>" + inline(bullet[1]) + "</li>"); continue; }
      flush();
      const tldr = line.match(/^TL;DR:?\\s*(.*)$/i);
      out.push(tldr ? '<div class="tldr">⚡ ' + inline(tldr[1]) + "</div>" : "<p>" + inline(line) + "</p>");
    }
    flush();
    return out.join("");
  };

  const renderDiff = (text) => {
    const rows = text.split("\\n").filter((l) => !l.startsWith("@@"));
    const html = rows.slice(0, DIFF_LINES).map((l) => {
      const cls = l[0] === "+" ? "add" : l[0] === "-" ? "del" : "ctx";
      return '<div class="' + cls + '">' + (esc(l) || "&nbsp;") + "</div>";
    }).join("");
    return html + (rows.length > DIFF_LINES ? '<div class="ctx">… ' + (rows.length - DIFF_LINES) + " more lines</div>" : "");
  };

  const tldrOf = (text) => text.split("\\n")[0].replace(/^TL;DR:?\\s*/i, "");

  const fileInfo = (fi) => {
    const body = fi.loading
      ? '<div class="thinking"><span class="dots"><i></i><i></i><i></i></span><span>Reading the file… 📂</span></div>'
      : fi.error ? '<div class="error">😵 ' + esc(fi.error) + "</div>"
      : fi.text ? renderExplanation(fi.text) : "";
    return '<div class="fileinfo"><div class="fi-title">📄 About this file</div>' + body + "</div>";
  };

  const shotBlock = (shot) => {
    if (!shot) return "";
    const img = shot.src
      ? '<figure class="shot" data-act="zoom" title="Click to open full size"><img src="' + esc(shot.src) + '" alt="UI preview of this file"><figcaption>🖼 UI preview (this branch, ' + (shot.size === "phone" ? "phone" : "desktop") + ')</figcaption></figure>'
      : shot.capturing ? '<div class="thinking"><span class="dots"><i></i><i></i><i></i></span><span>Taking a UI preview… 📸</span></div>' : "";
    const links = shot.pages.map((path) => '<button data-act="live" data-path="' + esc(path) + '">🌐 Open live ' + esc(path) + "</button>").join("");
    return img + '<div class="actions live">' + links + "</div>";
  };

  const quizBlock = (c) => {
    const z = c.quiz;
    if (!z) return "";
    if (z.loading) return '<div class="quiz"><div class="thinking"><span class="dots"><i></i><i></i><i></i></span><span>Writing a question… 🎯</span></div></div>';
    if (z.error) return '<div class="quiz"><div class="error">😵 ' + esc(z.error) + '</div><div class="actions"><button data-act="quizAgain" data-key="' + c.key + '">🔁 Try again</button></div></div>';
    const answered = z.picked !== null;
    const opts = z.options.map((o, i) => {
      const cls = !answered ? "" : i === z.answer ? "right" : i === z.picked ? "wrong" : "";
      return '<button class="opt ' + cls + '" data-act="pick" data-key="' + c.key + '" data-index="' + i + '"' + (answered ? " disabled" : "") + ">" + inline(o) + "</button>";
    }).join("");
    const verdict = !answered ? ""
      : '<div class="verdict">' + (z.picked === z.answer ? "🎉 <b>Right!</b> Marked as understood. " : "🤔 <b>Not quite.</b> ") + inline(z.why || "") + "</div>"
        + '<div class="actions"><button data-act="quizAgain" data-key="' + c.key + '">🔁 Another question</button></div>'
        + '<div class="meter-sub">The question is written by AI and can be wrong; trust the code.</div>';
    return '<div class="quiz"><div class="q">🎯 ' + inline(z.q) + "</div>" + opts + verdict + "</div>";
  };

  const card = (c) => {
    const body = c.loading
      ? '<div class="thinking"><span class="dots"><i></i><i></i><i></i></span><span class="thinking-text">' + THINKING[0] + "</span></div>"
      : c.error ? '<div class="error">😵 ' + esc(c.error) + "</div>"
      : c.explanation ? renderExplanation(c.explanation) : "";
    return '<section class="card ' + (c.understood ? "done" : "") + '">'
      + '<div class="card-head"><span class="file">' + esc(c.rel) + '</span><span class="pos">Line ' + c.start + (c.end > c.start ? "–" + c.end : "") + " · " + c.position + "/" + c.of + "</span></div>"
      + shotBlock(c.shot)
      + fileInfo(c.fileInfo || {})
      + '<div class="diff">' + renderDiff(c.diff) + "</div>"
      + '<div class="explain">' + body + "</div>"
      + quizBlock(c)
      + '<div class="actions">'
      + '<button class="' + (c.understood ? "" : "primary") + '" data-act="understood" data-key="' + c.key + '">' + (c.understood ? "↩️ Undo" : "✅ Mark as understood") + "</button>"
      + (c.explanation && !c.quiz ? '<button data-act="quiz" data-key="' + c.key + '">🎯 Quiz me</button>' : "")
      + '<button data-act="again" data-key="' + c.key + '">🔄 Explain again</button>'
      + '<button data-act="nextFile">⏭ Next file</button>'
      + "</div></section>";
  };

  const heroTop = (branch) => '<div class="hero-top"><div class="branch">🌿 ' + esc(branch) + "</div>"
    + '<button data-act="reload" title="Reload: sync with the branch you are on now">🔄 Reload</button></div>';

  const startCard = (st) => {
    const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
    const text = st.files
      ? "✅ No uncommitted changes. Everything on this branch is committed. Start when you want to review it."
      : "✅ This branch has no changes compared with " + esc(st.ref) + ".";
    return '<section class="hero">' + heroTop(st.branch) + '<div class="vs">vs ' + esc(st.ref) + "</div>"
      + '<div class="chips"><span class="chip">📄 ' + plural(st.files, "file") + '</span><span class="chip">🧾 ' + plural(st.commits, "commit") + "</span>"
      + (st.ignored ? '<span class="chip muted">🏗 ' + st.ignored + " skipped files</span>" : "")
      + "</div></section>"
      + '<section class="card start"><p>' + text + '</p><div class="actions">'
      + (st.files ? '<button class="primary" data-act="start">▶ Explain this branch</button>' : "")
      + '<button data-act="switch">🔀 Switch branch</button></div></section>';
  };

  const fileRow = (f) => {
    const done = f.hunks > 0 && f.understood === f.hunks;
    const name = f.rel.split("/").pop();
    const dir = f.rel.slice(0, f.rel.length - name.length);
    const icon = f.deleted ? "🗑" : done ? "✅" : f.understood ? "🟡" : "⚪";
    const title = (f.uncommitted ? "✏️ Uncommitted\\n" : "") + (f.info ? f.rel + "\\n📄 " + tldrOf(f.info) : f.rel);
    return '<div class="file-row ' + (f.active ? "active" : "") + '" data-act="open" data-rel="' + esc(f.rel) + '" title="' + esc(title) + '">'
      + "<span>" + icon + '</span><span class="name">' + (f.uncommitted ? "✏️ " : "") + esc(name) + " <small>" + esc(dir) + "</small></span>"
      + '<span class="nums"><span class="add">+' + f.added + '</span> <span class="del">−' + f.removed + "</span></span></div>";
  };

  const scopeRow = (sc) => sc
    ? '<div class="scope" title="New: only what changed since you last explained each file. Whole branch: every change compared with the base branch.">'
      + '<button class="' + (sc.whole ? "" : "primary") + '" data-act="scope" data-key="fresh">🆕 New since last explained (' + sc.fresh + ")</button>"
      + '<button class="' + (sc.whole ? "primary" : "") + '" data-act="scope" data-key="whole">📚 Whole branch (' + sc.all + ")</button></div>"
    : "";

  const nothingNew = '<section class="card start"><p>✅ Nothing new since you last explained this branch. Every file is the same as when you read it.</p>'
    + '<div class="actions"><button data-act="scope" data-key="whole">📚 Show whole branch</button></div></section>';

  const bugFoot = '<div class="foot"><button data-act="bug" title="Opens a new GitHub issue with your editor and extension version filled in">🐞 Report a bug</button></div>';

  const render = (s) => {
    clearInterval(thinkingTimer);
    if (s.empty) { app.innerHTML = '<div class="empty">🌱 ' + esc(s.empty) + "</div>"; return; }
    if (s.start) { app.innerHTML = startCard(s.start) + bugFoot; return; }
    const t = s.totals;
    const pct = t.hunks ? Math.round((t.understood / t.hunks) * 100) : 100;
    const [, icon, label] = LEVELS.find(([min]) => pct >= min);
    app.innerHTML =
      '<section class="hero">' + heroTop(s.branch) + '<div class="vs">vs ' + esc(s.ref) + "</div>"
      + '<div class="chips"><span class="chip">📄 ' + t.files + " files</span>"
      + '<span class="chip add">+' + t.added + '</span><span class="chip del">−' + t.removed + "</span>"
      + (s.ignored ? '<span class="chip muted" title="Skipped files (build output, lock files, Markdown, CSS) are hidden and not explained">🏗 ' + s.ignored + " skipped files</span>" : "")
      + "</div>" + scopeRow(s.scope) + "</section>"
      + (!s.files.length && s.scope && !s.scope.whole ? nothingNew : '<section class="meter"><div class="meter-top"><span>' + icon + " " + label + "</span><b>" + pct + "%</b></div>"
      + '<div class="bar"><div class="fill" style="width:' + pct + '%"></div></div>'
      + '<div class="meter-sub">' + t.understood + " / " + t.hunks + " changes understood</div>"
      + '<button class="primary" data-act="next">🎯 Next change</button></section>'
      + (s.current ? card(s.current) : '<section class="card hint">👆 Pick a file below, or press <b>Next change</b> to start.</section>')
      + '<section class="files"><h3>Files</h3>' + s.files.map(fileRow).join("") + "</section>")
      + bugFoot;

    if (s.current && s.current.loading) {
      const el = app.querySelector(".explain .thinking-text");
      let i = 0;
      thinkingTimer = setInterval(() => { i = (i + 1) % THINKING.length; el.textContent = THINKING[i]; }, 1500);
    }
  };

  const celebrate = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#990099", "#F14B6A", "#0DBB61", "#FFBB29", "#0E57F2"];
    for (let i = 0; i < 80; i += 1) {
      const piece = document.createElement("i");
      piece.className = "confetti";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = Math.random() * 0.5 + "s";
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 3200);
    }
  };

  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el) vscode.postMessage({ type: el.dataset.act, key: el.dataset.key, rel: el.dataset.rel, path: el.dataset.path, index: el.dataset.index });
  });
  window.addEventListener("message", (e) => {
    if (e.data.type === "state") render(e.data);
    if (e.data.type === "celebrate") celebrate();
  });
  vscode.postMessage({ type: "ready" });
`;

const panelHtml = (nonce, cspSource) => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>
</head>
<body>
<div id="app"><div class="empty">🌱 Loading…</div></div>
<script nonce="${nonce}">${script}</script>
</body>
</html>`;

module.exports = { panelHtml };
