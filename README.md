# n8n-nodes-b2b-email-verifier

[![CI](https://github.com/PullThePlugItsTooLate/n8n-nodes-b2b-email-verifier/actions/workflows/ci.yml/badge.svg)](https://github.com/PullThePlugItsTooLate/n8n-nodes-b2b-email-verifier/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)

An **n8n community node** (and native **n8n AI Agent Tool** via `usableAsTool: true`) for real-time **B2B Email Verification, Catch-All Detection, Corporate Work-Email Discovery (`First Name + Last Name + Domain`), and Domain Deliverability / SPF / DMARC Security Auditing**.

Powered by the low-latency [**B2B Email Verifier & Work-Email Finder Standby API**](https://apify.com/lightbreak/email-verifier-work-finder-api) on Apify—featuring **zero monthly subscriptions**, **`$5.00/month` free Apify platform credits (~6,600 free email verifications every month)**, and `$0` charges on inconclusive/timeout lookups.

---

## Key Capabilities

* **4 Built-In Operations:**
  1. **Verify Single Email (`verifyEmail`):** Validates RFC 5322/IDN syntax, `100,000+` disposable/burner domains, role-inbox detection, common domain typo suggestions, MX/Null-MX/SPF/DMARC records, B2B mail gateway fingerprinting (`Google Workspace`, `Microsoft 365`, `Proofpoint`, `Mimecast`, `Cloudflare`), HTTPS Port-443 directory checks (Microsoft Entra/Outlook, Gravatar SHA-256, OpenPGP VKD, Company Official Web, GitHub Verified Commits), and live SMTP catch-all status.
  2. **Verify Email Batch (`verifyBatch`):** Verifies comma/newline-separated lists concurrently and emits either **individual n8n items** (`splitItems`, ideal for downstream `IF` / `Filter` routing on `{{$json.isDeliverableSafe}}`) or a **single summary object** (`summaryItem`).
  3. **Find Work Email (`findWorkEmail`):** Resolves and verifies a decision-maker's corporate inbox from `First Name`, `Last Name`, and `Company Domain` (works across both Microsoft 365 and Google Workspace domains; billed **only** when a verified, non-catch-all corporate inbox is confirmed).
  4. **Inspect Domain Deliverability (`inspectDomain`):** Audits MX priority records, mail gateway provider, SPF policy, DMARC `p=reject|quarantine|none` posture, RFC 7505 Null-MX, and disposable status.
* **Native n8n AI Agent Tool (`usableAsTool: true`):** Connect this node directly to an **n8n AI Agent** tool port so autonomous SDR, CRM hygiene, and enrichment agents can verify leads or discover work emails mid-conversation.
* **Zero Runtime Dependencies:** Pure `n8n-workflow` integration (`0` external runtime packages), strict TypeScript, and `n8n Cloud` verification ready.

---

## Installation in n8n

1. In your n8n instance, go to **Settings → Community Nodes**.
2. Click **Install a community node**.
3. Enter:
   ```text
   n8n-nodes-b2b-email-verifier
   ```
4. Check the acknowledgment box and click **Install**.

---

## Credentials Setup (Free `$5/mo` Tier Included)

1. Sign in or create a free account at [Apify Console → Settings → Integrations](https://console.apify.com/settings/integrations) (every free Apify account includes **`$5.00/month` in free usage credits**).
2. Copy your **Personal API Token**.
3. In n8n, create a new **Apify B2B Email Verifier API** credential, paste your token into **Apify API Token**, keep the default **Standby Base URL** (`https://lightbreak--email-verifier-work-finder-api.apify.actor`), and click **Test**.

---

## Example Downstream Routing (`IF` / `Filter` Node)

When running **Verify Single Email** or **Verify Email Batch** (`Split Into Individual Items`), each output item exposes:

```json
{
  "inputEmail": "patrick@stripe.com",
  "normalizedEmail": "patrick@stripe.com",
  "verdict": "valid",
  "reason": "gravatar_verified_mailbox_confirmed_443",
  "qualityScore": 98,
  "isDeliverableSafe": true,
  "isDisposable": false,
  "isRoleAccount": false,
  "isB2BDomain": true,
  "isCatchAll": false,
  "mailGateway": "Google Workspace",
  "domainSecurity": {
    "hasSpf": true,
    "hasDmarc": true,
    "dmarcPolicy": "reject"
  }
}
```

Route cold-outbound leads safely by checking `{{$json.isDeliverableSafe}} === true` (or `{{$json.verdict}} === "valid"`).

---

## License

[MIT](./LICENSE)
