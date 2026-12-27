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
const SEARCH = { group: 'what', question: 'Which pages get the search box?', options: ['Every page', 'The home page only', 'None'], recommended: 0 };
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

  // The state a form keeps for its next version: option 2 and a note for each question, and the last box filled in.
  function filledState(...questions) {
    const form = openForm(formData(...questions));
    questions.forEach((_, index) => {
      form.choose(index, 1);
      form.note(index, `note ${index + 1}`);
    });
    form.extra('last box');
    return form.keep();
  }

  test('a new version of the form keeps an answer only where question, options and recommendation are the same', async () => {
    const same = openForm(formData(SEARCH, RUNS), filledState(SEARCH, RUNS));
    assert.deepEqual((await same.copy()).slice(1), [
      '1. [what] Which pages get the search box? -> The home page only | note: note 1',
      '2. [how] Where does the search run? -> On the server | note: note 2',
      'Anything else: last box',
    ]);
    assert.match(same.element('list').innerHTML, /id="q0-1" value="1" checked/);

    const changes = { options: ['Shop', 'Blog'], question: 'Which pages lose the search box?', recommended: 1 };
    for (const [name, value] of Object.entries(changes)) {
      const changed = { ...SEARCH, [name]: value };
      const lines = await openForm(formData(changed, RUNS), filledState(SEARCH, RUNS)).copy();
      assert.equal(lines[1], `1. [what] ${changed.question} -> ${changed.options[changed.recommended]} (recommended)`, name);
      assert.match(lines[2], /-> On the server \| note: note 2$/, name);
    }
    const swapped = await openForm(formData(RUNS, SEARCH), filledState(SEARCH, RUNS)).copy();
    assert.match(swapped[1], /-> In the browser \(recommended\)$/);
    assert.match(swapped[2], /-> Every page \(recommended\)$/);
  });

  test('a note of several lines stays on the line of its answer', async () => {
    const form = openForm(formData(SEARCH, RUNS));
    form.note(0, 'only on desktop\n2. see the old page\n\n');
    form.extra('first\r\n\n  second');
    assert.deepEqual((await form.copy()).slice(1), [
      '1. [what] Which pages get the search box? -> Every page (recommended) | note: only on desktop / 2. see the old page',
      '2. [how] Where does the search run? -> In the browser (recommended)',
      'Anything else: first / second',
    ]);
  });
});
