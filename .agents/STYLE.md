# Engineering and Writing Standards

These standards are project-independent. Project-specific conventions from `Documentation/` override generic guidance.

## General Engineering Rules

1. Prefer clarity over cleverness.
2. Give each function or component one responsibility.
3. Fail explicitly and never hide errors.
4. Use named constants instead of unexplained literals.
5. Validate external and untrusted inputs.
6. Preserve existing behavior unless the request changes it.
7. Make the smallest complete change that satisfies the task.
8. Add tests only for behavior that is introduced or fixed.

## Implementation Rules

- use the repository's existing language, framework and naming conventions;
- keep HTTP/API, business logic and persistence layers separate;
- never expose raw internal exceptions;
- never commit credentials or secrets;
- use existing dependencies before introducing new ones;
- update directly related documentation;
- verify changes with the smallest relevant test or build command.

## TypeScript and React

- use PascalCase for components and types;
- use camelCase for variables and hooks;
- use the repository's existing state-management and styling solutions;
- handle loading, empty, error and success states;
- preserve accessibility and keyboard navigation;
- keep props typed and components focused.

## Python

- use snake_case for modules and functions;
- use PascalCase for classes;
- use type hints for public interfaces;
- keep framework routes separate from business logic;
- use the repository's existing ORM and validation stack.

## Java

- use PascalCase for classes and camelCase for members;
- keep controllers as transport adapters;
- place business logic in services;
- use DTOs at API boundaries;
- use the repository's exception and validation conventions.

## Dart and Flutter

- use PascalCase for classes;
- use camelCase for variables and functions;
- use snake_case for file names;
- keep widgets focused and explicit;
- use the repository's existing state-management solution.

## API and Data

- separate request, response and persistence types;
- use consistent status and error formats already established by the project;
- enforce authorization and workspace or tenant boundaries;
- use transactions for operations that must succeed or fail atomically;
- never fabricate data, metrics or model outputs.

## Documentation

- write in the language required by `INPUT.md`;
- derive product facts from `Documentation/`;
- use absolute or repository-relative links consistently;
- update diagrams and references when architecture changes;
- distinguish confirmed facts, assumptions and unresolved questions.
