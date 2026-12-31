// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { desktop } from "../scripts/desktop.mts";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("node:child_process", () => ({ execFileSync: execute }));
const launch = vi.fn();
const dev = "1".repeat(40);
const release = "2".repeat(40);
const identities = `  1) ${dev} "Apple Development: Example (EXAMPLE)"
  2) ${release} "Developer ID Application: Example (EXAMPLE)"`;

beforeEach(() => {
  vi.stubGlobal(
    "process",
    Object.create(process, {
      platform: { value: "darwin", configurable: true },
      execve: { value: launch },
      env: {
        value: { MIDDO_DEV_IDENTITY: dev, MIDDO_RELEASE_IDENTITY: release },
      },
    }),
  );
  execute.mockImplementation((tool: string) => {
    if (tool === "/usr/bin/security") return identities;
    if (tool === "cargo") return JSON.stringify({ target_directory: "target" });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("starts the native sample without signing and keeps the existing PATH first", () => {
  process.env.PATH = "/usr/bin";
  desktop("dev");
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][1].slice(1)).toEqual(["dev"]);
  expect(process.env.PATH.split(delimiter)).toEqual([
    "/usr/bin",
    join(homedir(), ".cargo", "bin"),
  ]);
  expect(launch).not.toHaveBeenCalled();
});

it("bundles the macOS sample separately from the release app", () => {
  process.env.CARGO_HOME = "/custom cargo";
  process.env.PATH = join(process.env.CARGO_HOME, "bin");
  desktop("sample");
  expect(process.env.PATH).toBe(join("/custom cargo", "bin"));
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][1].slice(1)).toEqual([
    "build",
    "--debug",
    "--bundles",
    "app",
    "--config",
    JSON.stringify({ identifier: "app.middo.desktop.sample" }),
  ]);
});

it("opts only the local Mac bundle into real session connections", () => {
  desktop("local");
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][1].slice(1)).toEqual([
    "build",
    "--debug",
    "--features",
    "local-workspace",
    "--bundles",
    "app",
    "--config",
    JSON.stringify({
      identifier: "app.middo.desktop.local",
      productName: "Middo Local",
    }),
  ]);
});

it("keeps desktop development portable but limits macOS packaging to Macs", () => {
  Object.defineProperty(process, "platform", { value: "linux" });
  desktop("dev");
  expect(execute.mock.calls[0][1].slice(1)).toEqual(["dev"]);
  expect(() => desktop("sample")).toThrow("requires a Mac");
  expect(() => desktop("local")).toThrow("requires a Mac");
  expect(execute).toHaveBeenCalledOnce();
});

it("passes the opt-in flag to the app without Apple tools on other platforms", () => {
  Object.defineProperty(process, "platform", { value: "linux" });
  desktop("live");
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][1].slice(1)).toEqual([
    "dev",
    "--",
    "--",
    "--live-dev",
  ]);
  expect(() => desktop("release")).toThrow("requires a Mac");
});

it("refuses missing, ad hoc, unavailable and wrong-channel identities before launch", () => {
  for (const value of ["", "-", "0".repeat(40), release]) {
    process.env.MIDDO_DEV_IDENTITY = value;
    expect(() => desktop("live")).toThrow(/MIDDO_DEV_IDENTITY/);
  }
  process.env.MIDDO_RELEASE_IDENTITY = dev;
  expect(() => desktop("release")).toThrow(/MIDDO_RELEASE_IDENTITY/);
  expect(
    execute.mock.calls.every(([tool]) => tool === "/usr/bin/security"),
  ).toBe(true);
  expect(launch).not.toHaveBeenCalled();
});

it("runs the signing hook on each macOS development build and launches only after verification", () => {
  desktop("live");
  for (const arch of ["AARCH64", "X86_64"]) {
    expect(process.env[`CARGO_TARGET_${arch}_APPLE_DARWIN_RUNNER`]).toBe(
      "node ../scripts/desktop.mts run",
    );
  }
  const path = resolve("custom target/debug/middo");
  desktop("run", path);
  const calls = execute.mock.calls.slice(-2);
  expect(calls[0][1]).toEqual([
    "--force",
    "--sign",
    dev,
    "--identifier",
    "app.middo.desktop.dev",
    path,
  ]);
  expect(calls[1][1]).toContain("--verify");
  expect(calls[1][1][3]).toContain(dev);
  expect(launch).toHaveBeenCalledWith(path, [path, "--live-dev"]);
  expect(execute).toHaveBeenCalledBefore(launch);
});

it("never launches if the signed executable fails verification", () => {
  execute
    .mockReturnValueOnce(identities)
    .mockReturnValueOnce(undefined)
    .mockImplementationOnce(() => {
      throw new Error("invalid signature");
    });
  expect(() => desktop("run", "target/debug/middo")).toThrow(
    "invalid signature",
  );
  expect(launch).not.toHaveBeenCalled();
});

it("pins the Developer ID for bundling and checks the final app", () => {
  desktop("release");
  expect(process.env.APPLE_SIGNING_IDENTITY).toBe(release);
  const calls = execute.mock.calls.slice(-2);
  expect(calls[0][1].slice(1)).toEqual(["build", "--bundles", "app"]);
  expect(calls[1][1]).toEqual([
    "--verify",
    "--strict",
    "-R",
    `=anchor apple generic and identifier "app.middo.desktop" and certificate leaf = H"${release}"`,
    join("target", "release/bundle/macos/Middo.app"),
  ]);
});
