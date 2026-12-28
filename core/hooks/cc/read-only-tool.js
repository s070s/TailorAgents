'use strict';
// Tells from a tool's name whether it only reads (get, list, search, read, view), one copy for the adapters of the clients
// whose permission hook approves tools: MCP tools and tools an adapter does not know are approved only by this.

const READ_VERBS = new Set(['get', 'list', 'search', 'read', 'view']);
// a name with one of these words changes something, whatever else it says (get_or_create_issue); words that name a thing as
// often as an action (commit, request, post) are left out, so get_commit and pull_request_read pass
const CHANGING_VERBS = new Set(['add', 'apply', 'approve', 'assign', 'cancel', 'clear', 'close', 'create', 'delete',
  'deploy', 'destroy', 'dismiss', 'drop', 'edit', 'exec', 'execute', 'fork', 'insert', 'install', 'kill', 'manage', 'mark',
  'merge', 'move', 'publish', 'push', 'put', 'remove', 'rename', 'replace', 'rerun', 'reset', 'run',
  'save', 'send', 'set', 'start', 'stop', 'submit', 'toggle', 'trigger', 'update', 'upload', 'write']);

// The words of a tool name in lower case: split at every other character and where camelCase starts a word.
function wordsOf(toolName) {
  return String(toolName || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/);
}

// True when the name has a reading verb as a whole word and no changing one.
function isReadOnlyName(toolName) {
  const words = wordsOf(toolName);
  return words.some(word => READ_VERBS.has(word)) && !words.some(word => CHANGING_VERBS.has(word));
}

module.exports = { isReadOnlyName };
