import { useState, useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  useTable,
  ColumnDef,
  flexRender,
  stockFeatures,
  StockFeatures,
} from "@tanstack/react-table";
import "./App.css";
import type {
  Category,
  Vendor,
  VendorBusinessFilter,
  Expense,
  PasswordRecord,
  SubscriptionPeriod,
  SubscriptionRecord,
} from "./types";
import SwimTab from "./swim/SwimTab";
import {
  MONTHS,
  CALENDAR_DAY_PREVIEW_COUNT,
  formatPeriod,
  periodUsesDueMonth,
  parseDueMonthName,
  getOrdinalDay,
  createPassword,
  filterAndSortPasswords,
  rankAccountSuggestions,
  filterAndSortSubscriptions,
  getSubsForDay as findSubsForDay,
  getPeriodKey,
  isSubscriptionRecordedForPeriod,
  getSubscriptionAmountForPeriod,
  sortExpenses as sortExpenseRows,
  mostUsedCategoryForVendor,
  clampPaneWidth,
  sortVendorsCaseInsensitive,
  filterVendorsByBusiness,
} from "./lib/appLogic";
import {
  PW_COLUMN_DEFAULTS,
  PW_COLUMN_KEYS,
  PW_COLUMN_MAX,
  PW_COLUMN_MIN,
  PW_COLUMN_STORAGE_KEY,
  useColumnWidths,
} from "./lib/columnWidths";

function StatusSwitch({
  checked,
  onToggle,
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className={`status-switch ${checked ? "on" : "off"}`}
      onClick={onToggle}
    >
      <span className="status-switch-track" aria-hidden="true">
        <span className="status-switch-thumb" />
      </span>
      <span className="status-switch-text" aria-hidden="true">
        {checked ? "Active" : "Inactive"}
      </span>
    </button>
  );
}

function BooleanSwitch({
  checked,
  onToggle,
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className={`status-switch ${checked ? "on" : "off"}`}
      onClick={onToggle}
    >
      <span className="status-switch-track" aria-hidden="true">
        <span className="status-switch-thumb" />
      </span>
    </button>
  );
}

function PwColumnSash({
  label,
  active,
  onMouseDown,
}: {
  label: string;
  active: boolean;
  onMouseDown: (event: ReactMouseEvent) => void;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      className={`col-resizer ${active ? "is-resizing" : ""}`}
      onMouseDown={onMouseDown}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

function App() {
  // --- Global App State ---
  const [activeTab, setActiveTab] = useState<"passwords" | "subscriptions" | "expenses" | "swim">("expenses");
  const [uids, setUids] = useState<string[]>([]);
  const [userUid, setUserUid] = useState<string>("");
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>("Ready");

  // --- Modals State ---
  const [isPwModalOpen, setIsPwModalOpen] = useState<boolean>(false);
  const [pwModalMode, setPwModalMode] = useState<"add" | "edit">("add");

  const [isSubModalOpen, setIsSubModalOpen] = useState<boolean>(false);
  const [subModalMode, setSubModalMode] = useState<"add" | "edit">("add");

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState<boolean>(false);
  const [expenseModalMode, setExpenseModalMode] = useState<"add" | "edit">("add");

  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorEditName, setVendorEditName] = useState<string>("");
  const [vendorEditBusiness, setVendorEditBusiness] = useState<boolean>(true);

  // --- Passwords State ---
  const [passwordsMap, setPasswordsMap] = useState<Record<string, PasswordRecord>>({});
  const [passwordsOwnerUid, setPasswordsOwnerUid] = useState<string>("");
  const passwordLoadRequestRef = useRef(0);
  const [pwSearch, setPwSearch] = useState<string>("");
  const [selectedPwId, setSelectedPwId] = useState<string | null>(null);
  const [pwVendor, setPwVendor] = useState<string>("");
  const [pwAccount, setPwAccount] = useState<string>("");
  const [pwAccountSuggestionsOpen, setPwAccountSuggestionsOpen] = useState(false);
  const [pwAccountSuggestionIndex, setPwAccountSuggestionIndex] = useState(-1);
  const [pwPassword, setPwPassword] = useState<string>("");
  const [pwMemo, setPwMemo] = useState<string>("");
  const [pwLength, setPwLength] = useState<12 | 14>(12);
  const [pwOriginal, setPwOriginal] = useState<string>("");
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [copiedPwId, setCopiedPwId] = useState<string | null>(null);
  const [pwSortAscending, setPwSortAscending] = useState<boolean>(true);

  const matchingPasswordAccounts = useMemo(() => {
    if (!userUid || passwordsOwnerUid !== userUid) return [];
    const accountNames = Object.values(passwordsMap).map(({ account }) => account);
    return rankAccountSuggestions(accountNames, pwAccount, 6);
  }, [passwordsMap, passwordsOwnerUid, pwAccount, userUid]);

  // --- Subscriptions State ---
  const [subscriptionsMap, setSubscriptionsMap] = useState<Record<string, SubscriptionRecord>>({});
  const [subSearch, setSubSearch] = useState<string>("");
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [subName, setSubName] = useState<string>("");
  const [subAccount, setSubAccount] = useState<string>("");
  const [subAmount, setSubAmount] = useState<string>("");
  const [subDueDate, setSubDueDate] = useState<string>("");
  const [subMemo, setSubMemo] = useState<string>("");
  const [subPeriod, setSubPeriod] = useState<SubscriptionPeriod>("monthly");
  const [subDueMonth, setSubDueMonth] = useState<string>("January");
  const [subSortAscending, setSubSortAscending] = useState<boolean>(true);
  const [subViewMode, setSubViewMode] = useState<"list" | "calendar">("list");
  const [calMonth, setCalMonth] = useState<number>(new Date().getMonth());
  const [calYear, setCalYear] = useState<number>(new Date().getFullYear());
  const [subStatus, setSubStatus] = useState<"active" | "inactive">("active");
  const [subRecorded, setSubRecorded] = useState<boolean>(false);
  const [subEntryAmount, setSubEntryAmount] = useState<string>("");
  const [subStatusFilter, setSubStatusFilter] = useState<"active" | "inactive" | "all">("active");
  const [expandedCalDay, setExpandedCalDay] = useState<number | null>(null);
  const [calAccountFilter, setCalAccountFilter] = useState<string>("all");

  // --- Expenses State ---
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null); // null means "All Expenses"
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null); // null means "All Vendors"
  const [vendorBusinessFilter, setVendorBusinessFilter] = useState<VendorBusinessFilter>("business");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  
  // Expenses Form State
  const [expVendor, setExpVendor] = useState<string>("");
  const [expAmount, setExpAmount] = useState<string>("");
  const [expDate, setExpDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [expCategory, setExpCategory] = useState<string>("");
  const [expMemo, setExpMemo] = useState<string>("");
  const [sortAscending, setSortAscending] = useState<boolean>(true);

  // Refs for tracking lists of all items for suggestions
  const [allVendors, setAllVendors] = useState<Vendor[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);

  // --- Resizable Panes State for Expenses Tab ---
  const [col1Width, setCol1Width] = useState<number>(240);
  const [col2Width, setCol2Width] = useState<number>(240);
  const [isResizing1, setIsResizing1] = useState<boolean>(false);
  const [isResizing2, setIsResizing2] = useState<boolean>(false);

  const startResize1 = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing1(true);
  };

  const startResize2 = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing2(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isResizing1) {
        const container = document.querySelector(".paned-container");
        if (container) {
          const rect = container.getBoundingClientRect();
          const newWidth = clampPaneWidth(e.clientX - rect.left);
          setCol1Width(newWidth);
        }
      } else if (isResizing2) {
        const container = document.querySelector(".paned-container");
        if (container) {
          const rect = container.getBoundingClientRect();
          const newWidth = clampPaneWidth(e.clientX - rect.left - col1Width);
          setCol2Width(newWidth);
        }
      }
    };

    const handleMouseUp = () => {
      setIsResizing1(false);
      setIsResizing2(false);
    };

    if (isResizing1 || isResizing2) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing1, isResizing2, col1Width]);

  // Guard to prevent recursive select loops
  const isUpdatingSelection = useRef<boolean>(false);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const overlayMouseDownTargetRef = useRef<EventTarget | null>(null);

  const handleOverlayMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    overlayMouseDownTargetRef.current = e.target;
  };

  const handleOverlayClick = (
    e: ReactMouseEvent<HTMLDivElement>,
    closeFn: () => void
  ) => {
    if (e.target === e.currentTarget) {
      if (
        overlayMouseDownTargetRef.current &&
        overlayMouseDownTargetRef.current !== e.currentTarget
      ) {
        overlayMouseDownTargetRef.current = null;
        return;
      }
      overlayMouseDownTargetRef.current = null;
      closeFn();
    }
  };

  // --- Initialization ---
  useEffect(() => {
    async function init() {
      try {
        const available = await invoke<boolean>("is_firebase_available");
        setIsOnline(available);

        let defaultUid = await invoke<string>("get_default_uid");
        setUserUid(defaultUid);

        if (available) {
          const fetchedUids = await invoke<string[]>("get_users");
          setUids(fetchedUids);
          if (fetchedUids.length > 0 && !fetchedUids.includes(defaultUid)) {
            setUserUid(fetchedUids[0]);
          }
        } else {
          setUids([defaultUid]);
        }
      } catch (err: any) {
        setStatusMsg(`❌ Initialization Error: ${err}`);
      }
    }
    init();
  }, []);

  // --- Trigger load when userUid changes ---
  useEffect(() => {
    if (!userUid) return;
    setStatusMsg(`Loaded user: ${userUid}`);
    loadAllData();
  }, [userUid]);

  const loadAllData = async () => {
    if (!userUid) return;
    try {
      if (isOnline) {
        // Load passwords & subscriptions
        loadPasswords();
        loadSubscriptions();
        // Sync expenses
        await handleCloudSync();
      } else {
        setStatusMsg("Offline Mode - SQLite only");
      }
      // Load expenses from local SQLite
      refreshExpenseData();
    } catch (err: any) {
      setStatusMsg(`❌ Error loading data: ${err}`);
    }
  };

  // ── Sync Helper ─────────────────────────────────────────────────────────
  const handleCloudSync = async () => {
    if (!isOnline || !userUid) return;
    setStatusMsg("Syncing with cloud...");
    try {
      const res = await invoke<string>("sync_all", { uid: userUid });
      setStatusMsg(res);
      refreshExpenseData();
    } catch (err: any) {
      setStatusMsg(`❌ Sync failed: ${err}`);
    }
  };

  // ── Password Handlers ──────────────────────────────────────────────────
  const loadPasswords = async () => {
    const requestId = ++passwordLoadRequestRef.current;
    const requestedUid = userUid;
    setPasswordsOwnerUid("");
    try {
      const data = await invoke<Record<string, PasswordRecord>>("load_passwords", { uid: requestedUid });
      if (requestId !== passwordLoadRequestRef.current) return;
      setPasswordsMap(data || {});
      setPasswordsOwnerUid(requestedUid);
    } catch (err: any) {
      if (requestId !== passwordLoadRequestRef.current) return;
      setPasswordsMap({});
      setPasswordsOwnerUid(requestedUid);
    }
  };

  const handlePasswordSelect = (id: string, record: PasswordRecord) => {
    setSelectedPwId(id);
    setPwVendor(record.vendor);
    setPwAccount(record.account);
    setPwPassword(record.pw);
    setPwOriginal(record.pw);
    setPwMemo(record.memo || "");
    setPwAccountSuggestionsOpen(false);
    setPwAccountSuggestionIndex(-1);
    setPwModalMode("edit");
    setIsPwModalOpen(true);
  };

  const openAddPwModal = () => {
    setSelectedPwId(null);
    setPwVendor("");
    setPwAccount("");
    setPwPassword("");
    setPwOriginal("");
    setPwMemo("");
    setPwAccountSuggestionsOpen(false);
    setPwAccountSuggestionIndex(-1);
    setPwModalMode("add");
    setIsPwModalOpen(true);
  };

  const closePwModal = () => {
    setIsPwModalOpen(false);
    setSelectedPwId(null);
    setPwAccountSuggestionsOpen(false);
    setPwAccountSuggestionIndex(-1);
  };

  const generatePassword = () => {
    setPwPassword(createPassword(pwLength));
    setStatusMsg(`Generated ${pwLength}-character strong password.`);
  };

  const copyTextToClipboard = async (password: string) => {
    if (!password) return false;
    try {
      await navigator.clipboard.writeText(password);
      setStatusMsg("✅ Password copied to clipboard!");
      return true;
    } catch (err) {
      setStatusMsg("❌ Failed to copy to clipboard.");
      return false;
    }
  };

  const copyPasswordToClipboard = async () => {
    const ok = await copyTextToClipboard(pwPassword);
    if (!ok) return;
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleCopyListPassword = async (
    event: React.MouseEvent,
    id: string,
    password: string,
  ) => {
    event.stopPropagation();
    const ok = await copyTextToClipboard(password);
    if (!ok) return;
    setCopiedPwId(id);
    setTimeout(() => setCopiedPwId((current) => (current === id ? null : current)), 2000);
  };

  const handleAddPassword = async () => {
    if (!pwVendor && !pwAccount && !pwPassword && !pwMemo) {
      alert("Fill in at least one field.");
      return;
    }
    try {
      await invoke("add_password", {
        uid: userUid,
        vendor: pwVendor,
        account: pwAccount,
        pw: pwPassword,
        memo: pwMemo,
      });
      setStatusMsg("✅ Password added");
      closePwModal();
      loadPasswords();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  const handleUpdatePassword = async () => {
    if (!selectedPwId) return;
    try {
      await invoke("update_password", {
        uid: userUid,
        id: selectedPwId,
        vendor: pwVendor,
        account: pwAccount,
        pw: pwPassword,
        memo: pwMemo,
      });
      setStatusMsg("✅ Password updated");
      closePwModal();
      loadPasswords();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  const handleDeletePassword = async () => {
    if (!selectedPwId) return;
    if (!window.confirm("Delete this password record?")) return;
    try {
      await invoke("delete_password", { uid: userUid, id: selectedPwId });
      setStatusMsg("🗑️ Password deleted");
      closePwModal();
      loadPasswords();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  // ── Subscription Handlers ──────────────────────────────────────────────
  const loadSubscriptions = async () => {
    try {
      const data = await invoke<Record<string, SubscriptionRecord>>("load_subscriptions", { uid: userUid });
      setSubscriptionsMap(data || {});
    } catch (err: any) {
      setSubscriptionsMap({});
    }
  };

  const handleSubscriptionSelect = (id: string, record: SubscriptionRecord) => {
    setSelectedSubId(id);
    setSubName(record.name);
    setSubAccount(record.account);
    setSubAmount(record.amount);
    setSubMemo(record.memo);
    setSubStatus(record.status || "active");
    const currentPeriod = getPeriodKey(calYear, calMonth);
    setSubRecorded(isSubscriptionRecordedForPeriod(record, currentPeriod));
    setSubEntryAmount(getSubscriptionAmountForPeriod(record, currentPeriod));

    const period = record.period || "monthly";
    setSubPeriod(period);

    if (periodUsesDueMonth(period)) {
      setSubDueMonth(parseDueMonthName(record.dueDate) || "January");
      const match = record.dueDate.match(/\d+/);
      setSubDueDate(match ? getOrdinalDay(parseInt(match[0], 10)) : "1st");
    } else {
      setSubDueMonth("January");
      setSubDueDate(record.dueDate);
    }

    setSubModalMode("edit");
    setIsSubModalOpen(true);
  };

  const openAddSubModal = () => {
    setSelectedSubId(null);
    setSubName("");
    setSubAccount("");
    setSubAmount("");
    setSubPeriod("monthly");
    setSubDueMonth("January");
    setSubDueDate("1st");
    setSubMemo("");
    setSubStatus("active");
    setSubRecorded(false);
    setSubEntryAmount("");
    setSubModalMode("add");
    setIsSubModalOpen(true);
  };

  const closeSubModal = () => {
    setIsSubModalOpen(false);
    setSelectedSubId(null);
  };

  const handleAddSubscription = async () => {
    if (!subName) {
      alert("Service Name is required.");
      return;
    }
    const dueDateToStore = periodUsesDueMonth(subPeriod)
      ? `${subDueMonth} ${subDueDate}`
      : subDueDate;

    try {
      await invoke("add_subscription", {
        uid: userUid,
        name: subName,
        account: subAccount,
        amount: subAmount,
        dueDate: dueDateToStore,
        memo: subMemo,
        period: subPeriod,
        status: subStatus,
        recorded: subRecorded,
      });
      setStatusMsg(`✅ Subscription '${subName}' added`);
      closeSubModal();
      loadSubscriptions();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  const handleUpdateSubscription = async () => {
    if (!selectedSubId) return;
    if (!subName) {
      alert("Service Name is required.");
      return;
    }
    const dueDateToStore = periodUsesDueMonth(subPeriod)
      ? `${subDueMonth} ${subDueDate}`
      : subDueDate;

    const existingPayments = selectedSubId ? (subscriptionsMap[selectedSubId]?.payments || {}) : {};
    const currentPeriod = getPeriodKey(calYear, calMonth);
    const existingEntry = existingPayments[currentPeriod];
    const existingPaidAt = typeof existingEntry === "object" ? existingEntry?.paidAt : undefined;
    const entrySpecificAmount = subEntryAmount.trim() || subAmount;
    const updatedPayments = {
      ...existingPayments,
      [currentPeriod]: {
        recorded: subRecorded,
        amount: entrySpecificAmount,
        paidAt: subRecorded ? (existingPaidAt || new Date().toISOString()) : undefined,
      },
    };

    try {
      await invoke("update_subscription", {
        uid: userUid,
        id: selectedSubId,
        name: subName,
        account: subAccount,
        amount: subAmount,
        dueDate: dueDateToStore,
        memo: subMemo,
        period: subPeriod,
        status: subStatus,
        recorded: subRecorded,
        payments: updatedPayments,
      });
      setStatusMsg(`✅ Subscription '${subName}' updated`);
      closeSubModal();
      loadSubscriptions();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  const toggleSubscriptionRecorded = async (
    id: string,
    record: SubscriptionRecord,
    recorded: boolean,
    targetPeriodKey?: string,
    targetAmount?: string,
  ) => {
    const previous = subscriptionsMap[id] ?? record;
    const period = targetPeriodKey ?? getPeriodKey(calYear, calMonth);
    const existingPayments = previous.payments || {};
    const existingEntry = existingPayments[period];
    const existingAmount = typeof existingEntry === "object" && existingEntry?.amount
      ? existingEntry.amount
      : previous.amount;
    const effectiveAmount = targetAmount ?? existingAmount;
    const updatedPayments = {
      ...existingPayments,
      [period]: {
        recorded,
        amount: effectiveAmount,
        paidAt: recorded ? new Date().toISOString() : undefined,
      },
    };

    setSubscriptionsMap((current) => ({
      ...current,
      [id]: {
        ...previous,
        recorded,
        payments: updatedPayments,
      },
    }));

    try {
      await invoke("update_subscription", {
        uid: userUid,
        id,
        name: previous.name,
        account: previous.account,
        amount: previous.amount,
        dueDate: previous.dueDate,
        memo: previous.memo,
        period: previous.period || "monthly",
        status: previous.status || "active",
        recorded,
        payments: updatedPayments,
      });
      setStatusMsg(
        recorded
          ? `✅ ${previous.name} recorded for ${period}`
          : `${previous.name} marked not recorded for ${period}`,
      );
    } catch (err: any) {
      setSubscriptionsMap((current) => ({ ...current, [id]: previous }));
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  const handleDeleteSubscription = async () => {
    if (!selectedSubId) return;
    if (!window.confirm(`Are you sure you want to delete '${subName}'?`)) return;
    try {
      await invoke("delete_subscription", { uid: userUid, id: selectedSubId });
      setStatusMsg(`🗑️ Subscription '${subName}' deleted`);
      closeSubModal();
      loadSubscriptions();
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err}`);
    }
  };

  // ── Expense Local DB & Sync Handlers ──────────────────────────────────
  const refreshExpenseData = async () => {
    if (!userUid) return;
    try {
      const cats = await invoke<Category[]>("get_categories", { uid: userUid });
      setCategories(cats);
      setAllCategories(cats);

      const vends = await invoke<Vendor[]>("get_vendors", { uid: userUid });
      setAllVendors(vends);

      if (selectedCategory) {
        // Load vendors for this category
        const catVendors = await invoke<Vendor[]>("get_vendors_by_category", {
          uid: userUid,
          categoryId: selectedCategory.id,
        });
        setVendors(catVendors);
        loadFilteredExpenses(selectedCategory.id, selectedVendor?.id || null);
      } else {
        setVendors(vends);
        loadAllExpenses();
      }
    } catch (err: any) {
      setStatusMsg(`Error refreshing expenses: ${err}`);
    }
  };

  const loadAllExpenses = async () => {
    try {
      const rows = await invoke<Expense[]>("get_expenses_with_categories", {
        uid: userUid,
        ascending: sortAscending,
      });
      setExpenses(rows);
    } catch (err: any) {
      setExpenses([]);
    }
  };

  const loadFilteredExpenses = async (catId: number, vendId: number | null) => {
    try {
      const rows = await invoke<Expense[]>("get_expenses_by_category_and_vendor", {
        uid: userUid,
        categoryId: catId,
        vendorId: vendId,
        ascending: sortAscending,
      });
      setExpenses(rows);
    } catch (err: any) {
      setExpenses([]);
    }
  };

  // Selection callbacks
  const handleCategorySelect = async (cat: Category | null) => {
    if (isUpdatingSelection.current) return;
    setSelectedCategory(cat);
    setSelectedVendor(null); // Reset vendor selection when category changes

    if (cat === null) {
      // "All Expenses"
      setVendors(allVendors);
      const rows = await invoke<Expense[]>("get_expenses_with_categories", {
        uid: userUid,
        ascending: sortAscending,
      });
      setExpenses(rows);
    } else {
      // Specific Category
      setExpCategory(cat.name);
      const catVendors = await invoke<Vendor[]>("get_vendors_by_category", {
        uid: userUid,
        categoryId: cat.id,
      });
      setVendors(catVendors);
      
      const rows = await invoke<Expense[]>("get_expenses_by_category_and_vendor", {
        uid: userUid,
        categoryId: cat.id,
        vendorId: null,
        ascending: sortAscending,
      });
      setExpenses(rows);
    }
  };

  const handleVendorSelect = async (vend: Vendor | null) => {
    if (isUpdatingSelection.current) return;
    setSelectedVendor(vend);

    if (selectedCategory) {
      if (vend === null) {
        loadFilteredExpenses(selectedCategory.id, null);
      } else {
        loadFilteredExpenses(selectedCategory.id, vend.id);
        setExpVendor(vend.name);
        setExpCategory(selectedCategory.name);
      }
    } else {
      // All Expenses selection with specific vendor
      if (vend === null) {
        loadAllExpenses();
      } else {
        setExpVendor(vend.name);
        // Find most used category for this vendor
        autoFillCategoryForVendor(vend.name);
      }
    }
  };

  const autoFillCategoryForVendor = async (vName: string) => {
    const vend = allVendors.find(v => v.name.toLowerCase() === vName.toLowerCase());
    if (!vend) return;

    try {
      const mostUsedCat = mostUsedCategoryForVendor(expenses, vName);

      if (mostUsedCat) {
        setExpCategory(mostUsedCat);
        setStatusMsg(`Vendor '${vName}' auto-filled category '${mostUsedCat}'`);
        
        // Update listbox category select to match
        const matchingCat = allCategories.find(c => c.name === mostUsedCat);
        if (matchingCat) {
          setSelectedCategory(matchingCat);
          const catVendors = await invoke<Vendor[]>("get_vendors_by_category", {
            uid: userUid,
            categoryId: matchingCat.id,
          });
          setVendors(catVendors);
          const matchingVend = catVendors.find(v => v.name.toLowerCase() === vName.toLowerCase());
          setSelectedVendor(matchingVend || null);
        }
      }
    } catch (err) {}
  };

  const handleExpenseSelect = async (exp: Expense) => {
    isUpdatingSelection.current = true;
    try {
      setSelectedExpense(exp);
      setExpVendor(exp.vendorName || "");
      setExpAmount(exp.amount || "");
      setExpDate(exp.date || "");
      setExpMemo(exp.memo || "");
      setExpCategory(exp.categoryName || "");

      // Auto-select Category in Column 1
      const matchingCat = allCategories.find(c => c.id === exp.categoryId);
      if (matchingCat) {
        setSelectedCategory(matchingCat);
        
        // Auto-select Vendor in Column 2
        const catVendors = await invoke<Vendor[]>("get_vendors_by_category", {
          uid: userUid,
          categoryId: matchingCat.id,
        });
        setVendors(catVendors);
        
        const matchingVend = catVendors.find(v => v.id === exp.vendorId);
        setSelectedVendor(matchingVend || null);
      }

      setExpenseModalMode("edit");
      setIsExpenseModalOpen(true);
    } finally {
      isUpdatingSelection.current = false;
    }
  };

  const openAddExpenseModal = () => {
    setSelectedExpense(null);
    setExpVendor(selectedVendor?.name || "");
    setExpAmount("");
    setExpDate(new Date().toISOString().split("T")[0]);
    setExpMemo("");
    setExpCategory(selectedCategory?.name || "");
    setExpenseModalMode("add");
    setIsExpenseModalOpen(true);
  };

  const closeExpenseModal = () => {
    setIsExpenseModalOpen(false);
    setSelectedExpense(null);
  };

  const clearExpenseAllFilters = () => {
    setSelectedCategory(null);
    setSelectedVendor(null);
    setSelectedExpense(null);
    setVendorBusinessFilter("business");
    refreshExpenseData();
  };

  const handleVendorBusinessFilterChange = (nextFilter: VendorBusinessFilter) => {
    setVendorBusinessFilter(nextFilter);
    if (selectedVendor) {
      if (nextFilter === "business" && !selectedVendor.business) {
        handleVendorSelect(null);
      } else if (nextFilter === "personal" && selectedVendor.business) {
        handleVendorSelect(null);
      }
    }
  };

  // Column Actions
  const handleAddCategory = async () => {
    const name = prompt("Enter new category name:");
    if (!name || !name.trim()) return;
    const catName = name.trim();
    
    // Check if it already exists (case-insensitive, trimmed)
    const existing = allCategories.find(c => c.name.trim().toLowerCase() === catName.toLowerCase());
    if (existing) {
      setStatusMsg(`ℹ️ Category '${existing.name}' already exists; selecting it.`);
      
      setSelectedCategory(existing);
      setSelectedVendor(null);

      // Re-fetch everything to ensure state is clean and the existing category is shown and selected
      const cats = await invoke<Category[]>("get_categories", { uid: userUid });
      setCategories(cats);
      setAllCategories(cats);

      const vends = await invoke<Vendor[]>("get_vendors", { uid: userUid });
      setAllVendors(vends);
      
      // Load vendors for this category
      const catVendors = await invoke<Vendor[]>("get_vendors_by_category", {
        uid: userUid,
        categoryId: existing.id,
      });
      setVendors(catVendors);

      setExpCategory(existing.name);
      loadFilteredExpenses(existing.id, null);
      return;
    }

    try {
      const newId = await invoke<number>("add_category", { uid: userUid, name: catName });
      setStatusMsg(`✅ Category '${catName}' added`);

      const newCategory: Category = {
        id: newId,
        remoteId: null,
        name: catName,
        userId: userUid,
      };

      setSelectedCategory(newCategory);
      setSelectedVendor(null);

      // Re-fetch everything
      const cats = await invoke<Category[]>("get_categories", { uid: userUid });
      setCategories(cats);
      setAllCategories(cats);

      const vends = await invoke<Vendor[]>("get_vendors", { uid: userUid });
      setAllVendors(vends);
      setVendors([]); // A brand new category has no vendors associated with its expenses yet

      setExpenses([]); // Since new category has no expenses
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  const handleRenameCategory = async () => {
    if (!selectedCategory) {
      alert("Please select a category to rename");
      return;
    }
    const name = prompt(`Rename category '${selectedCategory.name}' to:`, selectedCategory.name);
    if (!name || !name.trim()) return;
    const newName = name.trim();
    try {
      await invoke("rename_category", {
        uid: userUid,
        catId: selectedCategory.id,
        remoteId: selectedCategory.remoteId,
        name: newName,
      });
      setStatusMsg(`✅ Category renamed to '${newName}'`);
      setSelectedCategory(null);
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  const handleDeleteCategory = async () => {
    if (!selectedCategory) {
      alert("Please select a category to delete");
      return;
    }
    if (!window.confirm(`Delete category '${selectedCategory.name}'? Related expenses will be uncategorized.`)) return;
    try {
      await invoke("delete_category", {
        uid: userUid,
        catId: selectedCategory.id,
        remoteId: selectedCategory.remoteId,
      });
      setStatusMsg(`🗑️ Category '${selectedCategory.name}' deleted`);
      setSelectedCategory(null);
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  const handleAddVendor = async () => {
    const name = prompt("Enter new vendor name:");
    if (!name || !name.trim()) return;
    const vName = name.trim();

    // Check if it already exists (case-insensitive, trimmed)
    const existing = allVendors.find(v => v.name.trim().toLowerCase() === vName.toLowerCase());
    if (existing) {
      setStatusMsg(`ℹ️ Vendor '${existing.name}' already exists; selecting it.`);
      
      // Clear category selection so we see all vendors and the existing vendor is shown
      setSelectedCategory(null);
      setSelectedVendor(existing);

      // Re-fetch everything to ensure state is clean and the existing vendor is shown in the full list
      const cats = await invoke<Category[]>("get_categories", { uid: userUid });
      setCategories(cats);
      setAllCategories(cats);

      const vends = await invoke<Vendor[]>("get_vendors", { uid: userUid });
      setAllVendors(vends);
      setVendors(vends); // Ensure the full list of vendors is displayed so they can see "existing"!

      setExpVendor(existing.name);
      loadAllExpenses();
      return;
    }

    const isBiz = vendorBusinessFilter !== "personal";
    try {
      const newId = await invoke<number>("add_vendor", { uid: userUid, name: vName, business: isBiz });
      setStatusMsg(`✅ Vendor '${vName}' added`);
      
      const newVendor: Vendor = {
        id: newId,
        remoteId: null,
        name: vName,
        userId: userUid,
        business: isBiz,
      };

      // Clear category selection so we see all vendors and the new vendor is shown
      setSelectedCategory(null);
      setSelectedVendor(newVendor);

      // Re-fetch everything
      const cats = await invoke<Category[]>("get_categories", { uid: userUid });
      setCategories(cats);
      setAllCategories(cats);

      const vends = await invoke<Vendor[]>("get_vendors", { uid: userUid });
      setAllVendors(vends);
      setVendors(vends); // Show all vendors including the new one
      
      setExpenses([]); // Since new vendor has no expenses
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  const openVendorModal = (vend: Vendor) => {
    setEditingVendor(vend);
    setVendorEditName(vend.name);
    setVendorEditBusiness(vend.business ?? true);
    setIsVendorModalOpen(true);
  };

  const closeVendorModal = () => {
    setIsVendorModalOpen(false);
    setEditingVendor(null);
  };

  const handleSaveVendor = async () => {
    if (!editingVendor) return;
    const trimmed = vendorEditName.trim();
    if (!trimmed) {
      alert("Vendor name is required");
      return;
    }

    try {
      await invoke("update_vendor", {
        uid: userUid,
        vendorId: editingVendor.id,
        remoteId: editingVendor.remoteId,
        name: trimmed,
        business: vendorEditBusiness,
      });
      setStatusMsg(`✅ Vendor '${trimmed}' updated`);
      closeVendorModal();
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  const handleDeleteVendor = async () => {
    if (!selectedVendor) {
      alert("Please select a vendor to delete");
      return;
    }
    if (!window.confirm(`Delete vendor '${selectedVendor.name}'? Related expenses will be uncategorized.`)) return;
    try {
      await invoke("delete_vendor", {
        uid: userUid,
        vendorId: selectedVendor.id,
        remoteId: selectedVendor.remoteId,
      });
      setStatusMsg(`🗑️ Vendor '${selectedVendor.name}' deleted`);
      setSelectedVendor(null);
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error: ${err}`);
    }
  };

  // CRUD Expense Actions
  const handleAddExpense = async () => {
    if (!expVendor || !expAmount || !expCategory) {
      alert("Vendor, Amount, and Category are required");
      return;
    }
    try {
      await invoke("add_expense", {
        uid: userUid,
        vendorName: expVendor,
        amount: expAmount,
        date: expDate,
        memo: expMemo,
        categoryName: expCategory,
      });
      setStatusMsg("✅ Expense added successfully");
      closeExpenseModal();
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error adding expense: ${err}`);
    }
  };

  const handleUpdateExpense = async () => {
    if (!selectedExpense) return;
    if (!expVendor || !expAmount || !expCategory) {
      alert("Vendor, Amount, and Category are required");
      return;
    }
    try {
      await invoke("update_expense", {
        uid: userUid,
        localId: selectedExpense.localId,
        remoteId: selectedExpense.remoteId,
        vendorName: expVendor,
        amount: expAmount,
        date: expDate,
        memo: expMemo,
        categoryName: expCategory,
      });
      setStatusMsg("✅ Expense updated");
      closeExpenseModal();
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error updating expense: ${err}`);
    }
  };

  const handleDeleteExpense = async () => {
    if (!selectedExpense) return;
    if (!window.confirm("Delete the selected expense?")) return;
    try {
      await invoke("delete_expense", {
        uid: userUid,
        localId: selectedExpense.localId,
        remoteId: selectedExpense.remoteId,
      });
      setStatusMsg("🗑️ Expense deleted");
      closeExpenseModal();
      refreshExpenseData();
    } catch (err: any) {
      alert(`Error deleting expense: ${err}`);
    }
  };

  // Toggle Sorting
  const toggleSortOrder = () => {
    setSortAscending(!sortAscending);
  };

  useEffect(() => {
    if (!userUid) return;
    if (selectedCategory) {
      loadFilteredExpenses(selectedCategory.id, selectedVendor?.id || null);
    } else {
      loadAllExpenses();
    }
  }, [sortAscending]);

  // Click Column Sorting
  const sortExpenses = (col: "d" | "v" | "a" | "m") => {
    setExpenses(sortExpenseRows(expenses, col, sortAscending));
  };

  // --- Filtering computations ---
  const filteredPasswords = filterAndSortPasswords(passwordsMap, pwSearch, pwSortAscending);
  const pwColumns = useColumnWidths(
    PW_COLUMN_STORAGE_KEY,
    PW_COLUMN_DEFAULTS,
    PW_COLUMN_MIN,
    PW_COLUMN_MAX,
  );
  const pwTableWidth = PW_COLUMN_KEYS.reduce((sum, key) => sum + pwColumns.widths[key], 0);

  const filteredSubscriptions = filterAndSortSubscriptions(
    subscriptionsMap,
    subSearch,
    subStatusFilter,
    subSortAscending,
  );

  const handlePrevMonth = () => {
    setExpandedCalDay(null);
    setCalMonth((prev) => {
      if (prev === 0) {
        setCalYear((y) => y - 1);
        return 11;
      }
      return prev - 1;
    });
  };

  const handleNextMonth = () => {
    setExpandedCalDay(null);
    setCalMonth((prev) => {
      if (prev === 11) {
        setCalYear((y) => y + 1);
        return 0;
      }
      return prev + 1;
    });
  };

  const subscriptionAccounts = useMemo(() => {
    const accounts = new Set<string>();
    for (const sub of Object.values(subscriptionsMap)) {
      if (sub.account?.trim()) {
        accounts.add(sub.account.trim());
      }
    }
    return Array.from(accounts).sort((a, b) => a.localeCompare(b));
  }, [subscriptionsMap]);

  const getSubsForDay = (dayNum: number): [string, SubscriptionRecord][] => {
    const subs = findSubsForDay(
      dayNum,
      subscriptionsMap,
      calYear,
      calMonth,
      subStatusFilter,
      subSearch,
    );
    if (calAccountFilter === "all") return subs;
    return subs.filter(([, s]) => (s.account?.trim() || "Unassigned Account").toLowerCase() === calAccountFilter.toLowerCase());
  };

  const expandedDaySubs = expandedCalDay !== null ? getSubsForDay(expandedCalDay) : [];

  // --- TanStack Table Definition ---
  const columns: ColumnDef<StockFeatures, Expense, any>[] = [
    {
      accessorKey: "vendorName",
      header: "Vendor",
      size: 150,
      minSize: 80,
    },
    {
      accessorKey: "amount",
      header: "Amount",
      size: 100,
      minSize: 60,
      cell: (info: any) => {
        const val = info.getValue() as string;
        return val.startsWith("$") ? val : `$${parseFloat(val).toFixed(2)}`;
      },
    },
    {
      accessorKey: "date",
      header: "Date",
      size: 110,
      minSize: 80,
    },
    {
      accessorKey: "memo",
      header: "Memo",
      size: 200,
      minSize: 100,
    },
  ];

  const [columnSizing, setColumnSizing] = useState<Record<string, number>>({});

  const table = useTable<StockFeatures, Expense>({
    features: stockFeatures,
    data: expenses,
    columns,
    columnResizeMode: "onChange",
    state: {
      columnSizing,
    },
    onColumnSizingChange: setColumnSizing,
  });

  return (
    <div className="app-container">
      {/* Top Selection Bar */}
      <div className="top-bar">
        <label htmlFor="user-uid-select">User UID:</label>
        <select
          id="user-uid-select"
          aria-label="User UID"
          value={userUid}
          onChange={(e) => setUserUid(e.target.value)}
        >
          {uids.map((uid) => (
            <option key={uid} value={uid}>
              {uid}
            </option>
          ))}
        </select>
        <button onClick={loadAllData}>↻ Reload</button>
        {isOnline ? (
          <button className="btn-primary" onClick={handleCloudSync}>☁ Cloud Sync</button>
        ) : (
          <span className="status-badge">🔌 OFFLINE MODE</span>
        )}
      </div>

      {/* Tabs Menu */}
      <div className="notebook-tabs">
        <button
          className={`tab-btn ${activeTab === "passwords" ? "active" : ""}`}
          onClick={() => setActiveTab("passwords")}
        >
          🔑 Passwords
        </button>
        <button
          className={`tab-btn ${activeTab === "subscriptions" ? "active" : ""}`}
          onClick={() => setActiveTab("subscriptions")}
        >
          📋 Subscriptions
        </button>
        <button
          className={`tab-btn ${activeTab === "expenses" ? "active" : ""}`}
          onClick={() => setActiveTab("expenses")}
        >
          💰 Expenses
        </button>
        <button
          className={`tab-btn ${activeTab === "swim" ? "active" : ""}`}
          onClick={() => setActiveTab("swim")}
        >
          🏊 Swim
        </button>
      </div>

      {/* Main Tab Panels */}
      <div className="tab-content">
        {/* --- Passwords Tab --- */}
        <div className={`tab-panel ${activeTab === "passwords" ? "active" : ""}`}>
          <div className="search-bar">
            <span>🔍 Search:</span>
            <input
              type="text"
              placeholder="Search passwords..."
              value={pwSearch}
              onChange={(e) => setPwSearch(e.target.value)}
            />
            <button onClick={() => setPwSearch("")}>Clear</button>
            <span className="search-hint" style={{ marginRight: "auto" }}>(search by account or vendor)</span>
            <button className="btn-primary" onClick={openAddPwModal}>➕ Add Password</button>
          </div>

          <div className="table-container">
            <table className="pw-table" style={{ width: pwTableWidth }}>
              <colgroup>
                {PW_COLUMN_KEYS.map((key) => (
                  <col key={key} style={{ width: pwColumns.widths[key] }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th
                    className="pw-copy-col resizable-col"
                    aria-label="Copy password"
                    style={{ width: pwColumns.widths.copy }}
                  >
                    <PwColumnSash
                      label="copy"
                      active={pwColumns.resizing === "copy"}
                      onMouseDown={(event) => pwColumns.onResizeStart("copy", event)}
                    />
                  </th>
                  <th
                    className="resizable-col"
                    onClick={() => setPwSortAscending(!pwSortAscending)}
                    style={{ width: pwColumns.widths.vendor, cursor: "pointer", userSelect: "none" }}
                    title="Click to sort by vendor"
                  >
                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                      Vendor
                      <button
                        className="sort-btn"
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          color: "inherit",
                          font: "inherit",
                          display: "inline-flex",
                          alignItems: "center"
                        }}
                        aria-label="Sort by vendor"
                      >
                        {pwSortAscending ? "▲" : "▼"}
                      </button>
                    </div>
                    <PwColumnSash
                      label="vendor"
                      active={pwColumns.resizing === "vendor"}
                      onMouseDown={(event) => pwColumns.onResizeStart("vendor", event)}
                    />
                  </th>
                  <th className="resizable-col" style={{ width: pwColumns.widths.account }}>
                    Account
                    <PwColumnSash
                      label="account"
                      active={pwColumns.resizing === "account"}
                      onMouseDown={(event) => pwColumns.onResizeStart("account", event)}
                    />
                  </th>
                  <th className="resizable-col" style={{ width: pwColumns.widths.password }}>
                    Password
                    <PwColumnSash
                      label="password"
                      active={pwColumns.resizing === "password"}
                      onMouseDown={(event) => pwColumns.onResizeStart("password", event)}
                    />
                  </th>
                  <th className="resizable-col" style={{ width: pwColumns.widths.memo }}>
                    Memo
                    <PwColumnSash
                      label="memo"
                      active={pwColumns.resizing === "memo"}
                      onMouseDown={(event) => pwColumns.onResizeStart("memo", event)}
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredPasswords.map(([id, r]) => (
                  <tr
                    key={id}
                    className={selectedPwId === id ? "selected" : ""}
                    onClick={() => handlePasswordSelect(id, r)}
                    style={{ cursor: "pointer" }}
                  >
                    <td className="pw-copy-col" style={{ width: pwColumns.widths.copy }}>
                      <button
                        type="button"
                        className="pw-copy-btn"
                        aria-label={`Copy ${r.vendor || r.account || "entry"} password`}
                        title="Copy password to clipboard"
                        disabled={!r.pw}
                        onClick={(event) => handleCopyListPassword(event, id, r.pw)}
                      >
                        {copiedPwId === id ? "✅" : "📋"}
                      </button>
                    </td>
                    <td style={{ width: pwColumns.widths.vendor }}>{r.vendor}</td>
                    <td style={{ width: pwColumns.widths.account }}>{r.account}</td>
                    <td style={{ width: pwColumns.widths.password }}>{r.pw}</td>
                    <td style={{ width: pwColumns.widths.memo }}>{r.memo || ""}</td>
                  </tr>
                ))}
                {filteredPasswords.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                      No passwords found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* --- Subscriptions Tab --- */}
        <div className={`tab-panel ${activeTab === "subscriptions" ? "active" : ""}`}>
          <div className="search-bar">
            <span>🔍 Search:</span>
            <input
              type="text"
              placeholder="Search subscriptions..."
              value={subSearch}
              onChange={(e) => setSubSearch(e.target.value)}
            />
            <button onClick={() => setSubSearch("")}>Clear</button>

            <div className="view-toggle-group" style={{ marginLeft: "10px", marginRight: "10px", display: "flex", gap: "4px" }}>
              <button
                className={`tab-btn ${subViewMode === "list" ? "active" : ""}`}
                onClick={() => setSubViewMode("list")}
                style={{ padding: "4px 10px", fontSize: "0.9em" }}
              >
                📋 List
              </button>
              <button
                className={`tab-btn ${subViewMode === "calendar" ? "active" : ""}`}
                onClick={() => setSubViewMode("calendar")}
                style={{ padding: "4px 10px", fontSize: "0.9em" }}
              >
                📅 Calendar
              </button>
            </div>

            <div className="status-filter" role="radiogroup" aria-label="Status">
              <span className="status-filter-label">Status:</span>
              <label className="status-filter-option">
                <input
                  type="radio"
                  name="sub-status-filter"
                  checked={subStatusFilter === "active"}
                  onChange={() => setSubStatusFilter("active")}
                />
                Active
              </label>
              <label className="status-filter-option">
                <input
                  type="radio"
                  name="sub-status-filter"
                  checked={subStatusFilter === "inactive"}
                  onChange={() => setSubStatusFilter("inactive")}
                />
                Inactive
              </label>
              <label className="status-filter-option">
                <input
                  type="radio"
                  name="sub-status-filter"
                  checked={subStatusFilter === "all"}
                  onChange={() => setSubStatusFilter("all")}
                />
                All
              </label>
            </div>

            <span className="search-hint" style={{ marginRight: "auto" }}>(search by name or account)</span>
            <button className="btn-primary" onClick={openAddSubModal}>➕ Add Subscription</button>
          </div>

          {subViewMode === "list" ? (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Account</th>
                    <th>Amount</th>
                    <th>Period</th>
                    <th
                      onClick={() => setSubSortAscending(!subSortAscending)}
                      style={{ cursor: "pointer", userSelect: "none" }}
                      title="Click to sort by due date"
                    >
                      Due Date {subSortAscending ? "▲" : "▼"}
                    </th>
                    <th>Status</th>
                    <th>Memo</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSubscriptions.map(([id, r]) => (
                    <tr
                      key={id}
                      className={selectedSubId === id ? "selected" : ""}
                      onClick={() => handleSubscriptionSelect(id, r)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>{r.name}</td>
                      <td>{r.account}</td>
                      <td>{r.amount}</td>
                      <td>{formatPeriod(r.period)}</td>
                      <td>{r.dueDate}</td>
                      <td className="status-cell">
                        <span
                          className={`status-pip ${(r.status || "active") === "active" ? "active" : "inactive"}`}
                          role="img"
                          aria-label={(r.status || "active") === "active" ? "Active" : "Inactive"}
                          title={(r.status || "active") === "active" ? "Active" : "Inactive"}
                        />
                      </td>
                      <td>{r.memo}</td>
                    </tr>
                  ))}
                  {filteredSubscriptions.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                        No subscriptions found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="calendar-container">
              <div className="calendar-month-header" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "15px", marginBottom: "12px", fontSize: "1.2em", fontWeight: "bold" }}>
                <button onClick={handlePrevMonth} className="btn-secondary" style={{ padding: "4px 10px" }}>◀</button>
                <span>
                  {[
                    "January", "February", "March", "April", "May", "June",
                    "July", "August", "September", "October", "November", "December"
                  ][calMonth]} {calYear}
                </span>
                <button onClick={handleNextMonth} className="btn-secondary" style={{ padding: "4px 10px" }}>▶</button>
                <button
                  onClick={() => {
                    setExpandedCalDay(null);
                    setCalMonth(new Date().getMonth());
                    setCalYear(new Date().getFullYear());
                  }}
                  className="btn-secondary"
                  style={{ padding: "4px 8px", fontSize: "0.8em", marginLeft: "10px" }}
                >
                  Today
                </button>
                <div className="calendar-account-filter-container">
                  <label htmlFor="cal-account-select" className="calendar-account-filter-label">🏦 Account:</label>
                  <select
                    id="cal-account-select"
                    className="calendar-account-select"
                    value={calAccountFilter}
                    onChange={(e) => setCalAccountFilter(e.target.value)}
                  >
                    <option value="all">All Accounts (Many-to-One)</option>
                    {subscriptionAccounts.map((acc) => (
                      <option key={acc} value={acc}>{acc}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="calendar-grid">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(w => (
                  <div
                    key={w}
                    className="calendar-week-header"
                    style={{
                      textAlign: "center",
                      fontWeight: "bold",
                      padding: "6px",
                      backgroundColor: "var(--bg-input)",
                      borderRadius: "4px",
                      color: "var(--color-purple)"
                    }}
                  >
                    {w}
                  </div>
                ))}

                {[
                  ...Array(new Date(calYear, calMonth, 1).getDay()).fill(null),
                  ...Array.from({ length: new Date(calYear, calMonth + 1, 0).getDate() }, (_, i) => i + 1)
                ].map((cellDay, index) => {
                  if (cellDay === null) {
                    return (
                      <div
                        key={`blank-${index}`}
                        className="calendar-day-cell blank"
                        style={{
                          minHeight: "90px",
                          backgroundColor: "var(--bg-base)",
                          opacity: 0.15,
                          borderRadius: "4px"
                        }}
                      />
                    );
                  }

                  const isTodayActive =
                    new Date().getDate() === cellDay &&
                    new Date().getMonth() === calMonth &&
                    new Date().getFullYear() === calYear;

                  const daySubs = getSubsForDay(cellDay);
                  const isBusyDay = daySubs.length > CALENDAR_DAY_PREVIEW_COUNT;
                  const previewSubs = isBusyDay ? [] : daySubs;

                  return (
                    <div
                      key={`day-${cellDay}`}
                      className={`calendar-day-cell ${isTodayActive ? "today" : ""}`}
                      onClick={() => {
                        if (daySubs.length > 0) setExpandedCalDay(cellDay);
                      }}
                      style={{
                        minHeight: "95px",
                        border: isTodayActive ? "2px solid var(--color-purple)" : "1px solid var(--bg-input)",
                        backgroundColor: isTodayActive ? "rgba(203, 166, 247, 0.15)" : "var(--bg-surface)",
                        borderRadius: "4px",
                        padding: "6px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        boxShadow: isTodayActive ? "0 0 12px rgba(203, 166, 247, 0.25)" : "none",
                        transition: "all 0.2s ease",
                        cursor: daySubs.length > 0 ? "pointer" : "default",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span
                          style={
                            isTodayActive
                              ? {
                                  fontWeight: "bold",
                                  fontSize: "0.95em",
                                  color: "#000000",
                                  backgroundColor: "#ffffff",
                                  borderRadius: "50%",
                                  width: "24px",
                                  height: "24px",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                }
                              : {
                                  fontWeight: "bold",
                                  fontSize: "1em",
                                  color: "var(--text-main)",
                                }
                          }
                          title={daySubs.length > 0 ? `Show all ${daySubs.length} subscription(s)` : undefined}
                        >
                          {cellDay}
                        </span>
                        {isTodayActive && (
                          <span
                            style={{
                              fontSize: "0.7em",
                              color: "var(--color-purple)",
                              backgroundColor: "rgba(203, 166, 247, 0.2)",
                              padding: "1px 5px",
                              borderRadius: "3px",
                              fontWeight: "bold"
                            }}
                          >
                            TODAY
                          </span>
                        )}
                      </div>

                      <div
                        style={{
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                          overflow: "hidden",
                          justifyContent: isBusyDay ? "center" : "flex-start",
                        }}
                      >
                        {isBusyDay ? (
                          <button
                            type="button"
                            className="calendar-day-count"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedCalDay(cellDay);
                            }}
                          >
                            {daySubs.length} subscriptions
                          </button>
                        ) : (
                          Object.entries(
                            previewSubs.reduce((accMap, item) => {
                              const acc = item[1].account?.trim() || "Unassigned";
                              if (!accMap[acc]) accMap[acc] = [];
                              accMap[acc].push(item);
                              return accMap;
                            }, {} as Record<string, [string, SubscriptionRecord][]>)
                          ).map(([accName, accSubs]) => (
                            <div key={accName} className="calendar-day-account-group" style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                              {previewSubs.length > 1 && (
                                <span className="calendar-day-account-label" title={`Account: ${accName}`}>
                                  🏦 {accName}:
                                </span>
                              )}
                              {accSubs.map(([id, sub]) => {
                                const isActive = (sub.status || "active") === "active";
                                const currentPeriod = getPeriodKey(calYear, calMonth);
                                const recorded = isSubscriptionRecordedForPeriod(sub, currentPeriod);
                                const entryAmount = getSubscriptionAmountForPeriod(sub, currentPeriod);
                                return (
                                  <div
                                    key={id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSubscriptionSelect(id, sub);
                                    }}
                                    className={`calendar-sub-badge ${isActive ? "active" : "inactive"}${recorded ? " recorded" : ""}`}
                                    style={{
                                      fontSize: "0.8em",
                                      padding: "2px 5px",
                                      borderRadius: "3px",
                                      cursor: "pointer",
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      fontWeight: "bold",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "4px",
                                    }}
                                    title={`${sub.account ? `[${sub.account}] ` : ""}${sub.name} - ${entryAmount} (${isActive ? "Active" : "Inactive"}${recorded ? `, recorded for ${currentPeriod}` : ""})`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="calendar-recorded-check"
                                      checked={recorded}
                                      aria-label={`Recorded ${sub.name}`}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        void toggleSubscriptionRecorded(id, sub, e.target.checked, currentPeriod);
                                      }}
                                    />
                                    <span>{sub.name}</span>
                                    <span>{entryAmount}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* --- Expenses Tab (3-Column Layout with Modals) --- */}
        <div className={`tab-panel ${activeTab === "expenses" ? "active" : ""}`}>
          <div className="paned-container">
            {/* Column 1: Categories */}
            <div className="panel-col col-categories" style={{ width: `${col1Width}px` }}>
              <div className="panel-header">
                <span>Categories</span>
              </div>
              <div className="list-box">
                <div
                  className={`list-item ${selectedCategory === null ? "selected" : ""}`}
                  onClick={() => handleCategorySelect(null)}
                >
                  📊 All Expenses
                </div>
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className={`list-item ${selectedCategory?.id === cat.id ? "selected" : ""}`}
                    onClick={() => handleCategorySelect(cat)}
                  >
                    📁 {cat.name}
                  </div>
                ))}
              </div>
              <div className="panel-actions">
                <button onClick={handleAddCategory}>➕ Add</button>
                <button onClick={handleRenameCategory} disabled={!selectedCategory}>✏️ Rename</button>
                <button onClick={handleDeleteCategory} disabled={!selectedCategory}>🗑️ Delete</button>
              </div>
            </div>

            {/* Resizer Handle 1 */}
            <div className={`resizer-handle ${isResizing1 ? "resizing" : ""}`} onMouseDown={startResize1} />

            {/* Column 2: Vendors */}
            <div className="panel-col col-vendors" style={{ width: `${col2Width}px` }}>
              <div className="panel-header">
                <span>Vendors/Customers</span>
              </div>
              <div className="vendor-filter-segmented" role="radiogroup" aria-label="Vendor Business Filter">
                <button
                  type="button"
                  className={`segmented-pill pill-business ${vendorBusinessFilter === "business" ? "active" : ""}`}
                  onClick={() => handleVendorBusinessFilterChange("business")}
                  aria-checked={vendorBusinessFilter === "business"}
                  role="radio"
                >
                  Business
                </button>
                <button
                  type="button"
                  className={`segmented-pill pill-personal ${vendorBusinessFilter === "personal" ? "active" : ""}`}
                  onClick={() => handleVendorBusinessFilterChange("personal")}
                  aria-checked={vendorBusinessFilter === "personal"}
                  role="radio"
                >
                  Non-Business
                </button>
                <button
                  type="button"
                  className={`segmented-pill pill-all ${vendorBusinessFilter === "all" ? "active" : ""}`}
                  onClick={() => handleVendorBusinessFilterChange("all")}
                  aria-checked={vendorBusinessFilter === "all"}
                  role="radio"
                >
                  All
                </button>
              </div>
              <div className="list-box">
                <div
                  className={`list-item ${selectedVendor === null ? "selected" : ""}`}
                  onClick={() => handleVendorSelect(null)}
                >
                  🏷️ All Vendors
                </div>
                {sortVendorsCaseInsensitive(
                  filterVendorsByBusiness(vendors, vendorBusinessFilter)
                ).map((vend) => (
                  <div
                    key={vend.id}
                    className={`list-item ${selectedVendor?.id === vend.id ? "selected" : ""}`}
                    onClick={() => handleVendorSelect(vend)}
                  >
                    👤 {vend.name}
                  </div>
                ))}
              </div>
              <div className="panel-actions">
                <button onClick={handleAddVendor}>➕ Add</button>
                <button onClick={() => selectedVendor && openVendorModal(selectedVendor)} disabled={!selectedVendor} title="Edit vendor name and business boolean">✏️ Edit</button>
                <button onClick={handleDeleteVendor} disabled={!selectedVendor}>🗑️ Delete</button>
              </div>
            </div>

            {/* Resizer Handle 2 */}
            <div className={`resizer-handle ${isResizing2 ? "resizing" : ""}`} onMouseDown={startResize2} />

            {/* Column 3: Main Expenses list */}
            <div className="panel-col col-main">
              <div className="panel-header">
                <span>
                  {selectedCategory
                    ? `📂 ${selectedCategory.name} ${selectedVendor ? `→ 👤 ${selectedVendor.name}` : ""}`
                    : "📊 All Expenses"}{" "}
                  ({expenses.length} items)
                </span>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <div className="expenses-filter-vendor-select" style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                    <select
                      className="input-field"
                      style={{ padding: "4px 8px", fontSize: "0.85em", height: "30px", minWidth: "140px" }}
                      value={selectedVendor?.id ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          handleVendorSelect(null);
                        } else {
                          const v = allVendors.find((vend) => String(vend.id) === val);
                          handleVendorSelect(v || null);
                        }
                      }}
                      aria-label="Vendors dropdown in expenses filter"
                    >
                      <option value="">🏷️ All Vendors</option>
                      {sortVendorsCaseInsensitive(
                        filterVendorsByBusiness(vendors.length > 0 ? vendors : allVendors, vendorBusinessFilter)
                      ).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="vendor-dropdown-edit-btn"
                      title={selectedVendor ? `Edit vendor ${selectedVendor.name}` : "Select a vendor to edit"}
                      aria-label={selectedVendor ? `Edit vendor ${selectedVendor.name}` : "Edit vendor in filter"}
                      disabled={!selectedVendor}
                      onClick={() => selectedVendor && openVendorModal(selectedVendor)}
                      style={{ height: "30px", padding: "0 8px", fontSize: "0.85em" }}
                    >
                      ✏️
                    </button>
                  </div>
                  <button onClick={toggleSortOrder}>
                    {sortAscending ? "⬆ Oldest First" : "⬇ Newest First"}
                  </button>
                  <button onClick={clearExpenseAllFilters}>🔄 Reset Filters</button>
                  <button className="btn-primary" onClick={openAddExpenseModal}>➕ Add Expense</button>
                </div>
              </div>

              {/* TanStack Resizable DataTable */}
              <div className="table-container">
                <table style={{ width: "100%", minWidth: `${table.getCenterTotalSize()}px` }}>
                  <thead>
                    {table.getHeaderGroups().map((headerGroup: any) => (
                      <tr key={headerGroup.id}>
                        {headerGroup.headers.map((header: any) => (
                          <th
                            key={header.id}
                            style={{ width: `${header.getSize()}px`, position: "relative" }}
                            onClick={() => {
                              const id = header.column.id;
                              if (id === "vendorName") sortExpenses("v");
                              else if (id === "amount") sortExpenses("a");
                              else if (id === "date") sortExpenses("d");
                              else if (id === "memo") sortExpenses("m");
                            }}
                          >
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                            <div
                              onMouseDown={header.getResizeHandler()}
                              onTouchStart={header.getResizeHandler()}
                              className={`col-resizer ${header.column.getIsResizing() ? "is-resizing" : ""}`}
                              onClick={(e) => e.stopPropagation()} // Prevent trigger sort on resize drag!
                            />
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row: any) => (
                      <tr
                        key={row.id}
                        className={selectedExpense?.localId === row.original.localId ? "selected" : ""}
                        onClick={() => handleExpenseSelect(row.original)}
                        style={{ cursor: "pointer" }}
                      >
                        {row.getVisibleCells().map((cell: any) => (
                          <td key={cell.id} style={{ width: `${cell.column.getSize()}px` }}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {expenses.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                          No expenses found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div className={`tab-panel ${activeTab === "swim" ? "active" : ""}`}>
          {activeTab === "swim" && userUid ? (
            <SwimTab uid={userUid} onStatus={setStatusMsg} />
          ) : null}
        </div>
      </div>

      {/* --- Passwords Add/Edit Modal --- */}
      {isPwModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={handleOverlayMouseDown}
          onClick={(e) => handleOverlayClick(e, closePwModal)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>{pwModalMode === "add" ? "🔑 Add Password" : "🔑 Edit Password"}</span>
              <button className="modal-close-btn" onClick={closePwModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Vendor:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={pwVendor}
                    onChange={(e) => setPwVendor(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="password-account-input">Account:</label>
                  <div className="suggestions-container">
                    <input
                      id="password-account-input"
                      type="text"
                      className="input-field"
                      autoComplete="off"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={pwAccountSuggestionsOpen && matchingPasswordAccounts.length > 0}
                      aria-controls="password-account-suggestions"
                      aria-activedescendant={
                        pwAccountSuggestionsOpen && pwAccountSuggestionIndex >= 0
                          ? `password-account-suggestion-${pwAccountSuggestionIndex}`
                          : undefined
                      }
                      value={pwAccount}
                      onFocus={() => {
                        setPwAccountSuggestionsOpen(true);
                        setPwAccountSuggestionIndex(-1);
                      }}
                      onBlur={() => setPwAccountSuggestionsOpen(false)}
                      onChange={(event) => {
                        setPwAccount(event.target.value);
                        setPwAccountSuggestionsOpen(true);
                        setPwAccountSuggestionIndex(-1);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setPwAccountSuggestionsOpen(false);
                          setPwAccountSuggestionIndex(-1);
                          return;
                        }
                        if (!matchingPasswordAccounts.length) return;
                        if (event.key === "ArrowDown") {
                          event.preventDefault();
                          setPwAccountSuggestionsOpen(true);
                          setPwAccountSuggestionIndex((index) =>
                            index < matchingPasswordAccounts.length - 1 ? index + 1 : 0,
                          );
                        } else if (event.key === "ArrowUp") {
                          event.preventDefault();
                          setPwAccountSuggestionsOpen(true);
                          setPwAccountSuggestionIndex((index) =>
                            index <= 0 ? matchingPasswordAccounts.length - 1 : index - 1,
                          );
                        } else if (event.key === "Enter" && pwAccountSuggestionIndex >= 0) {
                          event.preventDefault();
                          setPwAccount(matchingPasswordAccounts[pwAccountSuggestionIndex].account);
                          setPwAccountSuggestionsOpen(false);
                          setPwAccountSuggestionIndex(-1);
                        }
                      }}
                    />
                    {pwAccountSuggestionsOpen && matchingPasswordAccounts.length > 0 && (
                      <div
                        id="password-account-suggestions"
                        className="suggestions-list"
                        role="listbox"
                        aria-label="Saved account names, ranked by frequency"
                      >
                        {matchingPasswordAccounts.map(({ account, count }, index) => (
                          <div
                            id={`password-account-suggestion-${index}`}
                            key={account.toLocaleLowerCase()}
                            className="suggestion-item"
                            role="option"
                            aria-selected={pwAccountSuggestionIndex === index}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setPwAccount(account);
                              setPwAccountSuggestionsOpen(false);
                              setPwAccountSuggestionIndex(-1);
                            }}
                          >
                            <span>{account}</span>
                            <span className="suggestion-frequency">{count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="form-group">
                  <label>Password:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={pwPassword}
                    onChange={(e) => setPwPassword(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <button onClick={copyPasswordToClipboard}>
                    {copiedText ? "✅ Copied!" : "📋 Copy"}
                  </button>
                  <button onClick={generatePassword}>⚡ Generate</button>
                  <div className="radio-group" style={{ marginLeft: "10px" }}>
                    <span>Len:</span>
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="modal-pw-length"
                        checked={pwLength === 12}
                        onChange={() => setPwLength(12)}
                      />
                      12
                    </label>
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="modal-pw-length"
                        checked={pwLength === 14}
                        onChange={() => setPwLength(14)}
                      />
                      14
                    </label>
                  </div>
                </div>
                <div className="form-group form-row-wide">
                  <label>Memo:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={pwMemo}
                    onChange={(e) => setPwMemo(e.target.value)}
                  />
                </div>
                {pwModalMode === "edit" && (
                  <div className="form-group form-row-wide">
                    <label>Original:</label>
                    <input
                      type="text"
                      className="input-field"
                      value={pwOriginal}
                      readOnly
                      style={{ color: "var(--text-muted)", backgroundColor: "transparent", border: "none" }}
                    />
                  </div>
                )}
              </div>
              <div className="form-actions" style={{ marginTop: "20px" }}>
                {pwModalMode === "add" ? (
                  <button className="btn-primary" onClick={handleAddPassword}>➕ Add</button>
                ) : (
                  <>
                    <button className="btn-primary" onClick={handleUpdatePassword}>💾 Update</button>
                    <button className="btn-danger" onClick={handleDeletePassword}>🗑️ Delete</button>
                  </>
                )}
                <button onClick={closePwModal}>✖ Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- Expanded calendar day --- */}
      {expandedCalDay !== null && (
        <div
          className="modal-overlay"
          onMouseDown={handleOverlayMouseDown}
          onClick={(e) => handleOverlayClick(e, () => setExpandedCalDay(null))}
        >
          <div className="modal-content calendar-day-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>
                {MONTHS[calMonth]} {expandedCalDay}, {calYear}
                {" — "}
                {expandedDaySubs.length} subscription
                {expandedDaySubs.length === 1 ? "" : "s"}
              </span>
              <button className="modal-close-btn" onClick={() => setExpandedCalDay(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="calendar-day-list">
                {Object.entries(
                  expandedDaySubs.reduce((accMap, item) => {
                    const acc = item[1].account?.trim() || "Unassigned Account";
                    if (!accMap[acc]) accMap[acc] = [];
                    accMap[acc].push(item);
                    return accMap;
                  }, {} as Record<string, [string, SubscriptionRecord][]>)
                ).map(([accName, accSubs]) => {
                  const currentPeriod = getPeriodKey(calYear, calMonth);
                  const accTotal = accSubs.reduce((sum, [, s]) => {
                    const amt = getSubscriptionAmountForPeriod(s, currentPeriod);
                    const n = parseFloat(String(amt).replace(/[^0-9.]/g, ""));
                    return isNaN(n) ? sum : sum + n;
                  }, 0);

                  return (
                    <div key={accName} className="calendar-modal-account-card">
                      <div className="calendar-modal-account-header">
                        <div className="calendar-modal-account-title">
                          <span className="account-icon">🏦</span>
                          <span className="account-name">{accName}</span>
                        </div>
                        <span className="calendar-modal-account-summary">
                          {accSubs.length} subscription{accSubs.length === 1 ? "" : "s"} · ${accTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="calendar-modal-account-subs">
                        {accSubs.map(([id, sub]) => {
                          const isActive = (sub.status || "active") === "active";
                          const recorded = isSubscriptionRecordedForPeriod(sub, currentPeriod);
                          const entryAmount = getSubscriptionAmountForPeriod(sub, currentPeriod);
                          return (
                            <div key={id} className="calendar-day-row">
                              <input
                                type="checkbox"
                                className="calendar-recorded-check"
                                checked={recorded}
                                aria-label={`Recorded ${sub.name}`}
                                onChange={(e) => {
                                  void toggleSubscriptionRecorded(id, sub, e.target.checked, currentPeriod);
                                }}
                              />
                              <button
                                type="button"
                                className={`calendar-day-list-item ${isActive ? "active" : "inactive"}${recorded ? " recorded" : ""}`}
                                onClick={() => {
                                  const record = subscriptionsMap[id] ?? sub;
                                  setExpandedCalDay(null);
                                  handleSubscriptionSelect(id, record);
                                }}
                              >
                                <span className="calendar-day-list-name">{sub.name}</span>
                                <span className="calendar-day-list-meta">
                                  {entryAmount}
                                  {sub.period ? ` · ${formatPeriod(sub.period)}` : ""}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- Subscriptions Add/Edit Modal --- */}
      {isSubModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={handleOverlayMouseDown}
          onClick={(e) => handleOverlayClick(e, closeSubModal)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>{subModalMode === "add" ? "📋 Add Subscription" : "📋 Edit Subscription"}</span>
              <button className="modal-close-btn" onClick={closeSubModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Service:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Account:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={subAccount}
                    onChange={(e) => setSubAccount(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Amount:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={subAmount}
                    onChange={(e) => setSubAmount(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Period:</label>
                  <select
                    className="input-field"
                    value={subPeriod}
                    onChange={(e) => setSubPeriod(e.target.value as SubscriptionPeriod)}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="every_two_months">Every two months</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
                {periodUsesDueMonth(subPeriod) && (
                  <div className="form-group">
                    <label>Due Month:</label>
                    <select
                      className="input-field"
                      value={subDueMonth}
                      onChange={(e) => setSubDueMonth(e.target.value)}
                    >
                      {MONTHS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label>{periodUsesDueMonth(subPeriod) ? "Due Day:" : "Due Date:"}</label>
                  <select
                    className="input-field"
                    value={subDueDate}
                    onChange={(e) => setSubDueDate(e.target.value)}
                  >
                    <option value="">-- Select Day --</option>
                    {Array.from({ length: 31 }, (_, i) => {
                      const dayStr = getOrdinalDay(i + 1);
                      return (
                        <option key={dayStr} value={dayStr}>
                          {dayStr}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="form-group form-row-wide">
                  <label>Memo:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={subMemo}
                    onChange={(e) => setSubMemo(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Status:</label>
                  <StatusSwitch
                    checked={subStatus === "active"}
                    ariaLabel="Status"
                    onToggle={() => setSubStatus(subStatus === "active" ? "inactive" : "active")}
                  />
                </div>
                <div className="form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={subRecorded}
                      onChange={(e) => setSubRecorded(e.target.checked)}
                    />
                    Recorded
                  </label>
                </div>
                {subViewMode === "calendar" && selectedSubId && (
                  <div className="form-group form-row-wide" style={{ background: "rgba(203, 166, 247, 0.08)", padding: "8px 10px", borderRadius: "6px", border: "1px solid rgba(203, 166, 247, 0.2)", marginTop: "4px" }}>
                    <label htmlFor="sub-entry-amount" style={{ fontWeight: "bold", color: "var(--color-purple)" }}>
                      📅 Entry Amount for {MONTHS[calMonth]} {calYear}:
                    </label>
                    <input
                      id="sub-entry-amount"
                      type="text"
                      className="input-field"
                      value={subEntryAmount}
                      onChange={(e) => setSubEntryAmount(e.target.value)}
                      placeholder={subAmount || "$0.00"}
                      style={{ marginTop: "4px" }}
                    />
                    <small style={{ color: "var(--text-muted)", fontSize: "0.8em", marginTop: "2px", display: "block" }}>
                      This calendar entry's specific amount (overrides base template amount for this period).
                    </small>
                  </div>
                )}
                {selectedSubId && subscriptionsMap[selectedSubId]?.payments && Object.keys(subscriptionsMap[selectedSubId].payments || {}).length > 0 && (
                  <div className="form-group form-row-wide" style={{ marginTop: "8px" }}>
                    <label style={{ fontWeight: "bold", fontSize: "0.85em", color: "var(--color-purple)" }}>
                      📅 Periodic Payments (Many-to-One):
                    </label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                      {Object.entries(subscriptionsMap[selectedSubId].payments || {})
                        .sort(([a], [b]) => b.localeCompare(a))
                        .map(([period, p]) => {
                          const isRec = typeof p === "boolean" ? p : Boolean(p?.recorded);
                          const amt = typeof p === "object" && p?.amount ? p.amount : subAmount;
                          return (
                            <span
                              key={period}
                              style={{
                                fontSize: "0.78em",
                                padding: "2px 7px",
                                borderRadius: "4px",
                                backgroundColor: isRec ? "rgba(243, 139, 168, 0.25)" : "var(--bg-input)",
                                color: isRec ? "var(--color-red)" : "var(--text-muted)",
                                border: `1px solid ${isRec ? "var(--color-red)" : "rgba(255, 255, 255, 0.1)"}`,
                                fontWeight: "bold",
                              }}
                            >
                              {period}: {amt} {isRec ? "Paid ✅" : "Due ⏳"}
                            </span>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
              <div className="form-actions" style={{ marginTop: "20px" }}>
                {subModalMode === "add" ? (
                  <button className="btn-primary" onClick={handleAddSubscription}>➕ Add</button>
                ) : (
                  <>
                    <button className="btn-primary" onClick={handleUpdateSubscription}>💾 Update</button>
                    <button className="btn-danger" onClick={handleDeleteSubscription}>🗑️ Delete</button>
                  </>
                )}
                <button onClick={closeSubModal}>✖ Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- Expenses Add/Edit Modal --- */}
      {isExpenseModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={handleOverlayMouseDown}
          onClick={(e) => handleOverlayClick(e, closeExpenseModal)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>{expenseModalMode === "add" ? "💰 Add Expense" : "💰 Edit Expense"}</span>
              <button className="modal-close-btn" onClick={closeExpenseModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="expense-vendor-select">Vendor:</label>
                  <div className="vendor-select-container">
                    <select
                      id="expense-vendor-select"
                      className="input-field"
                      value={expVendor}
                      onChange={(e) => {
                        setExpVendor(e.target.value);
                        autoFillCategoryForVendor(e.target.value);
                      }}
                    >
                      <option value="">-- Select Vendor --</option>
                      {sortVendorsCaseInsensitive(allVendors).map((v) => (
                        <option key={v.id} value={v.name}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const matched = allVendors.find(
                        (v) => v.name.toLowerCase() === expVendor.trim().toLowerCase()
                      );
                      return (
                        <button
                          type="button"
                          className="vendor-dropdown-edit-btn"
                          title={matched ? `Edit vendor ${matched.name}` : "Select a vendor to edit"}
                          aria-label={matched ? `Edit vendor ${matched.name}` : "Edit vendor"}
                          disabled={!matched}
                          onClick={() => matched && openVendorModal(matched)}
                        >
                          ✏️
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="form-group">
                  <label>Amount:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Date:</label>
                  <div className="date-input-container">
                    <input
                      ref={dateInputRef}
                      type="date"
                      className="input-field"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                    />
                    <button onClick={() => dateInputRef.current?.showPicker()} title="Open calendar">📅</button>
                    <button onClick={() => setExpDate(new Date().toISOString().split("T")[0])}>Today</button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Category:</label>
                  <select
                    className="input-field"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                  >
                    <option value="">-- Select Category --</option>
                    {allCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group form-row-wide">
                  <label>Memo:</label>
                  <input
                    type="text"
                    className="input-field"
                    value={expMemo}
                    onChange={(e) => setExpMemo(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-actions" style={{ marginTop: "20px" }}>
                {expenseModalMode === "add" ? (
                  <button className="btn-primary" onClick={handleAddExpense}>➕ Add Expense</button>
                ) : (
                  <>
                    <button className="btn-primary" onClick={handleUpdateExpense}>✏️ Update</button>
                    <button className="btn-danger" onClick={handleDeleteExpense}>🗑️ Delete</button>
                  </>
                )}
                <button onClick={closeExpenseModal}>✖ Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- Edit Vendor Modal --- */}
      {isVendorModalOpen && editingVendor && (
        <div
          className="modal-overlay"
          onMouseDown={handleOverlayMouseDown}
          onClick={(e) => handleOverlayClick(e, closeVendorModal)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "420px" }}>
            <div className="modal-header">
              <span>✏️ Edit Vendor</span>
              <button className="modal-close-btn" onClick={closeVendorModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
                <div className="form-group">
                  <label htmlFor="vendor-edit-name">Name:</label>
                  <input
                    id="vendor-edit-name"
                    type="text"
                    className="input-field"
                    value={vendorEditName}
                    onChange={(e) => setVendorEditName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="vendor-edit-business">Business:</label>
                  <div className="vendor-business-control">
                    <BooleanSwitch
                      checked={vendorEditBusiness}
                      ariaLabel="Business"
                      onToggle={() => setVendorEditBusiness(!vendorEditBusiness)}
                    />
                  </div>
                </div>
              </div>
              <div className="form-actions" style={{ marginTop: "20px" }}>
                <button className="btn-primary" onClick={handleSaveVendor}>💾 Save</button>
                <button onClick={closeVendorModal}>✖ Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Status Bar */}
      <div className="status-bar">
        <span>{statusMsg}</span>
        <span>Tauri Sync Pro v1.0.0</span>
      </div>
    </div>
  );
}

export default App;
