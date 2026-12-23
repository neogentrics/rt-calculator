'use strict';
// Closing never loses work. The page sends the sum and the memory as they change; this writes them down. If they can't
// be written and there is something to lose, the window does not close, and `tell` says why.

function keeper(files, tell) {
  let latest = null;
  let problem = null;
  const write = () => {
    try {
      files.saveSession(latest);
      problem = null;
    } catch (err) {
      problem = err.message;
    }
  };
  return {
    save(value) {
      latest = value;
      write();
      if (problem) throw new Error(problem);
    },
    /** Asked as the window closes: true when nothing would be lost. */
    mayClose() {
      if (!problem) return true;
      write();                                            // the drive may be back
      if (!problem || !(latest?.sum || latest?.memory)) return true;
      tell(problem);
      return false;
    },
  };
}

module.exports = { keeper };
