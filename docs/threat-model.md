# Threat model

A first pass, to be reviewed in Phase 7. No software can be "completely secure";
this lists what we protect, from whom, and how.

## Assets

1. Private whiteboard content (notes, files, images)
2. Planning data (projects, tasks, attachments, membership)
3. Account credentials and sessions

## Threats and mitigations

| Threat                                               | Asset   | Mitigation                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server breach or curious operator reads whiteboards  | 1       | Whiteboard is never sent to the server                                                                                                                                                                        |
| Someone with access to the device or browser profile | 1       | Optional passphrase encryption (AES-GCM, key derived with PBKDF2 from Web Crypto); lock after inactivity                                                                                                      |
| Data loss when browser storage is cleared            | 1       | Encrypted export/import; reminder to back up                                                                                                                                                                  |
| Accidental sharing via "Save as task"                | 1, 2    | Explicit confirmation showing the target project and what will be sent                                                                                                                                        |
| Cross-site scripting steals data or sessions         | 1, 2, 3 | Strict Content-Security-Policy, React escaping, sanitised rich text, no `dangerouslySetInnerHTML` on user content                                                                                             |
| Malicious uploaded files                             | 1, 2    | Only PNG, JPEG, GIF, WebP and AVIF are shown inline; every other file can only be downloaded, never opened in the app. On the server: `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff` |
| Cross-site request forgery                           | 2, 3    | `SameSite=Strict` cookies plus CSRF token on state-changing requests                                                                                                                                          |
| Broken access control between projects               | 2       | Every query scoped by project membership, tested per route                                                                                                                                                    |
| Password guessing and credential stuffing            | 3       | Argon2id hashing, rate limits, optional passkeys                                                                                                                                                              |
| Session theft                                        | 3       | `HttpOnly`, `Secure` cookies, server-side session revocation                                                                                                                                                  |
| Eavesdropping                                        | 2, 3    | HTTPS only (Caddy), HSTS                                                                                                                                                                                      |
| Database or backup leak                              | 2, 3    | Disk and backup encryption, no secrets in logs                                                                                                                                                                |
| Vulnerable dependencies                              | all     | Lockfile, CI checks, Dependabot                                                                                                                                                                               |

## Out of scope for now

- End-to-end encryption of planning data (planned for Phase 8)
- Protecting against a compromised user device or browser extension
