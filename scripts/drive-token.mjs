import http from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

let clientId = process.env.GOOGLE_CLIENT_ID;
let secret = process.env.GOOGLE_CLIENT_SECRET;
if (process.argv[2]) {
  try {
    const desktop = JSON.parse(readFileSync(process.argv[2], "utf8")).installed;
    clientId = desktop.client_id;
    secret = desktop.client_secret;
  } catch {
    console.error("Choose the downloaded Desktop app OAuth JSON file.");
    process.exit(1);
  }
}
if (!clientId || !secret || !clientId.endsWith(".apps.googleusercontent.com")) {
  console.error("Run npm run drive:token -- <path-to-desktop-client.json>");
  process.exit(1);
}

function saveCredentials(token) {
  const fields = {
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: secret,
    GOOGLE_REFRESH_TOKEN: token,
  };
  let env = readFileSync(".env.local", "utf8");
  for (const [key, value] of Object.entries(fields)) {
    if (!/^[A-Za-z0-9_./+=~-]+$/.test(value)) throw Error("Invalid OAuth value.");
    env = env.replace(new RegExp("^" + key + "=.*$", "gm"), "");
    env = env.trimEnd() + "\n" + key + "=" + value + "\n";
  }
  writeFileSync(".env.local", env, { mode: 0o600 });
}
const port = 53682,
  redirect = "http://127.0.0.1:" + port,
  state = randomBytes(24).toString("hex"),
  verifier = randomBytes(48).toString("base64url"),
  challenge = createHash("sha256").update(verifier).digest("base64url");
const params = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirect,
  response_type: "code",
  scope: "https://www.googleapis.com/auth/drive.file",
  access_type: "offline",
  prompt: "consent",
  state,
  code_challenge: challenge,
  code_challenge_method: "S256",
});
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect);
  if (
    u.pathname !== "/" ||
    u.searchParams.get("state") !== state ||
    !u.searchParams.get("code")
  ) {
    res.writeHead(400);
    res.end("Authorization was not completed.");
    return;
  }
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code: u.searchParams.get("code"),
        client_id: clientId,
        client_secret: secret,
        redirect_uri: redirect,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.refresh_token)
      throw Error(
        "No refresh token returned. Recheck the OAuth client and consent screen.",
      );
    saveCredentials(j.refresh_token);
    res.end("Drive authorization complete. You can close this tab.");
    console.log("Drive credentials saved in .env.local.");
    server.close();
  } catch (e) {
    res.writeHead(500);
    res.end("Could not complete connection.");
    console.error(e.message);
    server.close();
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    "Open this URL in your own browser and authorize the designated Drive account:\nhttps://accounts.google.com/o/oauth2/v2/auth?" +
      params +
      "\n",
  ),
);
setTimeout(() => {
  console.error("Authorization timed out. Restart the script.");
  server.close();
}, 600000).unref();
