# Publish a version

For a version other people get: a tag or release page, a package registry, an installer, a store upload. A live site is
visual-safe-deploy's job. Publish only on the user's go for this version and target ("publish 1.2 to npm" is that go; a
standing go to push is not).

1. **Version.** From the changes since the last tag (`git log <tag>..HEAD`): a break → major, a feature → minor, else
   patch, unless the project has its own scheme. The same number in every manifest and lockfile, not yet used
   (`git tag -l`, the registry's version list).
2. **Notes.** From those commits, in the users' words: what is new, what they must do. Does this version migrate a
   local database or settings? Then the Database check of SKILL.md step 1 applies, and the notes say whether the version
   before can still open them.
3. **Release commit.** Version and notes are part of the change: committed and pushed through SKILL.md's gate. All that
   follows uses that tested commit.
4. **Package.** Build it from a clean detached checkout of that commit, so no local file gets in. List what it holds
   (`npm pack --dry-run`, `cargo package --list`; a nupkg or wheel is a zip): no `.env`, keys or private files.
5. **Clean install.** Install that very file into an empty scratch folder and run it once.
6. **Publish.** Name the way back (step 8) first and read the workflows. One that publishes on a pushed tag or a new
   release makes that step the publish: publish nothing by hand. Tag the tested commit
   (`git tag -a v<version> <testedSha>`) and push the tag; with no such workflow, publish that file. Where the guard
   refuses a publish command, give the user the exact command. An installer or download: put its SHA-256 beside it, and
   sign it when the project signs releases.
7. **Check.** A workflow runs on the tag → watch it first, as SKILL.md step 6 says but with the tag as `--branch`
   (`--branch v<version>`; the release branch would show only its older runs). Then install from the registry (or
   download the file and compare its SHA-256) into another empty folder.
8. **Way back.** An npm, NuGet, PyPI or crates version number is never usable again: `npm deprecate`, NuGet unlist,
   `cargo yank`, then a new patch version. A release page can be deleted, but copies stay out there.
