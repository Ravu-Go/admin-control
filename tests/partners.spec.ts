import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockPartners } from './support/partners-api';

test('A16 directory opens a partner record with branches that share or carry their own licence', async ({ page }) => {
  await mockPartners(page);
  await page.goto('/partners');
  await expect(page.getByRole('heading', { name: 'Partners & offers' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add partner…' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'View profile Example Café' }).click();
  await expect(page.getByRole('heading', { name: 'Example Café · Partner record' })).toBeVisible();
  await expect(page.getByText('123-456-789')).toBeVisible();
  await expect(page.getByText('Licence: same as business')).toBeVisible();
  await expect(page.getByText(/BL-KAHAWA-2 · expires/)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await expect(page.getByText('Wasilisha na upate idhini huru.')).toBeVisible();
});

test('A17 submit needs a reason and confirmation and sends one versioned command', async ({ page }) => {
  const state = await mockPartners(page);
  await page.goto('/partners/7');
  await page.getByRole('button', { name: 'Submit for approval…' }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('at least 10 characters');
  expect(state.calls).toHaveLength(0);
  await page.getByLabel('Reason · audited').fill('Fictional partner ready for review.');
  await page.getByRole('checkbox', { name: 'I confirm this decision.' }).check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Recorded' })).toBeVisible();
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]?.path).toMatch(/\/partners\/7\/submit$/);
  expect(state.calls[0]?.body).toEqual({ version: 3, confirmed: true, reason: 'Fictional partner ready for review.' });
  expect(state.calls[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
});

test('merchant shops cannot be approved while TIN and licence are missing', async ({ page }) => {
  await mockPartners(page, ['marketplace.read', 'marketplace.approve']);
  await page.goto('/partners?view=shops');
  await expect(page.getByRole('button', { name: 'Add partner…' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Review shop Example Spares' }).click();
  await expect(page.getByText('Add the business TIN before approval.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Reject' })).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('directory row actions: disable and delete need a reason, then the partner appears under Deleted', async ({ page }) => {
  const state = await mockPartners(page, ['marketplace.read', 'marketplace.manage', 'marketplace.approve']);
  await page.goto('/partners');
  await expect(page.getByRole('link', { name: 'Edit details Example Café' })).toBeVisible();
  await page.getByRole('button', { name: 'More actions Example Café' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Delete partner · archived, history kept');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole('textbox').fill('Fictional partner closed permanently.');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Example Café: Deleted' })).toBeVisible();
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/partners/7/archive', body: { version: 3, confirmed: true, reason: 'Fictional partner closed permanently.' } });
  await page.getByRole('tab', { name: 'Deleted' }).click();
  await expect(page.getByRole('link', { name: 'View profile Example Café' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'More actions Example Café' }).click();
  await expect(page.getByRole('menuitem', { name: 'Reinstate…' })).toBeVisible();
});

test('partner category is one searchable field that can add what was typed', async ({ page }) => {
  test.slow(); // Three accessibility scans.
  await mockPartners(page);
  await page.goto('/partners/7/edit');
  const picker = page.getByRole('combobox', { name: 'Business type' });
  await expect(picker).toHaveValue('Restaurants');
  await expect(picker).toBeEnabled();
  await page.getByRole('button', { name: 'Show business types' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await expect(page.getByRole('option', { name: /Restaurants/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('option')).not.toHaveCount(1); // opening shows every category, not just the current one
  if (process.env.CATEGORY_SHOTS) await page.waitForTimeout(300);
  if (process.env.CATEGORY_SHOTS) await page.screenshot({ path: '/tmp/category-open.png', clip: { x: 220, y: 120, width: 900, height: 560 } });
  // While the list is open base-ui hides the rest of the page from screen readers (focus stays in the field and
  // Tab/Escape close the list), which axe reports as aria-hidden-focus; scan the open list, then the page once closed.
  expect((await new AxeBuilder({ page }).include('[role=listbox]').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.locator('[aria-hidden=true] a, [aria-hidden=true] button')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await picker.click();
  await picker.press('ControlOrMeta+a');
  await picker.pressSequentially('Pharmacies');
  const add = page.getByRole('option', { name: 'Add “Pharmacies” as a new business type' });
  await expect(add).toBeVisible();
  if (process.env.CATEGORY_SHOTS) await page.waitForTimeout(300);
  if (process.env.CATEGORY_SHOTS) await page.screenshot({ path: '/tmp/category-add.png', clip: { x: 220, y: 120, width: 900, height: 560 } });
  await add.click();
  const dialog = page.getByRole('dialog', { name: 'Add business type' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(/^Business type name in English/)).toHaveValue('Pharmacies');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('A17 offers show partner, audience and confirmed redemptions; redemptions and onboarding are listed', async ({ page }) => {
  test.slow(); // Three tabs, each with an accessibility scan.
  const state = await mockPartners(page);
  await page.goto('/partners');
  await page.getByRole('tab', { name: 'Offers' }).click();
  const offers = page.getByRole('table');
  await expect(offers.getByRole('row', { name: /Free coffee with breakfast/ })).toContainText('Example Café');
  await expect(offers.getByRole('row', { name: /Free coffee with breakfast/ })).toContainText('Clients');
  await expect(offers.getByRole('row', { name: /Free coffee with breakfast/ })).toContainText('12 / 100 confirmed · 3 awaiting');
  await expect(offers.getByRole('row', { name: /Free coffee with breakfast/ })).toContainText('TZS 36,000');
  await expect(offers.getByRole('row', { name: /Oil change discount/ })).toContainText('Drivers');
  await expect(offers.getByRole('row', { name: /Oil change discount/ })).toContainText('Expired');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('group', { name: 'Audience' }).getByRole('button', { name: 'Drivers' }).click();
  await expect(offers.getByRole('row', { name: /Free coffee/ })).toHaveCount(0);
  expect(state.queries).toContain('/offers?page=1&audience=drivers');
  await page.getByRole('searchbox', { name: 'Search' }).fill('garage');
  await expect.poll(() => state.queries).toContain('/offers?page=1&q=garage&audience=drivers');

  await page.getByRole('tab', { name: 'Redemptions' }).click();
  const redemptions = page.getByRole('table');
  await expect(redemptions.getByRole('row', { name: /Client 21/ })).toContainText('Free coffee with breakfast');
  await expect(redemptions.getByRole('row', { name: /Client 21/ })).toContainText('Confirmed');
  await expect(redemptions.getByRole('row', { name: /Driver 7/ })).toContainText('TZS 15,000 claimed');
  await expect(redemptions.getByRole('row', { name: /Driver 7/ })).toContainText('Awaiting confirmation');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('tab', { name: 'Onboarding' }).click();
  await expect(page.getByRole('heading', { name: 'Partners in onboarding' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Example Café/ })).toContainText('Preparing');
  await expect(page.getByRole('row', { name: /Example Café/ })).toContainText('Submit and get independent approval.');
  await expect(page.getByRole('row', { name: /Example Spares.*Review shop/ })).toContainText('Add the business TIN before approval.');
  await expect(page.getByRole('link', { name: 'Review shop Example Spares' })).toBeVisible();
  // A merchant-registered shop has no partner record until its documents are verified: it shows as a partner pending review.
  const registered = page.getByRole('row', { name: /Example Spares.*Review documents/ });
  await expect(registered).toContainText('Pending review');
  await expect(registered).toContainText('Missing: TIN, business licence');
  await expect(page.getByRole('link', { name: 'Review documents Example Spares' })).toHaveAttribute('href', '/partners/shops/31');
  expect(state.queries).toContain('/partners?page=1&status=onboarding');
  expect(state.queries).toContain('/shops?page=1&status=onboarding');
  expect(state.queries).toContain('/shops?page=1&status=pending');
  // A partner who signed up but has not registered a business yet is listed from the account itself.
  const signup = page.getByRole('row', { name: /Example Signup/ });
  await expect(signup).toContainText('Business not registered');
  await expect(signup).toContainText('+255 *** *** 601 · e***@example.test');
  expect(state.queries).toContain('/merchant-accounts?page=1');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: /Switch to Swahili/ }).click();
  await page.getByRole('tab', { name: 'Ofa' }).click();
  await expect(page.getByRole('row', { name: /Kahawa bure na kifungua kinywa/ })).toContainText('Wateja');
});

test('Categories tab shows one row per category with its business types, searches, adds and links', async ({ page }) => {
  test.slow(); // Two accessibility scans and two audited changes.
  const state = await mockPartners(page);
  await page.goto('/partners?view=categories');
  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(8); // header, six categories and "No category"
  const maintenance = table.getByRole('row', { name: /Maintenance & repairs/ });
  await expect(maintenance.getByRole('listitem')).toHaveText(['Car wash', 'Fuel stations']);
  await expect(maintenance).toContainText('Maintenance & spare parts.');
  await expect(table.getByRole('row', { name: /No category/ })).toContainText('Restaurants');
  await expect(page.getByText('6 categories · 4 business types')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search categories and business types' }).fill('mafuta');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(page.getByText('1 of 7 categories')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search categories and business types' }).fill('Pharmacies');
  await expect(page.getByText('No category or business type matches “Pharmacies”.')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Add business type', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add business type' });
  await expect(dialog.getByLabel(/^Business type name in English/)).toHaveValue('Pharmacies');
  await dialog.getByLabel(/^Category/).selectOption({ label: 'Health & welfare' });
  await dialog.getByLabel(/^Business type name in Swahili/).fill('Maduka ya dawa');
  await dialog.getByLabel(/^Reason · audited/).fill('Fictional category for pharmacy partners.');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Add business type', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: '“Pharmacies” was added.' })).toBeVisible();
  await expect(table.getByRole('row', { name: /Health & welfare/ })).toContainText('Pharmacies');
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/partner-categories', body: { name: 'Pharmacies', name_sw: 'Maduka ya dawa', business_type_id: '5', confirmed: true } });

  await page.getByRole('button', { name: 'View No category' }).click();
  const view = page.getByRole('dialog', { name: 'No category' });
  await view.getByRole('button', { name: 'Set category Restaurants' }).click();
  const link = page.getByRole('dialog', { name: 'Put “Restaurants” in a category' });
  await link.getByRole('combobox', { name: /^Category/ }).selectOption({ label: 'Training & business' });
  await link.getByLabel(/^Reason · audited/).fill('Fictional link for an older category.');
  await link.getByRole('checkbox').check();
  await link.getByRole('button', { name: 'Save category' }).click();
  await expect(link).toHaveCount(0);
  await expect(view.getByRole('status')).toContainText('“Restaurants” is now under Training & business.');
  await view.getByRole('button', { name: 'Close' }).last().click();
  await expect(table.getByRole('row', { name: /Training & business/ })).toContainText('Restaurants');
  await expect(table.getByRole('row', { name: /No category/ })).toHaveCount(0);
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/partner-categories/1', body: { business_type_id: '6', version: 1, confirmed: true } });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('read-only staff see categories with only View', async ({ page }) => {
  await mockPartners(page, ['marketplace.read']);
  await page.goto('/partners?view=categories');
  await expect(page.getByRole('table').getByRole('row', { name: /No category/ })).toContainText('Restaurants');
  await expect(page.getByRole('button', { name: /Add/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Update|Delete) / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'View Spare parts' })).toBeVisible();
});

test('Categories tab updates a category, and deletes a business type and an empty category after step-up', async ({ page }) => {
  test.slow();
  const state = await mockPartners(page);
  state.partner = { ...state.partner, category: 'Car wash' };
  await page.goto('/partners?view=categories');
  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(8);
  if (process.env.CATEGORY_SHOTS) await page.screenshot({ path: '/tmp/categories-rows.png' });

  const remove = async (subject: string) => {
    const confirm = page.getByRole('dialog', { name: subject });
    await confirm.getByLabel(/^Reason/).fill('Fictional cleanup of the category list.');
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: 'Confirm' }).click();
    const verify = page.getByRole('dialog', { name: /verify|confirm/i });
    await verify.getByLabel('Current password').fill('Fictional password');
    await verify.getByRole('button', { name: 'Verify and continue' }).click();
  };

  await page.getByRole('button', { name: 'Update Maintenance & repairs' }).click();
  const update = page.getByRole('dialog', { name: 'Update Maintenance & repairs' });
  await expect(update.getByLabel('Member benefits in English · optional')).toHaveValue('Maintenance & spare parts.');
  await update.getByLabel('Name in English').fill('Automotive & Mobility');
  await update.getByLabel(/^Reason · audited/).fill('Fictional rename to the owner list.');
  await update.getByRole('checkbox').check();
  await update.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Category “Automotive & Mobility” was updated.' })).toBeVisible();
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/business-types/1', body: { name: 'Automotive & Mobility', name_sw: 'Matengenezo na marekebisho', version: 1, confirmed: true } });

  await page.getByRole('button', { name: 'Delete Automotive & Mobility' }).click();
  const view = page.getByRole('dialog', { name: 'Automotive & Mobility' });
  await expect(view.getByText('To delete Automotive & Mobility, first move or delete the 2 business types under it.')).toBeVisible();
  if (process.env.CATEGORY_SHOTS) await page.screenshot({ path: '/tmp/categories-view.png' });
  await view.getByRole('button', { name: 'Delete business type Car wash' }).click();
  await remove('Delete business type: Car wash');
  await expect(view.getByText('Partners still use “Car wash”')).toBeVisible();
  await view.getByRole('button', { name: 'Delete business type Fuel stations' }).click();
  await remove('Delete business type: Fuel stations');
  await expect(view.getByRole('status')).toContainText('Business type “Fuel stations” was deleted.');
  await expect(view.getByRole('listitem')).toHaveCount(1);
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/partner-categories/2/deletion', body: { version: 1, confirmed: true } });
  await view.getByRole('button', { name: 'Close' }).last().click();

  await page.getByRole('button', { name: 'Delete Insurance' }).click();
  await remove('Delete category: Insurance');
  await expect(page.getByRole('status').filter({ hasText: 'Category “Insurance” was deleted.' })).toBeVisible();
  await expect(table.getByRole('row', { name: /Insurance/ })).toHaveCount(0);
  expect(state.calls.at(-1)).toMatchObject({ path: '/api/v1/admin/console/business-types/3/deletion', body: { version: 1, confirmed: true } });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
