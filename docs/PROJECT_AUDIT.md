# EduJournal 3.0 project audit

The baseline is a Nuxt 4 application with a Vue client, Nitro handlers, PostgreSQL via node-postgres, a hashed-token session table, and Kazakh, Russian and English UI dictionaries. The existing schema defines relational integrity and weighted grading. The seed is a separate manual script.

## Baseline route map

| Area | Browser routes | Server API |
|---|---|---|
| Entry | `/`, `/login` | `GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/logout` |
| Student | `/student/{dashboard,schedule,grades,profile}` | Corresponding GET routes under `/api/student` |
| Teacher | `/teacher/{dashboard,groups,gradebook,assessments}` | GET dashboard, groups, gradebook and assessments. POST assessments and grades. PATCH/DELETE assessments by ID. DELETE grades by assessment ID. |
| Administration | `/admin/{dashboard,students,teachers,groups,subjects,assignments,semesters,schedule}` | GET stats, GET/POST resources, PATCH/DELETE resources by ID. Semesters have dedicated collection handlers. |

The student dashboard reads real subject metrics and dated results. The teacher calendar supports entering, correcting and clearing scores. Administration manages academic resources and accounts. Entry and login already have dedicated files. The other routes previously shared a single catch-all of more than 1,100 lines.

## Confirmed baseline defects

- The dashboard rendered an academic activity meter at a fixed 68 percent.
- The navigation model was duplicated across the sidebar and catch-all, and the sidebar omitted the existing semester route.
- The public route shell intercepted clipboard interactions. This interfered with ordinary navigation and editing without enforcing server permissions.
- Login lacked a shared rate limiter. Grade writes lacked durable before/after history. The score validator coerced inputs such as an empty string to zero.
- Existing onboarding commands used a machine-specific directory and included a migration that deletes a named historical demo cohort.
- Several components imported authentication types from a server utility. The dependency was type-only, but ownership belonged in a shared module.

## Validation targets and risks

- The two role checks on grade deletion and mutation need to remain consistent under concurrent changes. Database constraints must remain the final guard against invalid links.
- Existing schedule rows model a recurring week within semester dates. There is no holiday or exception model, so date expansion must use the recorded bounds and avoid implying exception coverage.
- Weighted values are defined by existing PostgreSQL rules. Review query costs on a representative dataset before adding analytics indexes or changing the calculation.
- Session revocation, server-side role and record ownership, duplicate form submission, and the authenticated browser flow require integration verification.
- Cross-browser and contrast conformance require dedicated testing.

## Implementation order

Keep existing URLs and API contracts, extract role routes and feature components, then update shared navigation and styling. Address database-backed auditing and session hardening with additive migrations. Add academic features on the existing data contracts and verify the merged result with unit, TypeScript, build and isolated database checks.
