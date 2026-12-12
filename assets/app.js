(function () {
  "use strict";

  var L = window.ByteBudgetLogic;

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    input: $("input"),
    file: $("file"),
    budget: $("budget"),
    indent: $("indent"),
    analyze: $("analyze"),
    exportBtn: $("export"),
    status: $("status"),
    summaryPanel: $("summaryPanel"),
    stats: $("stats"),
    budgetbar: $("budgetbar"),
    budgetfill: $("budgetfill"),
    budgetnote: $("budgetnote"),
    treemapPanel: $("treemapPanel"),
    treemap: $("treemap"),
    leavesPanel: $("leavesPanel"),
    leavesBody: document.querySelector("#leaves tbody"),
    dropPanel: $("dropPanel"),
    dropnote: $("dropnote"),
    droplist: $("droplist"),
    gzipPanel: $("gzipPanel"),
    gzipnote: $("gzipnote")
  };

  var state = { leaves: [], total: 0, csv: "", parsed: null, indent: 2 };

  function setStatus(msg, kind) {
    els.status.textContent = msg || "";
    els.status.className = "status" + (kind ? " " + kind : "");
  }

  function fmt(n) {
    return n.toLocaleString("en-US");
  }

  function readIndent() {
    var v = parseInt(els.indent.value, 10);
    return isNaN(v) ? 2 : v;
  }

  function readBudget() {
    var v = parseInt(els.budget.value, 10);
    return isNaN(v) || v < 0 ? 0 : v;
  }

  function clearResults() {
    els.summaryPanel.hidden = true;
    els.treemapPanel.hidden = true;
    els.leavesPanel.hidden = true;
    els.dropPanel.hidden = true;
    els.gzipPanel.hidden = true;
    els.exportBtn.disabled = true;
    state.leaves = [];
    state.total = 0;
    state.csv = "";
    state.parsed = null;
  }

  function analyze() {
    var raw = els.input.value;
    if (!raw.trim()) {
      clearResults();
      setStatus("Paste JSON or load a file to begin.", "err");
      return;
    }
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      clearResults();
      setStatus("Invalid JSON: " + e.message, "err");
      return;
    }

    var indent = readIndent();
    var budget = readBudget();
    state.parsed = parsed;
    state.indent = indent;

    var pretty = L.serialize(parsed, indent);
    els.input.value = pretty;

    var total = L.byteSize(parsed, indent);
    state.total = total;

    var leaves = L.rankByBytes(L.withPercentages(L.collectLeaves(parsed, indent), total), "bytes");
    state.leaves = leaves;
    state.csv = L.toCsv(leaves);

    renderSummary(total, budget, leaves.length);
    renderTreemap(parsed, indent, total);
    renderLeaves(leaves);
    renderDrops(parsed, budget, indent);
    renderGzip(pretty);

    els.exportBtn.disabled = false;
    setStatus("Analyzed " + fmt(total) + " bytes across " + fmt(leaves.length) + " leaf paths.", "ok");
  }

  function renderSummary(total, budget, leafCount) {
    els.summaryPanel.hidden = false;
    var over = total - budget;
    var pct = budget > 0 ? Math.min(100, (total / budget) * 100) : (total > 0 ? 100 : 0);
    els.stats.innerHTML = "";
    addStat("Total bytes", fmt(total), "");
    addStat("Budget", fmt(budget), "");
    addStat(over > 0 ? "Over budget" : "Headroom", fmt(Math.abs(over)), over > 0 ? "over" : "under");
    addStat("Leaf paths", fmt(leafCount), "");

    els.budgetfill.style.width = pct + "%";
    els.budgetfill.className = "fill" + (over > 0 ? " over" : "");
    els.budgetnote.textContent = over > 0
      ? "Payload is " + fmt(over) + " bytes over the budget."
      : "Payload fits with " + fmt(-over) + " bytes to spare.";
  }

  function addStat(k, v, cls) {
    var d = document.createElement("div");
    d.className = "stat";
    var kk = document.createElement("div");
    kk.className = "k";
    kk.textContent = k;
    var vv = document.createElement("div");
    vv.className = "v" + (cls ? " " + cls : "");
    vv.textContent = v;
    d.appendChild(kk);
    d.appendChild(vv);
    els.stats.appendChild(d);
  }

  function renderTreemap(parsed, indent, total) {
    els.treemapPanel.hidden = false;
    els.treemap.innerHTML = "";
    var sizes = L.rankByBytes(L.withPercentages(L.topLevelSizes(parsed, indent), total), "bytes");
    var max = sizes.length ? sizes[0].bytes : 1;
    for (var i = 0; i < sizes.length; i++) {
      var it = sizes[i];
      var row = document.createElement("div");
      row.className = "tm-row";

      var label = document.createElement("div");
      label.className = "tm-label";
      label.textContent = it.key;
      label.title = it.key;

      var track = document.createElement("div");
      track.className = "tm-track";
      var bar = document.createElement("div");
      bar.className = "tm-bar";
      bar.style.width = (max > 0 ? (it.bytes / max) * 100 : 0) + "%";
      track.appendChild(bar);

      var val = document.createElement("div");
      val.className = "tm-val";
      val.textContent = fmt(it.bytes) + " B · " + it.percent.toFixed(1) + "%";

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(val);
      els.treemap.appendChild(row);
    }
  }

  function renderLeaves(leaves) {
    els.leavesPanel.hidden = false;
    els.leavesBody.innerHTML = "";
    var frag = document.createDocumentFragment();
    for (var i = 0; i < leaves.length; i++) {
      var it = leaves[i];
      var tr = document.createElement("tr");
      var tdN = document.createElement("td");
      tdN.className = "num";
      tdN.textContent = String(i + 1);
      var tdP = document.createElement("td");
      tdP.className = "path";
      tdP.textContent = it.path;
      var tdB = document.createElement("td");
      tdB.className = "num";
      tdB.textContent = fmt(it.bytes);
      var tdPct = document.createElement("td");
      tdPct.className = "num";
      tdPct.textContent = it.percent.toFixed(2) + "%";
      tr.appendChild(tdN);
      tr.appendChild(tdP);
      tr.appendChild(tdB);
      tr.appendChild(tdPct);
      frag.appendChild(tr);
    }
    els.leavesBody.appendChild(frag);
  }

  function renderDrops(parsed, budget, indent) {
    els.dropPanel.hidden = false;
    els.droplist.innerHTML = "";
    var res = L.suggestDrops(parsed, budget, indent);
    if (res.fits) {
      els.dropnote.textContent = "Already within budget. No keys need to be dropped.";
      return;
    }
    if (res.note) {
      els.dropnote.textContent = res.note;
      return;
    }
    els.dropnote.textContent = "Drop these " + res.drops.length + " top-level key(s) to fit the budget (greedy largest-first).";
    for (var i = 0; i < res.drops.length; i++) {
      var d = res.drops[i];
      var li = document.createElement("li");
      var k = document.createElement("span");
      k.className = "k";
      k.textContent = d.key;
      var v = document.createElement("span");
      v.className = "v";
      v.textContent = "-" + fmt(d.bytes) + " B";
      li.appendChild(k);
      li.appendChild(v);
      els.droplist.appendChild(li);
    }
  }

  function renderGzip(pretty) {
    els.gzipPanel.hidden = false;
    if (typeof CompressionStream === "undefined") {
      els.gzipnote.textContent = "Gzip estimate unavailable: this browser does not expose CompressionStream. Byte sizes above are uncompressed UTF-8.";
      return;
    }
    els.gzipnote.textContent = "Estimating gzip size…";
    var bytes = new TextEncoder().encode(pretty);
    var cs = new CompressionStream("gzip");
    var writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    var reader = cs.readable.getReader();
    var total = 0;
    function pump() {
      reader.read().then(function (r) {
        if (r.done) {
          var ratio = bytes.length > 0 ? (total / bytes.length) * 100 : 0;
          els.gzipnote.textContent = "Gzip estimate: " + fmt(total) + " bytes (" + ratio.toFixed(1) + "% of uncompressed). Actual server gzip may differ slightly.";
          return;
        }
        total += r.value.length;
        pump();
      }).catch(function () {
        els.gzipnote.textContent = "Gzip estimate failed in this browser. Uncompressed byte sizes above are still accurate.";
      });
    }
    pump();
  }

  function downloadCsv() {
    if (!state.csv) return;
    var blob = new Blob([state.csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "json-byte-budget.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  els.analyze.addEventListener("click", analyze);
  els.exportBtn.addEventListener("click", downloadCsv);
  els.file.addEventListener("change", function () {
    var f = els.file.files && els.file.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      els.input.value = String(reader.result || "");
      analyze();
    };
    reader.onerror = function () {
      setStatus("Could not read file.", "err");
    };
    reader.readAsText(f);
  });

  // Drag & drop onto the textarea.
  els.input.addEventListener("dragover", function (e) {
    e.preventDefault();
    els.input.classList.add("dragging");
  });
  els.input.addEventListener("dragleave", function () {
    els.input.classList.remove("dragging");
  });
  els.input.addEventListener("drop", function (e) {
    e.preventDefault();
    els.input.classList.remove("dragging");
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      els.input.value = String(reader.result || "");
      analyze();
    };
    reader.readAsText(f);
  });

  setStatus("Paste JSON or load a file to begin.");
})();
