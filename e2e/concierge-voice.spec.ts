import { test, expect, type Page, type Route } from "@playwright/test";
import { DISCLAIMER_VERSION } from "../src/lib/disclaimer";

/**
 * Legal Aid Concierge — voice UI + deterministic turns + LLM escalation.
 *
 * The concierge lives on all public pages: a FAB opens the panel, replies are
 * deterministic (pure engine), voice runs cloud-first with a browser
 * fallback, and unresolved turns escalate to /api/concierge/chat (the LLM
 * brain) which can only ever IMPROVE a turn — on failure the deterministic
 * fallback shows.
 *
 * Voice specifics under test (the v3 rework):
 *   - /api/voice/status now reports WHICH locales the server can voice
 *     (ttsLocales). English (bundled neural voice) → "cloud voice" note;
 *     Arabic in the same deploy → the browser-voice picker/no-voice note.
 *   - The mic button renders only when a speech engine exists.
 *
 * The LLM escalation is exercised through a route mock so the test is
 * deterministic and free: a nonsense message (escalatable fallback) shows the
 * mocked AI reply with the "AI-drafted" note, while a matched message never
 * calls the endpoint.
 */

const AI_REPLY = "مسودة ذكية تجريبية للتحقق من مسار التصعيد.";
const AI_NOTE_AR = "صياغة ذكية — ليست استشارة قانونية";

async function openConcierge(page: Page) {
  // Seeds the returning-visitor state: the legal entry gate only shows when
  // this localStorage key is absent, and every fresh Playwright context is
  // a first-time visitor.
  await page.addInitScript((version: string) => {
    window.localStorage.setItem(
      "disclaimer_accepted",
      JSON.stringify({ version, timestamp: new Date().toISOString() }),
    );
  }, DISCLAIMER_VERSION);
  await page.goto("/");
  await page.locator(".wkc-fab").click();
  await expect(page.locator(".wkc-panel")).toBeVisible();
}

function mockVoiceStatus(locales: string[]) {
  return (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ stt: null, tts: null, zai: locales.length > 0, ttsLocales: locales, quota: {} }),
    });
}

test.describe("concierge panel", () => {
  test("FAB opens the panel with the bilingual welcome and standing disclaimer", async ({ page }) => {
    await openConcierge(page);
    // Default conversation language is Arabic (site locale) → RTL panel.
    await expect(page.locator(".wkc-panel")).toHaveAttribute("dir", "rtl");
    const first = page.locator(".wkc-msg-bot .wkc-bubble-bot").first();
    await expect(first).toContainText("أهلاً بك في ويكيلي");
    await expect(page.locator(".wkc-footer")).toContainText("لا يشكّل توكيلاً قانونياً");
  });

  test("deterministic turns: tracking asks for the reference number, then protects privacy", async ({ page }) => {
    await openConcierge(page);

    await page.locator(".wkc-input").fill("تتبع طلبي");
    await page.locator(".wkc-send").click();
    await expect(page.locator(".wkc-msg-bot .wkc-bubble-bot").last()).toContainText("الرقم المرجعي");

    // A bare reference completes the slot; anonymous users are told to sign
    // in (case lookup is private by design — never leaked to the widget).
    await page.locator(".wkc-input").fill("cm3x8r2k5q");
    await page.locator(".wkc-send").click();
    await expect(page.locator(".wkc-msg-bot .wkc-bubble-bot").last()).toContainText("سجّل الدخول");
  });

  test("auto-detects English and flips the panel to LTR with an English reply", async ({ page }) => {
    await openConcierge(page);
    await page.locator(".wkc-input").fill("what does this site offer exactly?");
    await page.locator(".wkc-send").click();
    await expect(page.locator(".wkc-panel")).toHaveAttribute("dir", "ltr");
    await expect(page.locator(".wkc-msg-bot .wkc-bubble-bot").last()).toContainText("WakeelyPro");
  });

  test("hidden in the professional back-offices", async ({ page }) => {
    // Unauthenticated /admin redirects to the login flow — either way the
    // public concierge must not render there.
    await page.goto("/admin");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".wkc-fab")).toHaveCount(0);
    await expect(page.locator(".wkc-root")).toHaveCount(0);
  });
});

test.describe("concierge voice UI", () => {
  test.beforeEach(async ({ page }) => {
    // Server voice covers English only (the bundled preview voice); no STT.
    await page.route("/api/voice/status", mockVoiceStatus(["en"]));
  });

  test("mic button renders with the browser speech engine as the fallback", async ({ page }) => {
    await openConcierge(page);
    // Headless Chromium exposes the Web Speech API constructor, so the mic
    // renders even with cloud STT unconfigured — the browser engine is the
    // designed fallback (and explains mic errors in the user's language).
    await expect(page.locator(".wkc-mic")).toBeVisible();
    await expect(page.locator(".wkc-mic")).toHaveAttribute("aria-pressed", "false");
  });

  test("voice toggle persists and the locale-aware voice hint is honest", async ({ page }) => {
    await openConcierge(page);

    const toggle = page.locator(".wkc-header button[aria-pressed]");
    await toggle.click(); // spoken replies ON (Arabic conversation by default)
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".wkc-voices")).toBeVisible();
    // Arabic is NOT covered by the server voice (en only) → the browser
    // picker / no-voice note shows, never a false "cloud voice" claim.
    await expect(page.locator(".wkc-voices")).not.toContainText("Cloud neural voice");

    // Switch the conversation to English → now the cloud voice covers it.
    await page.locator(".wkc-input").fill("hello there, can you help me?");
    await page.locator(".wkc-send").click();
    await expect(page.locator(".wkc-voices")).toContainText("Cloud neural voice");

    // The preference survives a reload.
    await expect(async () => {
      expect(await page.evaluate(() => localStorage.getItem("assistant.voiceOn"))).toBe("1");
    }).toPass();
    await page.reload();
    await page.locator(".wkc-fab").click();
    await expect(page.locator(".wkc-header button[aria-pressed]")).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("concierge LLM escalation", () => {
  test("an unresolved message shows the AI-drafted reply with the AI note", async ({ page }) => {
    let brainCalls = 0;
    await page.route("/api/concierge/chat", (route) => {
      brainCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          turn: { locale: "ar", text: AI_REPLY, actions: [], context: {}, ai: true },
        }),
      });
    });

    await openConcierge(page);
    // Nonsense that matches no keyword, verb stem or practice area → the
    // escalatable fallback path (verified: no NLU stem hits this string).
    await page.locator(".wkc-input").fill("طقطقةة وهمية تماما بلا اي معنى نهائي واللة العظيم");
    await page.locator(".wkc-send").click();

    const last = page.locator(".wkc-msg-bot").last();
    await expect(last).toContainText(AI_REPLY);
    await expect(last).toContainText(AI_NOTE_AR);
    expect(brainCalls).toBe(1);
  });

  test("a matched message never wakes the brain", async ({ page }) => {
    let brainCalls = 0;
    await page.route("/api/concierge/chat", (route) => {
      brainCalls += 1;
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await openConcierge(page);
    await page.locator(".wkc-input").fill("أبحث عن محامٍ عمالي");
    await page.locator(".wkc-send").click();
    await expect(page.locator(".wkc-msg-bot .wkc-bubble-bot").last()).toContainText("محام");

    expect(brainCalls).toBe(0);
  });

  test("a failed escalation silently falls back to the deterministic turn", async ({ page }) => {
    await page.route("/api/concierge/chat", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"provider_error"}' }),
    );

    await openConcierge(page);
    await page.locator(".wkc-input").fill("طقطقةة وهمية تماما بلا اي معنى نهائي واللة العظيم");
    await page.locator(".wkc-send").click();
    // The deterministic fallback copy — no AI note, no crash.
    await expect(page.locator(".wkc-msg-bot .wkc-bubble-bot").last()).toContainText("لم أفهم القصد");
    await expect(page.locator(".wkc-ai-note")).toHaveCount(0);
  });
});
