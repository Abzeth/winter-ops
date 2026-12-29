import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LiveCheck } from "@/components/live-check";

const check = vi.hoisted(() => vi.fn());
vi.mock("@/lib/live-check.functions", () => ({ checkLiveConnection: check }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

describe("Spoken live check", () => {
  it("requests the chosen language once and renders the server's verdict, train details and audio", async () => {
    check.mockResolvedValue({
      ok: true,
      problem: null,
      colour: "amber",
      summary: "You have only 12 minutes. The onward train is the next day's run.",
      arriving: { title: "12637 Pandian Express", note: "17 min late" },
      departing: { title: "12635 Vaigai Express", note: "On time" },
      arrivalLine: "Expected at TPJ 02:51, platform 4",
      departureLine: "Onward train leaves 03:03, platform 2",
      spokenText: "Spoken result",
      audioBase64: "AAAA",
      audioMime: "audio/mpeg",
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LiveCheck
          signedIn
          changeMinutes={20}
          changeChoices={[10, 20]}
          onChangeMinutes={() => {}}
          language="hi"
        />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Train you arrive on"), { target: { value: "12637" } });
    fireEvent.change(screen.getByLabelText("Station where you change"), {
      target: { value: "TPJ" },
    });
    fireEvent.change(screen.getByLabelText("Train you want to catch"), {
      target: { value: "12635" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check live" }));
    await waitFor(() => expect(screen.getByTestId("live-status")).toHaveTextContent("Amber"));
    expect(check).toHaveBeenCalledExactlyOnceWith({
      data: {
        arrivingTrain: "12637",
        departingTrain: "12635",
        station: "TPJ",
        changeMinutes: 20,
        language: "hi",
      },
    });
    expect(screen.getByText("12637 Pandian Express")).toBeInTheDocument();
    expect(screen.getByText("Expected at TPJ 02:51, platform 4")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("next day's run");
    const audio = screen.getByTestId("live-voice").querySelector("audio");
    expect(audio).toHaveAttribute("src", "data:audio/mpeg;base64,AAAA");
    expect(audio).toHaveAttribute("autoplay");
  });
});
