# AGENTS.md

## Project overview and development guidelines

This repository contains a fullstack e-commerce product catalog management application. Prioritize correctness, data integrity, maintainability, and reproducible development workflows. Prefer straightforward, well-tested solutions over unnecessary architectural complexity.

- Read `README.md`, the existing source code, `backend/pom.xml`, and relevant Flyway migrations before implementing a task. Inspect `git status` first and preserve existing user changes.
- Treat the README as the architectural decision record. This file contains implementation guardrails; do not silently change agreed decisions. Report any conflicts between documentation, code, and requirements.
- Use English for code, identifiers, comments, commit messages, and project documentation. Respond to development requests in the language used by the requester.
- Work on the requested feature in coherent batches. Explain important decisions and non-obvious code, not routine syntax. Avoid unrelated refactoring, unnecessary dependencies, and speculative abstractions.
- Apply changes directly in the repository. Run relevant tests after changes when possible; report commands, results, limitations, and remaining work honestly. Never claim tests passed unless they were run successfully.
- Do not commit, push, rewrite history, discard local changes, delete database volumes, or perform destructive operations without explicit approval. Suggest a concise Conventional Commit message after completing a coherent feature.

## Repository and technology stack

- Root: `README.md`, `AGENTS.md`, `.gitignore`, `docker-compose.yml`.
- `backend/`: Java 21 (Eclipse Temurin), Spring Boot 4.2.0, Maven Wrapper, Spring MVC REST API, Spring Data JPA/Hibernate, Flyway, Bean Validation, PostgreSQL 17, JUnit and Testcontainers. Configuration is YAML (`application.yaml`). Use the versions already declared in the project; do not upgrade dependencies without a reason and approval.
- `frontend/`: React, TypeScript, Vite, npm, Material UI, free MUI X Community components, TanStack Query, React Router and React Hook Form. Do not introduce Redux, Zustand, Tailwind or paid UI components without approval.
- Main Java package: `com.example.productcatalog`. Organize by feature: `category`, `attribute`, `dictionary`, `product`, `bulk`, and shared/configuration packages only when needed. Prefer constructor injection, focused services, and explicit DTOs rather than exposing JPA entities through REST.
- No authentication or authorization, microservices, external search engine, or distributed cache in the initial scope.

## Database and persistence

PostgreSQL schema is owned by Flyway. Hibernate uses `ddl-auto: validate` and `open-in-view: false`. Never use Hibernate to generate or update the schema. Do not modify applied migrations, including `V1__create_initial_schema.sql`. Introduce subsequent schema changes in new versioned migrations.

The seven domain tables are `category`, `attribute`, `category_attribute`, `dictionary`, `dictionary_value`, `product`, and `product_attribute`. Map entities to the actual SQL schema rather than inventing columns. Key decisions:

- Category hierarchy uses nullable `parent_id`; arbitrary depth, no cycles. The composite key of `category_attribute` is `(category_id, attribute_code)`; `required` belongs to this assignment. `multi_valued` belongs to `attribute`.
- Attribute types: `TEXT`, `NUMBER`, `BOOLEAN`, `DICTIONARY`. Product statuses: `DRAFT`, `ACTIVE`. Persist enums as strings. Use `BigDecimal` for numeric attribute values and `Instant` for `updated_at`.
- Product EAN is an immutable string primary key, preserving leading zeros. Attribute code is a stable string key. Identity-generated IDs are mapped consistently with the migration.
- `product_attribute` stores one value per row, with exactly one non-null typed value column. Multiple rows support multi-valued attributes. Single-valued attributes permit at most one value per product and attribute.
- Dictionary values reference their dictionary; dictionary attributes reference the allowed dictionary. Enforce membership and normalized uniqueness. Existing unique expression index ignores case and leading/trailing whitespace. Preserve display casing, trim input, reject blank values, and handle concurrent duplicate inserts gracefully. Keep application normalization consistent with the database.
- Use lazy to-one relationships where appropriate and explicit fetch plans/projections. Avoid N+1 queries and unnecessary entity graphs. SQL or JDBC is acceptable for complex reads and high-volume operations where justified.
- SQL naming: singular snake_case tables, snake_case columns, explicit `pk_`, `fk_`, `chk_`, `uq_`, and `idx_` names. Preserve existing constraints and indexes.

## Business rules and invariants

1. Effective attributes are the distinct union of a category's own and inherited attributes. If an attribute is required at any applicable level, it remains required; descendants cannot weaken that requirement.
2. Validate every supplied value (even for drafts): applicable attribute, correct type, allowed cardinality, and dictionary membership. Blank text is not a populated value; `false` and numeric zero are valid.
3. Completeness is populated required attributes / total required attributes. Count each attribute once, not its individual values. Zero required attributes means complete (0/0). Calculate completeness and category paths dynamically; do not persist redundant derived data initially.
4. **An ACTIVE product must never be incomplete.** Enforce the invariant transactionally during create, update, activation, category change, attribute removal and bulk updates. DRAFT products may omit required attributes but must not contain invalid supplied values. Reject invalid ACTIVE changes; never silently downgrade a product to DRAFT. An explicit user-requested transition to DRAFT is allowed.
5. On category change, preserve values of attributes still applicable and delete values of attributes no longer applicable. The frontend must warn the user which populated attributes would be lost and offer cancellation before confirming a destructive change. Backend determines applicability and validates the final state.
6. Category/attribute administration is not in the initial UI/API scope. If mutations to these definitions are introduced, they must also protect the ACTIVE invariant. Direct SQL writes and generators must not knowingly bypass business rules.

## Concurrency and bulk operations

- Use JPA `@Version` on `Product`. Return the version in the product response and require the expected version on updates. Compare the client's version with the loaded version and rely on a version-checked write to catch concurrent changes. Map stale updates to HTTP 409 Conflict.
- All attribute-only changes must also update the parent product's `updated_at` and guarantee a version increment. Do not rely on child updates automatically incrementing the parent version. Use an explicit parent update/force increment as appropriate; test this behavior. Do not manually assign managed `@Version` values. Persist and validate the aggregate in a transaction.
- Bulk update is synchronous, batched and allows partial success. Support explicit product selection and selection of all products matching current filters. Resolve matching targets on the server; do not fetch all IDs into the browser.
- Establish the target set before changing filter-affecting values (e.g. capture target EANs and versions) so products are not skipped or processed twice. Define selection/concurrency semantics explicitly. Respect optimistic locking, validation, applicability, completeness and timestamps on each update. Bulk SQL/JPQL must enforce concurrency explicitly if used.
- Isolate failures so an invalid product or optimistic locking conflict does not roll back unrelated successful updates. Do not catch a persistence failure and continue in a rollback-only transaction. Keep batches and persistence contexts bounded. Return total, success, skipped and failed counts with useful reasons; avoid unbounded response payloads.
- Multi-valued bulk updates replace the entire value set of the selected attribute. Append and empty-list clearing are not supported. Do not silently introduce asynchronous jobs or extra tables.

## API, frontend and performance

- Server-side product list: name/EAN search, category including descendants, status, dictionary attribute value filter, sort by name or modification date, pagination. Return name, EAN, full category path, status, completeness and last modified date. Use a deterministic secondary sort (e.g. EAN).
- Build the form from effective attribute definitions using appropriate typed controls, including multi-value fields. Validate in the UI for usability and on the server for authority. Allow adding dictionary values inline; use server-side searchable autocomplete with bounded/paginated results, never download an entire large dictionary.
- Store list filters, sorting and pagination in URL query parameters. Use TanStack Query for server state, React Hook Form for form state, React Router for URL state and local React state for UI state. Invalidate affected queries after mutations. Show conflict, loading, validation and bulk result states clearly.
- Expected data: 200,000 products, ~500 categories (generated depth up to 6), ~300 attributes, a 50,000-entry dictionary, ~20 attribute values per product (~4 million rows). Provide a reproducible, efficient generator with realistic distributions and valid ACTIVE products.
- Avoid loading whole product tables or attribute collections. Calculate list completeness for the selected page efficiently. Use suitable indexes and set-based queries; consider PostgreSQL trigram indexes for substring search when justified. Measure actual performance before claiming scalability.

## Frontend standards

- Files inside types/ use domain names without a redundant .types suffix (for example types/product.ts). Frontend tests use *.spec.ts or *.spec.tsx when JSX is present.
- Avoid unnecessary nested scroll regions. Prefer one vertical scroll owner. When document-sticky headers are unsupported by the grid, a viewport-sized desktop workspace may keep controls outside the grid and use only its native scroll region; short/mobile screens retain document scrolling.

- Prefer const arrow functions for components, hooks, utilities, API functions and callbacks, including generic functions. Keep class constructors and methods where appropriate. ESLint enforces this convention, TypeScript type-only imports and the existing React Hooks rules.
- The committed frontend Prettier configuration is authoritative: four spaces, no tabs, semicolons, single quotes for JavaScript, double quotes for JSX, trailing commas, 100-column print width, parenthesized arrow arguments, LF and one JSX attribute per line. Run `npm.cmd run format:check` before delivery, alongside typecheck, lint, tests and build.
- Use multiline JSX trees with parenthesized returns, readable props/styles and blank lines between logical sections. Formatting tools do not replace manual readability review. Avoid multiple independent statements on one line.
- Keep shared domain/API types in `src/types/` grouped by topic. Feature-specific types belong to local `types/` directories. Separate components, hooks, utils and API communication where useful, without empty directories or speculative abstractions. API modules perform backend communication, not tree processing or presentation.
- Keep TypeScript strict. Avoid unjustified `any`, use type-only imports and retain the TypeScript and React Hooks lint rules.
- Use the Material UI theme for shared colours and global component styles. Local `sx` is appropriate for component-specific layout.
- The URL is the source of truth for committed list filters, sorting and pagination. Public URL pages start at 1; Data Grid and REST API pages start at 0. Keep public URL serialization separate from HTTP query construction.
- Do not remount inputs or tables to synchronize state or repair interactions. Preserve focus, cancel stale debounce work on external navigation and keep local typing state transient.
- Memoize controlled Data Grid models where their identity affects behaviour. Ignore sorting/pagination callbacks that repeat the current model, rather than resetting pages unnecessarily.
- Treat previous query data as stale during refetch, never as the current selection target. TanStack Query remains responsible for server state.
- Test actual interactions: pagination, sorting, typing/debounce/focus, clear during pending work, Back/Forward, invalid reference filters and request construction. Initial-render tests alone are insufficient.

## Local workflow and testing

From repository root, start the development database with `docker compose up -d`. Stop with `docker compose down` (never add `-v` without explicit approval). Docker Desktop must be running for integration tests.

Backend test command from root on Windows PowerShell:

```powershell
cd backend
.\mvnw.cmd test
```

On Linux/macOS, use `./mvnw test` from `backend/`. Use the Maven Wrapper, not a required global Maven installation. Testcontainers must use `postgres:17` and a separate test database via `@ServiceConnection`, not the local development database. Inspect the existing test setup before changing it.

Prioritize tests of inheritance, typed values, dictionary uniqueness/membership, category changes, ACTIVE completeness, stale product versions (including attribute-only updates), bulk partial success and filter-affecting bulk updates. Verify migrations and JPA mappings against real PostgreSQL. Do not substitute H2 for PostgreSQL-specific behavior. Run frontend checks using the scripts actually present in `package.json` when available.

## Delivery and documentation

- Inspect the repository and current Git status to determine implementation progress. Use the README and existing tests to identify outstanding work; do not assume that planned functionality has been implemented.
- Prioritize complete, working end-to-end features and business-critical invariants. Keep changes focused and avoid overengineering.
- Keep local startup and deployment reproducible. The intended full application startup command is `docker compose up --build`.
- Keep the README aligned with the actual implementation. Document architectural decisions, alternatives, intentional limitations, verification steps, and known issues. Distinguish implemented functionality from planned improvements.
- Provide concise change summaries, including relevant test results and any unresolved issues, so that changes can be reviewed and maintained by other contributors.
