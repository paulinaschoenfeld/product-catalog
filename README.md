# Product Catalog

Product Catalog is a fullstack application for managing products with category-specific,
inherited attributes. It provides searchable product lists, typed product editing,
dictionary values and synchronous bulk attribute replacement.

## Contents

- [Quick start](#quick-start)
- [Implemented features](#implemented-features)
- [Architecture and design decisions](#architecture-and-design-decisions)
- [Business rules and assumptions](#business-rules-and-assumptions)
- [Dataset and measured performance](#dataset-and-measured-performance)
- [Testing and verification](#testing-and-verification)
- [Trade-offs, limitations and next steps](#trade-offs-limitations-and-next-steps)
- [AI-assisted development](#ai-assisted-development)

## Quick start

### Docker Compose

Install Docker with Docker Compose v2; on Windows, start Docker Desktop with Linux
containers enabled. The first build needs internet access to download images and dependencies.
No host Java or Node installation is needed for container startup.

From the repository root:

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). Default host ports are 3000 for
Nginx/frontend, 8080 for the API and 5432 for PostgreSQL, bound to localhost.
Compose waits for database and backend health checks. Flyway initializes the schema;
**the initial database contains no catalog data**. Generation never runs automatically.

### Generate sample data explicitly

Use an empty database and stop application writers before generation:

```sh
docker compose stop frontend backend
docker compose up -d postgres
docker compose run --rm --build generator --spring.profiles.active=generate --generator.dataset=small --generator.seed=42
docker compose up --build
```

SMALL creates 2,000 products, 60 categories and 90 attributes, with a largest dictionary
of 500 values. To generate FULL instead, use the following generator command on a
**separate empty installation**, before restarting the application:

```sh
docker compose run --rm --build generator --spring.profiles.active=generate --generator.dataset=full --generator.seed=42
```

FULL defaults to 200,000 products, 500 categories, 300 attributes and a largest
dictionary of 50,000 entries. Both presets use maximum category depth 6.
The generator refuses nonempty domain tables rather than replacing their contents.
A failed run can leave committed batches: inspect the database before retrying.

For an independent installation, use a different Compose project name (`docker compose
-p catalog-demo ...`) consistently for every command, and set unused host ports.
A different `DB_NAME` alone does not create another database inside an already initialized volume.

### Configuration and shutdown

Defaults are in [docker-compose.yml](docker-compose.yml). Optionally copy
[.env.example](.env.example) to `.env` in the repository root and adjust:

| Variables | Purpose / defaults |
|---|---|
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | `product_catalog`, `catalog_user`, `catalog_password` |
| `POSTGRES_PORT`, `BACKEND_PORT`, `FRONTEND_PORT` | Host ports: `5432`, `8080`, `3000` |
| `GENERATOR_DATASET`, `GENERATOR_SEED` | Default generator invocation: `small`, `42` |
| `API_PROXY_READ_TIMEOUT`, `API_PROXY_SEND_TIMEOUT` | Nginx idle timeouts for bulk requests: `600s` |
| `JAVA_TOOL_OPTIONS` | Optional JVM settings for backend and generator |

Explicit generator command arguments override its dataset/seed defaults. Compose builds
its internal JDBC URL from `DB_NAME`; it does not inherit a host-development `DB_URL`.
The default credentials are for local development. Keep `.env` out of version control.

```sh
docker compose down
```

This stops containers and preserves the named PostgreSQL volume. **Do not add `-v`
unless you intend to delete that installation's database.** Database initialization
variables do not reconfigure users or databases already stored in the volume.

### Local development

Install Java 21 (Eclipse Temurin), Node.js 24+ and npm. Use the committed Maven Wrapper.
Start only PostgreSQL, then run backend and frontend in separate terminals:

```powershell
# Repository root
docker compose up -d postgres

# Backend terminal
cd backend
.\mvnw.cmd spring-boot:run

# Frontend terminal, initially at repository root
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies `/api` to
`http://localhost:8080`; set `API_PROXY_TARGET` to override it. The backend accepts
`DB_URL`, `DB_USER` and `DB_PASSWORD` environment variables; defaults target the local
Compose database. Root `.env` is consumed by Compose, not automatically by host Java.
On Linux/macOS, use `./mvnw` and `npm` in place of `mvnw.cmd` and `npm.cmd`.

## Implemented features

| Area | Current behavior |
|---|---|
| Category hierarchy | Arbitrary-depth adjacency list; inherited attributes; required flags combined with OR. Generated depth is capped at 6. |
| Attribute values | `TEXT`, `NUMBER`, `BOOLEAN`, `DICTIONARY`; required assignments and single/multiple values. |
| Uniqueness | Immutable unique EAN; dictionary values unique within their dictionary after normalization. |
| Product integrity | ACTIVE completeness enforced during supported create, edit, category changes and bulk writes. |
| Product list | Name, EAN, full category path, status, completeness and last modified date. |
| Filters | Name/EAN substring, category including descendants, status, dictionary attribute/value pair. |
| Sorting and paging | Server-side name or modification-date sorting, deterministic EAN tie-breaker, pagination. |
| Shareable state | Committed filters, sorting, page and page size in URL; reload and shared links restore them. |
| Product editor | Dynamic create/edit form, typed controls, interactive/server validation and inline dictionary creation. |
| Category change | Preserve applicable values; warn and require confirmation before dropping populated obsolete attributes. |
| Concurrent editing | Expected product version required; stale writes return HTTP 409. |
| Bulk replacement | Explicit selection or all server-filtered matches; bounded result report with updated/skipped/failed counts. |
| Sample data | Seeded SMALL/FULL generator; FULL scale measured below. |
| Stack | Java backend, React and strict TypeScript frontend. |
| Access control | Authentication and authorization intentionally outside the current scope. |

## Architecture and design decisions

The React SPA calls a Spring MVC REST API. Nginx serves the built SPA, supports direct
client-route navigation and proxies `/api` without converting API errors to HTML.
The backend is organized by feature under `com.example.productcatalog`, with explicit
request/response DTOs. [backend/pom.xml](backend/pom.xml) declares Spring Boot 4.2.0
and Java 21; [frontend/package.json](frontend/package.json) pins frontend dependencies.

### Persistence model

PostgreSQL 17 provides transactions, foreign keys, checks and normalized unique indexes.
Flyway owns the schema in [V1__create_initial_schema.sql](backend/src/main/resources/db/migration/V1__create_initial_schema.sql).
Hibernate uses `ddl-auto: validate` and `open-in-view: false`; subsequent schema changes
belong in new migrations, not edits to applied migrations.

| Table | Responsibility |
|---|---|
| `category` | Name and nullable `parent_id` hierarchy link. |
| `attribute` | Stable code, type, cardinality and optional dictionary reference. |
| `category_attribute` | Assignment keyed by category/code, including `required`. |
| `dictionary` | Named allowed-value collection. |
| `dictionary_value` | Display value and owning dictionary. |
| `product` | Text EAN primary key, name, category, status, timestamp and version. |
| `product_attribute` | One typed value per row; repeated rows represent multiple values. |

Typed relational EAV supports different category schemas without adding columns or tables
for each product domain. Compared with JSONB, it keeps dictionary references and typed
constraints explicit; compared with separate domain tables, it avoids schema changes for
every assortment extension. The cost is more joins and explicit aggregate validation.
Numeric values use `BigDecimal`; modification timestamps use `Instant`.

An adjacency list keeps category storage simple. Hierarchy reads and in-memory traversal compute ancestors,
descendants and paths; closure tables or materialized paths would add maintenance overhead
for this catalog size. Effective attributes are a distinct union across ancestors, with
logical OR for `required`: descendants cannot weaken inherited requirements.
Category paths and completeness are calculated on demand rather than persisted, avoiding
redundant data and invalidation logic. List completeness is calculated for the selected page.

JPA manages individual product aggregates and optimistic locking. JDBC handles set-based
listing, dictionary queries, bulk writes and generation where explicit query/batch control
is useful. Shared business validation runs inside write transactions; database constraints
provide an additional boundary, but do not encode all cross-table business rules.
Dictionary normalization uses PostgreSQL whitespace trimming and case-insensitive comparison,
aligned with the unique expression index. Display casing is preserved; concurrent duplicates
are rejected with HTTP 409.

### Frontend state and rendering

React and TypeScript provide typed components. MUI Table renders at most 100 product rows
per page with document scrolling and measured sticky positions on suitable desktop viewports.
TanStack Query owns server state and invalidation; React Hook Form owns form state;
React Router owns committed list state in the URL. Local state holds transient typing and UI
preferences. This avoids introducing a separate global state store.

Public URL pages start at 1; API pages start at 0. Search typing is debounced without
remounting the input. Previous rows remain visibly stale during refetch and cannot become
bulk selection targets. Dictionary autocompletes query bounded, server-searchable pages;
the browser never downloads the complete large dictionary. Vite provides development and builds.

## Business rules and assumptions

- DRAFT may omit required attributes, but every supplied value must have an applicable
  attribute, correct type, permitted cardinality and valid dictionary membership.
- ACTIVE must remain complete in every supported write operation. Invalid changes are
  rejected; products are never silently downgraded. An explicit transition to DRAFT is allowed.
- Completeness counts populated required attributes once each, regardless of value count.
  Blank text is not populated; `false` and numeric zero are valid. No required attributes
  means complete (`0/0`).
- A category change preserves common attributes and removes those no longer applicable.
  The UI lists populated values that would be lost and allows cancellation before confirmation.
  The backend validates the submitted final aggregate and rejects inapplicable supplied values.
- EAN is immutable text preserving leading zeros. Creation accepts **1–13 ASCII digits**;
  it does not require exactly 13 digits or validate an EAN checksum. Product names must be
  nonblank and at most 255 characters.
- Updates require the expected nonnegative product version. JPA `@Version` and a parent
  write before child replacement detect races; even attribute-only changes advance the
  version and timestamp. HTTP 409 prompts the user to reload and review rather than overwrite.
- Inline dictionary creation is an independent write: cancelling the product/bulk dialog
  does not remove a dictionary value already created.

### Bulk selection and transaction semantics

Bulk replaces the **entire value set of one attribute**, retaining other attributes, category
and status. It accepts 1–1,000 replacement values, subject to cardinality; append and
empty-list clearing are unsupported.

`EXPLICIT` sends distinct selected EANs; selection survives paging and sorting.
`FILTERED` resolves all matching products on the server, without downloading their IDs
into the browser. Pagination and sort are not filters. The displayed count is an estimate;
changing committed filters clears selection. The UI requires replacement confirmation,
and an additional confirmation for an unfiltered whole-catalog operation.

Before writes, a repeatable-read transaction captures target EANs and versions. This fixes
the target set even when replacement changes the matching filter. Versions are captured
at bulk request preparation, not when a row was first selected in the browser.
All targets remain in memory; product states/values are subsequently read in batches of
**100 products**. Each write batch uses a fresh transaction. JDBC explicitly checks the
captured parent version while incrementing it and advancing `updated_at` before replacing values.
The same validator protects applicability and ACTIVE completeness.

Missing/inapplicable products are `skipped`; stale versions, invalid final states and isolated
write errors are `failed`. A data-access failure rolls back its batch, then recursively splits
it into smaller fresh transactions to isolate the failing product. Successful prior commits
remain. Responses contain total, updated, skipped and failed counts plus reason counts and
at most five example EANs per reason. HTTP 200 can represent partial success or zero updates.

Requests are synchronous. If the connection fails, some batches may already be committed;
the UI reports an unknown outcome, clears selection and invalidates affected caches.
It does not automatically retry the mutation or resubmit that uncertain request. Review
current data before starting another operation. There is no server cancellation or undo.

## Dataset and measured performance

### FULL dataset

A FULL run with seed **42** produced the following measured dataset:

| Measure | Result |
|---|---:|
| Products | 200,000 |
| Categories / maximum depth / cycles | 500 / 6 / 0 |
| Attribute definitions | 300 |
| Dictionaries / total dictionary values | 12 / 50,041 |
| Largest dictionary | 50,000 values |
| Product attribute values before bulk | 3,933,183 |
| Mean values per product | 19.665915 |
| ACTIVE / DRAFT products | 133,333 / 66,667 |
| Generation time | 137.249 s |
| Six generator integrity checks | Zero violations in every check |

The generator is seeded and uses a fixed reference timestamp for reproducible logical data;
identity sequence values need not repeat. It creates thematic categories, typed values,
multi-valued attributes and varying DRAFT completeness while keeping ACTIVE products valid.
Popularity is deliberately uneven. For each product, the generator chooses a featured
category with 70% probability (one deepest category per domain, breaking ties by highest ID),
and otherwise samples uniformly from all categories (30%). Within the featured branch,
domain weights are Electronics 35%, Books 20%, Clothing 18%, Home 12%, Sports 10% and
Beauty 5%; these contribute
24.5%, 14%, 12.6%, 8.4%, 7% and 3.5% of all category draws, respectively, plus each featured
category's share of the uniform branch.

For each dictionary-value draw, 80% of attempts sample uniformly from the first 10 entries
when the dictionary has more than 10 values, or the first two (or fewer) otherwise; 20%
sample uniformly from the whole dictionary. Thus the first 10 of 50,000 entries receive
80.004% of draw probability in the largest dictionary. These are sampling probabilities,
not exact observed dataset proportions; repeated values within a multi-value set are rejected
and redrawn.

Verification SQL is available in [verify-data.sql](backend/src/main/resources/generator/verify-data.sql).
It is intended for a freshly generated dataset: it also checks that every product starts
at version 0 (and has a 13-digit generated EAN). After edits or bulk updates, that initial-state
check can report violations even when the updated products remain valid.

### Environment and methodology

Windows 11; Ryzen 5 5600H (6 cores / 12 threads); 15.4 GiB host RAM; Docker memory
7.46 GiB; PostgreSQL 17.12; Temurin Java 21.0.13.1 with `TieredStopAtLevel=1`;
PostgreSQL `shared_buffers=128 MB`, `work_mem=4 MB`.
FULL was generated and benchmarked locally with PostgreSQL in Docker, not as a full
benchmark of the final containerized application stack.

Local sequential HTTP with keep-alive covered 30 scenarios, each with one warmup and
five measured requests. Timings include receiving the complete response body, excluding
JSON parsing. All responses were HTTP 200. Reads were measured before bulk changes.

| Representative scenario | Median (ms) | Maximum (ms) |
|---|---:|---:|
| First 20 products, name ASC | 22.96 | 26.23 |
| First 100, name ASC | 38.29 | 40.53 |
| First 100, updatedAt ASC | 25.00 | 25.52 |
| Last page, name ASC | 76.25 | 77.99 |
| Last page, name DESC | 235.68 | 919.64 |
| Popular name | 136.75 | 162.99 |
| Rare name | 129.60 | 138.40 |
| Name with no matches | 338.39 | 370.49 |
| Rare EAN | 329.07 | 330.21 |
| Category including descendants | 27.62 | 28.79 |
| ACTIVE status | 16.99 | 17.73 |
| Dictionary filter | 152.80 | 165.55 |
| Combined filters | 173.43 | 186.76 |
| Product details | 14.20 | 14.89 |
| Large dictionary, first page | 58.48 | 62.50 |
| Large dictionary, last page | 180.95 | 192.14 |

One FILTERED bulk operation for Clothing including descendants replaced `clothing_colour`
with Black: **35,381 products in 10.290 s**, approximately **3,438 products/s**, HTTP 200,
all updated and zero skipped/failed. Checks confirmed replacement values, versions `0 → 1`,
timestamps, preservation of other attributes on targeted products and ACTIVE completeness.
Global integrity checks after the write found no violations.

Twenty-eight `EXPLAIN ANALYZE BUFFERS` plans showed:

- Page completeness took 2.090 ms for 20 products and 7.568 ms for 100.
- Substring search performed full scans; `pg_trgm` is a potential improvement.
- Deep name DESC pagination used external merge sort, with about 15 MB of temporary disk data.
- Dictionary-filter match counts were estimated inaccurately.
- Large-dictionary sorting did not use the normalized uniqueness index optimally.

These observations suggest follow-up work; proposed optimizations were neither implemented
nor measured. Results are local, sequential and cache-warm, with only five samples per
scenario. They do not establish reliable p95/p99 latency, multi-user load capacity or
production performance.

## Testing and verification

The latest successful checks comprise **54 backend tests and 122 frontend tests (176 total)**,
plus frontend formatting, typecheck, lint and production build. From the repository root
on Windows PowerShell:

```powershell
cd backend
.\mvnw.cmd test
cd ../frontend
npm.cmd ci
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
cd ..
git diff --check
```

Backend integration tests use JUnit and Testcontainers `postgres:17` through
`@ServiceConnection`, with isolated databases rather than the development database.
Docker must be running. They verify Flyway/JPA mappings, inheritance, typed values,
dictionary uniqueness/membership, category changes, ACTIVE completeness, stale versions,
attribute-only timestamps/version increments, bulk partial success and filter-affecting
writes. Generator tests check reproducibility and data integrity.

Vitest, React Testing Library and jsdom cover form validation, dictionary interactions,
HTTP request construction, selection/bulk results, stale states, conflicts and unknown
outcomes. Interaction regressions include typing/debounce/focus, pagination, sorting,
clear during pending work, Back/Forward, invalid reference filters and `aria-sort`.
Frontend HTTP scenarios use mocks; they do not replace browser/API verification.

Manual browser verification covered create/edit/bulk flows, category-loss confirmation,
dictionary controls, validation feedback, desktop/mobile layout, scrolling and sticky
positions. Docker Compose verification used a fresh isolated installation: startup,
Flyway migration, SMALL generation, product save, direct SPA route/reload, API/proxy
HTTP 200/201/400/404/409 behavior and data persistence after restart/container recreation.
Generation on a nonempty database was refused. That Compose check used SMALL, not the
FULL benchmark above. These checks are recorded manual observations, not a committed
end-to-end browser automation suite.

## Trade-offs, limitations and next steps

- Synchronous bulk avoids persistent job infrastructure, but allows partial commits and has
  no durable job/result history, automatic resume or cancellation. A lost response leaves
  the client uncertain about completed batches.
- Target EANs/versions are all held in memory even though value processing is batched.
  Recursive splitting isolates `DataAccessException` failures; it is not comprehensive
  infrastructure recovery. Other failures can abort the request after earlier commits,
  and widespread failures can cause many retry transactions.
- OFFSET pagination and exact counts simplify numbered pages but make deep pages and
  selective searches more expensive. Keyset pagination would change navigation semantics.
- Benchmark-led indexing/statistics/search improvements remain future work; no additional
  SQL optimization or architectural performance change has been applied.
- The generator is synthetic, not a complete model of real assortment data.
- Category/attribute definition administration, authentication and authorization are outside
  scope. Arbitrary-depth storage does not imply unlimited HTTP serialization nesting;
  schema checks prevent self-parenting, not every possible cycle from direct SQL writes.
  Direct SQL can also bypass cross-table ACTIVE validation.
- The Vite build warns about a JavaScript chunk over 500 kB: **806.90 kB**, **251.44 kB gzip**.
  Code splitting is a potential next step; its effect has not been measured.

## AI-assisted development

ChatGPT supported planning, architecture analysis, prompt preparation and code reviews.
Codex implemented code, ran tests and iterated on changes. The developer made decisions,
verified application behavior, requested corrections, wrote prompts and managed commits;
AI-generated implementation is not presented as independently handwritten code.

AI was useful for persistence mappings, API implementation, integration tests, the generator
and Docker Compose. Human review remained necessary in several concrete areas:

- Early frontend code had inconsistent style, dense JSX and poorly separated types/helpers.
  More precise `AGENTS.md` rules, Prettier, ESLint and clearer source organization followed.
- Passing tests missed search focus loss and pagination resets. Manual use exposed both,
  leading to fixes and interaction regression tests.
- An early form passed 76 tests while interactive validation and feedback remained weak.
  Validation timing, messages and navigation to invalid fields were improved.
- Several table layouts were unsuitable in manual use. The final choice was MUI Table,
  natural document scrolling and measured sticky offsets. After that change, the agent
  left unused Data Grid types/dependency; final cleanup removed them.
- Initial generated data lacked thematic consistency. A later revision still had incorrect
  types/ranges for some attributes; code review led to corrected definitions.

Passing tests were necessary but insufficient. Precise instructions, bounded change scope,
code review and verification of real interactions were essential to using AI responsibly.
