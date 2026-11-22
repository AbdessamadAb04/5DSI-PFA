# Context

The only project context allowed for an agent is the `Documentation/` folder in the project root, alongside this `.agents/` directory.

```text
<project-root>/
├── .agents/
└── Documentation/
```

Resolve `<project-root>` as the directory containing `.agents/`; do not infer it from a project name, repository name or parent folder. Before acting, agents must inspect the relevant files under `<project-root>/Documentation/` and rely on those facts. They must not introduce project information from another folder unless `INPUT.md` explicitly provides it.

Source code remains available for implementation and verification, but it is not a substitute for project requirements. Derive intent and scope from `Documentation/`, then inspect code only to implement that verified scope.

## Context Rules

1. Use `<project-root>/Documentation/` as the source of project truth.
2. Do not infer requirements from filenames, previous chats or unrelated repository paths.
3. If the documentation is missing, contradictory or insufficient, report the gap before making assumptions.
4. Agent-generated specifications and decisions must be stored in `<project-root>/.agents/specs/`, `<project-root>/.agents/research/`, `<project-root>/.agents/reviews/` or `MEMORY.md`.

## Documentation Loading Protocol

Load documentation in this order:

1. project overview;
2. architecture and functional requirements;
3. modules or components relevant to `INPUT.md`;
4. database, API and technology documents if relevant;
5. implementation, testing and project-management documents.

Do not load unrelated documentation. Build a concise evidence map with file, fact, applicability and status.
