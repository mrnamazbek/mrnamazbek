import { expect, test } from "@playwright/test";

test.describe("Studio Fact History workbench at 320px", () => {
  test.use({ viewport: { width: 320, height: 740 } });

  test("resolves as-of date boundaries with no horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/studio/modules/fact-history");

    await expect(
      page.getByRole("heading", { level: 1, name: "Fact History" }),
    ).toBeVisible();

    const dateInput = page.getByLabel(/As-of date/i);
    await expect(dateInput).toBeVisible();
    await expect(dateInput).toHaveAttribute("type", "date");

    const inspector = page.getByRole("complementary", {
      name: "Current as-of fact",
    });
    await expect(inspector).toContainText("1200 USD");
    await expect(inspector).toContainText("ep-2");

    const historyRegion = page.getByRole("region", {
      name: "Event history",
    });
    await expect(historyRegion).toContainText("ep-1");
    await expect(historyRegion).toContainText("500 USD");
    await expect(historyRegion).toContainText("ep-2");
    await expect(historyRegion).toContainText("1200 USD");

    await dateInput.fill("2026-03-09");
    await expect(inspector).toContainText("No fact yet");

    await dateInput.fill("2026-03-10");
    await expect(inspector).toContainText("500 USD");
    await expect(inspector).toContainText("ep-1");

    await dateInput.fill("2026-03-19");
    await expect(inspector).toContainText("500 USD");
    await expect(inspector).toContainText("ep-1");

    await dateInput.fill("2026-03-20");
    await expect(inspector).toContainText("1200 USD");
    await expect(inspector).toContainText("ep-2");

    await dateInput.fill("");
    await expect(dateInput).toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: "Reset demo", exact: true }).click();
    await expect(dateInput).toHaveValue("2026-03-20");
    await expect(inspector).toContainText("ep-2");

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
