// Checks that the test-first skill reaches every client's render, and that the places that describe tests=tdd (the
// workflow skill, the tests rule, project-tasks' Done step) name it, against the scratch render of every client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';
import { readFrontmatter, readJson } from '../support/tree-files.mjs';
import { readManifest } from '../../tools/render.mjs';

const MINIMUM_EVALS = 3;

describeEachClient(ALL_CLIENTS, target => {
  const skillDir = path.join(target.treeDir, 'skills', 'tdd');
  const readText = relativePath => fs.readFileSync(path.join(target.treeDir, relativePath), 'utf8').replace(/\r\n/g, '\n');
  const lineStartingWith = (text, start) => text.split('\n').find(line => line.startsWith(start)) ?? '';

  test('the tdd skill is installed with its name, the proof format, and has evals in the repo', () => {
    const skillFile = path.join(skillDir, 'SKILL.md');
    assert.ok(fs.existsSync(skillFile), 'skills/tdd/SKILL.md is missing');
    assert.equal(readFrontmatter(skillFile).name, 'tdd');
    const body = readText('skills/tdd/SKILL.md');
    assert.match(body, /RED <test name>: /);
    assert.match(body, /GREEN <test name>: pass/);
    assert.match(body, /skill maintainable-code/);
    assert.ok(readJson(path.join(path.join(import.meta.dirname, '..', '..', 'core', 'skills'), 'tdd', 'evals', 'evals.json')).evals.length >= MINIMUM_EVALS);
  });

  test('the workflow skill, the tests rule and the Done step of project-tasks name skill tdd', () => {
    const workflow = readText('skills/workflow/SKILL.md');
    assert.match(lineStartingWith(workflow, '| `tdd` |'), /skill tdd/);
    assert.match(lineStartingWith(readText('skills/workflow/references/change-settings.md'), '| tests | tdd |'), /skill tdd/);
    // the one combination the two keys cannot both be followed in: which wins is said where each is read
    assert.match(lineStartingWith(workflow, '- `tests=tdd` with `test_each_task=off`:'), /filtered to itself/);
    assert.match(readText('skills/tdd/SKILL.md'), /`test_each_task=off`[^\n]*filtered to itself/);
    const testsRule = readText(readManifest(target.id).targets['rules/tests.md'] ?? 'rules/tests.md');
    assert.match(lineStartingWith(testsRule, '- The `workflow:` line (an agent: the test keys of its brief):'), /skill tdd/);
    const doneStep = lineStartingWith(readText('skills/project-tasks/SKILL.md'), '- Done:');
    assert.match(doneStep, /tests=tdd.*RED.*GREEN.*skill tdd/);
  });
});
