# Product Catalog Management System

## 1. Project Overview

A fullstack application for managing an e-commerce product catalog. The system allows users to categorize products, manage dynamic product attributes, validate product completeness, and perform individual and bulk product updates.

The main architectural challenges addressed by this project are:

- Dynamic and inherited product attributes.
- Hierarchical categories of arbitrary depth.
- Data integrity and business rule enforcement.
- Concurrent product editing.
- Efficient handling of large datasets.
- Scalable dictionary value management.
- Consistent individual and bulk product updates.

The application is designed with maintainability, data consistency, usability, and performance in mind.

## 2. Technology Stack

### Backend

| Technology | Purpose |
|---|---|
| Java 21 (Eclipse Temurin)| Backend programming language and JDK |
| Spring Boot 4.2.0 | Application framework |
| Spring Data JPA | Data persistence |
| Maven / Maven Wrapper | Build and dependency management |
| Hibernate | ORM and optimistic locking |
| PostgreSQL 17| Relational database |
| Flyway | Database schema migrations |
| JUnit | Automated testing |
| Testcontainers | Database integration testing |
| YAML | Application configuration |

### Frontend

| Technology | Purpose |
|---|---|
| React | UI framework |
| TypeScript | Static typing |
| Vite | Build tool and development server |
| Material UI (MUI) | UI component library |
| MUI X Community | Data grid and category tree |
| TanStack Query | Server state management |
| React Router | Routing and URL state management |
| React Hook Form | Dynamic forms and validation |

### Infrastructure

| Technology | Purpose |
|---|---|
| Docker | Application containerization |
| Docker Compose | Local environment orchestration |
| Git | Version control |

## 3. Technology Choices and Rationale

### 3.1 Java and Spring Boot

Java 21 and Spring Boot were selected because they provide a mature ecosystem for developing maintainable, transactional business applications.

Spring Boot provides integration with persistence, validation, transaction management, REST APIs, and automated testing.

Java 21 is an LTS release and provides a stable foundation for the application.

### 3.2 PostgreSQL

PostgreSQL was selected because the domain contains multiple relationships and requires strong data integrity guarantees.

The main reasons for choosing a relational database are:

- Foreign key constraints.
- Unique constraints.
- ACID transactions.
- Recursive queries for hierarchical categories.
- Flexible indexing strategies.
- Support for efficient filtering and aggregation.
- Reliable concurrency control.

**Alternative considered:** A document-oriented database, such as MongoDB, could simplify the storage of dynamic product attributes. However, the strong relationships between products, categories, attributes, and dictionaries make a relational database a better fit for this domain.

### 3.3 Spring Data JPA and Hibernate

Spring Data JPA reduces the amount of boilerplate required for standard persistence operations.

Hibernate provides entity mapping, transaction-aware persistence, and optimistic locking through the `@Version` annotation.

However, ORM abstractions will not be used at the expense of performance. Native SQL queries or dedicated projections may be introduced for complex filtering, recursive queries, aggregations, and bulk operations.

### 3.4 Flyway

Database schema changes will be managed through versioned Flyway migrations.

This ensures that database structures, constraints, and indexes are reproducible across environments.

Automatic Hibernate schema generation is not intended to be the primary schema management mechanism.

Hibernate is configured with `ddl-auto: validate`.
Flyway is the single source of truth for database
schema management.

Applied migrations must not be modified. All subsequent
schema changes are introduced through new versioned
migration files.

The initial migration, `V1__create_initial_schema.sql`,
defines all seven domain tables, primary keys, foreign
keys, check constraints, and initial indexes.

### 3.5 React, TypeScript, and Vite

React and TypeScript provide a component-based and type-safe foundation for building the application.

TypeScript is particularly useful in this domain because product attributes have multiple types and the product form is generated dynamically.

Vite was selected for its straightforward configuration and fast development feedback loop.

### 3.6 Material UI

Material UI was selected to provide a consistent, accessible, and familiar user interface without implementing common UI components from scratch.

The application is primarily a business-oriented data management tool. Therefore, functionality, usability, and consistency take priority over a highly customized visual design.

MUI and MUI X Community provide components suitable for the application, including:

- Data grids.
- Category trees.
- Autocomplete fields.
- Dialogs.
- Form inputs.
- Progress indicators.
- Notifications.

Only freely available components are intended to be used.

### 3.7 TanStack Query

TanStack Query was selected to manage server state independently from local UI state.

The application contains multiple data sources, including products, categories, attribute definitions, and dictionary values.

TanStack Query provides:

- Query caching.
- Loading and error state management.
- Query invalidation.
- Data refetching.
- Mutation management.
- Query dependency management.
- Support for paginated data fetching.

This reduces manual synchronization between forms, product lists, and server responses.

**Alternative considered:** Managing asynchronous requests directly through React hooks would reduce the number of dependencies but require additional custom logic for caching, synchronization, loading states, and refetching.

### 3.8 React Router

React Router will be used for navigation and URL-based state management.

Product list filters, sorting, and pagination will be represented by URL query parameters.

Example:

`/products?categoryId=12&status=ACTIVE&sort=name&page=2`

This allows users to refresh the application without losing their current list configuration and to share a direct link to a filtered view.

### 3.9 React Hook Form

React Hook Form was selected because the product form is dynamic and depends on the selected category and its inherited attributes.

The library provides mechanisms for:

- Dynamic form fields.
- Field validation.
- Form state management.
- Dirty state tracking.
- Handling multiple attribute values.
- Integration with controlled Material UI components.

Backend validation remains authoritative. Frontend validation improves usability but does not replace business rule enforcement on the server.

### 3.10 Frontend State Management

Application state is divided into three categories:

| State type | Responsible technology |
|---|---|
| Server state | TanStack Query |
| Navigation, filters, sorting, pagination | React Router |
| Form state | React Hook Form |
| Local UI state | React hooks |

A global state management library such as Redux or Zustand is not currently considered necessary.

This separation reduces complexity and avoids duplicating state across multiple mechanisms.

## 4. Data Model

The application uses a relational data model with an Entity-Attribute-Value (EAV) approach for dynamic product attributes.

The model consists of seven main tables.

### 4.1 CATEGORY

Represents a product category.

| Column | Description |
|---|---|
| `id` | Primary key |
| `name` | Category name |
| `parent_id` | Nullable foreign key referencing CATEGORY |

Categories form a tree using a self-referencing parent relationship.

Root categories have no parent.

This approach supports arbitrary nesting depth without requiring schema changes.

**Alternative considered:** A closure table or materialized path could improve certain hierarchical queries but would introduce additional storage and maintenance complexity.

Given the expected volume of approximately 500 categories, a self-referencing relationship combined with recursive queries is considered sufficient as an initial solution.

### 4.2 ATTRIBUTE

Represents a reusable attribute definition.

| Column | Description |
|---|---|
| `code` | Primary key |
| `name` | Human-readable attribute name |
| `type` | Attribute data type |
| `multi_valued` | Indicates whether multiple values are allowed |
| `dictionary_id` | Nullable foreign key referencing DICTIONARY |

Supported attribute types:

- `TEXT`
- `NUMBER`
- `BOOLEAN`
- `DICTIONARY`

Attribute definitions are separated from category assignments, allowing the same attribute to be reused across multiple categories.

Attribute codes are treated as stable identifiers.

### 4.3 CATEGORY_ATTRIBUTE

Represents the relationship between a category and an attribute.

| Column | Description |
|---|---|
| `category_id` | Primary key component and foreign key |
| `attribute_code` | Primary key component and foreign key |
| `required` | Indicates whether the attribute is mandatory |

The composite primary key consists of `category_id` and `attribute_code`.

The `required` flag is stored in this relationship rather than in the attribute definition.

This allows an attribute to be mandatory in one category and optional in another.

The `multi_valued` property remains part of the attribute definition because it describes the nature of the attribute itself.

### 4.4 PRODUCT

Represents a catalog product.

| Column | Description |
|---|---|
| `ean` | Primary key and unique product identifier |
| `name` | Product name |
| `category_id` | Foreign key referencing CATEGORY |
| `status` | Product status |
| `updated_at` | Last modification timestamp |
| `version` | Optimistic locking version |

Supported statuses:

- `DRAFT`
- `ACTIVE`

EAN is stored as a string rather than a numeric value to preserve leading zeros and reflect its purpose as an identifier.

Using EAN as a primary key assumes that it remains immutable after product creation. A surrogate product ID would be an alternative if EAN modification became a business requirement.

### 4.5 PRODUCT_ATTRIBUTE

Stores individual attribute values assigned to products.

| Column | Description |
|---|---|
| `id` | Primary key |
| `product_ean` | Foreign key referencing PRODUCT |
| `attribute_code` | Foreign key referencing ATTRIBUTE |
| `text_value` | Nullable text value |
| `number_value` | Nullable numeric value |
| `boolean_value` | Nullable boolean value |
| `dictionary_value_id` | Nullable foreign key referencing DICTIONARY_VALUE |

Each record represents one attribute value.

Only the value column corresponding to the attribute type may be populated.

A dedicated primary key allows multiple values of the same attribute to be assigned to a single product.

For example, a book with two authors can contain two records referencing the same product and attribute definition.

Single-valued attributes must not contain more than one value per product.

Using separate typed columns instead of a generic string column preserves data types and simplifies validation.

**Alternative considered:** Storing dynamic attributes in a JSONB column could simplify product retrieval. However, the relational EAV model provides a clearer structure for dictionary relationships, attribute-level filtering, and integrity validation.

### 4.6 DICTIONARY

Represents a reusable collection of allowed values.

| Column | Description |
|---|---|
| `id` | Primary key |
| `name` | Dictionary name |

Examples include publishers, brands, languages, and colors.

A dictionary is separated from its values and attribute definitions to allow multiple attributes to reuse the same collection of allowed values.

### 4.7 DICTIONARY_VALUE

Represents an individual allowed dictionary value.

| Column | Description |
|---|---|
| `id` | Primary key |
| `dictionary_id` | Foreign key referencing DICTIONARY |
| `value` | Human-readable value |

Dictionary values must be unique within a dictionary.

Uniqueness is case-insensitive and ignores leading and trailing whitespace.

For example, `Znak`, `ZNAK`, and ` Znak ` are considered duplicates.

This rule will be enforced at the database level using a unique index on the dictionary identifier and normalized value, preventing duplicates even when multiple users attempt to create the same value concurrently.

### 4.8 Database Naming Conventions

Database objects use English names and snake_case.

- Tables use singular nouns.
- Columns use snake_case.
- Primary keys use the `pk_` prefix.
- Foreign keys use the `fk_` prefix.
- Check constraints use the `chk_` prefix.
- Unique constraints and indexes use the `uq_` prefix.
- Non-unique indexes use the `idx_` prefix.

All primary keys, foreign keys, and check constraints
are explicitly named to improve schema readability,
database maintenance, and error diagnostics.

Table definitions follow a consistent structure:

1. Column definitions.
2. Primary key constraints.
3. Foreign key constraints.
4. Check constraints.

Indexes are defined separately at the end of the migration
and grouped by their purpose: uniqueness enforcement
and query performance.

## 5. Business Rules

### 5.1 Category Attribute Inheritance

Products inherit attributes defined by their assigned category and all its ancestors.

For example:

- Books — Author, Publisher.
- Literature — Language.
- Crime Fiction — Number of Pages.

A product assigned to Crime Fiction inherits all four attributes.

Inherited attribute definitions are not duplicated in the database.

If the same attribute is defined at multiple levels, it is included only once in the effective attribute set.

A required attribute inherited from a parent category cannot become optional in a descendant category.

Category hierarchies must not contain cycles.

### 5.2 Product Completeness

Product completeness is calculated as the number of populated required attributes divided by the total number of required attributes applicable to the product.

For example, a product with seven populated required attributes out of nine has a completeness of `7/9`.

The following rules apply:

- Only required attributes affect completeness.
- Multiple values of one attribute count as one populated attribute.
- Empty or whitespace-only text is not considered populated.
- Boolean `false` is a valid populated value.
- Numeric zero is a valid populated value.
- Dictionary values must belong to the correct dictionary.
- A product without required attributes is considered complete.

Completeness is calculated dynamically rather than stored as a separate database field.

This avoids redundant state and potential inconsistencies.

The initial implementation should calculate completeness efficiently for products returned by the current page rather than processing every product in the catalog.

### 5.3 Product Status and Data Integrity

Products in the `DRAFT` status may have missing required attributes.

Products in the `ACTIVE` status must always have all required attributes populated with valid values.

This is a permanent business invariant, not merely a validation rule applied during activation.

It must be enforced during:

- Product creation.
- Product updates.
- Status changes.
- Category changes.
- Attribute value updates and removal.
- Bulk operations.

An operation that would leave an active product incomplete must be rejected.

Users may explicitly change a product to `DRAFT` if they need to save incomplete data.

The application must never silently change a product's status as a side effect of an invalid update.

Business validation and persistence must occur within an appropriate transactional boundary.

Changes to category hierarchies or attribute definitions would also need to preserve this invariant if administrative functionality were introduced in the future.

### 5.4 Category Changes

When a product is assigned to a different category:

- Values of attributes applicable to both categories are preserved.
- Values of attributes that are no longer applicable are removed.
- Newly applicable attributes become available in the product form.
- Required attributes of the new category are validated before saving.

**The user must be warned about potential data loss before confirming a category change that removes existing attribute values.**

The frontend should clearly identify affected attributes and allow the user to cancel the operation.

The backend remains responsible for determining which attributes are applicable to the new category.

For active products, category changes that would result in incomplete data are rejected unless the missing values are supplied or the user explicitly changes the product status to `DRAFT`.

**Alternative considered:** Preserving values of attributes that no longer belong to the product category could prevent accidental data loss but would introduce hidden data, ambiguous filtering behavior, and additional complexity.

Removing obsolete values after explicit user confirmation keeps the data model consistent and predictable.

### 5.5 Dictionary Management

Dictionary values can be created directly from the product form without navigating to a separate management view.

Values are validated and checked for uniqueness before being accepted.

Large dictionaries must not be loaded entirely into the browser.

The frontend will use searchable autocomplete components supported by server-side filtering and pagination or limited result sets.

For multi-valued dictionary attributes, the user will be able to select multiple dictionary entries.

## 6. Concurrency Control

The application uses optimistic locking to prevent lost updates when multiple users edit the same product concurrently.

The PRODUCT entity contains a version field managed through JPA's `@Version` mechanism.

When a user retrieves a product, its current version is included in the response.

The version is submitted with subsequent update requests.

If the product has changed in the meantime, the update is rejected with HTTP `409 Conflict`.

The frontend should inform the user that the product has been modified and provide a way to retrieve its latest version.

Optimistic locking was selected because users are expected to read products more frequently than they modify the same product concurrently.

**Alternative considered:** Pessimistic locking could prevent concurrent modifications by locking database records. However, maintaining locks during user interaction would be impractical and could reduce concurrency.

Special care must be taken to ensure that:

- Attribute value modifications also increment the parent product version.
- Bulk updates participate in concurrency control.
- The version submitted by the client is properly validated.
- Validation and persistence are performed consistently within transactions.

Native SQL and bulk JPQL updates do not automatically provide the same optimistic locking behavior as individual managed entity updates. Therefore, concurrency control must be explicitly handled for such operations.

## 7. Bulk Operations

The application supports bulk attribute updates for products selected individually or through the current list filters.

Two selection modes are supported:

- Explicit selection of individual products.
- Selection of all products matching the current filters.

For large filtered selections, the frontend should send the selection criteria rather than download thousands of product identifiers.

The backend resolves the matching products and processes them in batches.

### 7.1 Processing Strategy

Bulk operations will initially be implemented synchronously.

Products will be processed in batches to limit memory consumption and avoid unnecessarily large persistence contexts.

The implementation must ensure that modifying an attribute used by the selection filters does not cause products to be skipped or processed multiple times.

Bulk operations must respect the same business rules as individual updates, including:

- Attribute applicability.
- Attribute type validation.
- Single-valued and multi-valued constraints.
- Dictionary membership.
- Active product completeness.
- Optimistic locking.
- Last modification timestamp updates.

### 7.2 Partial Success

A bulk operation may partially succeed.

Products that cannot be updated because of validation errors, attribute incompatibility, or concurrency conflicts should not prevent unrelated valid products from being updated.

Transaction boundaries must support this behavior without compromising data integrity.

### 7.3 Operation Results

After the operation finishes, the user receives a summary containing:

- Total number of targeted products.
- Number of successfully updated products.
- Number of skipped products.
- Number of failed updates.
- Reasons for skipped or failed updates.

### 7.4 Synchronous vs. Asynchronous Processing

Asynchronous processing with persistent job tracking was considered.

Such an approach could provide progress reporting, retries, and better resilience for long-running operations.

However, synchronous batch processing was selected as the initial implementation to reduce infrastructure and implementation complexity within the recruitment task's time constraints.

Its suitability for large selections must be verified through performance testing.

If request execution time becomes unacceptable, asynchronous job processing would be a natural next step.

## 8. Product List and Filtering

The product list supports server-side:

- Pagination.
- Search by product name or EAN.
- Category filtering, including descendant categories.
- Status filtering.
- Dictionary attribute filtering.
- Sorting by product name.
- Sorting by last modification date.

Each row displays:

- Product name.
- EAN.
- Full category path.
- Status.
- Completeness.
- Last modification date.

Category paths are calculated from the category hierarchy rather than stored separately.

Filtering, sorting, and pagination are represented in URL query parameters.

A deterministic secondary sort should be used to ensure stable pagination when multiple products have identical names or modification timestamps.

The frontend should never retrieve the entire product catalog to perform local filtering or sorting.

## 9. Performance Considerations

The application is designed for the following expected data volume:

| Entity | Expected volume |
|---|---:|
| Products | 200,000 |
| Categories | 500 |
| Category nesting depth | Up to 6 levels in generated data |
| Attribute definitions | 300 |
| Large dictionary | 50,000 values |
| Average attribute values per product | 20 |
| Total product attribute values | Approximately 4,000,000 |

### 9.1 Database Indexing

The initial indexing strategy includes indexes supporting:

- Category hierarchy traversal.
- Product category filtering.
- Product status filtering.
- Product sorting.
- Product attribute retrieval.
- Dictionary-based product filtering.
- Dictionary value lookup and uniqueness.

Candidate indexes:

| Table | Indexed columns |
|---|---|
| CATEGORY | `parent_id` |
| PRODUCT | `category_id` |
| PRODUCT | `status` |
| PRODUCT | `name` |
| PRODUCT | `updated_at` |
| PRODUCT_ATTRIBUTE | `product_ean, attribute_code` |
| PRODUCT_ATTRIBUTE | `attribute_code, dictionary_value_id, product_ean` |
| DICTIONARY_VALUE | `dictionary_id, normalized value` (unique) |

PostgreSQL trigram indexes may be used for efficient substring searches on product names and dictionary values.

The final indexing strategy should be verified against actual query execution plans using `EXPLAIN ANALYZE`.

Unnecessary or redundant indexes should be avoided because they increase storage requirements and write costs.

### 9.2 Data Access

The following practices are intended to prevent common performance problems:

- Server-side pagination.
- DTO projections for product list responses.
- Avoiding N+1 queries.
- Avoiding unnecessary eager loading.
- Batch processing for bulk updates and data generation.
- Limited dictionary search results.
- Efficient aggregation of product completeness.
- Recursive queries for category hierarchy traversal.
- Set-based database operations where appropriate.

Performance optimizations will be based on measured behavior rather than assumptions alone.

### 9.3 Data Generation

A data generator will be provided to populate the database with a production-like dataset.

Generated data should include:

- Categories with different nesting depths.
- Reusable attribute definitions.
- Required and optional attributes.
- Single-valued and multi-valued attributes.
- Large dictionaries.
- Products with varying completeness.
- Both draft and active products.
- Uneven category and dictionary value distributions.

Generated active products must satisfy the same completeness requirements as manually created products.

Data generation should use batch inserts or another efficient database population mechanism rather than performing individual transactions for millions of records.

A reproducible random seed should be considered to make testing and performance comparisons consistent.

## 10. Testing Strategy

Testing will focus primarily on business-critical behavior and data integrity.

### Unit Tests

Planned unit test scenarios include:

- Effective attribute inheritance.
- Required attribute resolution.
- Product completeness calculation.
- Attribute type validation.
- Multi-valued attribute validation.
- Category change behavior.
- Product status validation.

### Integration Tests

PostgreSQL integration tests will use Testcontainers to verify database-specific behavior.

Planned integration test scenarios include:

- EAN uniqueness.
- Case-insensitive dictionary value uniqueness.
- Concurrent dictionary value creation.
- Recursive category queries.
- Dictionary-based product filtering.
- Optimistic locking conflicts.
- Product version updates after attribute modifications.
- Rejection of incomplete active products.
- Transaction rollback after invalid updates.
- Bulk operation partial success.
- Bulk updates preserving product completeness.
- Bulk selection based on filters that are affected by the update itself.

### Frontend Tests

If time permits, frontend testing should focus on critical user interactions:

- Dynamic product form rendering.
- Category change confirmation.
- Required field validation.
- URL-based filter persistence.
- Optimistic locking conflict handling.
- Bulk selection and result presentation.

Business-critical backend tests take priority over broad UI test coverage.

## 11. Project Structure

The application will use a single Git repository containing separate backend and frontend modules.

Planned directory structure:

- `backend/` — Spring Boot application.
- `frontend/` — React application.
- `docker-compose.yml` — Local infrastructure and application orchestration.
- `README.md` — Documentation and architectural decisions.

This structure keeps both application layers independently maintainable while simplifying repository management and local development.

## 12. Running the Application

Start Docker Desktop, then run from the repository root:

```powershell
docker compose up --build
```

Open http://localhost:3000. Compose builds the backend with Java 21 and the Maven
Wrapper, and the frontend with Node 24, `npm ci` and Vite. The runtime images contain
the packaged JAR (running as a non-root user) and Nginx with static assets.
Testcontainers tests are excluded from image builds and run separately.

PostgreSQL must become healthy before the backend starts. Flyway applies migrations
and Hibernate validates the schema; frontend startup waits for a database-backed
backend healthcheck. Nginx serves SPA routes, including direct product-edit URLs,
and forwards `/api` paths, query strings and HTTP errors to `backend:8080`.
Proxy idle timeouts default to 600 seconds for synchronous bulk operations;
requests are not automatically retried by Nginx.

The existing `postgres_data` named volume is retained. Start only the development
database with `docker compose up -d postgres`. Stop the application with
`docker compose down`; this preserves database data. Do not add `-v`.
`docker compose stop` also stops services while retaining their containers.

Optional settings are listed in `.env.example`; copy it to `.env` to override
defaults. `POSTGRES_PORT`, `BACKEND_PORT` and `FRONTEND_PORT` default to 5432, 8080
and 3000, bound to loopback. `DB_NAME`, `DB_USER` and `DB_PASSWORD` configure both
the database and application. The internal JDBC URL always uses `postgres:5432`;
the host development `DB_URL` is intentionally not inherited by Compose.
PostgreSQL initialization variables apply only when its data directory is empty;
changing `DB_NAME` does not create another database in an existing volume.
`JAVA_TOOL_OPTIONS` configures the backend/generator JVM. Proxy timeout settings
use Nginx duration syntax, for example `600s`.

Data generation is explicit. The `generator` service is in the `tools` profile,
is excluded from normal startup, runs without an HTTP server and exits after
completion. Use an empty database and stop application writers first:

```powershell
docker compose stop frontend backend
docker compose up -d postgres
docker compose run --rm --build generator
docker compose up --build
```

The default dataset is SMALL with seed 42. For FULL, replace the generator command
with the following command **on a separate empty database**:

```powershell
docker compose run --rm --build generator --spring.profiles.active=generate --generator.dataset=full --generator.seed=42
```

Alternatively set `GENERATOR_DATASET=full` and `GENERATOR_SEED` in `.env`.
The existing generator refuses nonempty domain tables without removing data.
A failed generation can leave committed batches; do not retry without inspecting
the database. Generation never runs automatically when the application restarts.

Use a distinct project and free ports for an isolated installation, leaving the
default project's volume and existing databases untouched. PowerShell example:

```powershell
$env:POSTGRES_PORT = '55433'
$env:BACKEND_PORT = '18080'
$env:FRONTEND_PORT = '3001'
$env:DB_NAME = 'product_catalog_compose_smoke'
docker compose -p pc-compose-check-20261214 up --build -d --wait --wait-timeout 240
# Empty installation: stop writers, then generate SMALL explicitly.
docker compose -p pc-compose-check-20261214 stop frontend backend
docker compose -p pc-compose-check-20261214 run --rm --build generator
docker compose -p pc-compose-check-20261214 up -d --wait --wait-timeout 240
# Open http://localhost:3001. Stop without deleting its isolated volume:
docker compose -p pc-compose-check-20261214 down
```

Use the same project name and settings for subsequent commands. Choose another
project name for another fresh volume. The shell variables above remain active
in that PowerShell session; use a new session for the default configuration.

Run checks separately from Docker builds:

```powershell
Set-Location backend
.\mvnw.cmd test
Set-Location ../frontend
npm.cmd ci
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Compose verification used a fresh `pc-compose-check-20261214` project and its own
volume on ports 55433/18080/3001. Flyway V1, SMALL generation (2,000 products),
combined API filters, proxy HTTP 201/400/404/409 responses, direct edit navigation,
reload and browser form submission passed. The 2,001 products (including one
created draft) and the saved product's version/timestamp survived service restart
and container recreation. FULL invocation was checked only for refusal on a
nonempty database; a full dataset was not generated in this verification. All
54 backend and 121 frontend tests passed, along with frontend formatting,
typecheck, lint and build. The existing Vite chunk-size warning remains.

## 13. Scope and Trade-offs

The following functionality is intentionally excluded from the initial scope:

- Authentication and authorization, as specified by the task.
- Product modification history and audit logs.
- Persistent bulk operation history.
- Asynchronous job infrastructure.
- External search engines.
- Distributed caching infrastructure.
- Full category and attribute administration interfaces.

The initial architecture favors a modular monolithic application over microservices.

A single backend application and relational database provide sufficient flexibility for the expected domain while simplifying development, deployment, transactions, and testing.

The application also avoids storing derived data, such as product completeness and category paths, until there is evidence that calculating them dynamically causes performance problems.

Potential future improvements include:

- Asynchronous bulk operations with progress tracking.
- Persistent bulk operation results and retry mechanisms.
- Optimized category hierarchy representations.
- Precomputed completeness metrics if justified by profiling.
- Product change history.
- More extensive frontend and end-to-end testing.
- Additional database performance optimizations.

Any functionality that remains unimplemented due to time constraints will be documented here before final submission.

## 14. Use of AI Assistance

AI assistance is used as a collaborative development and learning tool.

During the initial design phase, AI was used to:

- Review the requirements.
- Review and refine the initial relational data model.
- Identify missing constraints and concurrency requirements.
- Discuss alternative architectural approaches.
- Evaluate technology choices.
- Identify potential business rule violations and edge cases.
- Prepare the initial project documentation.

Architectural decisions are reviewed and discussed rather than accepted automatically.

The initial data model was designed by the developer and subsequently refined through discussion with an AI assistant.

Examples of decisions made during this collaboration include dictionary normalization, attribute inheritance, category change behavior, optimistic locking, synchronous bulk processing, and frontend state management.

All generated code and technical recommendations are expected to be reviewed, understood, tested, and adjusted when necessary.

This section will be updated throughout implementation to describe where AI assistance proved useful, where its suggestions required corrections, and how the generated solutions were verified.

## 15. Project Status

### Completed

- [x] Requirements analysis.
- [x] Technology stack selection.
- [x] Relational data model design.
- [x] Initial architecture documentation.
- [x] Git monorepo initialization.
- [x] Spring Boot backend initialization.
- [x] Java 21 and Maven Wrapper configuration.
- [x] PostgreSQL 17 setup using Docker Compose.
- [x] Spring Boot database connection configuration.
- [x] Testcontainers configuration using PostgreSQL 17.
- [x] Initial application context test.
- [x] Initial Flyway database schema migration.
- [x] Verify database migration in Testcontainers.
- [x] JPA entity mappings.
- [x] Repository implementation.
- [x] Category tree API and reusable path/descendant lookup.
- [x] Effective attribute inheritance with required flag aggregation.
- [x] Dictionary value search/create API with concurrent duplicate protection.
- [x] Shared REST ProblemDetail handling and category/dictionary integration tests.
- [x] Product creation, detail and full-state update API.
- [x] Reusable product validation and dynamic completeness.
- [x] Individual product optimistic locking, including attribute-only changes.
- [x] Product validation, rollback and concurrent update/create integration tests.
- [x] Server-side product listing, filtering, sorting and pagination.
- [x] Page-only completeness aggregation and batched category paths.
- [x] Listing integration tests and post-parent-flush rollback verification.
- [x] Synchronous explicit/filtered bulk attribute replacement with partial success.
- [x] Version-checked JDBC batches, failure isolation and bounded bulk summaries.
- [x] Bulk validation, filter-affecting updates, concurrency and rollback integration tests.
- [x] Explicit, seeded JDBC data generator with small/full presets and empty-database protection.
- [x] Generator integrity/reproducibility tests and read-only dataset verification SQL.
- [x] React/TypeScript frontend initialization and server-side product list UI.
- [x] URL-based list state, dictionary autocomplete, frontend checks and integration smoke test.

The persistence layer maps all seven domain tables using unidirectional lazy
to-one relationships. Integration tests use PostgreSQL 17 through the existing
Testcontainers configuration, apply Flyway V1, and validate the schema with
Hibernate. They cover round trips after flush/clear, composite category attribute
identity, all attribute value types, multiple values, and product version updates.

Product exposes an explicit timestamp update method for transactional
services to call when attribute values change. It advances the timestamp by at
least one microsecond, matching PostgreSQL timestamp precision and ensuring that
the parent becomes dirty. JPA manages the version; it has no public setter.
ProductService compares the client version, validates the aggregate and
coordinates attribute changes with the parent in one transaction.

Verification on Windows: run `.\mvnw.cmd test` from `backend/` with Docker
Desktop running. The complete backend suite passed: 51 tests, zero failures,
errors or skipped tests (5 generator tests, 11 bulk tests, 12 product API/service tests, 8 listing tests,
10 category/dictionary tests, 4 mapping tests and the application context test).

### Category and dictionary API

| Method and path | Contract |
|---|---|
| GET `/api/categories` | Root array of `{id, name, children}`; siblings ordered by database name order, then ID. |
| GET `/api/categories/{id}/attributes` | Array of `{code, name, type, required, multiValued, dictionaryId}`, ordered by code. |
| GET `/api/dictionaries/{id}/values?search=&page=0&size=20` | `{content, page, size, totalElements, totalPages}`; content entries contain `id, dictionaryId, value`. |
| POST `/api/dictionaries/{id}/values` | Body `{"value":"Example"}`; returns the created entry with HTTP 201. |

Dictionary search is case-insensitive substring matching with literal LIKE
metacharacters. Pages are zero-based; size must be 1–100 (larger sizes return
400). Results are ordered by PostgreSQL `lower(value)`, then ID. SQL pagination
limits fetched rows; no whole dictionary is loaded.

Dictionary trimming and uniqueness use PostgreSQL's whitespace and case rules,
matching the V1 expression index exactly while preserving display casing.
An INSERT with a conflict target matching that index resolves concurrent
duplicates as HTTP 409 without masking other integrity violations. No schema
change was needed.

Category reads load a flat hierarchy once per service operation. Iterative
traversal builds the tree, ancestor path, and descendants without per-node
queries. `CategoryService.getPath` returns root-to-category ID/name elements;
`getDescendantIds` excludes the category itself and returns deterministic
breadth-first order. Effective attributes share hierarchy and assignment reads
across category sets and combine required assignments with logical OR, returning
each definition once. Multi-query reads use
repeatable-read transactions; no category snapshot is cached.

Missing resources return 404, invalid input 400, and duplicate values or invalid
cyclic category data 409, using ProblemDetail responses. Category/attribute
administration and frontend remain pending.
Read services do not impose a hierarchy depth limit; deeply nested JSON responses
remain subject to the HTTP serializer's nesting limits. Large-data substring
search performance has not yet been measured.

### Product API

- POST `/api/products` returns 201, a Location header and product details.
- GET `/api/products/{ean}` returns 200 with product details.
- PUT `/api/products/{ean}` returns 200 with details and the flushed version.

EAN is immutable and supplied only on creation (1–13 ASCII digits, preserving
leading zeros; no checksum validation). PUT contains the expected version and
the entire target state. The attribute list is mandatory, including when empty.
Each entry represents one value. Multi-valued attributes repeat the code.
Exactly one of `textValue`, `numberValue`, `booleanValue` and
`dictionaryValueId` must be non-null; unused fields can be omitted or null.
Dictionary response entries include `dictionaryValueLabel` for selected values.
Values are ordered by code and row ID. Row IDs are internal and may change on PUT.

Example creation request (category 7 inherits required TEXT attribute `title`
from category 1):

```json
{
  "ean": "0001234567890",
  "name": "Example book",
  "categoryId": 7,
  "status": "DRAFT",
  "attributes": []
}
```

Example POST response (201; Location: /api/products/0001234567890):

```json
{
  "ean": "0001234567890",
  "name": "Example book",
  "categoryId": 7,
  "status": "DRAFT",
  "updatedAt": "2026-12-13T12:00:00.000001Z",
  "version": 0,
  "categoryPath": [{"id": 1, "name": "Books"}, {"id": 7, "name": "Fiction"}],
  "attributes": [],
  "requiredAttributes": 1,
  "populatedRequiredAttributes": 0
}
```

Example PUT /api/products/0001234567890 request:

```json
{
  "version": 0,
  "name": "Example book",
  "categoryId": 7,
  "status": "ACTIVE",
  "attributes": [{"attributeCode": "title", "textValue": "Example title"}]
}
```

Example PUT response (200), also the subsequent GET response:

```json
{
  "ean": "0001234567890",
  "name": "Example book",
  "categoryId": 7,
  "status": "ACTIVE",
  "updatedAt": "2026-12-13T12:01:00Z",
  "version": 1,
  "categoryPath": [{"id": 1, "name": "Books"}, {"id": 7, "name": "Fiction"}],
  "attributes": [{
    "attributeCode": "title",
    "textValue": "Example title",
    "numberValue": null,
    "booleanValue": null,
    "dictionaryValueId": null,
    "dictionaryValueLabel": null
  }],
  "requiredAttributes": 1,
  "populatedRequiredAttributes": 1
}
```

IDs, names and timestamps above are illustrative, not seeded application data.
Other input examples, assuming applicable definitions:

```json
[
  {"attributeCode": "authors", "textValue": "First author"},
  {"attributeCode": "authors", "textValue": "Second author"},
  {"attributeCode": "weight", "numberValue": 0},
  {"attributeCode": "available", "booleanValue": false},
  {"attributeCode": "brand", "dictionaryValueId": 9}
]
```

The last entry returns its selected ID and label, for example:

```json
{"attributeCode":"brand","textValue":null,"numberValue":null,"booleanValue":null,"dictionaryValueId":9,"dictionaryValueLabel":"Example brand"}
```

ProductValidator reuses CategoryService inheritance and fetches referenced
dictionary entries together. It validates every supplied value for drafts too.
ACTIVE completeness counts distinct required attribute codes, including inherited
ones. A 0/0 product is complete. Missing categories/products return 404. Validation
returns 400 with a ProblemDetail `errors` map keyed by field, list index or
`attributes.CODE`. Duplicate EAN and stale/concurrent versions return 409.

On category changes, the client must send only the target applicable values.
Common values included in the request survive; omitted values are deleted,
including obsolete attributes. Supplied non-applicable values are rejected.
The backend never restores omitted values or implicitly downgrades ACTIVE.
The future frontend must warn and confirm destructive category changes.

Create validates before insertion. The primary key is the final protection
against concurrent duplicate EAN; only a violation of `pk_product` is translated
to that conflict. Update loads and compares the version, validates the full state,
marks the parent dirty and flushes its version-checked write before deleting
old children. It then inserts target children and flushes again. Every step
shares one transaction, so validation/persistence/conflict failures roll back
the entire aggregate. Version values are never assigned manually.
Timestamp advancement is at least one microsecond, including attribute-only
or identical-state PUTs. A successful response contains the flushed version.
Reads use a repeatable-read transaction and a fetch query for attribute definitions
and selected dictionary labels, avoiding per-value queries.

Limitations: no product deletion or frontend yet; no performance
claim for large datasets. Full-state PUT replaces child rows rather than diffing
them. Direct SQL and future definition administration must preserve the same
business invariants. No migration or dependency changes were needed.

### Product listing API

`GET /api/products` returns a page without dynamic attribute values:

| Parameter | Default | Meaning |
|---|---|---|
| `search` | absent | Case-insensitive literal substring of name OR EAN. |
| `categoryId` | absent | Selected category and all descendants. |
| `status` | absent | `DRAFT` or `ACTIVE`. |
| `attributeCode`, `dictionaryValueId` | absent | Both required together; value must belong to the dictionary attribute's dictionary. |
| `sort` | `name` | `name` or `updatedAt`. |
| `direction` | `asc` | `asc` or `desc`. |
| `page` | `0` | Zero-based nonnegative integer. |
| `size` | `20` | 1–100. |

All filters are combined with AND; name/EAN search is grouped with OR.
LIKE metacharacters (`%`, `_` and the escape character `!`) are searched
literally. Backslash is also literal. Sort names and directions are whitelisted;
EAN ascending is always the secondary key, including descending primary sorts.
Name sorting uses the database's normal case-sensitive collation.
Invalid filter combinations, unknown attributes/values, dictionary mismatch,
sort fields/directions and pagination return 400 ProblemDetail. A nonexistent
category returns 404, consistent with the category API. Invalid cyclic category
paths return 409. An empty page retains the filtered total, including when its
index is beyond the last page. Zero results have totalPages=0.

Example request (IDs and data are illustrative):

```http
GET /api/products?search=book&categoryId=1&status=ACTIVE&attributeCode=brand&dictionaryValueId=9&sort=updatedAt&direction=desc&page=0&size=20
```

Example 200 response:

```json
{
  "content": [{
    "ean": "0001234567890",
    "name": "Example book",
    "categoryId": 7,
    "categoryPath": [{"id": 1, "name": "Books"}, {"id": 7, "name": "Fiction"}],
    "status": "ACTIVE",
    "updatedAt": "2026-12-13T12:01:00Z",
    "requiredAttributes": 1,
    "populatedRequiredAttributes": 1
  }],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

ProductListRepository uses parameterized SQL for filtered count and page queries.
ProductFilter and ProductPredicate separate selection from pagination/sorting.
ProductFilterResolver validates references and resolves descendant IDs for both
listing and server-side bulk target capture; the browser never downloads the
target catalog's IDs.
Dictionary filtering uses EXISTS against the existing
`(attribute_code, dictionary_value_id, product_ean)` partial index, avoiding
duplicate product rows even when multiple values match.

For a nonempty page, one additional query loads the category hierarchy for all
page paths, and one recursive SQL query aggregates completeness for just the page
EANs. The category query is shared rather than repeated per product. Completeness
walks ancestors of the page's categories, deduplicates required codes, and counts
each code once using EXISTS. Required assignments override optional ones because
all inherited required assignments enter the distinct set. False and zero are
populated values; no required attributes means 0/0. Persisted values are assumed
to satisfy the product service's validation and schema constraints.
The ancestor CTE uses UNION to terminate even with corrupt cycles; shared path
resolution detects and rejects a cyclic path.

All queries execute in a read-only repeatable-read transaction for a consistent
count/page/hierarchy/completeness snapshot. A normal unfiltered nonempty page
uses four read queries, independent of the number of products on the page;
category/dictionary filter validation adds bounded queries. Empty pages skip
path and completeness queries. Only page projections and the small category
hierarchy enter application memory, not catalog-wide attribute collections.

No index migration was added: the existing retrieval and dictionary indexes
support these access patterns, but their performance at 200,000 products and
4 million values has not been measured. Integration tests use small fixtures;
they verify correctness, not scalability. Accurate counts, substring search and
deep OFFSET pagination can be costly. Trigram indexes or alternative pagination
should follow representative EXPLAIN ANALYZE measurements rather than assumptions.
Separate HTTP requests do not share a snapshot, so concurrent edits can change
later pages despite deterministic sorting.

Product tests now make boolean, numeric and multi-valued definitions required,
verify false/zero and distinct completeness counting, and inject a persistence
failure after the parent's versioned flush and child deletion. The injection
uses a trigger/function installed only in the disposable Testcontainers database
and removed in a finally block; production code and V1 are unchanged.

### Bulk attribute update API

`POST /api/products/bulk-update` synchronously replaces one attribute's values.
The selection mode must be explicit:

- `EXPLICIT`: a nonempty `eans` list, with no `filter`. EANs are validated,
  deduplicated and sorted. Nonexistent EANs still count toward total.
- `FILTERED`: no `eans` field; an optional `filter` uses exactly ProductFilter
  from listing (search, categoryId, status, attributeCode, dictionaryValueId).
  Pagination and sorting do not participate in selection. An omitted/null filter
  or an empty filter object explicitly selects the entire catalog in this mode.

The top-level attributeCode identifies the changed attribute. The values list
contains 1–1000 ProductValueInput records, each with the same attributeCode and
exactly one typed value. Reusing the individual product value contract avoids
separate type representations. Multi-valued attributes replace their entire
value set; single-valued attributes require exactly one entry. Empty-list
clearing and append semantics are not supported. Other attribute rows, name,
category and status are not modified. Successful replacements advance version
and timestamp even if the replacement equals the existing value.

Example explicit request:

```json
{
  "mode": "EXPLICIT",
  "eans": ["0001234567890", "0001234567891", "999"],
  "attributeCode": "authors",
  "values": [
    {"attributeCode": "authors", "textValue": "First author"},
    {"attributeCode": "authors", "textValue": "Second author"}
  ]
}
```

Example filtered request, replacing the same dictionary attribute used by the
selection filter (IDs are illustrative):

```json
{
  "mode": "FILTERED",
  "filter": {"categoryId": 7, "status": "ACTIVE", "attributeCode": "brand", "dictionaryValueId": 9},
  "attributeCode": "brand",
  "values": [{"attributeCode": "brand", "dictionaryValueId": 10}]
}
```

Example conscious whole-catalog selection with boolean false:

```json
{
  "mode": "FILTERED",
  "attributeCode": "available",
  "values": [{"attributeCode": "available", "booleanValue": false}]
}
```

Example 200 response with partial success:

```json
{
  "total": 3,
  "updated": 1,
  "skipped": 1,
  "failed": 1,
  "problems": [
    {"reason": "NOT_FOUND", "count": 1, "examples": ["999"]},
    {"reason": "VERSION_CONFLICT", "count": 1, "examples": ["0001234567891"]}
  ]
}
```

The invariant is total = updated + skipped + failed. Skipped means a missing
product (NOT_FOUND) or an attribute inapplicable to its category (NOT_APPLICABLE).
Failed means aggregate validation rejected it (VALIDATION), its selected version
is stale (VERSION_CONFLICT), or an isolated persistence attempt failed
(WRITE_ERROR). A valid identical replacement still counts as updated.
Problems are grouped into these five reasons, with at most five example EANs
per reason, so response size does not grow with the number of failed products.
Partial success is HTTP 200. Malformed contracts and globally invalid replacement
values return 400 ProblemDetail before any writes; filter reference errors retain
the listing conventions (including 404 for a missing category).

Selection and validation:

- One read-only repeatable-read transaction validates the request, attribute,
  cardinality and dictionary membership, then captures all target EAN/version
  projections. Explicit lookup is chunked at 1000 IDs. Filtered lookup uses the
  same ProductFilterResolver and ProductPredicate as listing.
- No writes begin until the complete target set is captured. New matching
  products are excluded; products leaving the filter remain targets, but a
  concurrent version change causes a conflict. An EAN missing at explicit
  selection remains skipped even if it is subsequently created.
- ProductValidator.validatePrepared is the common pure validation engine for
  individual and bulk edits. It uses preloaded effective definitions and a
  dictionary-value-to-dictionary map. CategoryService resolves definition sets
  for all batch categories from one hierarchy query and one assignment query,
  preserving inheritance, distinct codes and required-OR semantics.
- Each batch reads at most 100 product aggregates through one JDBC projection
  query. Metadata and existing values share that statement's snapshot. Only the
  selected attribute is replaced in the in-memory target state; every final
  value and ACTIVE completeness is validated before its parent write.

Transactions and concurrency:

- There is no operation-wide write transaction or per-product ProductService
  call. TransactionTemplate explicitly starts a new read-committed transaction
  for each batch, avoiding transactional self-invocation and shared JPA contexts.
- A set-based UPDATE joins expected EAN/version pairs and returns only successful
  EANs. It increments version and sets updated_at to the greater of the database
  clock and the previous timestamp plus one microsecond. PostgreSQL rechecks the
  version predicate after waiting for a competing row lock.
- Only returned products have the chosen attribute deleted and its replacement
  inserted, in the same transaction. Parent row locks protect this write order.
  Failed version checks never touch children. Aggregate validation/inapplicability
  and ordinary conflicts are outcomes, not exceptions rolling back other products.
- A JDBC failure rolls back the entire attempted batch. Only after rollback, the
  coordinator recursively splits it into smaller fresh transactions, down to an
  isolated product if needed. Successful branches commit independently. Response
  counters are updated only after TransactionTemplate returns from commit; a
  rolled-back attempt contributes no successes. Previously committed batches
  remain committed.

Performance and limitations:

The operation retains lightweight target projections proportional to selection
size, plus aggregates for one 100-product batch; it never loads all selected
entities or all their attribute values. A normal batch uses three shared reads
(product/value projection, hierarchy, assignments), one set-based parent UPDATE,
one selected-attribute DELETE and prepared JDBC inserts in chunks of at most
500 rows. Insert work still scales with replacement rows. Preflight/filter
validation adds bounded reads; failure splitting adds retries and repeated reads.
The 1000-value request limit bounds multi-value expansion within a batch.

Tests verified selection and filter-affecting replacement over 205 products
(three batches), real concurrency with individual editing, future timestamps,
bounded summaries and injected child-write rollback/failure isolation. These are
correctness fixtures, not a throughput benchmark. Tens-of-thousands selections,
request timeouts, lock contention and realistic four-million-row workloads
remain unmeasured. No new index, table, dependency or migration was needed.
Category/attribute definitions have no mutation API and are assumed stable during
the operation; direct SQL must preserve the application's invariants.
The operation is synchronous with no persistent job/results history. A lost
request/connection can leave earlier batches committed; replaying the request
takes a new selection snapshot and may increment versions again.

### Test data generator

The generator is opt-in through the `generate` Spring profile. Normal application
startup never invokes it. It runs without an HTTP server and closes the application
context when generation finishes. Flyway still applies V1 and Hibernate still
validates mappings. No constraints are disabled.

Use a separate empty database and stop other writers to that database during
generation. The generator checks all seven domain tables under an exclusive
metadata transaction lock and refuses a nonempty database without removing data.
Two concurrent generator starts cannot both pass that check. It never resets
identity sequences, truncates tables or deletes Docker volumes. A failed run can
leave earlier committed batches present: rerunning then refuses to proceed.
There is deliberately no resume or automatic reset mechanism.

PowerShell example for a small dataset, starting from the repository root with
the development PostgreSQL container available. The database creation command
creates a new database and fails if that name already exists:

```powershell
docker compose up -d
docker compose exec postgres createdb -U catalog_user product_catalog_small
$env:DB_URL = 'jdbc:postgresql://localhost:5432/product_catalog_small'
Set-Location backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=generate" "-Dspring-boot.run.arguments=--generator.dataset=small --generator.seed=42"
```

For the full dataset, create a different empty database, then explicitly select
the full preset (these commands perform the full write only when you run them):

```powershell
# From the repository root
docker compose exec postgres createdb -U catalog_user product_catalog_full
$env:DB_URL = 'jdbc:postgresql://localhost:5432/product_catalog_full'
Set-Location backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=generate" "-Dspring-boot.run.arguments=--generator.dataset=full --generator.seed=42"
```

Replace the database user if your environment overrides DB_USER. DB_USER,
DB_PASSWORD and DB_URL use the existing connection configuration. Use the same
DB_URL when starting the API normally to inspect generated data. The generator
also works from the packaged application with
`java -jar target/product-catalog-0.0.1-SNAPSHOT.jar --spring.profiles.active=generate --generator.dataset=small`.

| Property | Small default | Full default / meaning |
|---|---:|---|
| `generator.dataset` | `small` | `full` selects the larger defaults below. |
| `generator.products` | 2,000 | 200,000, minimum 1. |
| `generator.categories` | 60 | 500, minimum 12. |
| `generator.attributes` | 90 | 300, minimum 24. |
| `generator.dictionary-values` | 500 | 50,000 entries in Brands, minimum 10. |
| `generator.seed` | 42 | Seed for structure, values, names and dates. |
| `generator.batch-size` | 500 | Products per transaction, range 1–2,000. |
| `generator.max-depth` | 6 | Range 1–6, counting roots as level 1. |
| `generator.reference-time` | `2026-01-01T00:00:00Z` | Fixed date anchor for reproducible timestamps. |

Any numeric size overrides its preset independently. For example, append
`--generator.products=10000 --generator.batch-size=250` to the run arguments.
The Brands size is configurable. Two additional dictionaries, Colours and
Materials, each have 12 entries, so total dictionary values equal the configured
Brands size plus 24.

Structure and distribution:

- Six domains cover Electronics, Books, Clothing, Home, Sports and Beauty.
  Categories have readable collection names, varying branching and up to the
  configured depth. The default tree includes a six-level branch.
- Shared attributes include brand, origin, warranty, refurbished, colour,
  material, weight and description. Domain attributes cover features,
  measurements, certifications and collections. All definitions are assigned.
  Base definitions are inherited; extra definitions are assigned deeper.
  Optional descendant colour assignments deliberately overlap a required
  ancestor assignment to exercise required-OR inheritance.
- About 70% of selections go to six featured categories with domain weights
  35/20/18/12/10/5; the remainder samples the category tail. Dictionary sampling
  favours the first ten values 80% of the time and otherwise samples the full
  dictionary. These are intentionally uneven synthetic distributions.
- Two thirds of products are ACTIVE. DRAFT products have several missing-required
  probabilities, including complete and very incomplete drafts. ACTIVE goals
  range from 17–24 values, DRAFT goals from 14–22, subject to available applicable
  definitions. The full preset should average around 20 values, approximately
  four million rows; the exact count depends on seed and configuration, and is
  reported rather than forced. Very small attribute sets can yield lower averages.
- Multi-valued attributes generate several values, with distinct dictionary
  selections within an attribute. False and zero are valid generated values.
  Modification dates span the year before reference-time, biased toward recent
  dates. Product names use domain nouns and human-readable variants.

Integrity and bounded writes:

The metadata transaction creates the tree, three dictionaries, definitions and
assignments. The large dictionary uses INSERT SELECT generate_series. Identity
IDs are generated by PostgreSQL and read back, never guessed. Effective definitions
are loaded once through CategoryService. Each product is checked by the existing
pure ProductValidator.validatePrepared before being inserted; there is no
per-product service call or validation query. Membership maps contain dictionary
metadata only. EANs are unique 13-digit text identifiers with leading zeros;
product versions start at zero.

Product batches commit parent rows and their values atomically, retaining only
one batch in memory. Attribute inserts are chunked at 1,000 rows. The generate
profile enables the PostgreSQL driver's reWriteBatchedInserts setting for these
inserts. Metadata and each product batch have explicit independent transactions.
Logs report committed product/value counts and actual metadata, batch, product
stage and total elapsed times. No generated records or database dumps are stored
in the repository.

Reproducibility means equivalent logical data for the same settings/seed and
generator version, on a fresh database. Identity IDs may differ when sequences
have previously advanced. The fixed date anchor avoids clock-dependent data.

Verification:

`backend/src/main/resources/generator/verify-data.sql` contains read-only queries
for violations, row counts, average values, hierarchy depth/cycles, popular
categories and dictionary values, modification dates and completeness groups.
The first query must return zero violations in every row. It is intentionally a
whole-dataset check and may be expensive on the full preset.

```powershell
# From backend/, for the small database
Get-Content .\src\main\resources\generator\verify-data.sql -Raw |
  docker compose -f ..\docker-compose.yml exec -T postgres psql -U catalog_user -d product_catalog_small -v ON_ERROR_STOP=1
```

PostgreSQL/Testcontainers tests verify integrity, counts, depth, types, dictionary
membership, cardinality, ACTIVE completeness, repeated seeds, nonempty database
refusal and opt-in startup. A measured isolated fixture with seed 42 contained
300 products, 30 categories, 90 attributes, 124 dictionary values and 5,860 product
values (19.53 per product), and took approximately 1.43 seconds for generation
alone, excluding application/container startup. This small correctness fixture
is not a throughput estimate for 200,000 products. The full dataset has not been
generated or benchmarked, and existing product queries have not been optimized
as part of this feature.

### Frontend

The frontend uses strict TypeScript, React 19.3.1, Vite 8.4.2, Material UI 9.6.0,
MUI X Data Grid Community 9.19.0, TanStack Query 5.108.7 and React Router 7.18.7.
React Hook Form 7.93.0 manages the product editor. Versions are pinned in
package.json and package-lock.json. No paid components or global client store
are used. Node.js 24.22.1 and npm 11.19.1 were used for verification.

Start the current backend against the existing small database, without generating
or resetting data:

```powershell
# From backend/
$env:DB_URL = 'jdbc:postgresql://localhost:5432/product_catalog_small'
.\mvnw.cmd spring-boot:run
```

In another terminal:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173/products. Vite forwards relative /api calls to
localhost:8080. For a separate backend, set
`$env:API_PROXY_TARGET='http://localhost:8081'` before starting Vite.
Use npm.cmd on Windows without changing PowerShell execution policy.
Production hosting needs a client-route index.html fallback and an /api reverse
proxy. Full application Docker orchestration remains pending.

Structure:

- `src/app/`: providers, routing, layout and MUI theme. Shared colours/global
  component styles live in the theme, while local sx handles specific layout.
  Root redirects to /products. Unmatched routes show a not-found page; future
  create/edit routes fit under the same layout without placeholder actions.
- `src/types/`: shared api.ts, product.ts, category.ts,
  attribute.ts and dictionary.ts.
- `src/api/`: HTTP client and ProblemDetail handling, importing shared types.
- `src/features/products/`: ProductListPage coordinates composition and queries;
  components/ contains ProductFilters, ProductTable, productColumns and
  Completeness; hooks/ owns URL interactions; utils/ handles URL conversion;
  types/ holds the internal list-state type.
- `src/features/categories/`: API communication, local option types and
  utils/flattenCategories. Tree processing is outside the API module and
  memoized when used by filters.
- `src/features/dictionaries/`: API communication and components/ for the
  controlled, server-searchable value autocomplete.
- `src/shared/components/`, `src/shared/hooks/`: reusable input/error
  presentation and debounce logic.

Components, hooks, utilities, API functions and callbacks use const arrow
functions, including generic functions. Class constructors and methods remain
methods. ESLint enforces this convention, type-only imports and existing
TypeScript/React Hooks rules. Domain contracts do not live in components or
API modules.

Formatting follows frontend/.prettierrc.json: four spaces, no tabs, semicolons,
single JavaScript quotes, double JSX quotes, trailing commas, print width 100,
parenthesized arrow arguments, LF and one JSX attribute per line. .editorconfig
matches these settings, and eslint-config-prettier prevents conflicting lint
rules. .prettierignore excludes dependencies, generated lockfiles, build output,
coverage and caches. Multiline JSX and logical blank lines are manually reviewed.

URL and pagination:

The URL is the source of truth for committed filters and sort/page state.
Public pages are **one-based**; internal state, Data Grid and REST API remain
**zero-based**:

| View | Public URL | Grid page | API page |
|---|---|---:|---:|
| First | /products?page=1 | 0 | 0 |
| Second | /products?page=2 | 1 | 1 |
| Third | /products?page=3 | 2 | 2 |

Missing, zero, negative, fractional or out-of-range public pages normalize to
the first page. Other malformed numeric/enumerated query parameters are safely
canonicalized. Public serialization adds one; HTTP query construction is separate
and sends the unchanged internal index. Filters, actual sorting changes and page
size changes reset to the first page. Identical sort/page callbacks do nothing.
Back/Forward and reload reconstruct state without another pagination store.

The pagination defect was reproduced against the real backend: Next emitted
page 1 and then page 0 while rowCount stayed at 2000. The installed grid's
setSortModel compares model references. Previously a new sortModel array was
created on each render, causing an internal sorting event and navigate-to-start
even without an onSortModelChange callback. The fix memoizes sort/pagination
models and ignores equivalent callback models. It does not remount the table,
delay navigation or force an independent page state.

Search and reference filters:

DebouncedSearch stays mounted. Its transient draft is reconciled with committed
search and a navigation revision; the revision is a prop, never a React key.
External navigation, other filters and Clear discard uncommitted typing and
cancel the old 300 ms timer, including Clear when committed search is already
empty. Own debounce commits preserve the input DOM node and focus. Callback
identity is stable during unrelated query renders. No manual focus restoration
is used.

An attribute can appear alone in the URL while choosing a value. Requests send
a dictionary filter only when both parameters are present. Dictionary attributes
are global, independent of category selection. Selecting another attribute
removes its previous value. Category choices show full paths.

Nonexistent reference filters remain visibly selected as Unknown category,
Unknown attribute or Unknown value, with a specific removal action. They are
not silently deleted. Loading or transient reference-data errors retain the
selection and expose Retry. A value absent from the chosen dictionary is handled
as a missing reference. Dictionary input text follows selected-value navigation;
pending searches for the previous selection are cancelled. Labels arriving
asynchronously do not overwrite active typing.

Dictionary autocomplete requests at most 20 matching values from the server,
without client-side filtering or a full dictionary download. Type more precisely
to find values outside these matches. A bounded selected-value read restores a
deep-linked label outside the first search page. Supporting read endpoints remain:

- GET /api/attributes?type=DICTIONARY (omit type for all definitions).
- GET /api/dictionaries/{id}/values/{valueId} (404 for missing/wrong dictionary).

Table layout and query state:

Only name and modification date are sortable. EAN identifies rows. Paths have
hover text, statuses use Chips, and completeness displays a fraction and progress;
0/0 is 100% complete. Dates use English formatting and local time.
Narrow screens stack filters and retain horizontal scrolling inside the grid.

In document-scroll mode, MUI 9.19 autoHeight renders all
rows on the current page with no inner vertical scrollbar, so the document owns
vertical scrolling and the footer follows the rows. There is no fixed table
height or CSS scrollbar hiding. The tradeoff is no row virtualization for the
page; the existing 100-row maximum bounds the DOM. Empty/loading overlays have
a modest height rather than a large empty frame. Theme-level header styles cover
the column headers and right-side filler uniformly.

TanStack Query keys include request-relevant state and Fetch receives AbortSignal.
keepPreviousData preserves the last total/rows during refetch, but the count
badge says Updating results and an explicit stale-results message is displayed.
Previous rows are not current selection targets; row selection remains disabled.
Future bulk controls must also respect isPlaceholderData/isFetching.
The first grid is mounted only after its count is known; out-of-range URLs show
a return-to-first-page action instead of silently clamping navigation.

Verification:

```powershell
npm.cmd run format
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

This refactor passed format:check, type checking, lint, 36 automated tests and
production build. All original 23 tests remain, updated for imports/URL pages.
Regressions exercise real Data Grid pagination, equivalent sorting callbacks,
stale results, focus across debounce commits, pending Clear, Back/Forward,
invalid references, network recovery and dictionary text synchronization.
Backend contracts were unchanged; backend tests were not rerun for this
frontend-only refactor (the previous suite passed 51 tests).

Browser verification used chrome-devtools-cli with current backend code on 8081,
Vite on 5174, and the existing product_catalog_small database (2000 products).
It reproduced the original bug and verified pages 2/3/previous, URL/API offsets,
20/50/100 page sizes, both name-sort directions, filter page reset, search across
debounce pauses without focus loss, pending Clear, Back/Forward, reload and
restoration of dictionary value 100 outside the first 20 results.
Grid heights were 1388/3308/6508 px for 20/50/100 rows and 236 px for two rows;
virtual-scroller scrollHeight equalled clientHeight. Header/filler colours matched.
An actual 504 px viewport had no horizontal document overflow, with grid scrolling
available. No application console errors appeared after reload. These are browser
smoke checks, not a persisted full-browser regression suite. No records were
generated, deleted or updated.

At this milestone product forms and notifications were still pending; they are
implemented in the product editor described below. Frontend bulk remains pending.
The bundle is approximately 1.16 MB minified (353 KB gzip), and Vite still emits
its chunk-size warning; build succeeds. Dictionary search exposes the first
20 matches rather than infinite scroll. Auto-height deliberately renders up to
100 rows, so no large-page virtualization performance claim is made.

References: [MUI layout](https://mui.com/x/react-data-grid/layout/),
[Prettier options](https://prettier.io/docs/options).

### Viewport workspace follow-up

Type files inside types/ use plain domain names (api.ts, product.ts, list.ts and
category-option.ts). Frontend tests use *.spec.ts or *.spec.tsx. Vitest retains
automatic discovery of the same 36 regression tests.

Data Grid Community does not expose a document-sticky header for autoHeight via
its public API. Rather than moving internal grid nodes or cloning headers, the
large-screen alternative uses a flex workspace occupying 100dvh when width is
at least 1200px and height at least 800px. AppBar, title and filters stay outside
the scrolling grid. Their natural heights determine remaining space, without
hardcoded offsets or ResizeObserver bookkeeping. The grid owns the only vertical
scrollbar, its native column headers stay visible, and its pagination stays at
the bottom of the available workspace. Rows are virtualized in this mode.

On narrow or short screens the document owns vertical scrolling, AppBar remains
sticky, and filters/column headers scroll normally so pinned controls do not
consume most of the viewport. The grid retains autoHeight and horizontal scroll.
This deliberately replaces the previous always-auto-height desktop behaviour:
the desktop table now follows the viewport, not the number of page rows. The
100-row limit and all URL/debounce/sorting semantics are unchanged. Dropdowns
and autocomplete retain MUI portals above the workspace layers. No backend or
data changes are part of this follow-up.

Follow-up verification: all 36 tests were discovered under .spec names and
format:check, typecheck, lint and build passed. Browser checks against the unchanged
small database covered 20/50/100 rows at 1440x1000: the document remained exactly
viewport-high while the native grid scrolled, with header/filters/footer visible
and separated. Pagination, descending sorting, debounced search and the category
autocomplete popup worked. At 1440x650 the workspace switched back to document
scrolling and auto-height, rather than compressing controls into a short viewport.
The narrow-screen fallback and console were also inspected. The previous
bundle-size warning remains; no production performance claim is made.

### Product create and edit frontend

Implemented routes: `/products/new` and `/products/:ean/edit`. The list exposes
Add product and keyboard-accessible product-name links. Placeholder rows have
no edit links. Navigation remembers the list URL, including filters, sorting
and pagination; direct entry returns to `/products`. Return destinations are
validated against the local products-list path.

React Hook Form owns editable state, with stable field-array IDs for repeated
values. TanStack Query owns reads, mutations and cache invalidation. The form
uses effective definitions from the backend without reproducing inheritance.
The API client shares GET/POST/PUT error handling. Writes send the complete
target attribute set, omit empty placeholders and retain false and zero.
Drafts may be incomplete but supplied values must be valid; activation requires
all required attributes. The status never changes automatically.

Category selection fetches new definitions before changing the form. Common
attributes preserve current edits; populated attributes that would be removed
are listed with their values in a confirmation dialog. Cancellation preserves
the entire form. Confirmed removals are local until Save and are not restored
when revisiting a category. Request sequence checks ignore late responses.
Saving is blocked during pending or failed category reads.

DictionaryValueEditor and useDictionarySearch are reusable independently of the
list filter. Searches are debounced, cancellable and limited to 20 results.
Saved product labels are used directly, without per-value reads. Inline creation
selects the returned value and invalidates search caches. Duplicate values show
a persistent conflict message. **Dictionary creation is an independent write:
the value remains in the database even if product editing is cancelled.** No
dictionary administration panel is included.

Editing retains the original product version, including during automatic
refetches. A PUT conflict preserves all edits and offers an explicit, confirmed
reload. Creating an existing EAN reports a field error. Backend field errors
are mapped through the actual submitted value indices; unknown errors remain
visible at form level. Internal navigation and beforeunload protect unsaved
changes. Successful saves update detail cache, invalidate product lists and
return to the remembered URL. The application-level NotificationProvider queues
MUI Snackbar/Alert messages across navigation; persistent form errors and
confirmation dialogs remain separate.

Decimal precision: JSON numeric tokens for product numberValue are read using
the JSON.parse reviver source context and kept as strings, including values
beyond JavaScript's safe integer/decimal precision. Validated decimal strings
are serialized as JSON numbers without Number conversion. Inputs accept decimal
and exponent notation; plus signs, leading zeros and a missing integer/fraction
part are normalized without rounding. This requires a modern browser supporting
JSON.parse source context. Older browsers fail explicitly on numeric product
reads instead of silently rounding. No API or backend change was needed.

Only the list uses the desktop viewport workspace. Editor pages retain natural
document scrolling. The existing list layout, URL rules and debounce behavior
are preserved.

Verification: frontend format:check, typecheck, lint, test and build passed;
76 tests include all 36 existing regressions plus transformation, precision,
category-race and editor interaction tests. Browser smoke checks used the actual
backend: new form, existing ACTIVE product, all four attribute types, saved
dictionary labels, read-only EAN and scrolling to Save at 1440x1000 and an actual
504x844 viewport. No horizontal document overflow occurred. A full reload showed
no console errors. Browser checks did not write database records; mutation,
conflict and inline-creation interactions use mocked HTTP in automated tests.
The existing Vite chunk-size warning remains (about 1.24 MB minified, 379 KB gzip).
Backend tests were not rerun because backend code and contracts were unchanged.

### Product editor validation and usability follow-up

Manual testing and code review found that the initial editor had insufficient
interactive validation and feedback that was invisible near Save, despite its
76 automated tests passing. Validation ran only inside save(), the empty form
could expose an enabled Save button, and several controls did not forward blur
or the actual input reference to React Hook Form. The original interaction tests
mainly submitted valid data and did not verify these failures.

The editor now uses one React Hook Form resolver based on validateForm, with
onTouched validation and onChange revalidation. Aggregate validation also updates
dependent fields and isValid after status, category, dictionary and repeated-value
changes. Error presentation is separate: untouched empty fields stay neutral on
initial entry, visited fields show errors after blur and update while corrected,
and choosing ACTIVE exposes all activation errors. Specific typed-value errors
take precedence over missing-required messages. No numeric conversion or rounding
was introduced; the existing lossless decimal representation remains in place.

Save is disabled for any invalid field, pending validation/save/category reads,
failed category loading or an unconfirmed category change. An explanation and
completeness sit beside the actions. Review errors provides an explicit way to
reveal all errors while Save is disabled; submitting invalid data (including with
Enter) also shows a Snackbar. Normal typing and blur do not show Snackbars or
move focus. Error summaries provide navigation to individual inputs and to the
first error. Server field errors remain attached to unchanged values, including
after category reordering and removal of another repeated row. Editing an
unrelated field no longer clears them. API errors and concurrency conflicts
remain persistent near the actions, with confirmed reload for version conflicts.

General information, category, attribute inputs and save feedback are separate
components. Status is now beside EAN and name; the redundant header Chip is gone.
Attribute labels appear once, above their controls, with a data type and a
multiple-values hint. Add/remove actions use compact rows. Desktop forms have
two attribute columns; small screens have one and retain document scrolling.
The list keeps its existing table behavior, places Add product on the right of
the header and the count beside the title area, and uses `1 product`.

Verification: all 87 frontend tests pass, retaining the original 76 and adding
11 regression cases for blur/correction, isValid-driven saving, complete error
summaries and focus, activation/deactivation, typed number errors, category
dependencies, persistent server errors, repeated rows and singular list counts.
Existing valid-submit tests now wait for resolver validation before clicking Save.
format:check, typecheck, lint, test, build and git diff --check were run.

Browser verification used a separate disposable PostgreSQL 17 container
`product-catalog-form-review-20261213` on port 55432, database `form_review`,
backend port 8082 and Vite port 5175. Only that isolated database received fixture
definitions and product writes; the developer database and generator were not
changed. The actual browser scenario pasted a 14-digit EAN, blurred it, corrected
it to `000123`, entered an invalid number, attempted activation, reviewed all
errors and the Snackbar, navigated to the numeric error, corrected it to `12.5`,
selected a dictionary value and No, reached completeness 4/4 and saved ACTIVE.
The server persisted the leading-zero EAN, and the list showed `1 product` and
the success notification. Reopening edit preserved values and read-only EAN.
At 1440x1000 and 390x844, the form had no horizontal document overflow; the small
viewport could scroll to Save. Backend contracts, backend source and generator
are unchanged. The existing Vite chunk-size warning remains.

### Final product editor UX follow-up

The products count is now plain text in a table toolbar above the grid, with
singular, plural, empty and updating states. Add product remains the right-hand
page action. The editor restores the back arrow and separates EAN and modification
date using layout spacing. Table and editor share local-time date formatting.
capitalizeFirst changes only the first character of category/attribute display
labels; product names, dictionary labels, identifiers and request values retain
their original contents.

Multi-valued dictionary attributes use one server-searchable multiple Autocomplete
with removable chips and one Create dictionary value action. Selected labels are
retained outside current search results. Creation appends the returned selection;
the independent-write warning and conflict handling remain. The full value array
still serializes to individual ProductValueInput entries. Other multi-valued
types keep stable repeated inputs, hide Remove for the sole input (which can
still be cleared), and expose Add another value.

Completeness reuses the same missing-required calculation as the fraction and
shows a full-width progress bar, percentage, missing names/reasons and links to
inputs. Draft explains that missing required values are allowed until activation;
Active warns and remains blocked. Invalid supplied values remain errors in both
statuses. No category/loaded definitions means no ready-product success claim.

Verification: 91 tests pass, retaining the previous 87 cases with updated UI
interactions. Added coverage includes capitalization/date formatting, off-page
dictionary chips, selecting/deleting/creating values with preserved selections
and the unchanged multi-value payload, and clearing the sole repeated input.
format:check, typecheck, lint, test, build and git diff --check pass. The existing
bundle-size warning remains. Browser checks used the isolated form_review database
and ports 8082/5175: a dictionary fixture was enabled for multiple values, another
value was created inline, both chips were saved and restored on reopening edit,
one chip was removed with Backspace and selected again, and completeness stayed
4/4 (100%). Developer data, backend code, schema and generator were unchanged.
These changes remain part of the uncommitted validation/UX iteration.

### Pending

- [x] Dynamic product form.
- [x] Inline dictionary value creation and search.
- [x] Category change data loss warning.
- [x] Frontend bulk operations.
- [ ] Performance verification.
- [x] Full application Docker Compose setup.
- [ ] Final documentation review.


### Frontend bulk attribute updates

The results toolbar supports two explicit selection modes. Checkbox selection
(EXPLICIT) retains string EANs, including leading zeros, across pages, page-size
changes and sorting. The grid header selects the current page. Committing new
filter criteria clears selection; transient search typing and a dictionary
attribute without a value do not change the actual selection criteria.

Select all N matching products switches to FILTERED, targeting all products
matching the committed HTTP filter, without downloading IDs or iterating pages.
Individual exclusions are unavailable; Clear selection returns to EXPLICIT.
Pagination and sorting are never part of a bulk filter. Stale rows, refetches,
invalid reference filters and list errors block selection and bulk execution.
The dialog captures the selection when opened. The displayed filtered count is
an estimate; the backend establishes the actual target set when execution starts.

The dialog loads all attribute definitions once and reuses the product editor's
typed fields, dictionary search/creation, validation rules and lossless numeric
serialization. It replaces the complete value set of one attribute, preserving
other attributes, category and status. It requires 1-1000 valid values (exactly
one for single-valued attributes); an empty set cannot clear the attribute.
Boolean false and numeric zero remain valid. Dictionary chips preserve selections
outside current bounded search results. Inline dictionary creation remains an
independent database write, even if the bulk dialog is cancelled.

The product scope, attribute and replacement values are visible before writing.
An explicit replacement confirmation is required and resets when values change.
Unfiltered FILTERED operations additionally require entire-catalog confirmation.
The backend checks applicability and every product's integrity and ACTIVE
completeness independently. Missing and inapplicable products are skipped;
validation, version conflict and write errors count as failed products.

The synchronous operation can take time. While writing, controls, dialog closing
and internal navigation are blocked; leaving the browser triggers its unload
warning. There is no server cancellation, automatic mutation retry, undo, dry-run,
or exact compatibility preview. A network/infrastructure error may leave committed
batches, so the dialog reports an unknown outcome and asks the user to refresh
and review products before starting another operation. The uncertain request
cannot be resubmitted from that dialog.

A persistent result dialog shows total, updated, skipped and failed counts, with
readable reasons and bounded example EANs clearly labelled as samples. HTTP 200
can mean partial success, zero updates or an empty target set. Snackbars supplement
the detailed result. Lists and product details are invalidated after a final
response and after an uncertain failure; final responses clear selection without
changing URL filters, sorting or pagination. Filter-affecting writes can remove
products from the current list; the existing out-of-range-page recovery remains.

Verification for this iteration: 114 frontend tests pass (all previous 91 plus
23 bulk tests). Coverage includes real Data Grid checkbox/page/sort interactions,
stale-row blocking, dictionary chips and inline creation, all four types, false,
zero, decimal precision, request modes, confirmation, pending navigation blocking,
result reasons, indexed HTTP 400 errors, unknown network outcomes, cache invalidation
and filter-affecting refresh/page recovery. format:check, typecheck, lint, test,
build and git diff --check pass. The existing Vite chunk-size warning remains.

Browser smoke tests used the separate bulk_review database in PostgreSQL 17
container product-catalog-form-review-20261213 (port 55432), backend port 8083 and
Vite port 5176. Four small fixture products were used; developer data and the
generator were untouched. Explicit selection across two pages replaced a repeated
text attribute for two products and skipped one inapplicable product, showing a
real 3/2/1/0 partial summary. GETs and reopening edit confirmed values, versions,
timestamps and preserved other attributes, category and status. A FILTERED
Colour=Red replacement with Blue updated three products and refreshed the Red
list to zero results. At 390x844 the document had no horizontal overflow; Slow 3G
emulation exposed the pending state and disabled controls. A clean full reload
and reopened editor had no console errors. Transient Vite reload errors occurred
while files were being edited and were absent after reload. Failure injection,
all-catalog confirmation and the other result reasons were covered by automated
mocked-HTTP tests, not destructive browser scenarios. No full-catalog write or
performance measurement was performed; backend code/contracts were unchanged.

### Final frontend layout and usability

This iteration supersedes the earlier viewport workspace. During iterative work
with AI, the fixed-height desktop alternative passed automated tests but manual
use showed that it compressed the product table into an inconvenient internal
scroll area. The final implementation restores document scrolling at every size.
MUI Table replaces Data Grid: the installed Community grid supports autoHeight,
but no supported document-sticky header mechanism. With at most 100 rows per page,
native table rendering is sufficient and avoids internal-selector workarounds,
duplicated headers and synchronized vertical scrollbars. Server pagination, URL
state, sorting, selection, editing links and every existing column remain.

The table has natural height, compact rows, themed headers and focusable category
path tooltips. AppBar stays sticky everywhere. At widths of at least 1200px and
heights of at least 600px, the combined filters/results toolbar and column cells
also stick below it. ResizeObserver measures AppBar and controls rather than
assuming a fixed filter height; collapse, warnings and action wrapping update
the header offset. On narrower or shorter screens only AppBar stays sticky,
preserving space for data. Horizontal scrolling is confined to the table on
narrow screens; its column headers remain aligned in the same native table.

Five filter fields share one desktop row with unequal widths. The Filters button
exposes aria-expanded and persists expansion in localStorage. Collapse keeps
inputs mounted, preserving transient search/debounce and active validation.
The active count includes search, category, status and a complete dictionary
attribute/value pair; sorting, pagination and an unfinished pair do not count.
Invalid criteria remain visible as warnings with a way to expand and correct.
Pagination adds first/last actions using MUI TablePagination and the existing URL
model. Explicit and filtered selection retain their previous semantics.

The shared BOOLEAN editor uses a switch with an explicit Not set/Yes/No label.
From unset, the switch selects Yes and Set No explicitly selects false. One click
toggles true/false; Clear value returns to unset. No default false is introduced.
The product and bulk forms retain their shared validation and lossless payloads.
Draft guidance now distinguishes allowed missing required attributes from invalid
supplied data. Resolved mapped backend errors clear their stale general message;
unmapped errors and version conflicts remain persistent.

Bulk summaries capture readable category paths, attribute/value names, status
and search using Query caches and a single selected dictionary-value lookup.
No complete dictionary is downloaded. A changed filter invalidates the open
dialog and requires reopening it; it never replaces the captured scope silently.
Unknown write outcomes now also clear selection while retaining the warning
and invalidating product caches. The empty root package-lock.json was an npm
artifact with no root package.json; frontend/package-lock.json remains authoritative.

Verification: 121 frontend tests pass, preserving the previous 114 scenarios
with updated table/switch interactions. New coverage checks first/last boundary
navigation, collapse with pending debounce and selection, storage preference,
actual filter counts, all BOOLEAN states, clearing a bulk BOOLEAN, readable
captured summaries and stale-scope blocking. The unknown-outcome regression now
also checks selection cleanup. format:check, typecheck, lint, test, build and
git diff --check pass. The existing bundle-size warning remains; no bundle
optimization was performed.

Browser verification used the isolated bulk_review PostgreSQL 17 database and
ports 8083/5176. An additional 121 small DRAFT fixtures were inserted only there;
the generator and developer database were unchanged. At 1920x1080 and 1440x900,
after scrolling the document by 1200px, AppBar remained at top 0, the results
toolbar ended at approximately 255px and column cells started at 263px. Collapsing
filters moved the column cells to approximately 187px without overlap. At
1280x720 and 390x844 only AppBar remained sticky as intended. All four viewport
measurements found zero internal vertical scroll containers and document width
equal to viewport width. Pages of 20, 50 and 100 rows rendered at natural height;
one-product and empty-result tables did not stretch. Last-page navigation showed
101-125 of 125 with Next/Last disabled. Dropdowns and the bulk dialog opened during
the browser checks. BOOLEAN was inspected in create/edit/bulk; an edit saved
false and a GET confirmed booleanValue=false in the isolated database. Console
checks found no errors. Automated tests cover injected failures and scope changes;
no large-scale write or performance claim is part of this verification.

#### Final visual follow-up

The earlier 800px sticky-height threshold unnecessarily disabled filters and
column headers on 1280x720 desktops. The threshold is now 600px (width remains
1200px); mobile and very short viewports still keep only AppBar sticky. The
filters and results toolbar have a theme spacing of 2 (16px) between them.
That spacing belongs to the measured controls container, so sticky offsets
continue to track expansion, wrapping and validation messages.

The BOOLEAN row uses flex alignment with gap rather than Stack child margins,
centering the switch, current value and Set No/Clear value action together.
The three values and validation are unchanged. Required attributes needing
attention now show a count followed by a semantic vertical list of clickable
field links, without repeating attribute names in the introductory text.

TablePagination remains in normal document flow with sticky bottom: 0, an
opaque themed background and separation from rows. It is available while
browsing a long table and stops at the table container boundary. Its normal
layout space allows the last row to scroll completely above it. At mobile
widths its controls wrap into two rows, retaining the size selector, range and
all four navigation buttons without clipping. No table architecture or document
scroll ownership changed.

Follow-up verification used the same isolated bulk_review database, adding only
an empty Visual review category with required definitions for form inspection.
No developer data, backend or generator changed. Browser checks covered expanded
and collapsed filters with 20, 50 and 100 rows at 1280x720, plus 1920x1080,
1440x900 and 390x844. At 1280x720 after scrolling, the header starts at about
279px expanded and 203px collapsed, and the 53px footer ends at viewport bottom
720px. At document end the last row ends about 1px above the footer. At 390x844
the wrapped footer is about 86px high and the last row also clears it at document
end; document width remains 390px. There are no internal vertical scroll
containers. Browser geometry confirmed equal vertical centers of the switch,
value text and action in unset/No states on desktop and mobile, and vertical
required-list items. Console checks found no errors. All 121 frontend tests,
format:check, typecheck, lint, build and git diff --check pass; the required-list
regression now checks its count, list items and navigation to a field. The
existing Vite bundle-size warning remains.
