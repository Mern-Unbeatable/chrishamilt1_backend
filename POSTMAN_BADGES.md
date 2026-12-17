# Postman — tradesman badges

Admin creates badges (name + image). A tradesman can select **multiple** badges for their profile, remove them, and they show on profile.

Local: `http://localhost:3000`  
Live: `https://api.tradersinloop.co.uk`

---

## What happens

1. **Admin** uploads a badge name + image.
2. **Tradesman** lists badges, adds one or many to their profile, can remove.
3. Profile (`GET /api/users/profile`, admin tradesman details, public reviews) includes `badges`.

Any admin (including primary admin) can create / edit / delete badges.

---

## Postman variables

| Variable | Save from |
|---|---|
| `baseUrl` | `http://localhost:3000` or live API |
| `adminToken` | admin login |
| `tradesmanToken` | tradesman login |
| `badgeId` | create badge `data.id` |
| `badgeId2` | second badge |

Authorization: **Bearer Token**.  
Create/update badge: Body → **form-data**. Do not set Content-Type manually.

---

## 1. Login

```
POST {{baseUrl}}/api/auth/login
```

Admin:

```json
{
  "email": "admin@tradersinloop.co.uk",
  "password": "Password1"
}
```

Save `data.token` → `adminToken`

Tradesman:

```json
{
  "email": "daniel.flow@test.com",
  "password": "Password1"
}
```

Save `data.token` → `tradesmanToken`

---

## 2. Admin creates a badge

Bearer: `{{adminToken}}`

```
POST {{baseUrl}}/api/admin/badges
```

Body → form-data:

| Key | Type | Value |
|---|---|---|
| name | Text | Gas Safe |
| image | File | *(badge image)* |

Allowed images: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.svg`. Max 5MB.

Save `data.id` → `badgeId`

Create a second badge (e.g. `City & Guilds`) → `badgeId2`

Same name twice → 409.

---

## 3. Admin lists / edits / deletes

Bearer: `{{adminToken}}`

```
GET {{baseUrl}}/api/admin/badges
```

Also public (no admin needed):

```
GET {{baseUrl}}/api/badges
```

Update name, image, or both — same API:

```
PUT {{baseUrl}}/api/admin/badges/{{badgeId}}
```

Body → form-data. Send only the field(s) you want to change:

| What to change | Keys to send |
|---|---|
| Name only | `name` (Text) |
| Image only | `image` (File) |
| Both | `name` (Text) + `image` (File) |

Omitted fields stay as they are. Empty body → 400.

Delete:

```
DELETE {{baseUrl}}/api/admin/badges/{{badgeId}}
```

Deleting a badge also removes it from every tradesman profile.

---

## 4. Tradesman sees all badges

Bearer: `{{tradesmanToken}}` (or any login / none for public list)

```
GET {{baseUrl}}/api/badges
```

---

## 5. Tradesman adds badges to profile

Bearer: `{{tradesmanToken}}`

One API for one badge or many:

```
POST {{baseUrl}}/api/tradesman/badges
```

One:

```json
{
  "badgeIds": ["{{badgeId}}"]
}
```

Many:

```json
{
  "badgeIds": ["{{badgeId}}", "{{badgeId2}}"]
}
```

Already on profile → skipped (no error). Unknown id → 404.

---

## 6. See selected badges

```
GET {{baseUrl}}/api/tradesman/badges
```

Own profile:

```
GET {{baseUrl}}/api/users/profile
```

`data.badges` is an array of `{ id, name, image }`.

Admin view:

```
GET {{baseUrl}}/api/admin/tradesmen/{{tradesmanId}}
```

Public profile (reviews):

```
GET {{baseUrl}}/api/reviews/tradesman/{{tradesmanId}}
```

`data.summary.badges`

---

## 7. Tradesman removes a badge

Bearer: `{{tradesmanToken}}`

```
DELETE {{baseUrl}}/api/tradesman/badges/{{badgeId}}
```

Not on profile → 404.

---

## Order in Postman

1. Login admin + tradesman  
2. POST admin badge (form-data) → `badgeId`  
3. GET `/api/badges`  
4. POST `/api/tradesman/badges` with `badgeIds`  
5. GET profile — badges present  
6. DELETE tradesman badge  
7. PUT / DELETE admin badge  

---

## Errors

| Result | Meaning |
|---|---|
| 400 name/image required | Create without name or file, or update with neither field |
| 401 | Missing token |
| 403 | Not admin / not tradesman |
| 404 | Badge or profile badge not found |
| 409 | Duplicate badge name |
