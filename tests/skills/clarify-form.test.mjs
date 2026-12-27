// Checks the page of the clarify-form skill (template.html): what it shows and what Copy answers gives. The page's own
// script runs in node:vm on a small stand-in for the document, so no browser is needed; the data block is cut out the
// way a browser does it, at the first closing script tag.
// It runs against the scratch render of every client (tests/support/rendered-clients.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ALL_CLIENTS, describeEachClient } from '../support/rendered-clients.mjs';

const DATA_BLOCK = /(<script type="application\/json" id="data">)([\s\S]*?)<\/script/i;
const RUNS = { group: 'how', question: 'Where does the search run?', options: ['In the browser', 'On the server'], recommended: 0 };

describeEachClient(ALL_CLIENTS, target => {
  const TEMPLATE = fs.readFileSync(path.join(target.treeDir, 'skills', 'clarify-form', 'template.html'), 'utf8');

  // The page with this text as its data block. `saved` is what an earlier version of the page kept (window.claude.hot).
  function openForm(dataText, saved) {
    const html = TEMPLATE.replace(DATA_BLOCK, (_, tag) => `${tag}${dataText}</script`);
    const elements = new Map();
    const listeners = { change: [], input: [] };
    const page = { copied: null, keep: null };
    const element = id => {
      if (!elements.has(id)) elements.set(id, { textContent: '', innerHTML: '', value: '', style: {}, clicks: [], select() {}, addEventListener(_, run) { this.clicks.push(run); } });
      return elements.get(id);
    };
    element('data').textContent = html.match(DATA_BLOCK)[2];
    const context = {
      document: { title: '', getElementById: element, addEventListener: (type, run) => listeners[type].push(run) },
      window: { claude: { hot: { data: saved, snapshot: read => { page.keep = () => JSON.parse(JSON.stringify(read())); } } } },
      navigator: { clipboard: { writeText: async text => { page.copied = text; } } },
    };
    vm.runInNewContext(html.slice(html.lastIndexOf('<script>') + '<script>'.length, html.lastIndexOf('</script>')), context);
    const send = (type, eventTarget) => listeners[type].forEach(run => run({ target: { name: '', dataset: {}, ...eventTarget } }));
    return Object.assign(page, {
      element,
      questionCount: () => element('list').innerHTML.split('<fieldset>').length - 1,
      choose: (question, option) => send('change', { name: `q${question}`, value: String(option) }),
      note: (question, text) => send('input', { dataset: { note: String(question) }, value: text }),
      extra: text => send('input', { id: 'extra', value: text }),
      copy: async () => {
        for (const run of element('copy').clicks) await run();
        return page.copied.split('\n');
      },
    });
  }

  const formData = (...questions) => JSON.stringify({ title: 'Search', intro: 'Three questions', questions });

  test('a question that names a script tag is shown when every < is written as the skill says', async () => {
    const skill = fs.readFileSync(path.join(target.treeDir, 'skills', 'clarify-form', 'SKILL.md'), 'utf8');
    const written = skill.match(/every `<` in it as `(\\u[0-9a-f]{4})`/)?.[1];
    assert.ok(written, 'SKILL.md says how to write a <');
    const question = { ...RUNS, question: 'Keep the tag <script src=x></script> in the page head?' };
    const form = openForm(formData(question).replaceAll('<', written));
    assert.equal(form.questionCount(), 1);
    assert.match((await form.copy())[1], /^1\. \[how\] Keep the tag <script src=x><\/script> in the page head\? -> In the browser \(recommended\)$/);
  });

  test('a data block the page cannot read gives a message, not an empty form', () => {
    const form = openForm(formData({ ...RUNS, question: 'Keep the tag <script src=x></script> in the page head?' }));
    assert.match(form.element('title').textContent, /damaged/);
    assert.match(form.element('intro').textContent, /ask for them in the chat/i);
  });
});
