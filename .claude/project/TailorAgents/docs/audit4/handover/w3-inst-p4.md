# Handover w3-inst-p4

1. `AGENTS.md`, first bullet ("No CI: ..."), in the bracket about `tools/run-tests.mjs`. Replace "`AGENTS_TEST_TIMEOUT_MS=<ms>` (default 600000) fails a single hung test by name;" with:

> `AGENTS_TEST_TIMEOUT_MS=<ms>` (default 600000) fails a single hung test by name, and `AGENTS_TEST_RUN_TIMEOUT_MS=<ms>` (default 10800000) stops the whole run, naming the files still running, when a test file never ends;

Why: the first variable covers single tests only; a file with an open timer, server or child process was never ended. The header of `tools/run-tests.mjs` already says it; `AGENTS.md` is not in this packet's files.
