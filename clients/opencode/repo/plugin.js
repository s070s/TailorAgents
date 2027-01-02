// The TailorAgents guards of this repo for OpenCode: a plugin file exports { id, setup }. Where the global set-up is
// installed (its own plugins/guards.js runs the same guards) it registers nothing and only copies the skills' scripts;
// elsewhere launch.cjs first copies the guard scripts into OpenCode's config dir, where guard-core.mjs expects them.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { hasGlobalSetup, prepare, prepareSkills } = createRequire(import.meta.url)('../tailor-agents/launch.cjs');

export default {
  id: 'tailor-agents-repo-guards',
  setup: async ctx => {
    if (hasGlobalSetup()) {
      prepareSkills();
      return undefined;
    }
    const configDir = prepare();
    const { createGuards } = await import(pathToFileURL(path.join(configDir, 'hooks', 'guard-core.mjs')).href);
    return createGuards({ configDir, ctx });
  },
};
