import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { SearchBox } from "./SearchBox";
import { RECENT_SEARCHES_KEY, saveRecentSearches } from "../lib/recentSearches";

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <SearchBox value={value} onChange={setValue} />;
}

describe("SearchBox recent searches", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows a chip as soon as the user types and lets them pick it again", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByText("Recent searches")).toBeInTheDocument();
    expect(screen.getByText("None yet")).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Search filters/);
    await user.type(input, "invoice");
    expect(screen.getByRole("button", { name: "Recent search: invoice" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear recent searches" })).toBeInTheDocument();

    await user.click(screen.getByTitle("Clear search"));
    expect(input).toHaveValue("");
    expect(screen.getByRole("button", { name: "Recent search: invoice" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Recent search: invoice" }));
    expect(input).toHaveValue("invoice");
  });

  it("saves on Enter and blur and keeps chips visible", async () => {
    const user = userEvent.setup();
    saveRecentSearches(["alice"]);
    render(<Harness />);

    expect(screen.getByRole("button", { name: "Recent search: alice" })).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Search filters/);
    await user.type(input, "work{Enter}");
    expect(screen.getByRole("button", { name: "Recent search: work" })).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "label");
    fireEvent.blur(input);
    expect(screen.getByRole("button", { name: "Recent search: label" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]")[0]).toBe("label");
  });

  it("clears recent searches from the visible control", async () => {
    const user = userEvent.setup();
    saveRecentSearches(["invoice"]);
    render(<Harness />);

    expect(screen.getByRole("button", { name: "Clear recent searches" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear recent searches" }));
    expect(localStorage.getItem(RECENT_SEARCHES_KEY)).toBeNull();
    expect(screen.getByText("None yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear recent searches" })).not.toBeInTheDocument();
  });

  it("does not persist blank searches", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByPlaceholderText(/Search filters/);
    await user.type(input, "   {Enter}");
    expect(localStorage.getItem(RECENT_SEARCHES_KEY)).toBeNull();
    expect(screen.getByText("None yet")).toBeInTheDocument();
  });

  it("does not duplicate the current recent when persisting the same term", async () => {
    saveRecentSearches(["invoice"]);
    render(<Harness initial="invoice" />);
    fireEvent.blur(screen.getByPlaceholderText(/Search filters/));
    expect(JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]")).toEqual(["invoice"]);
  });
});
