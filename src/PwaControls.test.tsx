// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PwaControls } from "./PwaControls";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("PWA installation", () => {
  it("offers Apple and Android instructions without a native install event", async () => {
    render(<PwaControls ja={false} />);
    await userEvent.click(screen.getByText("Install GomiCal"));
    expect(screen.getByText(/iPhone \/ iPad:.*Safari/)).toBeTruthy();
    expect(screen.getByText(/Android:.*Chrome/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Install app" })).toBeNull();
  });

  it("uses the browser install offer and removes it after installation", async () => {
    render(<PwaControls ja={false} />);
    const prompt = vi.fn().mockResolvedValue(undefined);
    const offer = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      {
        prompt,
        userChoice: Promise.resolve({ outcome: "accepted" }),
      },
    );
    fireEvent(window, offer);
    expect(offer.defaultPrevented).toBe(true);
    await userEvent.click(screen.getByText("Install GomiCal"));
    await userEvent.click(screen.getByRole("button", { name: "Install app" }));
    await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
    fireEvent(window, new Event("appinstalled"));
    expect(screen.queryByText("Install GomiCal")).toBeNull();
  });

  it("hides installation help in an installed Apple web app", () => {
    vi.stubGlobal("navigator", { standalone: true });
    render(<PwaControls ja />);
    expect(screen.queryByText("GomiCalをインストール")).toBeNull();
  });

  it("registers within the repository path and offers a waiting update", async () => {
    vi.stubEnv("PROD", true);
    vi.stubEnv("BASE_URL", "/gomical/");
    vi.stubGlobal("isSecureContext", true);
    const postMessage = vi.fn();
    const registration = Object.assign(new EventTarget(), {
      active: {},
      waiting: { postMessage },
      installing: null,
      update: vi.fn().mockResolvedValue(undefined),
    });
    const serviceWorker = Object.assign(new EventTarget(), {
      register: vi.fn().mockResolvedValue(registration),
    });
    vi.stubGlobal("navigator", { serviceWorker, onLine: true });
    render(<PwaControls ja={false} />);
    await waitFor(() => expect(screen.getByText("Ready offline")).toBeTruthy());
    expect(serviceWorker.register).toHaveBeenCalledWith("/gomical/sw.js");
    await userEvent.click(
      screen.getByRole("button", { name: "Update & reload" }),
    );
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    fireEvent(window, new Event("focus"));
    expect(registration.update).toHaveBeenCalledOnce();
  });

  it("reports a failed offline setup without blocking the app", async () => {
    vi.stubEnv("PROD", true);
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        register: vi.fn().mockRejectedValue(new Error("network")),
      },
    });
    render(<PwaControls ja={false} />);
    await waitFor(() =>
      expect(screen.getByText(/Offline setup failed/)).toBeTruthy(),
    );
    expect(screen.queryByText("Ready offline")).toBeNull();
  });
});
