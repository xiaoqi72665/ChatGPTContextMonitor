const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
const statusComponents = require("../tests/fixtures/openai-components.json");

const root = path.resolve(__dirname, "..");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "token-counter-smoke-"));

function conversation(id, count = 2, text) {
  const mapping = { root: { id: "root", parent: null, message: null } };
  for (let index = 0; index < count; index += 1) {
    const nodeId = `m${index}`;
    mapping[nodeId] = {
      id: nodeId,
      parent: index === 0 ? "root" : `m${index - 1}`,
      message: {
        id: nodeId,
        author: { role: index % 2 ? "assistant" : "user" },
        create_time: index + 1,
        content: { content_type: "text", parts: [text ? `${index}: ${text}` : (index % 2 ? "hello world" : "hello")] }
      }
    };
  }
  mapping.discarded = {
    id: "discarded", parent: "m0",
    message: { id: "discarded", author: { role: "assistant" }, content: { parts: ["discarded alternative"] } }
  };
  return { conversation_id: id, current_node: `m${count - 1}`, mapping };
}

(async () => {
  const browser = await chromium.launchPersistentContext(profile, {
    headless: true,
    channel: "chromium",
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`]
  });
  const requests = [];
  const pages = [];
  let version = "initial";
  const errors = [];
  let releaseSlow;
  const slow = new Promise((resolve) => { releaseSlow = resolve; });
  await browser.route("https://chatgpt.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/session") {
      await route.fulfill({ json: { accessToken: "fixture-token", account: { id: "fixture-account" } } });
      return;
    }
    const match = url.pathname.match(/^\/backend-api\/conversation\/([^/]+)$/);
    if (match) {
      const id = match[1];
      requests.push({ id, turns: url.searchParams.get("num_turns") });
      if (id === "slow") await slow;
      const status = id === "unavailable" ? 503 : id === "limited" ? 429 : id === "reject" && url.searchParams.get("num_turns") === "1000" ? 400 : 200;
      try {
        const data = conversation(id, id === "B" ? 6 : id === "large" ? 1000 : id === "A" && version !== "initial" ? 4 : 2,
          id === "large" ? "hello world ".repeat(256) : null);
        if (id === "A" && version === "edited") data.mapping.m0.message.content.parts = ["hello world"];
        if (id === "A" && version === "branch") {
          data.current_node = "discarded";
          data.mapping.discarded.message.content.parts = ["hello hello hello hello hello"];
        }
        if (id === "paged") {
          data.mapping.m0.parent = "older";
          data.messages = Object.values(data.mapping).filter(({ id }) => /^m\d/.test(id)).map(({ message }) => message);
        }
        await route.fulfill({ status, json: status === 200
          ? data
          : { error: "fixture failure" } });
      } catch (error) {
        if (id !== "slow") throw error;
      }
      return;
    }
    if (url.pathname === "/backend-api/conversations/paged/messages") {
      const before = url.searchParams.get("before");
      pages.push(before);
      const older = { ...conversation("paged").mapping.m0.message, id: "older", create_time: 0 };
      await route.fulfill({ json: { messages: before === "m0" ? [older] : [] } });
      return;
    }
    if (url.pathname.startsWith("/backend-api/")) {
      assert.fail(`Unexpected paging request for a complete mapping: ${url.pathname}`);
    }
    await route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html><head><title>Token Counter Fixture</title></head><body><main><div id="thread" style="height:300px;overflow:auto"><div style="height:3000px" id="history">Fixture</div></div><form><div contenteditable="true">Prompt</div><button aria-label="发送" type="submit">Send</button></form><button data-testid="next-response">Branch</button></main><script type="application/json">${JSON.stringify({ conversation_id: "stale-chat", messages: [{ author: { role: "user" }, content: "wrong chat" }] })}</script></body></html>` });
  });

  try {
    const { normalizeStatus } = await import("../service-status.mjs");
    const worker = browser.serviceWorkers()[0] || await browser.waitForEvent("serviceworker", { timeout: 15_000 });
    assert.match(worker.url(), /background\.mjs$/);
    const serviceStatus = normalizeStatus([
      { status: { indicator: "minor", description: "Degraded Performance" } },
      { components: statusComponents.map((row) => row.name === "Conversations" ? { ...row, status: "partial_outage" } : row) },
      { incidents: [{ name: "Fixture incident", status: "monitoring", incident_updates: [{ body: "<strong>Recovery</strong>" }] }] }
    ], Date.now());
    await worker.evaluate((snapshot) => chrome.storage.session.set({ openaiServiceStatus: snapshot }), serviceStatus);
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("https://chatgpt.com/g/g-p-fixture/c/A");
    const ready = async (messages) => {
      try {
        await page.waitForFunction((count) =>
          document.querySelector("[data-tc-mode]")?.textContent === "完整历史接口 · o200k_base" &&
          Number(document.querySelector("[data-tc-messages]")?.textContent.replace(/[^\d]/g, "")) === count, messages);
      } catch (error) {
        console.error("Badge at failure:", await page.locator("#tc-badge").textContent(), "Requests:", requests, "Errors:", errors);
        throw error;
      }
    };
    const navigate = (id) => page.evaluate((next) => history.pushState({}, "", next ? `/g/g-p-fixture/c/${next}` : "/"), id);

    await ready(2);
    assert.equal(await page.locator("[data-tc-total]").textContent(), "12");
    await page.locator('[data-tc-service][data-service-state="issue"]').waitFor();
    assert.match(await page.locator("[data-tc-service]").getAttribute("aria-label"), /异常/);
    assert.equal((await page.locator("#tc-badge").boundingBox()).width, 232);
    assert.deepEqual(requests, [{ id: "A", turns: "1000" }]);
    console.log("PASS: real background worker and initial branch count");

    await page.evaluate(() => {
      document.body.append(document.createElement("aside"));
      document.querySelector("#history").prepend(document.createElement("article"));
      document.querySelector("#thread").scrollTop = 240;
      document.querySelector("form").addEventListener("submit", (event) => event.preventDefault());
    });
    await wait(4_500);
    assert.equal(requests.length, 1);
    assert.equal(await page.locator("[data-tc-mode]").textContent(), "完整历史接口 · o200k_base");
    assert.equal(await page.locator("#thread").evaluate((element) => element.scrollTop), 240);
    console.log("PASS: scroll and DOM changes did not schedule a history refresh");

    version = "appended";
    await page.locator('button[aria-label="发送"]').dispatchEvent("click");
    await page.locator('button[aria-label="发送"]').evaluate((button) => {
      button.type = "button";
      button.setAttribute("aria-label", "停止");
    });
    for (const text of ["token", "token token", "token token token"]) {
      await page.locator("#history").evaluate((el, value) => { el.textContent = value; }, text);
      await wait(1_300);
    }
    assert.equal(requests.length, 1);
    await page.locator('button[aria-label="停止"]').evaluate((button) => {
      button.type = "submit";
      button.setAttribute("aria-label", "发送");
    });
    await ready(4);
    assert.equal(await page.locator("[data-tc-total]").textContent(), "21");
    assert.equal(requests.length, 2);

    version = "edited";
    await page.locator("main form").evaluate((form) => {
      const save = document.createElement("button");
      save.type = "submit";
      save.textContent = "保存并提交";
      form.append(save);
      form.requestSubmit(save);
    });
    await page.waitForFunction(() => document.querySelector("[data-tc-total]")?.textContent === "22");
    assert.equal(requests.length, 3);
    version = "branch";
    await page.getByTestId("next-response").dispatchEvent("click");
    await ready(2);
    assert.equal(await page.locator("[data-tc-total]").textContent(), "15");
    assert.equal(requests.length, 4);
    assert.equal(await page.locator("#thread").evaluate((element) => element.scrollTop), 240);
    console.log("PASS: generation completion, same-ID edit, branch switch and stable scroll position");

    // No DOM mutation: navigation occurs in the page's world, separate from the content script.
    await navigate("B");
    await ready(6);
    await navigate(null);
    await page.waitForFunction(() => document.querySelector("[data-tc-mode]")?.textContent === "请打开已保存的对话");
    assert.equal(await page.locator("[data-tc-total]").textContent(), "—");
    console.log("PASS: URL-only SPA navigation and new-chat reset");

    const slowRequest = page.waitForRequest(/\/backend-api\/conversation\/slow\?/);
    await navigate("slow");
    await slowRequest;
    await page.waitForFunction(() => document.querySelector("[data-tc-mode]")?.textContent === "正在加载对话");
    assert.equal(await page.locator("[data-tc-total]").textContent(), "—");
    await navigate("C");
    await ready(2);
    releaseSlow();
    await page.waitForFunction(() => document.querySelector("[data-tc-messages]")?.textContent === "2 条消息");
    assert.equal(await page.locator("[data-tc-total]").textContent(), "12");
    console.log("PASS: cancelled load cannot replace the next chat");

    await navigate("unavailable");
    await page.waitForFunction(() => document.querySelector("[data-tc-mode]")?.textContent.includes("无法获取完整对话"));
    assert.equal(await page.locator("[data-tc-total]").textContent(), "—");
    assert.equal(await page.locator("[data-tc-messages]").textContent(), "正在统计");

    await navigate("reject");
    await ready(2);
    assert.deepEqual(requests.filter(({ id }) => id === "reject").map(({ turns }) => turns), ["1000", "100"]);
    console.log("PASS: matching page-state only and 1000-to-100 fallback");

    await navigate("paged");
    await ready(3);
    assert.deepEqual(pages, ["m0", "older"]);

    await navigate("large");
    await page.waitForFunction(() => document.querySelector("[data-tc-mode]")?.textContent.startsWith("正在统计消息"));
    const frameDelay = await page.evaluate(() => new Promise((resolve) => {
      const start = performance.now();
      requestAnimationFrame(() => resolve(performance.now() - start));
    }));
    assert.ok(frameDelay < 1_000, `Counting blocked the page for ${frameDelay}ms`);
    await ready(1000);
    if (process.env.BROWSER_SMOKE_SCREENSHOT) await page.screenshot({ path: process.env.BROWSER_SMOKE_SCREENSHOT });

    await navigate("limited");
    await page.waitForFunction(() => document.querySelector("[data-tc-mode]")?.textContent.includes("无法获取完整对话"));
    assert.deepEqual(requests.filter(({ id }) => id === "limited").map(({ turns }) => turns), ["1000"]);
    assert.equal(errors.length, 0, errors.join("\n"));

    const popup = await browser.newPage();
    await popup.goto(new URL("popup.html", worker.url()).href);
    await popup.waitForFunction(() => document.querySelector("#serviceState").textContent === "异常");
    await popup.locator(".service-panel summary").press("Enter");
    await popup.locator("#serviceComponents").waitFor({ state: "visible" });
    assert.equal(await popup.locator("#serviceComponents li").count(), 37);
    assert.match(await popup.locator("#serviceComponents li").first().textContent(), /Conversations.*部分中断/);
    assert.match(await popup.locator("#serviceIncidents").textContent(), /<strong>Recovery<\/strong>/);
    assert.equal(await popup.locator("#serviceIncidents a").getAttribute("href"), "https://status.openai.com/history");
    assert.match(await popup.locator("#serviceTime").textContent(), /检查时间/);
    await popup.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await popup.locator("#serviceDot").evaluate((dot) => getComputedStyle(dot).transitionDuration), "0s");
    await browser.setOffline(true);
    await popup.waitForFunction(() => document.querySelector("#serviceState").textContent === "未知", null, { timeout: 5_000 });
    await browser.setOffline(false);
    await popup.waitForFunction(() => document.querySelector("#serviceState").textContent === "异常", null, { timeout: 5_000 });
    console.log("PASS: shared status, accessible fixed-width badge, keyboard popup, incident text and reduced motion");
    console.log(JSON.stringify({ passed: true, extensionWorker: worker.url(), requests, countingFrameDelayMs: Math.round(frameDelay) }, null, 2));
  } finally {
    releaseSlow();
    await browser.close();
    // Only remove this test's generated profile, never a real Chrome profile.
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith("token-counter-smoke-")) {
      fs.rmSync(profile, { recursive: true, force: true });
    }
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
