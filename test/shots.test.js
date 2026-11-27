const { test } = require("node:test");
const assert = require("node:assert");
const { pagesFor, classesOf } = require("../shots");

const rules = [
  { files: "src/**/*.vue", pages: ["/"] },
  { files: "resources/views/search/*.blade.php", pages: ["/search"] },
];

test("maps files to pages with ** and * globs", () => {
  assert.deepStrictEqual(pagesFor("src/App.vue", rules), ["/"]);
  assert.deepStrictEqual(pagesFor("src/a/b/C.vue", rules), ["/"]);
  assert.deepStrictEqual(pagesFor("resources/views/search/list.blade.php", rules), ["/search"]);
  assert.deepStrictEqual(pagesFor("resources/views/search/x/list.blade.php", rules), []);
  assert.deepStrictEqual(pagesFor("app/Models/Item.php", rules), []);
});

test("has no pages when no rules are set", () => {
  assert.deepStrictEqual(pagesFor("src/App.vue"), []);
});

test("reads the classes a change adds from Pug shorthand and class attributes", () => {
  const file = { hunks: [{ text: '-  div.old\n+  span.sort-label.ds-pie-16(aria-hidden="true")\n+  <p class="note big">' }] };
  assert.deepStrictEqual(classesOf(file), ["sort-label", "ds-pie-16", "note", "big"]);
});
