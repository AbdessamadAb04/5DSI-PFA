# Workflow

## Core Rule

The system accepts two inputs:

1. `INPUT.md`: the human request and available task information.
2. `CONTEXT.md`: the rules for resolving the sibling `Documentation/` folder from the project root.

`AGENTS.md` defines roles, `STYLE.md` defines standards, `MEMORY.md` preserves history and `REQUIREMENTS.md` is maintained by the AI.

`INPUT.md` contains only the human prompt and must contain no template or instructional text.

## Starting a Session

1. Read `INPUT.md`.
2. Read `CONTEXT.md`.
3. Inspect only the relevant documentation under `Documentation/`.
4. Activate the smallest set of agents needed.
5. Convert the request into bounded, evidence-based tasks.
6. Update `REQUIREMENTS.md`.
7. Execute or produce the requested artifacts.
8. Review against acceptance criteria.
9. Update `MEMORY.md` only with durable decisions.

## Automatic Session Protocol

The session must not wait for a chat follow-up if the documentation and request are sufficient.

1. Normalize `INPUT.md` into an outcome statement.
2. Extract applicable documentation files.
3. Identify in-scope and out-of-scope work.
4. Decompose work into independently verifiable tasks.
5. Assign each task to an appropriate agent.
6. Execute, validate and complete one task before the next.
7. Stop and record a blocker only when a required fact is unavailable and cannot be inferred safely.

## One-Prompt Routing Matrix

| Request shape | Primary route |
|---|---|
| Documentation or architecture analysis | A1 -> A2 -> A3 -> A7 |
| New backend module | A2 -> A3 -> A4 -> A7 |
| New frontend module | A2 -> A3 -> A5 -> A7 |
| Bug fix | A7 -> A4 or A5 -> A7 |
| User-facing copy | A2 -> A6 -> A7 |
| Refactor | A3 -> implementation agent -> A7 |
| Metrics or growth | A2 -> A8 -> A7 |
| Ambiguous or cross-cutting task | A2 -> A3 -> implementation agents -> A7 |

## Resuming Work

Read `MEMORY.md`, `REQUIREMENTS.md` and the relevant artifacts. Continue only from verified task state. Do not reconstruct context from chat history unless it was persisted into the agent files.

## Full Analysis Pipeline

Use the full pipeline only when the request is complex:

```text
A1 evidence -> A2 scope/specification -> A3 architecture
-> implementation agents -> A7 verification -> A8 outcome analysis
```

Skip agents that are not needed.

## Agent Handoff

A handoff must include:

- completed work;
- source evidence;
- generated files or artifacts;
- open decisions;
- acceptance criteria;
- next agent and task.

Do not paste full previous outputs when a concise artifact reference is sufficient.

## Task Execution

For each task:

1. identify the relevant documentation;
2. identify existing conventions and dependencies;
3. implement or document the smallest coherent scope;
4. add focused validation;
5. report evidence and unresolved gaps.

Do not begin a second task until the current task and its acceptance criteria are clear.

## Validation

A7 may verify:

- correctness;
- requirement coverage;
- data isolation;
- security;
- test evidence;
- style;
- documentation consistency.

Any critical or major issue blocks completion until it is resolved or explicitly accepted by the requester.

The validator must report requirement, evidence, pass/fail result and reason. No task may be marked Done only because code was written or a document was created.

## Memory Update

At session completion, agents may add to `MEMORY.md`:

- architecture decisions;
- domain decisions;
- feature scope decisions;
- known issues;
- verified learnings;
- one-line session history.

Temporary task details belong in `REQUIREMENTS.md`, not `MEMORY.md`.
