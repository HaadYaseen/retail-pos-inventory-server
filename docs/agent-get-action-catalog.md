# Agent GET Action Catalog

This document tracks the GET-only action inventory that the AI agent can select for read operations.

## Canonical Source

- Action definitions are maintained in:
  - `src/config/agent-get-action-catalog.js`
- Runtime exposure endpoint:
  - `GET /api/agent/actions`

## Catalog Shape

Each GET action includes:

- `id`: stable action id for AI output and logs
- `method`: always `GET` in this phase
- `path`: canonical endpoint path (with path params)
- `domain`: business domain grouping
- `description`: short, generic decision hint for AI
- `queryParams`: optional query parameter names
- `pathParams`: required path placeholders
- `keywords`: matching hints for deterministic fallback

## Coverage Notes

- Scope includes active mounted routes across all business domains:
  - user, product, category, branch, warehouse, inventory, transfer, expense, sales
  - customer, supplier, payment/accounting domains
  - organization, roles, backup, tax, csv-import, agent conversation APIs
- Excludes non-mounted/commented routes from canonical action coverage.

## Execution Behavior

- AI produces `payload.actionId` and optional `payload.args`.
- Backend validates `actionId` against catalog.
- Confirmation path resolves:
  - `resolvedPath` from `pathParams`
  - `query` from remaining args
  - `missingPathParams` safety list

This phase is read-only action mapping/preparation for deterministic GET execution planning.
