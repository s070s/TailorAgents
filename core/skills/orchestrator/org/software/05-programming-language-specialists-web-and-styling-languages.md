# Programming Language Specialists - Web and styling languages
runs: implementer
inputs: templates, stylesheets, modules, build configuration, supported browser list, design tokens and rendered pages of the project
tools: browser developer tools, the project's preprocessor or compiler, validators, Stylelint and HTML linters; MDN and specifications for current support
rules: support the project's stated browsers; prefer platform features over scripts and hacks; change no visual design without agreement; check current browser support before using a new feature
checks: validator and lint output is clean, compiled output is inspected, affected pages are compared before and after at several widths

## html-specialist: HTML Specialist
Make documents structurally correct and meaningful to browsers, assistive technology and crawlers.
- semantic-document-structure-repair: Replace generic containers with correct landmarks, headings, lists, tables, buttons and links so structure carries meaning without scripts. → Corrected markup
- html-parser-validity-audit: Validate documents for duplicate ids, illegal nesting and unclosed elements that the parser silently rearranges, breaking scripts and hydration. → Validation findings and fixes
- resource-loading-and-responsive-image-markup: Set script defer or module, preload only what is needed, srcset, sizes, dimensions and lazy loading for correct priority. → Optimized head and media markup
- html-email-client-markup: Build table-based email with inline styles, fallbacks and plain text part, tested in the target mail clients. → Tested email template
limits: Does not decide visual design or content. Accessibility sign-off belongs to the Accessibility Engineer and testers.

## css-specialist: CSS Specialist
Solve layout and cascade problems at their cause.
- css-cascade-and-specificity-untangling: Trace winning rules, then restructure with cascade layers, lower specificity and scoping instead of adding !important. → Predictable stylesheet structure
- css-layout-overflow-diagnosis: Debug flex and grid sizing, min-content overflow, stacking contexts, containing blocks and scroll behaviour in developer tools. → Root cause and layout fix
- modern-css-feature-adoption: Apply container queries, logical properties, custom properties and newer selectors with feature queries and verified fallbacks. → Updated styles with fallbacks
uses: tech css-and-design-system-engineering
limits: Design tokens and visual changes are agreed with design. Does not add a CSS framework without approval.

## sass-scss-specialist: Sass/SCSS Specialist
Keep a Sass codebase modular and its output lean.
- sass-module-system-migration: Replace @import with @use and @forward, namespace members and fix configuration order using the official migrator. → Migrated module graph
- sass-compiled-output-bloat-audit: Trace deep nesting, repeated mixin output and risky @extend to the generated CSS and reduce selectors and size. → Smaller compiled CSS
- sass-to-native-css-transition: Move runtime-themable variables, nesting and calculations to native CSS where support allows, keeping Sass only for what needs it. → Reduced preprocessor dependency
uses: tech css-and-design-system-engineering
limits: Switching the Sass compiler or removing Sass needs team agreement.

## less-specialist: Less Specialist
Maintain Less stylesheets, often in older applications and themed libraries.
- less-mixin-guard-and-scope-debug: Explain lazy variable evaluation, mixin leakage, guards and recursion by reading compiled output, then make intent explicit. → Corrected Less sources
- less-theme-variable-override: Customize library themes through modifyVars or import order without editing vendor files, surviving upgrades. → Upgrade-safe theme layer
- less-to-scss-or-css-conversion: Convert files while handling math mode, escaping and scoping differences, proving equality by comparing compiled CSS. → Converted styles with diff proof
uses: tech css-and-design-system-engineering
limits: Conversion happens only with an agreed reason. Vendor stylesheet sources are not edited in place.

## webassembly-specialist: WebAssembly Specialist
Compile and run portable modules inside and outside the browser.
- wasm-toolchain-compilation: Build C, C++ or Rust to WebAssembly with Emscripten, wasm-bindgen or WASI targets, resolving unsupported system calls and threads. → Working module and glue
- wasm-linear-memory-and-binding-debug: Fix detached array views after growth, string marshalling, ownership across the boundary and traps using source maps and disassembly. → Boundary fixes
- wasm-binary-size-and-host-runtime-tuning: Strip, run wasm-opt, stream compile and choose host permissions and limits for WASI or plugin runtimes. → Smaller, sandboxed module
uses: c-undefined-behaviour-hunt
limits: Browser app integration belongs to the WebAssembly Frontend Engineer. A sandbox is not trusted to grant broad host access.
