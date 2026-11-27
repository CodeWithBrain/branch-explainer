const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

const parseDiff = (diffText) => {
  const hunks = [];
  let hunk = null;
  let newLine = 0;

  for (const line of diffText.split("\n")) {
    const header = line.match(HUNK_HEADER);
    if (header) {
      newLine = Number(header[1]);
      hunk = { added: [], removed: [], text: [line] };
      hunks.push(hunk);
      continue;
    }
    if (!hunk || line === "" || line.startsWith("\\")) continue;

    const mark = line[0];
    hunk.text.push(line);
    if (mark === "+") {
      hunk.added.push(newLine);
      newLine += 1;
    } else if (mark === "-") {
      const last = hunk.removed.at(-1);
      if (last && last.at === newLine) last.lines.push(line.slice(1));
      else hunk.removed.push({ at: newLine, lines: [line.slice(1)] });
    } else {
      newLine += 1;
    }
  }

  return hunks
    .filter(({ added, removed }) => added.length || removed.length)
    .map((h) => ({ ...h, text: h.text.join("\n") }));
};

const splitByFile = (diffText) => {
  const files = [];
  let current = null;

  for (const line of diffText.split("\n")) {
    const head = line.match(/^diff --git a\/.+ b\/(.+)$/);
    if (head) {
      current = { rel: head[1], deleted: false, lines: [] };
      files.push(current);
      continue;
    }
    if (!current) continue;
    if (line === "+++ /dev/null") current.deleted = true;
    current.lines.push(line);
  }

  return files.map(({ lines, ...file }) => ({ ...file, text: lines.join("\n") }));
};

const wholeFileHunk = (content) => {
  const lines = content.split("\n");
  return {
    added: lines.map((_, i) => i + 1),
    removed: [],
    text: lines.map((l) => `+${l}`).join("\n"),
  };
};

module.exports = { parseDiff, splitByFile, wholeFileHunk };
