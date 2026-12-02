#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, printHelp } from "./releaseArguments.mjs";
import { buildAugmentedEnv, checkPreflight } from "./releaseEnvironment.mjs";
import { buildSourceArchive, collectFiles, copyToReleases, runStep } from "./releaseArtifacts.mjs";
import { ensureAndroidReleaseKeystore } from "./releaseSigning.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
const VERSION = PKG.version || "0.1.0";
const RELEASES_DIR = path.join(ROOT_DIR, "releases");

function main() {
  const opts = parseArgs(process.argv.slice(2), VERSION);
  if (opts.help) {
    printHelp(VERSION);
    return;
  }

  const env = buildAugmentedEnv();
  const activeTargets = [
    opts.android ? "android (.apk)" : null,
    opts.deb ? "deb (.deb)" : null,
    opts.rpm ? "rpm (.rpm)" : null,
    opts.source ? "source (-src.tar.gz)" : null
  ].filter(Boolean);

  console.log(`Tessera Flow Release v${VERSION}`);
  console.log(`Targets: ${activeTargets.join(", ")}`);

  const missing = checkPreflight(opts, env);
  if (opts.dryRun) {
    console.log("\n[dry-run] Preflight check:");
    if (!missing.length) {
      console.log("  All requested target toolchains look ready.");
    } else {
      for (const m of missing) {
        console.log(`  MISSING for ${m.target}: ${m.items.join(", ")}`);
        console.log(`    Install: ${m.hint}`);
      }
    }
    return;
  }

  // Always allow --source (and any ready targets) to succeed, while clearly reporting blocked native targets
  if (!opts.skipChecks) {
    runStep("Running unit tests & TypeScript typecheck", "npm", ["test"], ROOT_DIR, env);
    runStep("Running monorepo typecheck", "npm", ["run", "typecheck"], ROOT_DIR, env);
  }

  const artifacts = [];
  const errors = [];

  if (opts.source) {
    try {
      artifacts.push(buildSourceArchive({ env, rootDir: ROOT_DIR, version: VERSION, releasesDir: RELEASES_DIR }));
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const desktopBundles = [opts.deb ? "deb" : null, opts.rpm ? "rpm" : null].filter(Boolean);
  if (desktopBundles.length > 0) {
    const desktopMissing = missing.filter((m) => m.target.startsWith("Desktop"));
    if (desktopMissing.length > 0) {
      errors.push(
        `Skipped ${desktopBundles.join("/")}: missing ${desktopMissing.map((m) => m.items.join(", ")).join("; ")}.\n  Fix: ${desktopMissing[0].hint}`
      );
    } else {
      try {
        runStep(
          `Building Linux Desktop (${desktopBundles.join(", ")}) via Tauri webkit2gtk`,
          "npx",
          ["--workspace=apps/desktop", "tauri", "build", "--bundles", desktopBundles.join(",")],
          ROOT_DIR,
          env
        );
        const bundleDir = path.join(ROOT_DIR, "apps", "desktop", "src-tauri", "target", "release", "bundle");
        const found = collectFiles(
          bundleDir,
          (_, name) => (opts.deb && name.endsWith(".deb")) || (opts.rpm && name.endsWith(".rpm"))
        );
        artifacts.push(...copyToReleases(found, RELEASES_DIR));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  if (opts.android) {
    const androidMissing = missing.filter((m) => m.target.startsWith("Android"));
    if (androidMissing.length > 0) {
      errors.push(
        `Skipped Android APK: missing ${androidMissing[0].items.join(", ")}.\n  Fix: ${androidMissing[0].hint}`
      );
    } else {
      try {
        runStep("Syncing Capacitor Android web bundle", "npm", ["run", "android:sync"], ROOT_DIR, env);
        if (!opts.debugApk) {
          ensureAndroidReleaseKeystore(env, ROOT_DIR, runStep);
        }
        const gradleTask = opts.debugApk ? "assembleDebug" : "assembleRelease";
        const variantDir = opts.debugApk ? "debug" : "release";
        runStep(
          `Building Android APK (./gradlew ${gradleTask})`,
          "./gradlew",
          [gradleTask],
          path.join(ROOT_DIR, "apps", "android", "android"),
          env
        );
        const apkDir = path.join(ROOT_DIR, "apps", "android", "android", "app", "build", "outputs", "apk", variantDir);
        const foundApks = collectFiles(apkDir, (_, name) => name.endsWith(".apk"));
        artifacts.push(...copyToReleases(foundApks, RELEASES_DIR));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  console.log("\n========================================");
  if (artifacts.length > 0) {
    console.log(`Generated artifacts in ${RELEASES_DIR}:`);
    for (const a of artifacts) {
      const mb = (fs.statSync(a).size / (1024 * 1024)).toFixed(2);
      console.log(`  - ${path.basename(a)} (${mb} MB)`);
    }
  } else {
    console.log("No release binaries were produced.");
  }

  if (errors.length > 0) {
    console.error("\nIncomplete targets:");
    for (const e of errors) console.error(`  ! ${e}`);
    process.exit(1);
  }
  console.log("\nAll requested release targets built cleanly!");
}

main();
