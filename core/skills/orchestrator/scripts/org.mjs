// Finds and prints the role cards of the organisation in ../org. Usage:
//   node org.mjs find <words> [--limit <n>] [--all]   roles of the companies that are switched on (--all: of every company)
//   node org.mjs show <role id | skill id> [<words of one part>]
//   node org.mjs tech <words>                         one technology sheet with the steps of its group
//   node org.mjs list [<company>]                     companies, or the departments of one with their role ids
//   node org.mjs check                                the cards follow references/role-format.md
// The setting `companies` comes from scripts/workflow.mjs of the client's config dir: --config-dir <dir>, else env
// AGENTS_CONFIG_DIR, else the config dir this skill is installed for. The skill passes none, because the shell guard
// refuses a command that names the config dir. --org <dir> reads other cards.
// Exit: 0 ok, 1 nothing found or a check failed, 2 usage.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FAILED_EXIT_CODE = 1;
const USAGE_EXIT_CODE = 2;
const DEFAULT_COMPANIES = 'software';
const DEFAULT_LIMIT = 8;
const PURPOSE_CHARS = 160;
// A longer card is printed as an outline first; one part of it is asked for by its heading.
const WHOLE_CARD_CHARS = 9000;
const WORKFLOW_SCRIPT = path.join('scripts', 'workflow.mjs');
const SETTING_TIMEOUT_MS = 15000;
const COMPANY_FILE = '_company.md';
const TECH_FOLDER = 'tech';
const HELPERS = [
  'searcher', 'researcher', 'planner', 'implementer', 'writer', 'media-maker',
  'tester', 'reviewer', 'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst',
];
// Helpers that may not edit files, and the results that only an edit can deliver (code, a script, a working thing).
const NO_EDIT_HELPERS = ['searcher', 'researcher', 'planner', 'reviewer', 'security-reviewer', 'legal-reviewer', 'releaser', 'finance-analyst'];
const BUILT_RESULT = /\bcode with\b|\bresearch code\b|\bscripts?( (and|with)\b|$)|\bimplementation$|\bmodule with\b|^Working .*\b(dashboard|feature|flow|integration|tool)\b/i;
const ROLE_HEADING = /^## ([a-z0-9-]+): (.+)$/;
const PART_HEADING = /^#{3,6} /;
const SKILL_LINE = /^- ([a-z0-9][a-z0-9-]*)(?: \([a-z ]+\))?: /;
// What a search word counts by the best place of a card that holds it. The department name counts little: every card
// of a department holds it.
const WEIGHTS = { name: 6, purpose: 3, skill: 2, department: 1.5, body: 1 };
// Words of a request that say nothing about the work. "it" is not one: IT is a field with its own roles.
const STOP_WORDS = new Set(['an', 'the', 'to', 'of', 'for', 'on', 'in', 'up', 'and', 'or', 'with', 'my', 'our', 'your', 'new', 'how', 'is', 'this', 'that', 'some']);
// Single letters that name a language.
const ONE_LETTER_WORDS = new Set(['c', 'r']);

class UsageError extends Error {}

function parseArguments(argv) {
  const [command, ...rest] = argv;
  const options = { words: [] };
  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];
    if (!argument.startsWith('--')) options.words.push(argument);
    else if (argument === '--all') options.all = true;
    else if (['--limit', '--config-dir', '--org'].includes(argument)) {
      index += 1;
      if (rest[index] === undefined) throw new UsageError(`${argument} needs a value`);
      options[argument.slice(2)] = rest[index];
    } else throw new UsageError(`unknown option ${argument}`);
  }
  if (options.limit !== undefined && !/^[1-9]\d{0,3}$/.test(options.limit)) throw new UsageError('--limit must be a whole number from 1 up');
  return { command, options };
}

const readText = (filePath) => fs.readFileSync(filePath, 'utf8').replaceAll('\r', '');
const fieldOf = (lines, name) => lines.find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
const purposeOf = (role) => role.lines.find((line) => line && !/^([a-z ]+: |#|-|`)/.test(line)) ?? '';
const skillIdOf = (line) => SKILL_LINE.exec(line)?.[1];

// The part of a file before its first role, and its roles; a heading inside a code block is text.
function readSections(filePath) {
  const head = [];
  const sections = [];
  let isCode = false;
  for (const line of readText(filePath).trimEnd().split('\n')) {
    if (line.startsWith('```')) isCode = !isCode;
    const heading = isCode ? null : ROLE_HEADING.exec(line);
    if (heading) sections.push({ id: heading[1], name: heading[2], lines: [] });
    else (sections.at(-1)?.lines ?? head).push(line);
  }
  return { head, sections };
}

function markdownFiles(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter((name) => name.endsWith('.md') && name !== COMPANY_FILE).sort().map((name) => path.join(folder, name));
}

function readRoles(company, filePath) {
  const { head, sections } = readSections(filePath);
  return sections.map((section) => {
    // "software/api-developer": a role of that company that this card also covers.
    const aliases = (fieldOf(section.lines, 'also') ?? '').split(', ').filter(Boolean);
    return {
      ...section, company, aliases, filePath, head,
      department: head[0].replace(/^# /, ''),
      runs: fieldOf(section.lines, 'runs') ?? fieldOf(head, 'runs'),
      companies: [company, ...aliases.map((alias) => alias.split('/')[0])],
    };
  });
}

function readOrganisation(orgDir) {
  const companies = fs.readdirSync(orgDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const roles = companies.flatMap((company) => markdownFiles(path.join(orgDir, company)).flatMap((filePath) => readRoles(company, filePath)));
  const technologies = companies.flatMap((company) => markdownFiles(path.join(orgDir, company, TECH_FOLDER))).flatMap((filePath) => {
    const { head, sections } = readSections(filePath);
    return sections.map((section) => ({ ...section, head }));
  });
  return { orgDir, companies, roles, technologies };
}

// Mostly the config dir holds the skills folder; a client that keeps its skills elsewhere has it in its own variable or
// default folder (the render fills both in).
function installedConfigDir() {
  const aboveSkills = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const fromVariable = process.env['{{agents:config-dir-env}}'];
  const defaultDir = '{{agents:config-dir-home}}'.replace('$HOME', os.homedir());
  return [aboveSkills, fromVariable, defaultDir].find((folder) => folder && fs.existsSync(path.join(folder, WORKFLOW_SCRIPT)));
}

// The workflow setting `companies`; without a config dir or an answer, the default.
function companiesSetting(options) {
  const configDir = options['config-dir'] ?? process.env.AGENTS_CONFIG_DIR ?? installedConfigDir();
  if (!configDir) return DEFAULT_COMPANIES;
  // A quoted "~/..." is not expanded by the shell.
  const expanded = path.resolve(/^~(?=$|[\\/])/.test(configDir) ? os.homedir() + configDir.slice(1) : configDir);
  const script = path.join(expanded, WORKFLOW_SCRIPT);
  const answer = spawnSync(process.execPath, [script, 'show', '--json', '--config-dir', expanded], { encoding: 'utf8', timeout: SETTING_TIMEOUT_MS, windowsHide: true });
  try {
    return JSON.parse(answer.stdout).companies.value;
  } catch {
    process.stderr.write(`org: the setting companies could not be read, so only ${DEFAULT_COMPANIES} counts\n`);
    return DEFAULT_COMPANIES;
  }
}

function activeCompanies(options, companies) {
  const setting = options.all ? 'all' : companiesSetting(options);
  if (setting === 'off') return [];
  if (setting === 'all') return companies;
  const wanted = setting.split(',');
  const unknown = wanted.filter((name) => !companies.includes(name));
  if (unknown.length > 0) process.stderr.write(`org: no company ${unknown.join(', ')}; there are ${companies.join(', ')}\n`);
  return wanted;
}

// Brings the forms of a word together: plural, -er, -or, -ing, -ion and a final e. Short words lose only a plural s,
// so "user" and "unit" stay apart from "use" and "unity".
function stem(word) {
  let root = word.length > 4 ? word.replace(/ies$/, 'y') : word;
  if (root.length > 3) root = root.replace(/(?<!s)s$/, '');
  for (let shorter = root; ; root = shorter) {
    shorter = root.replace(/(ing|er|or|ion)$/, '');
    if (shorter === root || shorter.length < 4) break;
  }
  return root.length > 3 ? root.replace(/e$/, '') : root;
}
const tokensOf = (text) => text.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];
const isWord = (word) => word.length > 1 || ONE_LETTER_WORDS.has(word);
const wordsOf = (text) => tokensOf(text).filter(isWord).map(stem);
const queryWords = (text) => [...new Set(tokensOf(text).filter((word) => isWord(word) && !STOP_WORDS.has(word)).map(stem))];

// A word counts by the best place that holds it, and more when few roles hold it.
function rankRoles(roles, query) {
  const wanted = queryWords(query);
  const places = roles.map((role) => ({
    name: new Set(wordsOf([role.id, role.name, ...role.aliases].join(' '))),
    // the card line `words:` holds what an owner would call the work of a general role
    purpose: new Set(wordsOf(`${purposeOf(role)} ${fieldOf(role.lines, 'words') ?? ''}`)),
    skill: new Set(wordsOf(role.lines.map((line) => skillIdOf(line) ?? '').join(' '))),
    department: new Set(wordsOf(role.department)),
    body: new Set(wordsOf(role.lines.join(' '))),
  }));
  const rarity = new Map(wanted.map((word) => {
    const holders = places.filter((place) => place.name.has(word) || place.department.has(word) || place.body.has(word)).length;
    return [word, Math.log(1 + roles.length / (1 + holders))];
  }));
  const scoreOf = (place) => wanted.reduce((sum, word) => {
    const best = Object.keys(WEIGHTS).find((name) => place[name].has(word));
    return best ? sum + WEIGHTS[best] * rarity.get(word) : sum;
  }, 0);
  return roles.map((role, index) => ({ role, score: scoreOf(places[index]) }))
    .filter((entry) => entry.score > 0)
    .sort((first, second) => second.score - first.score || first.role.id.localeCompare(second.role.id));
}

function findCommand(options, { companies, roles }) {
  if (options.words.length === 0) throw new UsageError('find needs words that describe the work');
  const active = activeCompanies(options, companies);
  const isActive = (role) => role.companies.some((company) => active.includes(company));
  const query = options.words.join(' ');
  const ranked = rankRoles(roles, query);
  const found = ranked.filter(({ role }) => isActive(role)).slice(0, Number(options.limit ?? DEFAULT_LIMIT));
  const lines = found.map(({ role }) => `${role.id} [${role.company}, ${role.runs}]: ${purposeOf(role).slice(0, PURPOSE_CHARS)}`);
  const best = ranked[0]?.role;
  if (best && !isActive(best)) lines.push(`note: ${best.id} fits best, but its company ${best.company} is switched off (workflow setting companies)`);
  if (found.length === 0) process.exitCode = FAILED_EXIT_CODE;
  return lines.length > 0 ? lines : ['no role found: use other words, or --all for every company'];
}

// How well a heading and the text below it answer the wanted words.
function matchScore(wanted, heading, text) {
  const headingWords = new Set(wordsOf(heading));
  const textWords = new Set(wordsOf(text));
  return wanted.reduce((sum, word) => sum + (headingWords.has(word) ? 3 : 0) + (textWords.has(word) ? 1 : 0), 0);
}

// The part of a card that fits the words best: its heading down to the next heading of the same or a higher level.
function matchingPart(role, query) {
  const levelOf = (line) => /^#+/.exec(line)[0].length;
  const wanted = queryWords(query);
  const parts = role.lines.flatMap((line, start) => {
    if (!PART_HEADING.test(line)) return [];
    const length = role.lines.slice(start + 1).findIndex((next) => PART_HEADING.test(next) && levelOf(next) <= levelOf(line));
    const lines = role.lines.slice(start, length < 0 ? undefined : start + 1 + length);
    return [{ lines, score: matchScore(wanted, line, lines.join(' ')) }];
  });
  const [best] = parts.sort((first, second) => second.score - first.score || first.lines.length - second.lines.length);
  return best?.score > 0 ? best.lines : null;
}

function outline(role) {
  const lines = role.lines.flatMap((line) => {
    if (skillIdOf(line)) return [`  ${skillIdOf(line)}`];
    return PART_HEADING.test(line) || /^(also|uses|limits): /.test(line) ? [line] : [];
  });
  return [purposeOf(role), ...lines, `(outline: show ${role.id} <words of a heading> prints one part, show <skill id> one skill)`];
}

function showCommand(options, { orgDir, roles }) {
  const [id, ...partWords] = options.words;
  if (!id) throw new UsageError('show needs a role id or a skill id');
  const byRole = roles.find((role) => role.id === id) ?? roles.find((role) => role.aliases.some((alias) => alias === id || alias.split('/')[1] === id));
  const role = byRole ?? roles.find((candidate) => candidate.lines.some((line) => skillIdOf(line) === id));
  if (!role) {
    process.exitCode = FAILED_EXIT_CODE;
    return [`no role or skill ${id}: search with find`];
  }
  const companyLines = readText(path.join(orgDir, role.company, COMPANY_FILE)).split('\n').slice(1);
  const departmentLines = role.head.slice(1).filter((line) => !line.startsWith('runs: '));
  const title = [
    `# ${role.name} (${role.id}; ${role.company}, ${role.department}; runs as ${role.runs})`,
    ...[...companyLines, ...departmentLines].filter(Boolean), '',
  ];
  if (!byRole) return [...title, ...role.lines.filter((line) => skillIdOf(line) === id || line.startsWith('limits: '))];
  if (partWords.length > 0) {
    return [...title, ...(matchingPart(role, partWords.join(' ')) ?? [`no part of ${role.id} fits these words; its outline:`, ...outline(role)])];
  }
  const body = role.lines.filter((line) => !/^(runs|words): /.test(line));
  return [...title, ...(body.join('\n').length > WHOLE_CARD_CHARS ? outline(role) : body)];
}

function techCommand(options, { technologies }) {
  if (options.words.length === 0) throw new UsageError('tech needs the name of a technology');
  const wanted = queryWords(options.words.join(' '));
  const [best] = technologies
    .map((sheet) => ({ sheet, score: matchScore(wanted, `${sheet.id} ${sheet.name}`, sheet.lines.join(' ')) }))
    .sort((first, second) => second.score - first.score || first.sheet.id.localeCompare(second.sheet.id));
  if (!best?.score) {
    process.exitCode = FAILED_EXIT_CODE;
    return ['no technology sheet found'];
  }
  return [`# ${best.sheet.name}`, ...best.sheet.lines.filter(Boolean), '', ...best.sheet.head.slice(1).filter(Boolean)];
}

function listCommand(options, { companies, roles }) {
  const [company] = options.words;
  if (!company) return companies.map((name) => `${name}: ${roles.filter((role) => role.company === name).length} roles`);
  if (!companies.includes(company)) throw new UsageError(`no company ${company}; there are ${companies.join(', ')}`);
  const departments = new Map();
  for (const role of roles.filter((candidate) => candidate.company === company)) {
    departments.set(role.department, [...(departments.get(role.department) ?? []), role.id]);
  }
  return [...departments].map(([name, ids]) => `${name}: ${ids.join(', ')}`);
}

function roleProblems(role, isKnown) {
  const problems = [];
  if (!HELPERS.includes(role.runs)) problems.push(`runs must be one of ${HELPERS.join(', ')}`);
  if (!purposeOf(role)) problems.push('no purpose line');
  if (!role.lines.some((line) => line.startsWith('- '))) problems.push('no skill line');
  const built = role.lines.filter((line) => line.startsWith('- ') && line.includes('→')).map((line) => line.split('→').at(-1).trim()).find((result) => BUILT_RESULT.test(result));
  if (built && NO_EDIT_HELPERS.includes(role.runs)) problems.push(`runs as ${role.runs}, which may not edit files, but delivers "${built}"`);
  const uses = (fieldOf(role.lines, 'uses') ?? '').split(', ').filter((use) => /^(role|tech) /.test(use));
  problems.push(...uses.filter((use) => !isKnown(use)).map((use) => `uses the unknown ${use}`));
  return problems;
}

function checkCommand(options, { orgDir, companies, roles, technologies }) {
  const known = new Set([
    ...roles.flatMap((role) => [role.id, ...role.aliases.map((alias) => alias.split('/')[1])]).map((id) => `role ${id}`),
    ...technologies.map((sheet) => `tech ${sheet.id}`),
  ]);
  const places = new Map();
  const problems = companies.filter((company) => !fs.existsSync(path.join(orgDir, company, COMPANY_FILE))).map((company) => `${company}: no ${COMPANY_FILE}`);
  for (const role of roles) {
    const place = path.relative(orgDir, role.filePath).replaceAll('\\', '/');
    if (places.has(role.id)) problems.push(`${place}: ${role.id}: the id is also in ${places.get(role.id)}`);
    places.set(role.id, place);
    problems.push(...roleProblems(role, (use) => known.has(use)).map((problem) => `${place}: ${role.id}: ${problem}`));
  }
  if (problems.length === 0) return [`ok: ${roles.length} roles, ${technologies.length} technology sheets, ${companies.length} companies`];
  process.exitCode = FAILED_EXIT_CODE;
  return problems;
}

const COMMANDS = { find: findCommand, show: showCommand, tech: techCommand, list: listCommand, check: checkCommand };

try {
  const { command, options } = parseArguments(process.argv.slice(2));
  if (!Object.hasOwn(COMMANDS, command ?? '')) throw new UsageError(`command must be one of ${Object.keys(COMMANDS).join('|')}`);
  const orgDir = path.resolve(options.org ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'org'));
  process.stdout.write(`${COMMANDS[command](options, readOrganisation(orgDir)).join('\n')}\n`);
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  process.stderr.write(`org: ${error.message}\n`);
  process.exitCode = USAGE_EXIT_CODE;
}
