import { fireEvent, render, screen } from "@testing-library/react";
import { FromBadge, scrollOverflowHorizontally } from "./FromBadge";

describe("FromBadge", () => {
  it("renders a horizontally scrollable from value", () => {
    const { container } = render(
      <FromBadge value="very-long-sender@example.com OR other@example.com" />,
    );

    expect(screen.getByText("From: very-long-sender@example.com OR other@example.com")).toBeInTheDocument();
    expect(container.querySelector(".badge-from")).not.toBeNull();
    expect(container.querySelector(".badge-from-value")).toHaveTextContent(
      "From: very-long-sender@example.com OR other@example.com",
    );
  });

  it("maps vertical wheel movement onto horizontal scroll when the value overflows", () => {
    const { container } = render(<FromBadge value="aaaaaaaaaaaaaaaaaaaaaaaa" />);
    const valueEl = container.querySelector(".badge-from-value") as HTMLSpanElement;

    Object.defineProperty(valueEl, "scrollWidth", { configurable: true, value: 400 });
    Object.defineProperty(valueEl, "clientWidth", { configurable: true, value: 100 });
    valueEl.scrollLeft = 0;

    fireEvent.wheel(valueEl, { deltaY: 40, deltaX: 0 });
    expect(valueEl.scrollLeft).toBe(40);
  });

  it("prefers deltaX and does not scroll when the value already fits", () => {
    const { container, unmount } = render(<FromBadge value="short@example.com" />);
    const valueEl = container.querySelector(".badge-from-value") as HTMLSpanElement;

    Object.defineProperty(valueEl, "scrollWidth", { configurable: true, value: 80 });
    Object.defineProperty(valueEl, "clientWidth", { configurable: true, value: 80 });
    valueEl.scrollLeft = 0;

    const ignored = new WheelEvent("wheel", { deltaY: 30, deltaX: 0, cancelable: true });
    valueEl.dispatchEvent(ignored);
    expect(valueEl.scrollLeft).toBe(0);
    expect(ignored.defaultPrevented).toBe(false);

    Object.defineProperty(valueEl, "scrollWidth", { configurable: true, value: 400 });
    Object.defineProperty(valueEl, "clientWidth", { configurable: true, value: 100 });
    const scrolled = new WheelEvent("wheel", { deltaY: 10, deltaX: 25, cancelable: true });
    valueEl.dispatchEvent(scrolled);
    expect(valueEl.scrollLeft).toBe(25);
    expect(scrolled.defaultPrevented).toBe(true);

    unmount();
  });
});

describe("scrollOverflowHorizontally", () => {
  function makeEl(scrollWidth: number, clientWidth: number, scrollLeft: number) {
    return {
      scrollWidth,
      clientWidth,
      scrollLeft,
    } as HTMLElement;
  }

  it("does nothing when content fits", () => {
    const el = makeEl(100, 100, 0);
    expect(scrollOverflowHorizontally(el, 0, 30)).toBe(false);
    expect(el.scrollLeft).toBe(0);
  });

  it("scrolls with vertical delta and clamps to bounds", () => {
    const el = makeEl(200, 100, 0);
    expect(scrollOverflowHorizontally(el, 0, 50)).toBe(true);
    expect(el.scrollLeft).toBe(50);

    expect(scrollOverflowHorizontally(el, 0, 500)).toBe(true);
    expect(el.scrollLeft).toBe(100);

    expect(scrollOverflowHorizontally(el, 0, 10)).toBe(false);
    expect(el.scrollLeft).toBe(100);
  });

  it("uses deltaX when present and clamps scrolling backward to zero", () => {
    const el = makeEl(200, 100, 20);
    expect(scrollOverflowHorizontally(el, 15, 99)).toBe(true);
    expect(el.scrollLeft).toBe(35);

    expect(scrollOverflowHorizontally(el, 0, -400)).toBe(true);
    expect(el.scrollLeft).toBe(0);
    expect(scrollOverflowHorizontally(el, 0, -10)).toBe(false);
  });
});
