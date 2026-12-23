import type { FilterEntry } from "../xmlService";

export function getFileName(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1];
}

/**
 * Derives the markdown report filename from an input XML path or filename.
 * E.g.: "mailFiltersFog.xml" -> "mailFiltersFog.md", null -> "mailFilters.md"
 */
export function getReportFileName(filePathOrName: string | null | undefined): string {
  if (!filePathOrName) return "mailFilters.md";
  const fileName = getFileName(filePathOrName);
  const baseName = fileName.replace(/\.xml$/i, "").trim() || "mailFilters";
  return `${baseName}.md`;
}

/**
 * Extracts the suffix from a filter file following the pattern mailFiltersXXX.xml
 * and formats it as "Filter XXX".
 */
export function formatFilterTitle(filePathOrName: string | null | undefined): string {
  if (!filePathOrName) return "Filter";
  const fileName = getFileName(filePathOrName);
  const match = fileName.match(/^mailfilters?(.*?)(?:\.xml)?$/i);
  if (match) {
    const suffix = match[1].trim();
    return suffix ? `Filter ${suffix}` : "Filter";
  }
  const baseName = fileName.replace(/\.xml$/i, "").trim();
  return baseName ? `Filter ${baseName}` : "Filter";
}

export function formatCondition(val: string): string {
  if (!val) return "";
  if (/[.\-@\[\]"\s]/.test(val)) {
    return `(${val})`;
  }
  return val;
}

export function formatFilterActions(properties: Record<string, string>): string {
  const actionParts: string[] = [];
  if (properties.label) {
    actionParts.push(`Apply label "${properties.label}"`);
  }
  if (properties.shouldArchive === "true") {
    actionParts.push("Skip the Inbox (Archive)");
  }
  if (properties.shouldMarkAsRead === "true") {
    actionParts.push("Mark as read");
  }
  if (properties.shouldNeverMarkAsImportant === "true") {
    actionParts.push("Never mark as important");
  }
  if (properties.shouldTrash === "true") {
    actionParts.push("Delete it (Trash)");
  }
  if (properties.forwardTo) {
    actionParts.push(`Forward to ${properties.forwardTo}`);
  }
  if (properties.shouldNeverSpam === "true") {
    actionParts.push("Never send to Spam");
  }
  if (properties.shouldAlwaysMarkAsImportant === "true") {
    actionParts.push("Always mark as important");
  }
  if (properties.shouldStar === "true") {
    actionParts.push("Star it");
  }
  return actionParts.length > 0 ? actionParts.join(", ") : "(none)";
}

export function buildFilterReport(entries: FilterEntry[]): string {
  let report = "# The following filters are applied to all incoming mail:\n\n";
  let filterNum = 1;
  const filterBlocks: string[] = [];

  for (const entry of entries) {
    const properties = entry.properties;
    const matchParts: string[] = [];
    if (properties.from) {
      matchParts.push(`from:${formatCondition(properties.from)}`);
    }
    if (properties.to) {
      matchParts.push(`to:${formatCondition(properties.to)}`);
    }
    if (properties.subject) {
      matchParts.push(`subject:${formatCondition(properties.subject)}`);
    }
    if (properties.hasTheWord) {
      matchParts.push(`has:${formatCondition(properties.hasTheWord)}`);
    }
    if (properties.doesNotHaveTheWord) {
      matchParts.push(`-${formatCondition(properties.doesNotHaveTheWord)}`);
    }

    const matchesStr = matchParts.length > 0 ? matchParts.join(" ") : "(none)";
    const actionsStr = formatFilterActions(properties);

    filterBlocks.push(
      `### Filter #${filterNum}\n\nMatches: ${matchesStr}\n\nActions: ${actionsStr}`
    );
    filterNum++;
  }

  report += filterBlocks.join("\n\n") + (filterBlocks.length > 0 ? "\n" : "");
  return report;
}

export function filterEntriesBySearch(entries: FilterEntry[], searchTerm: string) {
  if (!searchTerm.trim()) {
    return entries.map((entry, idx) => ({ entry, originalIdx: idx }));
  }
  const query = searchTerm.toLowerCase();
  return entries
    .map((entry, idx) => ({ entry, originalIdx: idx }))
    .filter(({ entry }) => {
      return (
        entry.id.toLowerCase().includes(query) ||
        Object.values(entry.properties).some((val) => val.toLowerCase().includes(query))
      );
    });
}

export function applyPropertyChange(
  entries: FilterEntry[],
  selectedIdx: number,
  name: string,
  val: string,
  now: Date = new Date(),
): FilterEntry[] {
  const updatedEntries = [...entries];
  const updatedProperties = { ...updatedEntries[selectedIdx].properties };

  if (val === "") {
    delete updatedProperties[name];
  } else {
    updatedProperties[name] = val;
  }

  updatedEntries[selectedIdx] = {
    ...updatedEntries[selectedIdx],
    properties: updatedProperties,
    updated: now.toISOString().substring(0, 19) + "Z",
  };

  return updatedEntries;
}

export function isEmptyFilter(entry: FilterEntry): boolean {
  const ignoredKeys = new Set(["sizeOperator", "sizeUnit"]);
  return !Object.entries(entry.properties).some(
    ([key, value]) => !ignoredKeys.has(key) && Boolean(value && value.trim()),
  );
}

export function createEmptyFilter(now: Date = new Date()): FilterEntry {
  return {
    id: `tag:mail.google.com,2008:filter:z000000${now.getTime()}`,
    title: "Mail Filter",
    updated: now.toISOString().substring(0, 19) + "Z",
    categoryTerm: "filter",
    properties: {
      sizeOperator: "s_sl",
      sizeUnit: "s_smb",
    },
  };
}

export function parseInsertPosition(
  input: string | null,
  length: number,
): number | "cancel" | "invalid" {
  if (input === null) return "cancel";
  const trimmed = input.trim();
  if (trimmed === "") return "cancel";
  const parsedNum = parseInt(trimmed, 10);
  if (isNaN(parsedNum) || parsedNum < 1 || parsedNum > length) return "invalid";
  return parsedNum - 1;
}

export function insertFilterAt(
  entries: FilterEntry[],
  entry: FilterEntry,
  targetIdx: number,
): FilterEntry[] {
  const updated = [...entries];
  updated.splice(targetIdx, 0, entry);
  return updated;
}

export function duplicateFilterAt(
  entries: FilterEntry[],
  idx: number,
  now: Date = new Date(),
): { entries: FilterEntry[]; selectedIdx: number } {
  const source = entries[idx];
  const duplicated: FilterEntry = {
    ...source,
    id: `tag:mail.google.com,2008:filter:z000000${now.getTime()}`,
    updated: now.toISOString().substring(0, 19) + "Z",
    properties: { ...source.properties },
  };
  const updated = [...entries];
  updated.splice(idx + 1, 0, duplicated);
  return { entries: updated, selectedIdx: idx + 1 };
}

export function deleteFilterAt(
  entries: FilterEntry[],
  idx: number,
  selectedIdx: number | null,
): { entries: FilterEntry[]; selectedIdx: number | null } {
  const updated = entries.filter((_, i) => i !== idx);
  let nextSelected = selectedIdx;
  if (selectedIdx === idx) {
    nextSelected = updated.length > 0 ? 0 : null;
  } else if (selectedIdx !== null && selectedIdx > idx) {
    nextSelected = selectedIdx - 1;
  }
  return { entries: updated, selectedIdx: nextSelected };
}

export function moveFilter(
  entries: FilterEntry[],
  idx: number,
  direction: "up" | "down",
  selectedIdx: number | null,
): { entries: FilterEntry[]; selectedIdx: number | null } | null {
  if (direction === "up" && idx === 0) return null;
  if (direction === "down" && idx === entries.length - 1) return null;
  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  const updated = [...entries];
  const temp = updated[idx];
  updated[idx] = updated[swapWith];
  updated[swapWith] = temp;

  let nextSelected = selectedIdx;
  if (selectedIdx === idx) nextSelected = swapWith;
  else if (selectedIdx === swapWith) nextSelected = idx;
  return { entries: updated, selectedIdx: nextSelected };
}

export function moveFilterToExtreme(
  entries: FilterEntry[],
  idx: number,
  direction: "top" | "bottom",
  selectedIdx: number | null,
): { entries: FilterEntry[]; selectedIdx: number | null } | null {
  if (direction === "top" && idx === 0) return null;
  if (direction === "bottom" && idx === entries.length - 1) return null;
  const targetIdx = direction === "top" ? 0 : entries.length - 1;
  const updated = dragReorder(entries, idx, targetIdx);

  let nextSelected = selectedIdx;
  if (selectedIdx === idx) {
    nextSelected = targetIdx;
  } else if (selectedIdx !== null) {
    if (direction === "top" && selectedIdx < idx) {
      nextSelected = selectedIdx + 1;
    } else if (direction === "bottom" && selectedIdx > idx) {
      nextSelected = selectedIdx - 1;
    }
  }
  return { entries: updated, selectedIdx: nextSelected };
}

export function dragReorder(
  entries: FilterEntry[],
  fromIdx: number,
  toIdx: number,
): FilterEntry[] {
  const updated = [...entries];
  const [draggedItem] = updated.splice(fromIdx, 1);
  updated.splice(toIdx, 0, draggedItem);
  return updated;
}

export function shouldIgnorePointerDown(target: HTMLElement): boolean {
  return (
    target.tagName === "BUTTON" ||
    Boolean(target.closest(".entry-actions")) ||
    Boolean(target.closest(".sort-actions")) ||
    Boolean(target.closest(".sort-btn")) ||
    Boolean(target.closest(".badge-from")) ||
    target.tagName === "INPUT" ||
    target.tagName === "SELECT" ||
    Boolean(target.closest(".icon-btn"))
  );
}

export function computeFilterHash(properties: Record<string, string>): string {
  const parts: string[] = [];
  const sortedKeys = Object.keys(properties).sort();
  for (const k of sortedKeys) {
    const val = properties[k]?.trim();
    if (val) {
      parts.push(`${k}=${val}`);
    }
  }
  return parts.join(";");
}

export function findDuplicateFilters(entries: FilterEntry[]): Map<string, number[]> {
  const hashMap = new Map<string, number[]>();
  entries.forEach((entry, idx) => {
    const hash = computeFilterHash(entry.properties);
    const existing = hashMap.get(hash);
    if (existing) {
      existing.push(idx + 1);
    } else {
      hashMap.set(hash, [idx + 1]);
    }
  });

  const duplicates = new Map<string, number[]>();
  for (const [hash, indexes] of hashMap.entries()) {
    if (indexes.length > 1) {
      duplicates.set(hash, indexes);
    }
  }
  return duplicates;
}

