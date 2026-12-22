// Draws the avatars with VectorCraft, exports them to ui/avatars and lists them in
// ui/avatars.json, which the launcher reads: node avatars/build.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const cli = process.env.VECTORCRAFT_CLI ?? "C:/Program Files/VectorCraft/vectorcraft-cli.exe";
const script = readFileSync(path("avatars.js"), "utf8");
const colours = Object.fromEntries([...script.matchAll(/(\w+) = '(#\w{6})'/g)].map(([, name, value]) => [name, value]));
const calls = script.matchAll(/^(character|abstract)\('(\w+)', (\w+)/gm);
const avatars = [...calls].map(([, kind, id, colour]) => ({ id, kind, colour: colours[colour] }));

rmSync(path("../ui/avatars"), { recursive: true, force: true });
mkdirSync(path("../ui/avatars"));
const steps = [
  { command: "file.new", params: { width: 100, height: 100, name: "Avatars" } },
  { command: "script.run", params: { path: path("avatars.js") } },
  { command: "document.save", params: { path: path("avatars.vectorcraft") } },
  ...avatars.map(({ id }, artboard) => ({
    command: "document.export",
    params: { path: path(`../ui/avatars/${id}.svg`), artboard, includeArtboardFill: false },
  })),
];
writeFileSync(path("steps.json"), JSON.stringify(steps));
try {
  execFileSync(cli, ["run", "--commands", path("steps.json")], { stdio: ["ignore", "ignore", "inherit"] });
} finally {
  rmSync(path("steps.json"));
}
writeFileSync(path("../ui/avatars.json"), `[\n${avatars.map((a) => `  ${JSON.stringify(a)}`).join(",\n")}\n]\n`);
console.log(`${avatars.length} avatars`);
