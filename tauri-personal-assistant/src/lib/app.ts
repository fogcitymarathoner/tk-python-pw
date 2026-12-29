import type {
  AppLogs,
  AppStatus,
  CredentialsDoc,
  CredentialsTestResult,
  GmailFetchResult,
  GmailDeleteResult,
} from "../types";
import {
  actionButtonState,
  formatAppLink,
  shouldStickLogsToBottom,
  statusBadgeState,
} from "./cardState";
import {
  parseFilterXml,
  evaluateEmailAgainstFilters,
  type EmailFilterData,
} from "./filterMatcher";

export type InvokeFn = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
export type OpenUrlFn = (url: string) => Promise<unknown> | unknown;

export interface AppTimers {
  setTimeout: typeof setTimeout;
  setInterval: typeof setInterval;
  clearInterval: typeof clearInterval;
}

export interface MountAppOptions {
  invoke: InvokeFn;
  openUrl: OpenUrlFn;
  icons?: Record<string, string>;
  refreshIntervalMs?: number;
  errorHideMs?: number;
  document?: Document;
  timers?: AppTimers;
}

export function renderCard(
  app: AppStatus,
  icons: Record<string, string>,
  onStart: (id: string) => void,
  onStop: (id: string) => void,
  onRebuild: (id: string) => void,
  onAccordionToggle: (id: string, open: boolean) => void,
  onBackupDb?: (id: string) => void,
  onBackupPayload?: (id: string) => void,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "app-card";
  card.dataset.appId = app.id;

  card.innerHTML = `
    <div class="app-card-header">
      <h2>
        ${icons[app.id] ? `<img class="app-icon" src="${icons[app.id]}" alt="" />` : ""}
        <span>${app.name}</span>
      </h2>
      <span class="status-badge stopped">Stopped</span>
    </div>
    <p class="app-link"></p>
    <div class="app-actions">
      <button type="button" class="btn-start">Start</button>
      <button type="button" class="btn-stop" disabled>Stop</button>
      <button type="button" class="btn-rebuild" hidden>Rebuild</button>
      ${app.id === "wiki" ? `<button type="button" class="btn-backup-db">Backup DB</button>` : ""}
      ${app.id === "payload-cms" ? `<button type="button" class="btn-backup-payload">Backup DB</button>` : ""}
    </div>
    ${app.id === "wiki" ? `<p class="db-backup-status" hidden></p>` : ""}
    ${app.id === "payload-cms" ? `<p class="payload-backup-status" hidden></p><p class="docker-warning" role="alert" hidden></p>` : ""}
    <p class="error-msg" hidden></p>
    <details class="log-accordion" ${app.id === "payload-cms" ? "hidden" : ""}>
      <summary>Logs</summary>
      <div class="log-panels">
        <div class="log-panel">
          <div class="log-panel-header">stdout</div>
          <pre class="log-stdout">(empty)</pre>
        </div>
        <div class="log-panel">
          <div class="log-panel-header">stderr</div>
          <pre class="log-stderr">(empty)</pre>
        </div>
      </div>
    </details>
  `;

  card.querySelector(".btn-start")?.addEventListener("click", () => onStart(app.id));
  card.querySelector(".btn-stop")?.addEventListener("click", () => onStop(app.id));
  card.querySelector(".btn-rebuild")?.addEventListener("click", () => onRebuild(app.id));
  card.querySelector(".btn-backup-db")?.addEventListener("click", () => onBackupDb?.(app.id));
  card.querySelector(".btn-backup-payload")?.addEventListener("click", () => onBackupPayload?.(app.id));

  const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;
  accordion.addEventListener("toggle", () => {
    onAccordionToggle(app.id, accordion.open);
  });

  return card;
}

export function updateCard(card: HTMLElement, app: AppStatus, openUrl: OpenUrlFn) {
  const badge = card.querySelector(".status-badge") as HTMLElement;
  const startBtn = card.querySelector(".btn-start") as HTMLButtonElement;
  const stopBtn = card.querySelector(".btn-stop") as HTMLButtonElement;
  const rebuildBtn = card.querySelector(".btn-rebuild") as HTMLButtonElement;
  const linkEl = card.querySelector(".app-link") as HTMLElement;
  const warningEl = card.querySelector(".docker-warning") as HTMLElement | null;
  const payloadBackupBtn = card.querySelector(".btn-backup-payload") as HTMLButtonElement | null;

  const badgeState = statusBadgeState(app);
  badge.textContent = badgeState.text;
  badge.className = badgeState.className;

  const buttons = actionButtonState(app);
  startBtn.disabled = buttons.startDisabled;
  startBtn.textContent = buttons.startText;
  stopBtn.disabled = buttons.stopDisabled;
  if (warningEl) {
    warningEl.textContent = app.warning ?? "";
    warningEl.hidden = !app.warning;
  }
  if (payloadBackupBtn) {
    payloadBackupBtn.disabled = !app.running || Boolean(app.warning);
  }

  if (buttons.rebuildVisible) {
    rebuildBtn.hidden = false;
    rebuildBtn.disabled = buttons.rebuildDisabled;
    rebuildBtn.textContent = buttons.rebuildText;
  }

  const link = formatAppLink(app);
  if (link.mode === "link") {
    linkEl.innerHTML = `<a href="#" class="open-link">${link.text}</a>`;
    const previous = linkEl.querySelector(".open-link");
    previous?.replaceWith(previous.cloneNode(true));
    linkEl.querySelector(".open-link")?.addEventListener("click", (event) => {
      event.preventDefault();
      void openUrl(app.url!);
    });
  } else {
    linkEl.textContent = link.text;
  }
}

export function updateLogs(card: HTMLElement, logs: AppLogs, forceStick = false) {
  const stdoutEl = card.querySelector(".log-stdout") as HTMLElement;
  const stderrEl = card.querySelector(".log-stderr") as HTMLElement;
  const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;

  const shouldStickStdout = forceStick || shouldStickLogsToBottom(stdoutEl, accordion.open);
  const shouldStickStderr = forceStick || shouldStickLogsToBottom(stderrEl, accordion.open);

  const stdout = logs.stdout || "(empty)";
  const stderr = logs.stderr || "(empty)";
  if (stdoutEl.textContent !== stdout) stdoutEl.textContent = stdout;
  if (stderrEl.textContent !== stderr) stderrEl.textContent = stderr;

  if (shouldStickStdout) {
    stdoutEl.scrollTop = stdoutEl.scrollHeight;
  }
  if (shouldStickStderr) {
    stderrEl.scrollTop = stderrEl.scrollHeight;
  }
}

export function showError(
  card: HTMLElement | undefined,
  message: string,
  hideMs: number,
  setTimeoutFn: typeof setTimeout,
) {
  if (!card) return;

  const errorEl = card.querySelector(".error-msg") as HTMLElement;
  errorEl.textContent = message;
  errorEl.hidden = false;
  setTimeoutFn(() => {
    errorEl.hidden = true;
  }, hideMs);
}

export function mountApp(options: MountAppOptions) {
  const doc = options.document ?? document;
  const timers: AppTimers = options.timers ?? {
    setTimeout,
    setInterval,
    clearInterval,
  };
  const icons = options.icons ?? {};
  const refreshIntervalMs = options.refreshIntervalMs ?? 1500;
  const errorHideMs = options.errorHideMs ?? 5000;

  const appsContainer = doc.querySelector("#apps") as HTMLElement | null;
  const cardElements = new Map<string, HTMLElement>();
  const openAccordions = new Set<string>();
  let currentRefresh: Promise<void> | null = null;
  let queuedRefresh = false;

  const showAppError = (appId: string, message: string) => {
    showError(cardElements.get(appId), message, errorHideMs, timers.setTimeout);
  };

  const refreshStatus = async (): Promise<void> => {
    if (!appsContainer) return;
    if (currentRefresh) {
      queuedRefresh = true;
      return currentRefresh;
    }

    currentRefresh = (async () => {
      do {
        queuedRefresh = false;
        const apps = (await options.invoke("get_all_status")) as AppStatus[];

        for (const app of apps) {
          let card = cardElements.get(app.id);
          if (!card) {
            card = renderCard(
              app,
              icons,
              (id) => void startApp(id),
              (id) => void stopApp(id),
              (id) => void rebuildApp(id),
              (id, open) => {
                if (open) {
                  openAccordions.add(id);
                  void refreshStatus();
                } else {
                  openAccordions.delete(id);
                }
              },
              (id) => void backupWikiDb(id),
              (id) => void backupPayloadDb(id),
            );
            cardElements.set(app.id, card);
            appsContainer.appendChild(card);
          }
          updateCard(card, app, options.openUrl);

          const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;
          accordion.open = openAccordions.has(app.id);
        }

        const appsWithOpenLogs = apps.filter((app) => openAccordions.has(app.id));
        const appLogs = await Promise.all(
          appsWithOpenLogs.map(async (app) => ({
            app,
            logs: (await options.invoke("get_app_logs", { appId: app.id })) as AppLogs,
          })),
        );
        for (const { app, logs } of appLogs) {
          const card = cardElements.get(app.id);
          if (card) {
            updateLogs(card, logs, app.rebuilding);
          }
        }
      } while (queuedRefresh);
    })();

    try {
      await currentRefresh;
    } finally {
      currentRefresh = null;
    }
  };

  const startApp = async (appId: string) => {
    try {
      if (appId !== "payload-cms") openAccordions.add(appId);
      await options.invoke(
        appId === "payload-cms" ? "start_payload" : "start_app",
        appId === "payload-cms" ? undefined : { appId },
      );
      await refreshStatus();
    } catch (error) {
      showAppError(appId, String(error));
    }
  };

  const stopApp = async (appId: string) => {
    try {
      await options.invoke(
        appId === "payload-cms" ? "stop_payload" : "stop_app",
        appId === "payload-cms" ? undefined : { appId },
      );
      await refreshStatus();
    } catch (error) {
      showAppError(appId, String(error));
    }
  };

  const rebuildApp = async (appId: string) => {
    try {
      openAccordions.add(appId);
      await options.invoke("rebuild_app", { appId });
      await refreshStatus();
    } catch (error) {
      showAppError(appId, String(error));
    }
  };

  const backupWikiDb = async (appId: string) => {
    const card = cardElements.get(appId);
    const button = card?.querySelector(".btn-backup-db") as HTMLButtonElement | null;
    const status = card?.querySelector(".db-backup-status") as HTMLElement | null;
    if (!button || !status) return;

    button.disabled = true;
    status.hidden = false;
    status.classList.remove("error");
    status.textContent = "Backing up wiki database…";

    try {
      const path = (await options.invoke("backup_wiki_db")) as string;
      status.textContent = `Database backup saved to ${path}`;
    } catch (error) {
      status.classList.add("error");
      status.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };

  const backupPayloadDb = async (appId: string) => {
    const card = cardElements.get(appId);
    const button = card?.querySelector(".btn-backup-payload") as HTMLButtonElement | null;
    const status = card?.querySelector(".payload-backup-status") as HTMLElement | null;
    if (!button || !status) return;

    button.disabled = true;
    status.hidden = false;
    status.classList.remove("error");
    status.textContent = "Backing up Payload database…";

    try {
      const path = (await options.invoke("backup_payload_database")) as string;
      status.textContent = `Database backup saved to ${path}`;
    } catch (error) {
      status.classList.add("error");
      status.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };

  const backupRepo = async () => {
    const button = doc.querySelector("#btn-backup") as HTMLButtonElement | null;
    const status = doc.querySelector("#backup-status") as HTMLElement | null;
    if (!button || !status) return;

    button.disabled = true;
    status.hidden = false;
    status.classList.remove("error");
    status.textContent = "Creating zip backup…";

    try {
      const path = (await options.invoke("backup_repo")) as string;
      status.textContent = `Backup saved to ${path}`;
    } catch (error) {
      status.classList.add("error");
      status.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };

  const startPythonRepl = async (version: string) => {
    const button = doc.querySelector(
      `.btn-repl[data-python-version="${version}"]`,
    ) as HTMLButtonElement | null;
    const status = doc.querySelector("#repl-status") as HTMLElement | null;
    if (!button || !status) return;

    button.disabled = true;
    status.hidden = false;
    status.classList.remove("error");
    status.textContent = `Opening Python ${version} REPL…`;

    try {
      await options.invoke("start_python_repl", { version });
      status.textContent = `Python ${version} REPL opened in a new window.`;
    } catch (error) {
      status.classList.add("error");
      status.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };

  const loadCredentialsDoc = async () => {
    if (!doc.querySelector("#credentials-card")) return;
    try {
      const data = (await options.invoke("get_credentials_doc")) as CredentialsDoc;
      if (!data) return;

      const setElText = (selector: string, val?: string) => {
        const el = doc.querySelector(selector);
        if (el && val) el.textContent = val;
      };

      const prodData = data.firebase_prod ?? data.firebase;
      setElText("#fb-cred-file", prodData?.file_name);
      setElText("#fb-cred-project", prodData?.project_id);
      setElText("#fb-cred-email", prodData?.client_email);
      setElText("#fb-cred-db", prodData?.database_url);

      setElText("#fb-dev-cred-file", data.firebase_dev?.file_name);
      setElText("#fb-dev-cred-project", data.firebase_dev?.project_id);
      setElText("#fb-dev-cred-email", data.firebase_dev?.client_email);
      setElText("#fb-dev-cred-db", data.firebase_dev?.database_url);

      setElText("#gmail-cred-file", data.gmail?.file_name);
      setElText("#gmail-cred-client-id", data.gmail?.client_id);
      setElText("#gmail-cred-project", data.gmail?.project_id);
      setElText("#gmail-cred-redirect", data.gmail?.redirect_uris?.join(", "));

      const iconProd = doc.querySelector("#icon-fb-prod");
      if (iconProd) iconProd.textContent = prodData?.exists ? "✅" : "❌";
      const iconDev = doc.querySelector("#icon-fb-dev");
      if (iconDev) iconDev.textContent = data.firebase_dev?.exists ? "✅" : "❌";
      const iconGmail = doc.querySelector("#icon-gmail");
      if (iconGmail) iconGmail.textContent = data.gmail?.exists ? "✅" : "❌";

      const badge = doc.querySelector("#credentials-badge");
      if (badge) {
        const prodExists = prodData?.exists;
        const devExists = data.firebase_dev ? data.firebase_dev.exists : true;
        if (prodExists && devExists && data.gmail?.exists) {
          badge.className = "status-badge running";
          badge.textContent = "Configured";
        } else {
          badge.className = "status-badge unavailable";
          badge.textContent = "Missing Files";
        }
      }
    } catch {
      // If backend command fails or during test mock, keep defaults
    }
  };

  const testCredentials = async () => {
    const card = doc.querySelector("#credentials-card");
    if (!card) return;

    const button = card.querySelector<HTMLButtonElement>("#btn-test-credentials")!;
    const badge = card.querySelector("#credentials-badge")!;
    const statusBox = card.querySelector<HTMLElement>("#credentials-test-status")!;
    const statusText = card.querySelector("#credentials-status-text")!;
    const resultsPre = card.querySelector("#credentials-results-pre")!;
    const iconReport = card.querySelector("#icon-report-title")!;
    const iconProd = card.querySelector("#icon-fb-prod")!;
    const iconDev = card.querySelector("#icon-fb-dev")!;
    const iconGmail = card.querySelector("#icon-gmail")!;

    button.disabled = true;
    badge.className = "status-badge rebuilding";
    badge.textContent = "Testing…";
    statusBox.hidden = false;
    statusText.className = "credentials-status-text";
    statusText.textContent = "Testing Firebase RTDB and Gmail OAuth configuration…";
    resultsPre.textContent = "Running test suite…";

    try {
      const res = (await options.invoke("test_credentials")) as CredentialsTestResult;

      const prodOk = Boolean(res?.firebase_prod?.success ?? res?.firebase?.success);
      const devOk = Boolean(res?.firebase_dev?.success);
      const gmailOk = Boolean(res?.gmail?.success);

      iconProd.textContent = prodOk ? "✅" : "❌";
      iconDev.textContent = devOk ? "✅" : "❌";
      iconGmail.textContent = gmailOk ? "✅" : "❌";
      iconReport.textContent = res?.overall_success ? "✅" : "❌";

      const reportLines = [
        `============================================================`,
        `${res?.overall_success ? "✅" : "❌"} CREDENTIALS CHECK REPORT - ${res?.timestamp || new Date().toISOString()}`,
        `============================================================`,
        `${prodOk ? "✅" : "❌"} [Firebase Prod] ${res?.firebase_prod?.message || res?.firebase?.message || "Not tested"}`,
        `${devOk ? "✅" : "❌"} [Firebase Dev] ${res?.firebase_dev?.message || "Not tested"}`,
        `${gmailOk ? "✅" : "❌"} [Gmail OAuth] ${res?.gmail?.message || "Not tested"}`,
        `============================================================`,
        `Raw JSON Results:`,
        JSON.stringify(res, null, 2),
      ].join("\n");

      resultsPre.textContent = reportLines;

      if (res?.overall_success) {
        badge.className = "status-badge running";
        badge.textContent = "Valid";
        statusText.className = "credentials-status-text";
        statusText.textContent = "✅ Credentials verified successfully! Firebase Prod, Dev, and Gmail OAuth all valid.";
      } else {
        badge.className = "status-badge unavailable";
        badge.textContent = "Failed";
        statusText.className = "credentials-status-text error";
        statusText.textContent = "❌ Credential verification failed. Inspect details below.";
      }
    } catch (error) {
      iconReport.textContent = "❌";
      iconProd.textContent = "❌";
      iconDev.textContent = "❌";
      iconGmail.textContent = "❌";
      badge.className = "status-badge unavailable";
      badge.textContent = "Error";
      statusText.className = "credentials-status-text error";
      statusText.textContent = `❌ Error testing credentials: ${String(error)}`;
      resultsPre.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };

  const deleteGmailEmail = async (emailId: string, itemEl?: HTMLElement) => {
    const card = doc.querySelector("#gmail-card");
    const listEl = card?.querySelector<HTMLElement>("#gmail-emails-list");
    const emptyState = card?.querySelector<HTMLElement>("#gmail-empty-state");
    const statusEl = card?.querySelector<HTMLElement>("#gmail-status");
    const badge = card?.querySelector<HTMLElement>("#gmail-badge");

    const targetEl = itemEl ?? listEl?.querySelector<HTMLElement>(`[data-email-id="${emailId}"]`);
    const deleteBtn = targetEl?.querySelector<HTMLButtonElement>(".btn-delete-email");

    if (deleteBtn) {
      deleteBtn.disabled = true;
      deleteBtn.textContent = "⏳";
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = "gmail-status";
      statusEl.textContent = "Moving email to trash in Gmail…";
    }

    try {
      const res = (await options.invoke("delete_gmail_message", { id: emailId })) as GmailDeleteResult;

      if (res?.success) {
        if (targetEl) {
          targetEl.remove();
        }
        if (listEl && emptyState && statusEl) {
          const remaining = listEl.querySelectorAll(".email-item").length;
          if (remaining === 0) {
            emptyState.hidden = false;
            listEl.hidden = true;
            statusEl.textContent = "No emails remaining.";
          } else {
            statusEl.textContent = `Email moved to trash. ${remaining} email(s) remaining.`;
          }
        }
        return res;
      } else if (res?.auth_required) {
        if (deleteBtn) {
          deleteBtn.disabled = false;
          deleteBtn.textContent = "🗑️";
        }
        if (badge) {
          badge.className = "status-badge unavailable";
          badge.textContent = "Auth Required";
        }
        if (statusEl) {
          statusEl.className = "gmail-status error";
          statusEl.textContent = "Gmail modify authorization required to trash emails. Please grant permissions in your browser.";
        }
        if (res.auth_url) {
          void options.openUrl(res.auth_url);
        }
        return res;
      } else {
        if (deleteBtn) {
          deleteBtn.disabled = false;
          deleteBtn.textContent = "🗑️";
        }
        if (statusEl) {
          statusEl.className = "gmail-status error";
          statusEl.textContent = `Failed to trash email: ${res?.error ?? "Unknown error"}`;
        }
        return res;
      }
    } catch (error) {
      if (deleteBtn) {
        deleteBtn.disabled = false;
        deleteBtn.textContent = "🗑️";
      }
      if (statusEl) {
        statusEl.className = "gmail-status error";
        statusEl.textContent = `Error trashing email: ${String(error)}`;
      }
      return null;
    }
  };

  const fetchGmailEmails = async () => {
    const card = doc.querySelector("#gmail-card");
    if (!card) return;

    const button = card.querySelector<HTMLButtonElement>("#btn-fetch-emails")!;
    const badge = card.querySelector("#gmail-badge")!;
    const statusEl = card.querySelector<HTMLElement>("#gmail-status")!;
    const emptyState = card.querySelector<HTMLElement>("#gmail-empty-state")!;
    const listEl = card.querySelector<HTMLElement>("#gmail-emails-list")!;
    const labelSelect = card.querySelector<HTMLSelectElement>("#select-gmail-label");
    const countRadio = card.querySelector<HTMLInputElement>('input[name="email-count-choice"]:checked');

    const label = labelSelect?.value || "INBOX";
    const limit = countRadio?.value ? parseInt(countRadio.value, 10) : 10;

    button.disabled = true;
    badge.className = "status-badge rebuilding";
    badge.textContent = "Fetching…";
    statusEl.hidden = false;
    statusEl.className = "gmail-status";
    statusEl.textContent = `Connecting to Gmail API (${label}, ${limit} emails)…`;

    try {
      const res = (await options.invoke("list_gmail_messages", { limit, label })) as GmailFetchResult;

      if (res?.success && Array.isArray(res.emails)) {
        badge.className = "status-badge running";
        badge.textContent = "Fetched";
        statusEl.className = "gmail-status";
        statusEl.textContent = `Retrieved ${res.emails.length} email(s) from Gmail (${label}).`;
        emptyState.hidden = true;
        listEl.hidden = false;
        listEl.innerHTML = "";
        for (const email of res.emails) {
          const li = doc.createElement("li");
          li.className = "email-item";
          li.dataset.emailId = email.id;
          li.dataset.from = email.from;
          li.dataset.to = email.to || "";
          li.dataset.subject = email.subject;
          li.dataset.snippet = email.snippet;

          const header = doc.createElement("div");
          header.className = "email-header";
          const fromSpan = doc.createElement("span");
          fromSpan.className = "email-from";
          fromSpan.textContent = email.from;

          const actionsDiv = doc.createElement("div");
          actionsDiv.className = "email-actions";

          const dateSpan = doc.createElement("span");
          dateSpan.className = "email-date";
          dateSpan.textContent = email.date;

          const deleteBtn = doc.createElement("button");
          deleteBtn.type = "button";
          deleteBtn.className = "btn-delete-email";
          deleteBtn.title = "Delete email";
          deleteBtn.setAttribute("aria-label", "Delete email");
          deleteBtn.textContent = "🗑️";
          deleteBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            e.preventDefault();
            void deleteGmailEmail(email.id, li);
          });

          actionsDiv.appendChild(dateSpan);
          actionsDiv.appendChild(deleteBtn);

          header.appendChild(fromSpan);
          header.appendChild(actionsDiv);

          const subjectDiv = doc.createElement("div");
          subjectDiv.className = "email-subject";
          subjectDiv.textContent = email.subject;

          const snippetP = doc.createElement("p");
          snippetP.className = "email-snippet";
          snippetP.textContent = email.snippet;

          li.appendChild(header);

          if (email.labels && email.labels.length > 0) {
            const labelsDiv = doc.createElement("div");
            labelsDiv.className = "email-labels";
            for (const lbl of email.labels) {
              const labelBadge = doc.createElement("span");
              const lower = lbl.toLowerCase();
              let modifier = "label-default";
              if (lower === "inbox") modifier = "label-inbox";
              else if (lower === "unread") modifier = "label-unread";
              else if (lower === "important" || lower === "starred") modifier = "label-important";
              else if (lower === "trash" || lower === "spam") modifier = "label-trash";
              else if (lbl.includes("@") || lbl.startsWith("FROM:") || lbl.startsWith("Label_")) modifier = "label-custom";

              labelBadge.className = `email-label-badge ${modifier}`;
              labelBadge.textContent = lbl;
              labelsDiv.appendChild(labelBadge);
            }
            li.appendChild(labelsDiv);
          }

          li.appendChild(subjectDiv);
          li.appendChild(snippetP);

          const matchContainer = doc.createElement("div");
          matchContainer.className = "email-filter-match-container";
          li.appendChild(matchContainer);

          listEl.appendChild(li);
        }
      } else if (res?.auth_required) {
        badge.className = "status-badge unavailable";
        badge.textContent = "Auth Required";
        statusEl.className = "gmail-status error";
        statusEl.textContent = "Authorization required. Please log into Google in your browser to grant Gmail access.";
        if (res.auth_url) {
          void options.openUrl(res.auth_url);
        }
      } else {
        badge.className = "status-badge unavailable";
        badge.textContent = "Failed";
        statusEl.className = "gmail-status error";
        statusEl.textContent = `Failed to fetch emails: ${res?.error ?? "Unknown error"}`;
      }
    } catch (error) {
      badge.className = "status-badge unavailable";
      badge.textContent = "Error";
      statusEl.className = "gmail-status error";
      statusEl.textContent = `Error fetching emails: ${String(error)}`;
    } finally {
      button.disabled = false;
    }
  };

  const testEmailFilters = async (overrideFile?: string) => {
    const card = doc.querySelector("#gmail-card");
    if (!card) return;

    const fileSelect = card.querySelector<HTMLSelectElement>("#select-filter-file");
    const summaryEl = card.querySelector<HTMLElement>("#filter-test-summary");
    const testBtn = card.querySelector<HTMLButtonElement>("#btn-test-filters");
    const emailItems = card.querySelectorAll<HTMLElement>(".email-item");

    const fileName = overrideFile || fileSelect?.value || "mailFiltersFog.xml";

    if (testBtn) testBtn.disabled = true;
    if (summaryEl) {
      summaryEl.hidden = false;
      summaryEl.textContent = `Loading filters from ${fileName}…`;
    }

    try {
      const data = (await options.invoke("get_email_filters", { fileName })) as EmailFilterData;
      if (!data?.content) {
        if (summaryEl) summaryEl.textContent = `No filter rules found in ${fileName}.`;
        return;
      }

      const filters = parseFilterXml(data.content);
      let matchedCount = 0;

      emailItems.forEach((li) => {
        const email = {
          from: li.dataset.from || "",
          to: li.dataset.to || "",
          subject: li.dataset.subject || "",
          snippet: li.dataset.snippet || "",
        };

        const matches = evaluateEmailAgainstFilters(email, filters);
        const container = li.querySelector<HTMLElement>(".email-filter-match-container");
        if (container) {
          container.innerHTML = "";
          if (matches.length > 0) {
            matchedCount++;
            const box = doc.createElement("div");
            box.className = "email-filter-match-box matched";

            const headerDiv = doc.createElement("div");
            headerDiv.className = "filter-match-header";
            const matchTag = doc.createElement("span");
            matchTag.className = "filter-match-tag";
            matchTag.textContent = `🎯 Matched ${matches.length} Filter${matches.length > 1 ? "s" : ""}`;
            headerDiv.appendChild(matchTag);

            const allReasons = Array.from(new Set(matches.flatMap((m) => m.reasons)));
            if (allReasons.length > 0) {
              const reasonSpan = doc.createElement("span");
              reasonSpan.className = "filter-match-reason";
              reasonSpan.textContent = `(${allReasons.join("; ")})`;
              headerDiv.appendChild(reasonSpan);
            }
            box.appendChild(headerDiv);

            const allActions = Array.from(new Set(matches.flatMap((m) => m.actions)));
            if (allActions.length > 0) {
              const actionsDiv = doc.createElement("div");
              actionsDiv.className = "filter-match-actions";
              for (const act of allActions) {
                const chip = doc.createElement("span");
                chip.className = "filter-action-chip";
                chip.textContent = act;
                actionsDiv.appendChild(chip);
              }
              box.appendChild(actionsDiv);
            }

            container.appendChild(box);
          } else {
            const noMatchBox = doc.createElement("div");
            noMatchBox.className = "email-filter-match-box no-match";
            noMatchBox.textContent = "⚪ No filter matched";
            container.appendChild(noMatchBox);
          }
        }
      });

      if (summaryEl) {
        summaryEl.textContent = `Checked ${emailItems.length} email(s) against ${filters.length} filters in ${fileName}: ${matchedCount} matched.`;
      }
    } catch (err) {
      if (summaryEl) {
        summaryEl.textContent = `Error loading filters: ${String(err)}`;
      }
    } finally {
      if (testBtn) testBtn.disabled = false;
    }
  };

  doc.querySelector("#btn-backup")?.addEventListener("click", () => {
    void backupRepo();
  });
  doc.querySelectorAll<HTMLButtonElement>(".btn-repl[data-python-version]").forEach((button) => {
    button.addEventListener("click", () => {
      void startPythonRepl(button.dataset.pythonVersion ?? "");
    });
  });
  doc.querySelector("#btn-test-credentials")?.addEventListener("click", () => {
    void testCredentials();
  });
  doc.querySelector("#btn-refresh-doc")?.addEventListener("click", () => {
    void loadCredentialsDoc();
  });
  doc.querySelector("#btn-fetch-emails")?.addEventListener("click", () => {
    void fetchGmailEmails();
  });
  doc.querySelector("#btn-test-filters")?.addEventListener("click", () => {
    void testEmailFilters();
  });

  const updateFetchButtonText = () => {
    const card = doc.querySelector("#gmail-card");
    if (!card) return;
    const button = card.querySelector<HTMLButtonElement>("#btn-fetch-emails");
    const countRadio = card.querySelector<HTMLInputElement>('input[name="email-count-choice"]:checked');
    if (button && countRadio) {
      button.textContent = `Fetch ${countRadio.value} Emails`;
    }
  };

  doc.querySelectorAll('input[name="email-count-choice"]').forEach((radio) => {
    radio.addEventListener("change", updateFetchButtonText);
  });
  updateFetchButtonText();

  const refreshOnFocus = () => void refreshStatus();
  const refreshOnVisibility = () => {
    if (doc.visibilityState === "visible") void refreshStatus();
  };
  doc.defaultView?.addEventListener("focus", refreshOnFocus);
  doc.addEventListener("visibilitychange", refreshOnVisibility);

  void refreshStatus();
  if (doc.querySelector("#credentials-card")) {
    void loadCredentialsDoc();
  }
  const intervalId =
    refreshIntervalMs > 0
      ? timers.setInterval(() => {
          void refreshStatus();
        }, refreshIntervalMs)
      : undefined;

  return {
    refreshStatus,
    startApp,
    stopApp,
    rebuildApp,
    backupRepo,
    backupWikiDb,
    backupPayloadDb,
    startPythonRepl,
    loadCredentialsDoc,
    testCredentials,
    fetchGmailEmails,
    deleteGmailEmail,
    testEmailFilters,
    cardElements,
    openAccordions,
    destroy() {
      if (intervalId !== undefined) {
        timers.clearInterval(intervalId);
      }
      doc.defaultView?.removeEventListener("focus", refreshOnFocus);
      doc.removeEventListener("visibilitychange", refreshOnVisibility);
    },
  };
}
