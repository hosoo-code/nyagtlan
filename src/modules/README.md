# Module implementation convention

Each module should be implemented independently using this pattern:

```text
module-name/
  types.ts
  schemas.ts
  repository.ts
  service.ts
  queries.ts
  actions.ts
  components/
  __tests__/
```

Keep domain rules in `service.ts`, database access in `repository.ts`, and presentation in
`components/`. Validate all user input on the server. Use database transactions for operations
that create or post accounting records.
