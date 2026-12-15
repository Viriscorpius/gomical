// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  act,
} from "@testing-library/react";
import { DailyPickupReminder, morningPickups } from "./DailyPickupReminder";
import { bundledSchedule } from "./data";
import { areaId } from "./model";

const schedule = bundledSchedule(areaId);
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-12T08:00:00+09:00"));
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("morning collection reminders", () => {
  it("uses the Japan date and the midnight-inclusive, 10-am-exclusive window", () => {
    expect(morningPickups(schedule, new Date("2026-12-11T14:59:59Z"))).toEqual(
      [],
    );
    expect(
      morningPickups(schedule, new Date("2026-12-11T15:00:00Z")).map(
        (c) => c.id,
      ),
    ).toEqual(["plastic"]);
    expect(
      morningPickups(schedule, new Date("2026-12-12T00:59:59Z")),
    ).toHaveLength(1);
    expect(morningPickups(schedule, new Date("2026-12-12T01:00:00Z"))).toEqual(
      [],
    );
  });
  it("does not invent reminders on noncollection or unreviewed days", () => {
    expect(
      morningPickups(schedule, new Date("2026-12-13T08:00:00+09:00")),
    ).toEqual([]);
    expect(morningPickups({ ...schedule, coverage: null })).toEqual([]);
    expect(
      morningPickups(schedule, new Date("2027-12-12T08:00:00+09:00")),
    ).toEqual([]);
  });
  it("shows again on each reopening and reload, even after an earlier daily reminder", () => {
    localStorage.setItem(`gomical:pickup-reminder:${areaId}`, "2026-12-12");
    const app = render(
      <React.StrictMode>
        <DailyPickupReminder schedule={schedule} ja={false} enabled />
      </React.StrictMode>,
    );
    expect(screen.getByRole("dialog").textContent).toContain(
      "Plastic packaging",
    );
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent(window, new Event("focus"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    app.unmount();
    render(<DailyPickupReminder schedule={schedule} ja={false} enabled />);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("stays dismissed while using the app, then reappears when returning from the background", () => {
    render(<DailyPickupReminder schedule={schedule} ja={false} enabled />);
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByRole("dialog")).toBeNull();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.queryByRole("dialog")).toBeNull();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("waits for saved address and schedule readiness", () => {
    const app = render(
      <DailyPickupReminder schedule={schedule} ja={false} enabled={false} />,
    );
    expect(localStorage.length).toBe(0);
    app.rerender(
      <DailyPickupReminder schedule={schedule} ja={false} enabled />,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("dismisses at 10 am and checks the new date when an app resumes", () => {
    vi.setSystemTime(new Date("2026-12-12T09:59:59+09:00"));
    render(<DailyPickupReminder schedule={schedule} ja={false} enabled />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent(window, new Event("focus"));
    fireEvent(window, new Event("pageshow"));
    expect(screen.queryByRole("dialog")).toBeNull();
    vi.setSystemTime(new Date("2026-12-15T08:00:00+09:00"));
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("dialog").textContent).toContain("General garbage");
  });
  it("shows every category collected today and supports Japanese", () => {
    const multi = {
      ...schedule,
      records: [
        ...schedule.records,
        {
          ...schedule.records[0],
          date: "2026-12-12",
          category_id: "pet" as const,
        },
      ],
    };
    render(<DailyPickupReminder schedule={multi} ja enabled />);
    expect(screen.getByRole("dialog").textContent).toContain(
      "プラスチック製容器包装",
    );
    expect(screen.getByRole("dialog").textContent).toContain("ペットボトル");
  });
  it("leaves the regular browser view alone", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    render(<DailyPickupReminder schedule={schedule} ja={false} enabled />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
