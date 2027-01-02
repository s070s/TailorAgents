// Removes a folder that ordinary deletes choke on: unlinks junctions/symlinks inside it first (so the delete never
// follows them into real folders), retries, mirrors an empty folder over it for paths longer than 260 characters,
// and when files are locked, lists the processes whose command line mentions the folder (it never kills them).
// A --path that is itself a junction/symlink is unlinked only; its target is never touched.
// A --path that is a single file goes only inside the temp folder (a session's logs): elsewhere rm and Remove-Item,
// which ask first, are the way.
// Refuses a drive root, the home folder or any folder above it (the Users folder), the Windows, Program Files and
// ProgramData folders, the temp folder and this client's folder in it, the user's main folders (MAIN_FOLDER_NAMES, also
// below OneDrive, and the config dir; folders inside these may go), a folder holding the current directory, a main repo checkout (a folder with a .git
// directory, unless it lies inside the temp folder, where clones are throw-away; worktrees have a .git file and stay
// removable) and a .git folder itself, also when the path reaches it
// through a link, a short (8.3) name or a subst drive. Refuses a folder with a git repository (a main checkout or a
// bare one) anywhere in it too, before it unlinks anything, and names them; only --allow-repos lets those go, or a
// --path inside the temp folder, where sessions make throw-away clones.
// Usage: node remove-folder.mjs --path <folder> [--path <folder2>]... [--allow-repos]
// Exit 0 = every path is gone; 1 = something was refused or is still there (see the "refused"/"locked" lines).
import { spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readdirSync, realpathSync, rmdirSync, rmSync, unlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

const TEMP_NAME = "{{agents:temp-name}}";
const CONFIG_DIR_ENV = "{{agents:config-dir-env}}";
const CONFIG_DIR_DEFAULTS = "{{agents:config-dir-defaults}}".split("|");
// Directly below the home folder or a OneDrive folder, and never throw-away: the user's files, app data and keys.
const MAIN_FOLDER_NAMES = ["Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos", "AppData", "AppData/Local", "AppData/Roaming", ".ssh", ".gnupg"];
const ONEDRIVE_VARIABLES = ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"];

const USAGE = "usage: --path <folder> [--allow-repos]";
const paths = [];
let allowRepos = false;
for (let index = 2; index < process.argv.length; index++) {
  const value = process.argv[index + 1];
  if (process.argv[index] === "--allow-repos") allowRepos = true;
  else if (process.argv[index] === "--path" && value && !value.startsWith("--")) { paths.push(value); index++; }
  else { console.error(`unexpected argument ${process.argv[index]}; ${USAGE}`); process.exit(2); }
}
if (!paths.length) { console.error(USAGE); process.exit(2); }

const isInside = (child, parent) => { const rel = relative(parent, child); return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel)); };

function unlinkLink(path) {
  try { unlinkSync(path); return true; } catch { /* a junction may need rmdir */ }
  try { rmdirSync(path); return true; } catch { return false; }
}

const GIT_DIR_ENTRIES = ["HEAD", "objects", "refs"];
const isDotGit = (folder) => basename(folder).toLowerCase() === ".git";

// Reads the whole tree and changes nothing. Returns { links, repos, stuck }: the links in it (never followed), the git
// repositories (the checkout, or the git directory itself when it is a bare one) and what could not be read.
// The entry types come with the directory listing (one call per folder); lstat runs only for a link (a cloud
// placeholder is also reported as a link, but lstat says it is a real folder) or for an entry of unknown type.
function survey(folder, found = { links: [], repos: [], stuck: [] }, inGitDir = false) {
  let entries = [];
  try { entries = readdirSync(folder, { withFileTypes: true }); } catch (error) { if (error.code !== "ENOENT") found.stuck.push(folder); return found; }
  // Below a git directory nothing more is named: its modules folder holds one git directory per submodule.
  if (!inGitDir && (isDotGit(folder) || GIT_DIR_ENTRIES.every((name) => entries.some((entry) => entry.name === name)))) {
    found.repos.push(isDotGit(folder) ? dirname(folder) : folder);
    inGitDir = true;
  }
  for (const entry of entries) {
    if (entry.isFile()) continue;
    const path = join(folder, entry.name);
    let isLink = false; let isFolder = entry.isDirectory();
    if (entry.isSymbolicLink() || !isFolder) {
      let stats; try { stats = lstatSync(path); } catch (error) { if (error.code !== "ENOENT") found.stuck.push(path); continue; }
      isLink = stats.isSymbolicLink(); isFolder = stats.isDirectory();
    }
    if (isLink) found.links.push(path);
    else if (isFolder) survey(path, found, inGitDir);
  }
  return found;
}

// Strictly inside the temp folder, both by their real paths: %TEMP% is often a short (8.3) name, and a link in the
// temp folder can lead out of it.
function isInsideTemp(full) {
  try { const temp = realpathSync.native(tmpdir()); const real = realpathSync.native(full); return real !== temp && isInside(real, temp); } catch { return false; }
}

const MAX_NAMED_REPOS = 10;
function repoList(repos) {
  const more = repos.length - MAX_NAMED_REPOS;
  return `${repos.length} git ${repos.length === 1 ? "repository" : "repositories"}: ${repos.slice(0, MAX_NAMED_REPOS).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

function repoRefusal(full, repos) {
  if (!repos.length || allowRepos || isInsideTemp(full)) return null;
  const what = repos[0] === full ? "it is a git repository" : `it holds ${repoList(repos)}`;
  return `${what}; nothing deleted. Commits that were never pushed would be lost: rerun with --allow-repos only when every one of them is a throw-away clone of yours, or the user said so`;
}

// Only ENOENT and ENOTDIR say that nothing is there; after any other error (no access, a pending delete) it may be.
function lookUp(path) {
  try { return { stats: lstatSync(path) }; } catch (error) {
    return error.code === "ENOENT" || error.code === "ENOTDIR" ? { gone: true } : { error: error.code };
  }
}

function tryRemove(folder) {
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 }); } catch { /* reported below */ }
  return lookUp(folder).gone === true;
}

function mirrorEmpty(folder) {
  if (process.platform !== "win32") return;
  const empty = mkdtempSync(join(tmpdir(), "empty-"));
  spawnSync("robocopy", [empty, folder, "/MIR", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:1", "/W:1"]);
  rmSync(empty, { recursive: true, force: true });
}

function likelyHolders(folder) {
  if (process.platform !== "win32") return [];
  // Match both slash styles, case-insensitively: Chrome is often started with --user-data-dir=C:/Users/... .
  const back = folder.replace(/\//g, "\\").toLowerCase().replace(/['\u2018-\u201b]/g, "$&$&");
  const forward = back.replace(/\\/g, "/");
  // Skip this PowerShell query itself and its Node parent: their command lines contain the folder path too.
  const command = `Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.ProcessId -ne ${process.pid} -and $_.CommandLine -and ($_.CommandLine.ToLower().Contains('${back}') -or $_.CommandLine.ToLower().Contains('${forward}')) } | ForEach-Object { "$($_.ProcessId) $($_.Name)" }`;
  const result = spawnSync("pwsh", ["-NoProfile", "-Command", command], { encoding: "utf8" });
  return (result.stdout || "").split("\n").map((line) => line.trim()).filter(Boolean);
}

const realPath = (path) => { try { return realpathSync.native(path); } catch { return path; } };

// Is full this folder or one above it? Compared as text and by the real paths: a link further up, a short (8.3) name
// or a subst drive spells the same folder differently.
const isAtOrAbove = (full, folder) => isInside(resolve(folder), full) || isInside(realPath(resolve(folder)), realPath(full));

// The Windows system folders (the folder itself or one above it; a folder inside, such as an old program's, may go).
function systemFolderRefusal(full) {
  const protectedFolders = { "the Windows folder": process.env.SystemRoot, "the Program Files folder": process.env.ProgramFiles, "the Program Files (x86) folder": process.env["ProgramFiles(x86)"], "the ProgramData folder": process.env.ProgramData };
  for (const [label, folder] of Object.entries(protectedFolders)) if (folder && isAtOrAbove(full, folder)) return `${label} or a folder above it`;
  return null;
}

function fileRefusal(full) {
  if (!isInsideTemp(full)) return "a file outside the temp folder: ask the user";
  if (realPath(full).split(sep).some((part) => part.toLowerCase() === ".git")) return "a file in the .git folder of a repo";
  return null;
}

// The config dir of this client: the one its variable names and the default places.
function configFolders() {
  const defaults = CONFIG_DIR_DEFAULTS.map((place) => place
    .replace(/^~(?=\/|$)/, homedir()).replace(/^\$XDG_CONFIG_HOME(?=\/)/, () => process.env.XDG_CONFIG_HOME || "$"))
    .filter((place) => !place.startsWith("$"));
  return [process.env[CONFIG_DIR_ENV], ...defaults].filter(Boolean);
}

// The user's main folders (the folder itself or one above it; a folder inside may go).
function mainFolderRefusal(full) {
  const clouds = ONEDRIVE_VARIABLES.map((name) => process.env[name]).filter(Boolean);
  const named = [homedir(), ...clouds].flatMap((base) => MAIN_FOLDER_NAMES.map((name) => join(base, name)));
  const held = [...clouds, ...named, ...configFolders()].find((folder) => isAtOrAbove(full, folder));
  if (held) return `a folder that is never thrown away (${resolve(held)}) or one above it; name the folder inside it`;
  return isAtOrAbove(full, join(tmpdir(), TEMP_NAME)) ? "the temp folder, this client's folder in it or a folder above them; name your own folder inside" : null;
}

// Exported for the tests: a drive root is never tried with a real run.
export function refusal(full) {
  if (full === parse(full).root) return "a drive root";
  if (isAtOrAbove(full, homedir())) return "the home folder or a folder above it (the Users folder too)";
  const systemRefusal = systemFolderRefusal(full);
  if (systemRefusal) return systemRefusal;
  const mainRefusal = mainFolderRefusal(full);
  if (mainRefusal) return mainRefusal;
  if (isAtOrAbove(full, process.cwd())) return "it holds the current directory; cd out first";
  if (isDotGit(full) || isDotGit(realPath(full))) return "the .git folder of a repo";
  try { if (lstatSync(join(full, ".git")).isDirectory() && !isInsideTemp(full)) return "a main repo checkout (.git directory)"; } catch { /* no .git */ }
  return null;
}

function reportLocked(full) {
  const holders = likelyHolders(full);
  console.log(`locked    ${full}${holders.length ? ` — held by: ${holders.join(", ")}` : " — no process names it; retry after a restart"}`);
}

let failed = 0;
for (const folder of paths) {
  const full = resolve(folder);
  const { stats: top, gone, error } = lookUp(full);
  if (gone) { console.log(`gone      ${full}`); continue; }
  if (error) { console.log(`locked    ${full} (could not look it up: ${error})`); failed++; continue; }
  if (top.isSymbolicLink()) {
    if (unlinkLink(full)) console.log(`unlinked  ${full} (link only; target untouched)`);
    else { console.log(`locked    ${full} (could not unlink the link)`); failed++; }
    continue;
  }
  if (top.isFile()) {
    const why = refusal(full) ?? fileRefusal(full);
    if (why) { console.log(`refused   ${full} (${why})`); failed++; }
    else if (tryRemove(full)) console.log(`deleted   ${full}`);
    else { reportLocked(full); failed++; }
    continue;
  }
  let refused = refusal(full);
  const { links, repos, stuck } = refused ? {} : survey(full);
  refused ??= repoRefusal(full, repos);
  if (refused) { console.log(`refused   ${full} (${refused})`); failed++; continue; }
  // One entry that could not be read: no link is unlinked either.
  if (!stuck.length) stuck.push(...links.filter((link) => !unlinkLink(link)));
  // A link left in place would be followed by the delete and by robocopy /MIR (it purges the link's target; /XJ does not help).
  if (stuck.length) { console.log(`locked    ${full} (could not check or unlink: ${stuck.join(", ")}; nothing deleted, the link targets are untouched)`); failed++; continue; }
  const withRepos = repos.length ? `, with ${repoList(repos)}` : "";
  if (tryRemove(full)) { console.log(`deleted   ${full}${links.length ? ` (${links.length} link(s) unlinked first)` : ""}${withRepos}`); continue; }
  mirrorEmpty(full);
  if (tryRemove(full)) { console.log(`deleted   ${full} (after emptying long paths)${withRepos}`); continue; }
  reportLocked(full);
  failed++;
}
process.exitCode = failed ? 1 : 0; // no exit() here: a test that imports refusal() goes on after this line
