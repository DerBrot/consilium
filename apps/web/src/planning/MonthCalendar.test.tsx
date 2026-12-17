import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { isoDate, monthGrid, MonthCalendar, type CalendarItem } from "./MonthCalendar.js";

afterEach(cleanup);

const task = (id: string, title: string, dueDate: string): CalendarItem => ({
  id,
  projectId: "00000000-0000-4000-8000-0000000000aa",
  folderId: null,
  title,
  description: "",
  status: "todo",
  assigneeIds: [],
  dueDate,
  position: 0,
  createdBy: "00000000-0000-4000-8000-000000000001",
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
  projectName: "Website",
  canEdit: true,
});

describe("monthGrid", () => {
  it("shows six weeks starting on a Monday", () => {
    const days = monthGrid(new Date(2027, 0, 1)); // 1 Jan 2027 is a Friday
    expect(days).toHaveLength(42);
    expect(isoDate(days[0]!)).toBe("2026-12-28");
    expect(days[0]!.getDay()).toBe(1);
    expect(isoDate(days[41]!)).toBe("2027-02-07");
  });
});

describe("MonthCalendar", () => {
  it("puts tasks on their due day, folds busy days and opens tasks", () => {
    const onOpen = vi.fn();
    const tasks = [
      task("a", "Logo", "2027-01-15"),
      ...["One", "Two", "Three", "Four"].map((t, i) => task(`b${i}`, t, "2027-01-20")),
    ];
    render(
      <MonthCalendar
        month={new Date(2027, 0, 1)}
        onMonth={() => {}}
        tasks={tasks}
        showProject
        onOpen={onOpen}
        onMove={() => {}}
      />,
    );
    const fifteenth = screen.getByRole("gridcell", { name: /January 15/ });
    fireEvent.click(within(fifteenth).getByRole("button", { name: /Logo/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));

    const twentieth = screen.getByRole("gridcell", { name: /January 20/ });
    expect(within(twentieth).queryByText("Four")).toBeNull();
    fireEvent.click(within(twentieth).getByRole("button", { name: "+1 more" }));
    expect(within(twentieth).getByText("Four")).toBeTruthy();
  });

  it("moves between months", () => {
    const onMonth = vi.fn();
    render(
      <MonthCalendar
        month={new Date(2027, 0, 1)}
        onMonth={onMonth}
        tasks={[]}
        onOpen={() => {}}
        onMove={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onMonth.mock.calls[0]![0].getMonth()).toBe(1);
  });
});
