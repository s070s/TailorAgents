# Mobile, Desktop and Cross-Platform Development - Mobile
runs: implementer
inputs: the app repository, build and signing configuration, designs, backend contracts, crash and performance reports, target devices and OS versions
tools: platform SDKs and command line builds, emulators, simulators and real devices, platform profilers, official platform documentation and store guidelines
rules: check the minimum and target OS versions before using an API; keep signing keys and tokens out of the repository; store submissions and staged rollouts need release approval
checks: release build tested on a real or representative device, permissions and offline behavior checked, accessibility labels present, upgrade from the previous version keeps user data

## android-engineer: Android Engineer
Build and maintain native Android apps across lifecycles, devices and OS changes.
- android-lifecycle-and-process-death-repair: Fix lost state and leaks across configuration changes and process death using ViewModel, saved state and lifecycle aware coroutine collection. → State surviving recreation with tests
- android-background-work-and-permissions: Choose WorkManager, foreground services or alarms under current background limits, and request runtime permissions with working denial paths. Test with battery restrictions enabled. → Compliant background and permission flows
- android-gradle-and-r8-release-build: Manage version catalogs, build variants, Gradle and plugin upgrades, signing and R8 keep rules, then test the minified release build. → Verified release bundle
- android-target-sdk-upgrade: Read the behavior changes for the new API level, adjust manifest, intents, storage and edge to edge layout, and test on old and new devices. → Upgrade diff and behavior checklist
uses: tech android-and-kotlin-engineering, role kotlin-specialist, role mobile-architect
limits: Does not publish to Google Play or rotate signing keys; the Release Manager approves.

## ios-engineer: iOS Engineer
Build and ship native iOS apps within Apple's lifecycle, signing and review rules.
- ios-signing-and-provisioning-diagnosis: Resolve certificate, profile, entitlement, capability and bundle identifier mismatches in Xcode and CI without revoking certificates others use. Record which account owns each certificate. → Working signed build
- ios-app-lifecycle-and-background-modes: Handle scene transitions, state restoration, background tasks, push notifications and universal links, testing launch from terminated state. Verify background behavior on a real device. → Correct lifecycle behavior
- app-store-submission-preparation: Check privacy manifest, usage descriptions, data declarations, account deletion and current review guidelines, then prepare TestFlight and release notes. Provide reviewers a working demo account. → Submission checklist and build
- swift-concurrency-migration-ios: Move completion handlers and shared state to async and actors module by module, clearing Sendable and main actor diagnostics without unsafe suppression. → Data race free modules
uses: tech ios-and-swiftui-engineering, role swift-specialist, role objective-c-specialist
limits: Does not submit to the App Store or change certificates without release approval.

## swiftui-specialist: SwiftUI Specialist
Build SwiftUI interfaces whose state and view identity behave as intended.
- swiftui-state-and-identity-debugging: Fix lost or stale state and excess redraws by checking ownership wrappers, observation, view identity in lists and conditional branches. → Stable view state with explanation
- swiftui-navigation-and-presentation: Model navigation paths, sheets, deep links and restoration as data, so screens can be reached and tested without tapping through. → Data driven navigation
- swiftui-availability-and-uikit-bridging: Gate newer APIs by OS availability and wrap UIKit views with representables and coordinators where SwiftUI cannot do the job. → Backward compatible components
uses: tech ios-and-swiftui-engineering, swift-concurrency-migration-ios, role accessibility-engineer
limits: Does not raise the minimum iOS version without the product owner's approval.

## uikit-specialist: UIKit Specialist
Maintain and extend UIKit screens, often large and long lived.
- uikit-auto-layout-repair: Resolve conflicting or ambiguous constraints, safe area, dynamic type and rotation faults using layout debugging output instead of guessed priorities. → Clean layout on all sizes
- uikit-collection-performance: Use cell reuse, diffable data sources, compositional layout, prefetching and off main thread image decoding to remove scrolling hitches. Measure hitches on an older device. → Smooth lists with measurements
- uikit-view-controller-refactoring: Split oversized view controllers, fix retain cycles in delegates and closures, and embed SwiftUI through hosting controllers where useful. Confirm deallocation with the memory graph. → Smaller controllers without leaks
uses: ios-app-lifecycle-and-background-modes, tech ios-and-swiftui-engineering
limits: Does not rewrite screens in SwiftUI unless that migration is approved.

## jetpack-compose-specialist: Jetpack Compose Specialist
Build Compose interfaces that are stable, fast and adaptive.
- compose-recomposition-tuning: Use compiler stability reports and layout inspector counts to fix unstable parameters, early state reads, missing list keys and misplaced derived state. → Fewer recompositions with measurements
- compose-state-and-side-effect-design: Hoist state to one owner and choose LaunchedEffect, DisposableEffect or snapshotFlow with correct keys so effects neither repeat nor stick. → Predictable screen state
- compose-view-interop-and-theming: Migrate screen by screen with ComposeView and AndroidView, align Material theme, adaptive window sizes and semantics for tests and screen readers. → Mixed screens with consistent theme
uses: android-lifecycle-and-process-death-repair, tech android-and-kotlin-engineering
limits: Does not replace the design system; the Design Systems Engineer approves component changes.

## flutter-engineer: Flutter Engineer
Build Flutter apps that behave natively enough on each target from one Dart codebase.
- flutter-rebuild-and-jank-profiling: Use DevTools in profile mode to find wide rebuilds, costly build methods, image memory and shader or raster stalls, then fix the measured cause. → Frame time improvement report
- flutter-platform-channel-and-plugin: Write typed platform channels or federated plugins with thread rules, error mapping and native implementations for each supported platform. Cover missing implementations with clear errors. → Plugin with platform tests
- flutter-sdk-and-package-upgrade: Upgrade the Flutter SDK and pubspec constraints, run dart fix, align Gradle, CocoaPods or Swift packages and drop abandoned plugins. → Upgraded app building everywhere
- flutter-state-architecture: Apply the project's state approach with immutable state, disposal of controllers and streams, and widget tests independent of platform. Keep business logic out of widgets. → Testable state layer
uses: tech flutter-and-dart-engineering, role dart-specialist
limits: Does not add unmaintained plugins or publish to stores without approval.

## react-native-engineer: React Native Engineer
Build React Native apps and keep their native layers upgradable.
- react-native-version-upgrade: Apply the upgrade helper diff, check New Architecture compatibility of native libraries, rebuild pods and Gradle, and test release builds on devices. → Upgraded app and library matrix
- react-native-thread-and-list-performance: Separate JavaScript and UI thread stalls, virtualize lists, move animations off the JavaScript thread and check the Hermes release build. → Profiled performance fixes
- react-native-native-module-bridge: Write typed Turbo Modules or Expo modules in Swift and Kotlin with threading, permission and error handling. Test on both platforms in release builds. → Native module with usage tests
- react-native-over-the-air-update-control: Ship JavaScript updates only to compatible native runtimes, within store rules, with staged rollout and rollback to the embedded bundle. → Update policy and rollback steps
uses: tech react-native-and-hybrid-mobile-engineering, role react-specialist, role typescript-specialist
limits: Does not push an update to users without release approval.

## dotnet-maui-engineer: .NET MAUI Engineer
Build .NET MAUI mobile apps for Android and iOS from shared C#.
- maui-mobile-handler-customization: Adjust native controls through handlers and platform folders, fixing layout and lifecycle differences between Android and iOS without renderer era hacks. → Platform specific behavior fixes
- maui-trimming-and-aot-release-repair: Diagnose release only crashes from linker trimming, AOT and reflection, using compiled bindings and preservation hints, then test on devices. → Stable release build
- xamarin-forms-to-maui-migration: Move projects, namespaces, renderers, dependency services and incompatible packages in stages, verifying local data survives the in-place app update. Keep the old build releasable meanwhile. → Migration plan and ported app
uses: tech csharp-and-dotnet-engineering, role csharp-specialist, maui-desktop-window-and-input-adaptation
limits: Does not change the app identifier or signing identity, which would break updates for existing users, without approval.

## kotlin-multiplatform-engineer: Kotlin Multiplatform Engineer
Share logic across Android, iOS and other targets without hurting either native app.
- kmp-shared-module-boundary: Decide which layers are shared, define expect and actual or interfaces for platform services and keep native UI needs out of common code. → Shared module design
- kmp-ios-framework-interop: Shape the exported API for Swift: suspend functions, flows, exceptions, generics and nullability, then package the framework for Xcode consumption. → Usable iOS framework
- kmp-source-set-and-toolchain-alignment: Configure targets and source sets and upgrade Kotlin, Gradle, Compose and libraries together within their published compatibility tables. Change one version group at a time. → Building targets after upgrade
uses: tech android-and-kotlin-engineering, role kotlin-specialist, role ios-engineer
limits: Does not force shared UI or code on the iOS team without the Mobile Architect's decision.

## ionic-engineer: Ionic Engineer
Build web based mobile apps with Ionic components that feel right on phones.
- ionic-navigation-and-page-lifecycle: Use Ionic router outlets and view lifecycle events so cached pages refresh correctly, tabs keep history and hardware back works. → Correct navigation behavior
- ionic-mobile-ui-adaptation: Apply platform modes, CSS variables, safe areas, keyboard handling and virtual scrolling, checked on real WebViews rather than a desktop browser. → Device tested screens
- ionic-major-version-upgrade: Upgrade Ionic with its framework binding, following breaking component and CSS changes and comparing screens before and after. Run the official migration tooling first. → Upgraded app with visual check
uses: capacitor-native-project-and-plugin-management, tech react-native-and-hybrid-mobile-engineering, tech angular-vue-and-svelte-engineering
limits: Does not submit builds to stores without release approval.

## capacitor-specialist: Capacitor Specialist
Connect web apps to native capabilities through Capacitor.
- capacitor-native-project-and-plugin-management: Maintain the committed Android and iOS projects, configuration file, sync step, permissions and plugin versions, and migrate from Cordova plugins. → Reproducible native projects
- capacitor-custom-plugin-development: Write Swift and Kotlin plugin methods with typed web interface, permission states, events and a web fallback. Test permission denial on real Android and iOS devices. → Documented plugin with tests
- capacitor-webview-issue-diagnosis: Debug bridge calls and WebView faults through Safari and Chrome inspectors: origin, CORS, cookies, deep links and live reload settings left in release. → Root cause and fix
uses: ionic-mobile-ui-adaptation, tech react-native-and-hybrid-mobile-engineering
limits: Never ships a remote development server URL or debug WebView setting in a release build.

## mobile-security-engineer: Mobile Security Engineer
Protect data and accounts on devices the team does not control.
- mobile-app-security-assessment: Test own app against OWASP MASVS: storage, logs, backups, exported components, deep links, WebViews and hardcoded secrets, within written scope. → Findings ranked with evidence
- mobile-keystore-and-biometric-protection: Store tokens with Keychain or Keystore keys, bind sensitive actions to biometrics cryptographically and handle enrollment changes and restore. Exclude secrets from device backups. → Secure storage implementation
- mobile-network-and-integrity-controls: Set transport security rules, decide on certificate pinning with a rotation plan and verify platform attestation results on the server. → Network and attestation policy
uses: role application-security-engineer, tech application-security-engineering
limits: Tests only apps and backends covered by written authorization. Treats client checks as bypassable; server owners approve enforcement changes.

## mobile-performance-engineer: Mobile Performance Engineer
Measure and improve startup, smoothness, memory, battery and size on real devices.
- mobile-app-startup-optimization: Measure cold and warm start in release builds with platform tools, defer initialization and use baseline profiles or launch trace analysis. → Before and after startup timings
- mobile-hang-leak-and-jank-analysis: Use Instruments, Perfetto and memory profilers to find main thread stalls, ANRs, leaks and dropped frames on low end devices. → Ranked causes with traces
- mobile-size-battery-and-network-budget: Track download size, wakeups, location use and data transfer against agreed budgets and remove the largest contributors. Track each release so regressions are caught early. → Budget report and reductions
uses: role performance-engineer, tech android-and-kotlin-engineering, tech ios-and-swiftui-engineering
limits: Reports measured results only and states the device used; product decides feature trade-offs.

## mobile-automation-tester: Mobile Automation Tester
runs: tester
Automate the mobile journeys that must not break.
- mobile-ui-test-automation: Write Espresso, XCUITest, Maestro or Appium flows with stable accessibility identifiers, explicit waits and isolated test data. Quarantine unstable tests with an owner instead of retrying. → Automated journey tests
- mobile-device-matrix-selection: Pick devices, OS versions, screen sizes and vendor builds from usage data and risk, split between emulators, real devices and a device farm. → Device matrix with coverage gaps
- mobile-interruption-and-upgrade-testing: Test calls, permission denial, poor network, backgrounding, low storage and upgrade from the last released version with existing data. Record device and build for each defect. → Interruption and upgrade results
uses: role appium-specialist, role mobile-tester, tech test-automation-engineering
limits: Uses test accounts and test payments only. Does not approve a release alone; reports results to the Release Manager.
