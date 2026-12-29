import {
  parseQueryClause,
  testClause,
  matchFilter,
  parseFilterXml,
  evaluateEmailAgainstFilters,
  FilterEntry,
} from "./filterMatcher";

describe("filterMatcher", () => {
  describe("parseQueryClause", () => {
    it("returns empty array for empty or whitespace query", () => {
      expect(parseQueryClause("")).toEqual([]);
      expect(parseQueryClause("   ")).toEqual([]);
    });

    it("parses tokens and quoted phrases with negation", () => {
      const parsed = parseQueryClause('ebay.com -"invoice" -receipt');
      expect(parsed).toEqual([
        [
          { text: "ebay.com", isNegative: false },
          { text: "invoice", isNegative: true },
          { text: "receipt", isNegative: true },
        ],
      ]);
    });

    it("parses OR clauses", () => {
      const parsed = parseQueryClause('pinterest OR flickr OR "sf geek"');
      expect(parsed).toHaveLength(3);
      expect(parsed[0]).toEqual([{ text: "pinterest", isNegative: false }]);
      expect(parsed[1]).toEqual([{ text: "flickr", isNegative: false }]);
      expect(parsed[2]).toEqual([{ text: "sf geek", isNegative: false }]);
    });

    it("handles empty quoted phrases and isolated dashes gracefully", () => {
      const parsed = parseQueryClause('"" -"" -" " - foo');
      expect(parsed).toEqual([[{ text: "foo", isNegative: false }]]);
    });
  });

  describe("testClause", () => {
    it("returns true for empty clause", () => {
      expect(testClause("some text", [])).toBe(true);
    });

    it("matches positive term and respects negative term", () => {
      const clause = parseQueryClause("pinterest -newsletter");
      expect(testClause("Pinterest Recommendations", clause)).toBe(true);
      expect(testClause("Pinterest Newsletter Weekly", clause)).toBe(false);
      expect(testClause("Flickr Daily", clause)).toBe(false);
    });

    it("matches if any OR branch satisfies", () => {
      const clause = parseQueryClause("apple OR banana");
      expect(testClause("I like apples", clause)).toBe(true);
      expect(testClause("Banana split", clause)).toBe(true);
      expect(testClause("Cherry pie", clause)).toBe(false);
    });
  });

  describe("matchFilter", () => {
    it("returns false if filter has no criteria", () => {
      const blankFilter: FilterEntry = {
        id: "1",
        title: "Blank",
        properties: {},
      };
      const result = matchFilter({ from: "test@example.com", subject: "Hi" }, blankFilter);
      expect(result.matched).toBe(false);
      expect(result.reasons).toEqual([]);
    });

    it("matches from rule", () => {
      const filter: FilterEntry = {
        id: "2",
        title: "Pinterest",
        properties: {
          from: '"pinterest"',
          label: "FROM: pinterest",
          shouldArchive: "true",
          shouldMarkAsRead: "true",
          shouldTrash: "true",
          shouldNeverMarkAsImportant: "true",
          forwardTo: "archive@example.com",
        },
      };
      const match = matchFilter(
        { from: "Pinterest <recommendations@discover.pinterest.com>", subject: "Pins" },
        filter
      );
      expect(match.matched).toBe(true);
      expect(match.reasons).toContain('From matches ""pinterest""');
      expect(match.actions).toContain("Apply label: FROM: pinterest");
      expect(match.actions).toContain("Archive (Skip Inbox)");
      expect(match.actions).toContain("Mark as read");
      expect(match.actions).toContain("Delete (Move to trash)");
      expect(match.actions).toContain("Never mark important");
      expect(match.actions).toContain("Forward to: archive@example.com");

      const noMatch = matchFilter({ from: "Google <info@google.com>", subject: "Pins" }, filter);
      expect(noMatch.matched).toBe(false);
    });

    it("matches to, subject, hasTheWord, and doesNotHaveTheWord rules", () => {
      const filter: FilterEntry = {
        id: "3",
        title: "Complex Rule",
        properties: {
          to: "marc@example.com",
          subject: "invoice",
          hasTheWord: "overdue",
          doesNotHaveTheWord: "spam",
        },
      };

      const matchingEmail = {
        from: "billing@vendor.com",
        to: "marc@example.com",
        subject: "Your invoice #1234",
        snippet: "This bill is overdue for payment",
      };
      const res = matchFilter(matchingEmail, filter);
      expect(res.matched).toBe(true);
      expect(res.reasons).toHaveLength(4);

      // Fails on "to"
      expect(matchFilter({ ...matchingEmail, to: "other@example.com" }, filter).matched).toBe(false);

      // Fails on "subject"
      expect(matchFilter({ ...matchingEmail, subject: "Receipt" }, filter).matched).toBe(false);

      // Fails on "hasTheWord"
      expect(matchFilter({ ...matchingEmail, snippet: "Payment received" }, filter).matched).toBe(false);

      // Fails on "doesNotHaveTheWord" (forbidden word present)
      expect(matchFilter({ ...matchingEmail, snippet: "This bill is overdue, not spam" }, filter).matched).toBe(false);
    });

    it("handles undefined or optional email fields falling back to empty string", () => {
      const fromFilter: FilterEntry = { id: "f", title: "F", properties: { from: "test" } };
      expect(matchFilter({ from: "", subject: "" }, fromFilter).matched).toBe(false);

      const toFilter: FilterEntry = { id: "t", title: "T", properties: { to: "test" } };
      expect(matchFilter({ from: "", subject: "" }, toFilter).matched).toBe(false);

      const subjFilter: FilterEntry = { id: "s", title: "S", properties: { subject: "test" } };
      expect(matchFilter({ from: "", subject: "" }, subjFilter).matched).toBe(false);

      const wordFilter: FilterEntry = { id: "w", title: "W", properties: { hasTheWord: "test" } };
      expect(matchFilter({ from: "", subject: "" }, wordFilter).matched).toBe(false);

      const notWordFilter: FilterEntry = { id: "nw", title: "NW", properties: { doesNotHaveTheWord: "-test info" } };
      expect(matchFilter({ from: "", subject: "test" }, notWordFilter).matched).toBe(true);

      const notWordSubjectOnly: FilterEntry = { id: "nw2", title: "NW2", properties: { doesNotHaveTheWord: "forbidden" } };
      expect(matchFilter({ from: "me", subject: "hello" }, notWordSubjectOnly).matched).toBe(true);
      expect(matchFilter({ from: "me", snippet: "hello" }, notWordSubjectOnly).matched).toBe(true);
    });
  });

  describe("parseFilterXml", () => {
    it("parses XML entry nodes into FilterEntry list", () => {
      const xml = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <entry>
    <id>tag:filter:1</id>
    <title>Mail Filter 1</title>
    <apps:property name='from' value='pinterest'/>
    <apps:property name='label' value='FROM: pinterest'/>
    <apps:property name='shouldArchive' value='true'/>
  </entry>
</feed>`;

      const entries = parseFilterXml(xml);
      expect(entries).toHaveLength(1);
      expect(entries[0].id).toBe("tag:filter:1");
      expect(entries[0].title).toBe("Mail Filter 1");
      expect(entries[0].properties.from).toBe("pinterest");
      expect(entries[0].properties.label).toBe("FROM: pinterest");
      expect(entries[0].properties.shouldArchive).toBe("true");
    });

    it("handles entry nodes with missing id, missing title, property without value, or property without name", () => {
      const xml = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <entry>
    <apps:property name='subject' />
    <apps:property value='orphan' />
  </entry>
</feed>`;

      const entries = parseFilterXml(xml);
      expect(entries).toHaveLength(1);
      expect(entries[0].id).toBe("filter-0");
      expect(entries[0].title).toBe("Mail Filter");
      expect(entries[0].properties.subject).toBe("");
    });
  });

  describe("evaluateEmailAgainstFilters", () => {
    it("evaluates email against multiple filters returning all matching results", () => {
      const filters: FilterEntry[] = [
        { id: "f1", title: "Pinterest", properties: { from: "pinterest", label: "Pins" } },
        { id: "f2", title: "Flickr", properties: { from: "flickr", label: "Photos" } },
      ];

      const email = {
        from: "Pinterest <pins@pinterest.com>",
        subject: "New Pins for you",
      };

      const matches = evaluateEmailAgainstFilters(email, filters);
      expect(matches).toHaveLength(1);
      expect(matches[0].filterId).toBe("f1");
      expect(matches[0].actions).toContain("Apply label: Pins");
    });
  });
});
