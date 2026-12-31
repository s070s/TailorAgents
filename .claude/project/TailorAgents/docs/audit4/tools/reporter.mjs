// node --test reporter: one JSON line per finished test (suites left out) -> { id, status, ms, error }.
import path from 'node:path';
export default async function* reporter(source) {
  const stack = [];
  const seen = new Map();
  let root = process.cwd();
  for await (const { type, data } of source) {
    if (type === 'test:start') { stack[data.nesting] = data.name; stack.length = data.nesting + 1; continue; }
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.details?.type === 'suite') { if (type === 'test:fail' && data.details?.error?.failureType !== 'subtestsFailed') { /* a suite that broke by itself counts */ } else continue; }
    const file = data.file ? path.relative(root, data.file).split(path.sep).join('/') : '?';
    const parents = stack.slice(0, data.nesting);
    if (data.nesting === 0 && data.name === data.file && (type === 'test:pass' || data.details?.error?.failureType === 'subtestsFailed')) continue;
    let id = [file, ...parents, data.name].join(' > ');
    const n = (seen.get(id) ?? 0) + 1; seen.set(id, n); if (n > 1) id += ` #${n}`;
    const skip = data.skip !== undefined ? (data.skip === true ? 'skipped' : `skipped: ${data.skip}`) : undefined;
    const err = data.details?.error;
    const status = skip !== undefined ? 'skip' : data.todo !== undefined ? 'todo' : type === 'test:pass' ? 'pass' : 'fail';
    const text = status === 'fail' ? String(err?.cause?.message ?? err?.cause ?? err?.message ?? err).slice(0, 1500) : skip;
    yield JSON.stringify({ id, status, ms: Math.round(data.details?.duration_ms ?? 0), ...(text ? { error: text } : {}) }) + '\n';
  }
}
