// Tests for core/scripts/tasks.mjs (single-project task tracking in .agents/project/). Run:
// node --test "tests/core/tasks.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { migrateTask } from "../../core/scripts/tasks.mjs";
import { SCRATCH_BASE } from "../support/rendered-clients.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TOOL = path.join(REPO, "core", "scripts", "tasks.mjs");
const TEMPLATE_JSONC = path.join(REPO, "core", "project", "task-template.jsonc");
const TEMP_BASE = SCRATCH_BASE;
const COMMAND_TIMEOUT_MS = 60000;
const IGNORE_PATTERN = ".agents/project/";

function withTempDir(body) {
  fs.mkdirSync(TEMP_BASE, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TEMP_BASE, "test-"));
  try {
    body(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function run(cwd, ...args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], {
    cwd,
    encoding: "utf8",
    timeout: COMMAND_TIMEOUT_MS,
    env: { ...process.env, TZ: "UTC" },
  });
  return { code: result.status, out: result.stdout + result.stderr };
}

function git(cwd, ...args) {
  const result = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], {
    cwd,
    encoding: "utf8",
    timeout: COMMAND_TIMEOUT_MS,
  });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

function isIgnored(cwd) {
  const result = spawnSync("git", ["check-ignore", "-q", ".agents/project/config.json"], { cwd, timeout: COMMAND_TIMEOUT_MS });
  return result.status === 0;
}

function makeGitRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  return dir;
}

function projectFile(root, ...parts) {
  return path.join(root, ".agents", "project", ...parts);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n");
}

// A project with the same defaults as the handoffs test project, set up through init.
function makeProject(root) {
  fs.mkdirSync(root, { recursive: true });
  const initialised = run(root, "init", "--root", root, "--title", "Demo project", "--prefix", "DM");
  assert.equal(initialised.code, 0, initialised.out);
  const configPath = projectFile(root, "config.json");
  const config = readJsonFile(configPath);
  Object.assign(config, {
    project_id: "Demo",
    stack: [{ name: "node", version: "24.11.0" }],
    runtime_versions: { node: "24.11.0" },
    background: "A demo.",
    technical: ["Keep it small."],
    validation_commands: [{ command: "npm test", purpose: "tests", required: true }],
  });
  writeJsonFile(configPath, config);
  return root;
}

// The commented template as JSON (it holds only whole-line // comments).
function readTemplate() {
  const strictText = fs.readFileSync(TEMPLATE_JSONC, "utf8").split(/\r?\n/).filter((line) => !/^\s*\/\//.test(line)).join("\n");
  return JSON.parse(strictText);
}

function writeRows(dir, rows) {
  const rowsPath = path.join(dir, "rows.json");
  fs.writeFileSync(rowsPath, JSON.stringify(rows));
  return rowsPath;
}

function snapshot(dir) {
  const files = {};
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filePath = path.join(entry.parentPath, entry.name);
    files[path.relative(dir, filePath)] = fs.readFileSync(filePath, "latin1");
  }
  return files;
}

// The 2.0 shape of a 2.1 task: the .NET-only field names of the handoffs repo, in the same places.
function downgradeTo20(task, sdkVersion) {
  const context = {};
  for (const [key, value] of Object.entries(task.context)) {
    if (key === "stack") context.target_frameworks = value.map((item) => item.name);
    else if (key === "runtime_versions") context.sdk_version = sdkVersion;
    else context[key] = value;
  }
  return { ...task, schema_version: "2.0", context };
}

const SAMPLE_ROWS = [
  { id: "DM-001", title: "Done thing", objective: "Did it.", status: "done", done_date: "2026-11-01", done_commit: "abc1234" },
  {
    id: "DM-002",
    title: "Owner check",
    objective: "Owner checks the phone.",
    status: "blocked_owner",
    owner_required: true,
    human: { reason: "physical device access", action_required: "Test on phone", resume_condition: "Owner reports result" },
  },
  { id: "DM-003", title: "Next thing", objective: "Do the next thing.", done_when: "Tests pass.", verify: "unit_test" },
  { id: "DM-004", title: "Later thing", objective: "Do later.", depends_on: ["DM-003"] },
];

// A handoffs project folder (schema 2.0) built from imported tasks. The minimal variant has no SPEC.md, docs or archive.
function makeHandoffsFolder(dir, name = "Demo", { minimal = false } = {}) {
  const scratch = makeProject(path.join(dir, `scratch-${name}`));
  assert.equal(run(scratch, "import", "--root", scratch, writeRows(dir, SAMPLE_ROWS)).code, 0);
  const folder = path.join(dir, "handoffs-original", name);
  writeJsonFile(path.join(folder, "project.json"), {
    project_id: "Demo",
    prefix: "DM",
    title: "Demo project",
    repository_root: "C:\\demo",
    target_projects: ["."],
    target_frameworks: ["net10.0"],
    sdk_version: "10.0.403",
    background: "A demo.",
    technical: ["Keep it small."],
    validation_commands: [{ command: "dotnet test", purpose: "tests", required: true }],
  });
  for (const row of SAMPLE_ROWS) {
    const task = readJsonFile(projectFile(scratch, "tasks", `${row.id}.json`));
    // The handoffs repo keeps done tasks in tasks/done/.
    const taskFolder = task.tracking.status === "done" ? path.join(folder, "tasks", "done") : path.join(folder, "tasks");
    writeJsonFile(path.join(taskFolder, `${row.id}.json`), downgradeTo20(task, "10.0.403"));
  }
  fs.writeFileSync(path.join(folder, "HANDOFF.md"), "# Handoff\n");
  fs.writeFileSync(path.join(folder, "TASKS.md"), "generated, not copied\n");
  if (minimal) return folder;
  fs.writeFileSync(path.join(folder, "SPEC.md"), "# Spec\n");
  fs.mkdirSync(path.join(folder, "docs"));
  fs.writeFileSync(path.join(folder, "docs", "plan.md"), "# Plan\n");
  fs.mkdirSync(path.join(folder, "archive"));
  fs.writeFileSync(path.join(folder, "archive", "old-tasks.md"), "# Old\n");
  return folder;
}

// ---------- ported from handoffs/tools/tasks.test.mjs ----------

test("import, build and check pass on a valid project", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const imported = run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    assert.equal(imported.code, 0, imported.out);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
    const markdown = fs.readFileSync(projectFile(root, "TASKS.md"), "utf8");
    assert.equal((markdown.match(/▶ RESUME HERE/g) ?? []).length, 1);
    assert.ok(markdown.indexOf("▶ RESUME HERE") < markdown.indexOf("**DM-003**"));
    assert.ok(markdown.indexOf("**DM-002**") < markdown.indexOf("▶ RESUME HERE"));
    assert.match(markdown, /Do not edit by hand/);
    const task = readJsonFile(projectFile(root, "tasks", "DM-003.json"));
    assert.equal(task.schema_version, "2.3");
    assert.equal(task.validation.commands[0].command, "npm test");
    assert.equal(task.acceptance_criteria[0].verification_method, "unit_test");
    assert.deepEqual(task.context.stack, [{ name: "node", version: "24.11.0" }]);
    assert.deepEqual(task.context.runtime_versions, { node: "24.11.0" });
    assert.equal(task.tracking.project_id, "Demo");
    assert.match(task.tracking.timestamps.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    const done = readJsonFile(projectFile(root, "tasks", "DM-001.json"));
    assert.equal(done.tracking.done_commit, done.tracking.git.completion_commit);
    assert.equal(done.tracking.done_date, "2026-11-01");
    const index = readJsonFile(projectFile(root, "tasks", "index.json"));
    assert.match(index.generated_note, /Do not edit by hand/);
  });
});

test("set moves the resume point and keeps done fields in sync", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const doing = run(root, "set", "--root", root, "DM-003", "doing", "--base", "1111111");
    assert.equal(doing.code, 0, doing.out);
    const doneRun = run(root, "set", "--root", root, "DM-003", "done", "--commit", "2222222", "--result", 'AC-001=pass:"unit tests pass"');
    assert.equal(doneRun.code, 0, doneRun.out);
    const task = readJsonFile(projectFile(root, "tasks", "DM-003.json"));
    assert.equal(task.tracking.execution_history.attempt_count, 1);
    assert.equal(task.tracking.git.base_commit, "1111111");
    assert.equal(task.tracking.git.completion_commit, "2222222");
    assert.equal(task.tracking.done_commit, "2222222");
    assert.match(task.tracking.timestamps.completed_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    const index = readJsonFile(projectFile(root, "tasks", "index.json"));
    assert.equal(index.resume_task_id, "DM-004");
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("set doing is refused once the template's retry_policy.max_attempts attempts are used, and --retry allows one more; a doing re-run is no attempt (LT1)", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const taskPath = projectFile(root, "tasks", "DM-001.json");
    const maxAttempts = readTemplate().execution.failure_handling.retry_policy.max_attempts;
    assert.equal("execution" in readJsonFile(taskPath), false, "a task file holds no execution block");
    for (let repeat = 1; repeat <= maxAttempts + 1; repeat += 1) {
      assert.equal(run(root, "set", "--root", root, "DM-001", "doing").code, 0, `doing repeat ${repeat}`);
    }
    assert.equal(readJsonFile(taskPath).tracking.execution_history.attempt_count, 1, "doing, doing, ... is one attempt");
    for (let attempt = 2; attempt <= maxAttempts; attempt += 1) {
      assert.equal(run(root, "set", "--root", root, "DM-001", "blocked", "--error", "failed").code, 0);
      assert.equal(run(root, "set", "--root", root, "DM-001", "doing").code, 0, `attempt ${attempt}`);
    }
    assert.equal(run(root, "set", "--root", root, "DM-001", "blocked", "--error", "failed").code, 0);
    const refused = run(root, "set", "--root", root, "DM-001", "doing");
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, new RegExp(`${maxAttempts} attempts used, max_attempts is ${maxAttempts}`));
    assert.match(refused.out, /blocked_owner|blocked/);
    assert.equal(readJsonFile(taskPath).tracking.execution_history.attempt_count, maxAttempts);
    const forceOnly = run(root, "set", "--root", root, "DM-001", "doing", "--force");
    assert.equal(forceOnly.code, 1, "--force does not skip the attempt limit");
    const forced = run(root, "set", "--root", root, "DM-001", "doing", "--retry");
    assert.equal(forced.code, 0, forced.out);
    assert.equal(readJsonFile(taskPath).tracking.execution_history.attempt_count, maxAttempts + 1);
  });
});

test("set back to todo clears the completion data", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    assert.equal(run(root, "set", "--root", root, "DM-001", "todo", "--note", "redo it").code, 0);
    const task = readJsonFile(projectFile(root, "tasks", "DM-001.json"));
    assert.equal(task.tracking.done_date, null);
    assert.equal(task.tracking.done_commit, null);
    assert.equal(task.tracking.timestamps.completed_at, null);
    assert.equal(task.tracking.execution_history.resume_note, "redo it");
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_task_id, "DM-001");
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("resume waits on the owner when only owner tasks are left", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS.slice(0, 2)));
    const index = readJsonFile(projectFile(root, "tasks", "index.json"));
    assert.equal(index.resume_task_id, "DM-002");
    assert.equal(index.resume_label, "waiting on owner");
  });
});

test("check catches broken tasks", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const filePath = projectFile(root, "tasks", "DM-004.json");
    const task = readJsonFile(filePath);
    task.tracking.depends_on = ["DM-999"];
    delete task.context.background;
    task.task.title = "{{short_actionable_title}}";
    writeJsonFile(filePath, task);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /depends_on unknown task DM-999/);
    assert.match(checked.out, /keys differ from the template/);
    assert.match(checked.out, /unfilled/);
  });
});

test("check prints its problems also when the temp folder cannot be written", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const filePath = projectFile(root, "tasks", "DM-004.json");
    const task = readJsonFile(filePath);
    task.tracking.depends_on = ["DM-999"];
    writeJsonFile(filePath, task);
    const gone = path.join(filePath, "no-temp");
    const result = spawnSync(process.execPath, [TOOL, "check", "--root", root], {
      cwd: root,
      encoding: "utf8",
      timeout: COMMAND_TIMEOUT_MS,
      env: { ...process.env, TZ: "UTC", TEMP: gone, TMP: gone, TMPDIR: gone },
    });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /depends_on unknown task DM-999/);
  });
});

test("show leaves out list entries that are no object and ends without a stack trace", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const filePath = projectFile(root, "tasks", "DM-001.json");
    const task = readJsonFile(filePath);
    task.context.relevant_files.push(null);
    task.validation.commands.push(null);
    task.requirements.functional.push(null);
    task.requirements.non_functional.push(null);
    task.requirements.business_rules.push(null);
    writeJsonFile(filePath, task);
    const shown = run(root, "show", "--root", root, "DM-001");
    assert.equal(shown.code, 0, shown.out);
    assert.match(shown.out, /commands:\n  - npm test - tests/);
    assert.doesNotMatch(shown.out, /undefined/);
  });
});

// R4-SCTASKS-01
test("text with {{ }} that is not a template placeholder is content: add, set and check accept it", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const added = run(root, "add", "--root", root, "DM-005", "--title", "Fix ${{ matrix.os }} in CI", "--objective", "Render {{name}}.");
    assert.equal(added.code, 0, added.out);
    const blocked = run(root, "set", "--root", root, "DM-005", "blocked", "--error", "no ${{ matrix.os }}", "--note", "{{name}}", "--result", "AC-001=fail:{{ name }}");
    assert.equal(blocked.code, 0, blocked.out);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
    assert.equal(readTask(root, "DM-005").tracking.execution_history.last_error, "no ${{ matrix.os }}");

    const unfilled = readTask(root, "DM-005");
    unfilled.constraints.scope.in_scope = ["{{required_change}}"];
    writeJsonFile(projectFile(root, "tasks", "DM-005.json"), unfilled);
    const caught = run(root, "check", "--root", root);
    assert.equal(caught.code, 1);
    assert.match(caught.out, /DM-005\.json\.constraints\.scope\.in_scope\.0: unfilled \{\{placeholder\}\}/);
  });
});

test("import rejects unsafe ids without writing any file", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      { id: "DM-001", title: "Fine", objective: "x" },
      { id: "DM:002", title: "Bad id", objective: "y" },
    ];
    const imported = run(root, "import", "--root", root, writeRows(dir, rows));
    assert.equal(imported.code, 1);
    assert.equal(fs.existsSync(projectFile(root, "tasks", "DM-001.json")), false);
  });
});

test("check rejects owner tasks without human details", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [{ id: "DM-001", title: "Owner", objective: "x" }];
    assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
    const filePath = projectFile(root, "tasks", "DM-001.json");
    const task = readJsonFile(filePath);
    task.tracking.status = "blocked_owner";
    task.tracking.owner_required = true;
    writeJsonFile(filePath, task);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /owner task needs human_intervention/);
  });
});

test("import refuses to overwrite without --force and writes nothing then", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rowsPath = writeRows(dir, SAMPLE_ROWS);
    assert.equal(run(root, "import", "--root", root, rowsPath).code, 0);
    fs.rmSync(projectFile(root, "tasks", "DM-004.json"));
    assert.equal(run(root, "import", "--root", root, rowsPath).code, 1);
    assert.equal(fs.existsSync(projectFile(root, "tasks", "DM-004.json")), false);
    assert.equal(run(root, "import", "--root", root, rowsPath, "--force").code, 0);
    assert.equal(fs.existsSync(projectFile(root, "tasks", "DM-004.json")), true);
  });
});

// ---------- init ----------

test("init creates the folder, is idempotent and never overwrites", () => {
  withTempDir((dir) => {
    const root = path.join(dir, "MyApp");
    fs.mkdirSync(root);
    const first = run(root, "init", "--root", root);
    assert.equal(first.code, 0, first.out);
    const config = readJsonFile(projectFile(root, "config.json"));
    assert.equal(config.schema, "2.1");
    assert.equal(config.project_id, "MyApp");
    assert.equal(config.prefix, "MA");
    assert.equal(config.git, "tracked");
    assert.deepEqual(config.stack, []);
    assert.ok(fs.existsSync(projectFile(root, "memory", "MEMORY.md")));
    assert.ok(fs.statSync(projectFile(root, "tasks")).isDirectory());
    assert.equal(run(root, "check", "--root", root).code, 0);
    const before = snapshot(root);
    const second = run(root, "init", "--root", root);
    assert.equal(second.code, 0, second.out);
    assert.match(second.out, /nothing changed/);
    assert.deepEqual(snapshot(root), before);
    // An edited config survives another init, even one with other options.
    config.title = "Edited by hand";
    writeJsonFile(projectFile(root, "config.json"), config);
    assert.equal(run(root, "init", "--root", root, "--title", "Other").code, 0);
    assert.equal(readJsonFile(projectFile(root, "config.json")).title, "Edited by hand");
    const conflicting = run(root, "init", "--root", root, "--git", "ignored");
    assert.equal(conflicting.code, 1);
    assert.match(conflicting.out, /use git-mode ignored/);
  });
});

test("init rejects bad options and local mode outside git", () => {
  withTempDir((dir) => {
    const badPrefix = run(dir, "init", "--root", dir, "--prefix", "a-b");
    assert.equal(badPrefix.code, 1);
    const badMode = run(dir, "init", "--root", dir, "--git", "secret");
    assert.equal(badMode.code, 1);
    const outsideGit = run(dir, "init", "--root", dir, "--git", "local");
    assert.equal(outsideGit.code, 1);
    assert.match(outsideGit.out, /local needs a git repository/);
    assert.equal(outsideGit.out.trim().split("\n").length, 1);
    assert.equal(fs.existsSync(projectFile(dir, "config.json")), false);
  });
});

// ---------- git modes ----------

test("git modes ignored, local and tracked switch cleanly in a git repo", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "repo"));
    const gitignore = path.join(root, ".gitignore");
    const exclude = path.join(root, ".git", "info", "exclude");
    // CRLF on purpose: the marked line must use the file's own line ending and leave every other byte alone.
    const originalGitignore = "node_modules/\r\n*.log\r\n";
    fs.writeFileSync(gitignore, originalGitignore);
    const originalExclude = fs.readFileSync(exclude, "utf8");

    const initialised = run(root, "init", "--root", root, "--git", "ignored");
    assert.equal(initialised.code, 0, initialised.out);
    const ignoredText = fs.readFileSync(gitignore, "utf8");
    assert.ok(ignoredText.startsWith(originalGitignore));
    assert.ok(ignoredText.endsWith(`\r\n${IGNORE_PATTERN}\r\n`));
    assert.ok(isIgnored(root));
    assert.equal(run(root, "check", "--root", root).code, 0);

    const local = run(root, "git-mode", "--root", root, "local");
    assert.equal(local.code, 0, local.out);
    assert.equal(fs.readFileSync(gitignore, "utf8"), originalGitignore);
    assert.ok(fs.readFileSync(exclude, "utf8").endsWith(`${IGNORE_PATTERN}\n`));
    assert.equal(readJsonFile(projectFile(root, "config.json")).git, "local");
    assert.ok(isIgnored(root));
    assert.equal(run(root, "check", "--root", root).code, 0);
    const excludeAfterLocal = fs.readFileSync(exclude, "utf8");
    assert.equal(run(root, "git-mode", "--root", root, "local").code, 0);
    assert.equal(fs.readFileSync(exclude, "utf8"), excludeAfterLocal);

    const tracked = run(root, "git-mode", "--root", root, "tracked");
    assert.equal(tracked.code, 0, tracked.out);
    assert.equal(fs.readFileSync(gitignore, "utf8"), originalGitignore);
    assert.equal(fs.readFileSync(exclude, "utf8"), originalExclude);
    assert.equal(isIgnored(root), false);
    assert.equal(readJsonFile(projectFile(root, "config.json")).git, "tracked");
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("check reports a git mode that is not applied", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "repo"));
    assert.equal(run(root, "init", "--root", root, "--git", "local").code, 0);
    const exclude = path.join(root, ".git", "info", "exclude");
    fs.writeFileSync(exclude, fs.readFileSync(exclude, "utf8").replace(`${IGNORE_PATTERN}\n`, ""));
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /git mode local/);
    assert.equal(run(root, "git-mode", "--root", root, "local").code, 0);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("git modes work in a linked worktree and find the root from the current folder", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    const worktree = path.join(dir, "linked");
    git(main, "worktree", "add", "-q", worktree, "-b", "side");
    const subfolder = path.join(worktree, "src");
    fs.mkdirSync(subfolder);
    const sharedExclude = path.join(main, ".git", "info", "exclude");

    const initialised = run(subfolder, "init", "--git", "local");
    assert.equal(initialised.code, 0, initialised.out);
    assert.ok(fs.existsSync(projectFile(worktree, "config.json")));
    assert.ok(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN));
    assert.ok(isIgnored(worktree));
    assert.equal(run(subfolder, "check").code, 0);

    const ignored = run(worktree, "git-mode", "ignored");
    assert.equal(ignored.code, 0, ignored.out);
    assert.equal(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN), false);
    assert.ok(fs.readFileSync(path.join(worktree, ".gitignore"), "utf8").includes(IGNORE_PATTERN));
    assert.ok(isIgnored(worktree));
    assert.equal(run(worktree, "check").code, 0);
  });
});

test("a linked worktree without its own project folder reads the main worktree's tasks", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    makeProject(main);
    assert.equal(run(main, "import", "--root", main, writeRows(dir, SAMPLE_ROWS)).code, 0);
    const worktree = path.join(dir, "linked");
    git(main, "worktree", "add", "-q", worktree, "-b", "side");
    const shown = run(worktree, "show", "DM-001");
    assert.equal(shown.code, 0, shown.out);
    assert.match(shown.out, /DM-001/);
    assert.equal(fs.existsSync(projectFile(worktree, "config.json")), false);
  });
});

// ---------- schema 2.0 -> 2.1 ----------

test("2.0 task files are read and written back as 2.3", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const filePath = projectFile(root, "tasks", "DM-003.json");
    const current = readJsonFile(filePath);
    writeJsonFile(filePath, downgradeTo20(current, "10.0.403"));
    assert.equal(run(root, "build", "--root", root).code, 0);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);

    assert.equal(run(root, "set", "--root", root, "DM-003", "doing").code, 0);
    const migrated = readJsonFile(filePath);
    assert.equal(migrated.schema_version, "2.3");
    assert.deepEqual(migrated.context.stack, [{ name: "node", version: null }]);
    assert.deepEqual(migrated.context.runtime_versions, { sdk: "10.0.403" });
    assert.deepEqual(Object.keys(migrated.context), Object.keys(current.context));
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("migrateTask maps the 2.0, 2.1 and 2.2 fields to 2.3 and leaves 2.3 tasks alone", () => {
  const legacy = {
    schema_version: "2.0",
    task_id: "X-1",
    context: { repository_root: ".", target_projects: ["."], target_frameworks: ["net8.0"], sdk_version: null, background: "b" },
  };
  const migrated = migrateTask(legacy);
  assert.equal(migrated.schema_version, "2.3");
  assert.equal(migrated.tracking.parent_id, null);
  assert.deepEqual(Object.keys(migrated.context), ["repository_root", "target_projects", "stack", "runtime_versions", "background"]);
  assert.deepEqual(migrated.context.stack, [{ name: "net8.0", version: null }]);
  assert.deepEqual(migrated.context.runtime_versions, {});
  assert.equal(legacy.schema_version, "2.0");
  const current = { schema_version: "2.3", context: { stack: [] } };
  assert.equal(migrateTask(current), current);

  // 2.1: a parent_id and a result per criterion; a task that was done gets "not_recorded", never an invented pass.
  const previous = {
    schema_version: "2.1",
    tracking: { status: "done" },
    acceptance_criteria: [{ id: "AC-001", description: "d" }],
  };
  const upgraded = migrateTask(previous);
  assert.equal(upgraded.schema_version, "2.3");
  assert.deepEqual(upgraded.acceptance_criteria[0].result, { status: "not_recorded", evidence: null });
  assert.equal(migrateTask({ ...previous, tracking: { status: "todo" } }).acceptance_criteria[0].result, null);
  assert.equal(previous.schema_version, "2.1");
});

test("import maps 2.0 row fields to stack and runtime_versions", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [{ id: "DM-001", title: "Old row", objective: "x", target_frameworks: ["net9.0"], sdk_version: "9.0.100" }];
    assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
    const task = readJsonFile(projectFile(root, "tasks", "DM-001.json"));
    assert.deepEqual(task.context.stack, [{ name: "net9.0", version: null }]);
    assert.deepEqual(task.context.runtime_versions, { sdk: "9.0.100" });
    assert.equal("target_frameworks" in task.context, false);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("import keeps requirement IDs from REQUIREMENTS.md and check rejects duplicates", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      {
        id: "DM-001",
        title: "Keep IDs",
        objective: "x",
        fr: [{ id: "FR-007", description: "Shows the list." }, "Sorts the list."],
        br: [{ id: "BR-003", description: "Prices are never negative." }],
        ac: [{ description: "List shown and sorted (EC-002).", verification_method: "unit_test", requirement_ids: ["FR-007", "BR-003"] }],
      },
    ];
    assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
    const filePath = projectFile(root, "tasks", "DM-001.json");
    const task = readJsonFile(filePath);
    assert.deepEqual(task.requirements.functional.map((item) => item.id), ["FR-007", "FR-L002"]);
    assert.deepEqual(task.acceptance_criteria[0].requirement_ids, ["FR-007", "BR-003"]);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
    task.requirements.functional[1].id = "FR-007";
    writeJsonFile(filePath, task);
    const broken = run(root, "check", "--root", root);
    assert.equal(broken.code, 1);
    assert.match(broken.out, /requirement ids must be unique/);
  });
});

const COVERAGE_REQUIREMENTS = [
  "# Requirements",
  "| ID | Requirement | Source | Verification |",
  "|---|---|---|---|",
  "| FR-001 | Shows the list. | owner | unit_test |",
  "| **FR-002** | Sorts the list (never dropped: kept stable). | owner | unit_test |",
  "| FR-003 | Exports the list. | owner | dropped: not needed |",
  "| ID | Category | Requirement | Target | Verification |",
  "| NFR-001 | performance | Renders fast. | <= 200 ms | benchmark |",
  "| ID | Case | Expected behaviour | Guards | Verification |",
  "| EC-001 | Empty list | Shows a hint | FR-001 | unit_test |",
  "",
].join("\n");

test("coverage passes when every live requirement is named by a task, and lists the gaps otherwise", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const missing = run(root, "coverage", "--root", root);
    assert.equal(missing.code, 1);
    assert.match(missing.out, /REQUIREMENTS\.md not found/);

    fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), COVERAGE_REQUIREMENTS);
    const rows = [
      {
        id: "DM-001",
        title: "Show the list",
        objective: "x",
        fr: [{ id: "FR-001", description: "Shows the list." }],
        ac: [{ description: "An empty list shows a hint (EC-001).", verification_method: "unit_test", requirement_ids: ["FR-001"] }],
      },
    ];
    assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
    const gaps = run(root, "coverage", "--root", root);
    assert.equal(gaps.code, 1);
    assert.match(gaps.out, /FR-002: no task covers it/);
    assert.match(gaps.out, /NFR-001: no task covers it/);
    assert.doesNotMatch(gaps.out, /\bFR-003\b|\bEC-001\b|\bFR-001:/);

    const more = [
      {
        id: "DM-002",
        title: "Sort fast",
        objective: "x",
        fr: [{ id: "FR-002", description: "Sorts the list." }],
        nfr: [{ id: "NFR-001", category: "performance", description: "Renders fast.", target: "<= 200 ms", verification_method: "benchmark" }],
        ac: [{ description: "Sorted within 200 ms.", verification_method: "benchmark", requirement_ids: ["FR-002", "NFR-001"] }],
      },
    ];
    const morePath = path.join(dir, "more.json");
    fs.writeFileSync(morePath, JSON.stringify(more));
    assert.equal(run(root, "import", "--root", root, morePath).code, 0);
    const covered = run(root, "coverage", "--root", root);
    assert.equal(covered.code, 0, covered.out);
    assert.match(covered.out, /ok: 4 requirement\(s\) covered by 2 task\(s\)/);

    const taskPath = projectFile(root, "tasks", "DM-002.json");
    const task = readJsonFile(taskPath);
    task.acceptance_criteria[0].requirement_ids.push("FR-003");
    writeJsonFile(taskPath, task);
    const unknown = run(root, "coverage", "--root", root);
    assert.equal(unknown.code, 1);
    assert.match(unknown.out, /DM-002\.json: names FR-003, which REQUIREMENTS\.md does not list \(or lists as dropped\)/);
  });
});

test("coverage does not count task-local IDs of plain-text requirements or dropped tasks", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), COVERAGE_REQUIREMENTS);
    const rows = [
      { id: "DM-001", title: "Tooling", objective: "Set up the tools." },
      { id: "DM-002", title: "Plain text", objective: "x", fr: ["Shows the list.", "Sorts the list."] },
      {
        id: "DM-003",
        title: "Dropped",
        objective: "x",
        fr: [{ id: "FR-001", description: "Shows the list." }, { id: "FR-002", description: "Sorts the list." }],
        nfr: [{ id: "NFR-001", category: "performance", description: "Renders fast.", target: "<= 200 ms", verification_method: "benchmark" }],
        ac: [{ description: "An empty list shows a hint (EC-001).", verification_method: "unit_test", requirement_ids: ["FR-001"] }],
      },
    ];
    assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
    assert.deepEqual(readJsonFile(projectFile(root, "tasks", "DM-001.json")).requirements.functional.map((item) => item.id), ["FR-L001"]);
    const beforeDrop = run(root, "coverage", "--root", root);
    assert.equal(beforeDrop.code, 0, beforeDrop.out);
    assert.equal(run(root, "drop", "--root", root, "DM-003", "--reason", "replaced by DM-004").code, 0);
    const afterDrop = run(root, "coverage", "--root", root);
    assert.equal(afterDrop.code, 1);
    for (const id of ["FR-001", "FR-002", "NFR-001"]) assert.match(afterDrop.out, new RegExp(`${id}: no task covers it`));
  });
});

// A plan of batches (skill project-task-list): B01 is written as tasks, B02 is planned, B03 waits for a later release.
function planText(rows) {
  return [
    "# Task plan",
    "",
    "Size: mvp. Deadline: 2027-03-01.",
    "",
    "| Batch | Release | Goal | Covers | Tasks | State |",
    "|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}

const WRITTEN_BATCH = "| B01 | mvp | The list | FR-001, EC-001 | 1 | written |";
const PLANNED_BATCH = "| B02 | mvp | Sorting | `FR-002` | 3 | planned |";
const LATER_BATCH = "| B03 | 1.0 | Speed | NFR-001 | 2 | later |";

function makePlannedProject(dir) {
  const root = makeProject(path.join(dir, "repo"));
  fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), COVERAGE_REQUIREMENTS);
  const rows = [
    {
      id: "DM-001",
      title: "Show the list",
      objective: "x",
      fr: [{ id: "FR-001", description: "Shows the list." }],
      ac: [{ description: "An empty list shows a hint (EC-001).", verification_method: "unit_test", requirement_ids: ["FR-001"] }],
    },
  ];
  assert.equal(run(root, "import", "--root", root, writeRows(dir, rows)).code, 0);
  return root;
}

test("coverage counts the requirements of planned and later batches of TASK-PLAN.md, never those of a written one", () => {
  withTempDir((dir) => {
    const root = makePlannedProject(dir);
    const coverageOf = (...rows) => {
      fs.writeFileSync(projectFile(root, "TASK-PLAN.md"), planText(rows));
      return run(root, "coverage", "--root", root);
    };
    const complete = coverageOf(WRITTEN_BATCH, PLANNED_BATCH, LATER_BATCH);
    assert.equal(complete.code, 0, complete.out);
    assert.match(complete.out, /ok: 4 requirement\(s\): 2 covered by 1 task\(s\), 1 in planned batches, 1 left for later/);

    const gap = coverageOf(WRITTEN_BATCH, PLANNED_BATCH);
    assert.equal(gap.code, 1);
    assert.match(gap.out, /NFR-001: no task covers it, and no planned or later batch of TASK-PLAN\.md/);

    const writtenWithoutTask = coverageOf(WRITTEN_BATCH, PLANNED_BATCH.replace("planned", "written"), LATER_BATCH);
    assert.equal(writtenWithoutTask.code, 1);
    assert.match(writtenWithoutTask.out, /FR-002: no task covers it/);
  });
});

test("coverage names an unknown ID, an unknown state and a missing table in TASK-PLAN.md", () => {
  withTempDir((dir) => {
    const root = makePlannedProject(dir);
    const coverageOf = (text) => {
      fs.writeFileSync(projectFile(root, "TASK-PLAN.md"), text);
      const result = run(root, "coverage", "--root", root);
      assert.equal(result.code, 1);
      return result.out;
    };
    const unknownId = coverageOf(planText([PLANNED_BATCH.replace("FR-002", "FR-002, FR-099"), LATER_BATCH]));
    assert.match(unknownId, /TASK-PLAN\.md:7: B02 covers FR-099, which REQUIREMENTS\.md does not list \(or lists as dropped\)/);
    assert.match(coverageOf(planText([PLANNED_BATCH.replace("planned", "soon"), LATER_BATCH])), /TASK-PLAN\.md:7: B02 has the state "soon", not one of written, planned, later/);
    assert.match(coverageOf("# Task plan\n"), /TASK-PLAN\.md: no batch table found/);
  });
});

test("next, TASKS.md and the index name the next planned batch once no task is left to work on", () => {
  withTempDir((dir) => {
    const root = makePlannedProject(dir);
    const planPath = projectFile(root, "TASK-PLAN.md");
    fs.writeFileSync(planPath, planText([WRITTEN_BATCH, PLANNED_BATCH, LATER_BATCH]));
    assert.match(run(root, "next", "--root", root).out, /^next task: DM-001/);

    const blocked = run(root, "set", "--root", root, "DM-001", "blocked", "--error", "no data", "--note", "wait");
    assert.equal(blocked.code, 0, blocked.out);
    const whileBlocked = run(root, "next", "--root", root).out;
    assert.match(whileBlocked, /^blocked: DM-001/);
    assert.match(whileBlocked, /also open: write the next batch: B02 Sorting/);

    const done = run(root, "set", "--root", root, "DM-001", "done", "--result", "AC-001=pass:seen");
    assert.equal(done.code, 0, done.out);
    assert.equal(run(root, "next", "--root", root).out.trim(), "write the next batch: B02 Sorting (TASK-PLAN.md, skill project-task-list)");
    const index = readJsonFile(projectFile(root, "tasks", "index.json"));
    assert.deepEqual([index.resume_task_id, index.resume_label], [null, "write the next batch: B02 Sorting"]);
    const markdown = fs.readFileSync(projectFile(root, "TASKS.md"), "utf8");
    assert.match(markdown, /\*\*Resume:\*\* write the next batch: B02 Sorting\./);
    assert.doesNotMatch(markdown, /all tasks are done|all done/);
    assert.equal(run(root, "check", "--root", root).code, 0);

    // the plan is an input of the generated files: a change needs a build, and a plan with only later batches is done
    fs.writeFileSync(planPath, planText([WRITTEN_BATCH, PLANNED_BATCH.replace("planned", "later"), LATER_BATCH]));
    assert.match(run(root, "check", "--root", root).out, /out of date \(run build\)/);
    assert.equal(run(root, "build", "--root", root).code, 0);
    assert.equal(run(root, "check", "--root", root).code, 0);
    assert.equal(run(root, "next", "--root", root).out.trim(), "all tasks are done");
  });
});

// ---------- adopt ----------

function assertAdopts(dir, originalFolder, label) {
  // Work on a copy: the original handoffs folder is never touched.
  const source = path.join(dir, `${label}-source`);
  fs.cpSync(originalFolder, source, { recursive: true });
  const sourceBefore = snapshot(source);
  const project = readJsonFile(path.join(source, "project.json"));
  const root = makeGitRepo(path.join(dir, `${label}-repo`));

  const adopted = run(root, "adopt", "--root", root, source);
  assert.equal(adopted.code, 0, adopted.out);
  const checked = run(root, "check", "--root", root);
  assert.equal(checked.code, 0, checked.out);
  const config = readJsonFile(projectFile(root, "config.json"));
  assert.equal(config.schema, "2.1");
  assert.equal(config.project_id, project.project_id);
  assert.deepEqual(config.stack.map((item) => item.name), project.target_frameworks ?? []);
  assert.deepEqual(config.validation_commands, project.validation_commands ?? []);

  const doneNames = fs.readdirSync(path.join(source, "tasks", "done"));
  assert.ok(doneNames.length > 0, "the handoffs fixture has a done task in tasks/done");
  const openNames = fs.readdirSync(path.join(source, "tasks")).filter((name) => name.endsWith(".json") && name !== "index.json");
  const sourceTasks = [...openNames, ...doneNames];
  assert.equal(fs.readdirSync(projectFile(root, "tasks")).filter((name) => name.endsWith(".json") && name !== "index.json").length, sourceTasks.length);
  for (const name of sourceTasks) {
    const task = readJsonFile(projectFile(root, "tasks", name));
    assert.equal(task.schema_version, "2.3", name);
    assert.equal("target_frameworks" in task.context, false, name);
  }
  for (const name of ["project.json", "HANDOFF.md", "SPEC.md", "docs", "archive"]) {
    const archived = projectFile(root, "archive", "handoffs", path.basename(source), name);
    assert.equal(fs.existsSync(archived), fs.existsSync(path.join(source, name)), name);
  }
  assert.equal(fs.existsSync(projectFile(root, "archive", "handoffs", path.basename(source), "TASKS.md")), false);
  assert.deepEqual(snapshot(source), sourceBefore);

  const again = run(root, "adopt", "--root", root, source);
  assert.equal(again.code, 1);
  assert.match(again.out, /exists \(use --force/);
  assert.equal(run(root, "adopt", "--root", root, source, "--force").code, 0);
  assert.equal(run(root, "check", "--root", root).code, 0);
}

test("adopt brings a copy of a handoffs project folder in and builds it", () => {
  withTempDir((dir) => {
    assertAdopts(dir, makeHandoffsFolder(dir), "full");
    // Without SPEC.md, docs and archive the optional items are skipped, not required.
    assertAdopts(dir, makeHandoffsFolder(dir, "Minimal", { minimal: true }), "minimal");
  });
});

test("adopt maps sdk_version and keeps an existing config", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const fresh = makeGitRepo(path.join(dir, "fresh"));
    assert.equal(run(fresh, "adopt", "--root", fresh, folder, "--git", "ignored").code, 0);
    const config = readJsonFile(projectFile(fresh, "config.json"));
    assert.deepEqual(config.runtime_versions, { sdk: "10.0.403" });
    assert.equal(config.git, "ignored");
    assert.ok(isIgnored(fresh));

    const existing = makeProject(path.join(dir, "existing"));
    const adopted = run(existing, "adopt", "--root", existing, folder);
    assert.equal(adopted.code, 0, adopted.out);
    assert.match(adopted.out, /kept the existing config.json/);
    assert.equal(readJsonFile(projectFile(existing, "config.json")).title, "Demo project");
    assert.equal(run(existing, "check", "--root", existing).code, 0);
  });
});

// ---------- review fixes ----------

test("import with a bad later row writes no file", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const good = { id: "DM-001", title: "Fine", objective: "x" };
    const badRows = [
      { id: "DM-002", title: "Null requirement", objective: "y", nfr: [null] },
      { id: "DM-002", title: "Bad status", objective: "y", status: "finished" },
      { id: "DM-002", title: "Bad order", objective: "y", order: "first" },
      { id: "DM-002", title: "Null file", objective: "y", files: [null] },
      { id: "DM-002", title: "Unknown dependency", objective: "y", depends_on: ["DM-404"] },
    ];
    for (const bad of badRows) {
      const imported = run(root, "import", "--root", root, writeRows(dir, [good, bad]));
      assert.equal(imported.code, 1, bad.title);
      assert.deepEqual(fs.readdirSync(projectFile(root, "tasks")), ["index.json"], bad.title);
    }
  });
});

test("init in a linked worktree keeps the main repo's local mode", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    assert.equal(run(main, "init", "--root", main, "--git", "local").code, 0);
    const sharedExclude = path.join(main, ".git", "info", "exclude");
    const worktree = path.join(dir, "linked");
    git(main, "worktree", "add", "-q", worktree, "-b", "side");

    const initialised = run(worktree, "init", "--root", worktree);
    assert.equal(initialised.code, 0, initialised.out);
    assert.equal(readJsonFile(projectFile(worktree, "config.json")).git, "local");
    assert.ok(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN));
    assert.ok(isIgnored(main));
    assert.equal(run(main, "check", "--root", main).code, 0);
    assert.equal(run(worktree, "check", "--root", worktree).code, 0);

    // Switching this worktree away from local is the only thing that removes the shared line, and it says so.
    const switched = run(worktree, "git-mode", "--root", worktree, "tracked");
    assert.equal(switched.code, 0, switched.out);
    assert.match(switched.out, /other worktrees/);
    assert.equal(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN), false);
  });
});

test("init --git tracked is refused while the shared exclude hides the project", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    assert.equal(run(main, "init", "--root", main, "--git", "local").code, 0);
    const worktree = path.join(dir, "linked");
    git(main, "worktree", "add", "-q", worktree, "-b", "side");

    const refused = run(worktree, "init", "--root", worktree, "--git", "tracked");
    assert.notEqual(refused.code, 0);
    assert.match(refused.out, /use --git local/);
    assert.equal(fs.existsSync(projectFile(worktree, "config.json")), false);
    assert.ok(fs.readFileSync(path.join(main, ".git", "info", "exclude"), "utf8").includes(IGNORE_PATTERN));
  });
});

// R4-G1SCTASKS-03: the line in .git/info/exclude matches only at the git top level.
test("a project in a subfolder leaves the local mode of the top-level project alone", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    assert.equal(run(main, "init", "--root", main, "--git", "local").code, 0);
    const exclude = path.join(main, ".git", "info", "exclude");
    const excludeBefore = fs.readFileSync(exclude, "utf8");
    for (const [name, gitOptions, mode] of [["x", [], "tracked"], ["y", ["--git", "tracked"], "tracked"], ["z", ["--git", "ignored"], "ignored"]]) {
      const root = path.join(main, "packages", name);
      fs.mkdirSync(root, { recursive: true });
      const initialised = run(root, "init", "--root", root, ...gitOptions);
      assert.equal(initialised.code, 0, initialised.out);
      assert.equal(readJsonFile(projectFile(root, "config.json")).git, mode);
      const checked = run(root, "check", "--root", root);
      assert.equal(checked.code, 0, checked.out);
      assert.equal(isIgnored(root), mode === "ignored");
      const tracked = run(root, "git-mode", "--root", root, "tracked");
      assert.equal(tracked.code, 0, tracked.out);
      assert.doesNotMatch(tracked.out, /other worktrees/);
      assert.equal(run(root, "check", "--root", root).code, 0);
    }
    assert.equal(fs.readFileSync(exclude, "utf8"), excludeBefore);
    assert.ok(isIgnored(main));
    assert.equal(run(main, "check", "--root", main).code, 0);

    // The line does not hide this project, so a config that says local is a problem, with a way out that works.
    const root = path.join(main, "packages", "x");
    const config = projectFile(root, "config.json");
    fs.writeFileSync(config, fs.readFileSync(config, "utf8").replace('"git": "tracked"', '"git": "local"'));
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1, checked.out);
    assert.match(checked.out, /not the git top-level folder \(run git-mode tracked or ignored\)/);
    assert.equal(run(root, "git-mode", "--root", root, "ignored").code, 0);
    assert.equal(run(root, "check", "--root", root).code, 0);
    assert.equal(fs.readFileSync(exclude, "utf8"), excludeBefore);
  });
});

test("check does not call a local-mode project misplaced when git gives no answer", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "main"));
    assert.equal(run(root, "init", "--root", root, "--git", "local").code, 0);
    fs.renameSync(path.join(root, ".git"), path.join(root, "git-away"));
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1, checked.out);
    assert.match(checked.out, /git mode local, but git gave no answer for the project root/);
    // Neither mode is offered as the way out: tracked would make the private records visible once git answers again.
    assert.doesNotMatch(checked.out, /top-level|git-mode (?:tracked|ignored)/);
    fs.renameSync(path.join(root, "git-away"), path.join(root, ".git"));
    assert.equal(run(root, "check", "--root", root).code, 0);
    assert.ok(isIgnored(root));
  });
});

test("git-mode tracked repairs a worktree whose config says tracked while the shared exclude hides it", () => {
  withTempDir((dir) => {
    const main = makeGitRepo(path.join(dir, "main"));
    git(main, "commit", "-q", "--allow-empty", "-m", "first");
    const worktree = path.join(dir, "linked");
    git(main, "worktree", "add", "-q", worktree, "-b", "side");
    assert.equal(run(worktree, "init", "--root", worktree, "--git", "tracked").code, 0);
    assert.equal(run(main, "init", "--root", main, "--git", "local").code, 0);
    const sharedExclude = path.join(main, ".git", "info", "exclude");
    assert.notEqual(run(worktree, "check", "--root", worktree).code, 0);

    // Re-running init keeps the config's own mode as the previous one and leaves the shared line alone.
    assert.equal(run(worktree, "init", "--root", worktree).code, 0);
    assert.ok(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN));

    const repaired = run(worktree, "git-mode", "--root", worktree, "tracked");
    assert.equal(repaired.code, 0, repaired.out);
    assert.match(repaired.out, /other worktrees/);
    assert.equal(fs.readFileSync(sharedExclude, "utf8").includes(IGNORE_PATTERN), false);
    assert.equal(run(worktree, "check", "--root", worktree).code, 0);
  });
});

test("set blocked_owner needs the three human details and then passes check", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-001", title: "Owner step", objective: "x" }]));
    const filePath = projectFile(root, "tasks", "DM-001.json");

    const none = run(root, "set", "--root", root, "DM-001", "blocked_owner");
    assert.equal(none.code, 1);
    assert.match(none.out, /needs --reason, --action, --resume/);
    assert.equal(readJsonFile(filePath).tracking.status, "todo");
    const partial = run(root, "set", "--root", root, "DM-001", "blocked_owner", "--reason", "needs a phone");
    assert.equal(partial.code, 1);
    assert.match(partial.out, /needs --action, --resume/);

    const full = run(root, "set", "--root", root, "DM-001", "blocked_owner", "--reason", "needs a phone", "--action", "Test on the phone", "--resume", "Owner reports");
    assert.equal(full.code, 0, full.out);
    const tracking = readJsonFile(filePath).tracking;
    assert.equal(tracking.owner_required, true);
    assert.deepEqual(tracking.human_intervention, {
      required: true,
      reason: "needs a phone",
      action_required: "Test on the phone",
      resume_condition: "Owner reports",
    });
    assert.equal(run(root, "check", "--root", root).code, 0);
    // The details stay in the file, so setting the status again needs no options.
    assert.equal(run(root, "set", "--root", root, "DM-001", "blocked_owner").code, 0);
  });
});

test("adopt keeps one archive folder per adopted project", () => {
  withTempDir((dir) => {
    const first = makeHandoffsFolder(dir, "Demo");
    const second = makeHandoffsFolder(dir, "Other", { minimal: true });
    // The second project has its own task id, so both fit into one project.
    const secondTask = readJsonFile(path.join(second, "tasks", "DM-003.json"));
    fs.rmSync(path.join(second, "tasks"), { recursive: true });
    writeJsonFile(path.join(second, "tasks", "DM-010.json"), { ...secondTask, task_id: "DM-010" });
    const root = makeGitRepo(path.join(dir, "repo"));

    assert.equal(run(root, "adopt", "--root", root, first).code, 0);
    const adopted = run(root, "adopt", "--root", root, second);
    assert.equal(adopted.code, 0, adopted.out);
    assert.equal(run(root, "check", "--root", root).code, 0);
    for (const name of ["project.json", "HANDOFF.md"]) {
      assert.ok(fs.existsSync(projectFile(root, "archive", "handoffs", "Demo", name)), name);
      assert.ok(fs.existsSync(projectFile(root, "archive", "handoffs", "Other", name)), name);
    }
    assert.ok(fs.existsSync(projectFile(root, "archive", "handoffs", "Demo", "SPEC.md")));
    assert.equal(fs.existsSync(projectFile(root, "archive", "handoffs", "Other", "SPEC.md")), false);
  });
});

test("adopt rejects a duplicate task_id and sets the repository root", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const root = makeGitRepo(path.join(dir, "repo"));
    const taskPath = path.join(folder, "tasks", "DM-003.json");
    const task = readJsonFile(taskPath);
    writeJsonFile(path.join(folder, "tasks", "DM-003-copy.json"), task);
    const duplicate = run(root, "adopt", "--root", root, folder);
    assert.equal(duplicate.code, 1);
    assert.match(duplicate.out, /duplicate task_id DM-003/);
    assert.equal(fs.existsSync(projectFile(root, "config.json")), false);

    fs.rmSync(path.join(folder, "tasks", "DM-003-copy.json"));

    // A stale open copy of a task that moved to tasks/done/ is a duplicate too, named by its folder.
    const doneCopy = path.join(folder, "tasks", "DM-001.json");
    fs.copyFileSync(path.join(folder, "tasks", "done", "DM-001.json"), doneCopy);
    const staleCopy = run(root, "adopt", "--root", root, folder);
    assert.equal(staleCopy.code, 1);
    assert.match(staleCopy.out, /done\/DM-001\.json: duplicate task_id DM-001/);
    assert.equal(fs.existsSync(projectFile(root, "config.json")), false);
    fs.rmSync(doneCopy);

    task.context.repository_root = "C:\\demo";
    writeJsonFile(taskPath, task);
    assert.equal(run(root, "adopt", "--root", root, folder).code, 0);
    assert.equal(readJsonFile(projectFile(root, "tasks", "DM-003.json")).context.repository_root, ".");
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("git-mode restores a .gitignore without a final newline byte for byte", () => {
  withTempDir((dir) => {
    for (const original of ["node_modules/", "node_modules/\r\n*.log"]) {
      const root = makeGitRepo(path.join(dir, "repo-" + original.length));
      const gitignore = path.join(root, ".gitignore");
      fs.writeFileSync(gitignore, original);
      assert.equal(run(root, "init", "--root", root, "--git", "ignored").code, 0);
      assert.ok(isIgnored(root));
      assert.equal(run(root, "check", "--root", root).code, 0);
      assert.equal(run(root, "git-mode", "--root", root, "tracked").code, 0);
      assert.equal(fs.readFileSync(gitignore, "utf8"), original);
    }
  });
});

// ---------- build, template, usage ----------

test("build output is stable: same input, same bytes", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, SAMPLE_ROWS));
    const markdownPath = projectFile(root, "TASKS.md");
    const indexPath = projectFile(root, "tasks", "index.json");
    const markdown = fs.readFileSync(markdownPath);
    const index = fs.readFileSync(indexPath);
    assert.equal(run(root, "build", "--root", root).code, 0);
    assert.deepEqual(fs.readFileSync(markdownPath), markdown);
    assert.deepEqual(fs.readFileSync(indexPath), index);
    fs.rmSync(markdownPath);
    fs.rmSync(indexPath);
    assert.equal(run(root, "build", "--root", root).code, 0);
    assert.deepEqual(fs.readFileSync(markdownPath), markdown);
    assert.deepEqual(fs.readFileSync(indexPath), index);
    assert.equal(markdown.includes(Buffer.from("\r\n")), false);
    // A hand edit makes check fail until the next build.
    fs.appendFileSync(markdownPath, "hand edit\n");
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /out of date \(run build\)/);
  });
});

test("template writes the strict JSON form of the 2.3 template, fixed texts included", () => {
  withTempDir((dir) => {
    const written = run(dir, "template", "--root", dir);
    assert.equal(written.code, 0, written.out);
    const template = readJsonFile(projectFile(dir, "task-template.json"));
    assert.equal(template.schema_version, "2.3");
    assert.ok(template.execution.failure_handling.retry_policy.max_attempts >= 1);
    assert.ok(Array.isArray(template.implementation.rules));
    assert.doesNotMatch(JSON.stringify(template.output), /strict JSON|without additional Markdown/);
    assert.deepEqual(Object.keys(template.context), [
      "repository_root",
      "target_projects",
      "stack",
      "runtime_versions",
      "background",
      "relevant_files",
      "existing_components",
    ]);
    assert.deepEqual(template.context.runtime_versions, {});
    const jsoncText = fs.readFileSync(TEMPLATE_JSONC, "utf8");
    assert.equal(/NuGet/.test(jsoncText), false);
  });
});

test("usage errors exit 1 with a one-line reason", () => {
  withTempDir((dir) => {
    const cases = [
      ["bogus"],
      [],
      ["set", "--root", dir, "DM-001"],
      ["check", "--root", dir, "--colour", "never"],
      ["build", "--root"],
      ["check", "--root", dir],
    ];
    for (const args of cases) {
      const result = run(dir, ...args);
      assert.equal(result.code, 1, args.join(" "));
      assert.equal(result.out.trim().split("\n").length, 1, `${args.join(" ")}: ${result.out}`);
    }
    makeProject(dir);
    const badStatus = run(dir, "set", "--root", dir, "DM-001", "finished");
    assert.equal(badStatus.code, 1);
    assert.match(badStatus.out, /status must be one of todo, doing, blocked, blocked_owner, done/);
  });
});

test("check ignores CRLF line endings in the generated files but still catches a content change", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-001", title: "First", objective: "x" }]));
    for (const generated of [projectFile(root, "TASKS.md"), projectFile(root, "tasks", "index.json")]) {
      const text = fs.readFileSync(generated, "utf8");
      fs.writeFileSync(generated, text.replace(/\n/g, "\r\n"));
    }
    const crlf = run(root, "check", "--root", root);
    assert.equal(crlf.code, 0, crlf.out);

    fs.appendFileSync(projectFile(root, "TASKS.md"), "extra line\r\n");
    const changed = run(root, "check", "--root", root);
    assert.equal(changed.code, 1);
    assert.match(changed.out, /out of date/);
  });
});

test("set leaving blocked_owner clears owner_required", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-001", title: "Owner step", objective: "x" }]));
    const filePath = projectFile(root, "tasks", "DM-001.json");
    const blocked = run(root, "set", "--root", root, "DM-001", "blocked_owner", "--reason", "r", "--action", "a", "--resume", "c");
    assert.equal(blocked.code, 0, blocked.out);

    const back = run(root, "set", "--root", root, "DM-001", "todo");
    assert.equal(back.code, 0, back.out);
    const tracking = readJsonFile(filePath).tracking;
    assert.equal(tracking.owner_required, false);
    assert.equal(tracking.human_intervention.required, false);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("writes leave no temporary files behind", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-001", title: "First", objective: "x" }]));
    const result = run(root, "set", "--root", root, "DM-001", "doing");
    assert.equal(result.code, 0, result.out);
    const leftovers = Object.keys(snapshot(projectFile(root))).filter((name) => /\.tmp/.test(name));
    assert.deepEqual(leftovers, []);
  });
});

test("a failed rename removes its temporary file", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-001", title: "First", objective: "x" }]));
    // A directory in place of TASKS.md makes the rename onto it fail.
    const targetPath = projectFile(root, "TASKS.md");
    fs.rmSync(targetPath, { force: true });
    fs.mkdirSync(targetPath);
    const result = run(root, "set", "--root", root, "DM-001", "doing");
    assert.notEqual(result.code, 0, result.out);
    const leftovers = fs.readdirSync(projectFile(root)).filter((name) => /\.tmp$/.test(name));
    assert.deepEqual(leftovers, []);
  });
});

// ---------- schema 2.2: add, edit, drop, split, next, show, results, dependencies, requirements ----------

function readTask(root, id) {
  return readJsonFile(projectFile(root, "tasks", `${id}.json`));
}

function importSample(dir, root, rows = SAMPLE_ROWS) {
  const imported = run(root, "import", "--root", root, writeRows(dir, rows));
  assert.equal(imported.code, 0, imported.out);
}

// The 2.1 shape of a 2.2 task: no parent_id and no criterion results.
function downgradeTo21(task) {
  const tracking = { ...task.tracking };
  delete tracking.parent_id;
  const criteria = task.acceptance_criteria.map(({ result, ...criterion }) => criterion);
  return { ...task, schema_version: "2.1", tracking, acceptance_criteria: criteria };
}

test("2.1 task files are read as 2.3 and written back as 2.3", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    for (const row of SAMPLE_ROWS) writeJsonFile(projectFile(root, "tasks", `${row.id}.json`), downgradeTo21(readTask(root, row.id)));
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
    assert.equal(run(root, "set", "--root", root, "DM-003", "doing").code, 0);
    const migrated = readTask(root, "DM-003");
    assert.equal(migrated.schema_version, "2.3");
    assert.equal(migrated.tracking.parent_id, null);
    assert.equal(migrated.acceptance_criteria[0].result, null);
    // A task that was done before 2.2 has no results to show: "not_recorded", and check accepts it.
    assert.equal(readTask(root, "DM-001").schema_version, "2.1");
    assert.match(run(root, "show", "--root", root, "DM-001").out, /AC-001 \[not_recorded\]/);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("a 2.1 task with tracking.execution_history.max_attempts passes check after build", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const taskPath = projectFile(root, "tasks", "DM-003.json");
    const old = downgradeTo21(readTask(root, "DM-003"));
    old.tracking.execution_history = { ...old.tracking.execution_history, max_attempts: 3 };
    writeJsonFile(taskPath, { ...old, schema_version: "2.1" });
    const built = run(root, "build", "--root", root);
    assert.equal(built.code, 0, built.out);
    assert.equal("max_attempts" in readTask(root, "DM-003").tracking.execution_history, false);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
  });
});

test("build reports a customised fixed block of a 2.2 file and stays silent for an unmodified one", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const template = readTemplate();
    const customised = { ...readTask(root, "DM-003"), schema_version: "2.2", execution: structuredClone(template.execution), output: template.output };
    customised.execution.failure_handling.retry_policy.max_attempts = 9;
    writeJsonFile(projectFile(root, "tasks", "DM-003.json"), customised);
    // An untouched 2.2 file carries the 2.2 wording of the texts the template changed since: three in 2.3, then the
    // ambiguity policy and the implementation rules of the task rules.
    const execution22 = structuredClone(template.execution);
    execution22.workflow.find((step) => step.step === "report").action = "Produce the required structured execution report with verification evidence.";
    execution22.failure_handling.ambiguity_policy =
      "Use explicit requirements and repository evidence. Do not invent requirements. Report unresolved material ambiguities that prevent correct implementation.";
    const output22 = structuredClone(template.output);
    output22.format = "json";
    output22.reporting_rules[0] = "Return valid JSON without additional Markdown formatting.";
    const rules22 = [
      "Inspect the existing implementation before modifying files.",
      "Prefer existing abstractions, components, and dependencies.",
      "Implement the smallest complete change satisfying all requirements.",
      "Follow existing error-handling, asynchronous programming, and dependency-injection conventions where applicable.",
      "Avoid speculative functionality and unsupported assumptions.",
      "Avoid unnecessary abstractions and complexity.",
      "Keep changes directly related to the task objective.",
    ];
    const task22 = readTask(root, "DM-001");
    const unmodified = {
      ...task22,
      schema_version: "2.2",
      implementation: { ...task22.implementation, rules: rules22 },
      execution: execution22,
      output: output22,
    };
    writeJsonFile(projectFile(root, "tasks", "DM-001.json"), unmodified);
    // Reads stay silent: only a command that writes the file reports what it drops.
    for (const command of [["show", "DM-001"], ["show", "DM-003"], ["check"]]) {
      const read = run(root, ...command.slice(0, 1), "--root", root, ...command.slice(1));
      assert.doesNotMatch(read.out, /differed/, `${command.join(" ")}: ${read.out}`);
    }
    const built = run(root, "build", "--root", root);
    assert.equal(built.code, 0, built.out);
    assert.match(built.out, /DM-003: execution differed from the template and was dropped/);
    assert.doesNotMatch(built.out, /DM-001: .*differed/);
    assert.doesNotMatch(built.out, /DM-003: output differed/);
  });
});

test("add creates one task from options and rebuilds the index", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const added = run(
      root, "add", "--root", root, "DM-005", "--title", "Fifth", "--objective", "Do the fifth thing.",
      "--depends-on", "DM-003, DM-004", "--files", "src\\fifth.mjs=the code", "--files", "tests/fifth.test.mjs=its test",
      "--criteria", "Fifth works.", "--criteria", "Fifth is tested.", "--verify", "unit_test",
      "--requirements", "FR-009=Fifth does the thing.", "--requirements", "BR-002=Never negative.", "--requirements", "Plain text.",
    );
    assert.equal(added.code, 0, added.out);
    const task = readTask(root, "DM-005");
    assert.equal(task.schema_version, "2.3");
    assert.equal(task.tracking.execution_order, 50);
    assert.equal(task.tracking.status, "todo");
    assert.deepEqual(task.tracking.depends_on, ["DM-003", "DM-004"]);
    assert.deepEqual(task.context.relevant_files, [
      { path: "src/fifth.mjs", purpose: "the code" },
      { path: "tests/fifth.test.mjs", purpose: "its test" },
    ]);
    assert.deepEqual(task.acceptance_criteria.map((item) => [item.id, item.verification_method]), [["AC-001", "unit_test"], ["AC-002", "unit_test"]]);
    assert.deepEqual(task.requirements.functional.map((item) => item.id), ["FR-009", "FR-L002"]);
    assert.deepEqual(task.acceptance_criteria[0].requirement_ids, ["FR-009", "FR-L002"]);
    assert.deepEqual(task.requirements.business_rules.map((item) => item.id), ["BR-002"]);
    assert.ok(readJsonFile(projectFile(root, "tasks", "index.json")).tasks.some((item) => item.task_id === "DM-005"));
    assert.match(fs.readFileSync(projectFile(root, "TASKS.md"), "utf8"), /\*\*DM-005\*\*/);
    assert.equal(run(root, "check", "--root", root).code, 0);
    assert.equal(run(root, "add", "--root", root, "DM-006", "--title", "Sixth", "--objective", "x", "--order", "55.5").code, 0);
    assert.equal(readTask(root, "DM-006").tracking.execution_order, 55.5);
  });
});

test("add refuses a taken id, a bad dependency, a bad option and writes nothing then", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const base = ["add", "--root", root];
    const cases = [
      [[...base, "DM-003", "--title", "T", "--objective", "O"], /DM-003 already exists/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--depends-on", "DM-404"], /depends_on unknown task DM-404/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--depends-on", "DM-009"], /depends_on itself/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--order", "soon"], /--order must be a number/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--files", "no-purpose"], /use path=purpose/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--verify", "unit_test"], /--verify needs --criteria/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--requirements", "NFR-001=fast"], /only FR- and BR- IDs/],
      [[...base, "DM:009", "--title", "T", "--objective", "O"], /not a safe file name/],
      [[...base, "DM-009", "--title", "T"], /needs --title and --objective/],
      [[...base, "DM-009", "--title", "T", "--objective", "O", "--depends-on", "DM-001", "--no-depends-on"], /exclude each other/],
    ];
    for (const [args, pattern] of cases) {
      const result = run(root, ...args);
      assert.equal(result.code, 1, args.join(" "));
      assert.match(result.out, pattern, args.join(" "));
    }
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("edit changes content fields and never the status", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    assert.equal(run(root, "set", "--root", root, "DM-003", "doing").code, 0);
    const edited = run(
      root, "edit", "--root", root, "DM-003", "--title", "New title", "--objective", "New objective.", "--order", "35",
      "--depends-on", "DM-001", "--files", "src/a.mjs=code", "--criteria", "It works.", "--verify", "integration_test",
      "--requirements", "FR-004=Does it.",
    );
    assert.equal(edited.code, 0, edited.out);
    const task = readTask(root, "DM-003");
    assert.equal(task.task.title, "New title");
    assert.equal(task.task.objective, "New objective.");
    assert.equal(task.tracking.execution_order, 35);
    assert.equal(task.tracking.status, "doing");
    assert.deepEqual(task.tracking.depends_on, ["DM-001"]);
    assert.deepEqual(task.context.relevant_files, [{ path: "src/a.mjs", purpose: "code" }]);
    assert.deepEqual(task.acceptance_criteria[0], {
      id: "AC-001", requirement_ids: ["FR-004"], description: "It works.", verification_method: "integration_test", result: null,
    });
    assert.deepEqual(task.requirements.functional, [{ id: "FR-004", description: "Does it." }]);
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).tasks.find((item) => item.task_id === "DM-003").title, "New title");
    assert.equal(run(root, "check", "--root", root).code, 0);

    const cleared = run(root, "edit", "--root", root, "DM-003", "--no-depends-on");
    assert.equal(cleared.code, 0, cleared.out);
    assert.deepEqual(readTask(root, "DM-003").tracking.depends_on, []);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

// R4-SCTASKS-02
test("edit --objective also changes the requirement, criterion and scope that were copied from the old objective", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const oldText = "Store dates as local time.";
    const add = (id, ...extra) => {
      const added = run(root, "add", "--root", root, id, "--title", "Dates", "--objective", oldText, ...extra);
      assert.equal(added.code, 0, added.out);
    };
    const edit = (id, ...extra) => run(root, "edit", "--root", root, id, "--objective", "Store dates as UTC.", ...extra);
    add("DM-005");
    assert.equal(run(root, "set", "--root", root, "DM-005", "todo", "--result", "AC-001=pass:old check").code, 0);
    const edited = edit("DM-005");
    assert.equal(edited.code, 0, edited.out);
    assert.match(edited.out, /DM-005 edited: objective \(also in FR-L001, AC-001, in_scope\)/);
    const task = readTask(root, "DM-005");
    assert.equal(JSON.stringify(task).includes(oldText), false, JSON.stringify(task));
    assert.equal(task.requirements.functional[0].description, "Store dates as UTC.");
    assert.equal(task.acceptance_criteria[0].description, "Store dates as UTC.");
    assert.equal(task.acceptance_criteria[0].result, null, "the old result was for the old text");
    assert.deepEqual(task.constraints.scope.in_scope, ["Store dates as UTC."]);

    // content of its own stays, and so does an ID of REQUIREMENTS.md that repeats the objective
    add("DM-006", "--requirements", `FR-001=${oldText}`, "--requirements", "Read old dates too.", "--criteria", "Dates end in Z.");
    assert.equal(run(root, "set", "--root", root, "DM-006", "todo", "--result", "AC-001=pass:seen").code, 0);
    assert.equal(edit("DM-006").code, 0);
    const own = readTask(root, "DM-006");
    assert.deepEqual(own.requirements.functional, [{ id: "FR-001", description: oldText }, { id: "FR-L002", description: "Read old dates too." }]);
    assert.equal(own.acceptance_criteria[0].description, "Dates end in Z.");
    assert.equal(own.acceptance_criteria[0].result.status, "pass");

    // a done task's criterion cannot change, so an objective it repeats cannot either
    add("DM-007");
    assert.equal(run(root, "set", "--root", root, "DM-007", "done", "--result", "AC-001=pass:seen").code, 0);
    const before = snapshot(projectFile(root));
    const refused = edit("DM-007");
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /DM-007 is done: its criteria cannot change, and AC-001 repeats the objective/);
    assert.deepEqual(snapshot(projectFile(root)), before);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("edit says how many entries a replaced list had and has, and keeps the method its criteria share", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const criterion = (description, method) => ({ description, verification_method: method });
    importSample(dir, root, [
      {
        id: "DM-001", title: "Shared", objective: "x", fr: ["One.", "Two."], br: ["Rule."],
        files: [{ path: "a.mjs", purpose: "code" }, { path: "b.mjs", purpose: "code" }],
        ac: [criterion("A.", "unit_test"), criterion("B.", "unit_test"), criterion("C.", "unit_test")],
      },
      { id: "DM-002", title: "Mixed", objective: "x", ac: [criterion("A.", "unit_test"), criterion("B.", "e2e_test")] },
    ]);
    const edit = (...args) => run(root, "edit", "--root", root, ...args);
    const edited = edit("DM-001", "--title", "New", "--criteria", "A, better.", "--files", "a.mjs=code", "--requirements", "One only.");
    assert.equal(edited.code, 0, edited.out);
    assert.match(edited.out, /^DM-001 edited: title, files 2 -> 1, requirements 3 -> 2, criteria 3 -> 1$/m);
    const methods = (id) => readTask(root, id).acceptance_criteria.map((item) => item.verification_method);
    assert.deepEqual(methods("DM-001"), ["unit_test"], "no --verify: the method all old criteria share");
    assert.match(edit("DM-001", "--criteria", "A.", "--criteria", "B.", "--verify", "benchmark").out, /criteria 1 -> 2/);
    assert.deepEqual(methods("DM-001"), ["benchmark", "benchmark"]);
    assert.equal(edit("DM-002", "--criteria", "A.").code, 0);
    assert.deepEqual(methods("DM-002"), ["source_inspection"], "no shared method: the default");
  });
});

test("edit refuses unknown ids, bad dependencies, empty edits and a done task's criteria, and changes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const cases = [
      [["DM-404", "--title", "x"], /no task file/],
      [["DM-003"], /edit needs/],
      [["DM-003", "--depends-on", "DM-404"], /depends_on unknown task DM-404/],
      [["DM-003", "--depends-on", "DM-003"], /depends_on itself/],
      [["DM-003", "--depends-on", "DM-004"], /dependency cycle: DM-003 -> DM-004 -> DM-003/],
      [["DM-003", "--depends-on", "DM-004", "--no-depends-on"], /exclude each other/],
      [["DM-004", "--order", "20"], /depends_on DM-003, which is ordered later/],
      [["DM-003", "--title", "  "], /--title must not be empty/],
      [["DM-001", "--criteria", "Changed."], /DM-001 is done: its criteria cannot change/],
      [["DM-003", "--requirements", "NFR-001=x"], /only FR- and BR- IDs/],
    ];
    for (const [args, pattern] of cases) {
      const result = run(root, "edit", "--root", root, ...args);
      assert.equal(result.code, 1, args.join(" "));
      assert.match(result.out, pattern, args.join(" "));
    }
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("drop sets the dropped status, frees its dependants and covers nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    assert.equal(run(root, "drop", "--root", root, "DM-003").code, 1);
    const dropped = run(root, "drop", "--root", root, "DM-003", "--reason", "not needed");
    assert.equal(dropped.code, 0, dropped.out);
    const task = readTask(root, "DM-003");
    assert.equal(task.tracking.status, "dropped");
    assert.equal(task.tracking.execution_history.resume_note, "dropped: not needed");
    assert.equal(run(root, "check", "--root", root).code, 0);
    // DM-004 waited for DM-003; a dropped task no longer holds it back.
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_task_id, "DM-004");
    const markdown = fs.readFileSync(projectFile(root, "TASKS.md"), "utf8");
    assert.match(markdown, /\[-\] \*\*DM-003\*\* Next thing \(dropped\)/);
    assert.match(markdown, /Dropped: 1/);
    assert.match(markdown, /Open: 2 · Done: 1/);
    assert.equal(run(root, "set", "--root", root, "DM-004", "doing").code, 0);

    assert.match(run(root, "drop", "--root", root, "DM-003", "--reason", "again").out, /already dropped/);
    assert.match(run(root, "drop", "--root", root, "DM-001", "--reason", "late").out, /done task cannot be dropped/);
    assert.match(run(root, "set", "--root", root, "DM-003", "todo").out, /is dropped/);
    assert.match(run(root, "edit", "--root", root, "DM-003", "--title", "x").out, /is dropped/);
    assert.match(run(root, "drop", "--root", root, "DM-404", "--reason", "x").out, /no task file/);
  });
});

test("split imports subtasks below the parent and makes the parent the integration step", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const rows = [
      { id: "DM-003-a", title: "Interface", objective: "Write the interface." },
      { id: "DM-003-b", title: "Implementation", objective: "Implement it.", depends_on: ["DM-003-a"] },
    ];
    const split = run(root, "split", "--root", root, "DM-003", writeRows(dir, rows));
    assert.equal(split.code, 0, split.out);
    const first = readTask(root, "DM-003-a");
    const second = readTask(root, "DM-003-b");
    assert.equal(first.tracking.parent_id, "DM-003");
    assert.equal(second.tracking.parent_id, "DM-003");
    assert.ok(first.tracking.execution_order < second.tracking.execution_order);
    assert.ok(second.tracking.execution_order < readTask(root, "DM-003").tracking.execution_order);
    assert.ok(first.tracking.execution_order > readTask(root, "DM-002").tracking.execution_order);
    assert.deepEqual(readTask(root, "DM-003").tracking.depends_on, ["DM-003-a", "DM-003-b"]);
    assert.equal(readTask(root, "DM-003").tracking.status, "todo");
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_task_id, "DM-003-a");
    assert.equal(run(root, "check", "--root", root).code, 0);
    assert.equal(run(root, "set", "--root", root, "DM-003", "doing").code, 1);
  });
});

test("split refuses a taken id, a bad order, a dependency on the parent and a closed parent, and writes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const cases = [
      ["DM-003", [{ id: "DM-004", title: "T", objective: "O" }], /DM-004 already exists/],
      ["DM-003", [{ id: "DM-003-a", title: "T", objective: "O", order: 31 }], /must be below DM-003's order 30/],
      ["DM-003", [{ id: "DM-003-a", title: "T", objective: "O", depends_on: ["DM-003"] }], /dependency cycle: DM-003 -> DM-003-a -> DM-003/],
      ["DM-003", [{ id: "DM-003-a", title: "T", objective: "O", depends_on: ["DM-404"] }], /depends_on unknown task DM-404/],
      ["DM-003", [{ id: "DM-003-a", title: "T", objective: "O" }, { id: "DM-003-a", title: "T", objective: "O" }], /duplicate id DM-003-a/],
      ["DM-003", [], /holds no rows/],
      ["DM-003", [{ id: "DM-003-a", title: "T" }], /needs id, title and objective/],
      ["DM-001", [{ id: "DM-001-a", title: "T", objective: "O" }], /DM-001 is done: it cannot be split/],
      ["DM-404", [{ id: "DM-404-a", title: "T", objective: "O" }], /no task file/],
    ];
    for (const [parentId, rows, pattern] of cases) {
      const result = run(root, "split", "--root", root, parentId, writeRows(dir, rows));
      assert.equal(result.code, 1, parentId);
      assert.match(result.out, pattern);
    }
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("next prints the resume task and show prints one task's details", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      { id: "DM-001", title: "First", objective: "Do first.", files: [{ path: "src/a.mjs", purpose: "code" }], commands: [{ command: "npm run lint", purpose: "lint" }] },
      { id: "DM-002", title: "Second", objective: "Do second.", depends_on: ["DM-001"] },
    ];
    importSample(dir, root, rows);
    const next = run(root, "next", "--root", root);
    assert.equal(next.code, 0, next.out);
    assert.match(next.out, /next task: DM-001 First/);
    assert.match(next.out, /objective: Do first\./);
    assert.match(next.out, /file: tasks\/DM-001\.json/);

    const shown = run(root, "show", "--root", root, "DM-002");
    assert.equal(shown.code, 0, shown.out);
    assert.match(shown.out, /^DM-002 Second/);
    assert.match(shown.out, /status: todo \(order 20\)/);
    assert.match(shown.out, /depends_on: DM-001 \(todo\)/);
    assert.match(shown.out, /AC-001 \[no result\] Do second\./);
    const shownFirst = run(root, "show", "--root", root, "DM-001").out;
    assert.match(shownFirst, /- src\/a\.mjs - code/);
    assert.match(shownFirst, /- npm run lint - lint/);
    assert.match(shownFirst, /- npm test - tests/);
    assert.match(run(root, "show", "--root", root, "DM-404").out, /no task file/);

    assert.equal(run(root, "set", "--root", root, "DM-001", "done", "--result", "AC-001=pass:ok").code, 0);
    assert.equal(run(root, "set", "--root", root, "DM-002", "done", "--result", "AC-001=pass:ok").code, 0);
    assert.match(run(root, "next", "--root", root).out, /all tasks are done/);
    assert.match(run(root, "show", "--root", root, "DM-001").out, /AC-001 \[pass: ok\]/);
  });
});

test("set done stores a result per criterion and check requires them", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      {
        id: "DM-001",
        title: "Two criteria",
        objective: "x",
        ac: [
          { description: "First.", verification_method: "unit_test" },
          { description: "Second.", verification_method: "benchmark" },
        ],
      },
    ];
    importSample(dir, root, rows);
    const none = run(root, "set", "--root", root, "DM-001", "done");
    assert.equal(none.code, 1);
    assert.match(none.out, /done needs a result for AC-001, AC-002/);
    const partial = run(root, "set", "--root", root, "DM-001", "done", "--result", "AC-001=pass:ran it");
    assert.equal(partial.code, 1);
    assert.match(partial.out, /done needs a result for AC-002/);
    const failing = run(root, "set", "--root", root, "DM-001", "done", "--result", "AC-001=pass:ran it", "--result", "AC-002=fail:too slow");
    assert.equal(failing.code, 1);
    assert.match(failing.out, /AC-002 failed, so the task is not done/);
    assert.equal(readTask(root, "DM-001").tracking.status, "todo");

    // A failing result can be stored on a task that is not done.
    assert.equal(run(root, "set", "--root", root, "DM-001", "blocked", "--result", "AC-002=fail:too slow").code, 0);
    assert.deepEqual(readTask(root, "DM-001").acceptance_criteria[1].result, { status: "fail", evidence: "too slow" });

    const passed = run(root, "set", "--root", root, "DM-001", "done", "--result", "AC-001=pass:ran it", "--result", 'AC-002=pass:"0.8 s, under 1 s"');
    assert.equal(passed.code, 0, passed.out);
    assert.deepEqual(readTask(root, "DM-001").acceptance_criteria.map((item) => item.result), [
      { status: "pass", evidence: "ran it" },
      { status: "pass", evidence: "0.8 s, under 1 s" },
    ]);
    assert.equal(run(root, "check", "--root", root).code, 0);

    // Hand-removing a result from a done task is a check problem; leaving done clears the results.
    const filePath = projectFile(root, "tasks", "DM-001.json");
    const task = readJsonFile(filePath);
    task.acceptance_criteria[0].result = null;
    writeJsonFile(filePath, task);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /AC-001 has no result, but the task is done/);
    task.acceptance_criteria[0].result = { status: "fail", evidence: "x" };
    writeJsonFile(filePath, task);
    assert.match(run(root, "check", "--root", root).out, /AC-001 failed, but the task is done/);
    assert.equal(run(root, "set", "--root", root, "DM-001", "todo").code, 0);
    assert.deepEqual(readTask(root, "DM-001").acceptance_criteria.map((item) => item.result), [null, null]);
  });
});

test("set refuses malformed results and criteria the task does not have", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "DM-001", title: "One", objective: "x" }]);
    const before = snapshot(projectFile(root));
    const cases = [
      [["AC-001"], /malformed/],
      [["AC-001=maybe:x"], /malformed/],
      [["AC-001=pass"], /malformed/],
      [["AC-001=pass:"], /malformed/],
      [['AC-001=pass:""'], /malformed/],
      [["AC-009=pass:x"], /AC-009 is not a criterion of this task/],
      [["AC-001=pass:x", "AC-001=fail:y"], /names AC-001 twice/],
    ];
    for (const [resultValues, pattern] of cases) {
      const args = ["set", "--root", root, "DM-001", "done"];
      resultValues.forEach((value) => args.push("--result", value));
      const result = run(root, ...args);
      assert.equal(result.code, 1, resultValues.join(" "));
      assert.match(result.out, pattern);
    }
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("set doing and done refuse an open dependency unless --force", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    for (const status of ["doing", "done"]) {
      const refused = run(root, "set", "--root", root, "DM-004", status, "--result", "AC-001=pass:ok");
      assert.equal(refused.code, 1, status);
      assert.match(refused.out, /depends on DM-003, which is not done \(use --force/);
    }
    assert.equal(readTask(root, "DM-004").tracking.status, "todo");
    // Other statuses are not held back.
    assert.equal(run(root, "set", "--root", root, "DM-004", "blocked", "--error", "waiting").code, 0);
    assert.equal(run(root, "set", "--root", root, "DM-004", "doing", "--force").code, 0);
    assert.equal(readTask(root, "DM-004").tracking.status, "doing");
    assert.equal(run(root, "set", "--root", root, "DM-003", "done", "--result", "AC-001=pass:ok").code, 0);
    assert.equal(run(root, "set", "--root", root, "DM-004", "done", "--result", "AC-001=pass:ok").code, 0);
  });
});

test("check reports dependency cycles, self dependencies and a dependency on a later-ordered task", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      { id: "DM-001", title: "A", objective: "x" },
      { id: "DM-002", title: "B", objective: "x" },
      { id: "DM-003", title: "C", objective: "x" },
    ]);
    assert.equal(run(root, "check", "--root", root).code, 0);
    const change = (id, edit) => {
      const task = readTask(root, id);
      edit(task);
      writeJsonFile(projectFile(root, "tasks", `${id}.json`), task);
    };
    change("DM-001", (task) => (task.tracking.depends_on = ["DM-002"]));
    change("DM-002", (task) => (task.tracking.depends_on = ["DM-003"]));
    change("DM-003", (task) => (task.tracking.depends_on = ["DM-001", "DM-003"]));
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /dependency cycle: DM-001 -> DM-002 -> DM-003 -> DM-001/);
    assert.match(checked.out, /tasks\/DM-003\.json: depends_on itself/);
    assert.match(checked.out, /tasks\/DM-001\.json: depends_on DM-002, which is ordered later/);
    assert.match(checked.out, /tasks\/DM-002\.json: depends_on DM-003, which is ordered later/);
    assert.doesNotMatch(checked.out, /tasks\/DM-003\.json: depends_on DM-001, which is ordered later/);
  });
});

const REQUIREMENTS_TEXT = [
  "# Requirements",
  "| ID | Requirement | Source | Verification |",
  "|---|---|---|---|",
  "| FR-001 | Shows the list. | owner 2026-11-24 | unit_test |",
  "| **FR-002** | Sorts the list. | docs/spec.md | `unit_test`, e2e_test |",
  "| FR-003 | Exports the list. | owner | dropped: not needed |",
  "| ID | Category | Requirement | Target | Verification |",
  "|---|---|---|---|---|",
  "| NFR-001 | performance | Renders fast. | <= 200 ms | benchmark |",
  "| NFR-002 | accessibility | Usable. | WCAG 2.2 AA | manual_verification |",
  "| ID | Rule | Source | Verification |",
  "|---|---|---|---|",
  "| BR-001 | Never negative. | owner | unit_test |",
  "| ID | Case | Expected behaviour | Guards | Verification |",
  "|---|---|---|---|---|",
  "| EC-001 | Empty list | Shows a hint | FR-001 | unit_test |",
  "| ID | Assumption |",
  "|---|---|",
  "| A-001 | anything goes here |",
  "",
].join("\n");

let requirementsProjectCount = 0;

function runRequirements(dir, text) {
  requirementsProjectCount += 1;
  const root = makeProject(path.join(dir, `repo-${requirementsProjectCount}`));
  fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), text);
  return run(root, "requirements", "--root", root);
}

test("requirements accepts the skill's table format, including dropped rows and bold IDs", () => {
  withTempDir((dir) => {
    const result = runRequirements(dir, REQUIREMENTS_TEXT);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /ok: 7 requirement row\(s\) checked/);
    const root = makeProject(path.join(dir, "empty"));
    assert.match(run(root, "requirements", "--root", root).out, /REQUIREMENTS\.md not found/);
  });
});

test("requirements reports each broken rule with its line", () => {
  withTempDir((dir) => {
    const broken = REQUIREMENTS_TEXT
      .replace("| FR-001 | Shows the list. | owner 2026-11-24 | unit_test |", "| FR-001 | Shows the list. |  | unit_test |")
      .replace("| **FR-002** |", "| FR-001 |")
      .replace("| NFR-001 | performance | Renders fast. | <= 200 ms | benchmark |", "| NFR-001 | performance | Renders fast. | fast | benchmark |")
      .replace("| NFR-002 | accessibility | Usable. | WCAG 2.2 AA | manual_verification |", "| NFR-02 | accessibility | Usable. | 1 s | testing |")
      .replace("| BR-001 | Never negative. | owner | unit_test |", "| BR-001 | Never negative. | owner |  |")
      .replace("| EC-001 | Empty list | Shows a hint | FR-001 | unit_test |", "| EC-001 | Empty list | Shows a hint | FR-099 | unit_test |\n| EC-002 | Null | Rejected | none | unit_test |");
    const result = runRequirements(dir, broken);
    assert.equal(result.code, 1);
    assert.match(result.out, /REQUIREMENTS\.md:4: FR-001 has no source/);
    assert.match(result.out, /REQUIREMENTS\.md:5: FR-001 is already used on line 4/);
    assert.match(result.out, /REQUIREMENTS\.md:9: NFR-001 needs a measurable target/);
    assert.match(result.out, /REQUIREMENTS\.md:10: NFR-02 is not a well-formed NFR-### ID/);
    assert.match(result.out, /REQUIREMENTS\.md:10: NFR-02 verification "testing" is not one of unit_test/);
    assert.match(result.out, /REQUIREMENTS\.md:13: BR-001 has no verification method/);
    assert.match(result.out, /REQUIREMENTS\.md:16: EC-001 guards FR-099, which is not a row of REQUIREMENTS\.md/);
    assert.match(result.out, /REQUIREMENTS\.md:17: EC-002 guards no functional requirement/);
    assert.match(result.out, /8 problem\(s\)/);
    const wrongTable = runRequirements(dir, "| ID | Requirement | Source | Verification |\n|---|---|---|---|\n| BR-001 | Wrong table. | owner | unit_test |\n");
    assert.match(wrongTable.out, /BR-001 is not a well-formed FR-### ID/);
    assert.match(runRequirements(dir, "# Nothing here\n").out, /no requirement rows found/);
  });
});

test("requirements and coverage read the same REQUIREMENTS.md", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), COVERAGE_REQUIREMENTS);
    assert.match(run(root, "coverage", "--root", root).out, /FR-001: no task covers it/);
    const requirements = run(root, "requirements", "--root", root);
    assert.equal(requirements.code, 0, requirements.out);
    assert.match(requirements.out, /ok: 5 requirement row\(s\) checked/);
  });
});

// ---------- fix round: split, edit scope, ids, import orders ----------

test("split keeps the parent's own prerequisites and gives them to every subtask", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      { id: "DM-001", title: "A", objective: "x" },
      { id: "DM-002", title: "B", objective: "x", depends_on: ["DM-001"] },
      { id: "DM-003", title: "Parent", objective: "x", depends_on: ["DM-002"] },
    ]);
    const rows = [
      { id: "DM-003-a", title: "One", objective: "x" },
      { id: "DM-003-b", title: "Two", objective: "x", depends_on: ["DM-003-a", "DM-002"] },
    ];
    const split = run(root, "split", "--root", root, "DM-003", writeRows(dir, rows));
    assert.equal(split.code, 0, split.out);
    assert.deepEqual(readTask(root, "DM-003").tracking.depends_on, ["DM-002", "DM-003-a", "DM-003-b"]);
    assert.deepEqual(readTask(root, "DM-003-a").tracking.depends_on, ["DM-002"]);
    assert.deepEqual(readTask(root, "DM-003-b").tracking.depends_on, ["DM-002", "DM-003-a"]);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("split sends a doing parent back to todo, and next skips a doing task that waits for a dependency", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    assert.equal(run(root, "set", "--root", root, "DM-003", "doing").code, 0);
    const rows = [{ id: "DM-003-a", title: "One", objective: "x" }];
    assert.equal(run(root, "split", "--root", root, "DM-003", writeRows(dir, rows)).code, 0);
    assert.equal(readTask(root, "DM-003").tracking.status, "todo");
    assert.match(run(root, "next", "--root", root).out, /next task: DM-003-a/);

    // A forced doing task whose dependency is still open is not the resume point.
    assert.equal(run(root, "set", "--root", root, "DM-004", "doing", "--force").code, 0);
    assert.match(run(root, "next", "--root", root).out, /next task: DM-003-a/);
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_task_id, "DM-003-a");
  });
});

test("a second split of the same parent gets orders between the first subtasks and the parent", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const first = [{ id: "DM-003-a", title: "One", objective: "x" }, { id: "DM-003-b", title: "Two", objective: "x" }];
    const second = [{ id: "DM-003-c", title: "Three", objective: "x" }, { id: "DM-003-d", title: "Four", objective: "x" }];
    assert.equal(run(root, "split", "--root", root, "DM-003", writeRows(dir, first)).code, 0);
    const secondPath = path.join(dir, "second.json");
    fs.writeFileSync(secondPath, JSON.stringify(second));
    assert.equal(run(root, "split", "--root", root, "DM-003", secondPath).code, 0);
    const orders = ["DM-002", "DM-003-a", "DM-003-b", "DM-003-c", "DM-003-d", "DM-003"].map((id) => readTask(root, id).tracking.execution_order);
    assert.deepEqual([...orders].sort((left, right) => left - right), orders);
    assert.equal(new Set(orders).size, orders.length);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("split fails clearly when there is no room below the parent", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    assert.equal(run(root, "add", "--root", root, "DM-009", "--title", "Tight", "--objective", "x", "--order", "29.9999").code, 0);
    const before = snapshot(projectFile(root));
    const rows = [{ id: "DM-003-a", title: "One", objective: "x" }];
    const result = run(root, "split", "--root", root, "DM-003", writeRows(dir, rows));
    assert.equal(result.code, 1);
    assert.match(result.out, /no room for 1 subtask\(s\) between orders 29\.9999 and 30/);
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("edit checks the tasks that depend on the edited one", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const result = run(root, "edit", "--root", root, "DM-003", "--order", "50");
    assert.equal(result.code, 1);
    assert.match(result.out, /tasks\/DM-004\.json: depends_on DM-003, which is ordered later/);
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("edit --requirements drops removed IDs from the criteria and keeps the results", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      {
        id: "DM-001",
        title: "Requirements",
        objective: "x",
        status: "done",
        fr: [{ id: "FR-001", description: "One." }, { id: "FR-002", description: "Two." }],
        ac: [
          { description: "Both.", verification_method: "unit_test", requirement_ids: ["FR-001", "FR-002"] },
          { description: "Only the first.", verification_method: "unit_test", requirement_ids: ["FR-001"] },
        ],
      },
    ];
    importSample(dir, root, rows);
    const edited = run(root, "edit", "--root", root, "DM-001", "--requirements", "FR-002=Two, kept.");
    assert.equal(edited.code, 0, edited.out);
    const task = readTask(root, "DM-001");
    assert.deepEqual(task.requirements.functional.map((item) => item.id), ["FR-002"]);
    assert.deepEqual(task.acceptance_criteria.map((item) => item.requirement_ids), [["FR-002"], ["FR-002"]]);
    assert.deepEqual(task.acceptance_criteria.map((item) => item.result.status), ["not_recorded", "not_recorded"]);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("task IDs that differ only in case are the same ID", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const duplicate = run(root, "import", "--root", root, writeRows(dir, [{ id: "DM-009", title: "A", objective: "x" }, { id: "dm-009", title: "B", objective: "x" }]));
    assert.equal(duplicate.code, 1);
    assert.match(duplicate.out, /duplicate id dm-009/);
    const exists = run(root, "import", "--root", root, writeRows(dir, [{ id: "dm-003", title: "A", objective: "x" }]));
    assert.equal(exists.code, 1);
    assert.match(exists.out, /the task is DM-003/);
    assert.match(run(root, "add", "--root", root, "dm-003", "--title", "A", "--objective", "x").out, /already exists/);
    const rows = [{ id: "dm-003-a", title: "A", objective: "x" }, { id: "DM-003-A", title: "B", objective: "x" }];
    assert.match(run(root, "split", "--root", root, "DM-003", writeRows(dir, rows)).out, /duplicate id DM-003-A/);
    assert.match(run(root, "split", "--root", root, "DM-003", writeRows(dir, [{ id: "dm-004", title: "A", objective: "x" }])).out, /already exists/);
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("a second import without orders continues after the highest existing order", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const more = [{ id: "DM-005", title: "Five", objective: "x" }, { id: "DM-006", title: "Six", objective: "x" }];
    const morePath = path.join(dir, "more.json");
    fs.writeFileSync(morePath, JSON.stringify(more));
    assert.equal(run(root, "import", "--root", root, morePath).code, 0);
    assert.equal(readTask(root, "DM-005").tracking.execution_order, 50);
    assert.equal(readTask(root, "DM-006").tracking.execution_order, 60);
  });
});

test("split refuses rows with status done and writes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(projectFile(root));
    const rows = [{ id: "DM-003-a", title: "One", objective: "x", status: "done" }];
    const result = run(root, "split", "--root", root, "DM-003", writeRows(dir, rows));
    assert.equal(result.code, 1);
    assert.match(result.out, /a subtask cannot start as done/);
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

test("split writes the parent before its subtasks", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const rows = [{ id: "DM-003-a", title: "One", objective: "x" }, { id: "DM-003-b", title: "Two", objective: "x" }];
    assert.equal(run(root, "split", "--root", root, "DM-003", writeRows(dir, rows)).code, 0);
    const modified = (id) => fs.statSync(projectFile(root, "tasks", `${id}.json`)).mtimeMs;
    // File times can tie, but the parent is never newer than a subtask.
    assert.ok(modified("DM-003") <= modified("DM-003-a"));
    assert.ok(modified("DM-003") <= modified("DM-003-b"));
  });
});

// ---------- audit 3: row fields, locking, labels, stored notes, broken files, fixed texts, pipes, commits ----------

function runWithEnv(cwd, extraEnv, ...args) {
  const result = spawnSync(process.execPath, [TOOL, ...args], {
    cwd,
    encoding: "utf8",
    timeout: COMMAND_TIMEOUT_MS,
    env: { ...process.env, TZ: "UTC", ...extraEnv },
  });
  return { code: result.status, out: result.stdout + result.stderr };
}

function runAsync(cwd, ...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [TOOL, ...args], { cwd, env: { ...process.env, TZ: "UTC" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (out += chunk));
    child.on("close", (code) => resolve({ code, out }));
  });
}

function projectLockDir(root) {
  const hash = crypto.createHash("sha1").update(path.resolve(root).toLowerCase()).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), `agents-tasks-lock-${hash}`);
}

// What an agent may fill in for the three config.json fields whose values every new task copies.
const BAD_CONFIG_VALUES = [
  ["validation_commands", ["npm test"], /config\.json: validation_commands\[0\] must be \{"command"/],
  ["validation_commands", [{ command: "npm test", purpose: "tests" }, { command: "npm run lint" }], /config\.json: validation_commands\[1\]/],
  ["runtime_versions", { node: null }, /config\.json: runtime_versions must be an object of version texts/],
  ["runtime_versions", [{ name: "node", version: "24.11.0" }], /config\.json: runtime_versions must be/],
  ["stack", [{ name: "node", version: 24 }], /config\.json: stack\[0\] needs a name and a version text or null/],
];

test("check, import, add and split name config.json when a field every task copies has the wrong shape", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "A-1", title: "One", objective: "One." }]);
    const configPath = projectFile(root, "config.json");
    const goodConfig = readJsonFile(configPath);
    const rowsPath = writeRows(dir, [{ id: "A-2", title: "Two", objective: "Two." }]);
    for (const [field, value, message] of BAD_CONFIG_VALUES) {
      writeJsonFile(configPath, { ...goodConfig, [field]: value });
      const before = snapshot(root);
      const calls = [["check"], ["import", rowsPath], ["add", "A-2", "--title", "Two", "--objective", "Two."], ["split", "A-1", rowsPath]];
      for (const [command, ...args] of calls) {
        const result = run(root, command, "--root", root, ...args);
        assert.equal(result.code, 1, `${command} ${field}: ${result.out}`);
        assert.match(result.out, message, command);
        assert.doesNotMatch(result.out, /tasks\/A-/, command);
      }
      assert.deepEqual(snapshot(root), before);
    }
    // Shapes that import today stay accepted: no `required`, a stack item as a plain text or without a version.
    writeJsonFile(configPath, { ...goodConfig, validation_commands: [{ command: "npm test", purpose: "tests" }], stack: ["react", { name: "node" }], runtime_versions: {} });
    const imported = run(root, "import", "--root", root, rowsPath);
    assert.equal(imported.code, 0, imported.out);
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 0, checked.out);
  });
});

test("import and split refuse a row key that would be dropped silently, and write nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const before = snapshot(root);
    const misspelled = run(root, "import", "--root", root, writeRows(dir, [
      { id: "A-1", title: "One", objective: "One." },
      { id: "A-2", title: "Two", objective: "Two.", dependencies: ["A-1"], acceptance_criteria: [{ description: "c" }] },
    ]));
    assert.equal(misspelled.code, 1);
    assert.match(misspelled.out, /row 1: unknown field dependencies \(did you mean depends_on\?\)/);
    assert.deepEqual(snapshot(root), before);
    const other = run(root, "import", "--root", root, writeRows(dir, [{ id: "A-1", title: "One", objective: "One.", colour: "red" }]));
    assert.match(other.out, /row 0: unknown field colour; the fields are listed/);
    importSample(dir, root, [{ id: "A-1", title: "One", objective: "One." }]);
    const split = run(root, "split", "--root", root, "A-1", writeRows(dir, [{ id: "A-1a", title: "Part", objective: "Part.", criteria: ["x"] }]));
    assert.equal(split.code, 1);
    assert.match(split.out, /unknown field criteria \(did you mean ac\?\)/);
  });
});

test("every field of the Row fields list of skill project-tasks is accepted as a row key", () => {
  const skill = fs.readFileSync(path.join(REPO, "core", "skills", "project-tasks", "SKILL.md"), "utf8");
  const section = skill.split("## Row fields")[1].split("\n## ")[0];
  const names = new Set();
  for (const bullet of section.split("\n").filter((line) => line.startsWith("- "))) {
    // Names inside parentheses are the fields of a nested object; the sentence after the first full stop is prose.
    const list = bullet.split(/\.\s/)[0].replace(/\([^)]*\)/g, "");
    for (const match of list.matchAll(/`([a-z_]+)`/g)) names.add(match[1]);
  }
  assert.ok(names.size >= 35, `found ${names.size} names`);
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    for (const name of names) {
      const row = { id: "A-1", title: "One", objective: "One.", [name]: null };
      const result = run(root, "import", "--root", root, writeRows(dir, [row]), "--force");
      assert.doesNotMatch(result.out, /unknown field/, `${name}: ${result.out}`);
    }
  });
});

test("parallel set commands never leave TASKS.md or index.json stale", async () => {
  fs.mkdirSync(TEMP_BASE, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TEMP_BASE, "test-"));
  try {
    const root = makeProject(path.join(dir, "repo"));
    const ids = ["P-1", "P-2", "P-3", "P-4", "P-5", "P-6"];
    importSample(dir, root, ids.map((id) => ({ id, title: `Task ${id}`, objective: `Do ${id}.` })));
    for (const status of ["blocked", "todo", "blocked", "todo"]) {
      const results = await Promise.all(ids.map((id) => runAsync(root, "set", "--root", root, id, status, "--note", `to ${status}`)));
      results.forEach((result) => assert.equal(result.code, 0, result.out));
      const checked = run(root, "check", "--root", root);
      assert.equal(checked.code, 0, `after ${status}: ${checked.out}`);
      const index = readJsonFile(projectFile(root, "tasks", "index.json"));
      assert.deepEqual(index.tasks.map((task) => task.status), ids.map(() => status));
    }
    assert.equal(fs.existsSync(projectLockDir(root)), false, "the lock folder is removed after the last command");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a lock left by a dead process is taken over, a live one makes set give up without changing anything", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "L-1", title: "Lock", objective: "Lock." }]);
    const lockDir = projectLockDir(root);
    const deadChild = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
    const deadPid = Number(deadChild.stdout);
    fs.mkdirSync(lockDir);
    fs.writeFileSync(path.join(lockDir, "owner.json"), JSON.stringify({ pid: deadPid, startedAt: new Date().toISOString() }));
    try {
      const taken = run(root, "set", "--root", root, "L-1", "doing");
      assert.equal(taken.code, 0, taken.out);
      assert.equal(fs.existsSync(lockDir), false);

      fs.mkdirSync(lockDir);
      fs.writeFileSync(path.join(lockDir, "owner.json"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
      const before = snapshot(root);
      const blocked = runWithEnv(root, { TASKS_LOCK_WAIT_MS: "300" }, "set", "--root", root, "L-1", "blocked");
      assert.equal(blocked.code, 1);
      assert.match(blocked.out, /another tasks\.mjs run holds the project lock/);
      assert.deepEqual(snapshot(root), before);
      assert.equal(run(root, "next", "--root", root).code, 0, "a read-only command does not wait for the lock");
    } finally {
      fs.rmSync(lockDir, { recursive: true, force: true });
    }
  });
});

test("a project with no task says no tasks, not all done", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    assert.match(run(root, "next", "--root", root).out, /no tasks yet/);
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_label, "no tasks");
    assert.match(fs.readFileSync(projectFile(root, "TASKS.md"), "utf8"), /\*\*Resume:\*\* no tasks yet\./);
    assert.equal(run(root, "check", "--root", root).code, 0);
    importSample(dir, root, [{ id: "N-1", title: "One", objective: "One." }]);
    assert.equal(run(root, "set", "--root", root, "N-1", "done", "--result", "AC-001=pass:ok").code, 0);
    assert.equal(readJsonFile(projectFile(root, "tasks", "index.json")).resume_label, "all done");
  });
});

test("show and next print what a blocked task stored, and the guidance and scope of a task", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      {
        id: "S-1",
        title: "Stored",
        objective: "Store things.",
        guidance: ["Use the adapter interface"],
        out_of_scope: ["the old importer"],
        restricted_paths: ["secrets/"],
        nfr: [{ category: "performance", description: "Fast enough", target: "<= 200 ms", verification_method: "benchmark" }],
      },
    ]);
    assert.equal(run(root, "set", "--root", root, "S-1", "blocked", "--error", "tests failed on CI", "--note", "rerun after the fix", "--base", "1111111", "--branch", "feat").code, 0);
    const shown = run(root, "show", "--root", root, "S-1").out;
    assert.match(shown, /resume_note: rerun after the fix/);
    assert.match(shown, /last_error: tests failed on CI/);
    assert.match(shown, /git: base 1111111, branch feat/);
    assert.match(shown, /guidance:\n {2}- Use the adapter interface/);
    assert.match(shown, /out_of_scope:\n {2}- the old importer/);
    assert.match(shown, /restricted_paths:\n {2}- secrets\//);
    assert.match(shown, /requirements:\n {2}- NFR-L001 Fast enough/);
    const next = run(root, "next", "--root", root).out;
    assert.match(next, /blocked: S-1 Stored/);
    assert.match(next, /resume_note: rerun after the fix/);
    assert.match(next, /last_error: tests failed on CI/);
    // A fresh task shows none of the optional lines.
    importSample(dir, root, [{ id: "S-2", title: "Plain", objective: "Plain." }]);
    assert.doesNotMatch(run(root, "show", "--root", root, "S-2").out, /resume_note|last_error|guidance|out_of_scope|restricted_paths|requirements:|git:/);
  });
});

test("check lists every unreadable task file; the other commands name them all; show still works", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "B-1", title: "Good", objective: "Good." }]);
    fs.writeFileSync(projectFile(root, "tasks", "Z-1.json"), "{ broken");
    fs.writeFileSync(projectFile(root, "tasks", "Z-2.json"), "not json at all");
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.match(checked.out, /tasks\/Z-1\.json: /);
    assert.match(checked.out, /tasks\/Z-2\.json: /);
    assert.match(checked.out, /2 problem\(s\)/);
    const goodFile = projectFile(root, "tasks", "B-1.json");
    const goodBefore = fs.readFileSync(goodFile, "utf8");
    for (const args of [["next"], ["build"], ["set", "B-1", "doing"], ["set", "B-1", "blocked"], ["set", "B-1", "doing", "--force"]]) {
      const result = run(root, ...args, "--root", root);
      assert.equal(result.code, 1, args.join(" "));
      assert.match(result.out, /2 task file\(s\) cannot be read/);
      assert.match(result.out, /tasks\/Z-1\.json/);
      assert.match(result.out, /tasks\/Z-2\.json/);
      assert.equal(result.out.includes(root), false, "no absolute path in the message");
    }
    assert.equal(fs.readFileSync(goodFile, "utf8"), goodBefore, "a broken file stops set before it writes");
    const shown = run(root, "show", "--root", root, "B-1");
    assert.equal(shown.code, 0, shown.out);
    assert.match(shown.out, /^B-1 Good/);
  });
});

// The 2.2 shape of a 2.3 task: the fixed texts of the template are copied back in.
function upgradeTo22(task) {
  const template = readTemplate();
  return {
    ...task,
    schema_version: "2.2",
    constraints: { ...task.constraints, repository_rules: ["old"] },
    implementation: { ...task.implementation, rules: ["old"] },
    validation: { ...task.validation, checks: ["old"], existing_test_failures: "old", unavailable_checks: "old" },
    execution: template.execution,
    output: template.output,
  };
}

test("a written 2.3 task file holds no output, execution or fixed rule texts", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "R-1", title: "One", objective: "One." }]);
    const task = readTask(root, "R-1");
    assert.equal(task.schema_version, "2.3");
    for (const key of ["output", "execution"]) assert.equal(key in task, false, key);
    assert.equal("repository_rules" in task.constraints, false);
    assert.equal("rules" in task.implementation, false);
    for (const key of ["checks", "existing_test_failures", "unavailable_checks"]) assert.equal(key in task.validation, false, key);
    assert.equal(run(root, "check", "--root", root).code, 0);
    const added = run(root, "add", "--root", root, "R-2", "--title", "Two", "--objective", "Two.");
    assert.equal(added.code, 0, added.out);
    assert.equal("output" in readTask(root, "R-2"), false);
  });
});

test("build rewrites a 2.2 task file as 2.3 and check passes; show --full prints the fixed texts", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "R-1", title: "One", objective: "One." }, { id: "R-2", title: "Two", objective: "Two." }]);
    const taskPath = projectFile(root, "tasks", "R-1.json");
    const expected = fs.readFileSync(taskPath, "utf8");
    writeJsonFile(taskPath, upgradeTo22(readJsonFile(taskPath)));
    assert.ok(fs.statSync(taskPath).size > expected.length);
    assert.equal(run(root, "check", "--root", root).code, 0, "an old file is read as 2.3");
    const built = run(root, "build", "--root", root);
    assert.equal(built.code, 0, built.out);
    assert.equal(fs.readFileSync(taskPath, "utf8"), expected, "the build drops the blocks and keeps everything else");
    assert.equal(run(root, "check", "--root", root).code, 0);
    const full = run(root, "show", "--root", root, "R-1", "--full");
    assert.equal(full.code, 0, full.out);
    assert.match(full.out, /fixed texts/);
    assert.match(full.out, /"max_attempts": 3/);
    assert.doesNotMatch(run(root, "show", "--root", root, "R-1").out, /fixed texts/);
  });
});

// One row per rule of `check`: one field of a valid project is changed, check exits 1 and names the rule.
const doneWith = (change) => (task) => { task.tracking.status = "done"; change(task); };
const TASK_RULES = [
  ["an array field", (task) => { task.acceptance_criteria = {}; }, /acceptance_criteria: expected an array/],
  ["an object field", (task) => { task.validation = "none"; }, /validation: expected an object/],
  ["a missing key", (task) => { delete task.validation.commands; }, /keys differ from the template \(missing: commands\)/],
  ["the file name", (task) => { task.task_id = "R-9"; }, /file name must be <task_id>\.json/],
  ["an unsafe id", (task) => { task.task_id = "a b"; }, /task_id is not a safe file name/],
  ["the source type", (task) => { task.task.source.type = "rumour"; }, /bad source type rumour/],
  ["the schema version", (task) => { task.schema_version = "2.4"; }, /schema_version must be 2\.3/],
  ["the project id", (task) => { task.tracking.project_id = "Other"; }, /tracking\.project_id must be Demo/],
  ["a placeholder", (task, placeholder) => { task.task.title = placeholder; }, /task\.title: unfilled \{\{placeholder\}\}/],
  ["the status", (task) => { task.tracking.status = "finished"; }, /bad status finished/],
  ["the order", (task) => { task.tracking.execution_order = "1"; }, /execution_order must be a number/],
  ["blocked_owner", (task) => { task.tracking.status = "blocked_owner"; task.tracking.owner_required = false; }, /blocked_owner needs owner_required true/],
  ["an owner task", (task) => { task.tracking.owner_required = true; }, /owner task needs human_intervention/],
  ["the done date", doneWith((task) => { task.tracking.done_date = "2020-01-01"; }), /done_date must match timestamps\.completed_at/],
  ["the done commit", doneWith((task) => { task.tracking.done_commit = "abc1234"; }), /done_commit must equal git\.completion_commit/],
  ["completion data of an open task", (task) => { task.tracking.done_date = "2020-01-01"; }, /only done tasks may have completion data/],
  ["a stack item", (task) => { task.context.stack = [{ name: 5, version: null }]; }, /context\.stack items need a name/],
  ["a runtime version", (task) => { task.context.runtime_versions = { node: 24 }; }, /context\.runtime_versions values must be strings/],
  ["a requirement id twice", (task) => { task.requirements.functional.push(structuredClone(task.requirements.functional[0])); }, /requirement ids must be unique/],
  ["a criterion without a requirement", (task) => { task.acceptance_criteria[0].requirement_ids = []; }, /covers no requirement/],
  ["a criterion with an unknown requirement", (task) => { task.acceptance_criteria[0].requirement_ids = ["ZZ-1"]; }, /names unknown requirement ZZ-1/],
  ["a done task without a result", doneWith(() => {}), /has no result, but the task is done/],
  ["a result status", (task) => { task.acceptance_criteria[0].result = { status: "maybe" }; }, /result status must be one of/],
  ["a failed result of a done task", doneWith((task) => { task.acceptance_criteria[0].result = { status: "fail" }; }), /failed, but the task is done/],
  ["a fixed value", (task) => { task.validation.expected_result = "x"; }, /validation\.expected_result must stay/],
  ["a dependency on itself", (task) => { task.tracking.depends_on = ["R-1"]; }, /depends_on itself/],
  ["an unknown dependency", (task) => { task.tracking.depends_on = ["NOPE"]; }, /depends_on unknown task NOPE/],
  ["a later dependency and a cycle", (task) => { task.tracking.depends_on = ["R-2"]; }, /depends_on R-2, which is ordered later[\s\S]*dependency cycle: /],
  ["an unknown parent", (task) => { task.tracking.parent_id = "NOPE"; }, /parent_id unknown task NOPE/],
];
const CONFIG_RULES = [
  ["a missing key", (config) => { delete config.validation_commands; }, /config\.json: missing key validation_commands/],
  ["the schema", (config) => { config.schema = "x"; }, /config\.json: schema must be/],
  ["the project id", (config) => { config.project_id = ""; }, /project_id must be a non-empty string/],
  ["a stack item", (config) => { config.stack = [{ name: 5 }]; }, /config\.json: stack\[0\] needs a name/],
  ["the runtime versions", (config) => { config.runtime_versions = []; }, /runtime_versions must be an object of version texts/],
  ["a validation command", (config) => { config.validation_commands = [{ command: "" }]; }, /validation_commands\[0\] must be/],
  ["the git mode", (config) => { config.git = "sometimes"; }, /git must be one of/],
];

test("check names every rule that one changed field breaks", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "R-1", title: "One", objective: "One." }, { id: "R-2", title: "Two", objective: "Two.", depends_on: ["R-1"] }]);
    const placeholder = JSON.stringify(readTemplate()).match(/"(\{\{[^{}"]+\}\})"/)[1];
    const expectProblem = (filePath, name, change, pattern) => {
      const original = fs.readFileSync(filePath, "utf8");
      const value = JSON.parse(original);
      change(value, placeholder);
      writeJsonFile(filePath, value);
      const checked = run(root, "check", "--root", root);
      assert.equal(checked.code, 1, `${name}: ${checked.out}`);
      assert.match(checked.out, pattern, name);
      fs.writeFileSync(filePath, original);
    };
    for (const row of TASK_RULES) expectProblem(projectFile(root, "tasks", "R-1.json"), ...row);
    for (const row of CONFIG_RULES) expectProblem(projectFile(root, "config.json"), ...row);
    const healthy = run(root, "check", "--root", root);
    assert.equal(healthy.code, 0, healthy.out);
  });
});

test("check names broken and doubled task files and stale or doubled resume texts", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "R-1", title: "One", objective: "One." }]);
    const checkFails = (pattern) => {
      const checked = run(root, "check", "--root", root);
      assert.equal(checked.code, 1, checked.out);
      assert.match(checked.out, pattern);
    };
    const broken = projectFile(root, "tasks", "BAD.json");
    fs.writeFileSync(broken, "{");
    checkFails(/tasks\/BAD\.json: /);
    fs.writeFileSync(broken, "[]");
    checkFails(/tasks\/BAD\.json: not a JSON object/);
    fs.copyFileSync(projectFile(root, "tasks", "R-1.json"), broken);
    checkFails(/duplicate task_id R-1/);
    fs.rmSync(broken);
    fs.appendFileSync(projectFile(root, "TASKS.md"), "edited by hand\n");
    checkFails(/out of date \(run build\)/);
    const task = readTask(root, "R-1");
    task.task.title = "▶ RESUME HERE";
    writeJsonFile(projectFile(root, "tasks", "R-1.json"), task);
    checkFails(/needs exactly one resume marker/);
  });
});

test("check names every git mode that does not match the ignore rules", () => {
  withTempDir((dir) => {
    const root = makeProject(makeGitRepo(path.join(dir, "repo")));
    const setMode = (mode) => writeJsonFile(projectFile(root, "config.json"), { ...readJsonFile(projectFile(root, "config.json")), git: mode });
    const checkFails = (mode, pattern, at = root) => {
      setMode(mode);
      const checked = run(at, "check", "--root", at);
      assert.equal(checked.code, 1, checked.out);
      assert.match(checked.out, pattern);
    };
    checkFails("ignored", /git mode ignored, but \.gitignore does not hold/);
    checkFails("local", /git mode local, but \.git\/info\/exclude does not hold/);
    assert.equal(run(root, "git-mode", "--root", root, "ignored").code, 0);
    checkFails("tracked", /git mode tracked, but a tasks\.mjs ignore line is present/);
    assert.equal(run(root, "git-mode", "--root", root, "tracked").code, 0);
    fs.writeFileSync(path.join(root, ".gitignore"), ".agents/\n");
    checkFails("tracked", /git mode tracked, but git ignores .* by the rule/);
    const below = makeProject(path.join(root, "below"));
    writeJsonFile(projectFile(below, "config.json"), { ...readJsonFile(projectFile(below, "config.json")), git: "local" });
    assert.match(run(below, "check", "--root", below).out, /not the git top-level folder/);
    const outside = makeProject(path.join(dir, "outside"));
    writeJsonFile(projectFile(outside, "config.json"), { ...readJsonFile(projectFile(outside, "config.json")), git: "local" });
    assert.match(run(outside, "check", "--root", outside).out, /git gave no answer for the project root/);
  });
});

test("requirements reads an escaped pipe inside a cell and still reports a bad method on its own line", () => {
  withTempDir((dir) => {
    const good = [
      "| ID | Requirement | Source | Verification |",
      "|---|---|---|---|",
      "| FR-001 | Output `a \\| b` is shown | owner | unit_test |",
      "| FR-002 | Choice a \\| b works | owner | unit_test |",
      "",
    ].join("\n");
    const result = runRequirements(dir, good);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /ok: 2 requirement row\(s\) checked/);
    const bad = good.replace("| FR-002 | Choice a \\| b works | owner | unit_test |", "| FR-002 | Choice a \\| b works | owner | testing |");
    const badResult = runRequirements(dir, bad);
    assert.equal(badResult.code, 1);
    assert.match(badResult.out, /REQUIREMENTS\.md:4: FR-002 verification "testing" is not one of/);
    assert.match(badResult.out, /1 problem\(s\)/);
  });
});

test("set checks --commit and --base against the project's repository", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(makeProject(path.join(dir, "repo")));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "first");
    const head = git(root, "rev-parse", "--short", "HEAD");
    importSample(dir, root, [{ id: "C-1", title: "Commit", objective: "Commit." }]);
    const before = snapshot(root);
    const wrong = run(root, "set", "--root", root, "C-1", "done", "--commit", "deadbeefnotasha", "--result", "AC-001=pass:ok");
    assert.equal(wrong.code, 1);
    assert.match(wrong.out, /--commit deadbeefnotasha is not a commit of this repository/);
    assert.deepEqual(snapshot(root), before);
    assert.equal(run(root, "set", "--root", root, "C-1", "doing", "--base", head).code, 0);
    const done = run(root, "set", "--root", root, "C-1", "done", "--commit", head, "--result", "AC-001=pass:ok");
    assert.equal(done.code, 0, done.out);
    assert.equal(readTask(root, "C-1").tracking.done_commit, head);
  });
});

// R4-SCTASKS-08
test("set stores the commit that HEAD or a branch names, and a given hash as it is", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(makeProject(path.join(dir, "repo")));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "first");
    git(root, "branch", "start");
    const first = git(root, "rev-parse", "--short", "HEAD");
    importSample(dir, root, [{ id: "C-1", title: "Commit", objective: "Commit." }]);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "second");
    const second = git(root, "rev-parse", "HEAD");
    const done = run(root, "set", "--root", root, "C-1", "done", "--commit", "HEAD", "--base", "start", "--result", "AC-001=pass:ok");
    assert.equal(done.code, 0, done.out);
    const { tracking } = readTask(root, "C-1");
    assert.equal(tracking.git.base_commit, first);
    assert.equal(tracking.done_commit, git(root, "rev-parse", "--short", "HEAD"));
    assert.equal(tracking.git.completion_commit, tracking.done_commit);
    assert.equal(run(root, "set", "--root", root, "C-1", "done", "--commit", second).code, 0);
    assert.equal(readTask(root, "C-1").tracking.done_commit, second);
  });
});

// R4-SCTASKS-09
test("import refuses an unknown key inside a row item, human and stack, names it with the allowed ones and writes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const before = snapshot(root);
    const criterion = { description: "c", verification_method: "unit_test" };
    for (const [fields, pattern] of [
      [{ ac: [criterion, { ...criterion, requirements: ["FR-001"] }] }, /row 0: unknown key requirements in ac; its keys are description, verification_method, requirement_ids/],
      [{ files: [{ path: "a", purpose: "b", why: "c" }] }, /unknown key why in files; its keys are path, purpose/],
      [{ commands: [{ command: "a", purpose: "b", optional: true }] }, /unknown key optional in commands; its keys are command, purpose, required/],
      [{ nfr: [{ category: "a", description: "b", method: "benchmark" }] }, /unknown key method in nfr; its keys are id, category, description, target, verification_method/],
      [{ fr: ["text", { id: "FR-001", text: "b" }] }, /unknown key text in fr; its keys are id, description/],
      [{ br: [{ id: "BR-001", text: "b" }] }, /unknown key text in br/],
      [{ stack: [{ name: "node", ver: "24" }] }, /unknown key ver in stack; its keys are name, version/],
      [{ status: "blocked_owner", human: { reason: "r", action: "a" } }, /unknown key action in human; its keys are reason, action_required, resume_condition/],
      [{ human: "ask the owner" }, /row 0: human must be an object/],
    ]) {
      const result = run(root, "import", "--root", root, writeRows(dir, [{ id: "A-1", title: "One", objective: "One.", ...fields }]));
      assert.equal(result.code, 1, result.out);
      assert.match(result.out, pattern);
      assert.deepEqual(snapshot(root), before);
    }
  });
});

test("a shape problem names the missing and the extra keys", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const noMethod = run(root, "import", "--root", root, writeRows(dir, [{ id: "A-1", title: "One", objective: "One.", ac: [{ description: "c" }] }]));
    assert.match(noMethod.out, /acceptance_criteria\[0\]: keys differ from the template \(missing: verification_method\)/);
    importSample(dir, root, [{ id: "A-1", title: "One", objective: "One." }]);
    const task = readTask(root, "A-1");
    task.task.summary = "x";
    delete task.task.title;
    writeJsonFile(projectFile(root, "tasks", "A-1.json"), task);
    assert.match(run(root, "check", "--root", root).out, /A-1\.json\.task: keys differ from the template \(missing: title; not in the template: summary\)/);
  });
});

// R4-SCTASKS-10
test("show has the owner step only while it is open and the error only until the task is done", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "O-1", title: "Owner step", objective: "x" }]);
    const set = (...args) => run(root, "set", "--root", root, "O-1", ...args);
    const show = () => run(root, "show", "--root", root, "O-1").out;
    assert.equal(set("blocked_owner", "--reason", "needs phone", "--action", "test", "--resume", "reported", "--error", "old error").code, 0);
    assert.equal(set("blocked_owner").code, 0, "the details stay while the task waits for the owner");
    assert.match(show(), /owner step: needs phone; action: test; resume when: reported/);
    assert.equal(set("doing").code, 0);
    assert.doesNotMatch(show(), /owner step/);
    assert.match(show(), /last_error: old error/);
    const again = set("blocked_owner");
    assert.equal(again.code, 1);
    assert.match(again.out, /blocked_owner needs --reason, --action, --resume/);
    assert.equal(set("done", "--result", "AC-001=pass:ok").code, 0);
    assert.doesNotMatch(show(), /owner step|last_error/);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("show leaves out the owner step that an older run stored in a task that no longer waits for it", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "O-1", title: "Owner step", objective: "x" }]);
    const task = readTask(root, "O-1");
    task.tracking.human_intervention = { required: false, reason: "needs phone", action_required: "test", resume_condition: "reported" };
    writeJsonFile(projectFile(root, "tasks", "O-1.json"), task);
    assert.doesNotMatch(run(root, "show", "--root", root, "O-1").out, /owner step/);
  });
});

// R4-SCTASKS-11
test("the same split run again completes one that stopped after the parent or after some subtasks", () => {
  withTempDir((dir) => {
    const rows = [
      { id: "DM-003-a", title: "One", objective: "x" },
      { id: "DM-003-b", title: "Two", objective: "x", depends_on: ["DM-003-a"] },
      { id: "DM-003-c", title: "Three", objective: "x" },
    ];
    for (const written of [0, 1, 2]) {
      const root = makeProject(path.join(dir, `repo-${written}`));
      importSample(dir, root);
      const split = () => run(root, "split", "--root", root, "DM-003", writeRows(dir, rows));
      assert.equal(run(root, "edit", "--root", root, "DM-003", "--depends-on", "DM-001").code, 0);
      assert.equal(split().code, 0);
      for (const { id } of rows.slice(written)) fs.rmSync(projectFile(root, "tasks", `${id}.json`));
      const kept = rows.slice(0, written).map(({ id }) => fs.readFileSync(projectFile(root, "tasks", `${id}.json`), "utf8"));
      const again = split();
      assert.equal(again.code, 0, again.out);
      assert.match(again.out, new RegExp(`split DM-003 into 3 tasks${written > 0 ? ` \\(${written} written by an earlier run\\)` : ""}$`, "m"));
      assert.deepEqual(rows.slice(0, written).map(({ id }) => fs.readFileSync(projectFile(root, "tasks", `${id}.json`), "utf8")), kept);
      assert.deepEqual(readTask(root, "DM-003").tracking.depends_on, ["DM-001", "DM-003-a", "DM-003-b", "DM-003-c"]);
      assert.deepEqual(readTask(root, "DM-003-b").tracking.depends_on, ["DM-001", "DM-003-a"]);
      assert.deepEqual(readTask(root, "DM-003-c").tracking.depends_on, ["DM-001"]);
      const orders = ["DM-003-a", "DM-003-b", "DM-003-c", "DM-003"].map((id) => readTask(root, id).tracking.execution_order);
      assert.deepEqual(orders, [...orders].sort((left, right) => left - right));
      assert.equal(run(root, "check", "--root", root).code, 0);
      const complete = split();
      assert.equal(complete.code, 1, "a complete split is refused as before");
      assert.match(complete.out, /DM-003-a already exists/);
    }
  });
});

test("a split that is no rerun, or names another task's id, still refuses an existing id", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const row = (id) => ({ id, title: "T", objective: "x" });
    const split = (...ids) => run(root, "split", "--root", root, "DM-003", writeRows(dir, ids.map(row)));
    assert.equal(split("DM-003-a", "DM-003-b").code, 0);
    assert.match(split("DM-003-a", "DM-003-c").out, /DM-003-a already exists/);
    fs.rmSync(projectFile(root, "tasks", "DM-003-b.json"));
    const before = snapshot(projectFile(root));
    assert.match(split("DM-004", "DM-003-b").out, /DM-004 already exists/);
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

// R4-SCTASKS-12
test("next names an open task that waits for an unknown or circular dependency instead of saying all done", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "W-1", title: "One", objective: "x" }, { id: "W-2", title: "Two", objective: "x" }]);
    assert.equal(run(root, "drop", "--root", root, "W-1", "--reason", "r").code, 0);
    const label = "waiting on an unknown or circular dependency, run check";
    for (const dependsOn of ["W-404", "W-2"]) {
      const task = readTask(root, "W-2");
      task.tracking.depends_on = [dependsOn];
      writeJsonFile(projectFile(root, "tasks", "W-2.json"), task);
      assert.equal(run(root, "build", "--root", root).code, 0);
      const next = run(root, "next", "--root", root).out;
      assert.ok(next.startsWith(`${label}: W-2 Two`), next);
      const index = readJsonFile(projectFile(root, "tasks", "index.json"));
      assert.deepEqual([index.resume_task_id, index.resume_label], ["W-2", label]);
      const markdown = fs.readFileSync(projectFile(root, "TASKS.md"), "utf8");
      assert.ok(markdown.includes(`**Resume (${label}):** W-2 Two`), markdown);
      assert.doesNotMatch(markdown, /all tasks are done/);
    }
  });
});

// R4-SCTASKS-03
test("an option the command does not use is refused by name and changes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const rowsPath = writeRows(dir, [{ id: "DM-009", title: "Nine", objective: "x" }]);
    const before = snapshot(root);
    const add = ["add", "DM-009", "--title", "T", "--objective", "O"];
    const cases = [
      [[...add, "--note", "hi"], /add does not take --note/],
      [["edit", "DM-003", "--title", "T", "--status", "done"], /unknown option --status/],
      [["edit", "DM-003", "--title", "T", "--reason", "why"], /edit does not take --reason/],
      [["drop", "DM-003", "--reason", "why", "--note", "keep me"], /drop does not take --note/],
      [["split", "DM-003", rowsPath, "--force"], /split does not take --force/],
      [["import", rowsPath, "--order", "5"], /import does not take --order/],
      [["show", "DM-003", "--note", "x"], /show does not take --note/],
      [["next", "--full"], /next does not take --full/],
      [["check", "--force"], /check does not take --force/],
      [["build", "--force"], /build does not take --force/],
      [["git-mode", "tracked", "--git", "local"], /git-mode does not take --git/],
      [["init", "--force"], /init does not take --force/],
      [["adopt", dir, "--full"], /adopt does not take --full/],
      [["set", "DM-003", "doing", "--title", "New"], /set does not take --title/],
      [["set", "DM-003", "blocked", "--reason", "waiting for the vendor API", "--action", "ask"], /set blocked does not take --reason, --action \(only blocked_owner does; .*--error.*--note/],
      [["set", "DM-003", "doing", "--resume", "later"], /set doing does not take --resume/],
      [["set", "DM-003", "doing", "--date", "2026-01-01"], /set doing does not take --date \(only done does\)/],
      [["set", "DM-003", "blocked", "--error", "e", "--commit", "abc"], /set blocked does not take --commit \(only done does\)/],
    ];
    for (const [args, pattern] of cases) {
      const result = run(root, ...args, "--root", root);
      assert.equal(result.code, 1, `${args.join(" ")}: ${result.out}`);
      assert.match(result.out, pattern, args.join(" "));
    }
    assert.deepEqual(snapshot(root), before);
    // the same options where they belong
    const owner = run(root, "set", "--root", root, "DM-003", "blocked_owner", "--reason", "r", "--action", "a", "--resume", "w");
    assert.equal(owner.code, 0, owner.out);
    const done = run(root, "set", "--root", root, "DM-003", "done", "--date", "2026-01-01", "--commit", "abc", "--result", "AC-001=pass:ok");
    assert.equal(done.code, 0, done.out);
    assert.equal(readTask(root, "DM-003").tracking.done_date, "2026-01-01");
  });
});

// R4-SCTASKS-04
test("show prints every limit of a task, and a plain task none of these lines", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      {
        id: "L-1", title: "Limits", objective: "Do it.",
        technical: ["No threads."], additional: ["Keep the log format."],
        allowed_packages: ["left-pad"], forbidden_packages: ["moment"],
        allow_new_dependencies: true, allow_deletion: true, blocked_by: ["vendor ticket 7"], in_scope: ["the list page"],
        nfr: [
          { id: "NFR-001", category: "performance", description: "Fast list", target: "<= 200 ms", verification_method: "benchmark" },
          { id: "NFR-002", category: "security", description: "No secrets", verification_method: "security_scan" },
        ],
      },
      { id: "L-2", title: "Plain", objective: "Do that." },
    ]);
    const shown = run(root, "show", "--root", root, "L-1").out;
    for (const text of [
      "blocked_by:\n  - vendor ticket 7\n",
      "in_scope:\n  - the list page\n",
      "technical:\n  - Keep it small.\n  - No threads.\n",
      "additional:\n  - Keep the log format.\n",
      "allowed_packages:\n  - left-pad\n",
      "forbidden_packages:\n  - moment\n",
      "allow_new_dependencies: true\n",
      "allow_deletion: true\n",
      "  - NFR-001 Fast list (performance, target <= 200 ms, benchmark)\n",
      "  - NFR-002 No secrets (security, security_scan)\n",
    ]) assert.ok(shown.includes(text), `${text} is missing in:\n${shown}`);
    const plain = run(root, "show", "--root", root, "L-2").out;
    assert.match(plain, /technical:\n {2}- Keep it small\./, "a limit of config.json counts for every task");
    assert.doesNotMatch(plain, /blocked_by|in_scope|additional|packages|allow_|requirements:/);
  });
});

// R4-SCTASKS-05
test("add and edit write guidance, out_of_scope, commands and NFR rows; edit replaces the list it is given", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    fs.writeFileSync(projectFile(root, "REQUIREMENTS.md"), "| ID | Category | Requirement | Target | Verification |\n|---|---|---|---|---|\n| NFR-001 | performance | Fast. | <= 200 ms | benchmark |\n");
    importSample(dir, root, [{ id: "G-1", title: "Parent", objective: "Do it.", guidance: ["old"], commands: [{ command: "npm run lint", purpose: "lint", required: false }] }]);
    assert.match(run(root, "coverage", "--root", root).out, /NFR-001: no task covers it/);
    const edited = run(
      root, "edit", "--root", root, "G-1", "--guidance", "Use IFoo", "--guidance", "parse(text): Foo", "--out-of-scope", "the old importer",
      "--command", "npm test -- --grep=a#b # unit tests", "--command", "npm run lint # style", "--nfr", "NFR-001|performance|<= 200 ms|benchmark=Fast, a = b | c.", "--nfr", "NFR-002|security||security_scan=No secrets.",
    );
    assert.equal(edited.code, 0, edited.out);
    assert.match(edited.out, /G-1 edited: .*guidance \d+ -> \d+, out_of_scope \d+ -> \d+, commands \d+ -> \d+/);
    const task = readTask(root, "G-1");
    assert.deepEqual(task.implementation.guidance, ["Use IFoo", "parse(text): Foo"]);
    assert.deepEqual(task.constraints.scope.out_of_scope, ["the old importer"]);
    assert.deepEqual(task.validation.commands, [
      { command: "npm test -- --grep=a#b", purpose: "unit tests", required: true },
      { command: "npm run lint", purpose: "style", required: false },
      { command: "npm test", purpose: "tests", required: true },
    ], "the project's validation_commands stay, and an optional command stays optional");
    assert.deepEqual(task.requirements.non_functional, [
      { id: "NFR-001", category: "performance", description: "Fast, a = b | c.", target: "<= 200 ms", verification_method: "benchmark" },
      { id: "NFR-002", category: "security", description: "No secrets.", target: null, verification_method: "security_scan" },
    ]);
    assert.deepEqual(task.requirements.functional.map((item) => item.id), ["FR-L001"], "--nfr leaves the other requirement lists alone");
    assert.match(run(root, "show", "--root", root, "G-1").out, /guidance:\n {2}- Use IFoo\n {2}- parse\(text\): Foo/);
    assert.match(run(root, "coverage", "--root", root).out, /names NFR-002, which REQUIREMENTS\.md does not list/);

    // a criterion never keeps the ID of an NFR the edit took away
    const taskPath = projectFile(root, "tasks", "G-1.json");
    task.acceptance_criteria[0].requirement_ids = ["FR-L001", "NFR-002"];
    writeJsonFile(taskPath, task);
    const fewer = run(root, "edit", "--root", root, "G-1", "--nfr", "NFR-001|performance|<= 200 ms|benchmark=Fast.");
    assert.equal(fewer.code, 0, fewer.out);
    assert.deepEqual(readTask(root, "G-1").acceptance_criteria[0].requirement_ids, ["FR-L001"]);
    assert.equal(run(root, "coverage", "--root", root).code, 0);

    const added = run(
      root, "add", "--root", root, "G-2", "--title", "Two", "--objective", "x", "--guidance", "g", "--out-of-scope", "o",
      "--command", "npm run e2e # end to end", "--nfr", "NFR-001|performance|<= 200 ms|benchmark=Fast.",
    );
    assert.equal(added.code, 0, added.out);
    const second = readTask(root, "G-2");
    assert.deepEqual([second.implementation.guidance, second.constraints.scope.out_of_scope], [["g"], ["o"]]);
    assert.deepEqual(second.validation.commands.map((item) => item.command), ["npm run e2e", "npm test"]);
    assert.equal(second.requirements.non_functional[0].id, "NFR-001");
    assert.equal(run(root, "check", "--root", root).code, 0);

    const before = snapshot(projectFile(root));
    for (const [args, pattern] of [
      [["--guidance", " "], /--guidance must not be empty/],
      [["--out-of-scope", ""], /--out-of-scope must not be empty/],
      [["--command", "npm test -- --grep=x"], /--command "npm test -- --grep=x" is malformed: use "command # purpose"/],
      [["--nfr", "NFR-001=fast"], /--nfr "NFR-001=fast" is malformed/],
      [["--nfr", "FR-001|performance|1 s|benchmark=x"], /is malformed/],
      [["--requirements", "NFR-001=x"], /only FR- and BR- IDs are given here \(use --nfr for NFR rows\)/],
    ]) {
      const result = run(root, "edit", "--root", root, "G-1", ...args);
      assert.equal(result.code, 1, args.join(" "));
      assert.match(result.out, pattern, args.join(" "));
    }
    assert.deepEqual(snapshot(projectFile(root)), before);
  });
});

// R4-SCTASKS-06
test("coverage reads IDs as requirements does: bold, in backticks, in an indented table, and a dropped cell in either", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const requirementsPath = projectFile(root, "REQUIREMENTS.md");
    fs.writeFileSync(requirementsPath, [
      "  | ID | Requirement | Source | Verification |",
      "  |---|---|---|---|",
      "  | `FR-001` | Shows a \\| b. | owner | `unit_test` |",
      "  | **`FR-002`** | Sorts. | owner | unit_test |",
      "| FR-003 | Exports. | owner | `dropped: not needed` |",
      "| FR-004 | Prints. | owner | **dropped:** later |",
      "| FR-005 | Never `dropped: x` inside a text. | owner | unit_test |",
      "",
    ].join("\n"));
    const checked = run(root, "requirements", "--root", root);
    assert.equal(checked.code, 0, checked.out);
    assert.match(checked.out, /ok: 5 requirement row\(s\)/);
    importSample(dir, root, [{ id: "C-1", title: "Plain", objective: "x" }]);
    const gaps = run(root, "coverage", "--root", root);
    assert.equal(gaps.code, 1, gaps.out);
    assert.deepEqual(gaps.out.match(/^\S+(?=: no task covers it)/gm), ["FR-001", "FR-002", "FR-005"]);
    const covering = ["FR-001=a", "FR-002=b", "FR-005=c"].flatMap((text) => ["--requirements", text]);
    assert.equal(run(root, "edit", "--root", root, "C-1", ...covering).code, 0);
    assert.match(run(root, "coverage", "--root", root).out, /ok: 3 requirement\(s\) covered/);

    // only dropped rows is a file with IDs; no ID at all is no proof of anything
    importSample(dir, root, [{ id: "C-2", title: "Plain", objective: "x" }]);
    assert.equal(run(root, "drop", "--root", root, "C-1", "--reason", "gone").code, 0);
    fs.writeFileSync(requirementsPath, "| ID | Requirement | Verification |\n|---|---|---|\n| FR-001 | x | dropped: no |\n");
    assert.equal(run(root, "coverage", "--root", root).code, 0);
    fs.writeFileSync(requirementsPath, "# Requirements\n\n- FR-001 as a list item\n");
    const none = run(root, "coverage", "--root", root);
    assert.equal(none.code, 1, none.out);
    assert.match(none.out, /REQUIREMENTS\.md: no requirement rows found/);
  });
});

// R4-G1SCTASKS-01
test("import --force and adopt --force refuse a task that holds work, by its id, and keep the order of one they replace", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [
      { id: "W-1", title: "One", objective: "x" },
      { id: "W-2", title: "Two", objective: "x", order: 15, resume_note: "from the row" },
      { id: "W-3", title: "Three", objective: "x" },
    ];
    importSample(dir, root, rows);
    const force = (list = rows) => run(root, "import", "--root", root, writeRows(dir, list), "--force");
    const fresh = snapshot(projectFile(root, "tasks"));
    const plain = run(root, "import", "--root", root, writeRows(dir, rows));
    assert.match(plain.out, /tasks\/W-1\.json exists: use edit to change a task \(--force replaces your own fresh import\)/);
    const replaced = force([{ ...rows[0], title: "One, new" }, { id: "W-2", title: "Two", objective: "x", resume_note: "from the row" }, rows[2]]);
    assert.equal(replaced.code, 0, replaced.out);
    assert.deepEqual(["W-1", "W-2", "W-3"].map((id) => readTask(root, id).tracking.execution_order), [10, 15, 30]);
    assert.equal(readTask(root, "W-1").task.title, "One, new");

    const kinds = [
      ["done with a result", ["set", "W-1", "done", "--result", "AC-001=pass:proof"]],
      ["started", ["set", "W-1", "doing"]],
      ["started and set back", ["set", "W-1", "doing"], ["set", "W-1", "todo"]],
      ["a failed result", ["set", "W-1", "todo", "--result", "AC-001=fail:no"]],
      ["an error", ["set", "W-1", "todo", "--error", "broke"]],
      ["a note", ["set", "W-1", "todo", "--note", "half way"]],
      ["blocked", ["set", "W-1", "blocked"]],
      ["dropped", ["drop", "W-1", "--reason", "no longer"]],
      ["split", ["split", "W-1", path.join(dir, "parts.json")]],
    ];
    fs.writeFileSync(path.join(dir, "parts.json"), JSON.stringify([{ id: "W-1-a", title: "Part", objective: "x" }]));
    for (const [label, ...commands] of kinds) {
      fs.rmSync(projectFile(root, "tasks"), { recursive: true });
      for (const [name, text] of Object.entries(fresh)) {
        fs.mkdirSync(projectFile(root, "tasks"), { recursive: true });
        fs.writeFileSync(projectFile(root, "tasks", name), text);
      }
      for (const [command, ...rest] of commands) assert.equal(run(root, command, "--root", root, ...rest).code, 0, label);
      const before = snapshot(projectFile(root));
      const refused = force();
      assert.equal(refused.code, 1, `${label}: ${refused.out}`);
      assert.match(refused.out, /W-1 hold.* use edit to change a task/, label);
      assert.doesNotMatch(refused.out, /W-2|W-3/, label);
      const withoutForce = run(root, "import", "--root", root, writeRows(dir, rows));
      assert.equal(withoutForce.code, 1, label);
      assert.match(withoutForce.out, /use edit to change a task/, label);
      assert.doesNotMatch(withoutForce.out, /--force/, `${label}: the refusal must not offer --force`);
      assert.deepEqual(snapshot(projectFile(root)), before, label);
    }
    // the subtask of a split keeps its parent
    fs.writeFileSync(path.join(dir, "again.json"), JSON.stringify([{ id: "W-1-a", title: "Part", objective: "x" }]));
    assert.match(run(root, "import", "--root", root, path.join(dir, "again.json"), "--force").out, /W-1-a hold/);
  });
});

test("import --force compares the commit, date and owner details with the row's, and a subtask with the parent's dependencies", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const human = { reason: "a", action_required: "b", resume_condition: "c" };
    const rows = [
      { id: "W-1", title: "Done", objective: "x", status: "done", done_commit: "aaa", done_date: "2026-01-02" },
      { id: "W-2", title: "Owner", objective: "x", status: "blocked_owner", human },
      { id: "W-3", title: "Parent", objective: "x" },
      { id: "W-4", title: "Child", objective: "x", parent_id: "W-3" },
    ];
    importSample(dir, root, rows);
    const force = () => run(root, "import", "--root", root, writeRows(dir, rows), "--force");
    const untouched = force();
    assert.equal(untouched.code, 0, untouched.out);
    for (const [id, status, ...options] of [
      ["W-1", "done", "--commit", "bbb", "--date", "2026-01-02"],
      ["W-1", "done", "--commit", "aaa", "--date", "2026-01-03"],
      ["W-2", "blocked_owner", "--reason", "new"],
      ["W-2", "blocked_owner", "--action", "new"],
      ["W-2", "blocked_owner", "--resume", "new"],
    ]) {
      const label = [id, ...options].join(" ");
      const fresh = fs.readFileSync(projectFile(root, "tasks", `${id}.json`), "utf8");
      const changed = run(root, "set", "--root", root, id, status, ...options);
      assert.equal(changed.code, 0, `${label}: ${changed.out}`);
      const before = snapshot(projectFile(root));
      const refused = force();
      assert.equal(refused.code, 1, `${label}: ${refused.out}`);
      assert.match(refused.out, new RegExp(`error: ${id} hold`), label);
      assert.deepEqual(snapshot(projectFile(root)), before, label);
      fs.writeFileSync(projectFile(root, "tasks", `${id}.json`), fresh);
    }
  });
});

test("adopt --force refuses to undo work done in the repo, and takes a source task whose history is the same", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const sourceTask = path.join(folder, "tasks", "DM-003.json");
    const task = readJsonFile(sourceTask);
    Object.assign(task.tracking.execution_history, { attempt_count: 2, last_error: "old error", resume_note: "old note" });
    writeJsonFile(sourceTask, task);
    const root = makeGitRepo(path.join(dir, "repo"));
    const adopt = (...extra) => run(root, "adopt", "--root", root, folder, ...extra);
    assert.equal(adopt().code, 0);
    const again = adopt("--force");
    assert.equal(again.code, 0, again.out);
    assert.equal(run(root, "set", "--root", root, "DM-003", "done", "--result", "AC-001=pass:ok").code, 0);
    const before = snapshot(root);
    const refused = adopt("--force");
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /DM-003 hold/);
    assert.doesNotMatch(adopt().out, /--force/);
    assert.deepEqual(snapshot(root), before);
  });
});

// R4-G1SCTASKS-02
function changeTask(root, id, change) {
  const task = readTask(root, id);
  change(task);
  writeJsonFile(projectFile(root, "tasks", `${id}.json`), task);
}

test("a later-ordered dependency counts only between open tasks", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, ["O-1", "O-2", "O-3", "O-4"].map((id) => ({ id, title: id, objective: "x" })));
    const pass = ["--result", "AC-001=pass:ok"];
    assert.equal(run(root, "set", "--root", root, "O-1", "done", ...pass).code, 0);
    assert.equal(run(root, "set", "--root", root, "O-4", "done", ...pass).code, 0);
    changeTask(root, "O-1", (task) => (task.tracking.depends_on = ["O-3"])); // done, waits for a later open one
    changeTask(root, "O-2", (task) => (task.tracking.depends_on = ["O-4", "O-3"])); // open: O-4 is done, O-3 is not
    const checked = run(root, "check", "--root", root);
    assert.equal(checked.code, 1);
    assert.deepEqual(checked.out.match(/^tasks.*$/gm), ["tasks/O-2.json: depends_on O-3, which is ordered later"]);
    assert.equal(run(root, "drop", "--root", root, "O-3", "--reason", "gone").code, 0);
    assert.equal(run(root, "check", "--root", root).code, 0);
  });
});

test("edit and split fail only on problems they add, not on those the task already had", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, ["P-1", "P-2", "P-3", "P-4"].map((id) => ({ id, title: id, objective: "x" })));
    changeTask(root, "P-1", (task) => {
      task.tracking.depends_on = ["P-2"];
      task.context.background = "{{relevant_project_context}}";
    });
    changeTask(root, "P-3", (task) => (task.tracking.depends_on = ["P-1"]));
    const titled = run(root, "edit", "--root", root, "P-1", "--title", "New");
    assert.equal(titled.code, 0, titled.out);
    assert.equal(readTask(root, "P-1").task.title, "New");

    const before = snapshot(projectFile(root));
    const worse = run(root, "edit", "--root", root, "P-1", "--depends-on", "P-2,P-4");
    assert.equal(worse.code, 1, worse.out);
    assert.match(worse.out, /P-1\.json: depends_on P-4, which is ordered later\nerror: 1 problem\(s\) after the edit/);
    // behind its dependency, but now behind P-3 too, which waits for it
    assert.match(run(root, "edit", "--root", root, "P-1", "--order", "40").out, /P-3\.json: depends_on P-1, which is ordered later/);
    assert.deepEqual(snapshot(projectFile(root)), before);
    const parts = writeRows(dir, [{ id: "P-1-a", title: "Part", objective: "x" }]);
    const split = run(root, "split", "--root", root, "P-1", parts);
    assert.equal(split.code, 1, "the new subtask inherits the later-ordered dependency");
    assert.match(split.out, /P-1-a\.json: depends_on P-2, which is ordered later/);

    // a file of the wrong shape is still refused before it is written: the lists could not be built from it
    changeTask(root, "P-4", (task) => delete task.tracking.blocked_by);
    const broken = run(root, "edit", "--root", root, "P-4", "--title", "New");
    assert.equal(broken.code, 1);
    assert.match(broken.out, /P-4\.json\.tracking: keys differ from the template/);
  });
});

test("import --force does not excuse a problem of a row because the old file had it", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    const rows = [{ id: "P-1", title: "One", objective: "x" }];
    importSample(dir, root, rows);
    changeTask(root, "P-1", (task) => (task.tracking.depends_on = ["P-404"]));
    const forced = run(root, "import", "--root", root, writeRows(dir, [{ ...rows[0], depends_on: ["P-404"] }]), "--force");
    assert.equal(forced.code, 1);
    assert.match(forced.out, /depends_on unknown task P-404/);

    // a cycle line names no file, only the ids along it
    const pair = [{ ...rows[0], order: 10 }, { id: "P-2", title: "Two", objective: "x", order: 10 }];
    changeTask(root, "P-1", (task) => (task.tracking.depends_on = []));
    assert.equal(run(root, "import", "--root", root, writeRows(dir, [pair[1]])).code, 0);
    changeTask(root, "P-1", (task) => (task.tracking.depends_on = ["P-2"]));
    changeTask(root, "P-2", (task) => (task.tracking.depends_on = ["P-1"]));
    const cycle = run(root, "import", "--root", root, writeRows(dir, [{ ...pair[0], depends_on: ["P-2"] }]), "--force");
    assert.equal(cycle.code, 1, cycle.out);
    assert.match(cycle.out, /dependency cycle: P-1 -> P-2 -> P-1/);
    // a task of the cycle can still be edited, and a row beside the cycle imported
    assert.equal(run(root, "edit", "--root", root, "P-2", "--title", "New").code, 0);
    assert.equal(run(root, "import", "--root", root, writeRows(dir, [{ id: "P-3", title: "Three", objective: "x" }])).code, 0);
  });
});

test("adopt orders open tasks behind their dependencies and says how many problems check still reports", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const change = (parts, edit) => {
      const task = readJsonFile(path.join(folder, "tasks", ...parts));
      edit(task);
      writeJsonFile(path.join(folder, "tasks", ...parts), task);
    };
    change(["done", "DM-001.json"], (task) => (task.tracking.depends_on = ["DM-004"]));
    change(["DM-002.json"], (task) => (task.tracking.depends_on = ["DM-004"]));
    const clean = makeGitRepo(path.join(dir, "clean"));
    const adopted = run(clean, "adopt", "--root", clean, folder);
    assert.equal(adopted.code, 0, adopted.out);
    assert.match(adopted.out, /3 open task\(s\) got another execution_order/);
    assert.doesNotMatch(adopted.out, /problem/);
    assert.deepEqual(["DM-001", "DM-003", "DM-004", "DM-002"].map((id) => readTask(clean, id).tracking.execution_order), [10, 20, 30, 40]);
    assert.equal(run(clean, "check", "--root", clean).code, 0);

    // a cycle and an unknown dependency stay for the owner to repair, and adopt says so
    change(["DM-003.json"], (task) => (task.tracking.depends_on = ["DM-002", "DM-404"]));
    const root = makeGitRepo(path.join(dir, "repo"));
    const broken = run(root, "adopt", "--root", root, folder);
    assert.equal(broken.code, 0, broken.out);
    const count = /(\d+) problem\(s\) left: run check/.exec(broken.out);
    assert.ok(count, broken.out);
    assert.match(run(root, "check", "--root", root).out, new RegExp(`^${count[1]} problem\\(s\\)$`, "m"));
  });
});

// ---------- audit 4: wrong shapes, adopt notices, half-written states, dates ----------

test("a task file of the wrong shape stops every command with one line that names it, and set changes nothing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, ["W-1", "W-2"].map((id) => ({ id, title: id, objective: "x" })));
    const badFile = projectFile(root, "tasks", "W-2.json");
    const good = readTask(root, "W-2");
    const cases = [
      ["not a JSON object", () => null],
      ["not a JSON object", () => []],
      ["tracking", (task) => { delete task.tracking; return task; }],
      ["tracking.execution_order", (task) => { task.tracking.execution_order = "20"; return task; }],
      ["tracking.depends_on", (task) => { delete task.tracking.depends_on; return task; }],
      ["task.title", (task) => { delete task.task; return task; }],
      ["acceptance_criteria", (task) => { task.acceptance_criteria = {}; return task; }],
      ["acceptance_criteria", (task) => { task.acceptance_criteria = [null]; return task; }],
    ];
    for (const [name, change] of cases) {
      writeJsonFile(badFile, change(structuredClone(good)));
      const before = snapshot(root);
      for (const args of [["set", "W-1", "doing"], ["set", "W-2", "blocked", "--error", "x"], ["edit", "W-1", "--title", "New"], ["build"], ["next"], ["show", "W-2"], ["check"]]) {
        const result = run(root, ...args, "--root", root);
        assert.equal(result.code, 1, `${name}, ${args.join(" ")}: ${result.out}`);
        assert.match(result.out, /tasks\/W-2\.json/, `${name}, ${args.join(" ")}`);
        assert.doesNotMatch(result.out, /TypeError|\n +at /, `${name}, ${args.join(" ")}`);
        if (args[0] !== "check") assert.ok(result.out.includes(name), `${name}, ${args.join(" ")}: ${result.out}`);
      }
      assert.deepEqual(snapshot(root), before, name);
    }
  });
});

test("a task that lacks a part only its own change needs is named, and check reports broken criteria instead of crashing", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "W-1", title: "One", objective: "x" }]);
    const good = readTask(root, "W-1");
    for (const section of ["timestamps", "git", "human_intervention", "execution_history"]) {
      const task = structuredClone(good);
      delete task.tracking[section];
      writeJsonFile(projectFile(root, "tasks", "W-1.json"), task);
      for (const args of [["set", "W-1", "blocked", "--error", "x"], ["drop", "W-1", "--reason", "x"], ["edit", "W-1", "--title", "New"]]) {
        const result = run(root, ...args, "--root", root);
        assert.equal(result.code, 1, result.out);
        assert.ok(result.out.includes(`error: tasks/W-1.json: tracking.${section} is missing`), `${args[0]}: ${result.out}`);
      }
      assert.deepEqual(readTask(root, "W-1"), task);
      assert.equal(run(root, "next", "--root", root).code, 0, "another command does not need that part");
    }
    writeJsonFile(projectFile(root, "tasks", "W-1.json"), { ...good, context: undefined, requirements: undefined });
    assert.match(run(root, "edit", "--root", root, "W-1", "--files", "a=b").out, /tasks\/W-1\.json: keys differ from the template \(missing: .*context/);
    assert.equal(run(root, "show", "--root", root, "W-1").code, 0);
    for (const criteria of [[null], [{ ...good.acceptance_criteria[0], requirement_ids: "FR-L001" }], {}]) {
      writeJsonFile(projectFile(root, "tasks", "W-1.json"), { ...good, acceptance_criteria: criteria });
      const checked = run(root, "check", "--root", root);
      assert.equal(checked.code, 1);
      assert.match(checked.out, /tasks\/W-1\.json\.acceptance_criteria.*: expected an/);
      assert.match(checked.out, /problem\(s\)/);
    }
  });
});

test("adopt names every rule text it drops because it differs from the template", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const taskPath = path.join(folder, "tasks", "DM-003.json");
    const task = readJsonFile(taskPath);
    task.implementation.rules = ["Never call the vendor API in tests"];
    writeJsonFile(taskPath, task);
    const root = makeGitRepo(path.join(dir, "repo"));
    const adopted = run(root, "adopt", "--root", root, folder);
    assert.equal(adopted.code, 0, adopted.out);
    assert.deepEqual(adopted.out.match(/^.*differed.*$/gm), ["DM-003: implementation.rules differed from the template and was dropped"]);
  });
});

test("adopt refuses two task ids that differ only in case", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    const task = readJsonFile(path.join(folder, "tasks", "DM-003.json"));
    writeJsonFile(path.join(folder, "tasks", "done", "dm-003.json"), { ...task, task_id: "dm-003" });
    const root = makeGitRepo(path.join(dir, "repo"));
    const result = run(root, "adopt", "--root", root, folder);
    assert.equal(result.code, 1, result.out);
    assert.match(result.out, /done\/dm-003\.json: duplicate task_id dm-003/);
    assert.equal(fs.existsSync(projectFile(root)), false);
  });
});

const HALF_WRITTEN_MS = 1500;

test("check looks again under the project lock, so a change another run is still writing is no problem", async () => {
  fs.mkdirSync(TEMP_BASE, { recursive: true });
  const dir = fs.mkdtempSync(path.join(TEMP_BASE, "test-"));
  const root = makeProject(path.join(dir, "repo"));
  const lockDir = projectLockDir(root);
  try {
    importSample(dir, root, [{ id: "H-1", title: "One", objective: "x" }]);
    const before = snapshot(projectFile(root));
    const rowsPath = writeRows(dir, [{ id: "H-1-a", title: "Part", objective: "x" }]);
    assert.equal(run(root, "split", "--root", root, "H-1", rowsPath).code, 0);
    const after = snapshot(projectFile(root));
    const taskFile = path.join("tasks", "H-1.json");
    const restore = (files) => Object.entries(files).forEach(([name, text]) => fs.writeFileSync(projectFile(root, name), text, "latin1"));
    // the state between the two writes of the split: the parent waits for a subtask that has no file yet
    fs.rmSync(projectFile(root, "tasks", "H-1-a.json"));
    restore({ ...before, [taskFile]: after[taskFile] });
    fs.mkdirSync(lockDir);
    fs.writeFileSync(path.join(lockDir, "owner.json"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));

    const kept = runWithEnv(root, { TASKS_LOCK_WAIT_MS: "300" }, "check", "--root", root);
    assert.equal(kept.code, 1);
    assert.match(kept.out, /depends_on unknown task H-1-a/, "a lock that stays taken hides no problem");
    assert.match(kept.out, /note: .*run check again/);

    const checking = runAsync(root, "check", "--root", root);
    await new Promise((resolve) => setTimeout(resolve, HALF_WRITTEN_MS));
    restore(after);
    fs.rmSync(lockDir, { recursive: true });
    const checked = await checking;
    assert.equal(checked.code, 0, checked.out);
    assert.match(checked.out, /^ok: 2 task\(s\) checked/);
    assert.equal(fs.existsSync(lockDir), false);
  } finally {
    fs.rmSync(lockDir, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a second done keeps the completion date unless --date is given; done after another status gets a new one", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      { id: "K-1", title: "One", objective: "x" },
      { id: "K-2", title: "Old", objective: "x", status: "done" },
    ]);
    const dates = (id) => [readTask(root, id).tracking.timestamps.completed_at, readTask(root, id).tracking.done_date];
    const done = (id, ...args) => {
      const result = run(root, "set", "--root", root, id, "done", "--result", "AC-001=pass:ok", ...args);
      assert.equal(result.code, 0, result.out);
      assert.equal(run(root, "check", "--root", root).code, 0);
    };
    done("K-1", "--date", "2025-03-04");
    done("K-1", "--commit", "abc1234");
    assert.deepEqual(dates("K-1"), ["2025-03-04", "2025-03-04"]);
    assert.equal(readTask(root, "K-1").tracking.done_commit, "abc1234");
    done("K-1", "--date", "2025-03-05");
    assert.deepEqual(dates("K-1"), ["2025-03-05", "2025-03-05"]);
    done("K-2", "--commit", "abc1234");
    assert.deepEqual(dates("K-2"), [null, null], "an unknown date is not invented");
    assert.equal(run(root, "set", "--root", root, "K-1", "todo").code, 0);
    done("K-1");
    assert.notEqual(dates("K-1")[1], "2025-03-05");
    assert.match(dates("K-1")[0], /^\d{4}-\d\d-\d\dT/);
  });
});

test("--date refuses a day or time that does not exist", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "D-1", title: "One", objective: "x" }]);
    const before = snapshot(root);
    const setDone = (date) => run(root, "set", "--root", root, "D-1", "done", "--result", "AC-001=pass:ok", "--date", date);
    for (const date of ["2026-31-12", "2026-02-30", "2027-02-29", "2026-99-99", "2026-02-30T10:00:00Z", "2026-03-01T25:00:00Z"]) {
      const result = setDone(date);
      assert.equal(result.code, 1, `${date}: ${result.out}`);
      assert.match(result.out, /^error: --date must be an existing day/, date);
    }
    assert.deepEqual(snapshot(root), before);
    for (const date of ["2028-02-29", "2026-12-31T23:59:59Z"]) {
      const result = setDone(date);
      assert.equal(result.code, 0, `${date}: ${result.out}`);
      assert.equal(readTask(root, "D-1").tracking.timestamps.completed_at, date);
    }
  });
});

test("mode tracked: init and git-mode note, and check reports, that a rule of the user keeps the folder out of git", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "repo"));
    const rule = /git ignores \.agents\/project\/config\.json by the rule \.gitignore:2:\.agents\//;
    fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n.agents/\n");
    const initialised = run(root, "init", "--git", "tracked");
    assert.equal(initialised.code, 0, initialised.out);
    assert.match(initialised.out, /^note: .*$/m);
    assert.match(initialised.out, rule);
    const checked = run(root, "check");
    assert.equal(checked.code, 1);
    assert.match(checked.out, rule);
    assert.match(checked.out, /1 problem\(s\)/);
    assert.match(run(root, "git-mode", "tracked").out, rule);

    // a later rule that takes the folder back in, or no rule at all
    for (const text of ["*.json\n!.agents/project/**\n", "node_modules/\n"]) {
      fs.writeFileSync(path.join(root, ".gitignore"), text);
      assert.doesNotMatch(run(root, "init").out, /note:/);
      const clean = run(root, "check");
      assert.equal(clean.code, 0, clean.out);
    }
  });
});

test("requirements reports the rows of a table whose columns it does not know, and leaves tables that only name known IDs alone", () => {
  withTempDir((dir) => {
    const functional = "| ID | Requirement | Source | Verification |\n|---|---|---|---|\n| FR-001 | Shows it. | owner | unit_test |\n";
    const broken = runRequirements(dir, `${functional}
| ID | Category | Quality | Threshold | Verification |
|---|---|---|---|---|
| NFR-001 | performance | is fast | quick | whatever |

| ID | Description | Verification |
|---|---|---|
| FR-001 | Again. | unit_test |

| Edge case | Expected |
|---|---|
| EC-001 | Shows a hint |
| FR-001 | named above |

| BR-001 | a row without a header | owner | unit_test |
`);
    assert.equal(broken.code, 1);
    assert.deepEqual(broken.out.match(/^REQUIREMENTS\.md:\d+: \S+/gm), [
      "REQUIREMENTS.md:7: NFR-001", "REQUIREMENTS.md:11: FR-001", "REQUIREMENTS.md:15: EC-001", "REQUIREMENTS.md:18: BR-001",
    ]);
    assert.match(broken.out, /:7: NFR-001 .*needs the columns ID, Category, Requirement, Target, Verification$/m);
    assert.match(broken.out, /4 problem\(s\)/);

    const harmless = runRequirements(dir, `${functional}
| Requirement | Tasks |
|---|---|
| FR-001 | T-1 |

| ID | Question |
|---|---|
| Q-001 | Who decides? |
`);
    assert.equal(harmless.code, 0, harmless.out);
    assert.match(harmless.out, /ok: 1 requirement row\(s\) checked/);
  });
});

// Runs tasks.mjs with a preload in which the first `times` calls of fs.<method> on a matching path fail with EPERM,
// after the code `first` (a call that did a part of its work before it was refused).
function runWithRefusal(dir, root, { method, pathPattern, times, first = "" }, extraEnv, ...args) {
  const preload = path.join(dir, `refuse-${method}.cjs`);
  fs.writeFileSync(preload, `
    const fs = require("node:fs");
    const original = fs.${method};
    let left = ${times};
    fs.${method} = (target, ...rest) => {
      if (left > 0 && ${pathPattern}.test(String(target))) {
        left -= 1;
        ${first}
        throw Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM" });
      }
      return original(target, ...rest);
    };
  `);
  return runWithEnv(root, { NODE_OPTIONS: `--require "${preload.replaceAll("\\", "/")}"`, ...extraEnv }, ...args, "--root", root);
}

test("a refused write of the lock's owner file is tried again, and one that lasts leaves no lock and is named", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "L-1", title: "Lock", objective: "x" }]);
    const refusal = { method: "writeFileSync", pathPattern: "/agents-tasks-lock-.*owner\\.json$/" };
    const once = runWithRefusal(dir, root, { ...refusal, times: 1 }, { TASKS_LOCK_WAIT_MS: "2000" }, "set", "L-1", "doing");
    assert.equal(once.code, 0, once.out);
    assert.equal(readTask(root, "L-1").tracking.status, "doing");
    assert.equal(fs.existsSync(projectLockDir(root)), false);

    const lasting = runWithRefusal(dir, root, { ...refusal, times: "Infinity" }, { TASKS_LOCK_WAIT_MS: "300" }, "set", "L-1", "todo");
    assert.equal(lasting.code, 1);
    assert.match(lasting.out, /^error: the project lock .* could not be made \(EPERM\)/);
    assert.equal(readTask(root, "L-1").tracking.status, "doing");
    assert.equal(fs.existsSync(projectLockDir(root)), false, "the next run finds no lock without an owner");
  });
});

test("a refused removal of the lock is one warning line: the change is saved, the exit code stays 0 and the next run takes the lock over", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "L-1", title: "Lock", objective: "x" }]);
    // the system deletes the content of the folder and then refuses the folder itself
    const refusal = { method: "rmSync", pathPattern: "/agents-tasks-lock-[0-9a-f]+$/", first: "original(`${target}/owner.json`, { force: true });" };
    const shortWait = { TASKS_LOCK_WAIT_MS: "2000" };
    const warnings = (result) => result.out.match(/^warning: lock folder .*$/gm) ?? [];
    try {
      const result = runWithRefusal(dir, root, { ...refusal, times: "Infinity" }, {}, "set", "L-1", "doing");
      assert.equal(result.code, 0, result.out);
      assert.match(result.out, /^L-1 -> doing$/m);
      assert.equal(warnings(result).length, 1, result.out);
      assert.match(warnings(result)[0], /not removed \(EPERM\); the next run takes it over$/);
      assert.equal(readTask(root, "L-1").tracking.status, "doing");

      const next = runWithRefusal(dir, root, { ...refusal, times: 1 }, shortWait, "set", "L-1", "blocked", "--error", "x");
      assert.equal(next.code, 0, `the lock of the ended run is taken over, also when that is refused once: ${next.out}`);
      assert.deepEqual(warnings(next), []);
      assert.equal(fs.existsSync(projectLockDir(root)), false);

      const isGone = runWithRefusal(dir, root, { ...refusal, first: "original(target, ...rest);", times: 1 }, {}, "set", "L-1", "todo");
      assert.equal(isGone.code, 0, isGone.out);
      assert.deepEqual(warnings(isGone), [], "a folder that is gone after all is nothing to report");

      // a folder in the place of the owner file: the owner cannot be written again
      const first = `${refusal.first} fs.mkdirSync(\`\${target}/owner.json\`);`;
      const ownerless = runWithRefusal(dir, root, { ...refusal, first, times: "Infinity" }, {}, "set", "L-1", "doing");
      assert.equal(ownerless.code, 0, ownerless.out);
      assert.match(warnings(ownerless)[0], /not removed \(EPERM\); it is taken over after a minute$/);
    } finally {
      fs.rmSync(projectLockDir(root), { recursive: true, force: true });
    }
  });
});

// No command sets or reads these three fields, so a change by hand would be a wish nobody sees: check reports it.
test("check reports a changed allow_creation, allow_modification or expected_result", () => {
  withTempDir((dir) => {
    makeProject(dir);
    const added = run(dir, "add", "DM-1", "--title", "One", "--objective", "Do one thing.", "--criteria", "It is done.", "--verify", "unit_test", "--root", dir);
    assert.equal(added.code, 0, added.out);
    const file = projectFile(dir, "tasks", "DM-1.json");
    const task = readJsonFile(file);
    task.constraints.file_operations.allow_creation = false;
    task.constraints.file_operations.allow_modification = false;
    task.validation.expected_result = "some_checks_pass";
    writeJsonFile(file, task);
    const checked = run(dir, "check", "--root", dir);
    assert.equal(checked.code, 1, checked.out);
    for (const field of ["constraints.file_operations.allow_creation", "constraints.file_operations.allow_modification", "validation.expected_result"]) {
      assert.match(checked.out, new RegExp(`tasks/DM-1.json: ${field.replaceAll(".", "\\.")} must stay`));
    }
    assert.match(checked.out, /3 problem\(s\)/);
  });
});

// ---------- audit 4: locks, adopt, ids, ignore files, a refused repository ----------

// A preload that hands the lock to another run at the first fs.<method> on a matching path, then goes on.
function runWithTakeover(dir, root, method, pathPattern, ...args) {
  const preload = path.join(dir, `takeover-${method}.cjs`);
  const ownerFile = path.join(projectLockDir(root), "owner.json");
  fs.writeFileSync(preload, `
    const fs = require("node:fs");
    const original = fs.${method};
    const write = fs.writeFileSync;
    let isTaken = false;
    fs.${method} = (target, ...rest) => {
      if (!isTaken && ${pathPattern}.test(String(target))) {
        isTaken = true;
        write(${JSON.stringify(ownerFile)}, JSON.stringify({ pid: ${process.pid}, startedAt: new Date().toISOString() }));
      }
      return original(target, ...rest);
    };
  `);
  return runWithEnv(root, { NODE_OPTIONS: `--require "${preload.replaceAll("\\", "/")}"` }, ...args, "--root", root);
}

test("a run whose lock was taken over writes nothing and leaves the other run's lock", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "L-1", title: "Lock", objective: "x" }]);
    const lockDir = projectLockDir(root);
    try {
      const before = snapshot(root);
      const late = runWithTakeover(dir, root, "readFileSync", "/L-1\\.json$/", "set", "L-1", "doing");
      assert.equal(late.code, 1, late.out);
      assert.match(late.out, /the lock was taken over, nothing written; run again/);
      assert.deepEqual(snapshot(root), before);
      assert.ok(fs.existsSync(lockDir), "the other run's lock is still there");
      fs.rmSync(lockDir, { recursive: true, force: true });

      // Taken over after the last write: the release still leaves the other run's lock.
      const released = runWithTakeover(dir, root, "renameSync", "/TASKS\\.md\\.\\d+\\.tmp$/", "build");
      assert.ok(fs.existsSync(lockDir), released.out);
    } finally {
      fs.rmSync(lockDir, { recursive: true, force: true });
    }
  });
});

test("a temp folder that does not exist is named, not reported as another run's lock", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "L-1", title: "Lock", objective: "x" }]);
    const missing = path.join(dir, "no-such-temp");
    const result = runWithEnv(root, { TMPDIR: missing, TEMP: missing, TMP: missing }, "set", "--root", root, "L-1", "doing");
    assert.equal(result.code, 1, result.out);
    assert.match(result.out, /^error: the project lock .*no-such-temp.* could not be made \(ENOENT\)/);
  });
});

test("adopt names what of the source it does not copy", () => {
  withTempDir((dir) => {
    const folder = makeHandoffsFolder(dir);
    fs.mkdirSync(path.join(folder, "research"));
    fs.writeFileSync(path.join(folder, "notes.txt"), "n\n");
    const root = makeGitRepo(path.join(dir, "repo"));
    const adopted = run(root, "adopt", "--root", root, folder);
    assert.equal(adopted.code, 0, adopted.out);
    assert.match(adopted.out, /^not copied: notes\.txt, research$/m);
  });
});

test("an id that is a number or index is refused with its row, and nothing changes", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root);
    const before = snapshot(root);
    for (const id of ["index", "Index", 12]) {
      const rows = writeRows(dir, [{ id, title: "T", objective: "O" }]);
      for (const force of [[], ["--force"]]) {
        const result = run(root, "import", "--root", root, rows, ...force);
        assert.equal(result.code, 1, result.out);
        assert.match(result.out, /^error: row 0: id ".*" is not a safe file name\r?\n$/);
      }
    }
    assert.deepEqual(snapshot(root), before);
  });
});

test("init and git-mode keep the bytes of a .gitignore that is not UTF-8, and refuse a UTF-16 one", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "page"));
    const gitignore = path.join(root, ".gitignore");
    const codePage = Buffer.from("caf\xe9/\r\n", "latin1");
    fs.writeFileSync(gitignore, codePage);
    assert.equal(run(root, "init", "--root", root, "--git", "ignored").code, 0);
    assert.ok(isIgnored(root));
    assert.equal(run(root, "git-mode", "--root", root, "tracked").code, 0);
    assert.deepEqual(fs.readFileSync(gitignore), codePage);

    const wide = Buffer.from("\ufeffdist/\r\n", "utf16le");
    fs.writeFileSync(gitignore, wide);
    const refused = run(root, "git-mode", "--root", root, "ignored");
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /UTF-16/);
    assert.deepEqual(fs.readFileSync(gitignore), wide);
    assert.equal(readJsonFile(projectFile(root, "config.json")).git, "tracked");
  });
});

test("a repository git refuses is named, not taken for none", () => {
  withTempDir((dir) => {
    const root = makeGitRepo(path.join(dir, "repo"));
    assert.equal(run(root, "init", "--root", root, "--git", "local").code, 0);
    const emptyConfig = path.join(dir, "gitconfig");
    fs.writeFileSync(emptyConfig, "");
    const refused = { GIT_TEST_ASSUME_DIFFERENT_OWNER: "1", GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: "1" };
    const before = snapshot(root);
    for (const args of [["next"], ["git-mode", "tracked", "--root", root]]) {
      const result = runWithEnv(root, refused, ...args);
      assert.equal(result.code, 1, result.out);
      assert.match(result.out, /dubious ownership/);
    }
    assert.deepEqual(snapshot(root), before);
  });
});

test("an id in another letter case is refused and names the task", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "DM-1", title: "One", objective: "x" }]);
    const before = snapshot(root);
    const rows = writeRows(dir, [{ id: "dm-1", title: "Other", objective: "y" }]);
    for (const args of [["set", "dm-1", "doing"], ["edit", "dm-1", "--title", "New"], ["import", rows, "--force"]]) {
      const result = run(root, ...args, "--root", root);
      assert.equal(result.code, 1, result.out);
      assert.match(result.out, /DM-1/);
    }
    assert.deepEqual(snapshot(root), before);
  });
});

test("reopening a task names its finished dependants, and a done task takes no open dependency", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      { id: "A-1", title: "One", objective: "x", status: "done", done_date: "2026-11-01" },
      { id: "A-2", title: "Two", objective: "x", status: "done", done_date: "2026-11-01", depends_on: ["A-1"] },
      { id: "A-3", title: "Three", objective: "x" },
    ]);
    const reopened = run(root, "set", "--root", root, "A-1", "todo");
    assert.equal(reopened.code, 0, reopened.out);
    assert.match(reopened.out, /^note: done tasks depend on it: A-2$/m);

    const before = snapshot(root);
    const edited = run(root, "edit", "--root", root, "A-2", "--depends-on", "A-1,A-3");
    assert.equal(edited.code, 1, edited.out);
    assert.match(edited.out, /A-2 is done: it cannot depend on the open A-1, A-3/);
    assert.deepEqual(snapshot(root), before);
  });
});

test("drop keeps the note the task had", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [{ id: "A-3", title: "Three", objective: "x" }]);
    assert.equal(run(root, "set", "--root", root, "A-3", "blocked", "--note", "half done: see branch x").code, 0);
    assert.equal(run(root, "drop", "--root", root, "A-3", "--reason", "not needed").code, 0);
    assert.equal(readTask(root, "A-3").tracking.execution_history.resume_note, "dropped: not needed (note before: half done: see branch x)");
  });
});

test("split names a parent that has the order of its dependency, and works after edit --order", () => {
  withTempDir((dir) => {
    const root = makeProject(path.join(dir, "repo"));
    importSample(dir, root, [
      { id: "E-1", title: "One", objective: "x", order: 10 },
      { id: "E-2", title: "Two", objective: "x", order: 10, depends_on: ["E-1"] },
    ]);
    const rows = writeRows(dir, [{ id: "E-2-a", title: "Part", objective: "x" }]);
    const refused = run(root, "split", "--root", root, "E-2", rows);
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /E-2 has the same order as E-1: give it a higher one with edit --order first/);
    assert.equal(run(root, "edit", "--root", root, "E-2", "--order", "20").code, 0);
    const split = run(root, "split", "--root", root, "E-2", rows);
    assert.equal(split.code, 0, split.out);
  });
});
