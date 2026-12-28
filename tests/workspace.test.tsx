import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/app/App";
import { usePreferences } from "../src/app/preferences";
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => {};
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  usePreferences.setState({ collapsed: {}, theme: "System" });
});
it("renders GFM and navigates issues and projects", async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByRole("table")).toBeTruthy();
  expect(screen.getAllByRole("checkbox")).toHaveLength(4);
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
    /pending changes/,
  );
  await user.click(screen.getByText("Beacon"));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
    /Group alerts/,
  );
  expect(screen.getByText("No issues")).toBeTruthy();
});
it("keeps branding out of the sidebar but retains the title and dialog name", async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(document.title).toBe("Middo");
  const sidebar = screen.getByRole("complementary");
  expect(sidebar.textContent).not.toContain(document.title);
  expect(sidebar.querySelector("img")).toBeNull();
  expect(within(sidebar).getByText("Sample projects")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "GitHub" }));
  expect(screen.getByRole("dialog").textContent).toContain(
    `Open ${document.title} on desktop`,
  );
});
it("searches collapsed groups without changing saved expansion", async () => {
  const user = userEvent.setup();
  render(<App />);
  const group = () => screen.getByText(/Sharing/);
  expect(group().getAttribute("aria-expanded")).toBe("false");
  await user.keyboard("/#227");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
    /Expire/,
  );
  await user.keyboard("{Escape}");
  expect(group().getAttribute("aria-expanded")).toBe("false");
  await user.click(group());
  expect(group().getAttribute("aria-expanded")).toBe("true");
});
it("filters by state and changes appearance", async () => {
  const user = userEvent.setup();
  render(<App />);
  screen.getByLabelText("Filter issues").focus();
  await user.keyboard("{Enter}");
  await user.click(
    await screen.findByRole("menuitemradio", { name: "Closed" }),
  );
  expect(
    within(document.querySelector("section")!).queryByLabelText("Open"),
  ).toBeNull();
  const appearance = screen.getByLabelText("Appearance");
  const selected = screen.getByRole("heading", { level: 1 });
  appearance.focus();
  for (const name of ["Dark", "Light", "System"]) {
    await user.keyboard("{Enter}");
    const choice = await screen.findByRole("menuitemradio", { name });
    await user.click(choice);
    expect(document.documentElement.dataset.theme).toBe(name);
    expect(screen.getByRole("heading", { level: 1 })).toBe(selected);
    await waitFor(() => expect(document.activeElement).toBe(appearance));
  }
});

import { Reader } from "../src/components/Reader";
import { projects } from "../src/fixtures/projects";
it("keeps embedded HTML, links and remote images inert", () => {
  const { container } = render(
    <Reader
      issue={{
        ...projects[0].issues[0],
        body: "<script>alert(1)</script>\n\n![private](https://example.org/pixel) [click](javascript:alert(1))",
      }}
    />,
  );
  expect(container.querySelector("img,script,a")).toBeNull();
  expect(screen.getByText("private")).toBeTruthy();
});

import { github } from "../src/lib/native";
import { workspace } from "../src/lib/projects";
import { waitFor } from "@testing-library/react";

it("adds a discovered repository, keeps cached issues through a failed refresh and preserves selection", async () => {
  const user = userEvent.setup();
  const saved = {
    id: 5,
    remote_id: 77,
    name: "org/live",
    refreshed: 1700000000,
    unread: 0,
  };
  vi.spyOn(github, "available").mockReturnValue(true);
  vi.spyOn(github, "discover").mockResolvedValue({
    account: { id: 1, login: "sample" },
    repositories: [
      {
        id: 77,
        full_name: "org/live",
        archived: false,
        private: true,
        description: null,
      },
    ],
  });
  vi.spyOn(workspace, "list")
    .mockResolvedValueOnce([])
    .mockResolvedValue([saved]);
  vi.spyOn(workspace, "add").mockResolvedValue(5);
  const first = {
    ...projects[0].issues[0],
    id: 810,
    number: 4,
    unread: false,
    revision: "read:v1:first",
    title: "Cached issue",
    milestone_id: 23,
    milestone: "Release",
  };
  const base = {
    issues: [first],
    milestones: [{ id: 23, name: "Release", closed: false }],
  };
  const cache = vi.spyOn(workspace, "cached").mockResolvedValue(base);
  let fail!: (e: string) => void;
  const sync = vi
    .spyOn(workspace, "sync")
    .mockImplementationOnce(
      () =>
        new Promise<"synced">((_, reject) => {
          fail = reject;
        }),
    )
    .mockResolvedValue("synced");
  render(<App />);
  await user.click(await screen.findByText("GitHub"));
  await user.click(await screen.findByText("Add project"));
  expect(workspace.add).toHaveBeenCalledWith(77);
  await screen.findByRole("heading", { name: "Cached issue" });
  expect(sync).toHaveBeenCalledWith(5, false);
  expect(screen.queryByLabelText("Unread")).toBeNull();
  fail("Network unavailable");
  await screen.findByText("Network unavailable");
  expect(screen.getByRole("heading", { name: "Cached issue" })).toBeTruthy();
  cache.mockResolvedValue({
    ...base,
    issues: [first, { ...first, id: 811, number: 5, title: "Newer issue" }],
  });
  await user.click(screen.getByLabelText("Refresh project"));
  await screen.findByText("Newer issue");
  expect(sync).toHaveBeenLastCalledWith(5, true);
  await waitFor(() =>
    expect(screen.queryByText("Network unavailable")).toBeNull(),
  );
  expect(screen.getByRole("heading", { name: "Cached issue" })).toBeTruthy();
});

it("updates the reader, list and project count from local read state", async () => {
  const user = userEvent.setup();
  vi.spyOn(github, "available").mockReturnValue(true);
  let unread = true;
  vi.spyOn(workspace, "list").mockImplementation(async () => [
    {
      id: 7,
      remote_id: 27,
      name: "org/tools",
      refreshed: 1700000000,
      unread: Number(unread),
    },
  ]);
  vi.spyOn(workspace, "sync").mockRejectedValue("Offline");
  vi.spyOn(workspace, "cached").mockImplementation(async () => ({
    issues: [
      {
        ...projects[0].issues[0],
        id: 47,
        revision: "read:v1:sample",
        unread,
        milestone: undefined,
        milestone_id: null,
      },
    ],
    milestones: [],
  }));
  const mark = vi
    .spyOn(workspace, "setRead")
    .mockImplementation(async (action) => {
      unread = !action.read;
    });
  render(<App />);
  await screen.findByText("Offline");
  const button = await screen.findByRole("button", { name: "Mark as read" });
  const project = screen.getByTitle("org/tools");
  expect(within(project).getByTitle("Unread issues").textContent).toBe("1");
  expect(screen.getByLabelText("Unread")).toBeTruthy();
  await user.click(button);
  await screen.findByRole("button", { name: "Mark as unread" });
  expect(mark).toHaveBeenCalledWith({
    project: 7,
    issue: 47,
    revision: "read:v1:sample",
    read: true,
  });
  expect(screen.queryByLabelText("Unread")).toBeNull();
  expect(within(project).queryByTitle("Unread issues")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Mark as unread" }));
  await screen.findByLabelText("Unread");
  expect(within(project).getByTitle("Unread issues").textContent).toBe("1");
});

it("keeps the reader selected through organization and confirms removal before switching", async () => {
  const user = userEvent.setup();
  vi.spyOn(github, "available").mockReturnValue(true);
  const first = {
    id: 1,
    remote_id: 11,
    name: "team/one",
    refreshed: null,
    unread: 0,
    alias: "",
  };
  const second = { ...first, id: 2, remote_id: 22, name: "team/two" };
  let rows = [first, second];
  vi.spyOn(workspace, "list").mockImplementation(async () =>
    rows.map((p) => ({ ...p, alias: p.alias || null })),
  );
  vi.spyOn(workspace, "cached").mockResolvedValue({
    issues: [],
    milestones: [],
  });
  vi.spyOn(workspace, "sync").mockResolvedValue("synced");
  const change = vi
    .spyOn(workspace, "change")
    .mockImplementation(async (id, action) => {
      if (action.kind === "down") rows = [second, first];
      if (action.kind === "rename") first.alias = action.alias;
      if (action.kind === "remove") rows = rows.filter((p) => p.id !== id);
    });
  render(<App />);
  await user.click(await screen.findByLabelText("Settings for team/one"));
  await user.type(screen.getByLabelText("Display name"), "Main");
  await user.click(screen.getByText("Save"));
  await screen.findByText("Main");
  await user.click(screen.getByText("Move down"));
  await screen.findByText("Position 2 of 2");
  expect(screen.getByTitle("team/one").getAttribute("aria-pressed")).toBe(
    "true",
  );
  await user.click(screen.getByText("Remove project…"));
  await user.click(screen.getByText("Cancel"));
  expect(change).toHaveBeenCalledTimes(2);
  await user.click(screen.getByText("Remove project…"));
  await user.click(screen.getByText("Remove from Middo"));
  await waitFor(() => expect(screen.queryByTitle("team/one")).toBeNull());
  expect(screen.getByTitle("team/two").getAttribute("aria-pressed")).toBe(
    "true",
  );
});

it("links only a chosen matching remote, opens it by project ID and unlinks locally", async () => {
  const user = userEvent.setup();
  vi.spyOn(github, "available").mockReturnValue(true);
  let directory: string | null = null;
  vi.spyOn(workspace, "list").mockImplementation(async () => [
    {
      id: 1,
      remote_id: 44,
      name: "team/tool",
      directory,
      remote: directory ? "origin" : null,
      refreshed: null,
      unread: 0,
    },
  ]);
  vi.spyOn(workspace, "cached").mockResolvedValue({
    issues: [],
    milestones: [],
  });
  vi.spyOn(workspace, "sync").mockResolvedValue("synced");
  vi.spyOn(workspace, "choose").mockResolvedValue({
    path: "/work/tool",
    remotes: [
      { name: "fork", matches: false },
      { name: "origin", matches: true },
    ],
  });
  const link = vi.spyOn(workspace, "link").mockImplementation(async () => {
    directory = "/work/tool";
  });
  const open = vi.spyOn(workspace, "open").mockResolvedValue();
  const change = vi.spyOn(workspace, "change").mockImplementation(async () => {
    directory = null;
  });
  render(<App />);
  await user.click(await screen.findByLabelText("Settings for team/tool"));
  await user.click(screen.getByText("Choose folder…"));
  expect(
    ((await screen.findByText("Link folder")) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(
    (screen.getByText(/fork · Different repository/) as HTMLOptionElement)
      .disabled,
  ).toBe(true);
  await user.selectOptions(screen.getByRole("combobox"), "origin");
  await user.click(screen.getByText("Link folder"));
  expect(link).toHaveBeenCalledWith(1, "origin");
  await user.click(await screen.findByText("Reveal"));
  expect(open).toHaveBeenCalledWith(1, "reveal");
  await user.click(screen.getByText("Unlink folder"));
  expect(change).toHaveBeenCalledWith(1, { kind: "unlink" });
  await screen.findByText("Choose folder…");
});

it("treats a standalone #number as an exact lookup even when other issues mention it", async () => {
  const user = userEvent.setup();
  vi.spyOn(github, "available").mockReturnValue(true);
  vi.spyOn(workspace, "list").mockResolvedValue([
    { id: 1, remote_id: 11, name: "org/live", unread: 0, refreshed: 1 },
  ]);
  vi.spyOn(workspace, "sync").mockResolvedValue("synced");
  const item = {
    ...projects[0].issues[0],
    id: 3,
    number: 3,
    title: "Original issue",
    body: "Example",
    milestone_id: null,
    milestone: undefined,
    revision: "read:v1:first",
    unread: false,
  };
  vi.spyOn(workspace, "cached").mockResolvedValue({
    issues: [
      item,
      {
        ...item,
        id: 30,
        number: 30,
        title: "Follow-up",
        body: "Related to #3",
      },
    ],
    milestones: [],
  });
  render(<App />);
  await screen.findByText("Original issue");
  await user.keyboard("/#3");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Original issue",
  );
  expect(screen.queryByText("Follow-up")).toBeNull();
  await user.keyboard("{Escape}/related to #3");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Follow-up",
  );
});

it("pauses refresh after disconnect and refreshes the cached workspace on reconnect", async () => {
  const user = userEvent.setup();
  vi.spyOn(github, "available").mockReturnValue(true);
  const result = { account: { login: "sample", id: 5 }, repositories: [] };
  vi.spyOn(github, "discover").mockResolvedValue(result);
  vi.spyOn(github, "disconnect").mockResolvedValue();
  vi.spyOn(github, "connect").mockResolvedValue(result);
  vi.spyOn(workspace, "list").mockResolvedValue([
    { id: 5, remote_id: 77, name: "org/tools", unread: 0, refreshed: 1 },
  ]);
  vi.spyOn(workspace, "cached").mockResolvedValue({
    issues: [],
    milestones: [],
  });
  const sync = vi.spyOn(workspace, "sync").mockResolvedValue("synced");
  render(<App />);
  await screen.findByText(/Updated /);
  await user.click(screen.getByText("GitHub"));
  await user.click(await screen.findByText("Disconnect"));
  await user.click(screen.getByText("Remove token"));
  await screen.findByText(/GitHub disconnected/);
  expect(
    (screen.getByLabelText("Refresh project") as HTMLButtonElement).disabled,
  ).toBe(true);
  window.dispatchEvent(new Event("focus"));
  expect(sync).toHaveBeenCalledTimes(1);
  await user.type(screen.getByLabelText("Personal access token"), "test-input");
  await user.click(screen.getByText("Connect"));
  await waitFor(() => expect(sync).toHaveBeenCalledTimes(2));
  expect(screen.queryByText(/GitHub disconnected/)).toBeNull();
});
