export function printHelp(version) {
  console.log(`Tessera Flow Multi-Platform Release Builder (v${version})

Usage:
  npm run release                     Build default targets: Android (.apk) + Debian (.deb)
  npm run release -- --all            Build everything: Android (.apk) + .deb + .rpm + source archive
  npm run release -- [options]

Target flags (combinable; defaults to --android --deb when none specified):
  --all           Build android, deb, rpm, and source tarball
  --android       Build Android APK (apps/android)
  --deb           Build Linux Debian package via Tauri webkit2gtk (.deb)
  --rpm           Build Linux RPM package via Tauri webkit2gtk (.rpm)
  --source        Build clean source + manual-install tarball (-src.tar.gz)

Other flags:
  --debug-apk     Run ./gradlew assembleDebug instead of signed assembleRelease
  --skip-checks   Skip initial npm test + npm run typecheck gate
  --dry-run       Print planned targets and preflight environment status without building
  -h, --help      Show this help message
`);
}

export function parseArgs(argv, version) {
  const opts = {
    all: false,
    android: false,
    deb: false,
    rpm: false,
    source: false,
    debugApk: false,
    skipChecks: false,
    dryRun: false,
    help: false
  };
  for (const arg of argv) {
    if (arg === "--all" || arg === "all") opts.all = true;
    else if (arg === "--android" || arg === "android") opts.android = true;
    else if (arg === "--deb" || arg === "deb") opts.deb = true;
    else if (arg === "--rpm" || arg === "rpm") opts.rpm = true;
    else if (arg === "--source" || arg === "source") opts.source = true;
    else if (arg === "--debug-apk") opts.debugApk = true;
    else if (arg === "--release-apk") opts.debugApk = false;
    else if (arg === "--skip-checks") opts.skipChecks = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "-h" || arg === "--help") opts.help = true;
    else {
      console.error(`Unknown argument: ${arg}\n`);
      printHelp(version);
      process.exit(2);
    }
  }

  if (opts.all) {
    opts.android = true;
    opts.deb = true;
    opts.rpm = true;
    opts.source = true;
  } else if (!opts.android && !opts.deb && !opts.rpm && !opts.source) {
    // Default behavior requested: Android + .deb
    opts.android = true;
    opts.deb = true;
  }
  return opts;
}
