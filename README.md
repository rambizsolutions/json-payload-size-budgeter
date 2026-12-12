# JSON Byte Budget Treemap

Paste or drop a JSON payload. The tool pretty-prints it, computes the serialized
UTF-8 byte size of every leaf path and every top-level key, ranks them, and shows
a treemap-style bar breakdown of where the bytes go. You set a byte budget; it
flags which top-level keys must shrink to fit and suggests the smallest set of
keys to drop (greedy largest-first). It exports a CSV of path/size/percentage and
estimates gzip size via the browser's `CompressionStream` when available.

## What it does

- Parses and pretty-prints JSON (2 spaces, 4 spaces, or compact).
- Counts UTF-8 bytes of the serialized form (not JS string length).
- Ranks every leaf path by byte size, with percentages.
- Ranks top-level keys by byte size and draws a proportional bar treemap.
- Compares total bytes against a byte budget you set.
- Suggests the smallest set of top-level keys to drop to fit the budget
  (greedy largest-first, then recomputes the exact remaining size).
- Exports `path,bytes,percent` as CSV.
- Estimates gzip size with `CompressionStream`; shows a clear note when the
  browser does not support it.

## How to run

Open `index.html` directly from the file system in a modern browser. No server,
no build step, no network access required.

## How to test

```
node tests/logic.test.js
```

Expected output:

```
ok - 33 checks passed
```

The test file uses only Node's built-in `assert` and requires
`../assets/logic.js`. It exits non-zero on failure.

## Limits

- Byte sizes are of the serialized JSON in this tool's formatting, not of your
  original source file (whitespace and key order may differ).
- The drop suggestion is greedy, not an exhaustive optimum. It only drops
  top-level keys; it does not trim nested paths.
- Gzip estimate depends on `CompressionStream`; where it is missing, only
  uncompressed sizes are shown.
- Very large payloads (tens of MB) may be slow because every leaf is walked and
  serialized individually.
- No schema validation, no diffing, no editing of values.
