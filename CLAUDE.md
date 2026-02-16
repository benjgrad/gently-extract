# CLAUDE.md — Gently Document Extraction Service

## What This Is

Take-home assessment for Gently: a Schema-Driven Document Extraction Service.
Option 1 from their challenge. Ingests documents, classifies them against user-defined
schemas, extracts structured data, and makes it queryable.

**Being evaluated on:** System structure, tradeoff justification, ambiguity handling,
correctness, failure modes, production-readiness thinking. 30-min walkthrough follows.

## Tech Stack

- **Runtime:** Node.js + TypeScript + Express
- **Database:** Postgres 16 with pgvector + tsvector (via Docker)
- **AI:** OpenAI (gpt-4o-mini for classification/extraction, text-embedding-3-small for vectors)
- **Testing:** Jest (unit + integration)
- **Frontend:** React + Vite (bare-bones, not evaluated on design)

## Key Files

- `assignment.md` — Original Gently challenge prompt
- `plan.md` — Architecture document (schema, API routes, pipeline, prompts)
- `decision-log.md` — All design decisions with alternatives considered (D001+)
- `docs/plans/` — TDD implementation plans (bite-sized task lists)

## Skills Protocol

Skills are in `.claude/skills/` within this project. Invoke via `superpowers:<skill-name>`.

### Always Active
- `superpowers:using-superpowers` — Check for applicable skills before ANY action

### Implementation Workflow
1. `superpowers:writing-plans` — Convert plan.md into bite-sized TDD tasks
2. **Execution (choose per phase):**
   - `superpowers:executing-plans` — Batch execution with human review checkpoints. Use for core pipeline work.
   - `superpowers:subagent-driven-development` — Fresh subagent per task with automatic spec + code quality review. Use for mechanical/independent tasks.
3. `superpowers:test-driven-development` — RED-GREEN-REFACTOR for every feature. No exceptions.
4. `superpowers:verification-before-completion` — Run tests before ANY completion claim or commit
5. `superpowers:finishing-a-development-branch` — After all tasks: verify tests, present options

### When Needed
- `superpowers:systematic-debugging` — When tests fail or pipeline misbehaves
- `superpowers:requesting-code-review` — After major features (infrastructure, pipeline, search)
- `superpowers:receiving-code-review` — Evaluate feedback technically, push back if wrong
- `superpowers:research` — When technical questions arise during implementation

## Development Workflow

### Branch Strategy
Work on `main` with clean atomic commits. The reviewer reads commit history linearly.

### Commit Protocol
1. **Test before commit.** Run `npm test`. All tests must pass.
2. **Build before commit.** Run `npm run build`. Must compile.
3. **Verify before claiming.** Use `superpowers:verification-before-completion`. No "should pass."
4. **Atomic commits.** Each commit does one thing.
5. **Message format:**
   - `feat: <description>` — New functionality
   - `test: <description>` — Test additions
   - `fix: <description>` — Bug fixes
   - `docs: <description>` — Documentation
   - `refactor: <description>` — Code restructuring
   - `chore: <description>` — Infrastructure, config, dependencies

### Testing Strategy
- **TDD is mandatory.** No production code without a failing test first.
- **What to test:** Ingestion (hashing, dedup), chunker, classifier (mock OpenAI),
  extractor (mock OpenAI), integration (full pipeline)
- **OK to skip (note in README):** Frontend tests, OpenAI parsing edge cases,
  worker polling timing
- **Mock strategy:** `tests/helpers/mock-openai.ts` with deterministic JSON responses

## Decision Log Protocol

**File:** `decision-log.md`

**When to log:** Any non-trivial choice. If you hesitate between two options, log it.

**Format:**
```
## DXXX: [Decision title]

**Decision**: [What we chose]

**Alternatives considered**:
- [Option B]: [Why not]

**Why [chosen]**: [Reasoning]

**Tradeoff**: [What we give up]
```

**Numbering:** Continue from last entry. Current: D012. Next: D013.

## Quick Commands

```bash
docker compose up -d              # Start Postgres
npm run migrate                   # Run migrations
npm run seed                      # Seed document types
npm run dev                       # Express + worker
npm test                          # All tests
npm run build                     # TypeScript compilation
```

## What NOT to Do

- Do not add authentication (assignment says ignore it)
- Do not add PDF/OCR support (deliberate scope decision, see D009)
- Do not over-engineer the frontend (not evaluated on design)
- Do not skip the decision log for "small" choices
