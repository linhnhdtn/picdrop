import { expect, test as setup } from "@playwright/test";

// Log in once; every other test starts from this session (the login form is rate limited).
setup("log in", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Tên đăng nhập").fill(process.env.E2E_USER ?? "admin");
  await page
    .getByLabel("Mật khẩu")
    .fill(process.env.E2E_PASSWORD ?? "picdrop-local");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.context().storageState({ path: "test-results/.auth.json" });
});
