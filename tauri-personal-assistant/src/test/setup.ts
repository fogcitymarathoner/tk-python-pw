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
        <article id="credentials-card" class="app-card">
          <div class="app-card-header">
            <h2><span>Credentials & Documentation</span></h2>
            <span id="credentials-badge" class="status-badge stopped">Configured</span>
          </div>
          <p class="subtitle">Document and test Firebase service account and Gmail OAuth client stored in the credentials/ folder.</p>
          <div class="credentials-doc">
            <div class="credentials-section">
              <h3 id="title-fb-prod"><span id="icon-fb-prod" class="cred-title-icon">✅</span> Firebase Prod</h3>
              <div class="credentials-details" id="firebase-cred-details">
                <div class="cred-row"><span class="cred-label">File:</span><span class="cred-val" id="fb-cred-file">credentials/fogcitymarathoner-2a35f802a83d.json</span></div>
                <div class="cred-row"><span class="cred-label">Project ID:</span><span class="cred-val" id="fb-cred-project">fogcitymarathoner</span></div>
                <div class="cred-row"><span class="cred-label">Client Email:</span><span class="cred-val" id="fb-cred-email">firebase-adminsdk-fbsvc@fogcitymarathoner.iam.gserviceaccount.com</span></div>
                <div class="cred-row"><span class="cred-label">Database URL:</span><span class="cred-val" id="fb-cred-db">https://fogcitymarathoner-default-rtdb.firebaseio.com</span></div>
              </div>
            </div>
            <div class="credentials-section">
              <h3 id="title-fb-dev"><span id="icon-fb-dev" class="cred-title-icon">✅</span> Firebase Dev</h3>
              <div class="credentials-details" id="firebase-dev-cred-details">
                <div class="cred-row"><span class="cred-label">File:</span><span class="cred-val" id="fb-dev-cred-file">credentials/fogcitymarathoner-dev-b59f564b7b1b.json</span></div>
                <div class="cred-row"><span class="cred-label">Project ID:</span><span class="cred-val" id="fb-dev-cred-project">fogcitymarathoner-dev</span></div>
                <div class="cred-row"><span class="cred-label">Client Email:</span><span class="cred-val" id="fb-dev-cred-email">firebase-adminsdk-fbsvc@fogcitymarathoner-dev.iam.gserviceaccount.com</span></div>
                <div class="cred-row"><span class="cred-label">Database URL:</span><span class="cred-val" id="fb-dev-cred-db">https://fogcitymarathoner-dev-default-rtdb.firebaseio.com</span></div>
              </div>
            </div>
            <div class="credentials-section">
              <h3 id="title-gmail"><span id="icon-gmail" class="cred-title-icon">✅</span> Gmail OAuth Client</h3>
              <div class="credentials-details" id="gmail-cred-details">
                <div class="cred-row"><span class="cred-label">Client File:</span><span class="cred-val" id="gmail-cred-file">tauri-email/credentials/gmail_oauth_client.json</span></div>
                <div class="cred-row"><span class="cred-label">Client ID:</span><span class="cred-val" id="gmail-cred-client-id">1002192378570-q8415rbg2qimcodh3bjfj0ug9b3fjnl2...</span></div>
                <div class="cred-row"><span class="cred-label">Project:</span><span class="cred-val" id="gmail-cred-project">fogcitymarathoner-dev</span></div>
                <div class="cred-row"><span class="cred-label">Redirect URIs:</span><span class="cred-val" id="gmail-cred-redirect">http://localhost</span></div>
                <div class="cred-row"><span class="cred-label">Scopes:</span><span class="cred-val">https://www.googleapis.com/auth/gmail.readonly</span></div>
              </div>
            </div>
          </div>
          <div class="app-actions">
            <button type="button" id="btn-test-credentials" class="btn-test-creds">Test Credentials</button>
            <button type="button" id="btn-refresh-doc" class="btn-refresh-doc">Refresh Info</button>
          </div>
          <div id="credentials-test-status" class="credentials-test-status" hidden>
            <h4 id="credentials-report-title" class="report-title"><span id="icon-report-title">✅</span> Credentials Check Report</h4>
            <p id="credentials-status-text" class="credentials-status-text"></p>
            <pre id="credentials-results-pre" class="credentials-results-pre"></pre>
          </div>
        </article>
        <article id="gmail-card" class="app-card email-monitor-card" data-app-id="email-app">
          <div class="app-card-header">
            <h2><span>Email App Monitor</span></h2>
            <span id="gmail-badge" class="status-badge stopped">Stopped</span>
          </div>
          <p class="subtitle">Monitor status, launch, and rebuild the standalone Tauri Email application.</p>
          <p class="app-link"></p>
          <div class="monitor-details">
            <div class="cred-row">
              <span class="cred-label">App Directory:</span>
              <span class="cred-val">tauri-email</span>
            </div>
            <div class="cred-row">
              <span class="cred-label">Executable:</span>
              <span class="cred-val">email-app.exe</span>
            </div>
            <div class="cred-row">
              <span class="cred-label">Credentials:</span>
              <span class="cred-val" id="email-cred-path">tauri-email/credentials/gmail_oauth_client.json</span>
            </div>
          </div>
          <div class="app-actions">
            <button type="button" class="btn-start" id="btn-email-start">Start</button>
            <button type="button" class="btn-stop" id="btn-email-stop" disabled>Stop</button>
            <button type="button" class="btn-rebuild" id="btn-email-rebuild">Rebuild</button>
          </div>
          <p class="error-msg" hidden></p>
          <details class="log-accordion" id="email-monitor-logs">
            <summary>Logs</summary>
            <div class="log-panels">
              <div class="log-panel">
                <div class="log-panel-header">stdout</div>
                <pre class="log-stdout" id="email-log-stdout">(empty)</pre>
              </div>
              <div class="log-panel">
                <div class="log-panel-header">stderr</div>
                <pre class="log-stderr" id="email-log-stderr">(empty)</pre>
              </div>
            </div>
          </details>
        </article>
      </section>
    </main>
  `;
});
