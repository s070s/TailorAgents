// Checks the engineering skills against the scratch render of every client: each description fits its limit and holds
// trigger words no other skill's description has, each body names its neighbours, the evals cover the three kinds of
// case, and the reference tables hold every topic they promise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, describeEachClient, fullRunTest } from '../support/rendered-clients.mjs';
import { readFrontmatter, readJson } from '../support/tree-files.mjs';

const MINIMUM_EVALS = 3;
const SKILLS = [
  {
    name: 'maintainable-code',
    maxDescription: 90,
    triggers: ['refactor', 'dedupe', 'tech debt', 'solid'],
    neighbours: ['system-design', 'tech-stack-architect', 'project-conventions', 'performance-engineering'],
    handOver: 'system-design',
  },
  {
    name: 'system-design',
    maxDescription: 115,
    triggers: ['design.md', 'adrs', 'monolith', 'services', 'capacity'],
    neighbours: ['project-spec', 'project-requirements', 'project-conventions', 'maintainable-code', 'tech-stack-architect', 'performance-engineering', 'security-audit', 'tech-guides'],
    handOver: 'project-spec',
  },
  {
    name: 'tech-stack-architect',
    maxDescription: 115,
    triggers: ['choose the stack', 'new project', 'major technology'],
    neighbours: ['system-design', 'tech-guides', 'dependency-upgrades', 'project-init', 'project-requirements', 'source-verified-research', 'maintainable-code'],
    handOver: 'dependency-upgrades',
  },
  {
    name: 'performance-engineering',
    maxDescription: 97,
    triggers: ['profile and speed up', 'slow app', 'hotspots', 'load tests'],
    neighbours: ['measure', 'lighthouse', 'system-design', 'maintainable-code', 'debug-protocol', 'code-health', 'tech-guides'],
    handOver: 'lighthouse',
  },
];

// The rows of every markdown table under `heading` (of the whole text without one), each as its trimmed cells.
function tableRows(text, heading = '') {
  const section = heading ? text.split(`\n${heading}\n`)[1]?.split('\n## ')[0] ?? '' : text;
  return section.split('\n').filter(line => line.startsWith('|') && !line.startsWith('|---')).map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
}

describeEachClient(ALL_CLIENTS, target => {
  const skillsDir = path.join(target.treeDir, 'skills');
  const skillText = (skill, ...parts) => fs.readFileSync(path.join(skillsDir, skill, ...parts), 'utf8').replace(/\r\n/g, '\n');
  const sharedTest = fullRunTest(target);

  for (const skill of SKILLS) {
    test(`${skill.name}: the description fits its limit and its trigger words belong to no other skill`, () => {
      const descriptions = fs.readdirSync(skillsDir, { withFileTypes: true }).filter(entry => entry.isDirectory())
        .map(entry => [entry.name, readFrontmatter(path.join(skillsDir, entry.name, 'SKILL.md')).description.toLowerCase()]);
      const own = new Map(descriptions).get(skill.name);
      assert.ok(own.length <= skill.maxDescription, `${own.length} characters`);
      for (const trigger of skill.triggers) {
        assert.ok(own.includes(trigger), `"${trigger}" is missing`);
        const others = descriptions.filter(([name, text]) => name !== skill.name && text.includes(trigger)).map(([name]) => name);
        assert.deepEqual(others, [], `"${trigger}" is also a trigger of`);
      }
    });

    sharedTest(`${skill.name}: the body names its neighbours, and an eval hands over to ${skill.handOver}`, () => {
      const body = skillText(skill.name, 'SKILL.md') + fs.readdirSync(path.join(skillsDir, skill.name, 'references')).map(file => skillText(skill.name, 'references', file)).join('\n');
      for (const neighbour of skill.neighbours) {
        assert.match(body, new RegExp(`skill \`?${neighbour}\\b`));
        assert.ok(fs.existsSync(path.join(skillsDir, neighbour, 'SKILL.md')), `skill ${neighbour} is not installed`);
      }
      const { skill_name: evalSkill, evals } = readJson(path.join(path.join(import.meta.dirname, '..', '..', 'core', 'skills'), skill.name, 'evals', 'evals.json'));
      assert.equal(evalSkill, skill.name);
      assert.ok(evals.length >= MINIMUM_EVALS);
      assert.ok(evals.some(item => item.assertions.some(line => line.includes(`skill ${skill.handOver}`))), 'no eval goes to the neighbour');
    });
  }

  sharedTest('maintainable-code: every principle says when to use it, when not, and how to check it', () => {
    const rows = tableRows(skillText('maintainable-code', 'references', 'principles.md')).filter(cells => !['Principle', 'Kind'].includes(cells[0]));
    for (const cells of rows) {
      assert.equal(cells.length, 4, cells[0]);
      for (const cell of cells) assert.notEqual(cell, '', cells[0]);
    }
    const names = rows.map(cells => cells[0]).join('\n');
    const principles = ['Single responsibility', 'Open/closed', 'Liskov substitution', 'Interface segregation', 'Dependency inversion', 'DRY', 'KISS',
      'Separation of concerns', 'Clean Architecture', 'Dependency injection', 'Lifetimes', 'Maintainability', 'Domain-driven design', 'CQRS', 'Design pattern',
      'Unnecessary complexity', 'Architecture violation', 'Maintainability risk'];
    for (const principle of principles) assert.ok(names.includes(principle), principle);
  });

  sharedTest('system-design: every decision of the request has a default, the facts against it and what follows', () => {
    const rows = tableRows(skillText('system-design', 'references', 'decisions.md')).filter(cells => cells[0] !== 'Decision');
    for (const cells of rows) assert.ok(cells.length === 4 && cells.every(Boolean), cells[0]);
    const names = rows.map(cells => cells[0]).join('\n');
    const decisions = ['Clean Architecture', 'Domain-driven design', 'SOLID and design patterns', 'Microservices or modular monolith', 'Database design', 'Database optimisation',
      'Caching', 'queues', 'Event-driven architecture', 'Distributed systems', 'Scalability', 'Reliability and fault tolerance', 'Security architecture'];
    for (const decision of decisions) assert.ok(names.includes(decision), decision);
  });

  sharedTest('tech-stack-architect: every area and deliverable of the request has its place, and the set-up and planning skills call it', () => {
    const rows = tableRows(skillText('tech-stack-architect', 'references', 'areas.md')).filter(cells => cells[0] !== 'Area');
    for (const cells of rows) assert.ok(cells.length === 4 && cells.every(Boolean), cells[0]);
    const names = rows.map(cells => cells[0]).join('\n');
    const areas = ['language', 'Framework', 'Backend', 'Frontend', 'Database', 'Data access', 'Messaging and background', 'Caching', 'Sign-in and permissions', 'Hosting', 'CI/CD', 'Monitoring and logging', 'Test frameworks'];
    for (const area of areas) assert.ok(names.includes(area), area);
    const template = skillText('tech-stack-architect', 'references', 'evaluation-template.md');
    const deliverables = ['1. Requirements', '2. Recommended stack', '3. Architecture', '4. Comparison', '5. Compatibility', '6. Cost and complexity', '7. Risks and trade-offs', '8. Rejected', '9. Roadmap', '10. Decision records'];
    for (const heading of deliverables) assert.ok(template.includes(`\n## ${heading}\n`), heading);
    for (const caller of ['project-init', 'project-spec', 'system-design', 'dependency-upgrades']) assert.match(skillText(caller, 'SKILL.md'), /skill tech-stack-architect/, caller);
  });

  sharedTest('performance-engineering: every topic of the request has a row, and the steps name the references and the compare script', () => {
    const topics = skillText('performance-engineering', 'references', 'topics.md');
    const names = tableRows(topics).map(cells => { assert.ok(cells.every(Boolean), cells[0]); return cells[0].toLowerCase(); }).join('\n');
    const requested = ['cpu', 'memory', 'disk and file i/o', 'network', 'database', 'inefficient algorithm', 'became slower', 'garbage collection', 'allocations', 'concurrency', 'thread pool',
      'collections', 'object pooling', 'dependency injection overhead', 'slow query', 'query plan and cost', 'n+1', 'indexes', 'entity framework core', 'connection pool', 'unnecessary layers',
      'service boundaries', 'caching', 'background work', 'throughput', 'benchmark tools', 'load and stress', 'no premature optimisation', 'correctness before speed', 'rank by impact', 'trade-offs'];
    for (const topic of requested) assert.ok(names.includes(topic), topic);
    const body = skillText('performance-engineering', 'SKILL.md');
    for (const pointer of ['references/topics.md', 'references/load-and-regression.md', 'scripts/compare.mjs', 'expected gain']) assert.ok(body.includes(pointer), pointer);
  });

  sharedTest('system-design: the templates hold both forms, the record and one example of each diagram kind', () => {
    const template = skillText('system-design', 'references', 'design-template.md');
    for (const heading of ['## Short form', '## Full form', '## 3. Capacity', '## 4. Data', '## 5. Interfaces', '## 8. Reliability', '## 9. Security', '## 10. Performance']) {
      assert.ok(template.includes(`\n${heading}\n`), heading);
    }
    const diagramKinds = [...template.matchAll(/```mermaid\n(\w+)[^`]*\n```/g)].map(match => match[1]);
    assert.deepEqual(diagramKinds, ['flowchart', 'flowchart', 'erDiagram', 'sequenceDiagram']);
    const record = skillText('system-design', 'references', 'adr-template.md');
    for (const heading of ['## Situation', '## Decision', '## Options', '## Consequences', '## Look again when']) assert.ok(record.includes(`\n${heading}\n`), heading);
    assert.match(skillText('project-docs', 'references', 'catalog.md'), /Decision records \(ADR; template: `references\/adr-template\.md` of skill system-design\)/);
  });
});
