# Checks to do on Windows (task OAP-AUD4-WIN)

| Commit | Check |
|---|---|
| 4c917ea..e8babc0 | `node tools/run-tests.mjs tests/skills/persona-skills.test.mjs` (drive letters, `/c/...` paths, short names run only there); one live try per client: "3 personas for this app" loads persona-users, "3 expert roles for this app" loads persona-roles |
