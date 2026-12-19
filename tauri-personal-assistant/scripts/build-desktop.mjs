import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.platform !== "win32" || !process.env.LOCALAPPDATA) {
  throw new Error("The local desktop deployment requires Windows and LOCALAPPDATA.");
}
if (!process.env.npm_execpath) throw new Error("Run this with npm run build:desktop.");

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || `${command} failed (${result.status}).`);
  return result.stdout;
}

async function hash(file) {
  return createHash("sha256").update(await fs.readFile(file)).digest("hex");
}

run(process.execPath, [process.env.npm_execpath, "run", "build"]);
const metadata = JSON.parse(run("cargo", [
  "metadata", "--offline", "--no-deps", "--format-version", "1",
  "--manifest-path", "src-tauri/Cargo.toml",
], true));
run("cargo", [
  "build", "--offline", "--release", "--features", "tauri/custom-protocol",
  "--manifest-path", "src-tauri/Cargo.toml",
]);

const source = path.join(metadata.target_directory, "release", "personal-assistant.exe");
const directory = path.join(process.env.LOCALAPPDATA, "Programs", "PersonalAssistant");
const destination = path.join(directory, "personal-assistant.exe");
await fs.mkdir(directory, { recursive: true });
const sourceHash = await hash(source);
const existingHash = await hash(destination).catch((error) => {
  if (error.code === "ENOENT") return null;
  throw error;
});
if (sourceHash !== existingHash) {
  const staged = path.join(directory, `personal-assistant-${process.pid}.tmp`);
  let stagedCreated = false;
  try {
    // Create a fresh file in the normal per-user installation directory.
    await fs.copyFile(source, staged, constants.COPYFILE_EXCL);
    stagedCreated = true;
    if (await hash(staged) !== sourceHash) throw new Error("Deployment hash mismatch.");
    await fs.rename(staged, destination);
  } catch (error) {
    if (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES") {
      throw new Error("Could not replace the installed app. Close Personal Assistant and retry.", { cause: error });
    }
    throw error;
  } finally {
    if (stagedCreated) await fs.rm(staged, { force: true });
  }
}
console.log(`Local desktop app: ${destination}`);
