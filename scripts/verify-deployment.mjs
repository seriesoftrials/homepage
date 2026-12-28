import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import applications from "../content/applications.json" with { type: "json" };
import { applicationPages, applicationWritePath, currentApplicationPath } from "../content/application-pages.mjs";

const origin = process.env.DEPLOYMENT_URL || "https://seriesoftrials.com";
const revision = process.env.DEPLOYMENT_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const request = (path) => fetch(`${origin}${path}`, { redirect: "manual", signal: AbortSignal.timeout(15000) });
const digest = (body) => createHash("sha256").update(body).digest("hex");

async function verify() {
  const deployment = await request("/api/deployment");
  assert.equal(deployment.status, 200, "Homepage deployment endpoint");
  const status = await deployment.json();
  assert.equal(status.ok, true);
  assert.equal(status.revision, revision, "Deployed homepage commit");
  const beforeOpening = Date.now() < Date.parse(applications.cohorts[applications.current].opensAt);
  const availableApplications = applicationPages.filter(({ path }) => !beforeOpening || path !== applicationWritePath);
  for (const [path, file] of [
    ["/", "index.html"], ["/ver2", "ver2.html"], ["/intro", "intro.html"],
    ["/support", "support.html"], ["/support.css", "support.css"], ["/support.js", "support.js"],
    ["/ver2.css", "ver2.css"], ["/ver2-hero.js", "ver2-hero.js"],
    ["/keyboard-focus.css", "keyboard-focus.css"],
    ["/application.css", "application.css"], ["/application.js", "application.js"],
    ...availableApplications.map(({ path }) => [path, `${path.slice(1)}.html`]),
    ["/live/manage", "live.html"], ["/live.css", "live.css"], ["/live.js", "live.js"],
    ["/serial-shell.css", "serial-shell.css"], ["/serial-page-theme.js", "serial-page-theme.js"],
    ["/member-login.css", "member-login.css"], ["/member-account.css", "member-account.css"],
    ["/profiles/hyoseok-v2-cutout.webp", "profiles/hyoseok-v2-cutout.webp"],
  ]) {
    const response = await request(path);
    assert.equal(response.status, 200, `${path} status`);
    assert.equal(response.headers.get("x-serial-homepage-revision"), revision, `${path} revision`);
    const [remote, local] = await Promise.all([response.arrayBuffer(), readFile(new URL(`../public/grainy/${file}`, import.meta.url))]);
    assert.equal(digest(Buffer.from(remote)), digest(local), `${path} matches this checkout`);
  }
  const applicationEntries = ["/application", currentApplicationPath, "/write"];
  if (beforeOpening) applicationEntries.push(applicationWritePath);
  for (const path of applicationEntries) {
    const response = await request(path);
    assert.equal(response.status, 307, `${path} recruitment redirect`);
    assert.equal(response.headers.get("location"), beforeOpening ? "/" : applicationWritePath, `${path} recruitment destination`);
    await response.body?.cancel();
  }
  for (const path of ["/login", "/people", "/projects"]) {
    const response = await request(path);
    assert.equal(response.status, 200, `${path} backend status`);
    await response.body?.cancel();
  }
  const brand = await request("/brand");
  assert.equal(brand.status, 200, "/brand backend status");
  assert.match(await brand.text(), /href="\/keyboard-focus\.css"/, "/brand loads the shared keyboard focus styles");
  for (const path of ["/members", "/updates"]) {
    const response = await request(path);
    assert.equal(response.status, 303, `${path} requires a session`);
    assert.ok(response.headers.get("location")?.startsWith("/login"), `${path} login redirect`);
    await response.body?.cancel();
  }
  const health = await request("/api/health");
  assert.equal(health.status, 200, "Backend database health");
  assert.equal((await health.json()).ok, true);
  const auth = await request("/api/auth/ready");
  assert.equal(auth.status, 200, "Authentication readiness");
  assert.equal((await auth.json()).available, true);
  const liveEntry = await request("/live");
  assert.equal(liveEntry.status, 302, "Live entry redirects to event management");
  assert.equal(liveEntry.headers.get("location"), "/live/manage");
  await liveEntry.body?.cancel();
  const liveAdmin = await request("/api/live/0000000000/manage");
  assert.equal(liveAdmin.status, 401, "Live administration requires a session");
  assert.equal(liveAdmin.headers.get("content-type")?.split(";")[0], "application/json");
  await liveAdmin.body?.cancel();
  const liveDirectory = await request("/api/live/rooms");
  assert.equal(liveDirectory.status, 401, "The Live room list requires an administrator session");
  await liveDirectory.body?.cancel();
}

for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    await verify();
    console.log(`Verified homepage ${revision} at ${origin}: matching assets, backend health, login configuration and member protection.`);
    break;
  } catch (error) {
    if (attempt === 6) throw error;
    console.log(`Deployment check ${attempt}/6: ${error.message}`);
    await new Promise((done) => setTimeout(done, 5000));
  }
}
