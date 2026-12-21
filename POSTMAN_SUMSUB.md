# Postman — Sumsub identity verification

Tradesmen complete **ID + liveness** (`id-and-liveness`) after registration. Until Sumsub marks them **APPROVED**, they cannot buy a job lead or send a quote. Dashboard, profile, wallet and messages stay available.

Local: `http://localhost:3000`  
Live: `https://api.tradersinloop.co.uk`

Sumsub dashboard webhook URL (POST):

- Live: `https://api.tradersinloop.co.uk/api/sumsub/webhook`
- Local (needs a public HTTPS tunnel): `https://YOUR-TUNNEL/api/sumsub/webhook`

---

## What happens

1. Tradesman registers → `kycStatus` is `PENDING`, JWT is returned.
2. Frontend opens `/auth/verify-identity` and calls `POST /api/sumsub/access-token`.
3. Sumsub WebSDK collects ID + live selfie.
4. Sumsub sends `POST /api/sumsub/webhook`.
5. Backend sets `kycStatus` to `APPROVED` (`GREEN`) or `REJECTED` (`RED`) and updates `tradesmanProfile.isVerified`.

Existing tradesmen were grandfathered as `APPROVED` in the migration.

---

## Postman variables

| Variable | Save from |
|---|---|
| `baseUrl` | `http://localhost:3000` or live API |
| `tradesmanToken` | tradesman register/login `data.token` |

Authorization: **Bearer Token** on access-token and status. Webhook has no Bearer token.

---

## 1. Register a tradesman

```
POST {{baseUrl}}/api/auth/register
```

```json
{
  "fullName": "Alex Plumber",
  "email": "alex.kyc@test.com",
  "phoneNumber": "+447700900123",
  "houseNumber": "14",
  "streetName": "High Street",
  "city": "London",
  "county": "Greater London",
  "postcode": "SW1A 1AA",
  "password": "Password1",
  "role": "TRADESMAN"
}
```

Save `data.token` → `tradesmanToken`.  
`data.user.kycStatus` should be `PENDING`.

---

## 2. Create a Sumsub access token

Bearer: `{{tradesmanToken}}`

```
POST {{baseUrl}}/api/sumsub/access-token
```

No body.

Expected:

```json
{
  "success": true,
  "message": "Verification session created",
  "data": {
    "token": "eyJ...",
    "userId": "...",
    "kycStatus": "PENDING",
    "levelName": "id-and-liveness"
  }
}
```

Frontend launches the Sumsub WebSDK with `data.token`. Do not put this token in the browser by hand unless you are testing the SDK.

---

## 3. Check status

Bearer: `{{tradesmanToken}}`

```
GET {{baseUrl}}/api/sumsub/status
```

Expected `data.kycStatus`: `PENDING` | `APPROVED` | `REJECTED`.

---

## 4. Webhook (Sumsub → our API)

No auth. Sumsub signs the raw JSON body (`X-Payload-Digest`).

```
POST {{baseUrl}}/api/sumsub/webhook
```

Approved example:

```json
{
  "type": "applicantReviewed",
  "applicantId": "sumsub-applicant-id",
  "externalUserId": "{{tradesmanId}}",
  "reviewResult": {
    "reviewAnswer": "GREEN"
  }
}
```

Rejected: `"reviewAnswer": "RED"`.

`externalUserId` must be the tradesman’s user id from register.

---

## Gated actions (403 until APPROVED)

| Action | Endpoint |
|---|---|
| Buy job lead | `GET /api/jobs/:id?buy=true` |
| Send quote | `POST /api/jobs/:id/quotes` |

Message:

`Complete identity verification before buying jobs or sending quotes.`

---

## Current user includes KYC

```
GET {{baseUrl}}/api/auth/me
```

Includes `kycStatus` and `isVerified`.
