// node batch.mjs <BATCH> -> prints the batch (worktree, branch, base, files, findings with their verified details); no id -> list
import fs from 'node:fs'; const W = '@@WORK@@'; const B = JSON.parse(fs.readFileSync(`${W}/batches.json`, 'utf8')); const id = process.argv[2];
if (!id || !B[id]) { console.log(Object.keys(B).join(' ')); process.exit(id ? 1 : 0); }
const ids = JSON.parse(fs.readFileSync(`${W}/ids.json`, 'utf8')); const F = new Map(JSON.parse(fs.readFileSync(`${W}/findings.json`, 'utf8')).map(f => [f.id, f])); const b = B[id];
const pick = f => ({ id: f.id, registry: ids[f.id], severity: f.severity, lens: f.lens, route: f.route, title: f.title, location: f.location, symbol: f.symbol, evidence: f.evidence, scenario: f.scenario, root_cause: f.root_cause, fix: f.fix, better_fix: f.better_fix || undefined,
  fix_without_structure: f.structural ? f.fix_without_structure : undefined, structural: f.structural || undefined, verifier_note: f.why, fix_files: f.fix_files, clients: f.clients, test_idea: f.test_idea, covers: f.covers, note: f.coordinator_note });
let base = b.base; try { base = fs.readFileSync(`${W}/fix/${id}.base`, 'utf8').trim() || base; } catch {}
console.log(JSON.stringify({ batch: id, wave: b.wave, round: b.round, two_reviewers: !!b.risky, worktree: b.worktree, branch: b.branch, base, files: b.files, note: b.note, findings: b.findings.map(i => pick(F.get(i))) }, null, 1));
