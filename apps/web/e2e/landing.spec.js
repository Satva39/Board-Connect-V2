import { test, expect } from '@playwright/test';

test('home page presents the BoardConnect game platform', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero-copy h1')).toContainText('Good games.');
  await expect(page.getByRole('button', { name: /explore games/i })).toBeVisible();
});

test('registration exposes a working show-password control', async ({ page }) => {
  await page.goto('/register');
  await expect(page.locator('.auth-heading h1')).toHaveText('Let’s get you playing.');

  const passwordInput = page.locator('input[autocomplete="new-password"]');
  const showPasswordButton = page.getByRole('button', { name: /show password/i });
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await expect(showPasswordButton).toBeVisible();
  await showPasswordButton.click();
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await expect(page.getByRole('button', { name: /hide password/i })).toBeVisible();
});
