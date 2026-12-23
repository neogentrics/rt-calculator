// Takes the shared update notice (neogentrics/recon-core) into this app at a tag. Same method as scripts/theme-sync.mjs.
//
//   node scripts/core-sync.mjs v0.2.0            copy the update-notice files and write core.lock
//   node scripts/core-sync.mjs v0.2.0 --check    compare the copies here with that tag; writes nothing
//   --source <url or folder>                      where to clone from (default: the GitHub repository)
//
// This app takes the update notice (the card that says a new version is out) and the What's new window. The copies and core.lock are
// committed, so building and testing the app need no access to recon-core; test/core.test.cjs recomputes the hashes
// offline and fails if a copy was edited, removed or added to. Never edit a file under src/renderer/core/: change it in
// recon-core, tag it there, and run this with the new tag.
import { pathToFileURL } from 'node:url';
import { run, sync as syncShared, verify as verifyShared } from './shared-sync.mjs';

export const CORE = {
  repository: 'neogentrics/recon-core',
  pieces: ['update-notice', 'whats-new'],
  into: 'src/renderer/core',    // its own folder, so theme.lock and core.lock each describe only their own files
  lock: 'core.lock',
  script: 'scripts/core-sync.mjs',
};

export const verify = (root) => verifyShared(root, CORE);
export const sync = (options) => syncShared({ ...options, module: CORE });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run(CORE);
