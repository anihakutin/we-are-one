import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const base = process.env.TEST_URL || "http://localhost:3000";
try {
  for (const width of [1360, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 840 } });
    p.setDefaultTimeout(10000);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(base, { waitUntil: "networkidle" });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    const click = (name) => button(name).click();
    for (const label of ["Submit your tree", "View public tree"]) {
      const button = p
        .locator(".mainChoices")
        .getByRole("button", { name: label });
      await button.waitFor();
      const rect = await button.boundingBox();
      assert.ok(rect.y + rect.height < 840 && rect.width >= 140);
    }
    await click("Explore demo");
    await click("Navigate the family tree");
    await p.locator(".pedigree").waitFor();
    assert.equal(
      await p
        .locator(".chartFrame")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
    );
    await click("View Samuel Levin");
    await click("Center on Samuel");
    await click("Share");
    await p.getByText("Link copied", { exact: true }).waitFor();
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      "https://jewishfamilytree.org/#demo-tree/1",
    );
    await click("Back");
    await click("Tree");
    await p.getByLabel("Generations").selectOption("6");
    await click("Zoom in");
    await click("Reset view");
    await click("Fan");
    await p.getByRole("searchbox").fill("Sarah");
    await p.locator(".hits button").first().click();
    await click("Center on Sarah");
    await p
      .locator(".chartProfile h2")
      .filter({ hasText: "Sarah Levin" })
      .waitFor();
    await click("Close");
    await click("Explore demo");
    await click("Review the records");
    const boxes = p.getByRole("checkbox");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    assert.ok(await button("Approve demo link").isDisabled());
    await boxes.nth(1).uncheck();
    await boxes.nth(2).check();
    await click("Approve demo link");
    await p.getByText("Two branches connected").waitFor();
    await click("Restart demo");
    await click("Review the records");
    await click("Hold for evidence");
    await p.getByText("Link left open").waitFor();
    await click("Close");
    await p.locator(".p2").click();
    await p.getByText("Son of Isaac and Chana").waitFor();
    await p.keyboard.press("Escape");
    const triggers = p.getByRole("button", { name: "Begin with your agent" });
    assert.equal(await triggers.count(), width === 390 ? 1 : 2);
    for (const trigger of await triggers.all()) {
      await trigger.click();
      await p
        .getByRole("status")
        .filter({ hasText: "Prompt copied." })
        .first()
        .waitFor();
      assert.match(
        await p.evaluate(() => navigator.clipboard.readText()),
        /independent documentary sources/,
      );
    }
    assert.equal(await p.locator("input[type=file]").count(), 0);
    await p.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await triggers.last().click();
    await p.getByRole("textbox", { name: "Starter prompt" }).waitFor();
    await click("Close prompt");
    assert.equal(
      (
        await p.request.post(base + "/api/tree", {
          data: { action: "dashboard" },
        })
      ).status(),
      403,
    );
    assert.deepEqual(errors, []);
    console.log("Passed public workflow at " + width + "px");
    await p.close();
  }
} finally {
  await browser.close();
}
