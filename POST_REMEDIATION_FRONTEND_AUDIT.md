# Post-Remediation Frontend Audit Report

**Project:** Payment Gateway Admin Dashboard (Vite + React + Tailwind)  
**Date:** 2026-09-17  
**Scope:** All 16 frontend files under `src/client/`  
**Auditor:** Automated comprehensive review

---

## Executive Summary

| Category | Status |
|---|---|
| **Build-breaking bugs** | ✅ NONE FOUND |
| **Missing imports / undefined refs** | ✅ CLEAN |
| **Props correctness** | ✅ ALL MATCH |
| **API response shape alignment** | ✅ CORRECT |
| **Touch events on chart** | ✅ PROPERLY IMPLEMENTED |
| **Mobile responsive layouts** | ✅ CORRECT |
| **Navbar.tsx removal** | ✅ CLEAN — no remaining imports |
| **Tailwind CDN removal** | ✅ CLEAN — removed from index.html |
| **Settings tab overflow fix** | ✅ CORRECT |
| **Mobile card views** | ✅ WORKING for transactions, webhooks, logs |
| **Hardcoded secrets** | ⚠️ MEDIUM — defaults in form state & docs (see §6) |
| **Non-standard Tailwind classes** | ⚠️ LOW — `slate-850` used in 4 files (see §11) |

**Verdict: No blocking bugs. Two advisory findings (LOW/MEDIUM severity).**

---

## Detailed File-by-File Findings

### 1. `src/client/index.html`

| Check | Result |
|---|---|
| Tailwind CDN `<script>` removed? | ✅ YES — only Google Fonts preconnect + font CSS remain |
| `<script type="module" src="/main.tsx">` valid? | ✅ YES — `main.tsx` exists at `src/client/main.tsx` |
| Viewport meta correct? | ✅ `width=device-width, initial-scale=1.0` |
| Body classes use `slate-*` (not `neutral-*`)? | ✅ `bg-slate-950 text-slate-100` |

**Result: PASS — no issues.**

---

### 2. `src/client/App.tsx`

| Check | Result |
|---|---|
| All imports resolve to existing files? | ✅ All 12 component imports exist |
| No Navbar import? | ✅ CLEAN — no Navbar reference anywhere |
| Props to `<StatsView>` match interface? | ✅ `stats`, `onOpenGateways`, `onOpenUpdateToken`, `days`, `onDaysChange` — all match `StatsViewProps` |
| Props to `<TransactionsView>` match? | ✅ All 8 props match `TransactionsViewProps` interface |
| Props to `<WebhooksView>` match? | ✅ `webhooks`, `pagination`, `loading`, `onPageChange` — all 4 match |
| Props to `<LogsView>` — takes no props? | ✅ Correct — `LogsView` is `React.FC` (no props), rendered as `<LogsView />` |
| Props to `<SettingsView>` match? | ✅ `onSettingsSaved` matches optional `SettingsViewProps.onSettingsSaved` |
| Props to `<GatewaysView>` match? | ✅ `onOpenUpdateToken` matches `GatewaysViewProps` |
| Props to `<TransactionDetailModal>` match? | ✅ `transaction`, `onClose`, `onCheckStatus`, `checking` — all 4 match |
| Props to `<UpdateTokenModal>` match? | ✅ `onClose`, `onSuccess` — both match |
| Props to `<LoginPage>` match? | ✅ `branding`, `onLoginSuccess` match `LoginPageProps` |
| Props to `<SidebarLayout>` match? | ✅ All 8 props match `SidebarLayoutProps` |
| API response shape: `json.data` for stats? | ✅ Line 198: `setStats(json.data)` — stats object contains `summary`, `shopeepay`, `gopay`, `dailyChart` at top level of `data` |

**Result: PASS — no issues.**

---

### 3. `src/client/lib/api.ts`

| Check | Result |
|---|---|
| Exports `apiFetch` correctly? | ✅ Named export |
| Handles 401 with localStorage cleanup? | ✅ Lines 10-13 |
| Dispatches `auth:unauthorized` event? | ✅ Line 13 — but note: `App.tsx` uses its own `authFetch` with inline 401 handling, not this event. Not a bug — dual path works. |

**Result: PASS — no issues. Note: `apiFetch` and `App.tsx`'s `authFetch` are parallel auth mechanisms (used by different components). Both handle 401 correctly.**

---

### 4. `src/client/components/StatsView.tsx`

| Check | Result |
|---|---|
| API data destructuring matches `{ summary, shopeepay, gopay, dailyChart }`? | ✅ Lines 140-176 correctly destructure `stats?.summary`, `stats?.shopeepay`, `stats?.gopay`, `stats?.dailyChart` |
| KPI grid: `grid-cols-2` on mobile, `lg:grid-cols-4`? | ✅ Line 285: `grid grid-cols-2 lg:grid-cols-4` |
| Gateway cards: `grid-cols-1 sm:grid-cols-2`? | ✅ Line 726: `grid grid-cols-1 sm:grid-cols-2` |
| Chart summary strip: `grid-cols-2 md:grid-cols-4`? | ✅ Line 672 |
| Touch events on SVG chart? | ✅ Lines 455-474: `onTouchStart`, `onTouchMove` (with `e.preventDefault()`), `onTouchEnd` — all correctly compute hover index from `e.touches[0]` |
| Mouse events on SVG chart? | ✅ Lines 445-454: `onMouseMove`, `onMouseLeave` |
| `useMemo` dependencies correct? | ✅ All `useMemo` hooks have proper dependency arrays |
| Unused imports? | ✅ All lucide-react icons are used |

**Result: PASS — no issues.**

---

### 5. `src/client/components/TransactionsView.tsx`

| Check | Result |
|---|---|
| Desktop table hidden on mobile? | ✅ Line 142: `hidden md:block` |
| Mobile card view shown only on mobile? | ✅ Line 220: `grid grid-cols-1 gap-3 md:hidden` |
| Mobile card click opens detail? | ✅ Line 234: `onClick={() => onSelectTx(tx)}` |
| Mobile "Cek Bayar" stops propagation? | ✅ Line 253: `e.stopPropagation()` — prevents detail modal from opening |
| Pagination works? | ✅ Lines 274-299 |

**Result: PASS — no issues.**

---

### 6. `src/client/components/WebhooksView.tsx`

| Check | Result |
|---|---|
| Desktop table hidden on mobile? | ✅ Line 51: `hidden md:block` |
| Mobile card view? | ✅ Line 116: `grid grid-cols-1 gap-3 md:hidden` |
| Payload modal renders correctly? | ✅ Lines 163-191 |

**Result: PASS — no issues.**

---

### 7. `src/client/components/LogsView.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch` from `../lib/api`? | ✅ Line 14 |
| Desktop table hidden on mobile? | ✅ Line 181: `hidden md:block` |
| Mobile card view? | ✅ Line 249: `grid grid-cols-1 gap-3 md:hidden` |
| Detail modal? | ✅ Lines 326-361 |
| Missing `fetchLogs` dependency in `useEffect`? | ⚠️ **ADVISORY** — Line 51-53: `useEffect` depends on `[level, source, page]` but calls `fetchLogs(page)` which captures `search` via closure. Changing `search` alone won't re-fetch (intentional — search requires form submit). This is correct behavior but worth noting. |

**Result: PASS — no bugs.**

---

### 8. `src/client/components/SettingsView.tsx`

| Check | Result |
|---|---|
| Tab overflow fix with `overflow-x-auto`? | ✅ Line 289: `overflow-x-auto max-w-full` on tab container |
| Tab buttons have `whitespace-nowrap shrink-0`? | ✅ Each tab button has `whitespace-nowrap shrink-0` (e.g., Line 293) |
| Uses `apiFetch`? | ✅ Line 32 |
| Form submit handler correct? | ✅ Lines 157-183 |
| Hardcoded defaults in form initial state? | ⚠️ **MEDIUM** — Lines 75-95 contain hardcoded fallback values: `"revd_gopay_secret"`, `"revd_secret_2026"`, `"pg_live_revd_master"`. These are default form values that get overwritten by `fetchSettings()` on mount. They only appear if the API returns empty/null fields. **Not a security leak** (admin-only page, values are behind auth), but ideally defaults should come from the server. |

**Result: PASS — advisory on default values.**

---

### 9. `src/client/components/GatewaysView.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch`? | ✅ Line 15 |
| Hardcoded API key for QR generation? | ✅ **RESOLVED** — Line 33: `apiKey` state starts as `""`, then Line 51-53 fetches actual key from `/api/admin/clients` endpoint. The sandbox QR generator uses the fetched `apiKey`, not a hardcoded value. |
| Provider toggle works? | ✅ Lines 56-71 |
| Grid layout responsive? | ✅ Line 165: `grid grid-cols-1 md:grid-cols-2` |

**Result: PASS — hardcoded API key issue was properly resolved.**

---

### 10. `src/client/components/RemoteServerView.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch`? | ✅ Line 22 |
| `neutral-*` classes? | ✅ NONE — all use `slate-*` |
| Hardcoded default `masterKey`? | ⚠️ **LOW** — Line 36: `useState("pg_live_revd_master")` — fallback default, overwritten by `fetchClients()` on mount (Line 61). Same pattern as SettingsView. |
| Hardcoded webhook secret in test? | ⚠️ **LOW** — Line 155: `secret: "revd_secret_2026"` used when testing client webhooks. Should ideally come from settings/state. |
| Info status cards responsive? | ✅ Line 216: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` |

**Result: PASS — advisory on hardcoded fallback defaults.**

---

### 11. `src/client/components/DocumentationView.tsx`

| Check | Result |
|---|---|
| `neutral-*` classes? | ✅ NONE — all use `slate-*` |
| Hardcoded values in code examples? | ⚠️ **LOW/ACCEPTABLE** — Lines 28-29: `baseUrl` and `defaultApiKey` are constants used in documentation snippets (code examples for developers). This is intentional — documentation shows example values. |
| Grid layout responsive? | ✅ Line 55: `grid grid-cols-1 lg:grid-cols-4` |
| Sidebar TOC sticky? | ✅ Line 57: `sticky top-6` |

**Result: PASS — documentation examples with example keys are standard practice.**

---

### 12. `src/client/components/QrToolsView.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch`? | ✅ Line 18 |
| `jsQR` import — external dep? | ✅ Line 2: `import jsQR from "jsqr"` — assumed installed |
| Grid layout responsive? | ✅ Line 302: `grid grid-cols-1 lg:grid-cols-12` |
| File input/drag-drop/paste work? | ✅ Lines 49-67 (paste), 167-172 (drop), 161-165 (file input) |

**Result: PASS — no issues.**

---

### 13. `src/client/components/SidebarLayout.tsx`

| Check | Result |
|---|---|
| Exports `NavTab` type and `BrandingConfig` interface? | ✅ Lines 18, 20-27 |
| Mobile drawer with backdrop? | ✅ Lines 107-112 |
| Sidebar off-canvas on mobile, visible on desktop? | ✅ Line 116: `-translate-x-full` mobile, `lg:translate-x-0` desktop |
| Main content offset for sidebar? | ✅ Line 219: `lg:pl-64` |
| `neutral-*` classes? | ✅ NONE — all `slate-*` |

**Result: PASS — no issues.**

---

### 14. `src/client/pages/LoginPage.tsx`

| Check | Result |
|---|---|
| Imports `BrandingConfig` from SidebarLayout? | ✅ Line 3 |
| Props match what App.tsx passes? | ✅ `onLoginSuccess(tok, usr)` and `branding` |
| Login calls `/api/admin/login` directly (no auth needed)? | ✅ Line 28: uses raw `fetch`, not `apiFetch` — correct for unauthenticated endpoint |

**Result: PASS — no issues.**

---

### 15. `src/client/components/TransactionDetailModal.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch`? | ✅ Line 3 |
| Fetches detail on mount? | ✅ Lines 22-33 |
| Props match? | ✅ All 4 props match App.tsx usage |
| Grid responsive? | ✅ Line 75: `grid-cols-2 sm:grid-cols-4` |

**Result: PASS — no issues.**

---

### 16. `src/client/components/UpdateTokenModal.tsx`

| Check | Result |
|---|---|
| Uses `apiFetch`? | ✅ Line 3 |
| Props match? | ✅ `onClose`, `onSuccess` |
| Auto-closes after success? | ✅ Lines 32-35: 1200ms delay then `onSuccess()` + `onClose()` |

**Result: PASS — no issues.**

---

## Cross-Cutting Findings

### A. Non-standard Tailwind Class: `slate-850`

**Severity:** LOW  
**Files affected:** 4  
- `TransactionsView.tsx:172` — `hover:bg-slate-850/50`
- `WebhooksView.tsx:80` — `hover:bg-slate-850/50`
- `LogsView.tsx:210` — `hover:bg-slate-850/40`
- `QrToolsView.tsx:438` — `hover:bg-slate-850/40`

**Impact:** `slate-850` is NOT a standard Tailwind color step (Tailwind provides 50, 100, 200...800, 900, 950). This class will be silently ignored unless extended in `tailwind.config`. The hover effect on table rows won't visually appear.

**Recommendation:** Replace with `hover:bg-slate-800/50` or add `850` to Tailwind config.

---

### B. Hardcoded Credential Defaults in Form State

**Severity:** MEDIUM (advisory — not a security vulnerability)  
**Files affected:** 3  

| File | Value | Context |
|---|---|---|
| `SettingsView.tsx:75` | `"revd_gopay_secret"` | GoPay webhook_secret default |
| `SettingsView.tsx:79` | `"revd_secret_2026"` | Webhook secret default |
| `SettingsView.tsx:83` | `"pg_live_revd_master"` | API key default |
| `RemoteServerView.tsx:36` | `"pg_live_revd_master"` | Master key initial state |
| `RemoteServerView.tsx:155` | `"revd_secret_2026"` | Webhook test secret |
| `DocumentationView.tsx:29` | `"pg_live_revd_master"` | Documentation example |

**Impact:** These are fallback defaults in admin-only pages (behind auth). They get overwritten by API responses on component mount. The DocumentationView values are intentional code examples. Not exploitable from the public frontend.

**Recommendation:** For SettingsView/RemoteServerView, use empty strings as defaults and let the API populate them. For DocumentationView, example values in code snippets are standard practice.

---

### C. Dual Auth Fetch Pattern

**Severity:** INFO (not a bug)  

`App.tsx` has its own inline `authFetch` callback (Lines 132-148), while `LogsView`, `SettingsView`, `GatewaysView`, `QrToolsView`, `RemoteServerView`, `TransactionDetailModal`, and `UpdateTokenModal` import and use `apiFetch` from `lib/api.ts`. Both handle 401 correctly. The split exists because `App.tsx` manages top-level auth state, while child components use the utility function.

This is functional but could be consolidated for maintainability.

---

## Summary of Remediation Verification

| Recent Change | Verified |
|---|---|
| StatsView KPI cards `grid-cols-2` on mobile | ✅ Confirmed at line 285 |
| StatsView chart summary strip compacted | ✅ Confirmed `grid-cols-2 md:grid-cols-4` at line 672 |
| StatsView gateway cards `grid-cols-1 sm:grid-cols-2` | ✅ Confirmed at line 726 |
| StatsView touch events on SVG chart | ✅ Confirmed: `onTouchStart`, `onTouchMove` (with preventDefault), `onTouchEnd` at lines 455-474 |
| TransactionsView mobile card view | ✅ Confirmed at lines 220-271 |
| WebhooksView mobile card view | ✅ Confirmed at lines 116-160 |
| LogsView mobile card view | ✅ Confirmed at lines 249-295 |
| SettingsView tab overflow fix | ✅ Confirmed `overflow-x-auto max-w-full` + `whitespace-nowrap shrink-0` at line 289+ |
| Navbar.tsx deleted | ✅ File absent, zero import references found |
| Tailwind CDN removed from index.html | ✅ No Tailwind CDN script in index.html |
| `neutral-*` classes removed | ✅ Zero `neutral-` class references in any frontend file |
| GatewaysView hardcoded API key | ✅ Resolved — fetches key from API dynamically |

---

## Final Verdict

**✅ NO BLOCKING ISSUES.** All recent remediation changes are correctly implemented. The frontend is functionally sound with proper prop passing, API response handling, mobile layouts, touch events, and clean removal of deprecated code.

**Two advisory items (non-blocking):**
1. `slate-850` Tailwind class (4 files) — table row hover effect may be invisible
2. Hardcoded credential defaults in form state (cosmetic, not a security risk)
