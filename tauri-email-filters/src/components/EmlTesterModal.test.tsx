import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { EmlTesterModal } from "./EmlTesterModal";
import { alice, bob } from "../test/fixtures";
import * as emlParser from "../lib/emlParser";
import type { FilterEntry } from "../xmlService";

const richFilter: FilterEntry = {
  id: "tag:mail.google.com,2008:filter:rich",
  title: "Mail Filter",
  updated: "2026-01-03T00:00:00Z",
  categoryTerm: "filter",
  properties: {
    from: "alice@example.com",
    label: "Work",
    shouldArchive: "true",
    shouldMarkAsRead: "true",
    shouldNeverMarkAsImportant: "true",
    shouldTrash: "true",
    forwardTo: "ops@example.com",
  },
};

const SAMPLE_EML = [
  "From: alice@example.com",
  "To: bob@example.com",
  "Cc: team@example.com",
  "Subject: Invoice 2026",
  "Date: Tue, 24 Nov 2026",
  "",
  "Please pay the attached invoice.",
].join("\n");

function mockInvokeEml(content = SAMPLE_EML, path: string | null = "C:\\\\mail\\\\note.eml") {
  (invoke as jest.Mock).mockImplementation(async (cmd: string) => {
    if (cmd === "select_eml_file") return path;
    if (cmd === "read_eml_file") return content;
    throw new Error(`unexpected ${cmd}`);
  });
}

function mockFileReader(result: string | ArrayBuffer | null) {
  class MockReader {
    result: string | ArrayBuffer | null = null;
    onload: ((ev: { target: MockReader }) => void) | null = null;
    readAsText() {
      this.result = result;
      this.onload?.({ target: this });
    }
  }
  Object.defineProperty(window, "FileReader", { writable: true, configurable: true, value: MockReader });
}

describe("EmlTesterModal", () => {
  it("does not render when closed", () => {
    const { container } = render(
      <EmlTesterModal isOpen={false} onClose={jest.fn()} entries={[alice]} isTauriApp />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("loads an eml via Tauri, shows details, actions, and jumps to a filter", async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onSelectFilter = jest.fn();
    mockInvokeEml();

    render(
      <EmlTesterModal
        isOpen
        onClose={onClose}
        entries={[richFilter, bob]}
        isTauriApp
        onSelectFilter={onSelectFilter}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));

    await waitFor(() => {
      expect(screen.getByText("note.eml")).toBeInTheDocument();
    });
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("team@example.com")).toBeInTheDocument();
    expect(screen.getByText("Invoice 2026")).toBeInTheDocument();
    expect(screen.getByText("Tue, 24 Nov 2026")).toBeInTheDocument();
    expect(screen.getByText(/2 of 2 filters match this email/)).toBeInTheDocument();
    expect(screen.getAllByText("Label: Work").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Archive").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mark Read").length).toBeGreaterThan(0);
    expect(screen.getByText("Never Important")).toBeInTheDocument();
    expect(screen.getAllByText("Trash").length).toBeGreaterThan(0);
    expect(screen.getByText("Forward to: ops@example.com")).toBeInTheDocument();
    expect(screen.getByText("No-Important")).toBeInTheDocument();
    expect(screen.getByText("Forward: ops@example.com")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Preview Message Body/ }));
    expect(screen.getByText("Please pay the attached invoice.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Hide Message Body/ }));
    expect(screen.queryByText("Please pay the attached invoice.")).not.toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /Jump to Filter/ })[0]);
    expect(onSelectFilter).toHaveBeenCalledWith(0);
    expect(onClose).toHaveBeenCalled();
  });

  it("uses a fallback filename and empty field placeholders, and reports no matches", async () => {
    const user = userEvent.setup();
    mockInvokeEml("From:\nTo:\nSubject:\n\n", "/");

    render(
      <EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp />,
    );

    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));
    await waitFor(() => expect(screen.getByText("email.eml")).toBeInTheDocument());
    expect(screen.getAllByText("(empty)").length).toBeGreaterThan(0);
    expect(screen.getByText("(no subject)")).toBeInTheDocument();
    expect(screen.getByText(/No filters match this email/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Jump to Filter/ })).not.toBeInTheDocument();
  });

  it("ignores a cancelled Tauri file picker", async () => {
    const user = userEvent.setup();
    mockInvokeEml(SAMPLE_EML, null);

    render(<EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp />);
    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));
    expect(screen.getByText(/drag and drop an \.eml file here/)).toBeInTheDocument();
    expect(screen.queryByText("Loaded:")).not.toBeInTheDocument();
  });

  it("shows an error when Tauri file selection fails", async () => {
    const user = userEvent.setup();
    (invoke as jest.Mock).mockRejectedValue(new Error("picker down"));

    render(<EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp />);
    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));
    await waitFor(() => {
      expect(screen.getByText(/Error opening file: picker down/)).toBeInTheDocument();
    });
  });

  it("shows a parse error when the eml cannot be processed", async () => {
    const user = userEvent.setup();
    mockInvokeEml();
    jest.spyOn(emlParser, "parseEml").mockImplementation(() => {
      throw new Error("corrupt");
    });

    render(<EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp />);
    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));
    await waitFor(() => {
      expect(screen.getByText(/Failed to parse EML file: corrupt/)).toBeInTheDocument();
    });
  });

  it("clicks the hidden input in browser mode and loads an uploaded file", async () => {
    const user = userEvent.setup();
    mockFileReader(SAMPLE_EML);

    render(
      <EmlTesterModal isOpen onClose={jest.fn()} entries={[richFilter]} isTauriApp={false} />,
    );

    const hidden = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = jest.spyOn(hidden, "click").mockImplementation(() => {});
    await user.click(screen.getByRole("button", { name: /Select \.eml File/ }));
    expect(clickSpy).toHaveBeenCalled();

    const file = new File([SAMPLE_EML], "browser.eml", { type: "message/rfc822" });
    fireEvent.change(hidden, { target: { files: [file] } });

    await waitFor(() => expect(screen.getByText("browser.eml")).toBeInTheDocument());
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();

    fireEvent.change(hidden, { target: { files: [] } });
    expect(screen.getByText("browser.eml")).toBeInTheDocument();
  });

  it("loads a dropped eml file and ignores empty drops", async () => {
    mockFileReader(SAMPLE_EML);
    render(<EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp={false} />);

    const modal = document.querySelector(".eml-tester-modal") as HTMLElement;
    fireEvent.dragOver(modal);

    fireEvent.drop(modal, { dataTransfer: { files: [] } });
    expect(screen.getByText(/drag and drop an \.eml file here/)).toBeInTheDocument();

    const file = new File([SAMPLE_EML], "dropped.eml", { type: "message/rfc822" });
    fireEvent.drop(modal, { dataTransfer: { files: [file] } });
    await waitFor(() => expect(screen.getByText("dropped.eml")).toBeInTheDocument());
  });

  it("skips empty FileReader results", async () => {
    mockFileReader("");
    render(<EmlTesterModal isOpen onClose={jest.fn()} entries={[alice]} isTauriApp={false} />);
    const modal = document.querySelector(".eml-tester-modal") as HTMLElement;
    fireEvent.drop(modal, {
      dataTransfer: { files: [new File(["x"], "empty.eml", { type: "text/plain" })] },
    });
    expect(screen.queryByText("empty.eml")).not.toBeInTheDocument();
  });

  it("closes from the header, footer, and backdrop", async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(
      <EmlTesterModal isOpen onClose={onClose} entries={[alice]} isTauriApp />,
    );

    await user.click(screen.getByTitle("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    fireEvent.click(document.querySelector(".eml-tester-modal") as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });
});
