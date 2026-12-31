# Web, Mobile, Desktop, and User Interface Engineering

## Steps for every technology here
- User Journey Mapping: map the end-to-end user journey across {focus}, identifying entry points, decision points, failure states, and completion criteria. Deliverable: user flows and journey diagrams. Acceptance: task completion and clear navigation.
- Semantic UI Structure: choose platform-native or semantic interface elements that communicate structure, purpose, and interaction to assistive technology. Deliverable: semantic screen or component structure. Acceptance: meaningful structure without unnecessary custom controls.
- Component Architecture: separate reusable controls, feature components, page composition, state boundaries, and platform-specific adapters. Deliverable: a documented component hierarchy. Acceptance: cohesion, reuse, and manageable dependencies.
- Responsive Layout Engineering: implement layouts that adapt to viewport sizes, orientation, input method, text scaling, and platform constraints. Deliverable: responsive layout rules. Acceptance: usable interfaces across supported display conditions.
- State Management: define ownership, scope, persistence, derived state, loading state, and synchronization for interface data. Deliverable: a predictable state model. Acceptance: absence of contradictory or stale UI state.
- Navigation and Routing: design routes, deep links, navigation history, guarded destinations, and restoration after interruption. Deliverable: a navigation map and route implementation. Acceptance: consistent navigation and recoverable user context.
- Form and Input Engineering: build forms with accessible labels, validation timing, error recovery, formatting, and safe data submission. Deliverable: validated forms and input components. Acceptance: clear error feedback and reliable data capture.
- Client Data Fetching and Caching: implement request lifecycle, retries, cancellation, caching, invalidation, and synchronization with server state. Deliverable: data-access hooks or services. Acceptance: freshness, resilience, and controlled network usage.
- Accessibility Implementation: apply keyboard or switch access, screen-reader semantics, focus handling, contrast, motion preferences, and scalable text. Deliverable: accessible components and audit evidence. Acceptance: conformance with the selected accessibility standard.
- Internationalization and Localization: externalize text, support locale-aware formatting, manage plural rules, and accommodate bidirectional layouts. Deliverable: localized resource structures and locale tests. Acceptance: correct language and regional presentation.
- Design Token Architecture: define tokens for color, spacing, typography, elevation, motion, and themes with traceable naming and usage. Deliverable: versioned design tokens. Acceptance: consistent visual decisions across products.
- Reusable Component Library: build, document, version, and validate shared components with clear variants, states, and usage rules. Deliverable: a documented component library. Acceptance: stable APIs and consistent interaction behavior.
- Interaction and Motion Design: implement transitions, feedback, gestures, and animation that clarify state changes without obstructing tasks. Deliverable: motion specifications and working interactions. Acceptance: purposeful motion and respect for reduced-motion settings.
- Rendering Strategy Selection: choose client, server, static, native, or hybrid rendering patterns based on data, latency, SEO, and platform needs. Deliverable: a rendering decision record. Acceptance: correct data exposure and acceptable first-render behavior.
- Cross-Platform Compatibility: test behavior across supported browsers, operating systems, devices, screen sizes, and runtime versions. Deliverable: a compatibility matrix and fixes. Acceptance: consistent supported behavior.
- Interface Performance Optimization: measure startup, navigation, rendering, memory, bundle size, and interaction latency before optimizing bottlenecks. Deliverable: performance budgets and measured improvements. Acceptance: responsive interaction under representative conditions.
- Client-Side Security: protect browser or device storage, validate untrusted content, manage session tokens, and reduce exposure of secrets. Deliverable: a client security checklist and implementation. Acceptance: no secrets in clients and safe handling of untrusted data.
- Offline and Intermittent Connectivity: define offline states, queued actions, synchronization conflict handling, cache expiry, and recovery behavior. Deliverable: offline workflows and sync rules. Acceptance: data integrity during network interruption.
- Touch and Device Adaptation: adapt targets, gestures, hardware features, keyboard input, safe areas, and device-specific capabilities. Deliverable: device-adaptive interactions. Acceptance: operability with supported input methods.
- Visual Regression Testing: capture deterministic UI states and compare visual output across builds, locales, themes, and viewport settings. Deliverable: visual test baselines and defect reports. Acceptance: controlled differences without masking regressions.
- Component Unit Testing: test rendering, state transitions, event handling, validation, and accessible names at component boundaries. Deliverable: focused component tests. Acceptance: stable assertions tied to user-visible behavior.
- End-to-End UI Testing: automate representative user journeys through routing, form submission, authentication, and error recovery. Deliverable: repeatable end-to-end tests. Acceptance: reliable coverage of critical journeys.
- Search and Share Metadata: configure titles, descriptions, canonical URLs, structured metadata, previews, and platform-specific discovery information. Deliverable: validated metadata configuration. Acceptance: accurate previews and indexable public content where applicable.
- Product Analytics Instrumentation: define and implement interface events, consent-aware tracking, funnel properties, and naming conventions. Deliverable: an event taxonomy and instrumentation. Acceptance: accurate and privacy-conscious measurement.
- UI Error and Empty-State Design: design recoverable error, loading, empty, permission-denied, and unavailable states with clear next actions. Deliverable: a complete interface state inventory. Acceptance: users understand system status and recovery options.
- Frontend Build Tooling: configure bundling, compilation, code splitting, asset handling, environment replacement, and reproducible builds. Deliverable: a maintainable frontend build setup. Acceptance: reproducibility and controlled output size.
- UI Dependency Governance: review framework plugins, component packages, native modules, licenses, versions, and security advisories. Deliverable: an approved UI dependency inventory. Acceptance: supportability and supply-chain quality.
- Design and Component Documentation: document component purpose, variants, accessibility behavior, examples, limitations, and contribution rules. Deliverable: maintained design-system documentation. Acceptance: documentation that matches shipped components.
- Client Release and Store Delivery: prepare web releases or app-store submissions, signing, versioning, rollout, rollback, and release notes. Deliverable: a validated release package. Acceptance: installability and controlled rollout.
- UI Maintenance and Platform Migration: upgrade frameworks and platform APIs, remove deprecated patterns, and preserve behavior across supported clients. Deliverable: a migration plan and verified changes. Acceptance: controlled change and retained user journeys.

## android-and-kotlin-engineering: Android and Kotlin Engineering
scope: Kotlin, Jetpack Compose, Android SDK, app lifecycle, permissions, storage, and Play distribution
evidence: Android screens, application modules, tests, and manifest configuration
keep: lifecycle correctness, permission discipline, and device compatibility

## angular-vue-and-svelte-engineering: Angular, Vue, and Svelte Engineering
scope: component frameworks, templates, reactive state, routing, application lifecycle, and framework tooling
evidence: framework components, views, stores, routes, and tests
keep: predictable reactivity and maintainable component boundaries

## browser-platform-engineering: Browser Platform Engineering
scope: HTML, DOM, browser APIs, JavaScript execution, storage, networking, and cross-browser behavior
evidence: standards-based browser features and compatibility tests
keep: standards compliance and resilient browser behavior

## css-and-design-system-engineering: CSS and Design System Engineering
scope: CSS architecture, responsive layout, design tokens, theming, typography, and reusable UI primitives
evidence: stylesheets, tokens, component rules, and visual guidelines
keep: consistency, responsive behavior, and manageable styling

## desktop-ui-engineering: Desktop UI Engineering
scope: WPF, WinUI, Windows Forms, Avalonia, Qt, Electron, Tauri, JavaFX, and desktop window systems
evidence: desktop views, installers, platform integrations, and UI tests
keep: responsive interaction, native integration, and safe updates

## flutter-and-dart-engineering: Flutter and Dart Engineering
scope: Flutter widgets, Dart language features, rendering, navigation, platform channels, and packaging
evidence: cross-platform widgets, application state, tests, and platform builds
keep: consistent behavior across supported platforms

## progressive-web-application-engineering: Progressive Web Application Engineering
scope: service workers, web app manifests, caching, offline behavior, installation, and push capabilities
evidence: PWA configuration and offline-capable user journeys
keep: safe cache behavior and graceful network recovery

## react-native-and-hybrid-mobile-engineering: React Native and Hybrid Mobile Engineering
scope: React Native, native modules, bridge or rendering architecture, mobile navigation, and hybrid packaging
evidence: mobile components, native integrations, tests, and release configuration
keep: native platform integration and consistent user experience

## react-and-nextjs-engineering: React and Next.js Engineering
scope: React components, hooks, server and client rendering, Next.js routing, data loading, and deployment modes
evidence: components, routes, application state, tests, and rendering configuration
keep: accessible behavior, rendering correctness, and web performance

## ios-and-swiftui-engineering: iOS and SwiftUI Engineering
scope: Swift, SwiftUI, UIKit, Apple platform APIs, app lifecycle, entitlements, and App Store requirements
evidence: iOS screens, app services, tests, and signing configuration
keep: platform conventions, privacy, and device compatibility
