// Takes the shared updater and system check (neogentrics/recon-core, pieces updater and system-check) into this app at a tag. It is the same method as
// scripts/core-sync.mjs, which takes the update notice into the page; the updater runs in the main process, so it lands
// under src/main/ (which is what the installer packages) and has its own lock.
//
//   node scripts/core-main-sync.mjs v0.7.0            copy the updater files and write core-main.lock
//   node scripts/core-main-sync.mjs v0.7.0 --check    compare the copies here with that tag; writes nothing
//   --source <url or folder>                           where to clone from (default: the GitHub repository)
//
// The copies and core-main.lock are committed, so building and testing the app need no access to recon-core;
// test/core.test.cjs recomputes the hashes offline and fails if a copy was edited, removed or added to. Never edit a file
// under src/main/core/: change it in recon-core, tag it there, and run this with the new tag. The updater needs
// electron-updater in package.json at the range recon-core names (this script checks).
import { pathToFileURL } from "node:url";
import { run, sync as syncShared, verify as verifyShared } from "./shared-sync.mjs";

export const CORE_MAIN = {
  repository: "neogentrics/recon-core",
  pieces: ["updater", "system-check", "whats-new-notes"],
  into: "src/main/core",
  lock: "core-main.lock",
  script: "scripts/core-main-sync.mjs",
};

export const verify = (root) => verifyShared(root, CORE_MAIN);
export const sync = (options) => syncShared({ ...options, module: CORE_MAIN });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run(CORE_MAIN);
