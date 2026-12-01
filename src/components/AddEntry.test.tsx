import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddEntry } from "./AddEntry";

afterEach(() => {
  cleanup();
});

describe("ADD-01 compose mode", () => {
  it("clicking add then Task switches to focused input", async () => {
    const user = userEvent.setup();
    render(<AddEntry listName="Daily" onAddTask={vi.fn()} onAddNote={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Task" }));
    const input = screen.getByRole("textbox", { name: /new task/i });
    expect(input).toHaveFocus();
  });

  it("selecting Note calls onAddNote", async () => {
    const user = userEvent.setup();
    const onAddNote = vi.fn();
    render(<AddEntry listName="Daily" onAddTask={vi.fn()} onAddNote={onAddNote} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    expect(onAddNote).toHaveBeenCalledTimes(1);
  });
});

describe("ADD-02 / ADD-03 / ADD-04 interactions", () => {
  it("Enter submits non-empty text and leaves compose mode", async () => {
    const user = userEvent.setup();
    const onAddTask = vi.fn();
    render(<AddEntry listName="Daily" onAddTask={onAddTask} onAddNote={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Task" }));
    await user.type(screen.getByRole("textbox"), "Buy milk{Enter}");

    expect(onAddTask).toHaveBeenCalledWith("Buy milk");
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
  });

  it("Enter on empty does not call onAddTask and leaves compose mode", async () => {
    const user = userEvent.setup();
    const onAddTask = vi.fn();
    render(<AddEntry listName="Daily" onAddTask={onAddTask} onAddNote={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Task" }));
    await user.type(screen.getByRole("textbox"), "{Enter}");

    expect(onAddTask).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
  });

  it("Esc cancels without submitting", async () => {
    const user = userEvent.setup();
    const onAddTask = vi.fn();
    render(<AddEntry listName="Daily" onAddTask={onAddTask} onAddNote={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Task" }));
    await user.type(screen.getByRole("textbox"), "draft{Escape}");

    expect(onAddTask).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
  });
});

describe("ADD-05 length guard in UI", () => {
  it("keeps compose mode and shows error when over limit", async () => {
    const user = userEvent.setup();
    const onAddTask = vi.fn();
    render(<AddEntry listName="Daily" onAddTask={onAddTask} onAddNote={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Task" }));
    const input = screen.getByRole("textbox");
    const tooLong = "a".repeat(501);
    await user.click(input);
    await user.paste(tooLong);
    await user.keyboard("{Enter}");

    expect(onAddTask).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/500/i);
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });
});
