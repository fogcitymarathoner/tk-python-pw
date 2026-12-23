import type {
  AppLogs,
  AppStatus,
  CredentialsDoc,
  CredentialsTestResult,
  GmailFetchResult,
} from "../types";
import {
  actionButtonState,
  formatAppLink,
  shouldStickLogsToBottom,
  statusBadgeState,
} from "./cardState";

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

      const prodData = data.firebase_prod ?? data.firebase;
      const fbFile = doc.querySelector("#fb-cred-file");
      if (fbFile && prodData?.file_name) fbFile.textContent = prodData.file_name;
      const fbProject = doc.querySelector("#fb-cred-project");
      if (fbProject && prodData?.project_id) fbProject.textContent = prodData.project_id;
      const fbEmail = doc.querySelector("#fb-cred-email");
      if (fbEmail && prodData?.client_email) fbEmail.textContent = prodData.client_email;
      const fbDb = doc.querySelector("#fb-cred-db");
      if (fbDb && prodData?.database_url) fbDb.textContent = prodData.database_url;

      const fbDevFile = doc.querySelector("#fb-dev-cred-file");
      if (fbDevFile && data.firebase_dev?.file_name) fbDevFile.textContent = data.firebase_dev.file_name;
      const fbDevProject = doc.querySelector("#fb-dev-cred-project");
      if (fbDevProject && data.firebase_dev?.project_id) fbDevProject.textContent = data.firebase_dev.project_id;
      const fbDevEmail = doc.querySelector("#fb-dev-cred-email");
      if (fbDevEmail && data.firebase_dev?.client_email) fbDevEmail.textContent = data.firebase_dev.client_email;
      const fbDevDb = doc.querySelector("#fb-dev-cred-db");
      if (fbDevDb && data.firebase_dev?.database_url) fbDevDb.textContent = data.firebase_dev.database_url;

      const gmFile = doc.querySelector("#gmail-cred-file");
      if (gmFile && data.gmail?.file_name) gmFile.textContent = data.gmail.file_name;
      const gmClient = doc.querySelector("#gmail-cred-client-id");
      if (gmClient && data.gmail?.client_id) gmClient.textContent = data.gmail.client_id;
      const gmProject = doc.querySelector("#gmail-cred-project");
      if (gmProject && data.gmail?.project_id) gmProject.textContent = data.gmail.project_id;
      const gmRedirect = doc.querySelector("#gmail-cred-redirect");
      if (gmRedirect && data.gmail?.redirect_uris) gmRedirect.textContent = data.gmail.redirect_uris.join(", ");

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
    const button = doc.querySelector("#btn-test-credentials") as HTMLButtonElement | null;
    const badge = doc.querySelector("#credentials-badge") as HTMLElement | null;
    const statusBox = doc.querySelector("#credentials-test-status") as HTMLElement | null;
    const statusText = doc.querySelector("#credentials-status-text") as HTMLElement | null;
    const resultsPre = doc.querySelector("#credentials-results-pre") as HTMLElement | null;
    const iconReport = doc.querySelector("#icon-report-title") as HTMLElement | null;
    const iconProd = doc.querySelector("#icon-fb-prod") as HTMLElement | null;
    const iconDev = doc.querySelector("#icon-fb-dev") as HTMLElement | null;
    const iconGmail = doc.querySelector("#icon-gmail") as HTMLElement | null;

    if (button) button.disabled = true;
    if (badge) {
      badge.className = "status-badge rebuilding";
      badge.textContent = "Testing…";
    }
    if (statusBox) statusBox.hidden = false;
    if (statusText) {
      statusText.className = "credentials-status-text";
      statusText.textContent = "Testing Firebase RTDB and Gmail OAuth configuration…";
    }
    if (resultsPre) resultsPre.textContent = "Running test suite…";

    try {
      const res = (await options.invoke("test_credentials")) as CredentialsTestResult;

      const prodOk = !!(res?.firebase_prod?.success ?? res?.firebase?.success);
      const devOk = !!res?.firebase_dev?.success;
      const gmailOk = !!res?.gmail?.success;

      if (iconProd) iconProd.textContent = prodOk ? "✅" : "❌";
      if (iconDev) iconDev.textContent = devOk ? "✅" : "❌";
      if (iconGmail) iconGmail.textContent = gmailOk ? "✅" : "❌";
      if (iconReport) iconReport.textContent = res?.overall_success ? "✅" : "❌";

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

      if (resultsPre) resultsPre.textContent = reportLines;

      if (res?.overall_success) {
        if (badge) {
          badge.className = "status-badge running";
          badge.textContent = "Valid";
        }
        if (statusText) {
          statusText.className = "credentials-status-text";
          statusText.textContent = "✅ Credentials verified successfully! Firebase Prod, Dev, and Gmail OAuth all valid.";
        }
      } else {
        if (badge) {
          badge.className = "status-badge unavailable";
          badge.textContent = "Failed";
        }
        if (statusText) {
          statusText.className = "credentials-status-text error";
          statusText.textContent = "❌ Credential verification failed. Inspect details below.";
        }
      }
    } catch (error) {
      if (iconReport) iconReport.textContent = "❌";
      if (iconProd) iconProd.textContent = "❌";
      if (iconDev) iconDev.textContent = "❌";
      if (iconGmail) iconGmail.textContent = "❌";
      if (badge) {
        badge.className = "status-badge unavailable";
        badge.textContent = "Error";
      }
      if (statusText) {
        statusText.className = "credentials-status-text error";
        statusText.textContent = `❌ Error testing credentials: ${String(error)}`;
      }
      if (resultsPre) resultsPre.textContent = String(error);
    } finally {
      if (button) button.disabled = false;
    }
  };

  const fetchGmailEmails = async () => {
    const button = doc.querySelector("#btn-fetch-emails") as HTMLButtonElement | null;
    const badge = doc.querySelector("#gmail-badge") as HTMLElement | null;
    const statusEl = doc.querySelector("#gmail-status") as HTMLElement | null;
    const emptyState = doc.querySelector("#gmail-empty-state") as HTMLElement | null;
    const listEl = doc.querySelector("#gmail-emails-list") as HTMLElement | null;

    if (button) button.disabled = true;
    if (badge) {
      badge.className = "status-badge rebuilding";
      badge.textContent = "Fetching…";
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = "gmail-status";
      statusEl.textContent = "Connecting to Gmail API via gmail_oauth_client…";
    }

    try {
      const res = (await options.invoke("list_gmail_messages")) as GmailFetchResult;

      if (res?.success && Array.isArray(res.emails)) {
        if (badge) {
          badge.className = "status-badge running";
          badge.textContent = "Fetched";
        }
        if (statusEl) {
          statusEl.className = "gmail-status";
          statusEl.textContent = `Retrieved top ${res.emails.length} email(s) from Gmail.`;
        }
        if (emptyState) emptyState.hidden = true;
        if (listEl) {
          listEl.hidden = false;
          listEl.innerHTML = "";
          for (const email of res.emails) {
            const li = doc.createElement("li");
            li.className = "email-item";

            const header = doc.createElement("div");
            header.className = "email-header";
            const fromSpan = doc.createElement("span");
            fromSpan.className = "email-from";
            fromSpan.textContent = email.from;
            const dateSpan = doc.createElement("span");
            dateSpan.className = "email-date";
            dateSpan.textContent = email.date;
            header.appendChild(fromSpan);
            header.appendChild(dateSpan);

            const subjectDiv = doc.createElement("div");
            subjectDiv.className = "email-subject";
            subjectDiv.textContent = email.subject;

            const snippetP = doc.createElement("p");
            snippetP.className = "email-snippet";
            snippetP.textContent = email.snippet;

            li.appendChild(header);
            li.appendChild(subjectDiv);
            li.appendChild(snippetP);
            listEl.appendChild(li);
          }
        }
      } else if (res?.auth_required) {
        if (badge) {
          badge.className = "status-badge unavailable";
          badge.textContent = "Auth Required";
        }
        if (statusEl) {
          statusEl.className = "gmail-status error";
          statusEl.textContent = "Authorization required. Please log into Google in your browser to grant Gmail access.";
        }
        if (res.auth_url) {
          void options.openUrl(res.auth_url);
        }
      } else {
        if (badge) {
          badge.className = "status-badge unavailable";
          badge.textContent = "Failed";
        }
        if (statusEl) {
          statusEl.className = "gmail-status error";
          statusEl.textContent = `Failed to fetch emails: ${res?.error ?? "Unknown error"}`;
        }
      }
    } catch (error) {
      if (badge) {
        badge.className = "status-badge unavailable";
        badge.textContent = "Error";
      }
      if (statusEl) {
        statusEl.className = "gmail-status error";
        statusEl.textContent = `Error fetching emails: ${String(error)}`;
      }
    } finally {
      if (button) button.disabled = false;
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
