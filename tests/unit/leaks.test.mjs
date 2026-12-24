import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packDraft } from "../../tools/draft.mjs";
import { findLeaks } from "../../tools/leaks.mjs";
import { fixtureDraft } from "../fixtures/draft.mjs";

const project = fileURLToPath(new URL("../..", import.meta.url));
const olderNode = new URL("../fixtures/older-node.mjs", import.meta.url).href;

let tmp;
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "unspoiled-")); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

const changed = (change) => {
  const draft = structuredClone(fixtureDraft);
  change(draft);
  return draft;
};
const withPlace = (place) => changed((d) => { d[1].parts[0].place = place; });
const inPage = (text, name = "index.html") => findLeaks(fixtureDraft, [{ name, text }]);
// Whether a title or name written in entry 1 is found in a page.
const found = (term, text) => findLeaks(changed((d) => { d[0].names = [term]; }), [{ name: "p.html", text }]).length > 0;

describe("finding leaks", () => {
  test("clean draft has no leaks", () => assert.deepEqual(findLeaks(fixtureDraft, []), []));
  test("another entry's name in a place is a leak, reported by number only", () => {
    assert.deepEqual(findLeaks(withPlace("Behind the zebra sign"), []), ["entry 2, part 1: place gives away entry 1"]);
  });
  test("matches whole words only", () => {
    assert.deepEqual(findLeaks(withPlace("Zebrano Street"), []), []);
    assert.deepEqual(findLeaks(withPlace("Grand Zebra2"), []), []);
    assert.deepEqual(findLeaks(withPlace("Éanchor Way"), []), []);
  });
  test("steps must not contain a title or name", () => {
    const draft = changed((d) => { d[2].parts[0].steps = "Find the Velvet Anchor"; });
    assert.deepEqual(findLeaks(draft, []), ["entry 3, part 1: steps gives away entry 3"]);
  });
  test("a clue may name its own entry, but not another", () => {
    const clue = (text) => findLeaks(changed((d) => { d[2].parts[0].clue = text; }), []);
    assert.deepEqual(clue("Cars for Anchor"), []);
    assert.deepEqual(clue("Cars for Anchor and Zebra"), ["entry 3, part 1: clue gives away entry 1"]);
  });
  test("an ordinary word another entry is about may stand in a clue, but not in the open", () => {
    const withWord = (field) => findLeaks(changed((d) => {
      d[0].names = ["zebra"];
      d[2].parts[0][field] = "The parcel with a zebra on it";
    }), []);
    assert.deepEqual(withWord("clue"), []);
    assert.deepEqual(withWord("place"), ["entry 3, part 1: place gives away entry 1"]);
  });
  test("a clue may use a name that another entry shares", () => {
    const clue = (text) => findLeaks(changed((d) => {
      d[2].names = ["Old Zebra"];
      d[2].parts[0].clue = text;
    }), []);
    assert.deepEqual(clue("Cars for Old Zebra"), []);
    assert.deepEqual(clue("Cars for Old Zebra and Zebra"), ["entry 3, part 1: clue gives away entry 1"]);
  });
  test("every visible field is checked, one report per field and entry", () => {
    const draft = changed((d) => {
      d[1].area = "Zebra Parade side";
      Object.assign(d[1].parts[2], { time: "after the zebra", needs: ["anchor", "an Anchor"], edition: "Anchor edition" });
    });
    assert.deepEqual(findLeaks(draft, []), [
      "entry 2: area gives away entry 1",
      "entry 2, part 3: time gives away entry 1",
      "entry 2, part 3: needs gives away entry 3",
      "entry 2, part 3: edition gives away entry 3",
    ]);
  });
  test("one field can give away several entries", () => {
    assert.deepEqual(findLeaks(withPlace("Zebra by the anchor"), []), [
      "entry 2, part 1: place gives away entry 1",
      "entry 2, part 1: place gives away entry 3",
    ]);
  });
  test("hidden fields may name things", () => {
    const draft = changed((d) => { d[0].parts[0].what = "Zebra"; d[0].parts[0].disagreement = "Teapot"; });
    assert.deepEqual(findLeaks(draft, []), []);
  });
  test("page files are checked", () => {
    assert.deepEqual(inPage("Quiet Teapot"), ["index.html gives away entry 2"]);
    assert.deepEqual(inPage("<p>ZEBRA</p>", "lib/a.js"), ["lib/a.js gives away entry 1"]);
  });
  test("accents match, however they are encoded", () => {
    assert.ok(found("Café Óscar", "at café óscar."));
    assert.ok(found("Café", "Cafe\u0301 corner"));
    assert.ok(!found("Caf", "Cafe\u0301 corner"));
  });
  test("apostrophes match, straight or curly", () => {
    assert.ok(found("Gull's Rest", "the Gull\u2019s Rest"));
    assert.ok(found("Gull\u2019s Rest", "the gull's rest"));
    assert.ok(found("'Til Dawn", "wait 'til dawn"));
    assert.ok(found("Gull's Rest?", "the gull\u2019s rest"));
    assert.ok(found("Gull", "a gull's nest"));
  });
  test("punctuation at either end of a term is ignored", () => {
    assert.ok(found("Quiet Teapot?", "a quiet teapot here"));
    assert.ok(found("Quiet Teapot?", "called Quiet Teapot?"));
    assert.ok(found("...And Then", "see and then"));
    assert.ok(found(" \"(Maybe)!\" ", "maybe so"));
    assert.ok(found("\u2018Til Dawn\u2019", "wait til dawn"));
    assert.ok(!found("Quiet Teapot?", "quiet teapots"));
    assert.ok(!found("...And Then", "and thence"));
  });
  test("punctuation inside a term is kept", () => {
    assert.ok(found("Stop, Thief!", "stop, thief"));
    assert.ok(!found("Stop, Thief!", "stop thief"));
  });
  test("a term that is only punctuation is used as written", () => {
    assert.ok(found("?!", "what?! now"));
    assert.ok(!found("?!", "what now"));
  });
  test("terms are not patterns", () => {
    assert.ok(!found("A.B", "AxB"));
    assert.ok(found("C++ (1)", "in c++ (1) now"));
  });
  test("runs of whitespace are equal", () => {
    assert.ok(found("Paper  Moon", "paper\r\n\t moon"));
    assert.ok(found("Paper Moon", "paper\u00a0moon"));
    assert.ok(found(" Paper Moon ", "(paper moon)"));
    assert.ok(!found("Paper Moon", "papermoon"));
  });
});

describe("packing a leaky draft", () => {
  test("packDraft throws the leaks as problems and writes nothing", () => {
    assert.throws(
      () => packDraft(withPlace("Behind the zebra sign"), tmp),
      (error) => {
        assert.deepEqual(error.problems, ["entry 2, part 1: place gives away entry 1"]);
        assert.equal(error.message, error.problems[0]);
        return true;
      },
    );
    assert.deepEqual(readdirSync(tmp), []);
  });
});

// The command line works on the project it sits in, so run a copy of it.
describe("command line", () => {
  let copy;
  const write = (path, text) => {
    mkdirSync(join(copy, path, ".."), { recursive: true });
    writeFileSync(join(copy, path), text);
  };
  beforeEach(() => {
    copy = join(tmp, "project");
    for (const file of ["package.json", "tools/draft.mjs", "tools/leaks.mjs", "tools/started.mjs", "site/lib/entries.js", "site/lib/hours.js", "site/lib/map.js", "site/lib/scramble.js"]) {
      mkdirSync(join(copy, file, ".."), { recursive: true });
      copyFileSync(join(project, file), join(copy, file));
    }
  });
  const run = (tool, ...args) => {
    const result = spawnSync(process.execPath, [join(copy, "tools", tool), ...args], { encoding: "utf8", cwd: tmp });
    return [result.status, result.stdout, result.stderr];
  };

  test("with no list yet it reads the page files and passes", () => {
    write("site/index.html", "<p>Quiet Teapot</p>");
    assert.deepEqual(run("leaks.mjs"), [0, "No leaks\n", ""]);
  });
  test("a clean project passes", () => {
    packDraft(fixtureDraft, copy);
    write("site/index.html", "<p>Where and when</p>");
    assert.deepEqual(run("leaks.mjs"), [0, "No leaks\n", ""]);
  });
  test("leaks in html, js and css files are printed and exit 1", () => {
    packDraft(fixtureDraft, copy);
    write("site/index.html", "Zebra");
    write("site/style.css", "/* Teapot */");
    write("site/lib/extra.js", "// Anchor");
    write("site/notes.txt", "Zebra");
    const [status, stdout, stderr] = run("leaks.mjs");
    assert.deepEqual([status, stderr], [1, ""]);
    assert.deepEqual(stdout.trim().split("\n").sort(), [
      "index.html gives away entry 1",
      "lib/extra.js gives away entry 3",
      "style.css gives away entry 2",
    ]);
  });
  test("leaks in the packed list are found", () => {
    packDraft(fixtureDraft, copy);
    const path = join(copy, "site/data/entries.json");
    writeFileSync(path, readFileSync(path, "utf8").replace("Corner diner", "Zebra diner"));
    assert.deepEqual(run("leaks.mjs"), [1, "entry 2, part 1: place gives away entry 1\n", ""]);
  });
  test("runs on a Node without import.meta.main", () => {
    write("site/index.html", "<p>Where and when</p>");
    const result = spawnSync(process.execPath, ["--import", olderNode, join(copy, "tools/leaks.mjs")], { encoding: "utf8" });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "No leaks\n", ""]);
  });
  test("a broken list is not quoted back", () => {
    write("site/data/entries.json", '[{"area": Zebra}]');
    assert.deepEqual(run("leaks.mjs"), [1, "", "site/data/entries.json is not valid JSON\n"]);
  });
  test("pack refuses a leaky draft", () => {
    const draftFile = join(tmp, "draft.json");
    writeFileSync(draftFile, JSON.stringify(withPlace("Behind the zebra sign")));
    assert.deepEqual(run("draft.mjs", "pack", draftFile), [1, "", "entry 2, part 1: place gives away entry 1\n"]);
    assert.deepEqual(readdirSync(copy).sort(), ["package.json", "site", "tools"]);
    assert.deepEqual(readdirSync(join(copy, "site")), ["lib"]);
  });
});
