# Clean Code reviewer requirements and source evidence

Research date: 2026-12-10.

This note supports the [Uncle Bob reviewer agent](../../.github/agents/unclude-bob-reviewer-agent.agent.md).
The agent identifier follows the requested spelling, `unclude-bob-reviewer-agent`.
Its requirements use original summaries and review questions, not copied book text or a simulation of Robert C. Martin.

The goal is comprehensive topic coverage, including code, modules, components, architecture, and development discipline.
This is not a claim to reproduce every rule in every Martin publication.
The source limits below remain part of the requirements.

## Evidence and attribution

Three evidence categories distinguish source claims from application:

- **Supported** identifies a position found in inspected first-party text.
- **Adapted** identifies our concrete review question or repository-specific application.
- **Topic only** identifies a book topic visible in official publisher material without accessible supporting chapter text.

Use the consumer repository's applicable standards for clear names, explicit failures, meaningful boundaries, focused tests, and small verified changes.
Those requirements do not need an unverified attribution to Martin.
An adapted requirement must stand on a concrete code consequence, not the authority of a book title.

The official [publisher sample][book] establishes topic coverage.
The research inspected its contents and Chapter 1 material on maintenance costs and incremental cleanup.
It did not inspect the later chapter bodies.
The book's case studies inform the coverage map as refinement exercises, not code to reproduce.

## Code-level coverage requirements

The profile contains the operational questions.
This table states what each area must cover and how a concern becomes actionable.

| Area | Required investigation | Concrete consequence and smallest useful correction | Evidence |
| --- | --- | --- | --- |
| Meaningful names | Intent, domain vocabulary, units, distinctions, misleading abbreviations, and names that hide side effects. | A caller confuses milliseconds with seconds. Rename the value and align its contract. | Adapted from repository standards. Detailed book rules remain topic only. |
| Functions | One coherent operation, abstraction levels, argument groups, flag-selected responsibilities, side effects, and command-query separation. | A query also persists state. Separate the mutation or make the operation's contract explicit. | [Extraction][extraction] supports focused decomposition. Specific argument and command-query prescriptions remain topic only. |
| Comments | Intent, constraints, necessary rationale, stale explanations, disabled code, and comments that compensate for unclear code. | A comment describes an obsolete condition. Correct the implementation or remove the misleading explanation. | [Necessary Comments][comments] supports rare rationale comments. It does not support deleting every comment. |
| Formatting | Team consistency, readable ordering, related code kept together, and mechanical formatting handled by tools. | Distant declarations hide a dependency needed to understand an operation. Group the related code without style churn. | [Coding Standards][formatting], partially inspected, supports common team style. |
| Objects and data structures | Encapsulation, invariant ownership, plain transfer values, representation leaks, and the kinds of change a representation supports. | A caller mutates fields that an object promises to validate. Restore one owner of that invariant. | [Active Record vs Objects][objects], partially inspected, explains the different change costs of objects and data structures. |
| Least knowledge | Callers that navigate foreign internals or take over another object's responsibility. | A representation change breaks distant callers. Move the operation to its owner or pass the needed value explicitly. | Adapted. The book's Law of Demeter discussion remains topic only. Do not count dots as violations. |
| Errors | Failure context, exception boundaries, valid absence, truthful outcomes, cleanup, and partially completed operations. | A failed operation returns an empty success result. Preserve the failure distinction at the appropriate boundary. | Adapted from repository standards. Exact book rules about exceptions and null remain topic only. |
| Third-party boundaries | Ownership of external contracts, value conversion, learning tests, and tests of the application's own behavior. | Provider-specific fields spread into unrelated rules. Translate at the boundary that owns that provider. | [Clean Architecture][architecture] supports boundary direction. Learning-test prescriptions remain topic only. |
| Classes and modules | Cohesion, reasons to change, actor ownership, and decisions hidden from callers. | A reporting change alters payroll policy in the same class. Separate the unrelated change reasons. | [SRP][srp] supports business-function ownership, not size quotas. |
| Systems | Startup versus runtime policy, dependency construction, framework isolation, transactions, authorization, and other cross-cutting behavior. | A rule silently constructs a network client, preventing a controlled test. Move construction to an explicit boundary. | [Dependency Injection Inversion][construction], partially inspected, supports isolating construction. Other systems details are adapted. |
| Simple and emergent design | Required behavior, clear intent, duplicated knowledge, unnecessary elements, and small behavior-preserving refinement steps. | Removing a wrapper reduces indirection without weakening a contract. Verify behavior, then remove the wrapper. | [TDD Harms Architecture][tdd] supports deliberate architecture and ongoing design. Detailed simple-design rules remain topic only. |
| Tests | Behavior, isolation, useful failure signals, repeatability, feedback speed, failure paths, and resilience to implementation changes. | Renaming a private method breaks interaction-based tests without changing behavior. Assert the public result instead. | [First-Class Tests][tests] and [Test Contra-variance][test-structure], inspected in part, support reducing test coupling. |
| TDD and refinement | A focused failing test, the smallest useful implementation, and behavior-preserving cleanup when the task requests a fix. | A speculative fix lacks a reproduction. Establish the failed behavior before changing the implementation. | Adapted from repository standards and [TDD Harms Architecture][tdd]. Do not infer development order from the final diff. |
| Concurrency | Shared state, atomic sequences, scheduling assumptions, locks, bounded work, resource ownership, cancellation, and shutdown. | A unit of work moves between threads but its context stays thread-local. Make context ownership explicit. | [Thread Local][thread-local], partially inspected, supports this narrow example. Broader concurrency checks are adapted. |
| Smells and environments | Misleading comments, dead code, unused configuration, hidden ordering, repeated decisions, and fragile tests or setup. | One policy change requires editing several copied decision chains. Consolidate the policy at the smallest useful boundary. | [if-else-switch][switches] supports the repeated-decision concern. The full book smell catalog remains topic only. |
| Successive refinement and case studies | Local improvements with preserved behavior, checked after meaningful steps. | A replacement project expands risk beyond the changed behavior. Prefer a small verified correction. | The [publisher sample][book] supports incremental cleanup. The case-study implementations were not inspected or reproduced. |

F.I.R.S.T. appears in the publisher contents.
The profile uses speed, independence, repeatability, decisive assertions, and timely tests as practical review questions.
The research did not verify the book's complete explanation or its exact test-count prescriptions.
Do not demand one assertion per test or a test class for every production class.

## SOLID requirements

The reviewer must distinguish these principles rather than use SOLID as a general approval label.

| Principle | Source-backed meaning | Required evidence before a finding | Minimal correction direction |
| --- | --- | --- | --- |
| Single responsibility | A module has one reason to change, associated with a business function or actor. [SRP][srp]. | Identify unrelated change reasons and the behavior one change can disturb. | Move the misplaced responsibility to its appropriate owner. |
| Open-closed | Protect selected policy from probable kinds of change. Complete closure is not possible. [OCP article][ocp] and [original paper][ocp-paper]. | Name the actual variation and the repeated edits it causes. | Introduce a seam at that variation, not speculative extension hooks everywhere. |
| Liskov substitution | A subtype preserves the behavior its clients expect from the base contract. [LSP paper][lsp]. | Demonstrate a caller whose valid input, expected result, error contract, or invariant breaks under substitution. | Correct the contract or replace the invalid inheritance relationship. |
| Interface segregation | Clients should not inherit change costs from unrelated operations in a broad interface. [ISP paper][isp]. | Show an unused dependency that causes coupling, rebuilds, edits, or unnecessary test setup. | Let that client depend on the useful subset. |
| Dependency inversion | High-level policy depends on suitable abstractions rather than concrete low-level details. Details implement those abstractions. [DIP paper][dip]. | Identify the policy, detail, source dependency, and concrete change or testing cost. | Invert the relevant dependency or move detail outward. A container is not required. |

Concrete type inspection is not, by itself, an LSP defect.
Parsing, serialization, and closed sets of alternatives can require explicit type handling.
A finding needs the demonstrated substitution failure.

Dependency inversion is not synonymous with dependency injection.
Passing a concrete object as an argument can still leave policy coupled to a low-level implementation contract.
Conversely, an unnecessary interface can add work without protecting any meaningful policy.

## Component cohesion and coupling requirements

The original [Granularity][granularity] and [Stability][stability] papers address package design, particularly larger systems.
Applying their ideas to a consumer repository is an adaptation.
An internal module does not automatically need an independent release process.

| Principle | Meaning | Required review question |
| --- | --- | --- |
| Reuse-release equivalence, REP | A reusable component needs a coherent release unit that consumers can track. | Can actual independent consumers identify and use a supported version, or is independent reuse only imagined? |
| Common closure, CCP | Group elements that change for the same reasons. | Does one real requirement change force avoidable edits across component boundaries? |
| Common reuse, CRP | Group elements that consumers need together. | Does using one feature force consumers to depend on unrelated features and their changes? |
| Acyclic dependencies, ADP | Component dependencies should not form cycles. | What exact cycle exists, and how does it affect builds, tests, releases, or change isolation? |
| Stable dependencies, SDP | Dependencies should point toward components that are harder to change. | Does a widely depended-on policy component now depend on a detail with incompatible change pressures? |
| Stable abstractions, SAP | Stable components need appropriate abstractions when they must remain extensible. | Which concrete dependency prevents a stable policy from supporting an actual required variation? |

CCP and CRP can pull boundaries in different directions.
Explain whether change locality or reuse matters more for the actual consumers.
Do not present all component principles as independent scores to maximize.

The stability paper discusses incoming coupling, outgoing coupling, and instability.
Its instability expression is `outgoing / (incoming + outgoing)`.
The expression is undefined when both counts are zero.
Treat these measures as investigation aids, not pass thresholds or evidence that old code is stable.
Use actual dependency and change costs before proposing a package split or another abstraction.

## Clean Architecture requirements

The [Clean Architecture article][architecture] supports these claims:

- Source dependencies point toward higher-level policy.
- Inner policy does not need outer framework or database representations.
- Business rules should be testable independently of UI, persistence, and server details.
- Runtime control can cross a boundary through an abstraction without reversing the source dependency direction.
- The four circles are schematic, not a required count of layers.

For each relevant boundary, identify the policy, adapter, outer detail, and values that cross it.
Check actual imports and contracts rather than trusting directory names.
Locate external translation where ownership is clear.
Check whether a storage, transport, or framework representation has become a business-rule dependency.

A framework import is an investigation lead, not proof that a test requires a running server or database.
Show the runtime behavior or concrete coupling before reporting that consequence.
Do not demand ports, presenters, repositories, or use-case classes when a simpler boundary meets the current need.

## Tests and development discipline

Martin's [TDD architecture article][tdd] treats tests as designed, maintained parts of the system.
It describes fragile tests caused by structural coupling and rejects the idea that TDD supplies all high-level architecture.
The inspected parts of [First-Class Tests][tests] and [Test Contra-variance][test-structure] also argue against excessive implementation coupling.

Require a specific example before reporting test fragility.
Name a behavior-preserving production change that the test would incorrectly reject.
Do not ban mocks or demand one testing style regardless of dependency cost.
Report a missing test only when the uncovered behavior and its consequence are clear.

The [publisher sample][book] supports leaving touched code cleaner through incremental work.
Martin's [Too Clean?][tradeoffs] article permits temporary local compromises that remain controlled and receive cleanup.
Neither position justifies a whole-repository rewrite during a scoped review.
Do not attach invented productivity measurements to these arguments.

## Finding and execution requirements

Every significant finding needs a location, observed code path, concrete consequence, and smallest useful correction.
Name the principle as an explanation, not a substitute for evidence.
Separate introduced regressions, relevant pre-existing problems, and uncertain concerns.
Severity follows demonstrated impact.
Confidence follows the evidence available for that particular finding.
Neither follows automatically from the principle category.

The profile deliberately omits `tools`, `model`, and `disable-model-invocation`.
According to [GitHub configuration documentation][configuration], omitted tools enable available tools and an omitted model inherits the default.
Omitting `disable-model-invocation` leaves automatic cloud selection enabled by default.
The host's permissions and tool availability still determine what an invocation can execute.
There is no profile-specific read-only restriction.

The agent can inspect source, run focused checks, and implement fixes when the task requests them.
A review request still asks for findings, not an unsolicited rewrite.
It does not start a reviewer swarm or impersonate Martin.

The [CLI invocation documentation][invocation] supports `/agent` selection and the `--agent` option.
For example:

```sh
copilot --agent=unclude-bob-reviewer-agent --prompt "Review the supplied diff using the Clean Code requirements."
```

Supply the diff and exact revisions, or explicit target files.
Desktop loading, effective runtime tool exposure, and live review behavior remain unverified.

## Source limits

The research inspected primary-source passages, not every complete publication.
The Object Mentor papers were read through extracted text around the definitions and relevant examples.
The SRP article was read through its business-function example.
The first portions of the two test articles were inspected.
The archive articles on extraction, formatting, objects, construction, and thread-local state were inspected in part.
Reader comments were not treated as Martin's statements.

The older archive and package papers contain C++ and Java examples.
They express design arguments, not controlled measurements or Python-specific prescriptions.
Detailed naming rules, error and null rules, learning tests, least knowledge, simple-design rules, and much of concurrency remain unverified as book-specific claims.
The profile still covers these topics through explicit review questions grounded in code consequences and repository standards.
This separates broad practical coverage from an unsupported claim of complete access to Martin's work.

[book]: https://ptgmedia.pearsoncmg.com/images/9780132350884/samplepages/9780132350884.pdf
[architecture]: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
[srp]: https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html
[ocp]: https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html
[ocp-paper]: http://www.objectmentor.com/resources/articles/ocp.pdf
[lsp]: http://www.objectmentor.com/resources/articles/lsp.pdf
[isp]: http://www.objectmentor.com/resources/articles/isp.pdf
[dip]: http://www.objectmentor.com/resources/articles/dip.pdf
[granularity]: http://www.objectmentor.com/resources/articles/granularity.pdf
[stability]: http://www.objectmentor.com/resources/articles/stability.pdf
[extraction]: https://sites.google.com/site/unclebobconsultingllc/uncle-bob-consulting-llc/articles/one-thing-extract-till-you-drop
[comments]: https://blog.cleancoder.com/uncle-bob/2017/02/23/NecessaryComments.html
[formatting]: https://sites.google.com/site/unclebobconsultingllc/coding-standards
[objects]: https://sites.google.com/site/unclebobconsultingllc/active-record-vs-objects
[switches]: https://blog.cleancoder.com/uncle-bob/2021/03/06/ifElseSwitch.html
[construction]: https://sites.google.com/site/unclebobconsultingllc/uncle-bob-consulting-llc/articles/dependency-injection-inversion
[thread-local]: https://sites.google.com/site/unclebobconsultingllc/thread-local-a-convenient-abomination
[tdd]: https://blog.cleancoder.com/uncle-bob/2017/03/03/TDD-Harms-Architecture.html
[tests]: https://blog.cleancoder.com/uncle-bob/2017/05/05/TestDefinitions.html
[test-structure]: https://blog.cleancoder.com/uncle-bob/2017/10/03/TestContravariance.html
[tradeoffs]: https://blog.cleancoder.com/uncle-bob/2018/08/13/TooClean.html
[configuration]: https://docs.github.com/en/copilot/reference/custom-agents-configuration
[invocation]: https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/invoke-custom-agents
