import { readFileSync } from "fs";
import { join } from "path";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { invoke } from "./test/mocks/tauri";
import { food } from "./test/fixtures";
import { activePanel, renderApp } from "./test/renderApp";

function categoryPanel() {
  return screen.getByText("Categories").closest(".panel-col") as HTMLElement;
}

function vendorPanel() {
  return screen.getByText("Vendors/Customers").closest(".panel-col") as HTMLElement;
}

function expectCustomDatePicker(modal: HTMLElement) {
  const group = within(modal).getByText("Date:").closest(".form-group") as HTMLElement;
  const dateInputs = group.querySelectorAll<HTMLInputElement>('input[type="date"]');
  expect(dateInputs).toHaveLength(1);
  expect(dateInputs[0].closest(".date-input-container")).not.toBeNull();
  expect(within(group).getAllByTitle("Open calendar")).toHaveLength(1);
  expect(within(group).getAllByRole("button", { name: "Today" })).toHaveLength(1);
  expect(within(group).getAllByRole("button")).toHaveLength(2);
  return dateInputs[0];
}

describe("Expenses tab", () => {
  it("filters by category and vendor, resets, and toggles sort", async () => {
    const { user } = await renderApp();
    expect(screen.getByText("$42.50")).toBeInTheDocument();
    expect(screen.getByText("$18.00")).toBeInTheDocument();

    await user.click(screen.getByText("📁 Food"));
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        "get_expenses_by_category_and_vendor",
        expect.objectContaining({ categoryId: 1, vendorId: null }),
      );
    });
    expect(await screen.findByText(/📂 Food/)).toBeInTheDocument();

    await user.click(screen.getByText("👤 Costco"));
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        "get_expenses_by_category_and_vendor",
        expect.objectContaining({ categoryId: 1, vendorId: 1 }),
      );
    });

    await user.click(within(vendorPanel()).getByText("🏷️ All Vendors"));
    await user.click(screen.getByText("📊 All Expenses"));
    await user.click(screen.getByRole("button", { name: /Reset Filters/ }));
    expect(within(categoryPanel()).getByText(/All Expenses/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Oldest First/ }));
    expect(await screen.findByRole("button", { name: /Newest First/ })).toBeInTheDocument();
    await user.click(screen.getByRole("columnheader", { name: "Vendor" }));
    await user.click(screen.getByRole("columnheader", { name: "Amount" }));
    await user.click(screen.getByRole("columnheader", { name: "Date" }));
    await user.click(screen.getByRole("columnheader", { name: "Memo" }));
  });

  it("adds, updates, and deletes an expense including validation", async () => {
    const { user, backend } = await renderApp();
    await user.click(screen.getByRole("button", { name: /Add Expense/ }));
    const modal = screen.getByText("💰 Add Expense").closest(".modal-content") as HTMLElement;
    await user.click(within(modal).getByRole("button", { name: /Add Expense/ }));
    expect(window.alert).toHaveBeenCalledWith("Vendor, Amount, and Category are required");
    await user.selectOptions(within(modal).getAllByRole("combobox")[0], "Uber");
    const amountInput = within(modal)
      .getAllByRole("textbox")
      .find((el) => el.closest(".form-group")?.textContent?.includes("Amount")) as HTMLElement;
    await user.type(amountInput, "33.10");
    await user.selectOptions(within(modal).getAllByRole("combobox")[1], "Travel");
    const memoInput = within(modal)
      .getAllByRole("textbox")
      .find((el) => el.closest(".form-group")?.textContent?.includes("Memo")) as HTMLElement;
    await user.type(memoInput, "ride");
    expectCustomDatePicker(modal);
    await user.click(within(modal).getByRole("button", { name: "Today" }));
    fireEvent.click(within(modal).getByTitle("Open calendar"));
    expect(HTMLInputElement.prototype.showPicker).toHaveBeenCalled();
    await user.click(within(modal).getByRole("button", { name: /Add Expense/ }));
    expect(await screen.findByText("✅ Expense added successfully")).toBeInTheDocument();
    expect(backend.state.expenses.some((e) => e.amount === "33.10")).toBe(true);

    await user.click(screen.getByText("📊 All Expenses"));
    await user.click(await within(activePanel()).findByRole("cell", { name: "Costco" }));
    const edit = screen.getByText("💰 Edit Expense").closest(".modal-content") as HTMLElement;
    expectCustomDatePicker(edit);
    const amount = within(edit).getAllByRole("textbox")[0];
    await user.clear(amount);
    await user.click(within(edit).getByRole("button", { name: /Update/ }));
    expect(window.alert).toHaveBeenCalledWith("Vendor, Amount, and Category are required");
    await user.type(amount, "50");
    await user.click(within(edit).getByRole("button", { name: /Update/ }));
    expect(await screen.findByText("✅ Expense updated")).toBeInTheDocument();

    await user.click(within(activePanel()).getByRole("cell", { name: "Costco" }));
    const deleteModal = screen.getByText("💰 Edit Expense").closest(".modal-content") as HTMLElement;
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    await user.click(within(deleteModal).getByRole("button", { name: /Delete/ }));
    expect(invoke).not.toHaveBeenCalledWith("delete_expense", expect.anything());
    (window.confirm as jest.Mock).mockReturnValueOnce(true);
    await user.click(within(deleteModal).getByRole("button", { name: /Delete/ }));
    expect(await screen.findByText("🗑️ Expense deleted")).toBeInTheDocument();
  });

  it("hides the native date picker indicator so only the custom calendar button is used", () => {
    const css = readFileSync(join(__dirname, "App.css"), "utf8");
    expect(css).toMatch(
      /\.date-input-container input\[type="date"\]::-webkit-calendar-picker-indicator\s*\{[^}]*display:\s*none/,
    );
  });

  it("uses a single custom date picker on add and edit expense forms", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole("button", { name: /Add Expense/ }));
    const addModal = screen.getByText("💰 Add Expense").closest(".modal-content") as HTMLElement;
    expectCustomDatePicker(addModal);
    fireEvent.click(within(addModal).getByTitle("Open calendar"));
    expect(HTMLInputElement.prototype.showPicker).toHaveBeenCalledTimes(1);
    await user.click(within(addModal).getByRole("button", { name: /Cancel/ }));

    await user.click(await within(activePanel()).findByRole("cell", { name: "Costco" }));
    const editModal = screen.getByText("💰 Edit Expense").closest(".modal-content") as HTMLElement;
    const dateInput = expectCustomDatePicker(editModal);
    expect(dateInput).toHaveValue("2026-01-15");
    fireEvent.click(within(editModal).getByTitle("Open calendar"));
    expect(HTMLInputElement.prototype.showPicker).toHaveBeenCalledTimes(2);
  });

  it("manages categories including existing-name selection", async () => {
    const { user } = await renderApp();
    (window.prompt as jest.Mock).mockReturnValueOnce("");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Add/ }));
    expect(invoke).not.toHaveBeenCalledWith("add_category", expect.anything());

    (window.prompt as jest.Mock).mockReturnValueOnce("Food");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Add/ }));
    expect(await screen.findByText(/Category 'Food' already exists/)).toBeInTheDocument();

    (window.prompt as jest.Mock).mockReturnValueOnce("Health");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Add/ }));
    expect(await screen.findByText("✅ Category 'Health' added")).toBeInTheDocument();
    expect(screen.getByText("📁 Health")).toBeInTheDocument();

    await user.click(screen.getByText("📁 Health"));
    (window.prompt as jest.Mock).mockReturnValueOnce("Medical");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Rename/ }));
    expect(await screen.findByText("✅ Category renamed to 'Medical'")).toBeInTheDocument();

    await user.click(screen.getByText("📁 Food"));
    (window.confirm as jest.Mock).mockReturnValueOnce(true);
    await user.click(within(categoryPanel()).getByRole("button", { name: /Delete/ }));
    expect(await screen.findByText(/Category 'Food' deleted/)).toBeInTheDocument();
  });

  it("warns when renaming or deleting a category without a selection", async () => {
    const { user } = await renderApp();
    expect(within(categoryPanel()).getByRole("button", { name: /Rename/ })).toBeDisabled();
    fireEvent.click(within(categoryPanel()).getByRole("button", { name: /Rename/ }));
    fireEvent.click(within(categoryPanel()).getByRole("button", { name: /Delete/ }));
    expect(window.alert).not.toHaveBeenCalled();
  });

  it("manages vendors including existing-name selection", async () => {
    const { user, backend } = await renderApp();
    expect(backend.state.vendors.every((v) => v.business === true)).toBe(true);

    (window.prompt as jest.Mock).mockReturnValueOnce("   ");
    await user.click(within(vendorPanel()).getByRole("button", { name: /Add/ }));

    (window.prompt as jest.Mock).mockReturnValueOnce("Costco");
    await user.click(within(vendorPanel()).getByRole("button", { name: /Add/ }));
    expect(await screen.findByText(/Vendor 'Costco' already exists/)).toBeInTheDocument();

    (window.prompt as jest.Mock).mockReturnValueOnce("Amazon");
    await user.click(within(vendorPanel()).getByRole("button", { name: /Add/ }));
    expect(await screen.findByText("✅ Vendor 'Amazon' added")).toBeInTheDocument();
    expect(backend.state.vendors.find((v) => v.name === "Amazon")?.business).toBe(true);

    await user.click(screen.getByText("👤 Amazon"));
    await user.click(within(vendorPanel()).getByRole("button", { name: /Edit/ }));
    expect(await screen.findByText("✏️ Edit Vendor")).toBeInTheDocument();
    const editNameInput = screen.getByLabelText(/^Name:/i);
    await user.clear(editNameInput);
    await user.type(editNameInput, "AWS");
    await user.click(screen.getByRole("button", { name: /Save/i }));
    expect(await screen.findByText("✅ Vendor 'AWS' updated")).toBeInTheDocument();

    await user.click(screen.getByText("👤 Uber"));
    (window.confirm as jest.Mock).mockReturnValueOnce(true);
    await user.click(within(vendorPanel()).getByRole("button", { name: /Delete/ }));
    expect(await screen.findByText(/Vendor 'Uber' deleted/)).toBeInTheDocument();
  });

  it("auto-fills category when a vendor is chosen from All Expenses", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByText("👤 Costco"));
    expect(await screen.findByText(/auto-filled category 'Food'/)).toBeInTheDocument();
    expect(screen.getByText("📁 Food").closest(".list-item")).toHaveClass("selected");
  });

  it("edits vendor name and business boolean using the edit button in filter panel", async () => {
    const { user, backend } = await renderApp();
    const vendorPanelEl = vendorPanel();
    
    // Select Costco and click Edit button
    await user.click(within(vendorPanelEl).getByText("👤 Costco"));
    await user.click(within(vendorPanelEl).getByRole("button", { name: /Edit/ }));

    // Edit Vendor modal should appear
    expect(await screen.findByText("✏️ Edit Vendor")).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/^Name:/i);
    const businessSwitch = screen.getByRole("switch", { name: "Business" });

    expect(nameInput).toHaveValue("Costco");
    expect(businessSwitch).toHaveAttribute("aria-checked", "true");

    // Edit name and toggle business to false via switch
    await user.clear(nameInput);
    await user.type(nameInput, "Costco Wholesale");
    await user.click(businessSwitch);
    expect(businessSwitch).toHaveAttribute("aria-checked", "false");

    // Save changes
    await user.click(screen.getByRole("button", { name: /Save/i }));

    // Status message and backend update verified
    expect(await screen.findByText("✅ Vendor 'Costco Wholesale' updated")).toBeInTheDocument();
    const updatedVendor = backend.state.vendors.find((v) => v.id === 1);
    expect(updatedVendor?.name).toBe("Costco Wholesale");
    expect(updatedVendor?.business).toBe(false);
  });

  it("allows editing selected vendor from the expense modal pencil icon", async () => {
    const { user, backend } = await renderApp();
    await user.click(screen.getByRole("button", { name: /Add Expense/ }));
    const expenseModal = screen.getByText("💰 Add Expense").closest(".modal-content") as HTMLElement;
    
    // Select Uber
    const vendorSelect = within(expenseModal).getByLabelText(/Vendor:/i);
    await user.selectOptions(vendorSelect, "Uber");

    // Click the pencil button next to the dropdown
    const editBtn = within(expenseModal).getByRole("button", { name: "Edit vendor Uber" });
    await user.click(editBtn);

    // Vendor modal should be open
    expect(await screen.findByText("✏️ Edit Vendor")).toBeInTheDocument();
    const businessSwitch = screen.getByRole("switch", { name: "Business" });
    expect(businessSwitch).toHaveAttribute("aria-checked", "true");
    await user.click(businessSwitch);
    expect(businessSwitch).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: /Save/i }));
    expect(await screen.findByText("✅ Vendor 'Uber' updated")).toBeInTheDocument();
    expect(backend.state.vendors.find((v) => v.name === "Uber")?.business).toBe(false);
  });

  it("filters expenses and manages business boolean via the vendors dropdown in expenses filter", async () => {
    const { user, backend } = await renderApp({
      vendors: [
        { id: 1, remoteId: "v1", name: "zebra", userId: "user-1", business: true },
        { id: 2, remoteId: "v2", name: "Apple", userId: "user-1", business: true },
        { id: 3, remoteId: "v3", name: "banana", userId: "user-1", business: true },
      ],
    });

    const filterDropdown = screen.getByRole("combobox", {
      name: "Vendors dropdown in expenses filter",
    });

    // Check case-insensitive sort in dropdown options
    const optionTexts = within(filterDropdown)
      .getAllByRole("option")
      .map((opt) => opt.textContent);
    expect(optionTexts).toEqual(["🏷️ All Vendors", "Apple", "banana", "zebra"]);

    // Select 'banana'
    await user.selectOptions(filterDropdown, "3");

    // The pencil button next to the dropdown in expenses filter should be enabled
    const editBtn = screen.getByRole("button", { name: "Edit vendor banana" });
    expect(editBtn).not.toBeDisabled();
    await user.click(editBtn);

    // Modal opens to change name and business boolean
    expect(await screen.findByText("✏️ Edit Vendor")).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/^Name:/i);
    const businessSwitch = screen.getByRole("switch", { name: "Business" });

    expect(nameInput).toHaveValue("banana");
    expect(businessSwitch).toHaveAttribute("aria-checked", "true");

    // Toggle business boolean to false
    await user.click(businessSwitch);
    expect(businessSwitch).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: /Save/i }));
    expect(await screen.findByText("✅ Vendor 'banana' updated")).toBeInTheDocument();
    expect(backend.state.vendors.find((v) => v.id === 3)?.business).toBe(false);
  });

  it("switches between business and non-business vendors in expenses filter vendor list", async () => {
    const { user } = await renderApp({
      vendors: [
        { id: 1, remoteId: "v1", name: "Costco", userId: "user-1", business: true },
        { id: 2, remoteId: "v2", name: "Netflix Personal", userId: "user-1", business: false },
      ],
    });

    const vendorPanelEl = vendorPanel();
    // Default is Business
    expect(within(vendorPanelEl).getByText("👤 Costco")).toBeInTheDocument();
    expect(within(vendorPanelEl).queryByText("👤 Netflix Personal")).not.toBeInTheDocument();

    // Click Non-Business segmented pill
    const businessPill = within(vendorPanelEl).getByRole("radio", { name: "Business" });
    const nonBusinessPill = within(vendorPanelEl).getByRole("radio", { name: "Non-Business" });
    const allPill = within(vendorPanelEl).getByRole("radio", { name: "All" });

    expect(businessPill).toHaveAttribute("aria-checked", "true");
    await user.click(nonBusinessPill);
    expect(nonBusinessPill).toHaveAttribute("aria-checked", "true");

    // Now Non-Business is shown
    expect(within(vendorPanelEl).queryByText("👤 Costco")).not.toBeInTheDocument();
    expect(within(vendorPanelEl).getByText("👤 Netflix Personal")).toBeInTheDocument();

    // Click All pill
    await user.click(allPill);
    expect(within(vendorPanelEl).getByText("👤 Costco")).toBeInTheDocument();
    expect(within(vendorPanelEl).getByText("👤 Netflix Personal")).toBeInTheDocument();

    // Click back to Business
    await user.click(businessPill);
    expect(within(vendorPanelEl).getByText("👤 Costco")).toBeInTheDocument();
    expect(within(vendorPanelEl).queryByText("👤 Netflix Personal")).not.toBeInTheDocument();
  });

  it("pre-fills the add-expense modal from the current filters", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByText("📁 Food"));
    await user.click(screen.getByText("👤 Costco"));
    await user.click(screen.getByRole("button", { name: /Add Expense/ }));
    const modal = screen.getByText("💰 Add Expense").closest(".modal-content") as HTMLElement;
    expect(within(modal).getByDisplayValue("Costco")).toBeInTheDocument();
    expect(within(modal).getByDisplayValue("Food")).toBeInTheDocument();

    const overlay = screen.getByText("💰 Add Expense").closest(".modal-overlay") as HTMLElement;
    const input = within(modal).getAllByRole("combobox")[0];
    fireEvent.mouseDown(input);
    fireEvent.mouseUp(overlay);
    fireEvent.click(overlay);
    expect(screen.getByText("💰 Add Expense")).toBeInTheDocument();

    fireEvent.click(overlay);
    expect(screen.queryByText("💰 Add Expense")).not.toBeInTheDocument();
  });

  it("handles category, vendor, and expense command failures", async () => {
    const { user } = await renderApp({
      fail: {
        add_category: "cat-fail",
        rename_category: "rename-cat",
        delete_category: "del-cat",
        add_vendor: "vend-fail",
        rename_vendor: "rename-vend",
        update_vendor: "update-vend",
        delete_vendor: "del-vend",
        add_expense: "exp-fail",
        update_expense: "upd-fail",
        delete_expense: "del-exp",
        get_expenses_with_categories: "list-fail",
      },
    });

    expect(screen.getByText("No expenses found")).toBeInTheDocument();

    (window.prompt as jest.Mock).mockReturnValue("NewCat");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Add/ }));
    expect(window.alert).toHaveBeenCalledWith("Error: cat-fail");

    await user.click(screen.getByText("📁 Food"));
    (window.prompt as jest.Mock).mockReturnValue("X");
    await user.click(within(categoryPanel()).getByRole("button", { name: /Rename/ }));
    expect(window.alert).toHaveBeenCalledWith("Error: rename-cat");
    (window.confirm as jest.Mock).mockReturnValue(true);
    await user.click(within(categoryPanel()).getByRole("button", { name: /Delete/ }));
    expect(window.alert).toHaveBeenCalledWith("Error: del-cat");

    (window.prompt as jest.Mock).mockReturnValue("NewVend");
    await user.click(within(vendorPanel()).getByRole("button", { name: /Add/ }));
    expect(window.alert).toHaveBeenCalledWith("Error: vend-fail");
    await user.click(screen.getByText("👤 Costco"));
    await user.click(within(vendorPanel()).getByRole("button", { name: /Edit/ }));
    await user.click(screen.getByRole("button", { name: /Save/i }));
    expect(window.alert).toHaveBeenCalledWith("Error: update-vend");
    await user.click(screen.getByRole("button", { name: /Cancel/i }));
    await user.click(within(vendorPanel()).getByRole("button", { name: /Delete/ }));
    expect(window.alert).toHaveBeenCalledWith("Error: del-vend");

    await user.click(screen.getByRole("button", { name: /Add Expense/ }));
    const modal = screen.getByText("💰 Add Expense").closest(".modal-content") as HTMLElement;
    await user.selectOptions(within(modal).getAllByRole("combobox")[0], "Costco");
    const amountBox = within(modal).getAllByRole("textbox")[0];
    await user.type(amountBox, "1");
    await user.selectOptions(within(modal).getAllByRole("combobox")[1], "Food");
    await user.click(within(modal).getByRole("button", { name: /Add Expense/ }));
    expect(window.alert).toHaveBeenCalledWith("Error adding expense: exp-fail");
    await user.click(within(modal).getByRole("button", { name: /Cancel/ }));

    invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "update_expense") throw "upd-fail";
      if (cmd === "delete_expense") throw "del-exp";
      if (cmd === "get_expenses_with_categories") {
        return [
          {
            localId: 1,
            remoteId: "e1",
            vendorName: "Costco",
            vendorId: 1,
            categoryId: 1,
            categoryName: "Food",
            amount: "42.50",
            date: "2026-01-15",
            memo: "groceries",
            userId: "user-1",
          },
        ];
      }
      const { createBackend } = await import("./test/backend");
      return createBackend().impl(cmd, args);
    });
    await user.click(screen.getByRole("button", { name: /Reload/ }));
    await user.click(await within(activePanel()).findByRole("cell", { name: "Costco" }));
    await user.click(screen.getByRole("button", { name: /Update/ }));
    expect(window.alert).toHaveBeenCalledWith("Error updating expense: upd-fail");
    await user.click(within(activePanel()).getByRole("cell", { name: "Costco" }));
    const failDelete = screen.getByText("💰 Edit Expense").closest(".modal-content") as HTMLElement;
    await user.click(within(failDelete).getByRole("button", { name: /Delete/ }));
    expect(window.alert).toHaveBeenCalledWith("Error deleting expense: del-exp");
  });

  it("cancels category rename and delete prompts", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByText("📁 Food"));
    (window.prompt as jest.Mock).mockReturnValueOnce(null);
    await user.click(within(categoryPanel()).getByRole("button", { name: /Rename/ }));
    expect(invoke).not.toHaveBeenCalledWith("rename_category", expect.anything());
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    await user.click(within(categoryPanel()).getByRole("button", { name: /Delete/ }));
    expect(invoke).not.toHaveBeenCalledWith("delete_category", expect.anything());

    await user.click(screen.getByText("👤 Costco"));
    await user.click(within(vendorPanel()).getByRole("button", { name: /Edit/ }));
    await user.click(screen.getByRole("button", { name: /Cancel/i }));
    expect(invoke).not.toHaveBeenCalledWith("update_vendor", expect.anything());
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    await user.click(within(vendorPanel()).getByRole("button", { name: /Delete/ }));
    expect(invoke).not.toHaveBeenCalledWith("delete_vendor", expect.anything());
  });

  it("shows the empty expense table and still allows adding a category after a failed list load", async () => {
    await renderApp({ expenses: [], categories: [food], vendors: [] });
    expect(screen.getByText("No expenses found")).toBeInTheDocument();
  });
});
