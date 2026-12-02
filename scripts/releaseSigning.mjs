import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function ensureAndroidReleaseKeystore(env, rootDir, runStep) {
  if (
    env.TESSERA_KEYSTORE_PATH &&
    env.TESSERA_KEYSTORE_PASSWORD &&
    env.TESSERA_KEY_ALIAS &&
    env.TESSERA_KEY_PASSWORD
  ) {
    return;
  }
  const androidRoot = path.join(rootDir, "apps", "android", "android");
  const propsPath = path.join(androidRoot, "keystore.properties");
  const keystorePath = path.join(androidRoot, "tessera-release.jks");

  if (fs.existsSync(propsPath)) {
    const propsText = fs.readFileSync(propsPath, "utf8");
    const m = /^storeFile=(.+)$/m.exec(propsText);
    const configured = m?.[1]?.trim();
    if (configured) {
      const rootCandidate = path.resolve(androidRoot, configured);
      const appCandidate = path.resolve(androidRoot, "app", configured);
      if (fs.existsSync(rootCandidate) || fs.existsSync(appCandidate)) {
        return;
      }
    }
  }

  const password = crypto.randomBytes(18).toString("hex");
  const alias = "tessera-flow";
  if (!fs.existsSync(keystorePath)) {
    runStep(
      "Generating local Android release signing keystore",
      "keytool",
      [
        "-genkeypair",
        "-v",
        "-keystore",
        keystorePath,
        "-alias",
        alias,
        "-keyalg",
        "RSA",
        "-keysize",
        "2048",
        "-validity",
        "10000",
        "-storepass",
        password,
        "-keypass",
        password,
        "-dname",
        "CN=Tessera Flow, OU=Mobile, O=Tessera, L=Local, ST=Local, C=US"
      ],
      androidRoot,
      env
    );
  }
  fs.writeFileSync(
    propsPath,
    `storeFile=tessera-release.jks\nstorePassword=${password}\nkeyAlias=${alias}\nkeyPassword=${password}\n`,
    { mode: 0o600 }
  );
  console.log(`Generated gitignored release keystore config at ${propsPath}`);
}
