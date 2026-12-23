---
paths:
  - "**/test/**"
  - "**/*.test.{ts,tsx}"
  - "**/*.spec.ts"
  - "apps/e2e/**"
---

# Tests

- Text in tests in English: names, descriptions and sample data. Interface text the test looks for stays in pt-BR.
- Write the test first and watch it fail.
- Never touch the real folders: each function receives the account root or HOME as a parameter.
- Deletion is only tested on sessions created for that purpose.
