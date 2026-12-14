import fs from "node:fs";
import { example } from "../src/model.js";
import { generate } from "../src/export.js";
const dir = "example-qnx";
fs.mkdirSync(dir, { recursive: true });
for (const [file, data] of Object.entries(
  generate(example(true), fs.readFileSync("src/runtime.h", "utf8")),
))
  fs.writeFileSync(dir + "/" + file, data);
