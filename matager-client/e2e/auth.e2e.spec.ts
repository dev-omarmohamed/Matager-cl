import { test, expect, type Page } from "@playwright/test";

const API_BASE = process.env.E2E_API_URL || "http://localhost:4010/api/v1";
const AUTH_EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const FIRESTORE_EMULATOR = process.env.FIRESTORE_EMULATOR_HOST || "";
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "matager-egv01";

async function clearEmulators() {
  await fetch(`http://${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/accounts`, {
    method: "DELETE",
    headers: { Authorization: "Bearer owner" },
  });
  if (FIRESTORE_EMULATOR) {
    await fetch(
      `http://${FIRESTORE_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      {
        method: "DELETE",
        headers: { Authorization: "Bearer owner" },
      },
    ).catch(() => null);
  }
}

async function getFirebaseEmulatorAccountByEmail(email: string) {
  const res = await fetch(
    `http://${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer owner",
      },
      body: JSON.stringify({
        email: [email.toLowerCase()],
      }),
    },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { users?: any[] };
  return data.users?.[0] || null;
}

async function getFirestoreDoc(collection: string, docId: string) {
  const res = await fetch(
    `http://${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${collection}/${encodeURIComponent(docId)}`,
    {
      headers: { Authorization: "Bearer owner" },
    },
  );
  if (!res.ok) return null;
  return (await res.json()) as any;
}

async function getLatestPasswordResetOobCode(email: string): Promise<string | null> {
  const res = await fetch(
    `http://${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/oobCodes`,
    {
      headers: { Authorization: "Bearer owner" },
    },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { oobCodes?: Array<{ email: string; oobCode: string; requestType: string }> };
  const matches = (data.oobCodes || []).filter(
    (c) =>
      c.email?.toLowerCase() === email.toLowerCase() &&
      c.requestType === "PASSWORD_RESET",
  );
  return matches.length > 0 ? matches[matches.length - 1].oobCode : null;
}

async function clickWizardContinue(page: Page, expectedNextStep?: number) {
  await page.locator('[role="dialog"] button.msm-next').last().click();
  if (expectedNextStep) {
    await expect(
      page.locator(`[role="dialog"] [aria-label="Step ${expectedNextStep} of 6"]`),
    ).toBeVisible();
    // Wait for AnimatePresence popLayout exit animation (220ms) to settle
    await expect(page.locator('[role="dialog"] button.msm-next')).toHaveCount(1);
  }
}

async function completeSignupWizardSteps(
  page: Page,
  opts: {
    storeName: string;
    legalName: string;
    address: string;
    email: string;
    phone: string;
    password: string;
  },
) {
  // Step 1 -> Step 2 (Plan)
  await clickWizardContinue(page, 2);

  // Step 2: Store Name & Legal Name
  const textInputsStep2 = page.locator('[role="dialog"] input[type="text"]');
  await textInputsStep2.nth(0).fill(opts.storeName);
  await textInputsStep2.nth(1).fill(opts.legalName);
  await clickWizardContinue(page, 3);

  // Step 3: Category (default selected)
  await clickWizardContinue(page, 4);

  // Step 4: Location & Address
  await page.locator('[role="dialog"] input[type="text"]').last().fill(opts.address);
  await clickWizardContinue(page, 5);

  // Step 5: Email, Phone, Password
  await page.locator('[role="dialog"] input[type="email"]').fill(opts.email);
  await page.locator('[role="dialog"] input[type="tel"]').fill(opts.phone);
  await page.locator('[role="dialog"] input[type="password"]').fill(opts.password);
  await clickWizardContinue(page, 6);

  // Step 6: Review & Launch
  await page.getByRole("button", { name: /Pay & Launch|ادفع وأطلق/i }).last().click();
}

async function signInViaModal(page: Page, email: string, password: string) {
  await page.goto("/?auth=signin", { waitUntil: "domcontentloaded" });
  await expect(page.locator('[role="dialog"]')).toBeVisible();
  await page.locator('[role="dialog"] input[type="email"]').fill(email);
  await page.locator('[role="dialog"] input[type="password"]').fill(password);
  await page.locator('[role="dialog"] button[type="submit"]').click();
}

async function signOutFromDashboard(page: Page) {
  await page.getByRole("button", { name: /Account menu|قائمة الحساب/i }).click();
  await page.getByRole("button", { name: /Sign Out|تسجيل الخروج/i }).click();
  await page.waitForURL(/\/landing/);
}

test.describe.serial("Comprehensive Authentication E2E Lifecycle (AUTH-001 through AUTH-025)", () => {
  const testEmail = `e2e.merchant.${Date.now()}@matager.test`;
  const initialPassword = "InitialPassword#2026";
  const newPassword = "UpdatedPassword#2026";
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  let createdUid = "";
  let createdStoreId = "";
  let capturedOobCode = "";

  test.beforeAll(async () => {
    // Ensure backend is healthy and running against Firebase Emulator
    const healthRes = await fetch(`${API_BASE}/health`);
    expect(healthRes.ok).toBeTruthy();
    const health = (await healthRes.json()) as any;
    expect(health?.data?.dependencies?.firebaseAdmin).toBe("emulator");

    await clearEmulators();
  });

  test.beforeEach(async ({ page }) => {
    // Prevent external third-party font/icon CDNs from stalling headless browser navigation
    await page.route(
      /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)\//,
      (route) => route.abort(),
    );
  });

  test("AUTH-001 to AUTH-004: Sign Up page loads and validates empty, invalid email, and weak password", async ({
    page,
  }) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // AUTH-001: Open Sign Up modal
    await page.goto("/?auth=signup", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await expect(page.locator('[role="dialog"]')).toContainText(/Step 1|الخطوة 1/i);

    // Move to Step 2 and test AUTH-002: empty registration form validation
    await clickWizardContinue(page, 2);
    await clickWizardContinue(page);
    await expect(page.locator('[role="dialog"]')).toContainText(/Please enter your store name|يرجى إدخال اسم المتجر/i);

    // Fill Step 2, Step 3, Step 4 to reach Step 5 (credentials)
    const textInputsStep2 = page.locator('[role="dialog"] input[type="text"]');
    await textInputsStep2.nth(0).fill("Matager E2E Boutique");
    await textInputsStep2.nth(1).fill("Matager E2E Owner");
    await clickWizardContinue(page, 3);
    await clickWizardContinue(page, 4);
    await page.locator('[role="dialog"] input[type="text"]').last().fill("15 Tahrir St, Cairo");
    await clickWizardContinue(page, 5);

    // AUTH-003: Invalid email rejected
    await page.locator('[role="dialog"] input[type="email"]').fill("not-an-email");
    await page.locator('[role="dialog"] input[type="tel"]').fill("1012345678");
    await page.locator('[role="dialog"] input[type="password"]').fill(initialPassword);
    await clickWizardContinue(page);
    await expect(page.locator('[role="dialog"]')).toContainText(/valid email|بريد إلكتروني صحيح/i);

    // AUTH-004: Weak password (< 8 chars) rejected
    await page.locator('[role="dialog"] input[type="email"]').fill(testEmail);
    await page.locator('[role="dialog"] input[type="password"]').fill("short");
    await clickWizardContinue(page);
    await expect(page.locator('[role="dialog"]')).toContainText(/at least 8 characters|8 أحرف/i);
  });

  test("AUTH-005 & AUTH-024: Register with valid data creates Firebase Auth user and Firestore profile with matching UID", async ({
    page,
  }) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("401")) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto("/?auth=signup", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[role="dialog"]')).toBeVisible();

    await completeSignupWizardSteps(page, {
      storeName: "Matager E2E Boutique",
      legalName: "Matager E2E Owner",
      address: "15 Tahrir St, Cairo",
      email: testEmail,
      phone: "1012345678",
      password: initialPassword,
    });

    // Success view appears
    await expect(page.locator('[role="dialog"]')).toContainText(/Welcome to Your New Store|مرحباً بك في متجرك الجديد/i, {
      timeout: 20_000,
    });

    // Verify in Firebase Auth Emulator
    const fbAccount = await getFirebaseEmulatorAccountByEmail(testEmail);
    expect(fbAccount).toBeTruthy();
    expect(fbAccount.email).toBe(testEmail);
    createdUid = fbAccount.localId;
    createdStoreId = `store_${createdUid}`;

    // Navigate to dashboard and verify authenticated
    await page.getByRole("button", { name: /Go to Workspace Now|الدخول إلى مساحة العمل الآن/i }).click();
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByRole("button", { name: /Account menu|قائمة الحساب/i })).toBeVisible();

    // AUTH-024: Verify backend database User & Store profile match Firebase UID via /auth/refresh + /auth/me
    const verifiedProfile = await page.evaluate(async (apiBase) => {
      const refreshRes = await fetch(`${apiBase}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      if (!refreshRes.ok) return null;
      const refreshJson = await refreshRes.json();
      const accessToken = refreshJson?.data?.accessToken;
      if (!accessToken) return null;
      const meRes = await fetch(`${apiBase}/auth/me`, {
        credentials: "include",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!meRes.ok) return null;
      const meJson = await meRes.json();
      return meJson?.data || null;
    }, API_BASE);

    expect(verifiedProfile).toBeTruthy();
    expect(verifiedProfile.id).toBe(createdUid);
    expect(verifiedProfile.email).toBe(testEmail);
    expect(verifiedProfile.role).toBe("STORE_OWNER");
    expect(Array.isArray(verifiedProfile.ownedStores)).toBe(true);
    expect(verifiedProfile.ownedStores[0]?.id).toBe(createdStoreId);
    expect(verifiedProfile.ownedStores[0]?.ownerId).toBe(createdUid);
    expect(verifiedProfile.ownedStores[0]?.name).toBe("Matager E2E Boutique");

    if (FIRESTORE_EMULATOR) {
      const userDoc = await getFirestoreDoc("User", createdUid);
      expect(userDoc?.fields?.id?.stringValue).toBe(createdUid);
    }

    // Sign out after registration
    await signOutFromDashboard(page);
  });

  test("AUTH-006: Register using existing email is rejected cleanly", async ({ page }) => {
    await page.goto("/?auth=signup", { waitUntil: "domcontentloaded" });
    await completeSignupWizardSteps(page, {
      storeName: "Duplicate Store",
      legalName: "Duplicate Owner",
      address: "20 Giza St",
      email: testEmail,
      phone: "1098765432",
      password: initialPassword,
    });

    await expect(page.locator('[role="dialog"]')).toContainText(/already exists/i, {
      timeout: 15_000,
    });
  });

  test("AUTH-011: Access protected route without login redirects to sign in (even with ?storeId param)", async ({
    page,
  }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/auth=signin/);
    await expect(page.locator('[role="dialog"]')).toBeVisible();

    // Even passing an explicit ?storeId= must NOT bypass auth!
    await page.goto(`/dashboard?storeId=${createdStoreId}`, { waitUntil: "domcontentloaded" });
    await page.waitForURL(/auth=signin/);
    await expect(page.locator('[role="dialog"]')).toBeVisible();
  });

  test("AUTH-008 & AUTH-009: Sign in with wrong password and unknown email display proper errors", async ({
    page,
  }) => {
    // AUTH-008: Incorrect password
    await signInViaModal(page, testEmail, "WrongPassword!999");
    await expect(page.locator('[role="dialog"]')).toContainText(/Invalid email or password|غير صحيحة/i);

    // AUTH-009: Unknown email
    await signInViaModal(page, "unknown.user@matager.test", initialPassword);
    await expect(page.locator('[role="dialog"]')).toContainText(/Invalid email or password|غير صحيحة/i);
  });

  test("AUTH-007 & AUTH-010: Sign in with valid credentials and verify session persists across refresh", async ({
    page,
  }) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await signInViaModal(page, testEmail, initialPassword);
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByRole("button", { name: /Account menu|قائمة الحساب/i })).toBeVisible();

    // AUTH-010: Refresh authenticated page -> must remain on /dashboard and authenticated
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("button", { name: /Account menu|قائمة الحساب/i })).toBeVisible();

    // Navigate through protected sections
    const sectionNav = page.locator('nav[aria-label*="Dashboard"], nav[aria-label*="أقسام"]');
    await sectionNav.getByRole("button", { name: /^Catalog$|^الكتالوج$/i }).click();
    await expect(page).toHaveURL(/#catalog/);
    await sectionNav.getByRole("button", { name: /^Store$|^المتجر$/i }).click();
    await expect(page).toHaveURL(/#store/);

    // Sign out for next scenarios
    await signOutFromDashboard(page);
  });

  test("AUTH-018, AUTH-019 & AUTH-020: After sign out, protected routes deny access and refresh stays logged out", async ({
    page,
  }) => {
    // Sign in first
    await signInViaModal(page, testEmail, initialPassword);
    await page.waitForURL(/\/dashboard/);

    // AUTH-018: Sign out
    await signOutFromDashboard(page);
    await expect(page).toHaveURL(/\/landing/);

    // AUTH-019: Attempt to access /dashboard after logout -> redirected to sign-in
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/auth=signin/);

    // AUTH-020: Refresh after logout -> remains logged out
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/auth=signin/);
  });

  test("AUTH-012, AUTH-013, AUTH-014, AUTH-015, AUTH-016, AUTH-017: Full Forgot Password & Password Reset lifecycle", async ({
    page,
  }) => {
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // AUTH-012: Request password reset via Forgot Password UI
    await page.goto("/?auth=signin", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await page.getByRole("button", { name: /Forgot password|نسيت كلمة المرور/i }).click();
    await expect(page.locator('[role="dialog"]')).toContainText(/Reset your password|إعادة تعيين كلمة المرور/i);
    await expect(page.locator('[role="dialog"] input[type="email"]')).toHaveCount(1);
    await page.locator('[role="dialog"] input[type="email"]').fill(testEmail);
    await page.getByRole("button", { name: /Send reset link|إرسال رابط الاستعادة/i }).click();
    await expect(page.locator('[role="dialog"]')).toContainText(/Password reset link sent|تم إرسال رابط إعادة التعيين/i);

    // Fetch real oobCode from Firebase Auth Emulator
    capturedOobCode = (await getLatestPasswordResetOobCode(testEmail)) || "";
    expect(capturedOobCode.length).toBeGreaterThanOrEqual(16);

    // AUTH-014: Invalid reset code shows appropriate error
    await page.goto("/reset-password?oobCode=invalid-reset-code-1234567890", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("reset-invalid")).toBeVisible();

    // AUTH-013: Open valid reset link -> reset page loads form
    await page.goto(`/reset-password?oobCode=${encodeURIComponent(capturedOobCode)}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("reset-form")).toBeVisible();

    // Verify password mismatch validation
    await page.locator("#new-password").fill(newPassword);
    await page.locator("#confirm-password").fill("DifferentPassword!999");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByTestId("reset-error")).toContainText(/do not match|غير متطابقتين/i);

    // AUTH-015: Submit matching new password -> succeeds
    await page.locator("#confirm-password").fill(newPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByTestId("reset-success")).toBeVisible();

    // AUTH-016: Login with OLD password -> rejected
    await signInViaModal(page, testEmail, initialPassword);
    await expect(page.locator('[role="dialog"]')).toContainText(/Invalid email or password|غير صحيحة/i);

    // AUTH-017: Login with NEW password -> succeeds
    await signInViaModal(page, testEmail, newPassword);
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByRole("button", { name: /Account menu|قائمة الحساب/i })).toBeVisible();

    // Sign out
    await signOutFromDashboard(page);
  });

  test("AUTH-021: Repeat authentication lifecycle works cleanly without inconsistent state", async ({
    page,
  }) => {
    await signInViaModal(page, testEmail, newPassword);
    await page.waitForURL(/\/dashboard/);
    await signOutFromDashboard(page);

    await signInViaModal(page, testEmail, newPassword);
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByRole("button", { name: /Account menu|قائمة الحساب/i })).toBeVisible();
    await signOutFromDashboard(page);
  });

  test("AUTH-022: Simulate network failure during sign in is handled gracefully", async ({ page }) => {
    await page.route("**/api/v1/auth/login", (route) => route.abort("failed"));
    await signInViaModal(page, testEmail, newPassword);
    await expect(page.locator('[role="dialog"]')).toContainText(/Network error|تعذر الاتصال بالخادم/i);
    await page.unroute("**/api/v1/auth/login");
  });

  test("AUTH-023: Simulate expired authentication token triggers clean logout and redirect", async ({
    page,
  }) => {
    await signInViaModal(page, testEmail, newPassword);
    await page.waitForURL(/\/dashboard/);

    // Clear cookies (simulating expired/revoked refresh cookie) and force 401 on next API call
    await page.context().clearCookies();
    await page.route("**/api/v1/auth/refresh", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ success: false, error: { code: "HTTP_401", message: "Refresh token expired" } }),
      }),
    );

    // Reloading or making an authenticated request recovers cleanly by redirecting to sign-in
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForURL(/auth=signin/);
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await page.unroute("**/api/v1/auth/refresh");
  });

  test("AUTH-025: Verify zero uncaught page errors or critical auth console errors", async () => {
    expect(pageErrors).toEqual([]);
    const criticalErrors = consoleErrors.filter(
      (msg) => !msg.includes("Failed to load resource") && !msg.includes("ERR_FAILED"),
    );
    expect(criticalErrors).toEqual([]);
  });
});
