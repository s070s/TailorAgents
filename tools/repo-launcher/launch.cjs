'use strict';
// Starts the TailorAgents guards a repo carries for GitHub Copilot, OpenAI Codex or OpenCode, where nothing else does: in
// a cloud session, and on a PC without the global set-up. With that one (repo-files.json in the config dir, which
// install.ps1 writes) the same guards run from there, and this file only copies the skills' scripts: the client still takes
// the repo's copy of a skill. launch.json beside it names the client.
// Copilot and Codex run `node launch.cjs <event>` from the repo's hook file; OpenCode's plugin calls prepare().
// The guards run from the config dir, because they take the folder they lie in for it (copy-parts.cjs fills it).
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { copyParts } = require('./copy-parts.cjs');
const settings = require('./launch.json');

const REPO_DIR = path.resolve(__dirname, '..', '..');
const { env, child = '', fallback } = settings.configDir;
const CONFIG_DIR = process.env[env] ? path.join(process.env[env], child) : path.join(os.homedir(), fallback);
const SESSION_START = 'session-start';
const PRE_TOOL = 'pre-tool';
// where the repo's skills name their scripts (repo-clients.mjs)
const SKILLS_TARGET = 'tailor-agents/skills';
const hasGlobalSetup = () => fs.existsSync(path.join(CONFIG_DIR, 'repo-files.json'));

const REFUSALS = {
  copilot: reason => ({ permissionDecision: 'deny', permissionDecisionReason: reason }),
  codex: reason => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }),
};

const inRepo = parts => parts.map(([source, target]) => [path.join(REPO_DIR, source), target]);

function prepare() {
  copyParts(CONFIG_DIR, inRepo(settings.parts));
  return CONFIG_DIR;
}

// For a PC with the global set-up. No guard runs from these files, so a failed copy only warns; the PC's profile is its own.
function prepareSkills() {
  try {
    copyParts(CONFIG_DIR, inRepo(settings.parts.filter(([, target]) => target === SKILLS_TARGET)), { profile: false });
  } catch (error) {
    process.stderr.write(`repo set-up: the skill scripts could not be copied into ${CONFIG_DIR} (${error.message})\n`);
  }
}

function main(event) {
  if (hasGlobalSetup()) {
    if (event === SESSION_START) prepareSkills();
    return;
  }
  const adapter = path.join(CONFIG_DIR, settings.adapter);
  let failure = '';
  try {
    if (event === SESSION_START || !fs.existsSync(adapter)) prepare();
  } catch (error) {
    failure = error.message;
  }
  // the guards find the repo's own command rules here (Codex)
  const environment = { ...process.env, TAILOR_AGENTS_REPO_CONFIG: path.dirname(__dirname) };
  const result = spawnSync(process.execPath, [adapter, event], { input: fs.readFileSync(0), env: environment, encoding: 'utf8' });
  if (result.status === 0) {
    process.stdout.write(result.stdout);
    return;
  }
  // a guard that did not run refuses the call; any other event goes on
  if (event !== PRE_TOOL) return;
  const reason = `the guards of this repo could not run (${failure || result.error?.message || result.stderr.trim().split('\n').at(-1)}). Use: tell the user`;
  process.stdout.write(JSON.stringify(REFUSALS[settings.client](reason)));
}

module.exports = { hasGlobalSetup, prepare, prepareSkills };
if (require.main === module) main(process.argv[2]);
