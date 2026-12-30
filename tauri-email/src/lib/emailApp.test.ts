import { fireEvent, waitFor } from "@testing-library/dom";
import { mountEmailApp } from "./emailApp";
import type { GmailFetchResult, GmailDeleteResult, EmailFilterData, CredentialsTestResult, CredentialsDoc } from "../types";

const mockSampleEmails = [
  {
    id: "msg1",
    from: "support@github.com",
    to: "me@example.com",
    subject: "Security Alert",
    snippet: "We found a vulnerability in your repository",
    date: "2026-12-29",
    labels: ["INBOX", "UNREAD", "IMPORTANT", "STARRED", "SPAM", "FROM:alice", "general"],
  },
  {
    id: "msg2",
    from: "promo@store.com",
    subject: "Winter Sale 50% Off",
    snippet: "Huge discounts on all outdoor equipment",
    date: "2026-12-28",
    labels: ["TRASH", "Label_Deals"],
  },
  {
    id: "msg3",
    from: "noreply@bank.com",
    to: "",
    subject: "Monthly Statement",
    snippet: "Your statement is ready",
    date: "2026-12-27",
    labels: [],
  },
];

const sampleFilterXml = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <entry>
    <title>Mail Filter</title>
    <apps:property name='from' value='github.com'/>
    <apps:property name='label' value='GitHub'/>
    <apps:property name='shouldArchive' value='true'/>
    <apps:property name='shouldMarkAsRead' value='true'/>
  </entry>
</feed>`;

describe("emailApp", () => {
  let invoke: jest.Mock;
  let openUrl: jest.Mock;

  beforeEach(() => {
    invoke = jest.fn();
    openUrl = jest.fn();
  });

  it("updates fetch button text when count radio selection changes", () => {
    mountEmailApp({ invoke, openUrl });
    const btn = document.querySelector("#btn-fetch-emails") as HTMLButtonElement;
    expect(btn.textContent).toBe("Fetch 10 Emails");

    const radio20 = document.querySelector('input[value="20"]') as HTMLInputElement;
    radio20.checked = true;
    fireEvent.change(radio20);
    expect(btn.textContent).toBe("Fetch 20 Emails");
  });

  it("fetches and displays emails successfully with all badge variations", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return {
          success: true,
          count: 3,
          emails: mockSampleEmails,
        } as GmailFetchResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    const fetchBtn = document.querySelector("#btn-fetch-emails") as HTMLButtonElement;
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Fetched");
    });

    const items = document.querySelectorAll(".email-item");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("support@github.com");
    expect(items[0]).toHaveTextContent("Security Alert");
    expect(items[1]).toHaveTextContent("Winter Sale 50% Off");

    // Verify label styling classes
    expect(items[0].querySelector(".label-inbox")).toBeInTheDocument();
    expect(items[0].querySelector(".label-unread")).toBeInTheDocument();
    expect(items[0].querySelector(".label-important")).toBeInTheDocument();
    expect(items[0].querySelector(".label-custom")).toBeInTheDocument();
    expect(items[0].querySelector(".label-default")).toBeInTheDocument();
    expect(items[1].querySelector(".label-trash")).toBeInTheDocument();
  });

  it("handles auth required flow during email fetch", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return {
          success: false,
          auth_required: true,
          auth_url: "https://accounts.google.com/oauth/test",
          error: "Authorization required",
        } as GmailFetchResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    const fetchBtn = document.querySelector("#btn-fetch-emails") as HTMLButtonElement;
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Auth Required");
    });
    expect(openUrl).toHaveBeenCalledWith("https://accounts.google.com/oauth/test");
  });

  it("handles email fetch errors gracefully", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return {
          success: false,
          error: "Network failure",
        } as GmailFetchResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    const fetchBtn = document.querySelector("#btn-fetch-emails") as HTMLButtonElement;
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Failed");
    });
    expect(document.querySelector("#gmail-status")).toHaveTextContent("Network failure");
  });

  it("handles exception during fetch", async () => {
    invoke.mockRejectedValue(new Error("IPC crashed"));

    mountEmailApp({ invoke, openUrl });
    const fetchBtn = document.querySelector("#btn-fetch-emails") as HTMLButtonElement;
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Error");
    });
    expect(document.querySelector("#gmail-status")).toHaveTextContent("IPC crashed");
  });

  it("deletes an email and updates remaining count when others remain", async () => {
    invoke.mockImplementation(async (cmd: string, args: Record<string, unknown> = {}) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 2, emails: [mockSampleEmails[0], mockSampleEmails[1]] } as GmailFetchResult;
      }
      if (cmd === "delete_gmail_message") {
        expect(args.id).toBe("msg1");
        return { success: true, id: "msg1", action: "trashed" } as GmailDeleteResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(2);
    });

    const firstDeleteBtn = document.querySelectorAll(".btn-delete-email")[0] as HTMLButtonElement;
    fireEvent.click(firstDeleteBtn);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(1);
      expect(document.querySelector("#gmail-status")).toHaveTextContent("1 email(s) remaining");
    });
  });

  it("deletes the last email and displays empty state", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 1, emails: [mockSampleEmails[0]] } as GmailFetchResult;
      }
      if (cmd === "delete_gmail_message") {
        return { success: true, id: "msg1", action: "trashed" } as GmailDeleteResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(1);
    });

    const deleteBtn = document.querySelector(".btn-delete-email") as HTMLButtonElement;
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(0);
      expect(document.querySelector("#gmail-empty-state")).toBeVisible();
      expect(document.querySelector("#gmail-status")).toHaveTextContent("No emails remaining.");
    });
  });

  it("handles auth required when deleting an email", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 1, emails: [mockSampleEmails[0]] };
      }
      if (cmd === "delete_gmail_message") {
        return {
          success: false,
          auth_required: true,
          auth_url: "https://accounts.google.com/oauth/modify",
        } as GmailDeleteResult;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(1);
    });

    fireEvent.click(document.querySelector(".btn-delete-email")!);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Auth Required");
    });
    expect(openUrl).toHaveBeenCalledWith("https://accounts.google.com/oauth/modify");
  });

  it("handles delete failure and exception gracefully", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 1, emails: [mockSampleEmails[0]] };
      }
      if (cmd === "delete_gmail_message") {
        return { success: false, error: "Trash failed" } as GmailDeleteResult;
      }
      return null;
    });

    const app = mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(1);
    });

    const res = await app.deleteGmailEmail("msg1");
    expect(res?.success).toBe(false);
    expect(document.querySelector("#gmail-status")).toHaveTextContent("Trash failed");

    invoke.mockRejectedValueOnce(new Error("Fatal deletion error"));
    const errRes = await app.deleteGmailEmail("msg1");
    expect(errRes).toBeNull();
    expect(document.querySelector("#gmail-status")).toHaveTextContent("Fatal deletion error");
  });

  it("tests loaded emails against filters with match chips and reasons", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 3, emails: mockSampleEmails };
      }
      if (cmd === "get_email_filters") {
        return {
          file: "mailFiltersFog.xml",
          available_files: ["mailFiltersFog.xml"],
          content: sampleFilterXml,
        } as EmailFilterData;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);

    await waitFor(() => {
      expect(document.querySelectorAll(".email-item")).toHaveLength(3);
    });

    fireEvent.click(document.querySelector("#btn-test-filters")!);

    await waitFor(() => {
      const summary = document.querySelector("#filter-test-summary");
      expect(summary).toHaveTextContent("Checked 3 email(s) against 1 filters in mailFiltersFog.xml: 1 matched.");
    });

    const matchBoxes = document.querySelectorAll(".email-filter-match-box");
    expect(matchBoxes).toHaveLength(3);
    expect(matchBoxes[0]).toHaveClass("matched");
    expect(matchBoxes[0]).toHaveTextContent("Matched 1 Filter");
    expect(matchBoxes[0].querySelector(".filter-action-chip")).toBeInTheDocument();
    expect(matchBoxes[1]).toHaveClass("no-match");
    expect(matchBoxes[2]).toHaveClass("no-match");
  });

  it("handles filter loading errors and empty filters", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "list_gmail_messages") {
        return { success: true, count: 1, emails: [mockSampleEmails[0]] };
      }
      if (cmd === "get_email_filters") {
        return { file: "empty.xml", available_files: [], content: "" };
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-fetch-emails")!);
    await waitFor(() => expect(document.querySelectorAll(".email-item")).toHaveLength(1));

    fireEvent.click(document.querySelector("#btn-test-filters")!);
    await waitFor(() => {
      expect(document.querySelector("#filter-test-summary")).toHaveTextContent("No filter rules found");
    });

    invoke.mockRejectedValueOnce(new Error("File corrupt"));
    fireEvent.click(document.querySelector("#btn-test-filters")!);
    await waitFor(() => {
      expect(document.querySelector("#filter-test-summary")).toHaveTextContent("Error loading filters: Error: File corrupt");
    });
  });

  it("checks credentials status and updates UI", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "test_credentials") {
        return {
          timestamp: "2026-12-29 17:00:00",
          gmail: { success: true, message: "Valid OAuth token" },
          overall_success: true,
        } as CredentialsTestResult;
      }
      if (cmd === "get_credentials_doc") {
        return {
          credentials_dir: "credentials",
          gmail: {
            exists: true,
            file_name: "gmail_oauth_client.json",
            file_path: "tauri-email/credentials/gmail_oauth_client.json",
            client_id: "test-client-id",
            project_id: "test-proj",
            has_token: true,
          },
        } as CredentialsDoc;
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-check-creds")!);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("OAuth Valid");
      expect(document.querySelector("#gmail-cred-file")).toHaveTextContent("tauri-email/credentials/gmail_oauth_client.json");
    });
  });

  it("handles credential check errors", async () => {
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "test_credentials") {
        return {
          timestamp: "2026-12-29 17:00:00",
          gmail: { success: false, message: "Client ID missing" },
          overall_success: false,
        } as CredentialsTestResult;
      }
      if (cmd === "get_credentials_doc") {
        return { credentials_dir: "credentials", gmail: { exists: false } };
      }
      return null;
    });

    mountEmailApp({ invoke, openUrl });
    fireEvent.click(document.querySelector("#btn-check-creds")!);

    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Config Error");
    });

    invoke.mockRejectedValueOnce(new Error("Service unavailable"));
    fireEvent.click(document.querySelector("#btn-check-creds")!);
    await waitFor(() => {
      expect(document.querySelector("#gmail-badge")).toHaveTextContent("Error");
    });
  });

  it("handles missing DOM elements safely", async () => {
    const emptyDoc = document.implementation.createHTMLDocument();
    const app = mountEmailApp({ invoke, openUrl, document: emptyDoc });
    await expect(app.fetchGmailEmails()).resolves.toBeUndefined();
    await expect(app.testEmailFilters()).resolves.toBeUndefined();
  });
});
