import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Talk } from "@/components/talk";

const ask = vi.hoisted(() => vi.fn());
vi.mock("@/lib/assistant.functions", () => ({ askRaahi: ask }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

class Recorder {
  state = "inactive";
  mimeType = "audio/webm";
  onstop: (() => void) | null = null;
  stream = { getTracks: () => [{ stop: vi.fn() }] };
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.onstop?.();
  }
}

describe("Talk requests", () => {
  beforeEach(() => {
    ask.mockReset();
    vi.stubGlobal("MediaRecorder", Recorder);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) },
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function openTalk() {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Talk signedIn language="en" onLanguage={() => {}} />
      </QueryClientProvider>,
    );
  }

  it("does not send a starter or typed question while recording", async () => {
    openTalk();
    fireEvent.click(screen.getByRole("button", { name: "Tap and speak" }));
    await screen.findByRole("button", { name: "Listening. Tap when you're done" });
    const starter = screen.getByRole("button", {
      name: "Where is train 12637 right now?",
    });
    expect(starter).toBeDisabled();
    fireEvent.click(starter);
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(screen.getByLabelText("Type your journey or question"), {
      target: { value: "My trip" },
    });
    fireEvent.submit(screen.getByLabelText("Type your journey or question").closest("form")!);
    expect(ask).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Listening. Tap when you're done" }));
  });

  it("sends only one starter while its answer is pending", async () => {
    ask.mockImplementation(() => new Promise(() => {}));
    openTalk();
    fireEvent.click(screen.getByRole("button", { name: "Where is train 12637 right now?" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button", { name: "Can I change from 12637 to 12635 at Tiruchirappalli?" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Working it out" })).toBeDisabled();
  });
});
