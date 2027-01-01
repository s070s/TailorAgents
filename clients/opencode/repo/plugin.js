// The TailorAgents guards of this repo for OpenCode: a plugin file exports { id, setup }. It does nothing where the global
// set-up is installed (its own plugins/guards.js runs the same guards); elsewhere launch.cjs first copies the guard
// scripts into OpenCode's config dir, where guard-core.mjs expects them.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { hasGlobalSetup, prepare } = createRequire(import.meta.url)('../tailor-agents/launch.cjs');

export default {
  id: 'tailor-agents-repo-guards',
  setup: async ctx => {
    if (hasGlobalSetup()) return undefined;
    const configDir = prepare();
    const { createGuards } = await import(pathToFileURL(path.join(configDir, 'hooks', 'guard-core.mjs')).href);
    return createGuards({ configDir, ctx });
  },
};
