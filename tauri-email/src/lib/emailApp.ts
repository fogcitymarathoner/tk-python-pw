import type {
  GmailDeleteResult,
  GmailFetchResult,
  EmailFilterData,
  CredentialsDoc,
  CredentialsTestResult,
} from "../types";
import {
  evaluateEmailAgainstFilters,
  parseFilterXml,
} from "./filterMatcher";

export type InvokeFn = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
export type OpenUrlFn = (url: string) => Promise<unknown> | unknown;

export interface MountEmailAppOptions {
  invoke: InvokeFn;
  openUrl: OpenUrlFn;
  document?: Document;
}

export function mountEmailApp(options: MountEmailAppOptions) {
  const doc = options.document ?? document;

  const card = doc.querySelector("#gmail-card");
  const listEl = card?.querySelector<HTMLElement>("#gmail-emails-list");
  const emptyState = card?.querySelector<HTMLElement>("#gmail-empty-state");
  const statusEl = card?.querySelector<HTMLElement>("#gmail-status");
  const badge = doc.querySelector<HTMLElement>("#gmail-badge");
  const fetchBtn = card?.querySelector<HTMLButtonElement>("#btn-fetch-emails");
  const testFiltersBtn = card?.querySelector<HTMLButtonElement>("#btn-test-filters");
  const checkCredsBtn = card?.querySelector<HTMLButtonElement>("#btn-check-creds");
  const credFileEl = card?.querySelector<HTMLElement>("#gmail-cred-file");

  const updateFetchButtonText = () => {
    const countRadio = card?.querySelector<HTMLInputElement>('input[name="email-count-choice"]:checked');
    if (fetchBtn && countRadio) {
      fetchBtn.textContent = `Fetch ${countRadio.value} Emails`;
    }
  };

  const deleteGmailEmail = async (emailId: string, itemEl?: HTMLElement) => {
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
    if (!card) return;

    const labelSelect = card.querySelector<HTMLSelectElement>("#select-gmail-label");
    const countRadio = card.querySelector<HTMLInputElement>('input[name="email-count-choice"]:checked');

    const label = labelSelect?.value || "INBOX";
    const limit = countRadio?.value ? parseInt(countRadio.value, 10) : 10;

    if (fetchBtn) fetchBtn.disabled = true;
    if (badge) {
      badge.className = "status-badge rebuilding";
      badge.textContent = "Fetching…";
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = "gmail-status";
      statusEl.textContent = `Connecting to Gmail API (${label}, ${limit} emails)…`;
    }

    try {
      const res = (await options.invoke("list_gmail_messages", { limit, label })) as GmailFetchResult;

      if (res?.success && Array.isArray(res.emails)) {
        if (badge) {
          badge.className = "status-badge running";
          badge.textContent = "Fetched";
        }
        if (statusEl) {
          statusEl.className = "gmail-status";
          statusEl.textContent = `Retrieved ${res.emails.length} email(s) from Gmail (${label}).`;
        }
        if (emptyState) emptyState.hidden = true;
        if (listEl) {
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
                else if (lbl.includes("@") || lbl.startsWith("FROM:") || lbl.startsWith("Label_")) {
                  modifier = "label-custom";
                }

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
      if (fetchBtn) fetchBtn.disabled = false;
    }
  };

  const testEmailFilters = async (overrideFile?: string) => {
    if (!card) return;

    const fileSelect = card.querySelector<HTMLSelectElement>("#select-filter-file");
    const summaryEl = card.querySelector<HTMLElement>("#filter-test-summary");
    const emailItems = card.querySelectorAll<HTMLElement>(".email-item");

    const fileName = overrideFile || fileSelect?.value || "mailFiltersFog.xml";

    if (testFiltersBtn) testFiltersBtn.disabled = true;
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
      if (testFiltersBtn) testFiltersBtn.disabled = false;
    }
  };

  const checkCredentials = async () => {
    if (checkCredsBtn) checkCredsBtn.disabled = true;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = "gmail-status";
      statusEl.textContent = "Verifying Gmail OAuth credentials…";
    }

    try {
      const res = (await options.invoke("test_credentials")) as CredentialsTestResult;
      if (res?.gmail?.success) {
        if (badge) {
          badge.className = "status-badge running";
          badge.textContent = "OAuth Valid";
        }
        if (statusEl) {
          statusEl.className = "gmail-status";
          statusEl.textContent = `✅ ${res.gmail.message}`;
        }
      } else {
        if (badge) {
          badge.className = "status-badge unavailable";
          badge.textContent = "Config Error";
        }
        if (statusEl) {
          statusEl.className = "gmail-status error";
          statusEl.textContent = `❌ ${res?.gmail?.message ?? "Gmail credentials verification failed"}`;
        }
      }

      const docInfo = (await options.invoke("get_credentials_doc")) as CredentialsDoc;
      if (credFileEl && docInfo?.gmail?.file_path) {
        credFileEl.textContent = docInfo.gmail.file_path;
      }
    } catch (err) {
      if (badge) {
        badge.className = "status-badge unavailable";
        badge.textContent = "Error";
      }
      if (statusEl) {
        statusEl.className = "gmail-status error";
        statusEl.textContent = `Error testing credentials: ${String(err)}`;
      }
    } finally {
      if (checkCredsBtn) checkCredsBtn.disabled = false;
    }
  };

  card?.querySelectorAll('input[name="email-count-choice"]').forEach((radio) => {
    radio.addEventListener("change", updateFetchButtonText);
  });
  updateFetchButtonText();

  fetchBtn?.addEventListener("click", () => {
    void fetchGmailEmails();
  });
  testFiltersBtn?.addEventListener("click", () => {
    void testEmailFilters();
  });
  checkCredsBtn?.addEventListener("click", () => {
    void checkCredentials();
  });

  return {
    fetchGmailEmails,
    deleteGmailEmail,
    testEmailFilters,
    checkCredentials,
  };
}
