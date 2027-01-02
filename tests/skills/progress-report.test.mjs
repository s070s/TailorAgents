// Checks the script of the progress-report skill (progress.mjs) on invented projects: task files, a ledger, git history,
// session records and measured runs, all in the scratch folder. Every run gets its own config folder and temp folder and
// a fixed "now" and time zone, so nothing of this PC is read. The logic is the same in every render: the full set runs
// on one client, the place and shape of the session records on each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLIENTS, SCRATCH_BASE, describeEachClient, fullRunTest, hookEnvironment } from '../support/rendered-clients.mjs';

const RUN_TIMEOUT_MS = 60000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
// two hours ahead of UTC in winter: midnight there is 22:00 UTC
const TIME_ZONE = 'Europe/Helsinki';
const NOW = '2026-12-10T12:00:00Z';
const FAST_LIMIT_MS = 5000;
const SESSION_VARIABLES = ['CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'COPILOT_AGENT_SESSION_ID'];
const SECRET_TEXT = 'words of the session nobody may print';

function writeText(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

function git(folder, args, date = NOW) {
  const env = { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  const result = spawnSync('git', args, { cwd: folder, env, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

function commit(repo, message, date) {
  git(repo, ['commit', '-q', '--allow-empty', '-m', message], date);
  return git(repo, ['rev-parse', '--short', 'HEAD']);
}

// An empty project (a git repo in a folder with a space) with its own config and temp folder.
function makeProject() {
  const base = path.join(SCRATCH_BASE, `progress-${crypto.randomBytes(5).toString('hex')}`);
  const project = { base, repo: path.join(base, 'my app'), config: path.join(base, 'config'), temp: path.join(base, 'temp') };
  for (const folder of [project.repo, project.config, project.temp]) fs.mkdirSync(folder, { recursive: true });
  git(project.repo, ['init', '-q', '-b', 'main']);
  git(project.repo, ['config', 'user.name', 'Test']);
  git(project.repo, ['config', 'user.email', 'test@example.com']);
  return project;
}

function task(id, status, extra = {}) {
  const { completedAt = null, results = [], ...tracking } = extra;
  return {
    task_id: id,
    tracking: { status, owner_required: false, depends_on: [], timestamps: { completed_at: completedAt }, done_date: null, done_commit: null, ...tracking },
    task: { title: `Title of ${id}` },
    acceptance_criteria: results.map((result, index) => ({ id: `AC-00${index + 1}`, result: { status: result } })),
  };
}

function writeTasks(folder, tasks) {
  for (const item of tasks) writeText(path.join(folder, `${item.task_id}.json`), JSON.stringify(item));
}

const projectTasks = project => path.join(project.repo, '.agents', 'project', 'tasks');
const recordFolder = project => path.join(project.config, 'projects', project.repo.replace(/[^A-Za-z0-9]/g, '-'));

// One time stamp every five minutes from start to end (both ISO texts), which is work without a gap.
function busy(start, end) {
  const stamps = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += 5 * MINUTE) stamps.push(new Date(time).toISOString());
  return stamps;
}

const claudeLines = (folder, stamps) => stamps.map(timestamp => ({ type: 'user', cwd: folder, timestamp, message: { content: SECRET_TEXT } }));

// How each client keeps a session: the record's place below the config folder and its lines.
const RECORD_SHAPES = {
  claude: (folder, id, stamps) => [
    path.join('projects', folder.replace(/[^A-Za-z0-9]/g, '-'), `${id}.jsonl`), [{ type: 'mode', mode: 'normal' }, ...claudeLines(folder, stamps)]],
  copilot: (folder, id, stamps) => [path.join('session-state', id, 'events.jsonl'), [
    { type: 'session.start', data: { sessionId: id, context: { cwd: folder } }, timestamp: stamps[0] },
    ...stamps.map(timestamp => ({ type: 'user.message', data: { content: SECRET_TEXT }, timestamp }))]],
  codex: (folder, id, stamps) => [path.join('sessions', '2026', '12', '09', `rollout-2026-12-09T10-00-00-${id}.jsonl`), [
    { type: 'session_meta', timestamp: stamps[0], payload: { id, cwd: folder } },
    ...stamps.map(timestamp => ({ type: 'response_item', timestamp, payload: { text: SECRET_TEXT } }))]],
};

const toLines = entries => `${entries.map(entry => JSON.stringify(entry)).join('\n')}\n`;

function writeSession(project, client, id, stamps, folder = project.repo) {
  const [place, lines] = RECORD_SHAPES[client](folder, id, stamps);
  writeText(path.join(project.config, place), toLines(lines));
}

describeEachClient(ALL_CLIENTS, target => {
  const SCRIPT = path.join(target.treeDir, 'skills', 'progress-report', 'scripts', 'progress.mjs');
  const fullTest = fullRunTest(target);

  function run(project, args = [], changes = {}) {
    const noSession = Object.fromEntries(SESSION_VARIABLES.map(name => [name, null]));
    const env = hookEnvironment(project.temp, { TMPDIR: project.temp, TZ: TIME_ZONE, ...noSession, [target.configDirEnv]: project.config, ...changes });
    return spawnSync(process.execPath, [SCRIPT, '--now', NOW, ...args], { cwd: project.repo, env, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
  }

  function report(project, args = [], changes = {}) {
    const result = run(project, ['--json', ...args], changes);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }

  // A line of heavy.mjs' durations.jsonl for this project: a run that ended at `end`.
  function writeRun(project, end, seconds) {
    const folder = git(project.repo, ['rev-parse', '--show-toplevel']).toLowerCase();
    const projectHash = crypto.createHash('sha256').update(folder).digest('hex').slice(0, 12);
    writeText(path.join(project.temp, target.tempName, 'durations.jsonl'),
      toLines([{ at: end, program: 'npm', commandHash: 'aaa', projectHash, seconds, exitCode: 0 }]));
  }

  test('the times come from this client\'s own session records; without known records they are unknown', () => {
    const project = makeProject();
    if (!RECORD_SHAPES[target.id]) {
      const { time } = report(project, ['--session', 'one']);
      assert.deepEqual([time.total, time.today, time.session], [null, null, null]);
      assert.match(time.reason, /does not know/);
      assert.match(run(project).stdout, /total unknown/);
      return;
    }
    const current = '22222222-aaaa-4aaa-8aaa-222222222222';
    writeSession(project, target.id, '11111111-aaaa-4aaa-8aaa-111111111111', busy('2026-12-09T10:00:00Z', '2026-12-09T11:00:00Z'));
    writeSession(project, target.id, current, busy('2026-12-10T10:00:00Z', '2026-12-10T10:30:00Z'));
    // another project whose folder name begins like this one's
    writeSession(project, target.id, '33333333-aaaa-4aaa-8aaa-333333333333', busy('2026-12-10T01:00:00Z', '2026-12-10T09:00:00Z'), path.join(project.base, 'my app two'));
    const { time } = report(project, ['--session', current]);
    assert.deepEqual([time.total, time.today, time.session], [1.5 * HOUR, 0.5 * HOUR, 0.5 * HOUR]);
    const text = run(project).stdout;
    assert.match(text, /total 1h 30m/);
    assert.doesNotMatch(text, /words of the session/);
  });

  fullTest('"progress?" belongs to this skill alone, and the ledger skill hands it over', () => {
    const skillsDir = path.join(target.treeDir, 'skills');
    const textOf = name => fs.readFileSync(path.join(skillsDir, name, 'SKILL.md'), 'utf8');
    const names = fs.readdirSync(skillsDir).filter(name => fs.existsSync(path.join(skillsDir, name, 'SKILL.md')));
    const owners = names.filter(name => /^description: .*(?:progress\?|how far are we)/m.test(textOf(name)));
    assert.deepEqual(owners, ['progress-report']);
    assert.match(textOf('progress-report'), /^description: .*Not for .*\(estimate-deadline\)/m);
    assert.match(textOf('program-ledger'), /^\| progress\? \| skill progress-report /m);
  });

  fullTest('counts, percent, groups, dropped tasks and tasks that look finished but are not marked', () => {
    const project = makeProject();
    writeTasks(projectTasks(project), [
      task('APP-SHOP-1', 'done'), task('APP-SHOP-2', 'done'), task('APP-SHOP-3', 'dropped'), task('APP-MAIL-1', 'done'),
      task('APP-MAIL-2', 'todo'), task('APP-MAIL-20', 'todo'), task('APP-MAIL-3', 'doing', { results: ['pass', 'pass'] }),
      task('APP-9', 'blocked_owner', { owner_required: true }), task('APP-10', 'blocked'),
    ]);
    const hash = commit(project.repo, 'mail: letters are sent (APP-MAIL-2)', '2026-12-08T10:00:00Z');
    const { progress, remaining } = report(project);
    assert.deepEqual([progress.done, progress.total, progress.percent, progress.dropped], [3, 8, 38, 1]);
    assert.deepEqual(progress.groups, [{ name: 'MAIL', done: 1, total: 4 }, { name: 'SHOP', done: 2, total: 2 }, { name: 'other', done: 0, total: 2 }]);
    assert.deepEqual(progress.unmarked.map(item => item.id), ['APP-MAIL-2', 'APP-MAIL-3']);
    assert.ok(progress.unmarked[0].reason.includes(hash), progress.unmarked[0].reason);
    assert.deepEqual([remaining.tasks, remaining.workable, remaining.owner, remaining.blocked], [5, 3, 1, 1]);
  });

  fullTest('a tasks folder elsewhere is read with its done folder, once per task', () => {
    const project = makeProject();
    const folder = path.join(project.base, 'handoffs', 'tasks');
    writeTasks(folder, [task('A-1', 'todo'), task('A-2', 'done')]);
    writeTasks(path.join(folder, 'done'), [task('A-2', 'done'), task('A-3', 'done')]);
    writeText(path.join(folder, 'index.json'), '{"tasks":[]}');
    const { progress } = report(project, ['--tasks', folder]);
    assert.deepEqual([progress.done, progress.total, progress.groups.length], [2, 3, 0]);
  });

  fullTest('a gap longer than the limit is left out, and wall-clock time is shown apart', () => {
    const project = makeProject();
    const stamps = [...busy('2026-12-10T08:00:00Z', '2026-12-10T09:00:00Z'), ...busy('2026-12-10T10:00:00Z', '2026-12-10T10:30:00Z')];
    writeSession(project, 'claude', 'one', stamps);
    const { time } = report(project, ['--session', 'one']);
    assert.equal(time.session, 1.5 * HOUR);
    assert.equal(time.wall.session, 2.5 * HOUR);
    assert.equal(report(project, ['--session', 'one', '--idle', '90']).time.session, 2.5 * HOUR);
  });

  fullTest('a session over two days: only the part after local midnight is today', () => {
    const project = makeProject();
    // 23:00 to 01:00 in Helsinki
    writeSession(project, 'claude', 'one', busy('2026-12-09T21:00:00Z', '2026-12-09T23:00:00Z'));
    const { time } = report(project, ['--session', 'one']);
    assert.deepEqual([time.total, time.today, time.session], [2 * HOUR, HOUR, 2 * HOUR]);
    assert.equal(time.wall.today, HOUR);
  });

  fullTest('two sessions at once and a session\'s helpers count once', () => {
    const project = makeProject();
    writeSession(project, 'claude', 'one', busy('2026-12-10T08:00:00Z', '2026-12-10T09:00:00Z'));
    writeSession(project, 'claude', 'two', busy('2026-12-10T08:30:00Z', '2026-12-10T09:30:00Z'));
    const helper = path.join(recordFolder(project), 'one', 'subagents', 'agent-a.jsonl');
    writeText(helper, toLines(claudeLines(project.repo, busy('2026-12-10T09:00:00Z', '2026-12-10T09:20:00Z'))));
    const { time } = report(project, ['--session', 'one']);
    assert.equal(time.total, 1.5 * HOUR);
    assert.equal(time.session, HOUR + 20 * MINUTE);
    assert.equal(time.sessions, 2);
  });

  fullTest('a measured long run fills its gap', () => {
    const project = makeProject();
    writeSession(project, 'claude', 'one', ['2026-12-10T08:00:00Z', '2026-12-10T08:40:00Z', '2026-12-10T08:45:00Z']);
    writeRun(project, '2026-12-10T08:40:00Z', 40 * 60);
    const { time } = report(project, ['--session', 'one']);
    assert.deepEqual([time.total, time.session], [45 * MINUTE, 45 * MINUTE]);
  });

  fullTest('missing records, a damaged line and an unknown session give unknown, never zero', () => {
    const project = makeProject();
    const empty = report(project);
    assert.deepEqual([empty.time.total, empty.time.today, empty.time.session, empty.progress], [null, null, null, null]);
    assert.equal(empty.remaining, null);
    assert.match(run(project).stdout, /progress unknown/);
    writeSession(project, 'claude', 'one', busy('2026-12-10T08:00:00Z', '2026-12-10T09:00:00Z'));
    fs.appendFileSync(path.join(recordFolder(project), 'one.jsonl'), '{"timestamp":"2026-12-10T0');
    const { time } = report(project);
    assert.deepEqual([time.total, time.session], [HOUR, null]);
    assert.equal(report(project, [], { CLAUDE_CODE_SESSION_ID: 'one' }).time.session, HOUR);
  });

  fullTest('done in this session: tasks and commits since it began', () => {
    const project = makeProject();
    const early = commit(project.repo, 'first', '2026-12-10T07:00:00Z');
    const late = commit(project.repo, 'second', '2026-12-10T08:30:00Z');
    writeSession(project, 'claude', 'one', busy('2026-12-10T08:00:00Z', '2026-12-10T09:00:00Z'));
    writeTasks(projectTasks(project), [
      task('A-1', 'done', { completedAt: '2026-12-10T07:10:00Z' }), task('A-2', 'done', { completedAt: '2026-12-10T08:40:00Z' }),
      task('A-3', 'done', { done_commit: early }), task('A-4', 'done', { done_commit: late }),
      task('A-5', 'done', { done_date: '2026-12-10' }), task('A-6', 'done', { done_date: '2026-12-09' }),
    ]);
    const { session } = report(project, ['--session', 'one']);
    assert.deepEqual(session.tasks.map(item => item.id), ['A-2', 'A-4']);
    assert.deepEqual(session.sameDay, ['A-5']);
    assert.deepEqual(session.commits.map(item => item.subject), ['second']);
    const given = report(project, ['--session-start', '2026-12-10T08:35:00Z']);
    assert.deepEqual(given.session.tasks.map(item => item.id), ['A-2']);
  });

  fullTest('the time left comes from the measured time per finished task, with its basis and sureness', () => {
    const project = makeProject();
    writeSession(project, 'claude', 'one', busy('2026-12-10T06:00:00Z', '2026-12-10T10:00:00Z'));
    const finished = ['07', '08', '09', '10'].map((hour, index) => task(`A-${index + 1}`, 'done', { completedAt: `2026-12-10T${hour}:00:00Z` }));
    writeTasks(projectTasks(project), [...finished, task('A-5', 'todo'), task('A-6', 'todo'), task('A-7', 'blocked_owner')]);
    const { remaining } = report(project);
    assert.deepEqual([remaining.low, remaining.high, remaining.measuredTasks, remaining.sureness], [2 * HOUR, 2 * HOUR, 4, 'low']);
    assert.equal(report(project, ['--ratio', '1.5']).remaining.high, 3 * HOUR);
    const text = run(project).stdout;
    assert.match(text, /time left about 2h 00m/);
    assert.match(text, /4 finished tasks/);
    assert.match(text, /no past estimate/);
  });

  fullTest('many tasks marked done at one moment do not shrink the time left to nothing', () => {
    const project = makeProject();
    writeSession(project, 'claude', 'one', busy('2026-12-10T02:00:00Z', '2026-12-10T10:00:00Z'));
    const steady = ['03', '04', '05', '06', '07'].map((hour, index) => task(`A-${index + 1}`, 'done', { completedAt: `2026-12-10T${hour}:00:00Z` }));
    const marked = Array.from({ length: 11 }, (_, index) => task(`B-${index + 1}`, 'done', { completedAt: '2026-12-10T10:00:00Z' }));
    writeTasks(projectTasks(project), [...steady, ...marked, task('C-1', 'todo')]);
    const { remaining } = report(project);
    // 8 hours for 16 tasks; the newest quarter of that time (2 hours) finished 11 of them
    assert.deepEqual([remaining.low, remaining.high], [2 * HOUR / 11, HOUR / 2]);
  });

  fullTest('a long line gives its own time, not one inside its content', () => {
    const project = makeProject();
    const filler = 'x'.repeat(10000);
    const line = (timestamp, content) => ({ type: 'user', cwd: project.repo, message: { content }, timestamp });
    writeText(path.join(recordFolder(project), 'one.jsonl'), toLines([
      line('2026-12-10T08:00:00Z', filler),
      line('2026-12-10T08:10:00Z', [{ timestamp: '2026-12-10T03:00:00Z', filler }]),
      line('2026-12-10T08:20:00Z', `${filler} {"timestamp":"2026-12-10T05:00:00Z"}`),
      { type: 'snapshot', snapshot: { timestamp: '2026-12-10T01:00:00Z', filler } },
    ]));
    assert.equal(report(project).time.total, 20 * MINUTE);
  });

  fullTest('without a finished task that has a time the time left is unknown', () => {
    const project = makeProject();
    writeTasks(projectTasks(project), [task('A-1', 'done'), task('A-2', 'todo')]);
    assert.equal(report(project).remaining.high, null);
    assert.match(run(project).stdout, /time left unknown/);
  });

  fullTest('a ledger with its plan is counted when there are no task files', () => {
    const project = makeProject();
    const plans = path.join(project.base, 'plans');
    writeText(path.join(plans, 'shop-move.md'), '# Plan\n#### P-1 One\n#### P-2 Two\n#### P-3 Three\n#### P-4 Four\n#### P-5 Five\n');
    writeText(path.join(plans, 'shop-move.ledger.md'), [
      '- 2026-12-10 10:00 local. P-2 MERGED abc1234 (2 commits); P-4 stale (evidence: x).',
      '  RESUME: P-3 -> done after the gate.',
      '- 2026-12-09 10:00 local. P-1 done (aaa1111). P-2 in-progress. P-5 in-review.',
      '',
    ].join('\n'));
    const { progress, remaining } = report(project, ['--ledger', path.join(plans, 'shop-move.ledger.md')]);
    assert.deepEqual([progress.done, progress.total, progress.dropped, remaining.tasks], [2, 4, 1, 2]);
  });

  fullTest('a ledger state counts for every ID of a list; a condition and the RESUME line state nothing', () => {
    const project = makeProject();
    const plans = path.join(project.base, 'plans');
    writeText(path.join(plans, 'app.md'), ['# Plan', ...Array.from({ length: 14 }, (_, index) => `#### P-${index + 1} Item`), ''].join('\n'));
    writeText(path.join(plans, 'app.ledger.md'), [
      '- 2026-12-10 11:00 local. P-1, P-2 and P-3 merged abc1234. Merged P-4 (bbb2222). RESUME: once P-5 merged, rebase P-6.',
      '- 2026-12-10 10:30 local. Not yet merged: P-10, P-11. To be merged: P-10. When it is merged P-11 rebases. Still to be',
      '  merged: P-11. Gate waits until both P-10 and P-11 merged; P-12 starts as soon as P-10 merged, it waits on P-11 merged.',
      'Merged P-13 (ccc3333), merged P-14.',
      '- 2026-12-10 10:00 local. Gate after P-5 merged. P-6 is not merged yet: not merged P-6.',
      '  Done: P-7 abc1234, 2 rounds; P-8 def5678 (unblocks P-9)',
      '  RESUME: run the gate, then record',
      '    P-9 done.',
      '- 2026-12-09 10:00 local. P-5 in-review. P-6 in-progress. P-7 in-review.',
      '',
    ].join('\r\n'));
    const ledger = path.join(plans, 'app.ledger.md');
    const { progress } = report(project, ['--ledger', ledger]);
    // stated nothing: P-9 (named only in a RESUME part) and P-10 to P-12 (only awaited)
    assert.deepEqual([progress.done, progress.total, progress.unstated], [8, 14, 4]);
    assert.match(run(project, ['--ledger', ledger]).stdout, /no state in the ledger: 4 plan items/);
  });

  fullTest('it changes nothing and refuses a wrong option in one line', () => {
    const project = makeProject();
    writeTasks(projectTasks(project), [task('A-1', 'todo')]);
    const listing = () => fs.readdirSync(project.base, { recursive: true }).sort();
    const before = listing();
    assert.equal(run(project).status, 0);
    assert.deepEqual(listing(), before);
    for (const args of [['--nothing'], ['--idle', 'x'], ['--tasks', path.join(project.base, 'missing')], ['--session-start', 'soon']]) {
      const result = run(project, args);
      assert.equal(result.status, 2, args.join(' '));
      assert.match(result.stderr, /^progress: [^\n]+\n$/);
    }
  });

  fullTest('a project with 1,000 tasks is answered in under 5 seconds', () => {
    const project = makeProject();
    writeTasks(projectTasks(project), Array.from({ length: 1000 }, (_, index) => task(`A-${index}`, index < 400 ? 'done' : 'todo')));
    assert.equal(report(project).progress.percent, 40);
    // the best of three runs, so a busy PC does not fail the check
    const times = [1, 2, 3].map(() => {
      const start = performance.now();
      run(project);
      return performance.now() - start;
    });
    assert.ok(Math.min(...times) < FAST_LIMIT_MS, `${Math.round(Math.min(...times))} ms`);
  });
});
