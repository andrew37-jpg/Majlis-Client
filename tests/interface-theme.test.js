import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {interfaceTheme} from "../app/services/interface-theme.ts";
test("all buyer routes use the current theme",()=>{for(const path of ["/","/catalog","/orders","/orders/123","/chats","/profile","/manager","/result/paid","/missing"])assert.equal(interfaceTheme(path),"client",path)});
test("production loads one current theme without legacy styles",()=>{for(const file of ["../nuxt.config.ts"]){const s=fs.readFileSync(new URL(file,import.meta.url),"utf8");assert.match(s,/~\/styles\/client-ui\.css/);assert.doesNotMatch(s,/~\/styles\/(?:legacy-ui|app|reference)\.css/)}for(const name of ["legacy-ui.css","app.css","reference.css"])assert.equal(fs.existsSync(new URL("../app/styles/"+name,import.meta.url)),false)});
