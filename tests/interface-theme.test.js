import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {interfaceTheme} from "../app/services/interface-theme.ts";
test("all buyer routes use the current theme",()=>{for(const path of ["/","/catalog","/orders","/orders/123","/chats","/profile","/manager","/result/paid","/missing"])assert.equal(interfaceTheme(path),"client",path)});
test("production loads the current theme and no legacy styles", () => {
  const config = fs.readFileSync(new URL("../nuxt.config.ts", import.meta.url), "utf8");
  assert.match(config, /~\/styles\/client-ui\.scss/);
  for (const name of ["legacy-ui", "app", "reference"]) {
    for (const ext of ["css", "scss"]) {
      const source = name + "." + ext;
      assert.ok(!config.includes("~/styles/" + source));
      assert.equal(fs.existsSync(new URL("../app/styles/" + source, import.meta.url)), false);
    }
  }
});
