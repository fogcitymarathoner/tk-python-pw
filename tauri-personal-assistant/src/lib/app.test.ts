import { fireEvent, screen, waitFor } from "@testing-library/dom";
import type { AppLogs, AppStatus } from "../types";
import { mountApp, renderCard, showError, updateCard, updateLogs } from "./app";

const wiki: AppStatus = {
  id: "wiki",
  name: "Wiki",
  running: false,
  rebuilding: false,
  canRebuild: false,
  url: "http://localhost:8899",
};

const personal: AppStatus = {
  id: "personal-data",
  name: "Personal Data App",
  running: false,
  rebuilding: false,
  canRebuild: true,
};

const gmailFilter: AppStatus = {
  id: "gmail-filter",
  name: "Gmail Filter Editor",
  running: false,
  rebuilding: false,
  canRebuild: true,
};

const payload: AppStatus = {
  id: "payload-cms",
  name: "Payload CMS",
  running: false,
  rebuilding: false,
  canRebuild: false,
  url: "http://localhost:3000",
};

const emailApp: AppStatus = {
  id: "email-app",
  name: "Email App Monitor",
  running: false,
  rebuilding: false,
  canRebuild: true,
};

const emptyLogs: AppLogs = { stdout: "", stderr: "" };

function createBackend(initial: AppStatus[] = [wiki, personal, emailApp]) {
  const apps = new Map(initial.map((app) => [app.id, { ...app }]));
  const logs = new Map<string, AppLogs>(
    initial.map((app) => [app.id, { ...emptyLogs }]),
  );
  const fail = new Map<string, string>();
  const opened: string[] = [];

  const invoke = jest.fn(async (cmd: string, args: Record<string, unknown> = {}) => {
    if (fail.has(cmd)) throw fail.get(cmd);
    switch (cmd) {
      case "get_all_status":
        return [...apps.values()];
      case "get_app_logs":
        return logs.get(String(args.appId)) ?? emptyLogs;
      case "start_app": {
        const app = apps.get(String(args.appId));
        if (app) app.running = true;
        return;
      }
      case "stop_app": {
        const app = apps.get(String(args.appId));
        if (app) app.running = false;
        return;
      }
      case "rebuild_app": {
        const app = apps.get(String(args.appId));
        if (app) app.rebuilding = true;
        return;
      }
      case "start_payload":
      case "stop_payload": {
        const app = apps.get("payload-cms");
        if (app) app.running = cmd === "start_payload";
        return;
      }
      case "backup_repo":
        return "C:\\\\backups\\\\repo.zip";
      case "backup_wiki_db":
        return "C:\\\\backups\\\\wikijs.zip";
      case "backup_payload_database":
        return "C:\\\\backups\\\\payload.zip";
      case "start_python_repl":
        return;
      case "get_credentials_doc":
        return {
          credentials_dir: "C:\\\\repos\\\\credentials",
          firebase: {
            exists: true,
            file_name: "fogcitymarathoner-2a35f802a83d.json",
            file_path: "C:\\\\repos\\\\credentials\\\\fogcitymarathoner-2a35f802a83d.json",
            database_url: "https://fogcitymarathoner-default-rtdb.firebaseio.com",
            type: "service_account",
            project_id: "fogcitymarathoner",
            client_email: "firebase-adminsdk-fbsvc@fogcitymarathoner.iam.gserviceaccount.com",
          },
          firebase_prod: {
            exists: true,
            file_name: "fogcitymarathoner-2a35f802a83d.json",
            file_path: "C:\\\\repos\\\\credentials\\\\fogcitymarathoner-2a35f802a83d.json",
            database_url: "https://fogcitymarathoner-default-rtdb.firebaseio.com",
            type: "service_account",
            project_id: "fogcitymarathoner",
            client_email: "firebase-adminsdk-fbsvc@fogcitymarathoner.iam.gserviceaccount.com",
          },
          firebase_dev: {
            exists: true,
            file_name: "fogcitymarathoner-dev-b59f564b7b1b.json",
            file_path: "C:\\\\repos\\\\credentials\\\\fogcitymarathoner-dev-b59f564b7b1b.json",
            database_url: "https://fogcitymarathoner-dev-default-rtdb.firebaseio.com",
            type: "service_account",
            project_id: "fogcitymarathoner-dev",
            client_email: "firebase-adminsdk-fbsvc@fogcitymarathoner-dev.iam.gserviceaccount.com",
          },
          gmail: {
            exists: true,
            file_name: "gmail_oauth_client.json",
            file_path: "C:\\\\repos\\\\credentials\\\\gmail_oauth_client.json",
            client_id: "1002192378570-q8415rbg2qimcodh3bjfj0ug9b3fjnl2.apps.googleusercontent.com",
            project_id: "fogcitymarathoner-dev",
            auth_uri: "https://accounts.google.com/o/oauth2/auth",
            token_uri: "https://oauth2.googleapis.com/token",
            redirect_uris: ["http://localhost"],
            scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
            token_file: "credentials/gmail_token.json",
            has_token: false,
          },
        };
      case "test_credentials":
        return {
          timestamp: "2026-12-22 15:30:00",
          overall_success: true,
          firebase: {
            success: true,
            message: "Connected to Firebase RTDB successfully. Root keys: ['users']",
            project_id: "fogcitymarathoner",
            client_email: "firebase-adminsdk-fbsvc@fogcitymarathoner.iam.gserviceaccount.com",
            root_keys: ["users"],
          },
          gmail: {
            success: true,
            message: "Gmail OAuth config valid for fogcitymarathoner-dev.",
            client_id: "1002192378570-q8415rbg2qimcodh3bjfj0ug9b3fjnl2.apps.googleusercontent.com",
            has_token: false,
          },
        };
      case "list_gmail_messages":
        return {
          success: true,
          count: 2,
          emails: [
            {
              id: "msg1",
              subject: "Test Email 1",
              from: "sender1@example.com",
              date: "Tue, 22 Dec 2026 10:00:00 GMT",
              snippet: "This is test snippet 1",
              labels: ["INBOX", "UNREAD"],
            },
            {
              id: "msg2",
              subject: "Test Email 2",
              from: "sender2@example.com",
              date: "Tue, 22 Dec 2026 11:00:00 GMT",
              snippet: "This is test snippet 2",
              labels: ["CATEGORY_PROMOTIONS", "FROM: sender2"],
            },
          ],
        };
      case "delete_gmail_message":
        return {
          success: true,
          id: (args as { id?: string })?.id,
        };
      case "get_email_filters":
        return {
          file: (args as { fileName?: string })?.fileName || "mailFiltersFog.xml",
          available_files: ["mailFiltersFog.xml", "mailFiltersRRG.xml"],
          content: `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <entry>
    <id>tag:filter:1</id>
    <title>Sender2 Filter</title>
    <apps:property name='from' value='sender2@example.com'/>
    <apps:property name='label' value='FROM: sender2'/>
    <apps:property name='shouldArchive' value='true'/>
  </entry>
</feed>`,
        };
      default:
        throw new Error(`unknown ${cmd}`);
    }
  });

  return {
    invoke,
    openUrl: jest.fn(async (url: string) => {
      opened.push(url);
    }),
    apps,
    logs,
    fail,
    opened,
  };
}

async function mount(backend = createBackend(), extras: Record<string, unknown> = {}) {
  const controller = mountApp({
    invoke: backend.invoke,
    openUrl: backend.openUrl,
    icons: { wiki: "/wiki.ico" },
    refreshIntervalMs: 0,
    errorHideMs: 20,
    ...extras,
  });
  await waitFor(() => {
    expect(screen.getByText("Wiki")).toBeInTheDocument();
  });
  return { controller, backend };
}

describe("renderCard and updateCard", () => {
  it("shows the Payload link and reflects Docker availability", () => {
    const backup = jest.fn();
    const openUrl = jest.fn();
    const card = renderCard(payload, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn(), undefined, backup);
    const button = card.querySelector(".btn-backup-payload") as HTMLButtonElement;
    const warning = card.querySelector(".docker-warning") as HTMLElement;

    updateCard(card, { ...payload, warning: "Docker is unavailable" }, openUrl);
    expect(card.querySelector(".status-badge")).toHaveTextContent("Docker unavailable");
    expect(warning).toHaveTextContent("Docker is unavailable");
    expect(warning).not.toHaveAttribute("hidden");
    expect(card.querySelector(".btn-start")).toBeDisabled();
    expect(card.querySelector(".btn-stop")).toBeDisabled();
    expect(button).toBeDisabled();
    fireEvent.click(card.querySelector(".open-link") as HTMLElement);
    expect(openUrl).toHaveBeenCalledWith(payload.url);

    updateCard(card, { ...payload, running: true }, openUrl);
    expect(warning).toHaveAttribute("hidden");
    expect(warning).toBeEmptyDOMElement();
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(backup).toHaveBeenCalledWith("payload-cms");

    const noCallback = renderCard(payload, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    expect(() => fireEvent.click(noCallback.querySelector(".btn-backup-payload") as HTMLElement)).not.toThrow();
  });

  it("renders an icon when one is provided and omits it otherwise", () => {
    const withIcon = renderCard(wiki, { wiki: "/wiki.ico" }, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    expect(withIcon.querySelector("img.app-icon")).toHaveAttribute("src", "/wiki.ico");

    const withoutIcon = renderCard(personal, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    expect(withoutIcon.querySelector("img.app-icon")).toBeNull();
  });

  it("shows Backup DB on the wiki card and wires its callback", () => {
    const onBackupDb = jest.fn();
    const wikiCard = renderCard(wiki, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn(), onBackupDb);
    const otherCard = renderCard(personal, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    document.body.appendChild(wikiCard);

    expect(otherCard.querySelector(".btn-backup-db")).toBeNull();
    fireEvent.click(wikiCard.querySelector(".btn-backup-db") as HTMLElement);
    expect(onBackupDb).toHaveBeenCalledWith("wiki");
  });

  it("wires start, stop, rebuild, and accordion callbacks", () => {
    const onStart = jest.fn();
    const onStop = jest.fn();
    const onRebuild = jest.fn();
    const onToggle = jest.fn();
    const card = renderCard(personal, {}, onStart, onStop, onRebuild, onToggle);
    document.body.appendChild(card);

    fireEvent.click(card.querySelector(".btn-start") as HTMLElement);
    fireEvent.click(card.querySelector(".btn-stop") as HTMLElement);
    fireEvent.click(card.querySelector(".btn-rebuild") as HTMLElement);
    expect(onStart).toHaveBeenCalledWith("personal-data");
    expect(onStop).toHaveBeenCalledWith("personal-data");
    expect(onRebuild).toHaveBeenCalledWith("personal-data");

    const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;
    accordion.open = true;
    accordion.dispatchEvent(new Event("toggle"));
    expect(onToggle).toHaveBeenCalledWith("personal-data", true);
    accordion.open = false;
    accordion.dispatchEvent(new Event("toggle"));
    expect(onToggle).toHaveBeenCalledWith("personal-data", false);
  });

  it("updates running, rebuilding, rebuild, and link states", () => {
    const card = renderCard(wiki, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    const openUrl = jest.fn();

    updateCard(card, { ...wiki, running: true }, openUrl);
    expect(card.querySelector(".status-badge")).toHaveTextContent("Running");
    expect(card.querySelector(".open-link")).toHaveTextContent("http://localhost:8899");
    fireEvent.click(card.querySelector(".open-link") as HTMLElement);
    expect(openUrl).toHaveBeenCalledWith("http://localhost:8899");

    updateCard(card, wiki, openUrl);
    expect(card.querySelector(".app-link")).toHaveTextContent("Opens at http://localhost:8899");

    updateCard(card, personal, openUrl);
    expect(card.querySelector(".app-link")).toHaveTextContent("");
    expect(card.querySelector(".btn-rebuild")).not.toHaveAttribute("hidden");

    updateCard(card, { ...personal, rebuilding: true }, openUrl);
    expect(card.querySelector(".status-badge")).toHaveTextContent("Rebuilding");
    expect(card.querySelector(".btn-rebuild")).toHaveTextContent("Rebuilding...");
    expect(card.querySelector(".btn-start")).toBeDisabled();
    expect(card.querySelector(".btn-stop")).toBeDisabled();

    updateCard(card, { ...gmailFilter, running: true }, openUrl);
    expect(card.querySelector(".btn-start")).toHaveTextContent("Restart");
    expect(card.querySelector(".btn-start")).not.toBeDisabled();
  });
});

describe("updateLogs and showError", () => {
  it("fills empty logs and sticks to the bottom when already near it", () => {
    const card = renderCard(wiki, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;
    const stdout = card.querySelector(".log-stdout") as HTMLElement;
    accordion.open = true;
    Object.defineProperty(stdout, "scrollHeight", { value: 200, configurable: true });
    Object.defineProperty(stdout, "clientHeight", { value: 20, configurable: true });
    stdout.scrollTop = 170;

    updateLogs(card, emptyLogs);
    expect(stdout).toHaveTextContent("(empty)");
    expect(card.querySelector(".log-stderr")).toHaveTextContent("(empty)");
    expect(stdout.scrollTop).toBe(200);

    stdout.scrollTop = 0;
    updateLogs(card, { stdout: "out", stderr: "err" });
    expect(stdout).toHaveTextContent("out");
    expect(card.querySelector(".log-stderr")).toHaveTextContent("err");
    expect(stdout.scrollTop).toBe(0);

    updateLogs(card, { stdout: "out2", stderr: "err2" }, true);
    expect(stdout).toHaveTextContent("out2");
    expect(stdout.scrollTop).toBe(200);
  });

  it("shows and hides an error, and ignores a missing card", () => {
    const card = renderCard(wiki, {}, jest.fn(), jest.fn(), jest.fn(), jest.fn());
    document.body.appendChild(card);
    const timers: Array<() => void> = [];
    showError(undefined, "nope", 5, ((cb: () => void) => {
      timers.push(cb);
      return 1;
    }) as typeof setTimeout);
    showError(card, "boom", 5, ((cb: () => void) => {
      timers.push(cb);
      return 1;
    }) as typeof setTimeout);
    expect(card.querySelector(".error-msg")).toHaveTextContent("boom");
    expect(card.querySelector(".error-msg")).not.toHaveAttribute("hidden");
    timers.at(-1)?.();
    expect(card.querySelector(".error-msg")).toHaveAttribute("hidden");
  });
});

describe("mountApp", () => {
  it("starts, stops, and backs up Payload using its dedicated commands", async () => {
    const backend = createBackend([wiki, payload]);
    const { controller } = await mount(backend);
    const card = controller.cardElements.get("payload-cms") as HTMLElement;
    const backup = card.querySelector(".btn-backup-payload") as HTMLButtonElement;
    const status = card.querySelector(".payload-backup-status") as HTMLElement;

    expect(backup).toBeDisabled();
    fireEvent.click(card.querySelector(".btn-start") as HTMLElement);
    await waitFor(() => expect(backup).toBeEnabled());
    expect(backend.invoke).toHaveBeenCalledWith("start_payload", undefined);
    expect(controller.openAccordions.has("payload-cms")).toBe(false);

    fireEvent.click(backup);
    await waitFor(() => expect(status).toHaveTextContent(/Database backup saved to .*payload.zip/));
    expect(backend.invoke).toHaveBeenCalledWith("backup_payload_database");
    expect(backup).toBeEnabled();

    backend.fail.set("backup_payload_database", "backup failed");
    fireEvent.click(backup);
    await waitFor(() => expect(status).toHaveTextContent("backup failed"));
    expect(status).toHaveClass("error");
    expect(backup).toBeEnabled();

    backend.fail.delete("backup_payload_database");
    fireEvent.click(backup);
    await waitFor(() => expect(status).not.toHaveClass("error"));
    await waitFor(() => expect(backup).toBeEnabled());
    fireEvent.click(card.querySelector(".btn-stop") as HTMLElement);
    await waitFor(() => expect(backup).toBeDisabled());
    expect(backend.invoke).toHaveBeenCalledWith("stop_payload", undefined);
    controller.destroy();
  });

  it("skips database backups when their card or controls are missing", async () => {
    const { controller, backend } = await mount();
    await controller.backupPayloadDb("missing");
    await controller.backupPayloadDb("wiki");
    await controller.backupWikiDb("missing");
    await controller.backupWikiDb("personal-data");
    expect(backend.invoke).not.toHaveBeenCalledWith("backup_payload_database");
    expect(backend.invoke).not.toHaveBeenCalledWith("backup_wiki_db");
    controller.destroy();
  });

  it("refreshes on focus and visible documents, then removes its listeners", async () => {
    const { controller, backend } = await mount();
    const visibility = jest.spyOn(document, "visibilityState", "get");
    const count = () => backend.invoke.mock.calls.filter(([cmd]) => cmd === "get_all_status").length;
    try {
      const initial = count();
      visibility.mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(count()).toBe(initial);
      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() => expect(count()).toBeGreaterThan(initial));
      await controller.refreshStatus();
      const afterVisible = count();
      window.dispatchEvent(new Event("focus"));
      await waitFor(() => expect(count()).toBeGreaterThan(afterVisible));
      await controller.refreshStatus();
      controller.destroy();
      const afterDestroy = count();
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
      expect(count()).toBe(afterDestroy);
    } finally {
      visibility.mockRestore();
      controller.destroy();
    }
  });

  it("renders cards, starts, stops, and rebuilds apps", async () => {
    const { backend } = await mount();
    expect(screen.getByText("Personal Data App")).toBeInTheDocument();
    expect(document.querySelector('[data-app-id="wiki"] img.app-icon')).toBeTruthy();
    expect(document.querySelector('[data-app-id="personal-data"] img.app-icon')).toBeNull();

    const wikiCard = document.querySelector('[data-app-id="wiki"]') as HTMLElement;
    fireEvent.click(wikiCard.querySelector(".btn-start") as HTMLElement);
    await waitFor(() => {
      expect(wikiCard.querySelector(".status-badge")).toHaveTextContent("Running");
    });
    expect(wikiCard.querySelector(".log-accordion")).toHaveAttribute("open");
    expect(backend.invoke).toHaveBeenCalledWith("start_app", { appId: "wiki" });

    fireEvent.click(wikiCard.querySelector(".open-link") as HTMLElement);
    expect(backend.openUrl).toHaveBeenCalledWith("http://localhost:8899");

    fireEvent.click(wikiCard.querySelector(".btn-stop") as HTMLElement);
    await waitFor(() => {
      expect(wikiCard.querySelector(".status-badge")).toHaveTextContent("Stopped");
    });

    const personalCard = document.querySelector('[data-app-id="personal-data"]') as HTMLElement;
    fireEvent.click(personalCard.querySelector(".btn-rebuild") as HTMLElement);
    await waitFor(() => {
      expect(personalCard.querySelector(".status-badge")).toHaveTextContent("Rebuilding");
    });
  });

  it("allows restarting gmail-filter while running", async () => {
    const backend = createBackend([wiki, personal, gmailFilter]);
    await mount(backend);
    const gmailCard = document.querySelector('[data-app-id="gmail-filter"]') as HTMLElement;
    const startBtn = gmailCard.querySelector(".btn-start") as HTMLButtonElement;

    expect(startBtn).toHaveTextContent("Start");
    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(gmailCard.querySelector(".status-badge")).toHaveTextContent("Running");
    });
    expect(startBtn).toHaveTextContent("Restart");
    expect(startBtn).not.toBeDisabled();

    fireEvent.click(startBtn);
    expect(backend.invoke).toHaveBeenCalledWith("start_app", { appId: "gmail-filter" });
  });

  it("preserves accordion open state across refreshes", async () => {
    const { controller } = await mount();
    const wikiCard = document.querySelector('[data-app-id="wiki"]') as HTMLElement;
    const accordion = wikiCard.querySelector(".log-accordion") as HTMLDetailsElement;
    accordion.open = true;
    accordion.dispatchEvent(new Event("toggle"));
    expect(controller.openAccordions.has("wiki")).toBe(true);
    await controller.refreshStatus();
    expect((wikiCard.querySelector(".log-accordion") as HTMLDetailsElement).open).toBe(true);

    accordion.open = false;
    accordion.dispatchEvent(new Event("toggle"));
    await controller.refreshStatus();
    expect((wikiCard.querySelector(".log-accordion") as HTMLDetailsElement).open).toBe(false);
    expect(document.querySelectorAll(".app-card[data-app-id]")).toHaveLength(3);
  });

  it("surfaces start, stop, and rebuild errors", async () => {
    const backend = createBackend();
    const { controller } = await mount(backend);
    backend.fail.set("start_app", "start failed");
    await controller.startApp("wiki");
    expect(screen.getByText("start failed")).toBeInTheDocument();

    backend.fail.set("stop_app", "stop failed");
    await controller.stopApp("wiki");
    expect(screen.getByText("stop failed")).toBeInTheDocument();

    backend.fail.set("rebuild_app", "rebuild failed");
    await controller.rebuildApp("personal-data");
    expect(screen.getByText("rebuild failed")).toBeInTheDocument();
  });

  it("backs up the wiki database from the wiki card", async () => {
    const { backend } = await mount();
    const wikiCard = document.querySelector('[data-app-id="wiki"]') as HTMLElement;
    const personalCard = document.querySelector('[data-app-id="personal-data"]') as HTMLElement;
    expect(personalCard.querySelector(".btn-backup-db")).toBeNull();

    fireEvent.click(wikiCard.querySelector(".btn-backup-db") as HTMLElement);
    await waitFor(() => {
      expect(wikiCard.querySelector(".db-backup-status")).toHaveTextContent(
        "Database backup saved to C:\\\\backups\\\\wikijs.zip",
      );
    });
    expect(backend.invoke).toHaveBeenCalledWith("backup_wiki_db");
    expect(wikiCard.querySelector(".btn-backup-db")).toBeEnabled();

    backend.fail.set("backup_wiki_db", "pg_dump failed");
    fireEvent.click(wikiCard.querySelector(".btn-backup-db") as HTMLElement);
    await waitFor(() => {
      expect(wikiCard.querySelector(".db-backup-status")).toHaveTextContent("pg_dump failed");
    });
    expect(wikiCard.querySelector(".db-backup-status")).toHaveClass("error");
  });

  it("creates a backup and reports failures", async () => {
    const { backend } = await mount();
    fireEvent.click(screen.getByRole("button", { name: "Backup" }));
    await waitFor(() => {
      expect(screen.getByText(/Backup saved to/)).toBeInTheDocument();
    });
    expect(screen.getByText(/repo.zip/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Backup" })).toBeEnabled();

    backend.fail.set("backup_repo", "disk full");
    fireEvent.click(screen.getByRole("button", { name: "Backup" }));
    await waitFor(() => {
      expect(screen.getByText("disk full")).toBeInTheDocument();
    });
    expect(document.querySelector("#backup-status")).toHaveClass("error");
  });

  it("starts both Python REPLs and reports their status", async () => {
    const { backend } = await mount();
    const status = document.querySelector("#repl-status") as HTMLElement;

    fireEvent.click(screen.getByRole("button", { name: "Start Python 3.11 REPL" }));
    await waitFor(() => {
      expect(status).toHaveTextContent("Python 3.11 REPL opened in a new window.");
    });
    expect(backend.invoke).toHaveBeenCalledWith("start_python_repl", { version: "3.11" });
    expect(screen.getByRole("button", { name: "Start Python 3.11 REPL" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Start Python 3.13 REPL" }));
    await waitFor(() => {
      expect(status).toHaveTextContent("Python 3.13 REPL opened in a new window.");
    });
    expect(backend.invoke).toHaveBeenCalledWith("start_python_repl", { version: "3.13" });
    expect(status).not.toHaveAttribute("hidden");
  });

  it("reports a Python REPL start error", async () => {
    const backend = createBackend();
    backend.fail.set("start_python_repl", "Python 3.11 was not found");
    const { controller } = await mount(backend);

    await controller.startPythonRepl("3.11");

    expect(document.querySelector("#repl-status")).toHaveTextContent("Python 3.11 was not found");
    expect(document.querySelector("#repl-status")).toHaveClass("error");
    expect(screen.getByRole("button", { name: "Start Python 3.11 REPL" })).toBeEnabled();
  });

  it("skips Python REPL startup when its controls are missing", async () => {
    document.body.innerHTML = `<section id="apps"></section>`;
    const backend = createBackend();
    const controller = mountApp({
      invoke: backend.invoke,
      openUrl: backend.openUrl,
      refreshIntervalMs: 0,
    });

    await controller.startPythonRepl("3.11");

    expect(backend.invoke).not.toHaveBeenCalledWith("start_python_repl", { version: "3.11" });
    controller.destroy();
  });

  it("skips backup when the header controls are missing", async () => {
    document.body.innerHTML = `<section id="apps"></section>`;
    const backend = createBackend();
    const controller = mountApp({
      invoke: backend.invoke,
      openUrl: backend.openUrl,
      refreshIntervalMs: 0,
    });
    await controller.backupRepo();
    expect(backend.invoke).not.toHaveBeenCalledWith("backup_repo");
    controller.destroy();
  });

  it("does nothing when #apps is missing", async () => {
    document.body.innerHTML = `<button id="btn-backup">Backup</button><p id="backup-status" hidden></p>`;
    const backend = createBackend();
    const controller = mountApp({
      invoke: backend.invoke,
      openUrl: backend.openUrl,
      refreshIntervalMs: 0,
    });
    await controller.refreshStatus();
    expect(backend.invoke).not.toHaveBeenCalled();
    controller.destroy();
  });

  it("polls for status and can be destroyed", async () => {
    jest.useFakeTimers();
    const backend = createBackend();
    const controller = mountApp({
      invoke: backend.invoke,
      openUrl: backend.openUrl,
      refreshIntervalMs: 1500,
    });
    await waitFor(() => expect(backend.invoke).toHaveBeenCalledWith("get_all_status"));
    const calls = backend.invoke.mock.calls.filter(([cmd]) => cmd === "get_all_status").length;
    jest.advanceTimersByTime(1500);
    await waitFor(() => {
      expect(
        backend.invoke.mock.calls.filter(([cmd]) => cmd === "get_all_status").length,
      ).toBeGreaterThan(calls);
    });
    controller.destroy();
    jest.useRealTimers();
  });

  it("documents credentials on mount and supports testing credentials", async () => {
    const backend = createBackend();
    const { controller } = await mount(backend);

    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("get_credentials_doc");
    });
    expect(document.querySelector("#fb-cred-file")).toHaveTextContent("fogcitymarathoner-2a35f802a83d.json");
    expect(document.querySelector("#fb-dev-cred-file")).toHaveTextContent("fogcitymarathoner-dev-b59f564b7b1b.json");
    expect(document.querySelector("#gmail-cred-file")).toHaveTextContent("gmail_oauth_client.json");
    expect(document.querySelector("#credentials-badge")).toHaveTextContent("Configured");
    expect(document.querySelector("#icon-fb-prod")).toHaveTextContent("✅");
    expect(document.querySelector("#icon-fb-dev")).toHaveTextContent("✅");
    expect(document.querySelector("#icon-gmail")).toHaveTextContent("✅");

    const testBtn = document.querySelector("#btn-test-credentials") as HTMLButtonElement;
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("test_credentials");
    });
    expect(document.querySelector("#credentials-badge")).toHaveTextContent("Valid");
    expect(document.querySelector("#icon-report-title")).toHaveTextContent("✅");
    expect(document.querySelector("#credentials-status-text")).toHaveTextContent("Credentials verified successfully");
    expect(document.querySelector("#credentials-results-pre")).toHaveTextContent("fogcitymarathoner");

    controller.destroy();
  });

  it("handles credentials test failure gracefully", async () => {
    const backend = createBackend();
    backend.fail.set("test_credentials", "Network unreachable");
    const { controller } = await mount(backend);

    const testBtn = document.querySelector("#btn-test-credentials") as HTMLButtonElement;
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(document.querySelector("#credentials-badge")).toHaveTextContent("Error");
    });
    expect(document.querySelector("#icon-report-title")).toHaveTextContent("❌");
    expect(document.querySelector("#credentials-status-text")).toHaveTextContent("Error testing credentials: Network unreachable");

    controller.destroy();
  });

  it("monitors and controls Email App from the Email App Monitor card", async () => {
    const backend = createBackend();
    const { controller } = await mount(backend);

    const emailCard = document.querySelector("#gmail-card") as HTMLElement;
    expect(emailCard).toBeInTheDocument();
    expect(emailCard.querySelector("h2")).toHaveTextContent("Email App Monitor");
    expect(emailCard.querySelector(".status-badge")).toHaveTextContent("Stopped");

    const startBtn = emailCard.querySelector(".btn-start") as HTMLButtonElement;
    const stopBtn = emailCard.querySelector(".btn-stop") as HTMLButtonElement;
    const rebuildBtn = emailCard.querySelector(".btn-rebuild") as HTMLButtonElement;

    expect(startBtn).not.toBeDisabled();
    expect(stopBtn).toBeDisabled();
    expect(rebuildBtn).not.toBeDisabled();

    // Start Email App
    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("start_app", { appId: "email-app" });
      expect(emailCard.querySelector(".status-badge")).toHaveTextContent("Running");
    });
    expect(startBtn).toBeDisabled();
    expect(stopBtn).not.toBeDisabled();

    // Stop Email App
    fireEvent.click(stopBtn);
    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("stop_app", { appId: "email-app" });
      expect(emailCard.querySelector(".status-badge")).toHaveTextContent("Stopped");
    });

    // Rebuild Email App
    fireEvent.click(rebuildBtn);
    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("rebuild_app", { appId: "email-app" });
    });

    // Test log display
    backend.logs.set("email-app", { stdout: "Email App started on port 1426\n", stderr: "" });
    const accordion = emailCard.querySelector(".log-accordion") as HTMLDetailsElement;
    accordion.open = true;
    fireEvent(accordion, new Event("toggle"));

    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("get_app_logs", { appId: "email-app" });
      expect(emailCard.querySelector(".log-stdout")).toHaveTextContent("Email App started on port 1426");
    });

    controller.destroy();
  });

  it("handles email app start failure gracefully", async () => {
    const backend = createBackend();
    backend.fail.set("start_app", "Failed to launch email-app binary");
    const { controller } = await mount(backend);

    const emailCard = document.querySelector("#gmail-card") as HTMLElement;
    const startBtn = emailCard.querySelector(".btn-start") as HTMLButtonElement;

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(emailCard.querySelector(".error-msg")).toHaveTextContent("Failed to launch email-app binary");
      expect(emailCard.querySelector(".error-msg")).toBeVisible();
    });

    controller.destroy();
  });

  it("handles missing credentials files and refreshes doc on button click", async () => {
    const backend = createBackend();
    backend.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "get_credentials_doc") {
        return {
          firebase: { exists: false, file_name: "prod.json" },
          firebase_dev: { exists: false, file_name: "dev.json" },
          gmail: { exists: false, file_name: "client.json" },
        };
      }
      if (cmd === "get_all_status") return [wiki];
      return {};
    });

    const { controller } = await mount(backend);
    await waitFor(() => {
      expect(document.querySelector("#credentials-badge")).toHaveTextContent("Missing Files");
    });
    expect(document.querySelector("#icon-fb-prod")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-fb-dev")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-gmail")).toHaveTextContent("❌");

    const refreshBtn = document.querySelector("#btn-refresh-doc") as HTMLButtonElement;
    fireEvent.click(refreshBtn);
    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledWith("get_credentials_doc");
    });

    controller.destroy();
  });

  it("handles credentials test reporting overall_success false", async () => {
    const backend = createBackend();
    backend.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "test_credentials") {
        return {
          overall_success: false,
          firebase_prod: { success: false, message: "RTDB down" },
          firebase_dev: { success: false, message: "Dev RTDB down" },
          gmail: { success: false, message: "Missing secret" },
        };
      }
      if (cmd === "get_all_status") return [wiki];
      if (cmd === "get_credentials_doc") return { firebase: { exists: true }, gmail: { exists: true } };
      return {};
    });

    const { controller } = await mount(backend);
    const testBtn = document.querySelector("#btn-test-credentials") as HTMLButtonElement;
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(document.querySelector("#credentials-badge")).toHaveTextContent("Failed");
    });
    expect(document.querySelector("#icon-report-title")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-fb-prod")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-fb-dev")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-gmail")).toHaveTextContent("❌");
    expect(document.querySelector("#credentials-status-text")).toHaveTextContent("Credential verification failed");

    controller.destroy();
  });

  it("handles email app stop failure gracefully", async () => {
    const backend = createBackend([
      wiki,
      personal,
      { ...emailApp, running: true },
    ]);
    backend.fail.set("stop_app", "Process kill denied");
    const { controller } = await mount(backend);

    const emailCard = document.querySelector("#gmail-card") as HTMLElement;
    const stopBtn = emailCard.querySelector(".btn-stop") as HTMLButtonElement;

    fireEvent.click(stopBtn);

    await waitFor(() => {
      expect(emailCard.querySelector(".error-msg")).toHaveTextContent("Process kill denied");
      expect(emailCard.querySelector(".error-msg")).toBeVisible();
    });

    controller.destroy();
  });

  it("handles email app rebuild failure gracefully", async () => {
    const backend = createBackend();
    backend.fail.set("rebuild_app", "Cargo build error");
    const { controller } = await mount(backend);

    const emailCard = document.querySelector("#gmail-card") as HTMLElement;
    const rebuildBtn = emailCard.querySelector(".btn-rebuild") as HTMLButtonElement;

    fireEvent.click(rebuildBtn);

    await waitFor(() => {
      expect(emailCard.querySelector(".error-msg")).toHaveTextContent("Cargo build error");
      expect(emailCard.querySelector(".error-msg")).toBeVisible();
    });

    controller.destroy();
  });

  it("handles missing dev credentials and fallback message reporting in testCredentials", async () => {
    const backend = createBackend();
    backend.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "get_credentials_doc") {
        return {
          firebase: { exists: true, file_name: "prod.json", project_id: "prod-proj" },
          gmail: { exists: true, file_name: "gmail.json", client_id: "cid" },
          // firebase_dev is omitted to test fallback devExists = true
        };
      }
      if (cmd === "test_credentials") {
        return {
          overall_success: true,
          firebase: { success: true, message: "Fallback Firebase Prod Message" },
          // firebase_dev and gmail messages are omitted to test "Not tested" fallbacks and timestamp omitted
        };
      }
      if (cmd === "get_all_status") return [wiki];
      return {};
    });

    const { controller } = await mount(backend);
    await controller.loadCredentialsDoc();
    expect(document.querySelector("#credentials-badge")).toHaveTextContent("Configured");

    await controller.testCredentials();
    const resultsPre = document.querySelector("#credentials-results-pre") as HTMLPreElement;
    expect(resultsPre.textContent).toContain("[Firebase Prod] Fallback Firebase Prod Message");
    expect(resultsPre.textContent).toContain("[Firebase Dev] Not tested");
    expect(resultsPre.textContent).toContain("[Gmail OAuth] Not tested");

    // Test loadCredentialsDoc when files do not exist
    backend.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "get_credentials_doc") {
        return {
          firebase: { exists: false },
          firebase_dev: { exists: false },
          gmail: { exists: false },
        };
      }
      return {};
    });
    await controller.loadCredentialsDoc();
    expect(document.querySelector("#credentials-badge")).toHaveTextContent("Missing Files");
    expect(document.querySelector("#icon-fb-prod")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-fb-dev")).toHaveTextContent("❌");
    expect(document.querySelector("#icon-gmail")).toHaveTextContent("❌");

    controller.destroy();
  });

  it("handles updateLogs scroll branch and missing app cards in status refresh", async () => {
    const backend = createBackend();
    backend.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "get_all_status") {
        return [
          wiki,
          { id: "unknown_app", name: "Unknown", running: false, rebuilding: false, available: true, health: "unknown" },
        ];
      }
      if (cmd === "get_app_logs") {
        return { stdout: "out", stderr: "err" };
      }
      if (cmd === "get_credentials_doc") return { firebase: { exists: true }, gmail: { exists: true } };
      return {};
    });

    const { controller } = await mount(backend);

    // Call updateLogs directly with an accordion that is closed and not at bottom
    const card = controller.cardElements.get("wiki") as HTMLElement;
    const accordion = card.querySelector(".log-accordion") as HTMLDetailsElement;
    accordion.open = false;
    const stderrEl = card.querySelector(".log-stderr") as HTMLElement;
    Object.defineProperty(stderrEl, "scrollHeight", { value: 500, configurable: true });
    Object.defineProperty(stderrEl, "clientHeight", { value: 100, configurable: true });
    Object.defineProperty(stderrEl, "scrollTop", { value: 100, writable: true, configurable: true });

    updateLogs(card, { stdout: "log1", stderr: "log2" }, false);
    expect(stderrEl.textContent).toBe("log2");

    // Trigger status refresh with unknown app card
    await controller.refreshStatus();

    controller.destroy();
  });

  it("early returns when card elements are absent", async () => {
    document.body.innerHTML = `<section id="apps"></section>`;
    const backend = createBackend();
    const controller = mountApp({
      invoke: backend.invoke,
      openUrl: backend.openUrl,
    });
    await controller.loadCredentialsDoc();
    await controller.testCredentials();
    expect(backend.invoke).toHaveBeenCalledTimes(1);
    controller.destroy();
  });
});
