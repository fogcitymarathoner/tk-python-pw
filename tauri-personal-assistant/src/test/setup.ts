import "@testing-library/jest-dom";

beforeEach(() => {
  document.body.innerHTML = `
    <main class="container">
      <header class="header">
        <div class="header-row">
          <div>
            <h1>Personal Assistant</h1>
            <p class="subtitle">Launch and monitor local apps</p>
          </div>
          <div class="header-actions">
            <button type="button" id="btn-backup" class="btn-backup">Backup</button>
            <span class="backup-help">
              <button type="button" class="backup-help-trigger" aria-label="About repository backup" aria-describedby="backup-tooltip">i</button>
              <span id="backup-tooltip" class="backup-help-tooltip" role="tooltip">
                Creates a ZIP of the firebase_pw repository in C:\Users\marc\Documents\repos.
                Includes tracked files and non-ignored untracked files. Git-ignored files are excluded.
                Wiki and Payload database backups are separate.
              </span>
            </span>
          </div>
        </div>
        <p id="backup-status" class="backup-status" hidden></p>
      </header>
      <section id="apps" class="apps">
        <article id="repl-card" class="app-card">
          <div class="app-card-header"><h2>Python REPLs</h2></div>
          <p class="subtitle">Open an interactive Python console in a separate window.</p>
          <div class="app-actions">
            <button type="button" id="btn-repl-311" class="btn-repl" data-python-version="3.11" aria-label="Start Python 3.11 REPL">Python 3.11</button>
            <button type="button" id="btn-repl-313" class="btn-repl" data-python-version="3.13" aria-label="Start Python 3.13 REPL">Python 3.13</button>
          </div>
          <p id="repl-status" class="repl-status" role="status" aria-live="polite" hidden></p>
        </article>
      </section>
    </main>
  `;
});
