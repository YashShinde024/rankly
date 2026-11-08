# Rankly — REST API Reference

All requests must be served over HTTPS. Rate limiting is enforced across all public endpoints.

---

## 1. Audit Operations

### `POST /api/audit`
Initiates a comprehensive website audit across SEO, AEO, and GEO.

- **Request Headers**:
  - `Content-Type: application/json`
  - `Authorization: Bearer <Firebase_ID_Token>` (Optional for guest audits)
- **Request Body**:
  ```json
  {
    "url": "https://example.com",
    "goal": "all",
    "websiteType": "saas",
    "visibility": "public"
  }
  ```
- **Responses**:
  - `200 OK`: Audit completed and stored. Returns full report payload.
  - `400 Bad Request`: Invalid URL, SSRF rejection (`SSRF_BLOCKED`), or invalid options.
  - `403 Forbidden`: Authenticated user email not verified or account deactivated.
  - `429 Too Many Requests`: Rate limit exceeded (guest or user quota).
  - `503 Service Unavailable`: Firestore or target website unreachable.

---

### `GET /api/audit/[id]`
Retrieves a previously computed audit report by its unique ID (`RKL-XXXXXXXXXXXX`).

- **Query Parameters**:
  - `format=full` (Default): Returns full report with all checks.
  - `format=summary`: Returns high-level scores and radar metrics.
- **Responses**:
  - `200 OK`: Returns report document.
  - `404 Not Found`: Audit ID does not exist or has expired.
  - `403 Forbidden`: Audit visibility is set to `private` and caller is not the owner.

---

## 2. Certification & Verification

### `GET /api/certificates/[id]`
Authoritatively verifies certification for a given Certificate ID (`RKL-CERT-XXXXXXXX`), Audit ID (`RKL-XXXXXXXXXXXX`), or canonical domain (`example.com`).

- **Responses**:
  - `200 OK`: Certificate is valid and active.
    ```json
    {
      "certificate": {
        "certificateId": "RKL-CERT-5E7B889634BF5381",
        "auditId": "RKL-1A2B3C4D5E6F",
        "domain": "example.com",
        "overallScore": 98,
        "seoScore": 98,
        "aeoScore": 97,
        "geoScore": 99,
        "certifiedAt": "2026-09-15T12:00:00.000Z",
        "verificationUrl": "https://rankly.nyxen.in/certificate/RKL-CERT-5E7B889634BF5381"
      }
    }
    ```
  - `404 Not Found`: No active certificate exists for the identifier.
  - `409 Conflict`: The certificate has been superseded by a newer qualifying audit.
  - `410 Gone`: Underlying audit record has expired.
  - `503 Service Unavailable`: Verification store is temporarily unreachable.

---

### `GET /api/badge/[id]`
Dynamically serves an authoritative, real-time SVG certification badge for embedding.

- **URL Parameter**: `id` — Certificate ID or canonical domain (e.g. `example.com.svg` or `RKL-CERT-XXXX.svg`).
- **Query Parameters**:
  - `variant`: `standard` (default), `compact`, `pill`, `minimal`, `dark`.
  - `s`: Cryptographic HMAC signature (validated if configured).
- **Headers**:
  - `Content-Type: image/svg+xml; charset=utf-8`
  - `Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400`
- **Output**:
  - Returns rendered SVG graphic corresponding to current certification state (`certified`, `superseded`, `expired`, or `unavailable`).

---

### `GET /api/verified`
Retrieves the paginated directory of verified and certified websites.

- **Query Parameters**:
  - `limit`: Integer (1-50, default 20).
  - `cursor`: Opaque pagination token.
- **Responses**:
  - `200 OK`:
    ```json
    {
      "items": [
        {
          "domain": "example.com",
          "certificateId": "RKL-CERT-5E7B889634BF5381",
          "auditId": "RKL-1A2B3C4D5E6F",
          "overallScore": 98,
          "seoScore": 98,
          "aeoScore": 97,
          "geoScore": 99,
          "certifiedAt": "2026-09-15T12:00:00.000Z"
        }
      ],
      "nextCursor": "eyJsYXN0RG9tYWluIjoiZXhhbXBsZS5jb20ifQ=="
    }
    ```

---

## 3. Account & Profile APIs

### `POST /api/users/sync`
Synchronizes the user profile from Firebase Authentication to Firestore.

- **Headers**: `Authorization: Bearer <ID_TOKEN>`
- **Body**:
  ```json
  {
    "nickname": "alex_dev",
    "bio": "Full-stack engineer",
    "links": {
      "github": "https://github.com/alex",
      "twitter": "https://x.com/alex"
    },
    "onboardingStep": 6
  }
  ```

---

### `POST /api/account/delete`
Initiates account deletion with a 30-day grace period.

- **Headers**: `Authorization: Bearer <ID_TOKEN>`
- **Response**: `200 OK` with `deletionScheduledFor` ISO timestamp.

### `POST /api/account/cancel-deletion`
Cancels pending account deletion and restores active status.

---

## 4. Maintenance & Cron Endpoints

All cron endpoints require `Authorization: Bearer <CRON_SECRET>`.

- `POST /api/cron/account-cleanup`: Permanently cleans up accounts past their 30-day grace period.
- `POST /api/cron/certification-reconciliation?mode=retries|reconcile-directory|all`: Processes pending reconciliation retries and re-indexes verified site rows.

