# Contributing

Use descriptive English file names, with kebab-case route and plain utility files and PascalCase Vue components. Keep role routes thin and put shared behavior where it is used. Review the architecture and existing terminology before adding modules.

1. Run `npm ci` with Node 24 and set up a disposable PostgreSQL database for data changes.
2. Verify the page route and server authorization independently. Keep browser code independent of database utilities and translate user-facing labels through the existing locale dictionary.
3. Add a regression test for a corrected business rule. Use migrations for schema updates, and check current data and rollback implications.
4. Run `npm test`, `npm run typecheck` and `npm run build`.

See [development architecture](docs/ARCHITECTURE.md) and [local setup](docs/MACOS_SETUP.md).
