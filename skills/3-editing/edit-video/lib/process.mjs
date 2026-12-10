import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

function windowsExecutable(command, cwd, env) {
  if (path.extname(command) || path.dirname(command) !== ".") return command;
  const searchPath = Object.entries(env).find(([key]) => key.toLowerCase() === "path")?.[1];
  for (const directory of (searchPath ?? process.env.PATH ?? "").split(path.delimiter).filter(Boolean)) {
    // npm also writes extensionless POSIX shims. Search only Windows launchers.
    for (const extension of [".com", ".exe", ".bat", ".cmd"]) {
      const file = path.resolve(cwd ?? process.cwd(), directory.replace(/^"|"$/g, ""), command + extension);
      if (existsSync(file)) return file;
    }
  }
  return command;
}

function invocation(command, args, { cwd, env = process.env } = {}) {
  const file = process.platform === "win32" ? windowsExecutable(command, cwd, env) : command;
  if (process.platform !== "win32" || !/\.(cmd|bat)$/i.test(file)) return { file, args, options: { cwd, env } };

  // Only batch shims need cmd.exe. Expand values inside quotes in a single pass so
  // paths with spaces, ampersands or percent signs reach the shim as literal text.
  const values = [file, ...args.map(arg => arg.replace(/\\+$/, "$&$&"))];
  if (values.some(value => /["\r\n\0]/.test(value))) {
    throw new Error(`Cannot run ${command}: Windows batch arguments cannot contain quotes or line breaks.`);
  }
  const shimEnv = { ...env };
  const quoted = values.map((value, index) => {
    const key = `FAVSTASH_SHIM_ARG_${index}`;
    shimEnv[key] = value;
    return `"%${key}%"`;
  });
  return {
    file: process.env.ComSpec || "cmd.exe",
    args: ["/d", "/v:off", "/s", "/c", `"${quoted.join(" ")}"`],
    options: { cwd, env: shimEnv, windowsVerbatimArguments: true },
  };
}

export function commandStatus(command, args = ["--version"], options = {}) {
  const child = invocation(command, args, options);
  const result = spawnSync(child.file, child.args, {
    ...child.options,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: options.timeout ?? 10_000,
    windowsHide: true,
  });
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
  return {
    available: result.status === 0,
    version: output.split(/\r?\n/).find(Boolean) ?? null,
    error: result.error?.message ?? (result.status === 0 ? null : output || `exit ${result.status}`),
  };
}

export function findPython3(options) {
  // The python3 App Execution Alias can exist even when it only opens the Store.
  const candidates = process.platform === "win32" ? [["python"], ["py", "-3"], ["python3"]] : [["python3"]];
  for (const [command, ...args] of candidates) {
    const status = commandStatus(command, [...args, "--version"], options);
    if (status.available && /^Python 3\./.test(status.version ?? "")) return { command, args, version: status.version };
  }
  return null;
}

export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const start = invocation(command, args, options);
    const child = spawn(start.file, start.args, {
      ...start.options,
      stdio: options.stdio ?? "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed${signal ? ` with signal ${signal}` : ` with exit code ${code}`}`));
    });
  });
}

export function runCapture(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const start = invocation(command, args, options);
    const child = spawn(start.file, start.args, {
      ...start.options,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} exited ${code}: ${stderr.trim()}`));
    });
  });
}
