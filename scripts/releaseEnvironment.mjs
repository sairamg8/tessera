import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function buildAugmentedEnv() {
  const env = { ...process.env };
  const cargoBin = path.join(os.homedir(), ".cargo", "bin");
  if (fs.existsSync(cargoBin) && !String(env.PATH || "").includes(cargoBin)) {
    env.PATH = `${cargoBin}:${env.PATH || ""}`;
  }

  // Locate Android SDK automatically if ANDROID_HOME isn't set
  if (!env.ANDROID_HOME) {
    const candidates = [
      path.join(os.homedir(), "Android", "Sdk"),
      path.join(os.homedir(), "Android", "sdk"),
      "/opt/android-sdk",
      "/usr/lib/android-sdk"
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (found) {
      env.ANDROID_HOME = found;
      env.ANDROID_SDK_ROOT = found;
    }
  }

  // Prefer JDK 21 or 17 from SDKMAN if current Java >= 22 (Gradle 8.11.1 compatibility)
  const sdkmanJavaDir = path.join(os.homedir(), ".sdkman", "candidates", "java");
  if (fs.existsSync(sdkmanJavaDir)) {
    const entries = fs.readdirSync(sdkmanJavaDir).filter((d) => d !== "current");
    const jdk21 = entries.find((d) => d.startsWith("21"));
    const jdk17 = entries.find((d) => d.startsWith("17"));
    const preferred = jdk21 || jdk17;
    if (preferred) {
      const home = path.join(sdkmanJavaDir, preferred);
      env.JAVA_HOME = home;
      env.PATH = `${path.join(home, "bin")}:${env.PATH || ""}`;
    }
  }

  return env;
}

function commandExists(cmd, env) {
  const res = spawnSync("which", [cmd], { env, encoding: "utf8" });
  return res.status === 0;
}

export function checkPreflight(targets, env) {
  const missing = [];

  if (targets.deb || targets.rpm) {
    const reqs = [];
    if (!commandExists("cargo", env) || !commandExists("rustc", env)) reqs.push("Rust toolchain (`rustup`)");
    if (!commandExists("pkg-config", env)) {
      reqs.push("`pkg-config`");
    } else {
      const wk = spawnSync("pkg-config", ["--exists", "webkit2gtk-4.1"], { env });
      if (wk.status !== 0) reqs.push("`libwebkit2gtk-4.1-dev`");
    }
    if (targets.rpm && !commandExists("rpmbuild", env)) {
      reqs.push("`rpm` (`rpmbuild`)");
    }
    if (reqs.length) {
      missing.push({
        target: targets.rpm ? "Desktop (.deb/.rpm)" : "Desktop (.deb)",
        items: reqs,
        hint:
          "sudo apt update && sudo apt install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev pkg-config" +
          (targets.rpm ? " rpm" : "") +
          " && curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
      });
    }
  }

  if (targets.android) {
    const reqs = [];
    if (!env.ANDROID_HOME || !fs.existsSync(env.ANDROID_HOME)) {
      reqs.push("Android SDK (`$ANDROID_HOME` or `~/Android/Sdk` with platforms;android-35)");
    }
    const javaVer = spawnSync("java", ["-version"], { env, encoding: "utf8" });
    const verText = `${javaVer.stderr || ""}${javaVer.stdout || ""}`;
    if (!/version "(17|21)\./.test(verText)) {
      reqs.push("JDK 17 or 21 (`sdk install java 21.0.5-tem`, required by Gradle 8.11.1)");
    }
    if (reqs.length) {
      missing.push({
        target: "Android (.apk)",
        items: reqs,
        hint: "sdk install java 21.0.5-tem && install Android SDK platform 35 into ~/Android/Sdk"
      });
    }
  }

  return missing;
}
