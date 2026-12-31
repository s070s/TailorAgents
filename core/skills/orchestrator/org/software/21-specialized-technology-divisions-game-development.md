# Specialized Technology Divisions - Game Development
runs: implementer
inputs: the game or engine repository, engine version and target platforms, design documents, frame time and memory budgets, profiler captures, crash reports and build logs
tools: the engine editor and command line, debuggers, CPU and GPU profilers, version control with large file support, the project's build scripts; new paid engines, assets or plugins need approval
rules: check the installed engine version before using an API; asset and scene files are changed through the editor or supported tools; performance claims come from a capture on target hardware
checks: the project builds for each target, changed systems have a test or a reproducible scene, frame time and memory stay inside budget, third party licences are recorded

## game-engine-architect: Game Engine Architect
Decide the engine structure that all game code and tools depend on.
- game-engine-subsystem-architecture: Define core loop, memory, job system, entity model, resource handles and platform layer, with dependency directions and the cost of each choice for tools. → Engine architecture decision record
- game-engine-build-or-adopt-decision: Compare Unity, Unreal, Godot and custom technology on platforms, team skills, source access, licence terms, tool maturity and exit cost, with a vertical slice. → Engine recommendation with prototype
- game-asset-pipeline-and-streaming-design: Design import, cooking, versioned binary formats, dependency tracking and asynchronous streaming so load times and memory stay predictable on the weakest target. → Asset pipeline specification
- game-scene-lifecycle: Treat restarting a run in place as a boundary even without a scene load; resolve references at point of use and never change scene synchronously from a callback of the scene being left → lifecycle rules
uses: role technical-director, role game-performance-optimization, tech c-and-cpp-systems-engineering
limits: Recommends; engine adoption, licence terms and major engine upgrades are approved by studio or company leadership.

## godot-specialist: Godot Specialist
Build and fix Godot projects using the engine's own idioms.
- godot-scene-and-signal-architecture: Structure scenes, nodes, resources, autoloads and signals so features are reusable and freed nodes, hidden coupling and broken paths are avoided. → Scene structure and refactor
- godot-gdextension-and-csharp-boundary: Decide when GDScript, C# or GDExtension fits, implement the binding and check export support for each platform before committing to it. → Native or managed extension
- godot-export-and-version-upgrade: Configure export presets and templates, headless builds and signing, and migrate between engine versions by checking renamed APIs, import settings and saved resources. → Working exports and upgrade notes
uses: role gdscript-specialist, tech godot-game-engineering
limits: Does not upgrade the engine without a branch and approval; signing credentials stay with the release owner.

## unity-specialist: Unity Specialist
Build Unity applications that stay fast and maintainable.
- unity-project-architecture-and-assemblies: Organize assembly definitions, ScriptableObject data, prefabs, scene loading and dependency wiring so compile times and hidden scene references stay under control. → Project structure and refactor
- unity-gc-and-frame-profiling-fix: Use the Profiler and Frame Debugger on device to remove per frame allocations, draw call waste and main thread stalls, then compare captures. → Measured performance fix
- unity-addressables-content-delivery: Set up Addressables groups, remote catalogs, reference release and versioned content updates so memory is freed and old players can still load. → Content delivery configuration
- unity-package-and-editor-upgrade: Upgrade editor versions and packages one step at a time, checking serialization changes, render pipeline effects and platform builds before merging. → Upgrade with verification notes
uses: role gameplay-programmer, tech unity-game-engineering, tech csharp-and-dotnet-engineering
limits: Never hand-edits serialized assets blindly; purchases, licence tier and editor upgrades need approval.

## unreal-engine-specialist: Unreal Engine Specialist
Build Unreal projects with a sound split between C++ and Blueprint.
- unreal-cpp-blueprint-boundary-design: Place logic in C++, Blueprint and data assets using UObject lifetime, UPROPERTY references and module rules so designers can tune without breaking code. → Module and class design
- unreal-gameplay-framework-and-replication: Use GameMode, PlayerState, components and Gameplay Ability System where justified, with server authority, relevancy and replicated properties tested with latency. → Networked gameplay implementation
- unreal-insights-performance-capture: Capture with Unreal Insights and GPU tools on target hardware and address game thread, draw, Nanite, Lumen, shader compile and streaming costs. → Performance findings and fixes
- unreal-cook-and-package-pipeline: Configure cooking, chunking, derived data cache and automated packaging, and resolve missing references and redirectors that fail only in packaged builds. → Packaged builds that start
uses: role build-and-deployment-programmer, tech unreal-engine-engineering, role cpp-specialist
limits: Engine source changes and upgrades need technical director approval; licence terms are checked by legal.

## graphics-programmer: Graphics Programmer
Deliver the game's look inside the frame budget on every target.
- game-render-feature-implementation: Add a lighting, material or post effect in the engine's render pipeline with quality levels, platform fallbacks and before and after captures. → Render feature with quality tiers
- game-gpu-frame-capture-analysis: Inspect frames with RenderDoc, PIX or vendor tools for overdraw, bandwidth, pass order and state changes, and rank fixes by milliseconds saved. → Frame cost breakdown
- shader-permutation-and-compile-stutter-control: Limit shader variants, strip unused ones and precompile or warm pipeline states so first use does not hitch on target hardware. → Variant and warmup changes
uses: role rendering-engineer, role shader-artist, role shader-programmer
limits: Visual changes are approved by the art director; minimum hardware changes need product approval.
