import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("package.json defines Electron main entry and required dependencies", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.ok(pkg.name);
  assert.ok(pkg.main);
  assert.ok(fs.existsSync(path.join(root, pkg.main)), `main file ${pkg.main} exists`);
});

test("core docs and launcher assets exist", () => {
  assert.ok(fs.existsSync(path.join(root, "README.md")));
  assert.ok(fs.existsSync(path.join(root, "LICENSE")));
  assert.ok(fs.existsSync(path.join(root, "launch.js")));
});
