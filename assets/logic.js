(function (root) {
  "use strict";

  // ---- byte helpers -------------------------------------------------------

  function utf8Bytes(str) {
    // Count UTF-8 bytes without depending on TextEncoder (works in old node too).
    var bytes = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff) {
        // surrogate pair -> 4 bytes, skip the low surrogate
        bytes += 4;
        i++;
      } else bytes += 3;
    }
    return bytes;
  }

  function serialize(value, indent) {
    var ind = indent === 0 ? 0 : (indent || 2);
    return JSON.stringify(value, null, ind);
  }

  function byteSize(value, indent) {
    return utf8Bytes(serialize(value, indent));
  }

  // ---- path walking -------------------------------------------------------

  function isLeaf(value) {
    return value === null || typeof value !== "object";
  }

  function joinPath(base, key) {
    if (base === "") return String(key);
    return base + "." + key;
  }

  function joinIndex(base, idx) {
    return base + "[" + idx + "]";
  }

  // Collect every leaf path with its serialized byte size.
  // A leaf's size is the bytes of JSON.stringify(leafValue) (no indent).
  function collectLeaves(value, indent) {
    var out = [];
    var ind = indent === 0 ? 0 : (indent || 2);

    function walk(node, path) {
      if (isLeaf(node)) {
        out.push({ path: path === "" ? "$" : path, bytes: byteSize(node, ind) });
        return;
      }
      if (Array.isArray(node)) {
        if (node.length === 0) {
          out.push({ path: path === "" ? "$" : path, bytes: byteSize(node, ind) });
          return;
        }
        for (var i = 0; i < node.length; i++) {
          walk(node[i], joinIndex(path, i));
        }
        return;
      }
      var keys = Object.keys(node);
      if (keys.length === 0) {
        out.push({ path: path === "" ? "$" : path, bytes: byteSize(node, ind) });
        return;
      }
      for (var k = 0; k < keys.length; k++) {
        walk(node[keys[k]], joinPath(path, keys[k]));
      }
    }

    walk(value, "");
    return out;
  }

  // Byte size of each top-level key (serialized as a single-key object so the
  // key name and its value are both counted).
  function topLevelSizes(value, indent) {
    var ind = indent === 0 ? 0 : (indent || 2);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return [{ key: "$", bytes: byteSize(value, ind) }];
    }
    var keys = Object.keys(value);
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var wrapper = {};
      wrapper[k] = value[k];
      out.push({ key: k, bytes: byteSize(wrapper, ind) });
    }
    return out;
  }

  function rankByBytes(items, keyField) {
    var kf = keyField || "bytes";
    var copy = items.slice();
    copy.sort(function (a, b) {
      if (b[kf] !== a[kf]) return b[kf] - a[kf];
      return String(a.path || a.key).localeCompare(String(b.path || b.key));
    });
    return copy;
  }

  function withPercentages(items, total) {
    var t = total > 0 ? total : 1;
    return items.map(function (it) {
      var copy = {};
      for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) copy[k] = it[k];
      copy.percent = (it.bytes / t) * 100;
      return copy;
    });
  }

  // ---- budget / drop suggestion ------------------------------------------

  // Greedy: drop the largest top-level keys first until the remaining
  // serialized size fits the budget. Returns the minimal-by-greedy set.
  function suggestDrops(value, budget, indent) {
    var ind = indent === 0 ? 0 : (indent || 2);
    var total = byteSize(value, ind);
    if (total <= budget) {
      return { total: total, budget: budget, over: 0, drops: [], fits: true };
    }
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { total: total, budget: budget, over: total - budget, drops: [], fits: false, note: "Root is not an object; cannot drop keys." };
    }
    var sizes = topLevelSizes(value, ind);
    sizes.sort(function (a, b) { return b.bytes - a.bytes; });

    var drops = [];
    var remaining = total;
    for (var i = 0; i < sizes.length; i++) {
      if (remaining <= budget) break;
      drops.push(sizes[i]);
      // Removing a key also removes its comma; approximate by subtracting the
      // single-key wrapper size, then recompute exactly below.
      remaining -= sizes[i].bytes;
    }

    // Recompute exact remaining size after dropping the chosen keys.
    var dropKeys = {};
    for (var d = 0; d < drops.length; d++) dropKeys[drops[d].key] = true;
    var trimmed = {};
    var allKeys = Object.keys(value);
    for (var a = 0; a < allKeys.length; a++) {
      if (!dropKeys[allKeys[a]]) trimmed[allKeys[a]] = value[allKeys[a]];
    }
    var exactRemaining = byteSize(trimmed, ind);

    return {
      total: total,
      budget: budget,
      over: total - budget,
      drops: drops,
      remaining: exactRemaining,
      fits: exactRemaining <= budget
    };
  }

  // ---- CSV ---------------------------------------------------------------

  function csvEscape(field) {
    var s = String(field);
    if (/[",\n\r]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function toCsv(rows) {
    var lines = ["path,bytes,percent"];
    for (var i = 0; i < rows.length; i++) {
      lines.push([
        csvEscape(rows[i].path),
        rows[i].bytes,
        (Math.round(rows[i].percent * 100) / 100).toFixed(2)
      ].join(","));
    }
    return lines.join("\n");
  }

  // ---- public API --------------------------------------------------------

  var api = {
    utf8Bytes: utf8Bytes,
    serialize: serialize,
    byteSize: byteSize,
    collectLeaves: collectLeaves,
    topLevelSizes: topLevelSizes,
    rankByBytes: rankByBytes,
    withPercentages: withPercentages,
    suggestDrops: suggestDrops,
    toCsv: toCsv
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.ByteBudgetLogic = api;
})(typeof window !== "undefined" ? window : this);
