import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { scramble, unscramble } from "../../site/lib/scramble.js";
import { packDraft, unpackDraft, validateDraft } from "../../tools/draft.mjs";
import { fixtureDraft } from "../fixtures/draft.mjs";

const project = fileURLToPath(new URL("../..", import.meta.url));
const olderNode = new URL("../fixtures/older-node.mjs", import.meta.url).href;
const hidden = fixtureDraft.flatMap((e) => [e.title, ...e.names]);

let tmp;
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "unspoiled-")); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

const changed = (change) => {
  const draft = structuredClone(fixtureDraft);
  change(draft);
  return draft;
};

// Every problem must name the entry by number and quote nothing hidden.
const assertProblem = (change, id, existingIds = []) => {
  const problems = validateDraft(changed(change), existingIds);
  assert.ok(problems.length > 0, "expected a problem");
  for (const message of problems) {
    assert.ok(message.startsWith(`entry ${id}:`), message);
    for (const word of hidden) assert.ok(!message.includes(word), "a problem quotes hidden text");
  }
};
const assertValid = (change) => assert.deepEqual(validateDraft(changed(change), []), []);

describe("scrambling", () => {
  test("scramble round-trips accents and hides the text", () => {
    const s = scramble({ title: "Café Zebra" });
    assert.deepEqual(unscramble(s), { title: "Café Zebra" });
    assert.ok(!s.includes("Zebra"));
  });
  test("unscramble tolerates surrounding whitespace and line endings", () => {
    assert.deepEqual(unscramble(`  \r\n${scramble({ a: 1 })}\r\n`), { a: 1 });
  });
  test("unscramble rejects a web page", () => assert.throws(() => unscramble("<!doctype html>")));
  test("unscramble rejects anything that is not a scrambled object", () => {
    const base64 = (s) => Buffer.from(s).toString("base64");
    const bad = ["", "Not found", base64("plain words"), base64("[1]"), base64("null"), base64('"a"'), base64("7"),
      Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d]).toString("base64")];
    for (const text of bad) assert.throws(() => unscramble(text), { message: "Not scrambled text" });
  });
});

describe("rules", () => {
  test("the fixture is valid", () => assertValid(() => {}));
  test("size is one of the four", () => {
    for (const size of [undefined, null, "", "huge", "Just watch"]) assertProblem((d) => { d[0].size = size; }, 1);
    for (const size of ["watch", "moment", "job", "mission"]) assertValid((d) => { d[0].size = size; });
  });
  test("ids are unique", () => assertProblem((d) => { d[1].id = 1; }, 1));
  test("ids are whole numbers from 1", () => {
    assertProblem((d) => { d[0].id = 0; }, 0);
    assertProblem((d) => { d[0].id = 1.5; }, 1.5);
    assertProblem((d) => { d[0].id = "Zebra"; }, "?");
  });
  test("a published id may not disappear", () => assertProblem((d) => { d.pop(); }, 3, [1, 2, 3]));
  test("area, title, place and what are not empty", () => {
    assertProblem((d) => { d[0].area = ""; }, 1);
    assertProblem((d) => { d[0].title = "  "; }, 1);
    assertProblem((d) => { d[1].parts[1].place = ""; }, 2);
    assertProblem((d) => { d[1].parts[2].what = ""; }, 2);
  });
  test("there is at least one part", () => assertProblem((d) => { d[0].parts = []; }, 1));
  test("chapter is at least 1", () => {
    assertProblem((d) => { d[0].parts[0].chapter = 0; }, 1);
    assertProblem((d) => { d[0].parts[0].chapter = "1"; }, 1);
  });
  test("until is null or at least chapter", () => {
    assertProblem((d) => { d[1].parts[0].until = 1; }, 2);
    assertValid((d) => { d[1].parts[0].until = 2; });
  });
  test("spots must be whole numbers on the map", () => {
    const spots = (value) => (d) => { d[0].parts[0].spots = value; };
    assertProblem((d) => { delete d[0].parts[0].spots; }, 1);
    assertProblem(spots(null), 1);
    assertProblem(spots([{ x: 1, y: 1 }]), 1);
    assertProblem(spots([{ x: 1.5, y: 1, around: 0 }]), 1);
    assertProblem(spots([{ x: -1, y: 1, around: 0 }]), 1);
    assertProblem(spots([{ x: 1, y: 99999, around: 0 }]), 1);
    assertProblem(spots([{ x: 1, y: 1, around: 0, note: "Zebra" }]), 1);
    assertValid(spots([]));
    assertValid(spots([{ x: 0, y: 0, around: 0 }, { x: 5, y: 5, around: 40 }]));
  });

  test("mayOpenEarlier is required and true or false", () => {
    assertProblem((d) => { delete d[1].parts[0].mayOpenEarlier; }, 2);
    assertProblem((d) => { d[1].parts[0].mayOpenEarlier = "Zebra"; }, 2);
    assertProblem((d) => { d[1].parts[0].mayOpenEarlier = null; }, 2);
  });
  test("only a part that opens after chapter 1 may open earlier", () => {
    assertProblem((d) => { d[0].parts[0].mayOpenEarlier = true; }, 1);
    assertValid((d) => { d[1].parts[0].mayOpenEarlier = true; });
  });
  test("hours are required, and hours or null", () => {
    const hours = (value) => (d) => { d[0].parts[0].hours = value; };
    assertProblem((d) => { delete d[0].parts[0].hours; }, 1);
    assertProblem(hours("9pm"), 1);
    assertProblem(hours({ period: "Zebra", toFinish: false }), 1);
    assertValid(hours({ from: 1260, to: 240, toFinish: false }));
    assertValid(hours({ period: "night", toFinish: true }));
  });
  test("a clue is required, and text or null", () => {
    const clue = (value) => (d) => { d[0].parts[0].clue = value; };
    assertProblem((d) => { delete d[0].parts[0].clue; }, 1);
    assertProblem(clue(""), 1);
    assertProblem(clue(["Zebra"]), 1);
    assertValid(clue("The hats matched."));
  });
  test("who is one of the listed values", () => {
    assertProblem((d) => { d[0].parts[0].who = "Zebra"; }, 1);
    for (const who of ["either", "Jason", "Lucia", "both", null]) assertValid((d) => { d[0].parts[0].who = who; });
  });
  test("a part needs sources from two different sites", () => {
    assertProblem((d) => { d[0].parts[0].sources = ["https://a.example/1"]; }, 1);
    assertProblem((d) => { d[0].parts[0].sources = ["https://a.example/1", "https://www.A.example/2"]; }, 1);
  });
  test("an unconfirmed part needs no second source", () => {
    assertValid((d) => { d[0].parts[0].unconfirmed = true; d[0].parts[0].sources = []; });
  });
  test("an encounter needs picking by two different sites", () => {
    assertProblem((d) => { d[2].pickedBy = ["https://a.example/1"]; }, 3);
    assertProblem((d) => { d[2].pickedBy = ["https://a.example/1", "http://www.a.example/2"]; }, 3);
  });
  test("only web addresses count as sources", () => {
    assertProblem((d) => { d[0].parts[0].sources.push("Zebra guide"); }, 1);
  });
  test("fields have the right shape", () => {
    assertProblem((d) => { d[0].kind = "Zebra"; }, 1);
    assertProblem((d) => { d[0].names = "Zebra"; }, 1);
    assertProblem((d) => { d[0].parts[0].urgent = "yes"; }, 1);
    assertProblem((d) => { delete d[0].parts[0].unconfirmed; }, 1);
    assertProblem((d) => { d[0].parts[0].needs = "a rope"; }, 1);
    assertProblem((d) => { d[0].parts[0].time = 9; }, 1);
    assertProblem((d) => { d[0].parts[0].steps = ""; }, 1);
    assertProblem((d) => { d[0].parts[0] = null; }, 1);
  });
  test("a field that would be lost on unpacking is a problem", () => {
    assertProblem((d) => { d[0].note = "Zebra"; }, 1);
    assertProblem((d) => { d[0].parts[0].note = "Zebra"; }, 1);
  });
  test("a draft that is not a list of entries is a problem", () => {
    assert.ok(validateDraft({}, []).length > 0);
    assert.ok(validateDraft([null], []).length > 0);
  });
});

describe("packing", () => {
  const data = (name) => join(tmp, "site/data", name);

  test("pack then unpack returns the same draft", () => {
    packDraft(fixtureDraft, tmp);
    assert.deepEqual(unpackDraft(tmp), fixtureDraft);
  });
  test("disagreements and accents survive the round trip", () => {
    const draft = changed((d) => { d[0].parts[0].unconfirmed = true; d[0].parts[0].disagreement = "Café or tower"; });
    packDraft(draft, tmp);
    assert.deepEqual(unpackDraft(tmp), draft);
  });
  test("mayOpenEarlier is visible and survives the round trip", () => {
    const draft = changed((d) => { d[1].parts[0].mayOpenEarlier = true; });
    packDraft(draft, tmp);
    const visible = JSON.parse(readFileSync(data("entries.json"), "utf8"));
    assert.deepEqual(visible[1].parts.map((p) => p.mayOpenEarlier), [true, false, false]);
    assert.deepEqual(unpackDraft(tmp), draft);
  });
  test("entries packed without mayOpenEarlier unpack as false", () => {
    packDraft(fixtureDraft, tmp);
    const visible = JSON.parse(readFileSync(data("entries.json"), "utf8"));
    for (const { parts } of visible) for (const part of parts) delete part.mayOpenEarlier;
    writeFileSync(data("entries.json"), JSON.stringify(visible));
    assert.deepEqual(unpackDraft(tmp), fixtureDraft);
  });
  test("entries are written in number order", () => {
    packDraft([...fixtureDraft].reverse(), tmp);
    assert.deepEqual(unpackDraft(tmp), fixtureDraft);
  });
  test("spots are visible and survive the round trip", () => {
    packDraft(fixtureDraft, tmp);
    const visible = JSON.parse(readFileSync(data("entries.json"), "utf8"));
    assert.deepEqual(visible[2].parts[0].spots, [{ x: 700, y: 800, around: 60 }]);
    assert.deepEqual(unpackDraft(tmp).map((e) => e.parts.map((p) => p.spots)), fixtureDraft.map((e) => e.parts.map((p) => p.spots)));
  });

  test("entries packed without spots unpack with none", () => {
    packDraft(fixtureDraft, tmp);
    const visible = JSON.parse(readFileSync(data("entries.json"), "utf8"));
    for (const { parts } of visible) for (const part of parts) delete part.spots;
    writeFileSync(data("entries.json"), JSON.stringify(visible));
    assert.deepEqual(unpackDraft(tmp)[0].parts[0].spots, []);
  });

  test("entries.json holds visible fields only", () => {
    packDraft(fixtureDraft, tmp);
    const raw = readFileSync(data("entries.json"), "utf8");
    for (const w of ["Zebra", "Teapot", "Anchor", "swim", "http", "encounter"]) assert.ok(!raw.includes(w));
    assert.equal(JSON.parse(raw)[2].parts[0].stuck, true);
  });
  test("spoiler, stuck and research files hold their own text only", () => {
    packDraft(fixtureDraft, tmp);
    const read = (path) => unscramble(readFileSync(join(tmp, path), "utf8"));
    assert.deepEqual(read("site/data/h/3-s.txt"), { title: "Velvet Anchor", parts: ["Something soft drifts past."] });
    assert.deepEqual(read("site/data/h/3-k.txt"), { parts: ["Leave it, swim, wait."] });
    assert.deepEqual(Object.keys(read("research/3.txt")), ["kind", "names", "pickedBy", "parts"]);
    assert.deepEqual(readdirSync(data("h")).sort(), ["1-s.txt", "2-s.txt", "3-k.txt", "3-s.txt"]);
  });
  test("a clue gets a file of its own, and the list says only that there is one", () => {
    const draft = changed((d) => {
      d[1].parts[1].clue = "It was heavier than it looked.";
      d[1].parts[1].hours = { from: 1260, to: 240, toFinish: false };
    });
    packDraft(draft, tmp);
    const raw = readFileSync(data("entries.json"), "utf8");
    assert.ok(!raw.includes("heavier"));
    const parts = JSON.parse(raw)[1].parts;
    assert.deepEqual(parts.map((p) => p.clue), [false, true, false]);
    assert.deepEqual(parts.map((p) => p.hours), [null, { from: 1260, to: 240, toFinish: false }, null]);
    assert.deepEqual(unscramble(readFileSync(data("h/2-c.txt"), "utf8")), { parts: [null, "It was heavier than it looked.", null] });
    assert.deepEqual(unpackDraft(tmp), draft);
  });
  test("re-packing without clues removes the old clue file", () => {
    packDraft(changed((d) => { d[2].parts[0].clue = "Nobody waved."; }), tmp);
    assert.ok(existsSync(data("h/3-c.txt")));
    packDraft(fixtureDraft, tmp);
    assert.ok(!existsSync(data("h/3-c.txt")));
    assert.equal(unpackDraft(tmp)[2].parts[0].clue, null);
  });
  test("a list packed before hours and clues existed still unpacks", () => {
    packDraft(fixtureDraft, tmp);
    const list = JSON.parse(readFileSync(data("entries.json"), "utf8"));
    for (const { parts } of list) for (const part of parts) { delete part.hours; delete part.clue; }
    writeFileSync(data("entries.json"), JSON.stringify(list));
    assert.deepEqual(unpackDraft(tmp), fixtureDraft);
  });
  test("re-packing without steps removes the old stuck file", () => {
    packDraft(fixtureDraft, tmp);
    assert.ok(existsSync(data("h/3-k.txt")));
    packDraft(changed((d) => { d[2].parts[0].steps = null; }), tmp);
    assert.ok(!existsSync(data("h/3-k.txt")));
    assert.equal(unpackDraft(tmp)[2].parts[0].steps, null);
  });
  test("an invalid draft throws its problems and writes nothing", () => {
    assert.throws(
      () => packDraft(changed((d) => { d[2].title = ""; }), tmp),
      (error) => error.problems.length === 1 && error.problems[0].startsWith("entry 3:"),
    );
    assert.deepEqual(readdirSync(tmp), []);
  });
  test("packing cannot drop a published entry", () => {
    packDraft(fixtureDraft, tmp);
    assert.throws(() => packDraft(fixtureDraft.slice(0, 2), tmp), (error) => error.problems[0].startsWith("entry 3:"));
    assert.equal(unpackDraft(tmp).length, 3);
  });
});

// Saved ticks go by entry and part number.
describe("keeping saved ticks", () => {
  const refuses = (change, expected) => {
    packDraft(fixtureDraft, tmp);
    assert.throws(() => packDraft(changed(change), tmp), (error) => {
      assert.deepEqual(error.problems, expected);
      return true;
    });
    assert.deepEqual(unpackDraft(tmp), fixtureDraft);
  };
  const allows = (change, before = fixtureDraft) => {
    packDraft(before, tmp);
    const draft = structuredClone(before);
    change(draft);
    packDraft(draft, tmp);
    assert.deepEqual(unpackDraft(tmp), draft);
  };
  const extraPart = { ...fixtureDraft[1].parts[0], what: "Something new." };

  test("a listed entry cannot lose its last part", () => {
    refuses((d) => { d[1].parts.pop(); }, ["entry 2: had 3 parts and now has 2, which would move saved ticks"]);
  });
  test("a listed entry cannot lose its first part", () => {
    refuses((d) => { d[1].parts.shift(); }, [
      "entry 2: had 3 parts and now has 2, which would move saved ticks",
      "entry 2: part 1: has the text part 2 had, which would move saved ticks",
      "entry 2: part 2: has the text part 3 had, which would move saved ticks",
    ]);
  });
  test("parts cannot swap places", () => {
    refuses((d) => { d[1].parts.reverse(); }, [
      "entry 2: part 1: has the text part 3 had, which would move saved ticks",
      "entry 2: part 3: has the text part 1 had, which would move saved ticks",
    ]);
  });
  test("a part cannot be added before the end", () => {
    refuses((d) => { d[0].parts.unshift(extraPart); }, [
      "entry 1: part 2: has the text part 1 had, which would move saved ticks",
    ]);
  });
  test("a part can be added at the end", () => allows((d) => { d[1].parts.push(extraPart); }));
  test("a part can be reworded", () => {
    allows((d) => { Object.assign(d[1].parts[1], { place: "Bus station", what: "Carry a box.", steps: "Go early." }); });
  });
  test("a new entry can be added", () => allows((d) => { d.push({ ...structuredClone(d[0]), id: 4 }); }));
  test("parts that always shared a text can stay", () => {
    const before = changed((d) => { d[1].parts[2].what = d[1].parts[0].what; });
    allows((d) => { d[1].parts[1].what = "Carry a box."; }, before);
  });
});

// The command line works on the project it sits in, so run a copy of it.
describe("command line", () => {
  let copy, draftFile;
  beforeEach(() => {
    copy = join(tmp, "project");
    for (const file of ["package.json", "tools/draft.mjs", "tools/leaks.mjs", "tools/started.mjs", "site/lib/entries.js", "site/lib/hours.js", "site/lib/map.js", "site/lib/scramble.js"]) {
      mkdirSync(join(copy, file, ".."), { recursive: true });
      copyFileSync(join(project, file), join(copy, file));
    }
    draftFile = join(tmp, "draft.json");
  });
  const run = (...args) => spawnSync(process.execPath, [join(copy, "tools/draft.mjs"), ...args], { encoding: "utf8", cwd: copy });
  const save = (draft) => writeFileSync(draftFile, JSON.stringify(draft));

  test("pack and unpack report only a count", () => {
    save(fixtureDraft);
    const packed = run("pack", draftFile);
    assert.deepEqual([packed.status, packed.stdout, packed.stderr], [0, "Packed 3 entries\n", ""]);
    rmSync(draftFile);
    assert.equal(run("unpack", draftFile).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(draftFile, "utf8")), fixtureDraft);
  });
  test("problems are printed one per line and exit 1", () => {
    save(changed((d) => { d[0].area = ""; d[2].pickedBy = []; }));
    const result = run("pack", draftFile);
    assert.equal(result.status, 1);
    const lines = (result.stdout + result.stderr).trim().split("\n");
    assert.deepEqual(lines.map((line) => line.split(":")[0]), ["entry 1", "entry 3"]);
    assert.ok(!existsSync(join(copy, "site/data")));
  });
  test("a broken draft file is not quoted back", () => {
    writeFileSync(draftFile, '[{"title": Zebra}]');
    const result = run("pack", draftFile);
    assert.equal(result.status, 1);
    assert.ok(!(result.stdout + result.stderr).includes("Zebra"));
  });
  test("a draft inside the project is refused", () => {
    for (const action of ["pack", "unpack"]) {
      const result = run(action, "draft.json");
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Keep drafts outside the project/);
    }
    assert.ok(!existsSync(join(copy, "draft.json")));
  });
  test("unpack leaves a draft that is already there alone", () => {
    save(fixtureDraft);
    run("pack", draftFile);
    writeFileSync(draftFile, "Zebra, half edited");
    const result = run("unpack", draftFile);
    assert.deepEqual([result.status, result.stdout, result.stderr],
      [1, "", "That file already exists. Choose another name, or delete it first.\n"]);
    assert.equal(readFileSync(draftFile, "utf8"), "Zebra, half edited");
  });
  test("runs on a Node without import.meta.main", () => {
    save(fixtureDraft);
    const args = ["--import", olderNode, join(copy, "tools/draft.mjs"), "pack", draftFile];
    const result = spawnSync(process.execPath, args, { encoding: "utf8" });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "Packed 3 entries\n", ""]);
  });
  test("runs through a linked folder", () => {
    save(fixtureDraft);
    symlinkSync(copy, join(tmp, "link"), "junction");
    const result = spawnSync(process.execPath, [join(tmp, "link/tools/draft.mjs"), "pack", draftFile], { encoding: "utf8" });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "Packed 3 entries\n", ""]);
  });
  test("importing the module runs nothing", () => {
    const url = new URL("../../tools/draft.mjs", import.meta.url).href;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", `await import("${url}")`, "pack", "x"], { encoding: "utf8" });
    assert.equal(out, "");
  });
});
