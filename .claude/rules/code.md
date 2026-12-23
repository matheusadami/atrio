# Code

## Language

- Code in English; interface in pt-BR.
- Strict TypeScript, no `any`.

## Comments

- No comments inside functions. JSDoc only, when needed.

## Missing data

- Optional property (`email?: string`), never `email: string | null`.
- Never annotate `| null` or `| undefined`: if the return may be absent, leave the return type inferred.
- Never `return undefined`; use `return;`.
- On screen, missing data is "—", never zero.

## Style

- Prefer lodash (`isEqual`, `isNil`, `isEmpty`, `sumBy`, `groupBy`) over `===`, `!==` and manual checks.
- First element with lodash `first`, not `[0]`.
- A position variable is called `i`, not `index`.
- Numbers without separators: `30000`, not `30_000`.
- Function names say what they do (`stripAccentsAndCase`, not `fold`; nothing like `load` or `cut`).

## Boundaries

- No snake_case property leaves `packages/claude-code`: JSON that is read is converted to camelCase by a function before being used. Keys that are data (model IDs, paths) are not converted.
