// Checks the text of the teach-me skill in every client's render: it alone is triggered by a wish to be taught, its
// description hands research and coding over, and the skills and files its steps name exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

const TEACHING_WORDS = /\bteach\b|\bshow me how\b/i;

describeEachClient(ALL_CLIENTS, target => {
  const skillsDir = path.join(target.treeDir, 'skills');
  const textOf = (...parts) => fs.readFileSync(path.join(skillsDir, ...parts), 'utf8');
  const descriptionOf = name => /^description: (.*)$/m.exec(textOf(name, 'SKILL.md'))[1];

  test('the wish to be taught triggers this skill alone, and its description names the neighbours', () => {
    const names = fs.readdirSync(skillsDir).filter(name => fs.existsSync(path.join(skillsDir, name, 'SKILL.md')));
    assert.deepEqual(names.filter(name => TEACHING_WORDS.test(descriptionOf(name))), ['teach-me']);
    const description = descriptionOf('teach-me');
    assert.match(description, /Not for facts \(source-verified-research\) or coding/);
    assert.doesNotMatch(description.replace(/Not for.*/, ''), /research|verify|fact|cod(?:e|ing)|fix|implement/i);
  });

  test('every skill and reference its text names exists', () => {
    const text = textOf('teach-me', 'SKILL.md');
    const named = [...text.matchAll(/\bskill ([a-z]+(?:-[a-z]+)+)/g)].map(match => match[1]);
    assert.ok(named.includes('source-verified-research') && named.includes('persona-roles'), named.join(', '));
    for (const name of named) assert.ok(fs.existsSync(path.join(skillsDir, name, 'SKILL.md')), name);
    assert.ok(fs.existsSync(path.join(skillsDir, 'persona-roles', 'references', 'roles.md')));
  });
});
