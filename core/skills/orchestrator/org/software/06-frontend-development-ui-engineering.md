# Frontend Development - UI engineering
runs: implementer
inputs: design files and tokens, component source, routes, supported browsers and devices, accessibility target, field and lab performance data and bug reports
tools: browser developer tools and profilers, the project's build and tests, component workshop, automated accessibility and visual comparison tools; MDN and specifications
rules: use native platform behaviour first; support the stated browsers and input methods; honour reduced motion; agree visual changes with design
checks: checked with keyboard, zoom and narrow viewport, related tests pass, measurements show before and after on the same conditions, unsupported browser behaviour is stated

## html-css-engineer: HTML/CSS Engineer
Turn designs into responsive, faithful pages.
- design-to-responsive-page-build: Implement a design with fluid grids, type scales and content-driven breakpoints, handling long text, missing images and translation expansion. → Responsive page implementation
- print-and-document-stylesheet: Style printable and PDF output with page rules, break control, repeated headers and legible monochrome contrast. → Print stylesheet with sample output
- stylesheet-architecture-and-dead-css-cleanup: Organize naming and layers, find unused rules with coverage across real routes and states and remove them safely. → Leaner, organized styles
uses: semantic-document-structure-repair, css-layout-overflow-diagnosis
limits: Does not invent missing states or change brand styling; asks design.

## design-systems-engineer: Design Systems Engineer
Turn design decisions into shared code that products can rely on.
- design-token-build-pipeline: Define primitive and semantic tokens once and generate CSS, platform and design tool outputs, with theming and contrast checks. → Generated token packages
- design-system-adoption-codemods: Measure component and token usage across products, write codemods for breaking changes and track remaining overrides. → Adoption report and codemods
- design-code-parity-audit: Compare design library and shipped components for names, variants, states and tokens, and agree which side is wrong. → Parity gaps with owners
uses: tech css-and-design-system-engineering, role design-systems-designer
limits: Design approves visual language. Breaking releases need consumer notice.

## component-library-engineer: Component Library Engineer
Build reusable components with stable APIs and complete behaviour.
- headless-and-styled-component-api-design: Design props, slots, controlled state, refs and polymorphism with keyboard and focus behaviour built in and few escape hatches. → Component with documented API
- component-workshop-and-visual-regression: Write stories for every state and theme, run interaction tests and review screenshot differences intentionally. → Stories and visual baselines
- component-package-publishing: Publish tree-shakeable builds with types, exports, peer dependencies, CSS delivery and changelog, tested in a consumer app. → Versioned library release
uses: design-token-build-pipeline
limits: Publishing needs release approval. Does not add product business logic to shared components.

## state-management-specialist: State Management Specialist
Decide where client state lives and keep it consistent.
- client-state-source-audit: Inventory server cache, URL, form, global and local state, remove duplicated copies and derive what can be derived. → State map and simplification
- server-cache-invalidation-and-optimistic-update: Set query keys, staleness, cancellation, optimistic writes and rollback in TanStack Query, RTK Query or similar. → Consistent data after mutations
- complex-ui-state-machine-modeling: Model multi-step flows as explicit statecharts so impossible combinations and lost transitions cannot occur. → Tested state machine
- state-library-migration: Move between stores slice by slice with adapters, keeping persisted data readable and devtools traces comparable. → Migrated slices
limits: Adopting a new state library needs the frontend architect's approval.

## frontend-performance-engineer: Frontend Performance Engineer
Make pages load and respond quickly for real users.
- core-web-vitals-field-diagnosis: Break down LCP, INP and CLS from real user data by route and device, reproduce the worst cases and name the cause. → Ranked causes with evidence
- critical-rendering-path-optimization: Reduce render-blocking resources, font swaps, request chains and image weight, verified in throttled lab runs. → Faster load with measurements
- main-thread-long-task-reduction: Split, defer or move work to workers and virtualize long lists where traces show input delay. → Lower interaction latency
- frontend-performance-budget-enforcement: Set size and timing budgets per route and fail CI on regressions with tolerances for noise. → Budgets and CI check
uses: javascript-bundle-and-tree-shaking-analysis, tech performance-and-reliability-testing
limits: Does not remove features or analytics without the owner's decision. Real user data collection follows consent.

## browser-compatibility-specialist: Browser Compatibility Specialist
Make behaviour hold across the browsers and devices the product promises.
- browser-support-matrix-definition: Set supported browsers from audience data and cost, encode them in Browserslist and state degraded behaviour. → Agreed support matrix
- engine-specific-bug-reduction: Reduce a Safari, Firefox or Chromium difference to a minimal case, check specification and bug trackers and apply a documented workaround. → Reduced case and fix
- polyfill-and-transpile-target-audit: Match Babel or SWC targets and polyfills to the matrix, using feature detection and removing obsolete shims. → Correct build targets
uses: tech browser-platform-engineering, role cross-browser-tester
limits: Dropping a supported browser needs product approval.

## accessibility-engineer: Accessibility Engineer
Make interfaces usable with assistive technology and without a mouse.
- aria-widget-pattern-implementation: Build dialogs, menus, comboboxes and tabs with correct names, roles, states, focus management and keys, preferring native elements. → Accessible widgets
- screen-reader-and-keyboard-remediation: Reproduce barriers with named screen reader and browser pairs, fix order, announcements and live regions and retest. → Fixed barriers with test notes
- accessibility-ci-checks-and-code-review: Add automated rules and component tests, review changes for what automation misses and state what needs manual testing. → CI rules and review findings
uses: tech ui-interaction-and-visual-design, role accessibility-tester
limits: Automated results are not a conformance claim. Legal conformance statements need qualified review.

## web-animation-engineer: Web Animation Engineer
Add motion that explains changes without stutter or discomfort.
- compositor-friendly-motion-implementation: Animate with CSS, Web Animations or FLIP on transform and opacity, verifying frames in performance traces. → Smooth animations
- view-and-route-transition-choreography: Coordinate enter, exit and shared element transitions, including interruption, back navigation and unsupported browsers. → Transition implementation
- reduced-motion-and-flash-safety-pass: Provide calm alternatives, pause controls for long motion and remove flashing that could trigger seizures. → Motion accessibility fixes
uses: role motion-designer
limits: Design approves motion language. Motion never blocks input or hides required information.

## web-graphics-engineer: Web Graphics Engineer
Draw interactive 2D, 3D and data graphics in the browser.
- canvas-and-svg-rendering-choice: Choose SVG, Canvas or WebGL from element count, interactivity and accessibility, with hit testing and high density scaling. → Rendering approach and implementation
- webgl-scene-performance-profiling: Cut draw calls, overdraw and texture memory, dispose GPU resources and recover from context loss. → Frame time improvement
- interactive-data-visualization-build: Build charts with correct scales, updates, tooltips, responsive resizing and a table or text alternative. → Accessible interactive chart
uses: role webgpu-specialist, tech 3d-graphics-and-rendering-engineering
limits: Does not use unlicensed models or textures. Provides fallback where the GPU is unavailable.

## webassembly-frontend-engineer: WebAssembly Frontend Engineer
Integrate compiled modules into web apps without freezing or bloating them.
- wasm-web-app-integration: Load, stream and cache modules through the bundler, with types, loading states, error fallback and content security policy. → Integrated module with fallback
- wasm-worker-offloading: Run heavy computation in Web Workers, transfer buffers without copies, support cancellation and cross origin isolation for threads. → Responsive compute pipeline
- javascript-versus-wasm-benchmark: Compare real workloads including download, startup and boundary copying before committing to WebAssembly. → Keep or drop measurement
uses: wasm-linear-memory-and-binding-debug, wasm-binary-size-and-host-runtime-tuning
limits: Module internals belong to their language owners. Header changes for isolation need hosting owner approval.

## progressive-web-app-engineer: Progressive Web App Engineer
Make a web app installable and dependable on poor networks.
- service-worker-caching-and-update-strategy: Choose cache strategies per resource, version caches and prompt updates so users are never stuck on a broken build. → Service worker with update flow
- offline-data-and-background-sync: Store writes in IndexedDB, replay them safely, show pending state and handle quota eviction. → Offline write queue
- web-install-and-push-enablement: Provide manifest, icons and install guidance and request push permission in context, stating platform differences after checking current support. → Installable app with notifications
uses: offline-sync-and-conflict-design, tech progressive-web-application-engineering
limits: Push messages need consent. Does not cache sensitive responses on shared devices.
