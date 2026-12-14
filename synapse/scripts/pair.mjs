import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { generate, parseLog } from "../src/export.js";
import { builds, windStation } from "../src/experiment.js";

const [action = "prepare", sendFile, pulseFile] = process.argv.slice(2);
const modes = ["send", "pulse"];
const root = "pair-qnx";
const runtime = fs.readFileSync("src/runtime.h", "utf8");
function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(cmd + " failed");
}
function collect(files) {
  // Validate both recordings before saving either one.
  const pair = modes.map((mode, i) => {
    const csv = fs.readFileSync(files[i], "utf8").replaceAll("\r\n", "\n");
    const graph = windStation(mode);
    const { rows } = parseLog(graph, csv);
    for (const edge of graph.edges) {
      if (!rows[edge.target][edge.mode === "send" ? "sends" : "pulses"])
        throw Error("No recorded traffic for " + mode + " " + edge.id);
    }
    console.log(mode, builds[mode]);
    console.table(rows);
    const out = "measurements/qemu-x86_64-5ms-" + mode + ".csv";
    if (fs.existsSync(out) && fs.readFileSync(out, "utf8") !== csv)
      throw Error("Archive the previous recording first: " + out);
    return { csv, out };
  });
  for (const { csv, out } of pair)
    if (!fs.existsSync(out)) fs.writeFileSync(out, csv, { flag: "wx" });
  console.log("Pair saved. Run npm run build to include both traces in Scope.");
}
if (action === "collect") {
  if (!sendFile || !pulseFile)
    throw Error("Provide the send CSV followed by the pulse CSV.");
  collect([sendFile, pulseFile]);
} else if (["prepare", "build", "ssh"].includes(action)) {
  const files = [];
  for (const mode of modes) {
    const dir = path.join(root, mode);
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, data] of Object.entries(
      generate(windStation(mode), runtime),
    ))
      fs.writeFileSync(path.join(dir, name), data);
    console.log(mode, builds[mode], dir);
    if (action === "build") {
      run("make", ["clean"], dir);
      run("make", ["VARIANT=gcc_ntox86_64"], dir);
    }
    if (action === "ssh") {
      if (fs.existsSync(path.join(dir, "results.csv")))
        throw Error("Move the previous results.csv before running again.");
      run("bash", ["scripts/verify-guest.sh", dir], ".");
      files.push(path.join(dir, "results.csv"));
    }
  }
  fs.copyFileSync("scripts/run-pair.sh", path.join(root, "run-pair.sh"));
  if (action === "ssh") collect(files);
} else throw Error("Choose prepare, build, ssh or collect.");
