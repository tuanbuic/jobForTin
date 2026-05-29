/**
 * Qualtrics form filler — for QA on surveys you own.
 *
 * Default: DRY_RUN=0 (clicks Submit on the last page). Use DRY_RUN=1 to skip Submit.
 *
 * Each run picks new random answers — exactly one choice per question.
 *
 * Usage:
 *   npm install && npm run install:browsers
 *   npm run fill:dry
 *
 * Options (env):
 *   FORM_URL     — survey URL (required)
 *   RUNS         — number of passes (default: 1)
 *   DRY_RUN      — "1" = do not click Submit (default: 1)
 *   HEADLESS     — "0" to show browser (default: 1)
 *   SLOW_MS      — pause between actions in ms (default: 200)
 *   MAX_PAGES    — safety cap per run (default: 30)
 *   MIN_WAIT_MIN — minutes between runs (default: 1)
 *   MAX_WAIT_MIN — minutes between runs (default: 10)
 */

import { chromium } from "playwright";

const FORM_URL =
  process.env.FORM_URL ??
  "https://kedgebs.eu.qualtrics.com/jfe/form/SV_0Gu5oE4Nsglo1Dw";

const RUNS = Math.max(1, Number(process.env.RUNS ?? 1));
const DRY_RUN = (process.env.DRY_RUN ?? "0") !== "0";
const LOG_CHOICES = (process.env.LOG_CHOICES ?? "1") !== "0";
const HEADLESS = (process.env.HEADLESS ?? "1") !== "0";
const SLOW_MS = Number(process.env.SLOW_MS ?? 200);
const MAX_PAGES = Number(process.env.MAX_PAGES ?? 30);
const MIN_WAIT_MIN = Number(process.env.MIN_WAIT_MIN ?? 1);
const MAX_WAIT_MIN = Number(process.env.MAX_WAIT_MIN ?? 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function randomWaitMinutes() {
  const min = Math.min(MIN_WAIT_MIN, MAX_WAIT_MIN);
  const max = Math.max(MIN_WAIT_MIN, MAX_WAIT_MIN);
  const span = max - min + 1;
  return min + Math.floor(Math.random() * span);
}

/**
 * Pick exactly one random answer per Qualtrics question on the current page.
 * Matrix rows count as one pick per row. A new random set is chosen on every run.
 */
async function fillPageRandomly(page, tag) {
  const choices = await page.evaluate(() => {
    const picked = [];
    const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];

    const isVisible = (el) => {
      if (!el || el.disabled) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none";
    };

    const labelFor = (input) => {
      const id = input.id;
      const label = id
        ? document.querySelector(`label[for="${CSS.escape(id)}"]`)
        : input.closest("label");
      return (label?.textContent || input.value || input.name || "").trim().slice(0, 60);
    };

    const fire = (el) => {
      el.click();
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };

    // Top-level Qualtrics questions only (avoids answering the same question twice)
    const uniqueBlocks = [...document.querySelectorAll(".QuestionOuter")].filter(
      (q) => isVisible(q) && !q.parentElement?.closest(".QuestionOuter")
    );

    for (const q of uniqueBlocks) {
      const qLabel =
        q.querySelector(".QuestionText, .DB, legend")?.textContent?.trim().slice(0, 50) ||
        "question";

      // Matrix / Likert grid: exactly one radio per row
      const rows = q.querySelectorAll(
        "table.ChoiceStructure tbody tr, table tbody tr, .Matrix tbody tr"
      );
      let handled = false;
      for (const row of rows) {
        const radios = [...row.querySelectorAll('input[type="radio"]')].filter(isVisible);
        if (!radios.length) continue;
        handled = true;
        const choice = pickOne(radios);
        fire(choice);
        picked.push({ q: qLabel, type: "matrix-row", answer: labelFor(choice) });
      }
      if (handled) continue;

      // Single-choice (radio): one random option for this question
      const radios = [...q.querySelectorAll('input[type="radio"]')].filter(isVisible);
      if (radios.length) {
        const byName = new Map();
        for (const r of radios) {
          const key = r.name || r.id || "default";
          if (!byName.has(key)) byName.set(key, []);
          byName.get(key).push(r);
        }
        for (const group of byName.values()) {
          const choice = pickOne(group);
          fire(choice);
          picked.push({ q: qLabel, type: "radio", answer: labelFor(choice) });
        }
        continue;
      }

      // Multi-select checkbox list: still only ONE checkbox per question
      const checkboxes = [...q.querySelectorAll('input[type="checkbox"]')].filter(isVisible);
      if (checkboxes.length) {
        const choice = pickOne(checkboxes);
        fire(choice);
        picked.push({ q: qLabel, type: "checkbox", answer: labelFor(choice) });
        continue;
      }

      // Dropdown
      const select = q.querySelector("select:not([disabled])");
      if (select && isVisible(select)) {
        const opts = [...select.options].filter(
          (o) => o.value && (o.textContent || "").trim()
        );
        if (opts.length) {
          const choice = pickOne(opts);
          select.value = choice.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          picked.push({
            q: qLabel,
            type: "select",
            answer: (choice.textContent || "").trim().slice(0, 60),
          });
        }
        continue;
      }

      // Free text (one field per question)
      const text = q.querySelector(
        'textarea:not([disabled]), input[type="text"]:not([disabled]), input[type="email"]:not([disabled]), input[type="number"]:not([disabled])'
      );
      if (text && isVisible(text)) {
        const value =
          text.tagName === "TEXTAREA"
            ? "QA automated response"
            : `qa_${Date.now()}`;
        text.focus();
        text.value = value;
        text.dispatchEvent(new Event("input", { bubbles: true }));
        text.dispatchEvent(new Event("change", { bubbles: true }));
        picked.push({ q: qLabel, type: "text", answer: value });
      }
    }

    return picked;
  });

  if (LOG_CHOICES && choices.length) {
    console.log(`${tag} Picked ${choices.length} answer(s) on this page:`);
    for (const c of choices) {
      console.log(`  • [${c.type}] ${c.q} → ${c.answer}`);
    }
  } else if (LOG_CHOICES) {
    console.log(`${tag} No question blocks detected on this page.`);
  }

  await sleep(SLOW_MS / 2);
}

/** Click Next / Continue; returns 'submit' | 'next' | 'none'. */
async function clickNavigation(page) {
  const submitSelectors = [
    "#EndButton",
    'input#SubmitButton',
    'button:has-text("Submit")',
    'input[value="Submit"]',
    'button:has-text("Gửi")',
    'button:has-text("Envoyer")',
  ];
  const nextSelectors = [
    "#NextButton",
    'input#NextButton',
    'button:has-text("Next")',
    'button:has-text("Suivant")',
    'button:has-text("Tiếp")',
    'input[value="Next"]',
    ".NextButton",
    'button:has-text("→")',
  ];

  for (const sel of submitSelectors) {
    const btn = page.locator(sel).first();
    if (await btn.isVisible().catch(() => false)) {
      return { kind: "submit", locator: btn };
    }
  }
  for (const sel of nextSelectors) {
    const btn = page.locator(sel).first();
    if (await btn.isVisible().catch(() => false)) {
      return { kind: "next", locator: btn };
    }
  }

  // Fallback: match by visible button/input label (Qualtrics varies by skin/locale)
  const fallback = await page.evaluate(() => {
    const submitRe = /submit|send|finish|end|terminer|envoyer|gửi|hoàn thành/i;
    const nextRe = /next|suivant|continue|tiếp|→|›/i;
    const clickables = [
      ...document.querySelectorAll(
        'button, input[type="button"], input[type="submit"], a.QSIFeedbackButton'
      ),
    ];
    let nextEl = null;
    for (const el of clickables) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const label = (el.textContent || el.value || el.getAttribute("aria-label") || "").trim();
      if (!label) continue;
      if (submitRe.test(label)) {
        el.click();
        return "submit";
      }
      if (nextRe.test(label) && !nextEl) nextEl = el;
    }
    if (nextEl) {
      nextEl.click();
      return "next";
    }
    return "none";
  });

  if (fallback === "submit") return { kind: "submit", locator: null };
  if (fallback === "next") return { kind: "next", locator: null };

  // Qualtrics often uses input#NextButton / #EndButton (arrow value, low contrast)
  for (const [id, kind] of [
    ["EndButton", "submit"],
    ["NextButton", "next"],
    ["SubmitButton", "submit"],
  ]) {
    const btn = page.locator(`#${id}, input#${id}`).first();
    if ((await btn.count()) > 0 && (await btn.isEnabled().catch(() => false))) {
      return { kind, locator: btn };
    }
  }

  return { kind: "none" };
}

async function runOnce(browser, runIndex) {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();
  const tag = `[run ${runIndex}/${RUNS}]`;

  try {
    console.log(`${tag} Opening ${FORM_URL}`);
    await page.goto(FORM_URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(1500);

    for (let pageNum = 0; pageNum < MAX_PAGES; pageNum++) {
      console.log(`${tag} Page ${pageNum + 1}: filling…`);
      await fillPageRandomly(page, tag);
      await sleep(SLOW_MS);

      const nav = await clickNavigation(page);
      if (nav.kind === "none") {
        const debug = await page
          .evaluate(() =>
            [...document.querySelectorAll("#NextButton,#EndButton,input[type=button],input[type=submit]")].map(
              (el) => ({
                id: el.id,
                value: el.value,
                disabled: el.disabled,
                display: getComputedStyle(el).display,
              })
            )
          )
          .catch(() => []);
        console.log(`${tag} No Next/Submit — stopping. Buttons:`, debug);
        break;
      }

      if (nav.kind === "submit") {
        if (DRY_RUN) {
          console.log(
            `${tag} DRY_RUN: Submit visible — NOT clicking (set DRY_RUN=0 to submit).`
          );
        } else {
          console.log(`${tag} Clicking Submit…`);
          if (nav.locator) await nav.locator.click({ force: true });
          await page.waitForTimeout(2000);
        }
        break;
      }

      console.log(`${tag} Clicking Next…`);
      if (nav.locator) {
        await nav.locator.click({ force: true });
        await page.waitForLoadState("domcontentloaded").catch(() => {});
      } else {
        await page.waitForLoadState("domcontentloaded").catch(() => {});
      }
      await page.waitForTimeout(800);
    }

    const title = await page.title().catch(() => "");
    console.log(`${tag} Done. Page title: ${title}`);
  } finally {
    await context.close();
  }
}

console.log(
  `Config: RUNS=${RUNS} DRY_RUN=${DRY_RUN} HEADLESS=${HEADLESS} SLOW_MS=${SLOW_MS} WAIT=${MIN_WAIT_MIN}-${MAX_WAIT_MIN}min between runs`
);
if (DRY_RUN) {
  console.log("DRY_RUN is ON — final Submit will not be clicked.");
}

const browser = await chromium.launch({ headless: HEADLESS });

try {
  for (let i = 1; i <= RUNS; i++) {
    await runOnce(browser, i);
    if (i < RUNS) {
      const waitMin = randomWaitMinutes();
      console.log(
        `Waiting ${waitMin} minute(s) before run ${i + 1}/${RUNS}…`
      );
      await sleep(waitMin * 60 * 1000);
    }
  }
} finally {
  await browser.close();
}

console.log("All runs finished.");
