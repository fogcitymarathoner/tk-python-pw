import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SortModal } from "./SortModal";
import { alice, bob } from "../test/fixtures";
import type { FilterEntry } from "../xmlService";

const charlie: FilterEntry = {
  id: "tag:mail.google.com,2008:filter:3",
  title: "Mail Filter",
  updated: "2026-01-03T00:00:00Z",
  categoryTerm: "filter",
  properties: {
    from: "charlie@example.com",
    label: "Personal",
  },
};

describe("SortModal component", () => {
  it("does not render when isOpen is false", () => {
    const { container } = render(
      <SortModal
        isOpen={false}
        onClose={jest.fn()}
        entries={[alice, bob]}
        onReorder={jest.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders when isOpen is true and displays headers, count, and filters", () => {
    render(
      <SortModal
        isOpen={true}
        onClose={jest.fn()}
        entries={[alice, bob, charlie]}
        onReorder={jest.fn()}
        initialSelectedIdx={1}
        duplicateFilterIndexes={new Set([2])}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Reorder Filters/ })).toBeInTheDocument();
    expect(screen.getByText("3 Filters")).toBeInTheDocument();
    expect(screen.getByText("From: alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("To: bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("From: charlie@example.com")).toBeInTheDocument();
    expect(screen.getByText("⚠️ Duplicate Filter")).toBeInTheDocument();

    const modalContainer = document.querySelector(".modal-container.sort-modal");
    expect(modalContainer).not.toBeNull();
  });

  it("calls onClose when Close (✕) or Done button is clicked", async () => {
    const user = userEvent.setup();
    const handleClose = jest.fn();

    const { rerender } = render(
      <SortModal
        isOpen={true}
        onClose={handleClose}
        entries={[alice, bob]}
        onReorder={jest.fn()}
      />
    );

    const closeBtn = screen.getByLabelText("Close sort modal");
    await user.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);

    handleClose.mockClear();
    rerender(
      <SortModal
        isOpen={true}
        onClose={handleClose}
        entries={[alice, bob]}
        onReorder={jest.fn()}
      />
    );

    const doneBtn = screen.getByRole("button", { name: "Done" });
    await user.click(doneBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when backdrop is clicked, but not when modal container is clicked", () => {
    const handleClose = jest.fn();
    render(
      <SortModal
        isOpen={true}
        onClose={handleClose}
        entries={[alice, bob]}
        onReorder={jest.fn()}
      />
    );

    const backdrop = screen.getByRole("dialog");
    const container = document.querySelector(".modal-container.sort-modal")!;

    // Clicking inside the modal container should not close
    fireEvent.mouseDown(container);
    fireEvent.click(container);
    expect(handleClose).not.toHaveBeenCalled();

    // Clicking the backdrop directly closes the modal
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("reorders entries via Move Up, Move Down, Move to Top, and Move to Bottom buttons", async () => {
    const user = userEvent.setup();
    const handleReorder = jest.fn();

    render(
      <SortModal
        isOpen={true}
        onClose={jest.fn()}
        entries={[alice, bob, charlie]}
        onReorder={handleReorder}
      />
    );

    // Test Move Down on alice (idx 0)
    const moveDownAlice = screen.getByLabelText("Move filter #1 down");
    await user.click(moveDownAlice);
    expect(handleReorder).toHaveBeenLastCalledWith([bob, alice, charlie], 1);

    // Test Move to Bottom on alice (idx 0)
    const moveToBottomAlice = screen.getByLabelText("Move filter #1 to bottom");
    await user.click(moveToBottomAlice);
    expect(handleReorder).toHaveBeenLastCalledWith([bob, charlie, alice], 2);

    // Test Move Up on charlie (idx 2)
    const moveUpCharlie = screen.getByLabelText("Move filter #3 up");
    await user.click(moveUpCharlie);
    expect(handleReorder).toHaveBeenLastCalledWith([alice, charlie, bob], 1);

    // Test Move to Top on charlie (idx 2)
    const moveToTopCharlie = screen.getByLabelText("Move filter #3 to top");
    await user.click(moveToTopCharlie);
    expect(handleReorder).toHaveBeenLastCalledWith([charlie, alice, bob], 0);
  });

  it("supports pointer-based live drag and drop reordering", () => {
    const handleReorder = jest.fn();
    render(
      <SortModal
        isOpen={true}
        onClose={jest.fn()}
        entries={[alice, bob, charlie]}
        onReorder={handleReorder}
      />
    );

    const row0 = document.getElementById("sort-item-0")!;
    const row2 = document.getElementById("sort-item-2")!;

    // Start dragging row0
    fireEvent.pointerDown(row0);
    expect(row0).toHaveClass("dragging");

    // Drag over row2
    fireEvent.pointerEnter(row2);
    expect(handleReorder).toHaveBeenCalledWith([bob, charlie, alice], 2);

    // Release drag
    fireEvent.pointerUp(row2);
    expect(row0).not.toHaveClass("dragging");

    // Global pointerup also terminates dragging
    fireEvent.pointerDown(row0);
    fireEvent.pointerUp(window);
    expect(row0).not.toHaveClass("dragging");
  });

  it("scrolls initialSelectedIdx into view on open", () => {
    const scrollMock = jest.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollMock;
    jest.useFakeTimers();

    render(
      <SortModal
        isOpen={true}
        onClose={jest.fn()}
        entries={[alice, bob, charlie]}
        onReorder={jest.fn()}
        initialSelectedIdx={1}
      />
    );

    jest.advanceTimersByTime(100);
    expect(scrollMock).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
    jest.useRealTimers();
  });
});
