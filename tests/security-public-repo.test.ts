import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

/** Formats of real keys. Example values such as "rzp_test_your_key_id" do not match. */
const SECRET_PATTERNS: Record<string, RegExp> = {
  "MongoDB address with password":
    /mongodb(?:\+srv)?:\/\/(?!user:|username:|your_)[^\s:/@"'<>`]+:[^\s@"'<>`]+@/,
  "Razorpay key": /rzp_(?:live|test)_[A-Za-z0-9]{14}(?![A-Za-z0-9_])/,
  "Google client secret": /GOCSPX-[\w-]{20,}/,
  "Google API key": /AIza[\w-]{35}/,
  "Vercel Blob token": /vercel_blob_rw_[A-Za-z0-9]{10,}_[A-Za-z0-9]{20,}/,
  "Resend key": /re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/,
  "GitHub token": /gh[pousr]_[A-Za-z0-9]{36}/,
  "Private key": /-----BEGIN [A-Z ]*PRIVATE KEY/,
};

// The repository is public, so everything in it can be read by anyone.
describe("Public repository", () => {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => file && fs.existsSync(file));

  it("contains no secret files and no real keys", () => {
    for (const file of files) {
      const isSecretFile = /(^|\/)\.env(?!\.example$)|\.(pem|key|p12)$/.test(file);
      assert.ok(!isSecretFile, `${file} must not be in Git`);
      if (/\.(png|jpe?g|ico|webp|gif|woff2?|pdf)$|package-lock\.json$/i.test(file)) continue;
      const content = fs.readFileSync(file, "utf8");
      for (const [name, pattern] of Object.entries(SECRET_PATTERNS)) {
        // Only the file is named, so the key itself does not end up in public logs.
        assert.ok(!pattern.test(content), `${name} found in ${file}`);
      }
    }
  });

  it("ignores every kind of .env file except the example", () => {
    const ignored = (file: string) => {
      try {
        execFileSync("git", ["check-ignore", "-q", "--no-index", file]);
        return true;
      } catch {
        return false;
      }
    };
    for (const file of [".env", ".env.local", ".env.production", ".env.backup"]) {
      assert.ok(ignored(file), file);
    }
    assert.equal(ignored(".env.example"), false);
  });
});
