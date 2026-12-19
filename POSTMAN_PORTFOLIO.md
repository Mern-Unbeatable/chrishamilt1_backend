# Postman — tradesman portfolio

Tradesman uploads completed-work photos. Anyone can view them (no login required).

Local: `http://localhost:3000`  
Live: `https://api.tradersinloop.co.uk`

Max **12** images. Each file max **5MB**. Field name: `images`. Types: jpg, jpeg, png, webp, avif.

---

## 1. Tradesman uploads (auth)

Bearer: `{{tradesmanToken}}`

```
POST {{baseUrl}}/api/tradesman/portfolio
```

Body → **form-data**, key `images` (File). Add the key more than once for multiple photos. Do not set Content-Type manually.

Response `data` is the **full** portfolio list: `{ id, url, alt, createdAt }`.

---

## 2. Tradesman sees own photos (auth)

```
GET {{baseUrl}}/api/tradesman/portfolio
```

Also on `GET /api/auth/me` → `data.portfolio`.

---

## 3. Anyone sees a tradesman’s photos (public)

No token needed.

```
GET {{baseUrl}}/api/portfolio/{{tradesmanId}}
```

Unknown / non-tradesman id → 404.

Also included on:

- `GET /api/admin/tradesmen/{{tradesmanId}}` → `data.portfolio`
- `GET /api/reviews/tradesman/{{tradesmanId}}` → `data.summary.portfolio`

---

## 4. Tradesman deletes a photo (auth)

```
DELETE {{baseUrl}}/api/tradesman/portfolio/{{photoId}}
```

Not own photo → 404.

---

## Errors

| Result | Meaning |
|---|---|
| 400 | No file, wrong type, over 5MB, or more than 12 photos |
| 401 | Missing token on upload/delete/own list |
| 403 | Not a tradesman |
| 404 | Tradesman or photo not found |
