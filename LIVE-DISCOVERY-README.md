# Pink in Tech — Live Web Discovery (backend addition)

## What this adds
- A separate `searchLiveOpportunities` Custom UI resolver.
- A separate `search-live-opportunities` Rovo action.
- Exa and Tavily adapters using the already-installed `@forge/api` package.
- URL validation, result normalization, deduplication, bounded input, provider error isolation.
- Every result is labelled `DISCOVERED_UNVERIFIED` and retains its original URL.
- No writes to the approved catalogue, source registry, or opportunity storage.
- Existing `search-opportunities` catalogue action and dashboard are unchanged.

## Required Forge backend egress
`manifest.yml` now allows only:
- `https://api.exa.ai`
- `https://api.tavily.com`

## Credentials
Do not put keys in source files, `.env` files committed to Git, frontend code, or ZIP archives.
After rotating any keys previously included in an uploaded archive, configure only the provider(s) you intend to use as encrypted Forge variables in the development environment:
- `EXA_API_KEY`
- `TAVILY_API_KEY`

Use the Forge CLI encrypted-variable workflow for your installed CLI version. Variable changes require deployment to become available to the running app. Do not deploy until the manifest and code have been reviewed and the user explicitly approves deployment.

## Search behavior
- Provider defaults to `both`; callers may select `exa` or `tavily`.
- Each provider is limited to 10 results per request; merged results are capped at 15.
- Each request has a 12-second timeout.
- A provider failure does not discard successful results from the other provider.
- No cache is implemented in this first increment; each invocation performs a fresh provider search.
- Search snippets are retained only as short excerpts. Full page contents are not fetched or republished.
- Users must verify eligibility, deadlines, and application status on the original source.

## Test
The pure normalization and validation tests can be run from the repository root with Node's ESM default mode:
`node --experimental-default-type=module --test test-live-discovery-core.mjs`

Run the existing project tests with the project's established loader/test command as well.
