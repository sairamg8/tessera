import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function runStep(label, cmd, args, cwd, env) {
  console.log(`\n==> ${label}`);
  const res = spawnSync(cmd, args, { cwd, env, stdio: "inherit" });
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status ?? 1}`);
  }
}

export function collectFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, predicate, out);
    else if (predicate(full, entry.name)) out.push(full);
  }
  return out;
}

export function copyToReleases(srcFiles, releasesDir) {
  fs.mkdirSync(releasesDir, { recursive: true });
  const copied = [];
  for (const src of srcFiles) {
    const dest = path.join(releasesDir, path.basename(src));
    fs.copyFileSync(src, dest);
    copied.push(dest);
  }
  return copied;
}

export function buildSourceArchive({ env, rootDir, version, releasesDir }) {
  fs.mkdirSync(releasesDir, { recursive: true });
  const outName = `tessera-flow-${version}-src.tar.gz`;
  const outPath = path.join(releasesDir, outName);
  const excludes = [
    "--exclude=.git",
    "--exclude=node_modules",
    "--exclude=releases",
    "--exclude=packages/*/dist",
    "--exclude=apps/web/dist",
    "--exclude=apps/desktop/src-tauri/target",
    "--exclude=apps/desktop/src-tauri/gen",
    "--exclude=apps/android/android/.gradle",
    "--exclude=apps/android/android/build",
    "--exclude=apps/android/android/*/build",
    "--exclude=apps/android/android/app/src/main/assets/public",
    "--exclude=apps/android/android/keystore.properties",
    "--exclude=*.jks",
    "--exclude=*.keystore",
    "--exclude=.env",
    "--exclude=.env.*",
    "--exclude=*.log"
  ];
  // Ensure install-manual.sh is executable inside archive
  fs.chmodSync(path.join(rootDir, "scripts", "install-manual.sh"), 0o755);
  runStep(
    `Creating clean source & manual-install archive (${outName})`,
    "tar",
    ["-czf", outPath, ...excludes, "-C", path.dirname(rootDir), path.basename(rootDir)],
    rootDir,
    env
  );
  return outPath;
}

