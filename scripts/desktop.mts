import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { basename, delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Channel = "live" | "release";

function identity(channel: Channel) {
  const dev = channel === "live";
  const variable = dev ? "MIDDO_DEV_IDENTITY" : "MIDDO_RELEASE_IDENTITY";
  const kind = dev ? "Apple Development" : "Developer ID Application";
  const hash = process.env[variable]?.toUpperCase() ?? "";
  if (!/^[A-F0-9]{40}$/.test(hash))
    throw new Error(
      `Set ${variable} to the ${kind} fingerprint from security find-identity -v -p codesigning. See CONTRIBUTING.md.`,
    );
  const identities = execFileSync(
    "/usr/bin/security",
    ["find-identity", "-v", "-p", "codesigning"],
    { encoding: "utf8" },
  );
  if (
    !new RegExp(`^\\s*\\d+\\)\\s+${hash}\\s+"${kind}: `, "m").test(identities)
  )
    throw new Error(`No valid ${kind} identity matches ${variable}.`);
  return hash;
}

function verify(path: string, identifier: string, hash: string) {
  execFileSync(
    "/usr/bin/codesign",
    [
      "--verify",
      "--strict",
      "-R",
      `=anchor apple generic and identifier "${identifier}" and certificate leaf = H"${hash}"`,
      path,
    ],
    { stdio: "inherit" },
  );
}

function tauri(...args: string[]) {
  const cli = fileURLToPath(import.meta.resolve("@tauri-apps/cli/tauri.js"));
  execFileSync(process.execPath, [cli, ...args], { stdio: "inherit" });
}

export function desktop(command: string, binary?: string) {
  if (command === "dev" || command === "sample" || command === "local") {
    if (process.platform === "darwin") {
      // GUI terminals may not have sourced rustup's shell environment.
      const cargoHome = process.env.CARGO_HOME || join(homedir(), ".cargo");
      const bin = join(cargoHome, "bin");
      const paths = process.env.PATH?.split(delimiter) ?? [];
      if (!paths.includes(bin))
        process.env.PATH = [...paths, bin].join(delimiter);
    }
    if (command === "dev") return tauri("dev");
    if (process.platform !== "darwin")
      throw new Error("Building a macOS app requires a Mac.");
    const local = command === "local";
    return tauri(
      "build",
      "--debug",
      ...(local ? ["--features", "local-workspace"] : []),
      "--bundles",
      "app",
      "--config",
      JSON.stringify(
        local
          ? {
              identifier: "app.middo.desktop.local",
              productName: "Middo Local",
            }
          : { identifier: "app.middo.desktop.sample" },
      ),
    );
  }
  if (process.platform !== "darwin") {
    if (command === "live") return tauri("dev", "--", "--", "--live-dev");
    throw new Error("macOS signing requires a Mac.");
  }
  if (command === "live") {
    identity("live");
    // Tauri runs `cargo run` from src-tauri on every Rust rebuild. The runner
    // gets Cargo's actual executable, including custom target directories.
    const runner = "node ../scripts/desktop.mts run";
    process.env.CARGO_TARGET_AARCH64_APPLE_DARWIN_RUNNER = runner;
    process.env.CARGO_TARGET_X86_64_APPLE_DARWIN_RUNNER = runner;
    return tauri("dev");
  }
  if (command === "run" && binary && basename(binary) === "middo") {
    const path = resolve(binary);
    const hash = identity("live");
    const id = "app.middo.desktop.dev";
    execFileSync(
      "/usr/bin/codesign",
      ["--force", "--sign", hash, "--identifier", id, path],
      { stdio: "inherit" },
    );
    verify(path, id, hash);
    // Replace the runner so Tauri can stop the app cleanly on reload.
    return process.execve!(path, [path, "--live-dev"]);
  }
  if (command !== "release") throw new Error("Unknown desktop command.");
  if (process.env.APPLE_CERTIFICATE)
    throw new Error("Unset APPLE_CERTIFICATE to use a local signing identity.");
  const hash = identity("release");
  process.env.APPLE_SIGNING_IDENTITY = hash;
  const metadata = execFileSync(
    "cargo",
    ["metadata", "--no-deps", "--format-version", "1"],
    { cwd: "src-tauri", encoding: "utf8" },
  );
  const target: string = JSON.parse(metadata).target_directory;
  tauri("build", "--bundles", "app");
  verify(
    join(target, "release/bundle/macos/Middo.app"),
    "app.middo.desktop",
    hash,
  );
}

if (import.meta.main) {
  try {
    desktop(process.argv[2], process.argv[3]);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Desktop build failed.",
    );
    process.exitCode = 1;
  }
}
