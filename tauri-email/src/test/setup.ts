import "@testing-library/jest-dom";

export function setupTestDom() {
  document.body.innerHTML = `
    <main class="container">
      <header class="header">
        <span id="gmail-badge" class="status-badge stopped">Ready</span>
      </header>
      <section class="email-section">
        <article id="gmail-card" class="app-card">
          <span id="gmail-cred-file">tauri-email/credentials/gmail_oauth_client.json</span>
          <button type="button" id="btn-check-creds">Check Credentials</button>
          <select id="select-gmail-label">
            <option value="INBOX" selected>Inbox</option>
            <option value="ALL">All Mail</option>
            <option value="STARRED">Starred</option>
          </select>
          <div id="email-count-radios">
            <input type="radio" name="email-count-choice" value="10" checked />
            <input type="radio" name="email-count-choice" value="20" />
            <input type="radio" name="email-count-choice" value="48" />
          </div>
          <button type="button" id="btn-fetch-emails">Fetch Emails</button>
          <button type="button" id="btn-test-filters">Test Filters</button>
          <select id="select-filter-file">
            <option value="mailFiltersFog.xml" selected>mailFiltersFog.xml</option>
            <option value="mailFiltersRRG.xml">mailFiltersRRG.xml</option>
          </select>
          <div id="filter-test-summary" hidden></div>
          <div id="gmail-status" hidden></div>
          <div id="gmail-emails-container">
            <p id="gmail-empty-state">No emails loaded yet.</p>
            <ul id="gmail-emails-list" hidden></ul>
          </div>
        </article>
      </section>
    </main>
  `;
}

beforeEach(() => {
  setupTestDom();
});
