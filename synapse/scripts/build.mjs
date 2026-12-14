import { build } from "esbuild";
import fs from "node:fs";
const { outputFiles } = await build({
  entryPoints: ["src/app.jsx"],
  bundle: true,
  minify: true,
  write: false,
  outdir: "dist",
  loader: { ".h": "text" },
  define: { "process.env.NODE_ENV": '"production"' },
});
const get = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync(
  "dist/Synapse.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synapse · QNX 8.0 Studio</title><style>${get(".css")}</style><body style="margin:0"><div id="app"></div><script>${get(".js").replaceAll(/<\/script/gi, "<\\/script")}</script></body></html>`,
);
const notices = ['LICENSE','THIRD_PARTY.txt'].map(name=>fs.readFileSync(name,'utf8')).join('\n')
fs.appendFileSync('dist/Synapse.html', '\n<!--\n'+notices.replaceAll('--','- -')+'\n-->\n')
