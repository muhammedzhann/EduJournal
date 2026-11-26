# Architecture

Nuxt maps workspace URLs to files in `app/pages/student`, `app/pages/teacher`, and `app/pages/admin`. The workspace middleware resolves the session with the incoming cookie on the server and verifies the page's role. The workspace shell handles navigation, localization and announcements. Feature components own their data and forms.

```mermaid
flowchart LR
    Browser --> Page[Nuxt page]
    Page --> Workspace[Workspace middleware and shell]
    Page --> Feature[Feature component]
    Feature --> Handler[Nitro API handler]
    Handler --> Access[Session and resource authorization]
    Handler --> Service[Server service and queries]
    Service --> Database[(PostgreSQL)]
    Database --> Audit[Grade audit and student inbox]
```

## Extend the application

- Add a role page under the existing URL prefix. Follow the neighboring page's `workspaceRole` and `workspace-access` declaration and add its label and path to `app/utils/workspace-navigation.ts`.
- Add a feature component inside the corresponding directory under `app/components`. Keep route wrappers small and put display and form behavior in the feature.
- Add an endpoint as a Nitro `.get.ts`, `.post.ts`, `.patch.ts`, or `.delete.ts` handler. Check the authenticated role and row ownership before operating on data. Reuse input validation and parameterized PostgreSQL calls.
- Put reusable transaction logic in `server/services` and transport types in `shared/types`. Add UI translations for Kazakh, Russian and English through `useLocale`.
- Add a numbered migration for a schema change and update the fresh schema. Verify upgrades on disposable data first. See [database reference](DATABASE.md).
- Run `npm test`, `npm run typecheck` and `npm run build`. For live API verification, see [test results](TEST_RESULTS.md).
