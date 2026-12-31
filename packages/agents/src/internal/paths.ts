// Normalize file paths emitted by external Agents relative to the session workspace root.
import { posix, win32 } from "node:path";

export interface NormalizedPath {
  path: string;
  external?: boolean;
}

function toPosix(value: string): string {
  return value.replaceAll("\\", "/");
}

function isWindowsPath(value: string): boolean {
  return /^[A-Za-z]:(?:[\\/]|$)/.test(value) || value.startsWith("\\\\");
}

/** Windows ACP agents (notably Antigravity `agy`) report URI-rooted paths like `/D:/repo/a.ts`. */
const URI_ROOTED_WINDOWS_DRIVE = /^\/([A-Za-z]:[\\/])/;

/**
 * Convert an Agent-reported path (absolute or relative) to a clean workspace-relative POSIX path
 * when it lies inside `cwd`. Paths outside `cwd` keep a normalized form and are marked `external: true`.
 */
export function normalizeWorkspacePath(rawPath: string, cwd: string): NormalizedPath {
  const trimmed = rawPath.trim();
  if (!trimmed) return { path: "" };
  if (!cwd) return { path: toPosix(trimmed) };

  const windows = isWindowsPath(cwd);
  const pathApi = windows ? win32 : posix;
  // Resolve URI-rooted drive paths as Windows paths instead of letting win32 treat the leading
  // slash as the root of the process's current drive (`C:\D:\repo\...`).
  const reported = windows ? trimmed.replace(URI_ROOTED_WINDOWS_DRIVE, "$1") : trimmed;
  const root = pathApi.resolve(cwd);
  const abs = pathApi.resolve(root, reported);
  const rel = pathApi.relative(root, abs);
  if (!rel) return { path: "." };

  const posixRel = toPosix(rel);
  if (posixRel === ".." || posixRel.startsWith("../") || pathApi.isAbsolute(rel)) {
    return { path: toPosix(abs), external: true };
  }
  return { path: posixRel };
}
