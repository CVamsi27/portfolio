import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const downloadsDir = path.join(rootDir, "public", "downloads");
const VERSION = "0.3.1";
// Companion binaries are published as GitHub Release assets (companion-v* tags
// via .github/workflows/companion-packages.yml). public/downloads/ is a local
// build output directory and is gitignored.
const RELEASE_ASSET_BASE = `https://github.com/CVamsi27/portfolio/releases/download/companion-v${VERSION}`;

const allowDebugFallback = process.argv.includes("--allow-debug");

function deterministicUuid(seed) {
  const hex = createHash("sha256").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`.toUpperCase();
}

function fileInfo(filePath, href, extra = {}) {
  const buf = readFileSync(filePath);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return {
    filename: path.basename(filePath),
    href,
    bytes: statSync(filePath).size,
    sha256,
    available: true,
    ...extra,
  };
}

function wrapBase64(b64, width = 76) {
  const lines = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join("\n");
}

function buildMobileConfigPlist(iconBase64) {
  const rootUuid = deterministicUuid("work.buildora.nova.iphone-profile.root");
  const clipUuid = deterministicUuid("work.buildora.nova.iphone-profile.webclip");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>FullScreen</key>
\t\t\t<true/>
\t\t\t<key>Icon</key>
\t\t\t<data>
${wrapBase64(iconBase64)}
\t\t\t</data>
\t\t\t<key>IgnoreManifestScope</key>
\t\t\t<false/>
\t\t\t<key>IsRemovable</key>
\t\t\t<true/>
\t\t\t<key>Label</key>
\t\t\t<string>NOVA</string>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>Installs the NOVA Web App on your iPhone Home Screen.</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>NOVA Web Clip</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>work.buildora.nova.webclip</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.webClip.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>${clipUuid}</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t\t<key>Precomposed</key>
\t\t\t<true/>
\t\t\t<key>URL</key>
\t\t\t<string>https://personal.buildora.work/hub</string>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>Installs NOVA as a full-screen iPhone Home Screen app with iOS 16.4+ Web Push notifications.</string>
\t<key>PayloadDisplayName</key>
\t<string>NOVA App for iPhone</string>
\t<key>PayloadIdentifier</key>
\t<string>work.buildora.nova.iphone-profile</string>
\t<key>PayloadOrganization</key>
\t<string>NOVA</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>${rootUuid}</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;
}

function buildShortcutPlist() {
  const tokenActionUuid = deterministicUuid("work.buildora.nova.shortcut.token");
  const healthStepsUuid = deterministicUuid("work.buildora.nova.shortcut.steps");
  const requestUuid = deterministicUuid("work.buildora.nova.shortcut.post");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>WFWorkflowActions</key>
\t<array>
\t\t<dict>
\t\t\t<key>WFWorkflowActionIdentifier</key>
\t\t\t<string>is.workflow.actions.gettext</string>
\t\t\t<key>WFWorkflowActionParameters</key>
\t\t\t<dict>
\t\t\t\t<key>UUID</key>
\t\t\t\t<string>${tokenActionUuid}</string>
\t\t\t\t<key>WFTextActionText</key>
\t\t\t\t<string>PASTE_NOVA_BEARER_TOKEN</string>
\t\t\t</dict>
\t\t</dict>
\t\t<dict>
\t\t\t<key>WFWorkflowActionIdentifier</key>
\t\t\t<string>is.workflow.actions.setvariable</string>
\t\t\t<key>WFWorkflowActionParameters</key>
\t\t\t<dict>
\t\t\t\t<key>WFInput</key>
\t\t\t\t<dict>
\t\t\t\t\t<key>Value</key>
\t\t\t\t\t<dict>
\t\t\t\t\t\t<key>OutputName</key>
\t\t\t\t\t\t<string>Text</string>
\t\t\t\t\t\t<key>OutputUUID</key>
\t\t\t\t\t\t<string>${tokenActionUuid}</string>
\t\t\t\t\t\t<key>Type</key>
\t\t\t\t\t\t<string>ActionOutput</string>
\t\t\t\t\t</dict>
\t\t\t\t\t<key>WFSerializationType</key>
\t\t\t\t\t<string>WFTextTokenAttachment</string>
\t\t\t\t</dict>
\t\t\t\t<key>WFVariableName</key>
\t\t\t\t<string>NovaToken</string>
\t\t\t</dict>
\t\t</dict>
\t\t<dict>
\t\t\t<key>WFWorkflowActionIdentifier</key>
\t\t\t<string>is.workflow.actions.health.quantity.get</string>
\t\t\t<key>WFWorkflowActionParameters</key>
\t\t\t<dict>
\t\t\t\t<key>UUID</key>
\t\t\t\t<string>${healthStepsUuid}</string>
\t\t\t\t<key>WFHKSampleFilteringQuantityType</key>
\t\t\t\t<string>Steps</string>
\t\t\t\t<key>WFHKSampleFilteringUnit</key>
\t\t\t\t<string>count</string>
\t\t\t</dict>
\t\t</dict>
\t\t<dict>
\t\t\t<key>WFWorkflowActionIdentifier</key>
\t\t\t<string>is.workflow.actions.downloadurl</string>
\t\t\t<key>WFWorkflowActionParameters</key>
\t\t\t<dict>
\t\t\t\t<key>Advanced</key>
\t\t\t\t<true/>
\t\t\t\t<key>ShowHeaders</key>
\t\t\t\t<true/>
\t\t\t\t<key>UUID</key>
\t\t\t\t<string>${requestUuid}</string>
\t\t\t\t<key>WFHTTPBodyType</key>
\t\t\t\t<string>Json</string>
\t\t\t\t<key>WFHTTPMethod</key>
\t\t\t\t<string>POST</string>
\t\t\t\t<key>WFURL</key>
\t\t\t\t<string>https://personal.buildora.work/api/health-connect/sync</string>
\t\t\t\t<key>WFHTTPHeaders</key>
\t\t\t\t<dict>
\t\t\t\t\t<key>Value</key>
\t\t\t\t\t<dict>
\t\t\t\t\t\t<key>WFDictionaryFieldValueItems</key>
\t\t\t\t\t\t<array>
\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t<key>WFItemType</key>
\t\t\t\t\t\t\t\t<integer>0</integer>
\t\t\t\t\t\t\t\t<key>WFKey</key>
\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t<key>Value</key>
\t\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t\t<key>string</key>
\t\t\t\t\t\t\t\t\t\t<string>Authorization</string>
\t\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t\t\t<key>WFSerializationType</key>
\t\t\t\t\t\t\t\t\t<string>WFTextTokenString</string>
\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t\t<key>WFValue</key>
\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t<key>Value</key>
\t\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t\t<key>attachmentsByRange</key>
\t\t\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t\t\t<key>{7, 1}</key>
\t\t\t\t\t\t\t\t\t\t\t<dict>
\t\t\t\t\t\t\t\t\t\t\t\t<key>Type</key>
\t\t\t\t\t\t\t\t\t\t\t\t<string>Variable</string>
\t\t\t\t\t\t\t\t\t\t\t\t<key>VariableName</key>
\t\t\t\t\t\t\t\t\t\t\t\t<string>NovaToken</string>
\t\t\t\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t\t\t\t<key>string</key>
\t\t\t\t\t\t\t\t\t\t<string>Bearer \uFFFC</string>
\t\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t\t\t<key>WFSerializationType</key>
\t\t\t\t\t\t\t\t\t<string>WFTextTokenString</string>
\t\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t\t</dict>
\t\t\t\t\t\t</array>
\t\t\t\t\t</dict>
\t\t\t\t\t<key>WFSerializationType</key>
\t\t\t\t\t<string>WFDictionaryFieldValue</string>
\t\t\t\t</dict>
\t\t\t</dict>
\t\t</dict>
\t</array>
\t<key>WFWorkflowClientVersion</key>
\t<string>2605.0.5</string>
\t<key>WFWorkflowHasOutputFallback</key>
\t<false/>
\t<key>WFWorkflowHasShortcutInputVariables</key>
\t<false/>
\t<key>WFWorkflowIcon</key>
\t<dict>
\t\t<key>WFWorkflowIconGlyphNumber</key>
\t\t<integer>59771</integer>
\t\t<key>WFWorkflowIconStartColor</key>
\t\t<integer>463140863</integer>
\t</dict>
\t<key>WFWorkflowImportQuestions</key>
\t<array>
\t\t<dict>
\t\t\t<key>ActionIndex</key>
\t\t\t<integer>0</integer>
\t\t\t<key>Category</key>
\t\t\t<string>Parameter</string>
\t\t\t<key>ParameterKey</key>
\t\t\t<string>WFTextActionText</string>
\t\t\t<key>Text</key>
\t\t\t<string>Paste your one-time NOVA iPhone Bearer Token from personal.buildora.work/health:</string>
\t\t</dict>
\t</array>
\t<key>WFWorkflowMinimumClientVersion</key>
\t<integer>900</integer>
\t<key>WFWorkflowMinimumClientVersionString</key>
\t<string>900</string>
\t<key>WFWorkflowTypes</key>
\t<array>
\t\t<string>Watch</string>
\t</array>
</dict>
</plist>
`;
}

mkdirSync(downloadsDir, { recursive: true });

// 1. Android APK
const releaseApk = path.join(
  rootDir,
  "android/health-sync/app/build/outputs/apk/release/app-release.apk",
);
const debugApk = path.join(
  rootDir,
  "android/health-sync/app/build/outputs/apk/debug/app-debug.apk",
);
const sourceApk = existsSync(releaseApk)
  ? releaseApk
  : allowDebugFallback && existsSync(debugApk)
    ? debugApk
    : null;

if (!sourceApk) {
  throw new Error(
    `Missing release Android APK at ${releaseApk}. Build it first with ./gradlew assembleRelease.`,
  );
}

const targetApk = path.join(downloadsDir, "nova-companion-android.apk");
copyFileSync(sourceApk, targetApk);
const androidApkMeta = fileInfo(
  targetApk,
  `${RELEASE_ASSET_BASE}/nova-companion-android.apk`,
  { buildVariant: sourceApk === releaseApk ? "release" : "debug" },
);

// 2. iPhone Web Clip App Profile (.mobileconfig)
const iconPng = readFileSync(path.join(rootDir, "public/icons/icon-192.png"));
const targetMobileConfig = path.join(downloadsDir, "nova-iphone.mobileconfig");
writeFileSync(
  targetMobileConfig,
  buildMobileConfigPlist(iconPng.toString("base64")),
  "utf8",
);
if (existsSync("/usr/bin/plutil")) {
  execFileSync("/usr/bin/plutil", ["-lint", targetMobileConfig], {
    stdio: "pipe",
  });
}
const iphoneProfileMeta = fileInfo(
  targetMobileConfig,
  `${RELEASE_ASSET_BASE}/nova-iphone.mobileconfig`,
);

// 3. Apple Health Shortcut (.shortcut) — signed ONLY via macOS `shortcuts sign`
const targetShortcut = path.join(
  downloadsDir,
  "nova-apple-health-sync.shortcut",
);
rmSync(targetShortcut, { force: true });
let iphoneShortcutMeta = {
  filename: "nova-apple-health-sync.shortcut",
  href: `${RELEASE_ASSET_BASE}/nova-apple-health-sync.shortcut`,
  bytes: 0,
  sha256: null,
  available: false,
  signed: false,
};

if (
  existsSync("/usr/bin/shortcuts") &&
  existsSync("/usr/bin/plutil")
) {
  const workDir = mkdtempSync(path.join(tmpdir(), "nova-shortcut-"));
  try {
    const unsignedXml = path.join(workDir, "unsigned.plist");
    const unsignedBin = path.join(workDir, "unsigned.shortcut");
    writeFileSync(unsignedXml, buildShortcutPlist(), "utf8");
    execFileSync(
      "/usr/bin/plutil",
      ["-convert", "binary1", "-o", unsignedBin, unsignedXml],
      { stdio: "pipe" },
    );
    execFileSync(
      "/usr/bin/shortcuts",
      [
        "sign",
        "--mode",
        "anyone",
        "--input",
        unsignedBin,
        "--output",
        targetShortcut,
      ],
      { stdio: "pipe" },
    );
    if (existsSync(targetShortcut) && statSync(targetShortcut).size > 0) {
      chmodSync(targetShortcut, 0o644);
      iphoneShortcutMeta = fileInfo(
        targetShortcut,
        `${RELEASE_ASSET_BASE}/nova-apple-health-sync.shortcut`,
        { signed: true },
      );
    } else {
      rmSync(targetShortcut, { force: true });
    }
  } catch (err) {
    rmSync(targetShortcut, { force: true });
    console.warn(
      "Apple Shortcut signing skipped (unauthenticated host or offline):",
      err instanceof Error ? err.message : String(err),
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

// 4. iOS SwiftUI + HealthKit Companion Bundle (.zip)
const targetIosZip = path.join(downloadsDir, "nova-ios-companion.zip");
rmSync(targetIosZip, { force: true });
execFileSync(
  "zip",
  ["-rq", targetIosZip, "NovaCompanion", "-x", "*/.DS_Store", ".DS_Store"],
  { cwd: path.join(rootDir, "ios"), stdio: "pipe" },
);
const iosCompanionZipMeta = fileInfo(
  targetIosZip,
  `${RELEASE_ASSET_BASE}/nova-ios-companion.zip`,
);

const manifest = {
  version: VERSION,
  generatedAt: new Date().toISOString(),
  packages: {
    androidApk: androidApkMeta,
    iphoneProfile: iphoneProfileMeta,
    iphoneShortcut: iphoneShortcutMeta,
    iosCompanionZip: iosCompanionZipMeta,
  },
};

writeFileSync(
  path.join(downloadsDir, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
  "utf8",
);

console.log(JSON.stringify(manifest, null, 2));
