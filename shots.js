const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFile, spawn } = require("child_process");

const PHONE = 390;
const DESKTOP = 1366;

// Converts a files glob from the previewPages setting (src/**/*.vue) to a RegExp.
const globToRegExp = (glob) => {
  const body = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0000")
    .replace(/\*\*/g, "\u0001")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]")
    .replace(/\u0000/g, "(?:.*/)?")
    .replace(/\u0001/g, ".*");
  return new RegExp(`^${body}$`);
};

const pagesFor = (rel, rules = []) => {
  const rule = rules.find((r) => r && typeof r.files === "string" && globToRegExp(r.files).test(rel));
  return rule && Array.isArray(rule.pages) ? rule.pages : [];
};

const defaultChrome = () => ({
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
}[process.platform] ?? "google-chrome");

const shotFile = (storeDir, file) => {
  const key = [file.rel, ...file.hunks.map((h) => h.text)].join("\n");
  return path.join(storeDir, "shots", `${crypto.createHash("sha1").update(key).digest("hex")}.png`);
};

const addedLines = (file) =>
  file.hunks.flatMap((h) => h.text.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")));

// Class names the change adds: Pug shorthand (span.a-b) and class="..." attributes.
const classesOf = (file) => {
  const found = [];
  for (const line of addedLines(file)) {
    for (const m of line.matchAll(/class="([^"]+)"/g)) found.push(...m[1].split(/\s+/));
    const pug = line.replace(/^\+\s*/, "").match(/^(?:[a-z][\w-]*)?((?:\.[a-zA-Z][\w-]*)+)/);
    if (pug) found.push(...pug[1].split(".").filter(Boolean));
  }
  return [...new Set(found)].filter((c) => c.length > 2);
};

// Outlines the changed element only if it is fully inside a viewport of `width` CSS px.
const outlineScript = (classes, width) => `
<script>
(function () {
  var wanted = ${JSON.stringify(classes)};
  var best = null, bestCount = Infinity;
  wanted.forEach(function (cls) {
    var n = document.querySelectorAll("." + CSS.escape(cls)).length;
    if (n > 0 && n < bestCount) { best = cls; bestCount = n; }
  });
  if (!best) return;
  var el = Array.prototype.find.call(document.querySelectorAll("." + CSS.escape(best)), function (e) {
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= ${width};
  });
  if (!el) return;
  // A separate fixed box, not an outline on the element: clip-path or overflow on the
  // element or a parent would cut an outline off.
  var box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:3px solid #F14B6A;border-radius:8px;box-shadow:0 0 0 4px rgba(241,75,106,.25)";
  document.body.appendChild(box);
  var place = function () {
    var r = el.getBoundingClientRect();
    var left = Math.max(2, r.left - 6), right = Math.min(${width} - 2, r.right + 6);
    box.style.left = left + "px";
    box.style.top = (r.top - 6) + "px";
    box.style.width = (right - left) + "px";
    box.style.height = (r.height + 12) + "px";
  };
  var show = function () { el.scrollIntoView({ block: "center" }); place(); };
  show();
  window.addEventListener("load", show);
  window.addEventListener("scroll", place, true);
  setInterval(place, 100);
  document.documentElement.setAttribute("data-be-found", "1");
})();
</script>`;

const CHROME_KILL_MS = 45000;

// Runs headless Chrome in its own process group and kills the whole group if it hangs:
// a page whose requests never settle keeps virtual time from finishing.
const runChrome = (cmd, args) =>
  new Promise((resolve) => {
    let out = "";
    const child = spawn(cmd, args, { detached: true, stdio: ["ignore", "pipe", "ignore"] });
    const timer = setTimeout(() => {
      try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
    }, CHROME_KILL_MS);
    child.stdout.on("data", (d) => { out += d; });
    child.on("error", () => { clearTimeout(timer); resolve({ ok: false, out }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, out }); });
  });

const captureShot = async (storeDir, file, { localUrl, chromePath, previewPages }) => {
  const pages = pagesFor(file.rel, previewPages);
  const browser = chromePath || defaultChrome();
  if (!pages.length) return null;

  const base = localUrl.replace(/\/$/, "");
  const html = await new Promise((resolve) =>
    execFile("curl", ["-s", "--max-time", "30", `${base}${pages[0]}`], { maxBuffer: 20 * 1024 * 1024 }, (error, out) =>
      resolve(error ? null : out),
    ),
  );
  if (!html) return null;

  const out = shotFile(storeDir, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const withBase = html.replace(/<head([^>]*)>/i, `<head$1><base href="${base}/">`);
  const classes = classesOf(file);

  const pageFor = (width) => {
    const page = path.join(path.dirname(out), `${path.basename(out, ".png")}-${width}.html`);
    fs.writeFileSync(page, withBase.replace(/<\/body>/i, `${outlineScript(classes, width)}</body>`));
    return page;
  };
  const chrome = (width, page, mode, extra) => [
    "--headless=new", "--disable-gpu", "--hide-scrollbars",
    `--user-data-dir=${path.join(storeDir, `chrome-${mode}`)}`,
    `--window-size=${width},900`, "--virtual-time-budget=2500", "--timeout=20000", ...extra,
    `file://${page}`,
  ];

  // Phone first; if the changed element is not fully on the phone screen, use desktop.
  const phonePage = pageFor(PHONE);
  const { out: phoneDom } = await runChrome(browser, chrome(PHONE, phonePage, "dom", ["--dump-dom"]));
  const isPhone = phoneDom.includes('data-be-found="1"');
  const width = isPhone ? PHONE : DESKTOP;
  const page = isPhone ? phonePage : pageFor(DESKTOP);

  const { ok } = await runChrome(browser, chrome(width, page, "shot", [`--screenshot=${out}`]));
  if (!ok || !fs.existsSync(out)) return null;
  fs.writeFileSync(`${out}.txt`, isPhone ? "phone" : "desktop");
  return out;
};

module.exports = { pagesFor, shotFile, captureShot, classesOf, globToRegExp };
