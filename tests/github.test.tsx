import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProviderConnection } from "../src/components/ProviderConnection";
import { github } from "../src/lib/native";

vi.mock(import("../src/lib/native"), async (importOriginal) => ({
  ...(await importOriginal()),
  desktop: { available: () => true, info: vi.fn() },
  github: {
    discover: vi.fn(),
    retryCredentials: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  },
}));
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const result = {
  account: { id: 1, login: "sample-dev" },
  repositories: [
    {
      id: 817,
      full_name: "sample-dev/tools",
      private: true,
      archived: false,
      description: null,
    },
  ],
};
async function open() {
  const user = userEvent.setup();
  render(
    <ProviderConnection
      provider="GitHub"
      projects={[]}
      add={vi.fn()}
      connectionChanged={vi.fn()}
    />,
  );
  await user.click(screen.getByText("GitHub"));
  return user;
}
it("clears rejected input, retries and searches discovered repositories", async () => {
  vi.mocked(github.discover).mockResolvedValue(null);
  vi.mocked(github.connect)
    .mockRejectedValueOnce("Token rejected")
    .mockResolvedValue(result);
  const user = await open();
  await user.type(
    await screen.findByLabelText("Personal access token"),
    "example",
  );
  await user.click(screen.getByText("Connect"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(
    (screen.getByLabelText("Personal access token") as HTMLInputElement).value,
  ).toBe("");
  await user.type(screen.getByLabelText("Personal access token"), "retry");
  await user.click(screen.getByText("Connect"));
  expect(await screen.findByText("@sample-dev")).toBeTruthy();
  expect(screen.getByText("sample-dev/tools")).toBeTruthy();
  await user.type(screen.getByRole("searchbox"), "other");
  expect(screen.getByText("No matching repositories.")).toBeTruthy();
});
it("restores a saved connection and confirms local removal", async () => {
  vi.mocked(github.discover).mockResolvedValue(result);
  const user = await open();
  await user.click(await screen.findByText("Disconnect"));
  expect(github.disconnect).not.toHaveBeenCalled();
  await user.click(screen.getByText("Remove token"));
  expect(github.disconnect).toHaveBeenCalledOnce();
  expect(await screen.findByText("Connect")).toBeTruthy();
});
it("allows recovery when a stored credential fails", async () => {
  vi.mocked(github.discover)
    .mockRejectedValueOnce("Expired")
    .mockResolvedValue(result);
  const user = await open();
  await user.click(await screen.findByText("Retry"));
  expect(await screen.findByText("@sample-dev")).toBeTruthy();
  expect(github.retryCredentials).not.toHaveBeenCalled();
});
