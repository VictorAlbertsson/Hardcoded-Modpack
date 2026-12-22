# Working on Hardcoded

Working rules for Claude Code, loaded every session. README.md explains the pack's parts and why things are as they
are. The open tasks are in TODO.md, imported here:

@TODO.md

## Changing the pack

- Run `packwiz refresh` after every change to the pack's files. Export with `packwiz modrinth export` (`*.mrpack`
  is git-ignored).
- `.packwizignore` keeps the maintainer's files out of the pack: this file, README.md, TODO.md, `tests/`,
  `bug-reports/` and the submodules. A new maintainer file needs a line there.
- `.gitattributes` turns off line-ending conversion, so files keep the exact bytes `index.toml` hashed.
- Downloaded jars are untrusted: unpack each in its own scratch folder and read it before adding a closed-source mod.
- Mods are judged by how well they fit the pack's mood: atmospheric, mysterious survival-adventure.
- Settled: no EMI, REI or Jade (JEI only hidden under Mod Recipe Book). Hex loot rates change only on request.
  Dropped ideas stay dropped: Carry On, Xaero's death waypoints, Battle Towers, denser dragon roosts.

## Commits and pushes

- Commit and push only when asked.
- Every pack commit bumps `version` in `pack.toml`, and its message starts with it ("2.3.3: ..."). Group pending
  work into release-sized commits.
- A submodule commit that doesn't change the mod needs no bump. hardcoded-mod commits bump `mod_version` and start
  with it too. Commits to the Antique Atlas fork are plain sentences; its changes carry `Hardcoded:` comments.
- Commits are SSH-signed: never bypass signing or hooks. Pushes go through Windows' SSH client (`core.sshCommand`
  is set in all three repos), not Git Bash's. There is no GitHub CLI.
- Never use GitHub's "Sync fork" on the atlas fork (branch `hardcoded`); update it by rebasing on upstream's
  `1.21-neoforge`.
- `planchette-mod/` is parked: the maintainer does its Git, and it gets no code without a go-ahead.

## Tests

- Server: `bash tests/run.sh` (and `bash tests/run.sh control`). Client: `bash tests/run-client.sh`, or
  `SCENES=a,b bash tests/run-client.sh` for some scenes; a Minecraft window opens on this PC.
- Run them one after the other, never at the same time. Don't restart a run that was killed for lack of memory.
- Server checks go in `tests/selftest/zz_*.js`, with a unique name prefix (the scripts share one scope). Client
  checks go in `tests/client/scene_NN_<name>.js`.
- `tests/tools/debug-instance.ps1` runs this checkout in a throwaway instance, for hands-on testing.
- The maintainer plays in Prism on another PC: ask for its logs and config when a bug comes from there.

## Writing

- README lines are at most 120 characters (tables excepted).
- TODO.md is ASCII with CRLF line endings and no newline at the end.
- Player-facing text (journal, advancements): show, don't tell. Give direct advice only where a player couldn't
  work it out.
- This PC has no Python: write scripts in Perl or PowerShell.
