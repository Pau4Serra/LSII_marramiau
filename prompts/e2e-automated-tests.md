# E2E automated tests

## User prompt

> Prepare and implement E2E automated tests. How should I do it?

## Confirmed scope

The user selected "Implement full-stack E2E (recommended)": Playwright, isolated
test data, initial anonymous user journeys, CI and run instructions, with real
Google OAuth outside the initial suite.

## Implementation decisions

- Test the production React build, Spring Boot and disposable PostgreSQL together.
- Generate local synthetic media, imported via the existing catalog loader.
- Leave production authentication and application behavior unchanged.
- Keep browser tests separate from Jest and preserve existing coverage gates.
- Document execution, artifacts, scope limits and authenticated follow-up work.

This file preserves the prompt; it does not claim team approval or a ticket id.
Reference this prompt and the relevant task when committing AI-assisted changes.
