# Rider KYC

Riders handle medicines and collect them from sellers' homes, so a rider must pass an identity check before they can work. MedAImart uses a vision model to read and screen the rider's documents, and an admin makes the final decision. This document explains how that works and what it does not do.

The code is in `server/src/controllers/kyc.controller.js` and `server/src/utils/ocr.service.js`; the endpoints are in [api-reference.md](api-reference.md#kyc).

## Principles

- **The AI screens; a human approves.** No rider becomes verified without an admin's approval (`PATCH /admin/kyc/verify/:id`).
- **The AI is a single vision model.** Every document is sent to Groq's `qwen/qwen3.6-27b` model with a document-specific prompt. It extracts fields and returns a self-reported fraud score and confidence levels. There is no QR-code decoding, no cryptographic check of Aadhaar data and no separate liveness or face-match model; the "forensic" signals (physicality, hologram, signature) are the model's own judgement of the photo.
- **Names must match the profile.** The name the model reads must share at least one word (longer than two letters) with the name on the rider's account.

## Steps

```mermaid
flowchart TD
    R[Rider registers<br/>role rider] --> P[Rider profile created<br/>verificationStatus pending]
    P --> U[POST /kyc/upload-docs<br/>photos stored in Cloudinary]
    U --> A[POST /kyc/verify-aadhar]
    A --> D[POST /kyc/verify-doc<br/>pan, license, rc]
    D --> Y[POST /kyc/verify-payout<br/>insurance, bank proof]
    Y --> C[POST /kyc/submit-consent]
    C --> Q[verified_pending_admin]
    A -. check fails .-> M[document_mismatch]
    D -. check fails .-> M
    M -. admin may still review .-> J
    Q --> J{Admin reviews<br/>documents and notes}
    J -->|approve| V[verified<br/>isVerified true<br/>email sent]
    J -->|reject| X[rejected<br/>email sent]
```

The client walks the rider through these steps on `/rider/kyc/upload-docs`, `/rider/kyc/verify-docs` and `/rider/kyc/consent`.

`verificationStatus` values: `pending`, `document_mismatch`, `verified_pending_admin`, `verified`, `rejected`.

## How a document check decides

For Aadhaar, PAN, driving licence and RC, the model returns `fraudScore` (0 to 100), `isAuthentic`, and confidence levels (`LOW`, `MEDIUM`, `HIGH`) for physicality, hologram and signature. A document passes only if all of these hold:

| Rule | Fails when |
|---|---|
| Not clearly fake | `fraudScore > 60`, or `isAuthentic` is `false` |
| Moderate risk needs strong evidence | `fraudScore > 40` and physicality is not `HIGH` (for PAN, licence and RC, a `HIGH` signature also counts) |
| Some physical evidence | Hologram and physicality are both `LOW` (for PAN, licence and RC, signature also `LOW`) |
| Name matches | No word of the profile name appears in the extracted name |

On a pass, the extracted fields are saved (masked Aadhaar number, PAN number, licence number, RC and vehicle number), the highest fraud score so far is kept in `verificationScores.aiFraudScore`, and the model's note is added to `verificationScores.forensicAudit` as `[DOC PASS] ...`. On a failure, the status becomes `document_mismatch`, a `[DOC FAIL] ...` note is added, and the request returns `400`. A later successful Aadhaar check resets the status to `pending`.

Insurance and bank proof are paper documents, so the rule is looser: they fail only when `fraudScore > 60`, `isAuthentic` is `false`, or `fraudScore > 40` with `LOW` physicality. They do not need a name match. Extracted bank details are saved with `isVerified: false`.

## What the admin sees

`GET /admin/kyc/pending` lists riders waiting for review; `GET /admin/kyc/rider/:id` returns the uploaded images, the extracted data, the fraud score and the audit notes, for example:

```json
{
  "verificationStatus": "verified_pending_admin",
  "verificationScores": {
    "aiFraudScore": 12,
    "forensicAudit": [
      "[AADHAAR PASS] Card edges and shadows visible; text consistent.",
      "[PAN PASS] Natural ink on signature."
    ]
  }
}
```

The admin can approve or reject riders in `verified_pending_admin` or `document_mismatch`. Both outcomes send the rider an email through the Gmail API.

## Limits to know

- **Rate limit.** All `/kyc` routes share a limit of 5 requests per IP per 24 hours, while the full flow above takes up to 7 requests.
- **Groq is required.** Without `GROQ_API_KEY`, every document check returns `400`.
- **Rider bank details stay unverified.** No endpoint sets the rider's `bankDetails.isVerified` to `true`, and rider withdrawals require it.
- **Earlier OCR code is unused.** `ocr.service.js` still contains Tesseract.js helpers and regex parsers for PAN, licence, insurance and bank documents; no route calls them.
