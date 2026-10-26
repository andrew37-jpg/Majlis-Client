import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import postcss from "postcss";
import { interfaceTheme } from "../app/services/interface-theme.js";

test("updated routes own the client theme; unrelated sections keep compatibility theme", () => {
  for (const path of [
    "/",
    "/profile",
    "/profile/",
    "/chats",
    "/chats/",
    "/orders/123",
    "/orders/123/",
    "/result/paid",
  ])
    assert.equal(interfaceTheme(path), "client", path);
  for (const path of [
    "/catalog",
    "/manager",
    "/orders",
    "/orders/123/other",
    "/profile-extra",
    "/missing",
  ])
    assert.equal(interfaceTheme(path), "legacy", path);
});

test("all theme selectors are gated, including media rules and teleported sheets", () => {
  for (const theme of ["client", "legacy"]) {
    const root = postcss.parse(
      fs.readFileSync(
        new URL(`../app/styles/${theme}-ui.css`, import.meta.url),
        "utf8",
      ),
    );
    let sheet = false;
    root.walkRules((rule) => {
      if (rule.parent.type === "atrule" && /keyframes$/.test(rule.parent.name))
        return;
      for (const selector of rule.selectors)
        assert.ok(selector.includes(`[data-majlis-ui="${theme}"]`), selector);
      if (rule.selector.includes(".sheet-overlay")) sheet = true;
    });
    assert.ok(sheet);
    root.walkAtRules("import", () =>
      assert.fail("Theme must not import old styles"),
    );
    root.walkAtRules("keyframes", (rule) =>
      assert.ok(rule.params.startsWith(`majlis-${theme}-`)),
    );
  }
});

test("Nuxt and browser harness no longer load global legacy inputs", () => {
  for (const file of ["../nuxt.config.js", "../tests/browser/main.js"]) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /~\/styles\/(?:app|reference)\.css/);
    assert.match(source, /~\/styles\/client-ui\.css/);
    assert.match(source, /~\/styles\/legacy-ui\.css/);
  }
});

test("compatibility theme preserves previous declarations, order and media conditions", () => {
  const original = ["app", "reference"]
    .map((name) =>
      fs.readFileSync(
        new URL(`../app/styles/${name}.css`, import.meta.url),
        "utf8",
      ),
    )
    .join("\n");
  const compatibility = fs.readFileSync(
    new URL("../app/styles/legacy-ui.css", import.meta.url),
    "utf8",
  );
  const normalize = (value) =>
    value
      .replace(/\s+/g, " ")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")")
      .trim();
  function tree(node) {
    if (node.type === "comment") return null;
    if (node.type === "decl")
      return {
        type: node.type,
        prop: node.prop,
        value: normalize(node.value.replaceAll("majlis-legacy-", "")),
        important: !!node.important,
      };
    const children = node.nodes?.map(tree).filter(Boolean);
    if (node.type === "rule")
      return {
        type: node.type,
        selector: normalize(
          node.selector
            .replace(/:where\(html\[data-majlis-ui="legacy"\]\)\s*/g, "")
            .replaceAll(':where([data-majlis-ui="legacy"])', ""),
        ).replace(/\s*,\s*/g, ","),
        children,
      };
    if (node.type === "atrule")
      return {
        type: node.type,
        name: node.name,
        params: normalize(node.params.replaceAll("majlis-legacy-", "")),
        children,
      };
    return { type: node.type, children };
  }
  assert.deepEqual(
    tree(postcss.parse(compatibility)),
    tree(postcss.parse(original)),
  );
});
