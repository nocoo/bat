import { expect, test } from "@playwright/test";

test.describe("Host detail page", () => {
	const alphaHid = "f0d3fd30";

	test("renders header, network labels, breadcrumb, and system info", async ({ page }) => {
		await page.goto(`/hosts/${alphaHid}`);
		await page.waitForLoadState("domcontentloaded");

		await expect(page.getByRole("heading", { name: "alpha.test.local" })).toBeVisible({
			timeout: 15_000,
		});
		await expect(page.getByRole("link", { name: "Hosts" }).first()).toBeVisible();

		const networkHeader = page.getByText("Network", { exact: true }).locator("..");
		await expect(networkHeader.getByText("Inbound", { exact: true })).toBeVisible();
		await expect(networkHeader.getByText("Outbound", { exact: true })).toBeVisible();

		await expect(page.getByText("Ubuntu 24.04")).toBeVisible();
		await expect(page.getByText("x86_64")).toBeVisible();
		await expect(page.getByText("Intel Xeon E5-2680 v4")).toBeVisible();
		await expect(page.getByText("6.8.0-45-generic")).toBeVisible();
		await expect(page.getByText("0.9.99").first()).toBeVisible();

		const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb navigation", exact: true });
		await expect(breadcrumb).toBeVisible();
		await breadcrumb.getByRole("link", { name: "Hosts" }).click();
		await expect(page).toHaveURL("/hosts");
	});

	test("time range segment changes the metrics request and supports keyboard selection", async ({
		page,
	}) => {
		await page.goto(`/hosts/${alphaHid}`);
		const picker = page.getByRole("radiogroup", { name: "Time range", exact: true });
		for (const name of ["1h", "6h", "24h", "7d", "30d", "90d"]) {
			await expect(picker.getByRole("radio", { name, exact: true })).toBeVisible();
		}
		await expect(picker.getByRole("radio", { name: "1h", exact: true })).toBeChecked();

		const sixHours = picker.getByRole("radio", { name: "6h", exact: true });
		const response = page.waitForResponse((result) => {
			const url = new URL(result.url());
			return (
				url.pathname.endsWith(`/api/hosts/${alphaHid}/metrics`) &&
				Number(url.searchParams.get("to")) - Number(url.searchParams.get("from")) === 21600
			);
		});
		await sixHours.click();
		expect((await response).ok()).toBe(true);
		await expect(sixHours).toBeChecked();
		const day = picker.getByRole("radio", { name: "24h", exact: true });
		await day.focus();
		await day.press("Space");
		await expect(day).toBeChecked();
	});

	test("navigating from hosts list to detail and back", async ({ page }) => {
		await page.goto("/hosts");
		await page.waitForLoadState("domcontentloaded");
		await expect(page.locator('[data-testid="host-row"]').first()).toBeVisible({
			timeout: 15_000,
		});

		await page.getByText("alpha.test.local").click();
		await expect(page).toHaveURL(/\/hosts\/f0d3fd30/);
		await expect(page.getByRole("heading", { name: "alpha.test.local" })).toBeVisible({
			timeout: 15_000,
		});

		const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb navigation", exact: true });
		await breadcrumb.getByRole("link", { name: "Hosts" }).click();
		await expect(page).toHaveURL("/hosts");
	});

	test("unknown host shows fallback UI", async ({ page }) => {
		await page.goto("/hosts/00000000");
		await page.waitForLoadState("domcontentloaded");

		await expect(page.getByRole("link", { name: "Hosts" }).first()).toBeVisible({
			timeout: 15_000,
		});
	});

	test("Active Alerts card wraps long alert messages without truncation", async ({ page }) => {
		const longMessage =
			"1 systemd unit(s) failed: le-internal-cert-renewal-long-service-name.service";
		await page.route("**/api/alerts", async (route) => {
			const response = await route.fetch();
			const alerts = (await response.json()) as Array<Record<string, unknown>>;
			const patched = alerts.map((alert, index) =>
				index === 0 ? { ...alert, rule_id: "systemd_failed", message: longMessage } : alert,
			);
			await route.fulfill({ response, json: patched });
		});

		await page.goto(`/hosts/${alphaHid}`);
		await expect(page.getByRole("heading", { name: /Active Alerts/ })).toBeVisible({
			timeout: 15_000,
		});

		const messageEl = page.getByText(longMessage, { exact: true });
		await expect(messageEl).toBeVisible();
		const box = await messageEl.evaluate((el) => {
			const style = getComputedStyle(el);
			return {
				scrollWidth: el.scrollWidth,
				clientWidth: el.clientWidth,
				height: el.getBoundingClientRect().height,
				lineHeight: Number.parseFloat(style.lineHeight) || 20,
				textOverflow: style.textOverflow,
				whiteSpace: style.whiteSpace,
			};
		});
		expect(box.textOverflow).not.toBe("ellipsis");
		expect(box.whiteSpace).not.toBe("nowrap");
		expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
		expect(box.height).toBeGreaterThan(box.lineHeight * 1.5);
	});

	test("header keeps back button, title, status, tags, and add button aligned on one row", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`/hosts/${alphaHid}`);
		await expect(page.getByRole("heading", { name: "alpha.test.local" })).toBeVisible({
			timeout: 15_000,
		});

		const tagsManager = page.getByTestId("host-tags-manager");
		const tagChip = tagsManager.locator('[role="group"] > span').first();
		const addButton = tagsManager.getByRole("button", { name: "Host tags" });
		await expect(tagChip).toBeVisible();
		await expect(addButton).toBeVisible();

		const backBox = await page.getByRole("link", { name: "Back to hosts" }).boundingBox();
		const headingBox = await page.getByRole("heading", { name: "alpha.test.local" }).boundingBox();
		const statusBox = await page.getByTestId("status-badge").boundingBox();
		const chipBox = await tagChip.boundingBox();
		const addBox = await addButton.boundingBox();

		expect(backBox).not.toBeNull();
		expect(headingBox).not.toBeNull();
		expect(statusBox).not.toBeNull();
		expect(chipBox).not.toBeNull();
		expect(addBox).not.toBeNull();

		if (backBox && headingBox && statusBox && chipBox && addBox) {
			const centerY = (b: { y: number; height: number }) => b.y + b.height / 2;
			const h1Center = centerY(headingBox);
			expect(Math.abs(centerY(backBox) - h1Center)).toBeLessThanOrEqual(3);
			expect(Math.abs(centerY(statusBox) - h1Center)).toBeLessThanOrEqual(3);
			expect(Math.abs(centerY(chipBox) - h1Center)).toBeLessThanOrEqual(3);
			expect(Math.abs(centerY(addBox) - h1Center)).toBeLessThanOrEqual(3);
			expect(addBox.x).toBeGreaterThan(chipBox.x + chipBox.width - 1);
			expect(Math.abs(addBox.height - chipBox.height)).toBeLessThanOrEqual(1);
		}
	});
});
