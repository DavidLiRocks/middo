import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { useReading } from "../src/app/useReading";
import { workspace } from "../src/lib/projects";
import { projects } from "../src/fixtures/projects";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const first = {
  ...projects[0].issues[0],
  id: 8,
  revision: "read:v1:first",
  unread: true,
};
const second = { ...first, id: 9 };
async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
function setup() {
  vi.useFakeTimers();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const write = vi.spyOn(workspace, "setRead").mockResolvedValue(undefined);
  const client = new QueryClient();
  const view = renderHook((issue) => useReading(3, issue), {
    initialProps: first,
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { ...view, write };
}
it("ignores previews and rapid navigation, then records the displayed revision", async () => {
  const { result, rerender, write } = setup();
  await tick(1500);
  act(() => result.current.open(first));
  await tick(750);
  rerender(second);
  act(() => result.current.open(second));
  await tick(999);
  expect(write).not.toHaveBeenCalled();
  await tick(2);
  expect(write).toHaveBeenCalledExactlyOnceWith({
    project: 3,
    issue: 9,
    revision: first.revision,
    read: true,
  });
});
it("requires continuous focus and cancels dwell on synchronized changes", async () => {
  const { result, rerender, write } = setup();
  act(() => result.current.open(first));
  await tick(700);
  window.dispatchEvent(new Event("blur"));
  await tick(1200);
  window.dispatchEvent(new Event("focus"));
  await tick(500);
  rerender({ ...first, revision: "read:v1:changed" });
  await tick(1500);
  expect(write).not.toHaveBeenCalled();
});
it("keeps explicit unread until the next visit", async () => {
  const { result, rerender, write } = setup();
  rerender({ ...first, unread: false });
  act(() => result.current.toggle?.());
  await tick(10);
  rerender(first);
  await tick(2000);
  expect(write).toHaveBeenCalledExactlyOnceWith({
    project: 3,
    issue: 8,
    revision: first.revision,
    read: false,
  });
  act(() => result.current.toggle?.());
  await tick(10);
  expect(write).toHaveBeenLastCalledWith({
    project: 3,
    issue: 8,
    revision: first.revision,
    read: true,
  });
});
