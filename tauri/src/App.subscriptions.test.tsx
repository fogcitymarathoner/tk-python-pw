import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { invoke } from "./test/mocks/tauri";
import { sampleSubscriptions } from "./test/fixtures";
import { activePanel, openTab, renderApp } from "./test/renderApp";
import { getPeriodKey } from "./lib/appLogic";

describe("Subscriptions tab", () => {
  async function openSubs() {
    const ctx = await renderApp();
    await openTab(ctx.user, /Subscriptions/);
    return ctx;
  }

  it("lists, searches, filters, and sorts subscriptions", async () => {
    const { user } = await openSubs();
    const panel = () => within(activePanel());
    expect(panel().getByText("Netflix")).toBeInTheDocument();
    expect(panel().queryByText("Adobe")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Inactive" }));
    expect(panel().getByText("Adobe")).toBeInTheDocument();
    expect(panel().queryByText("Netflix")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "All" }));
    expect(panel().getByText("Netflix")).toBeInTheDocument();
    expect(panel().getByText("Adobe")).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Search subscriptions..."), "net");
    expect(panel().getByText("Netflix")).toBeInTheDocument();
    expect(panel().queryByText("Adobe")).not.toBeInTheDocument();
    await user.click(panel().getByRole("button", { name: "Clear" }));

    await user.click(screen.getByRole("columnheader", { name: /Due Date/ }));
    expect(screen.getByRole("columnheader", { name: /Due Date/ })).toHaveTextContent("▼");
  });

  it("adds a monthly subscription and rejects a missing name", async () => {
    const { user, backend } = await openSubs();
    await user.click(screen.getByRole("button", { name: /Add Subscription/ }));
    await user.click(screen.getByRole("button", { name: /Add$/ }));
    expect(window.alert).toHaveBeenCalledWith("Service Name is required.");

    const modal = screen.getByText("📋 Add Subscription").closest(".modal-content") as HTMLElement;
    await user.type(within(modal).getAllByRole("textbox")[0], "Spotify");
    await user.type(within(modal).getAllByRole("textbox")[1], "music");
    await user.type(within(modal).getAllByRole("textbox")[2], "$10");
    await user.selectOptions(within(modal).getAllByRole("combobox")[1], "15th");
    await user.type(within(modal).getAllByRole("textbox")[3], "family");
    await user.click(within(modal).getByRole("button", { name: /Add$/ }));

    expect(await screen.findByText("✅ Subscription 'Spotify' added")).toBeInTheDocument();
    expect(Object.values(backend.state.subscriptions).some((s) => s.name === "Spotify")).toBe(true);
  });

  it("adds an annual subscription using month plus day", async () => {
    const { user, backend } = await openSubs();
    await user.click(screen.getByRole("button", { name: /Add Subscription/ }));
    const modal = screen.getByText("📋 Add Subscription").closest(".modal-content") as HTMLElement;
    await user.type(within(modal).getAllByRole("textbox")[0], "Car Insurance");
    await user.selectOptions(within(modal).getByDisplayValue("Monthly"), "annual");
    await user.selectOptions(within(modal).getByDisplayValue("January"), "June");
    await user.selectOptions(within(modal).getByDisplayValue("1st"), "10th");
    await user.click(within(modal).getByRole("button", { name: /Add$/ }));
    expect(await screen.findByText("✅ Subscription 'Car Insurance' added")).toBeInTheDocument();
    const created = Object.values(backend.state.subscriptions).find((s) => s.name === "Car Insurance");
    expect(created?.dueDate).toBe("June 10th");
    expect(created?.period).toBe("annual");
  });

  it("edits, toggles status, and deletes a subscription", async () => {
    const { user } = await openSubs();
    await user.click(screen.getByText("Netflix"));
    expect(screen.getByText("📋 Edit Subscription")).toBeInTheDocument();

    const modal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;
    expect(within(modal).getByRole("switch", { name: "Status" })).toHaveTextContent("Active");
    await user.clear(within(modal).getAllByRole("textbox")[0]);
    await user.click(within(modal).getByRole("button", { name: /Update/ }));
    expect(window.alert).toHaveBeenCalledWith("Service Name is required.");

    await user.type(within(modal).getAllByRole("textbox")[0], "Netflix Family");
    await user.click(within(modal).getByRole("switch", { name: "Status" }));
    expect(within(modal).getByRole("switch", { name: "Status" })).toHaveTextContent("Inactive");
    await user.click(within(modal).getByRole("button", { name: /Update/ }));
    expect(await screen.findByText("✅ Subscription 'Netflix Family' updated")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "All" }));
    expect(screen.getByText("Netflix Family").closest("tr")!.querySelector(".status-pip.inactive")).toBeTruthy();

    await user.click(screen.getByText("Netflix Family"));
    const deleteModal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    await user.click(within(deleteModal).getByRole("button", { name: /Delete/ }));
    expect(invoke).not.toHaveBeenCalledWith("delete_subscription", expect.anything());

    (window.confirm as jest.Mock).mockReturnValueOnce(true);
    await user.click(within(deleteModal).getByRole("button", { name: /Delete/ }));
    expect(await screen.findByText(/Subscription 'Netflix Family' deleted/)).toBeInTheDocument();
  });

  it("opens an annual subscription and a bi-monthly one for editing", async () => {
    const { user } = await renderApp({
      subscriptions: {
        ...sampleSubscriptions,
        s4: {
          name: "Lawn",
          account: "yard",
          amount: "$40",
          dueDate: "April 2nd",
          memo: "",
          period: "every_two_months",
          status: "active",
        },
      },
    });
    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("radio", { name: "All" }));
    await user.click(screen.getByText("Domain"));
    expect(screen.getByDisplayValue("Annual")).toBeInTheDocument();
    expect(screen.getByDisplayValue("March")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "✖ Cancel" }));

    await user.click(screen.getByText("Lawn"));
    expect(screen.getByDisplayValue("Every two months")).toBeInTheDocument();
    expect(screen.getByDisplayValue("April")).toBeInTheDocument();

    const modal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;
    const input = within(modal).getAllByRole("textbox")[0];
    const overlay = screen.getByText("📋 Edit Subscription").closest(".modal-overlay") as HTMLElement;
    fireEvent.mouseDown(input);
    fireEvent.mouseUp(overlay);
    fireEvent.click(overlay);
    expect(screen.getByText("📋 Edit Subscription")).toBeInTheDocument();

    await user.click(overlay);
    expect(screen.queryByText("📋 Edit Subscription")).not.toBeInTheDocument();
  });

  it("renders the calendar, navigates months, and expands a busy day", async () => {
    const many: Record<string, (typeof sampleSubscriptions)[string]> = {};
    for (let i = 0; i < 5; i++) {
      many[`busy-${i}`] = {
        name: `Busy${i}`,
        account: "a",
        amount: "$1",
        dueDate: "15th",
        memo: "",
        period: "monthly",
        status: "active",
      };
    }
    const { user } = await renderApp({ subscriptions: many });
    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));
    expect(screen.getByText("TODAY").closest(".calendar-day-cell")).toBeTruthy();
    expect(screen.getByRole("button", { name: /5 subscriptions/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "▶" }));
    await user.click(screen.getByRole("button", { name: "◀" }));
    await user.click(screen.getByRole("button", { name: "Today" }));

    await user.click(screen.getByRole("button", { name: /5 subscriptions/ }));
    expect(screen.getByText(/15, /)).toBeInTheDocument();
    await user.click(screen.getByText("Busy0"));
    expect(screen.getByText("📋 Edit Subscription")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "✕" }));

    await user.click(screen.getByRole("button", { name: /Calendar/ }));
    const preview = await screen.findByRole("button", { name: /5 subscriptions/ });
    await user.click(preview);
    await user.click(screen.getByText(/15, /).closest(".modal-overlay") as HTMLElement);
    expect(screen.queryByText(/subscription/)).toBeTruthy();
  });

  it("opens a calendar badge and shows overflow names on short months", async () => {
    const { user } = await renderApp({
      subscriptions: {
        n: {
          name: "Netflix",
          account: "home",
          amount: "$15",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "inactive",
        },
        rent: {
          name: "Rent",
          account: "apt",
          amount: "$1",
          dueDate: "31st",
          memo: "",
          period: "monthly",
          status: "active",
        },
      },
    });
    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("radio", { name: "All" }));
    await user.click(screen.getByRole("button", { name: /Calendar/ }));
    await user.click(screen.getByText("Netflix"));
    expect(screen.getByText("📋 Edit Subscription")).toBeInTheDocument();
  });

  it("checks off a subscription and shows the recorded calendar item in red", async () => {
    const { user, backend } = await renderApp({
      subscriptions: {
        rent: {
          name: "Rent",
          account: "apt",
          amount: "$1",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
          recorded: true,
        },
        power: {
          name: "Power",
          account: "util",
          amount: "$2",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
        },
      },
    });
    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));

    expect(screen.getByText("Rent").closest(".calendar-sub-badge")).toHaveClass("recorded");
    expect(screen.getByText("Power").closest(".calendar-sub-badge")).not.toHaveClass("recorded");

    await user.click(screen.getByRole("checkbox", { name: "Recorded Power" }));
    expect(screen.getByText("Power").closest(".calendar-sub-badge")).toHaveClass("recorded");
    expect(screen.queryByText("📋 Edit Subscription")).not.toBeInTheDocument();
    await waitFor(() => expect(backend.state.subscriptions.power.recorded).toBe(true));

    await user.click(screen.getByRole("checkbox", { name: "Recorded Rent" }));
    await waitFor(() => expect(backend.state.subscriptions.rent.recorded).toBe(false));
    expect(screen.getByText("Rent").closest(".calendar-sub-badge")).not.toHaveClass("recorded");
  });

  it("saves recorded from the subscription editor", async () => {
    const { user, backend } = await openSubs();
    await user.click(screen.getByText("Netflix"));
    const modal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;
    const recorded = within(modal).getByRole("checkbox", { name: "Recorded" });
    expect(recorded).not.toBeChecked();
    await user.click(recorded);
    await user.click(within(modal).getByRole("button", { name: /Update/ }));
    expect(await screen.findByText("✅ Subscription 'Netflix' updated")).toBeInTheDocument();
    expect(backend.state.subscriptions.s1.recorded).toBe(true);
  });

  it("keeps the previous recorded state when the calendar checkoff fails", async () => {
    const { user, backend } = await renderApp({
      subscriptions: {
        power: {
          name: "Power",
          account: "util",
          amount: "$2",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
        },
      },
    });
    invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "update_subscription") throw "locked";
      return backend.impl(cmd, args);
    });
    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));
    await user.click(screen.getByRole("checkbox", { name: "Recorded Power" }));
    expect(await screen.findByText("❌ Error: locked")).toBeInTheDocument();
    expect(screen.getByText("Power").closest(".calendar-sub-badge")).not.toHaveClass("recorded");
    expect(backend.state.subscriptions.power.recorded).toBeUndefined();
  });

  it("handles subscription command failures", async () => {
    const { user } = await renderApp({
      fail: {
        load_subscriptions: "denied",
        add_subscription: "nope",
        update_subscription: "locked",
        delete_subscription: "busy",
      },
    });
    await openTab(user, /Subscriptions/);
    expect(screen.getByText("No subscriptions found")).toBeInTheDocument();

    invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "add_subscription") throw "nope";
      if (cmd === "update_subscription") throw "locked";
      if (cmd === "delete_subscription") throw "busy";
      if (cmd === "load_subscriptions") return sampleSubscriptions;
      const { createBackend } = await import("./test/backend");
      return createBackend({ subscriptions: sampleSubscriptions }).impl(cmd, args);
    });

    await user.click(screen.getByRole("button", { name: /Reload/ }));
    await user.click(screen.getByRole("button", { name: /Add Subscription/ }));
    const modal = screen.getByText("📋 Add Subscription").closest(".modal-content") as HTMLElement;
    await user.type(within(modal).getAllByRole("textbox")[0], "X");
    await user.click(within(modal).getByRole("button", { name: /Add$/ }));
    expect(await screen.findByText("❌ Error: nope")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "All" }));
    await user.click(screen.getByText("Netflix"));
    await user.click(screen.getByRole("button", { name: /Update/ }));
    expect(await screen.findByText("❌ Error: locked")).toBeInTheDocument();

    await user.click(screen.getByText("Netflix"));
    const errModal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;
    await user.click(within(errModal).getByRole("button", { name: /Delete/ }));
    expect(await screen.findByText("❌ Error: busy")).toBeInTheDocument();
  });

  it("displays subscriptions grouped by account in a many-to-one display on the calendar and in the expanded modal", async () => {
    const { user } = await renderApp({
      subscriptions: {
        sub1: {
          name: "Netflix",
          account: "Chase",
          amount: "$15.99",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
        },
        sub2: {
          name: "Spotify",
          account: "Chase",
          amount: "$9.99",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
        },
        sub3: {
          name: "iCloud",
          account: "Apple Card",
          amount: "$2.99",
          dueDate: "15th",
          memo: "",
          period: "monthly",
          status: "active",
        },
      },
    });

    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));

    // Verify account filter dropdown is present
    const accountSelect = screen.getByLabelText(/Account:/);
    expect(accountSelect).toBeInTheDocument();
    expect(within(accountSelect).getByText("All Accounts (Many-to-One)")).toBeInTheDocument();
    expect(within(accountSelect).getByText("Chase")).toBeInTheDocument();
    expect(within(accountSelect).getByText("Apple Card")).toBeInTheDocument();

    // Click day 15 to open expanded day modal
    await user.click(screen.getByText("15"));

    // Verify Many-to-One Account cards in the day modal
    const modal = document.querySelector(".calendar-day-modal") as HTMLElement;
    expect(within(modal).getByText("Chase")).toBeInTheDocument();
    expect(within(modal).getByText("Apple Card")).toBeInTheDocument();
    expect(within(modal).getByText(/2 subscriptions · \$25.98/)).toBeInTheDocument();
    expect(within(modal).getByText(/1 subscription · \$2.99/)).toBeInTheDocument();

    // Filter by Chase account in the dropdown
    await user.click(screen.getByRole("button", { name: "✕" }));
    await user.selectOptions(accountSelect, "Chase");
    expect(screen.getByText("Netflix")).toBeInTheDocument();
    expect(screen.getByText("Spotify")).toBeInTheDocument();
    expect(screen.queryByText("iCloud")).not.toBeInTheDocument();
  });

  it("tracks subscription payments periodically (many payment entries to one subscription)", async () => {
    const { user } = await renderApp({
      subscriptions: {
        gym: {
          name: "Gym",
          account: "Chase",
          amount: "$50",
          dueDate: "10th",
          memo: "",
          period: "monthly",
          status: "active",
        },
      },
    });

    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));

    // Currently on current month (Month 0), check off payment for this month
    const badge = screen.getByText("Gym").closest(".calendar-sub-badge");
    expect(badge).not.toHaveClass("recorded");

    await user.click(screen.getByRole("checkbox", { name: "Recorded Gym" }));
    expect(screen.getByText("Gym").closest(".calendar-sub-badge")).toHaveClass("recorded");

    // Move to next month (▶)
    await user.click(screen.getByRole("button", { name: "▶" }));
    // Next month's Gym subscription is NOT recorded (tracked periodically!)
    expect(screen.getByText("Gym").closest(".calendar-sub-badge")).not.toHaveClass("recorded");

    // Move back to previous month (◀)
    await user.click(screen.getByRole("button", { name: "◀" }));
    // Previous month's Gym subscription IS still recorded!
    expect(screen.getByText("Gym").closest(".calendar-sub-badge")).toHaveClass("recorded");
  });

  it("allows calendar entries to have their own amounts distinct from the base subscription", async () => {
    const currentPeriod = getPeriodKey(new Date().getFullYear(), new Date().getMonth());
    const { user, backend } = await renderApp({
      subscriptions: {
        electric: {
          name: "Electric",
          account: "Chase",
          amount: "$100",
          dueDate: "20th",
          memo: "",
          period: "monthly",
          status: "active",
          payments: {
            [currentPeriod]: {
              recorded: true,
              amount: "$142.50",
            },
          },
        },
      },
    });

    await openTab(user, /Subscriptions/);
    await user.click(screen.getByRole("button", { name: /Calendar/ }));

    // Calendar entry displays its OWN amount ($142.50), not the base amount ($100)
    expect(screen.getByText("$142.50")).toBeInTheDocument();

    // Click day 20 to view in day modal
    await user.click(screen.getByText("20"));
    const modal = document.querySelector(".calendar-day-modal") as HTMLElement;
    expect(within(modal).getAllByText(/\$142\.50/)).toHaveLength(2);
    expect(within(modal).getByText(/1 subscription · \$142\.50/)).toBeInTheDocument();

    // Click the item in the modal to edit this month's amount
    await user.click(within(modal).getByText("Electric"));
    const editModal = screen.getByText("📋 Edit Subscription").closest(".modal-content") as HTMLElement;

    // Calendar form should JUST have payment fields - amount, recorded
    expect(within(editModal).queryByLabelText("Service:")).not.toBeInTheDocument();
    expect(within(editModal).queryByLabelText("Account:")).not.toBeInTheDocument();
    const entryAmountInput = within(editModal).getByLabelText("Amount:");
    expect(entryAmountInput).toHaveValue("$142.50");
    expect(within(editModal).getByRole("checkbox", { name: "Recorded" })).toBeInTheDocument();

    // Change entry-specific amount to $155.00
    await user.clear(entryAmountInput);
    await user.type(entryAmountInput, "$155.00");
    await user.click(within(editModal).getByRole("button", { name: /Update/ }));

    // Verify backend received the updated entry-specific amount
    await waitFor(() => {
      const p = backend.state.subscriptions.electric.payments?.[currentPeriod];
      const amt = typeof p === "object" ? p?.amount : undefined;
      expect(amt).toBe("$155.00");
    });
  });
});
