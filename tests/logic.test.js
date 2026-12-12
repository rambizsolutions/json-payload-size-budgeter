"use strict";

var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}
function eq(a, b, msg) {
  assert.strictEqual(a, b, msg);
  checks++;
}

// utf8Bytes
ok(L.utf8Bytes("abc") === 3, "ascii bytes");
ok(L.utf8Bytes("é") === 2, "2-byte utf8");
ok(L.utf8Bytes("€") === 3, "3-byte utf8");
ok(L.utf8Bytes("😀") === 4, "4-byte utf8 surrogate pair");

// byteSize
ok(L.byteSize({ a: 1 }, 0) === 7, "compact object bytes");
ok(L.byteSize("hi", 0) === 4, "string leaf bytes include quotes");
ok(L.byteSize(null, 0) === 4, "null bytes");

// collectLeaves
var leaves = L.collectLeaves({ a: 1, b: { c: "x" }, d: [true, null] }, 0);
var paths = leaves.map(function (l) { return l.path; }).sort();
assert.deepStrictEqual(paths, ["a", "b.c", "d[0]", "d[1]"].sort());
checks++;
var aLeaf = leaves.filter(function (l) { return l.path === "a"; })[0];
eq(aLeaf.bytes, 1, "leaf a bytes");

// empty containers are leaves
var emptyLeaves = L.collectLeaves({ e: {}, f: [] }, 0);
eq(emptyLeaves.length, 2, "empty containers counted as leaves");

// topLevelSizes
var tops = L.topLevelSizes({ a: 1, b: "hello" }, 0);
var byKey = {};
tops.forEach(function (t) { byKey[t.key] = t.bytes; });
eq(byKey.a, 7, "top-level a wrapper bytes");
eq(byKey.b, 13, "top-level b wrapper bytes");

// rankByBytes
var ranked = L.rankByBytes([{ path: "x", bytes: 5 }, { path: "y", bytes: 20 }, { path: "z", bytes: 5 }], "bytes");
eq(ranked[0].path, "y", "largest first");
eq(ranked[1].path, "x", "tie broken by path");

// withPercentages
var withPct = L.withPercentages([{ path: "a", bytes: 25 }, { path: "b", bytes: 75 }], 100);
eq(withPct[0].percent, 25, "percent a");
eq(withPct[1].percent, 75, "percent b");

// suggestDrops: fits already
var fits = L.suggestDrops({ a: 1 }, 1000, 0);
ok(fits.fits === true, "fits when under budget");
eq(fits.drops.length, 0, "no drops when fits");

// suggestDrops: must drop largest
var payload = { small: 1, big: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" };
var total = L.byteSize(payload, 0);
var res = L.suggestDrops(payload, total - 10, 0);
ok(res.fits === true, "drops make it fit");
eq(res.drops.length, 1, "one drop needed");
eq(res.drops[0].key, "big", "largest key dropped first");

// suggestDrops: non-object root
var nonObj = L.suggestDrops([1, 2, 3], 1, 0);
ok(nonObj.fits === false, "array root cannot fit tiny budget");
ok(typeof nonObj.note === "string", "note for non-object root");

// toCsv
var csv = L.toCsv([{ path: "a.b", bytes: 10, percent: 12.3456 }, { path: 'we"ird', bytes: 2, percent: 1 }]);
var lines = csv.split("\n");
eq(lines[0], "path,bytes,percent", "csv header");
eq(lines[1], "a.b,10,12.35", "csv row rounded");
eq(lines[2], '"we""ird",2,1.00', "csv escaping");

// serialize
var s = L.serialize({ a: 1 }, 2);
eq(s, '{\n  "a": 1\n}', "pretty serialize");

console.log("ok - " + checks + " checks passed");
