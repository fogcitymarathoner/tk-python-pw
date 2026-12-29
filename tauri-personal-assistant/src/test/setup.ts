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
                <div class="cred-row"><span class="cred-label">Client File:</span><span class="cred-val" id="gmail-cred-file">credentials/gmail_oauth_client.json</span></div>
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
        <article id="gmail-card" class="app-card">
          <div class="app-card-header">
            <h2><span>Gmail Emails</span></h2>
            <span id="gmail-badge" class="status-badge stopped">Ready</span>
          </div>
          <p class="subtitle">Use gmail_oauth_client.json to query and list emails from Gmail.</p>
          <div class="gmail-controls">
            <div class="control-row">
              <label for="select-gmail-label" class="control-label">Label:</label>
              <select id="select-gmail-label" class="select-gmail-label">
                <option value="INBOX" selected>Inbox</option>
                <option value="ALL">All Mail</option>
                <option value="UNREAD">Unread</option>
                <option value="STARRED">Starred</option>
                <option value="SENT">Sent</option>
                <option value="IMPORTANT">Important</option>
                <option value="CATEGORY_PROMOTIONS">Promotions</option>
                <option value="CATEGORY_UPDATES">Updates</option>
                <option value="CATEGORY_SOCIAL">Social</option>
                <option value="TRASH">Trash</option>
              </select>
            </div>
            <div class="control-row">
              <span class="control-label">Count:</span>
              <div class="radio-options" id="email-count-radios">
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="10" checked />
                  <span>10</span>
                </label>
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="20" />
                  <span>20</span>
                </label>
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="48" />
                  <span>48</span>
                </label>
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="64" />
                  <span>64</span>
                </label>
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="72" />
                  <span>72</span>
                </label>
                <label class="radio-label">
                  <input type="radio" name="email-count-choice" value="128" />
                  <span>128</span>
                </label>
              </div>
            </div>
          </div>
          <div class="app-actions">
            <button type="button" id="btn-fetch-emails" class="btn-fetch-emails">Fetch Emails</button>
            <button type="button" id="btn-test-filters" class="btn-test-filters">Test Filters</button>
          </div>
          <div class="filter-test-section">
            <div class="filter-test-controls">
              <label for="select-filter-file" class="control-label">Filter XML:</label>
              <select id="select-filter-file" class="select-filter-file">
                <option value="mailFiltersFog.xml" selected>mailFiltersFog.xml (Fog City)</option>
                <option value="mailFiltersRRG.xml">mailFiltersRRG.xml (RRG)</option>
              </select>
            </div>
            <div id="filter-test-summary" class="filter-test-summary" hidden></div>
          </div>
          <div id="gmail-status" class="gmail-status" hidden></div>
          <div id="gmail-emails-container" class="gmail-emails-container">
            <p id="gmail-empty-state" class="gmail-empty-state">No emails loaded yet. Click "Fetch Emails" to retrieve messages.</p>
            <ul id="gmail-emails-list" class="gmail-emails-list" hidden></ul>
          </div>
        </article>
      </section>
    </main>
  `;
});
