// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, it, expect } from "vitest";
import {
  render,
  screen,
  cleanup,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./main";
afterEach(cleanup);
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
    await user.click(
      screen.getByRole("button", { name: "Calendar" }),
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("SUN")).toBeTruthy();
  });
});
