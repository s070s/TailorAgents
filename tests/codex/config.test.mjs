// The repo's config.toml template for Codex (clients/codex/files/config.toml) and the sandbox line of the rendered rules.
// install.ps1 fills <TEMP> and <CFG> with the PC's paths, the config dir a PC chose too (tests/install/codex.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_DIR, renderClient } from '../../tools/render.mjs';
import { parseToml } from '../../tools/toml-merge.mjs';

const CONFIG = parseToml(fs.readFileSync(path.join(REPO_DIR, 'clients', 'codex', 'files', 'config.toml'), 'utf8')).data;
// what Codex gives a server to start without the key (CLIENT-FACTS, Codex "MCP server tables")
const DEFAULT_STARTUP_SECONDS = 30;

test('the Codex config keeps the skill descriptions in the model\'s skill list', () => {
  assert.equal(CONFIG.features.omit_skill_descriptions, false);
});

test('the Codex sandbox may write the temp folder and the notes folder, not the whole config dir', () => {
  assert.deepEqual(CONFIG.sandbox_workspace_write.writable_roots, ['<TEMP>', '<CFG>/projects']);
});

test('the Codex servers that download code at their first start have a longer start time', () => {
  for (const name of ['ghidra-mcp', 'rea']) {
    assert.ok(Number(CONFIG.mcp_servers[name].startup_timeout_sec) > DEFAULT_STARTUP_SECONDS, name);
  }
});

test('the Codex rules name .git, .agents and .codex as outside the sandbox', () => {
  const sandboxLine = renderClient('codex').get('AGENTS.md').toString().split('\n').find(line => line.startsWith('- Sandbox:'));
  assert.ok(sandboxLine, 'the rules have a sandbox line');
  for (const folder of ['`.git`', '`.agents`', '`.codex`']) assert.ok(sandboxLine.includes(folder), folder);
});
