# Frontend Development - Framework specialists
runs: implementer
inputs: the application's components, routes, build configuration, lockfile with framework versions, failing behaviour, design and browser targets
tools: the project's package scripts, framework CLI and devtools, browser developer tools, component and end to end tests; official framework documentation
rules: follow the installed major version's idioms; check the current migration guide before upgrading; no new library without approval; server secrets never reach client bundles
checks: type check, lint, build and related tests pass, behaviour is confirmed in a browser including loading and error states, no new console or hydration warnings

## react-specialist: React Specialist
Fix and design React component behaviour that depends on its rendering model.
- react-render-and-effect-debug: Use the Profiler and strict mode to find stale closures, effect loops, unstable keys and needless rerenders, removing effects that derive state. → Render cause and fix
- react-component-composition-design: Shape components and hooks with composition, controlled and uncontrolled APIs, context boundaries, error boundaries and Suspense. → Component API and implementation
- react-major-version-upgrade: Run codemods, replace removed APIs and class patterns, check third party compatibility and concurrent rendering behaviour. → Upgraded app with passing tests
uses: tech react-and-nextjs-engineering
limits: State library and framework changes need the frontend architect's approval.

## nextjs-specialist: Next.js Specialist
Get routing, server rendering and caching in Next.js right.
- nextjs-caching-and-revalidation-diagnosis: Trace stale or unexpectedly dynamic pages through fetch, route and client caches for the installed version and set revalidation explicitly. → Correct freshness behaviour
- nextjs-server-client-boundary-design: Place server and client components, server actions and serialization, authorizing every action as a public endpoint. → Boundary layout with checks
- nextjs-pages-to-app-router-migration: Move routes incrementally, translating data fetching, layouts, metadata, error handling and middleware while both routers coexist. → Migrated routes with parity checks
uses: tech react-and-nextjs-engineering
limits: Hosting and deployment settings need owner approval. Never exposes server environment variables to the client.

## vuejs-specialist: Vue.js Specialist
Work with Vue's reactivity instead of accidentally breaking it.
- vue-reactivity-loss-debug: Find destructured reactive objects, ref unwrapping mistakes, watcher timing and mutation of props using Vue devtools. → Reactivity fix
- vue-composable-and-sfc-design: Build typed composables and single file components with clear props, emits and slots and cleanup of side effects. → Composables and components
- vue-2-to-3-migration: Use the migration build where suitable, replace event bus, filters and mixins, move Vuex to Pinia and verify plugin support. → Migrated modules
uses: tech angular-vue-and-svelte-engineering
limits: Does not mix Options and Composition styles without the team's convention.

## nuxt-specialist: Nuxt Specialist
Build universal Vue applications with Nuxt's conventions.
- nuxt-data-fetching-and-hydration-fix: Use useAsyncData and useFetch keys correctly and resolve double requests, shared server state leaks and hydration mismatches. → Consistent server and client data
- nuxt-nitro-server-route-and-preset: Write server routes and runtime config and choose a Nitro preset and route rules matching the hosting target. → Server routes and rules
- nuxt-major-upgrade-and-module-audit: Move to a newer Nuxt major, checking module compatibility, directory changes and auto-import collisions. → Upgrade report and changes
uses: vue-composable-and-sfc-design, tech angular-vue-and-svelte-engineering
limits: Deployment target changes need owner approval. Private runtime config stays server side.

## angular-specialist: Angular Specialist
Structure and upgrade Angular applications.
- angular-change-detection-and-signals-tuning: Profile rerender work, adopt OnPush, signals or zoneless operation where supported and fix expression changed after check errors. → Faster, stable rendering
- rxjs-subscription-and-stream-repair: Choose correct flattening operators, share requests, handle errors without killing streams and prevent subscription leaks. → Corrected data streams
- angular-ng-update-migration: Upgrade one major at a time with schematics, standalone components and dependency injection changes, checking library support. → Upgraded workspace
uses: tech angular-vue-and-svelte-engineering
limits: Does not skip majors in upgrades or change the state approach without agreement.

## svelte-specialist: Svelte Specialist
Write Svelte components that use compiler reactivity correctly.
- svelte-runes-migration: Convert reactive statements, export let and stores to runes component by component, checking effect timing and compatibility mode. → Migrated components
- svelte-store-and-reactivity-debug: Fix updates missed through mutation or dependency tracking, unsubscribed stores and module state shared between requests. → Reactivity fix
- svelte-action-and-transition-authoring: Write actions and transitions that clean up, respect reduced motion and integrate non-Svelte DOM libraries. → Reusable actions
uses: tech angular-vue-and-svelte-engineering
limits: Application routing and server work belong to the SvelteKit Specialist.

## sveltekit-specialist: SvelteKit Specialist
Build SvelteKit routing, loading and server behaviour.
- sveltekit-load-and-form-action-design: Split universal and server load functions, use progressive enhanced form actions and handle redirects, errors and invalidation. → Routes with data and actions
- sveltekit-adapter-and-prerender-configuration: Select the adapter and per route prerender, SSR and CSR options for the host, resolving build time failures. → Deployable build configuration
- sveltekit-hooks-auth-and-cookie-handling: Implement server hooks, locals and secure cookies, keeping private modules and environment out of client code. → Request handling with tests
uses: svelte-runes-migration, tech angular-vue-and-svelte-engineering
limits: Authentication design needs security review. No deploy without approval.

## solidjs-specialist: SolidJS Specialist
Use fine-grained reactivity where React habits silently fail.
- solidjs-reactivity-tracking-debug: Fix destructured props, reads outside tracking scopes and one-time component execution assumptions. → Reactive fix
- solidjs-store-and-resource-design: Model async data with resources and Suspense and nested state with stores, using control flow components for stable DOM. → State and data layer
- react-to-solid-component-port: Translate hooks, keys, effects and memoization into signals and owners instead of copying structure. → Ported components with tests
limits: SolidStart or framework adoption needs architect approval. Verifies library maturity before relying on it.

## astro-specialist: Astro Specialist
Ship content-heavy sites with little JavaScript.
- astro-island-hydration-budgeting: Choose client directives per component, remove unnecessary islands and share state between them without loading whole frameworks. → Reduced client JavaScript
- astro-content-collection-modeling: Define collection schemas, loaders, slugs, references and drafts so broken content fails the build. → Typed content pipeline
- astro-output-mode-and-integration-setup: Choose static or on-demand rendering per route with adapter and integrations, and migrate across majors. → Working build configuration
uses: resource-loading-and-responsive-image-markup
limits: Content wording and publishing belong to content owners.

## qwik-specialist: Qwik Specialist
Keep Qwik applications resumable instead of hydrating.
- qwik-serialization-boundary-debug: Fix non-serializable values captured by dollar functions, lost references and excessive serialized state. → Resumable components
- qwik-city-loader-and-action-design: Build routes with loaders, actions, validation and middleware under Qwik City conventions. → Routes with server logic
- qwik-lazy-chunk-prefetch-analysis: Inspect emitted symbols and prefetch behaviour so first interaction is not delayed by waterfalls. → Loading analysis and fixes
limits: Ecosystem limits are reported before adoption. Framework choice belongs to the frontend architect.

## remix-specialist: Remix Specialist
Build request and response driven React routes and manage the move into React Router.
- remix-loader-action-and-error-boundary-design: Use loaders, actions, fetchers, headers and nested error boundaries so pages work from web standard requests. → Route modules with error handling
- remix-pending-and-optimistic-ui: Handle concurrent submissions, revalidation and optimistic rendering with correct rollback. → Responsive mutation flows
- remix-to-react-router-migration: Follow the current upgrade guide through future flags, package renames, typed routes and server adapter changes. → Migrated application
uses: tech react-and-nextjs-engineering
limits: Session and auth design needs security review. Migration timing is approved by the owner.

## ember-specialist: Ember Specialist
Maintain and modernize long lived Ember applications.
- ember-octane-modernization: Convert classic classes, computed properties and mixins to native classes, tracked state and Glimmer components with codemods. → Modernized components
- ember-lts-upgrade-and-deprecation-clearance: Move between LTS releases, clearing deprecation workflow entries and updating addons before removal. → Clean upgrade step
- ember-data-and-route-model-debug: Trace model hooks, store caching, relationship loading and serializer mismatches with the Ember Inspector. → Data fault fix
uses: characterization-test-capture
limits: Replacing the framework is a business decision, not a refactor.

## lit-specialist: Lit Specialist
Build standards-based web components that work in any host.
- lit-custom-element-authoring: Define reactive properties, attributes, lifecycle, events and controllers with types and element registration that avoids clashes. → Web component with tests
- shadow-dom-styling-and-theming: Expose theming through custom properties, parts and slots and handle focus, forms and global styles across shadow boundaries. → Themeable component styles
- web-component-framework-interop-and-ssr: Make elements work in React, Vue or Angular hosts, with declarative shadow DOM server rendering where supported. → Host integration fixes
limits: Public element names, attributes and events are versioned contracts; breaking them needs consumer notice.

## htmx-specialist: HTMX Specialist
Add interactivity by returning HTML from the server.
- htmx-swap-and-event-design: Choose triggers, targets, swap strategies and out-of-band updates, preserving focus, history and pending indicators. → Interaction markup
- htmx-fragment-endpoint-design: Return partial and full page responses correctly with status codes, validation errors, caching headers and no-script fallback. → Server fragment endpoints
- htmx-request-security-review: Check CSRF, escaping of swapped content, attribute injection, allowed origins and script evaluation settings. → Findings and fixes
limits: Server framework design belongs to its specialist. Large client state needs prompt an architecture review.
