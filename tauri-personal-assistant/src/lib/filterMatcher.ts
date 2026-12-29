export interface MatchTerm {
  text: string;
  isNegative: boolean;
}

export interface FilterEntry {
  id: string;
  title: string;
  properties: Record<string, string>;
}

export interface FilterMatchResult {
  matched: boolean;
  filterId: string;
  filterTitle: string;
  reasons: string[];
  actions: string[];
  properties: Record<string, string>;
}

export interface EmailFilterData {
  file: string;
  available_files: string[];
  content: string;
}

/**
 * Parses a query string into groups of OR branches, each containing AND terms.
 * Handles exact phrases in quotes, leading minus sign for negation, and `OR` logic.
 * E.g.: `ebay.com -"invoice" OR amazon` -> `[[{text: "ebay.com", isNegative: false}, {text: "invoice", isNegative: true}], [{text: "amazon", isNegative: false}]]`
 */
export function parseQueryClause(query: string): MatchTerm[][] {
  const normalized = query.trim();
  if (!normalized) return [];

  const orParts = normalized.split(/\s+OR\s+/i);
  const result: MatchTerm[][] = [];

  for (const part of orParts) {
    const terms: MatchTerm[] = [];
    const regex = /(-?)"([^"]*)"|(-?\S+)/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(part)) !== null) {
      if (match[2] !== undefined) {
        const isNeg = match[1] === "-";
        const val = match[2].trim();
        if (val) {
          terms.push({ text: val.toLowerCase(), isNegative: isNeg });
        }
      } else if (match[3] !== undefined) {
        let raw = match[3];
        const isNeg = raw.startsWith("-");
        if (isNeg) {
          raw = raw.substring(1);
        }
        raw = raw.trim();
        if (raw) {
          terms.push({ text: raw.toLowerCase(), isNegative: isNeg });
        }
      }
    }

    if (terms.length > 0) {
      result.push(terms);
    }
  }

  return result;
}

/**
 * Tests whether target text satisfies a parsed query clause.
 * The clause matches if ANY OR branch is fully satisfied (all AND terms in that branch match).
 */
export function testClause(target: string, clause: MatchTerm[][]): boolean {
  if (clause.length === 0) return true;
  const lowerTarget = target.toLowerCase();

  for (const andTerms of clause) {
    let branchMatches = true;

    for (const term of andTerms) {
      const contains = lowerTarget.includes(term.text);
      if (term.isNegative) {
        if (contains) {
          branchMatches = false;
          break;
        }
      } else {
        if (!contains) {
          branchMatches = false;
          break;
        }
      }
    }

    if (branchMatches) return true;
  }

  return false;
}

/**
 * Matches an email against a single Gmail filter entry criteria.
 */
export function matchFilter(
  email: { from: string; to?: string; subject: string; snippet?: string },
  filter: FilterEntry
): { matched: boolean; reasons: string[]; actions: string[] } {
  const props = filter.properties;
  const reasons: string[] = [];
  const actions: string[] = [];

  const hasCriteria = Boolean(
    props.from ||
    props.to ||
    props.subject ||
    props.hasTheWord ||
    props.doesNotHaveTheWord
  );

  if (!hasCriteria) {
    return { matched: false, reasons: [], actions: [] };
  }

  // 1. From rule
  if (props.from) {
    const clause = parseQueryClause(props.from);
    if (!testClause(email.from || "", clause)) {
      return { matched: false, reasons: [], actions: [] };
    }
    reasons.push(`From matches "${props.from}"`);
  }

  // 2. To rule
  if (props.to) {
    const clause = parseQueryClause(props.to);
    if (!testClause(email.to || "", clause)) {
      return { matched: false, reasons: [], actions: [] };
    }
    reasons.push(`To matches "${props.to}"`);
  }

  // 3. Subject rule
  if (props.subject) {
    const clause = parseQueryClause(props.subject);
    if (!testClause(email.subject || "", clause)) {
      return { matched: false, reasons: [], actions: [] };
    }
    reasons.push(`Subject matches "${props.subject}"`);
  }

  // 4. hasTheWord rule (checks subject and snippet)
  if (props.hasTheWord) {
    const clause = parseQueryClause(props.hasTheWord);
    const fullText = `${email.subject || ""} ${email.snippet || ""}`;
    if (!testClause(fullText, clause)) {
      return { matched: false, reasons: [], actions: [] };
    }
    reasons.push(`Has the word "${props.hasTheWord}"`);
  }

  // 5. doesNotHaveTheWord rule
  if (props.doesNotHaveTheWord) {
    const fullText = `${email.subject || ""} ${email.snippet || ""}`.toLowerCase();
    const clause = parseQueryClause(props.doesNotHaveTheWord);
    const hasForbidden = clause.some((branch) =>
      branch.some((term) => !term.isNegative && fullText.includes(term.text))
    );
    if (hasForbidden) {
      return { matched: false, reasons: [], actions: [] };
    }
    reasons.push(`Does not have word "${props.doesNotHaveTheWord}"`);
  }

  // Gather filter actions
  if (props.label) actions.push(`Apply label: ${props.label}`);
  if (props.shouldArchive === "true") actions.push("Archive (Skip Inbox)");
  if (props.shouldMarkAsRead === "true") actions.push("Mark as read");
  if (props.shouldTrash === "true") actions.push("Delete (Move to trash)");
  if (props.shouldNeverMarkAsImportant === "true") actions.push("Never mark important");
  if (props.forwardTo) actions.push(`Forward to: ${props.forwardTo}`);

  return { matched: true, reasons, actions };
}

/**
 * Parses Gmail filter export XML text into an array of FilterEntry objects.
 */
export function parseFilterXml(xmlText: string): FilterEntry[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const entryNodes = doc.getElementsByTagName("entry");
  const entries: FilterEntry[] = [];

  for (let i = 0; i < entryNodes.length; i++) {
    const entry = entryNodes[i];
    const props: Record<string, string> = {};
    const propNodes = entry.getElementsByTagNameNS("*", "property");
    for (let j = 0; j < propNodes.length; j++) {
      const name = propNodes[j].getAttribute("name");
      const val = propNodes[j].getAttribute("value");
      if (name) {
        props[name] = val ?? "";
      }
    }
    const id = entry.getElementsByTagName("id")[0]?.textContent ?? `filter-${i}`;
    const title = entry.getElementsByTagName("title")[0]?.textContent ?? "Mail Filter";
    entries.push({ id, title, properties: props });
  }

  return entries;
}

/**
 * Evaluates a single email against an array of filters, returning all matching rules.
 */
export function evaluateEmailAgainstFilters(
  email: { from: string; to?: string; subject: string; snippet?: string },
  filters: FilterEntry[]
): FilterMatchResult[] {
  const matches: FilterMatchResult[] = [];
  for (const filter of filters) {
    const res = matchFilter(email, filter);
    if (res.matched) {
      matches.push({
        matched: true,
        filterId: filter.id,
        filterTitle: filter.title,
        reasons: res.reasons,
        actions: res.actions,
        properties: filter.properties,
      });
    }
  }
  return matches;
}
