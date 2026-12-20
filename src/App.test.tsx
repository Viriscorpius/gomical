// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, it, expect } from "vitest";
import {
  render,
  screen,
  cleanup,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./main";
import { PickupBanner } from "./PickupBanner";
import { bundledSchedule } from "./data";
import { areaId, categories } from "./model";
afterEach(cleanup);
describe("collection banner", () => {
  it("shows today's pickup and swipes to the first pickup after today", () => {
    render(
      <PickupBanner
        schedule={bundledSchedule(areaId)}
        today="2026-12-12"
        selected={categories.map((category) => category.id)}
        ja={false}
      />,
    );
    const banner = screen.getByRole("region", { name: "Collection banner" });
    const swipeArea = banner.querySelector(".pickup-banner")!;
    const todayDot = within(banner).getByRole("button", { name: "Show Today" });
    const nextDot = within(banner).getByRole("button", { name: "Show Up next" });
    expect(todayDot.getAttribute("aria-pressed")).toBe("true");
    expect(
      within(banner).getByRole("heading", { name: "Plastic packaging" }),
    ).toBeTruthy();
    fireEvent.touchStart(swipeArea, {
      touches: [{ clientX: 280, clientY: 80 }],
    });
    fireEvent.touchEnd(swipeArea, {
      changedTouches: [{ clientX: 255, clientY: 180 }],
    });
    expect(
      within(banner).getByRole("heading", { name: "Plastic packaging" }),
    ).toBeTruthy();
    fireEvent.touchStart(swipeArea, {
      touches: [{ clientX: 280, clientY: 80 }],
    });
    fireEvent.touchEnd(swipeArea, {
      changedTouches: [{ clientX: 100, clientY: 85 }],
    });
    expect(
      within(banner).getByRole("heading", { name: "General garbage" }),
    ).toBeTruthy();
    expect(
      within(banner).queryByRole("heading", { name: "Plastic packaging" }),
    ).toBeNull();
    expect(nextDot.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(todayDot);
    expect(todayDot.getAttribute("aria-pressed")).toBe("true");
    expect(
      within(banner).getByRole("heading", { name: "Plastic packaging" }),
    ).toBeTruthy();
  });
});

describe("citywide dashboard interactions", () => {
  it("opens without IndexedDB and switches from Morofuku to another area", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      screen.getByRole("button", { name: /YOUR COLLECTION AREA/ }),
    );
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(
      within(dialog).getByLabelText("Neighbourhood"),
      "中垣内",
    );
    const chome = within(dialog).getByLabelText("Chome / locality");
    const option = within(chome).getByRole("option", {
      name: "7丁目 / 7-chome",
    }) as HTMLOptionElement;
    await user.selectOptions(chome, option.value);
    await user.click(
      within(dialog).getByRole("button", { name: "Use this address" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: /YOUR COLLECTION AREA/ }).textContent,
    ).toContain("Nakagaito 7-chome");
    await user.click(
      screen.getByRole("button", { name: "View source & verification" }),
    );
    expect(screen.getByRole("dialog").textContent).toContain("中垣内7丁目");
  });
  it("searches Japanese addresses and exposes unverified areas honestly", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      screen.getByRole("button", { name: /YOUR COLLECTION AREA/ }),
    );
    const dialog = screen.getByRole("dialog");
    await user.type(
      within(dialog).getByLabelText("Search or paste a Daito address"),
      "三洋町",
    );
    await user.click(
      within(dialog).getByRole("button", { name: /三洋町.*Sanyocho/ }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Use this address" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(
          "No verified household schedule for this address. Contact Daito City Environment Office: 072-870-9265.",
        ),
      ).toBeTruthy(),
    );
    expect(screen.getByText("Verification pending")).toBeTruthy();
  });
  it("preserves explicit east/west selection and supports the calendar toggle", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      screen.getByRole("button", { name: /YOUR COLLECTION AREA/ }),
    );
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(
      within(dialog).getByLabelText("Neighbourhood"),
      "新町",
    );
    const side = within(dialog).getByLabelText(
      "Shopping-street side (required)",
    );
    const east = within(side).getByRole("option", {
      name: "East side",
    }) as HTMLOptionElement;
    await user.selectOptions(side, east.value);
    await user.click(
      within(dialog).getByRole("button", { name: "Use this address" }),
    );
    expect(
      screen.getByRole("button", { name: /YOUR COLLECTION AREA/ }).textContent,
    ).toContain("east side");
    await user.click(screen.getByRole("button", { name: "Calendar" }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("SUN")).toBeTruthy();
  });
});
