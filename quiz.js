// Claude is asked for JSON, but may wrap it in prose or a code fence; take the outermost object.
const parseQuiz = (text) => {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const quiz = start >= 0 && end > start ? JSON.parse(text.slice(start, end + 1)) : null;
  const valid = quiz
    && typeof quiz.q === "string"
    && Array.isArray(quiz.options)
    && quiz.options.length >= 2
    && Number.isInteger(quiz.answer)
    && quiz.answer >= 0
    && quiz.answer < quiz.options.length;
  if (!valid) throw new Error("the question came back in an unexpected shape, try again");
  return { q: quiz.q, options: quiz.options.map(String), answer: quiz.answer, why: String(quiz.why ?? "") };
};

// Claude tends to put the right answer first; shuffle so position gives nothing away.
const shuffleQuiz = (quiz, random = Math.random) => {
  const order = quiz.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...quiz, options: order.map((i) => quiz.options[i]), answer: order.indexOf(quiz.answer) };
};

const bugReportUrl = (issuesUrl, { version, editor, editorVersion, platform }) => {
  const body = [
    "**What happened?**",
    "",
    "**Steps to reproduce**",
    "1. ",
    "",
    "**What did you expect?**",
    "",
    "---",
    `Branch Explainer ${version} · ${editor} ${editorVersion} · ${platform}`,
  ].join("\n");
  return `${issuesUrl.replace(/\/$/, "")}/new?title=${encodeURIComponent("Bug: ")}&body=${encodeURIComponent(body)}`;
};

module.exports = { parseQuiz, shuffleQuiz, bugReportUrl };
