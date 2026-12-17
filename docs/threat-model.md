# Threat model

A first pass, to be reviewed in Phase 7. No software can be "completely secure";
this lists what we protect, from whom, and how.

## Assets

1. Private whiteboard content (notes, files, images)
2. Planning data (projects, tasks, attachments, membership)
3. Account credentials and sessions

## Threats and mitigations

| Threat                                               | Asset   | Mitigation                                                                                                                                                                                                                                                             |
| ---------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server breach or curious operator reads whiteboards  | 1       | Whiteboard is never sent to the server                                                                                                                                                                                                                                 |
| Someone with access to the device or browser profile | 1       | Whiteboard only shown after sign-in, one local database per account; optional passphrase encryption (AES-GCM, key derived with PBKDF2 from Web Crypto); lock after inactivity                                                                                          |
| Data loss when browser storage is cleared            | 1       | Encrypted export/import; reminder to back up                                                                                                                                                                                                                           |
| Accidental sharing via "Save as task"                | 1, 2    | Nothing is sent before a confirmation dialog that names the target project, what will be copied and how many members will see it; only projects you can edit are offered                                                                                               |
| Cross-site scripting steals data or sessions         | 1, 2, 3 | Strict Content-Security-Policy, React escaping, sanitised rich text, no `dangerouslySetInnerHTML` on user content                                                                                                                                                      |
| Malicious uploaded files                             | 1, 2    | Only PNG, JPEG, GIF, WebP and AVIF are shown inline; every other file can only be downloaded, never opened in the app. On the server: `Content-Disposition: attachment`, `nosniff`, a sandboxing CSP, only image types kept, size and count limits, cleaned file names |
| Cross-site request forgery                           | 2, 3    | `SameSite=Strict` cookies; every state-changing request must carry the `x-consilium-request` header (browsers cannot add it cross-site without a CORS preflight, which the server never allows) and a matching `Origin`                                                |
| Broken access control between projects               | 2       | Every query scoped by project membership, tested per route                                                                                                                                                                                                             |
| Password guessing and credential stuffing            | 3       | Argon2id hashing, minimum length of 10 characters, 10 sign-in attempts per minute per address, identical answers for unknown emails and wrong passwords; passkeys later                                                                                                |
| Password reset abuse                                 | 3       | Reset token of 256 bits in the URL fragment, only its hash stored, valid 60 minutes and once, all sessions revoked after a reset; the request always answers the same, 5 requests per 15 minutes per address                                                           |
| Session theft                                        | 3       | `HttpOnly`, `Secure` cookies, only token hashes stored, server-side session revocation on sign-out and on password change                                                                                                                                              |
| Eavesdropping                                        | 2, 3    | HTTPS only (Caddy), HSTS                                                                                                                                                                                                                                               |
| Database or backup leak                              | 2, 3    | Disk and backup encryption, no secrets in logs                                                                                                                                                                                                                         |
| Vulnerable dependencies                              | all     | Lockfile, CI checks, Dependabot                                                                                                                                                                                                                                        |

## Out of scope for now

- End-to-end encryption of planning data (planned for Phase 8)
- Protecting against a compromised user device or browser extension
