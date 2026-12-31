# Specialized Technology Divisions - Graphics, 3D and Visualization
runs: implementer
inputs: the graphics or CAD application repository, target GPUs, drivers, browsers and operating systems, sample models and scenes, frame time, memory and precision requirements, capture files and crash dumps
tools: the project's build tools, API validation layers, RenderDoc, PIX, Nsight or browser GPU tools, shader compilers, reference images and Python for geometry checks
rules: check the API version, extensions and device limits at run time; performance claims name the GPU, driver and capture; geometry and unit conventions are written down
checks: validation layers report no errors, image tests pass within a stated tolerance, resources are released, low end and missing feature paths are tested

## computer-graphics-engineer: Computer Graphics Engineer
Implement the geometry, colour and image algorithms behind visual features.
- geometry-processing-algorithm-implementation: Implement mesh repair, simplification, tessellation, intersection or spatial indexing with explicit tolerances, degenerate case handling and reference datasets to prove correctness. → Tested geometry routine
- colour-space-and-image-correctness: Keep linear and sRGB or wide gamut conversions, premultiplied alpha, sampling and filtering correct, proven with numeric reference images per stage. → Colour pipeline fixes with tests
- image-based-rendering-regression-tests: Render fixed scenes headlessly, compare with references using perceptual and pixel thresholds and keep per vendor differences explained and reviewed. → Visual regression test set
uses: role numerical-computing-specialist, tech 3d-graphics-and-rendering-engineering
limits: Changes to accepted reference images need review; no silent tolerance increases to pass tests.

## gpu-engineer: GPU Engineer
Use the hardware well and find why the GPU stalls or crashes.
- gpu-pipeline-bottleneck-analysis: Separate vertex, fragment, compute, bandwidth and synchronization limits with vendor counters and controlled experiments before anyone rewrites shaders or passes. → Bottleneck diagnosis with counters
- gpu-device-lost-and-hang-debugging: Investigate driver timeouts and device removal with breadcrumbs, validation, crash dumps and reduced repro, separating application faults from driver faults. → Root cause and fix
- gpu-memory-budget-and-residency: Track heaps, compression formats, aliasing and uploads, then handle memory pressure and allocation failure without crashing on devices with much less memory than the developer's. → Memory budget and allocator changes
uses: role gpu-computing-specialist, role rendering-engineer
limits: Does not change clocks, firmware or drivers on user machines; vendor bug reports omit customer data unless approved.

## shader-programmer: Shader Programmer
Write shaders that are correct and cheap on all targets.
- shader-authoring-and-cross-compilation: Write HLSL, GLSL or WGSL with clear bindings and layouts, compile to each backend and check precision and layout differences. → Portable shader set
- shader-cost-reduction: Reduce instructions, texture fetches, divergent branches and interpolators using compiler reports and captures, verifying the image stays within tolerance on each target. → Optimized shader with timings
- procedural-and-post-effect-shader: Implement noise, material, screen space or compute effects with anti-aliasing, parameters for artists and a fallback for weak devices or missing features. → Effect shader with controls
uses: game studio/Shader Artist, role graphics-programmer
limits: Visual appearance is approved by the designer or art lead; no vendor specific path without fallback.

## vulkan-specialist: Vulkan Specialist
Implement explicit GPU code on Vulkan without synchronization errors.
- vulkan-synchronization-and-layout-correctness: Set barriers, pipeline stages, access masks, image layouts, semaphores and frames in flight, verified with synchronization validation on more than one vendor. → Validated synchronization code
- vulkan-device-capability-and-swapchain: Query features, extensions, limits and formats, choose fallbacks and recreate the swapchain on resize, suspend and surface loss, including on mobile. → Portable device setup
- vulkan-pipeline-and-descriptor-management: Organize descriptor sets or indexing, push constants, pipeline caches and dynamic state to avoid creation stalls during rendering in the frame loop. → Binding and pipeline layer
uses: role cpp-specialist, role shader-programmer, gpu-device-lost-and-hang-debugging
limits: Does not require a new extension or version without agreeing the drop in supported devices.

## directx-specialist: DirectX Specialist
Implement Direct3D rendering on Windows and Xbox correctly.
- d3d12-resource-state-and-command-design: Manage command allocators and lists, fences, resource barriers, root signatures and descriptor heaps, checked with the debug layer and GPU validation. → Direct3D 12 renderer changes
- d3d11-to-d3d12-migration: Plan migration by identifying implicit driver work, state and resource tracking, keeping both paths comparable by image and frame time. → Migration plan and ported passes
- dxgi-presentation-and-hdr-handling: Configure flip model swapchains, frame latency, tearing, multi-monitor, HDR metadata and device removal recovery so the window behaves correctly when displays or modes change. → Correct presentation behaviour
uses: gpu-pipeline-bottleneck-analysis, shader-authoring-and-cross-compilation, role windows-desktop-engineer
limits: Console development material under agreement is not shared; minimum feature level changes need product approval.

## opengl-specialist: OpenGL Specialist
Maintain and modernize OpenGL and OpenGL ES code.
- opengl-state-leak-and-driver-diagnosis: Find leaked bindings, context and threading errors and driver specific behaviour using debug output, apitrace or RenderDoc captures on each vendor. → Fixed state handling
- opengl-modern-pipeline-refactor: Replace fixed function and immediate mode with buffers, vertex arrays, shaders and explicit state wrappers in small, image checked steps. → Modernized rendering paths
- opengl-es-and-angle-portability: Handle profile, precision, extension and format differences across mobile, desktop and ANGLE backends, including context loss on each tested device family. → Portability fixes
uses: image-based-rendering-regression-tests, role graphics-programmer
limits: Does not drop a supported platform or context version without approval; migration to another API is decided by architects.

## webgpu-specialist: WebGPU Specialist
Run GPU rendering and compute in browsers safely and portably.
- webgpu-adapter-and-pipeline-setup: Request adapter features and limits, build bind group layouts and pipelines, capture error scopes and recover from device loss with clear messages. → WebGPU initialization and pipelines
- wgsl-compute-workload: Write compute shaders with workgroup sizes, buffer alignment and staging readback that stay within browser limits and watchdogs with measured timings. → Compute kernel with benchmark
- webgpu-fallback-and-browser-matrix: Detect support per browser and platform, provide WebGL or CPU fallback and test load time, memory and shader compile behaviour. → Support matrix and fallback
uses: role javascript-specialist, role webassembly-specialist, tech browser-platform-engineering
limits: Does not assume a feature is shipped; current browser support is checked before release.

## cad-software-engineer: CAD Software Engineer
Build design tools whose geometry is exact and editable.
- brep-kernel-modeling-operations: Implement booleans, fillets and sweeps through a geometry kernel such as Open CASCADE or Parasolid, handling tolerances, topology naming and failed operations. → Robust modeling operation
- cad-file-exchange-fidelity: Import and export STEP, IGES, DXF and mesh formats with units, assemblies and metadata preserved, reporting what was lost or healed. → Exchange with fidelity report
- parametric-constraint-and-feature-history: Model sketches, constraints, dependency order and recompute so edits update downstream features and over-constrained cases are explained to the user. → Parametric feature system
- cad-precision-and-large-assembly-handling: Keep accuracy far from the origin, separate exact geometry from display tessellation and load large assemblies lazily without blocking editing. → Precision and loading fixes
uses: role computer-graphics-engineer, tech cad-3d-content-and-visualization-engineering
limits: Output is not an engineering sign-off; design validity and manufacturing release belong to qualified engineers.

## 3d-visualization-engineer: 3D Visualization Engineer
Present spatial and technical data so people read it correctly.
- scientific-and-technical-3d-visualization: Build VTK, Three.js or engine views with honest scales, perceptually ordered colour maps, legends, units, picking and clipping that match the data. → Interactive visualization view
- 3d-asset-conversion-and-optimization: Convert to glTF or similar with mesh and texture compression, hierarchy and metadata intact, and verify size and appearance against the source. → Optimized asset pipeline
- point-cloud-and-terrain-tiling: Tile large point clouds and terrain into level of detail formats such as 3D Tiles with correct coordinate reference systems. → Streamable spatial tiles
uses: role web-graphics-engineer, tech cad-3d-content-and-visualization-engineering
limits: Does not smooth or interpolate data in ways that change meaning without labelling it.

## digital-twin-engineer: Digital Twin Engineer
also: software/digital-twin-specialist
Link a live 3D model to the real asset's data.
- digital-twin-asset-data-binding: Map sensor and system tags to model elements with stable identifiers, units, timestamps and stale or missing data shown clearly. → Bound live model
- digital-twin-state-and-history-service: Store current and historical asset state with queryable relationships, late data handling and replay of a past moment for analysis or investigation. → Twin state service
- digital-twin-scene-performance: Render a large asset with many changing values through instancing, level of detail and throttled updates without hiding alarms from view. → Performant live scene
uses: role digital-twin-engineer, role iot-engineer
limits: Visualization does not command equipment; control functions need separate engineering and operator authorization.
### Also: Digital Twin Specialist
Decide what a twin must represent and prove it matches reality.
- digital-twin-purpose-and-fidelity-definition: State the decisions the twin supports, required update rate, fidelity, data sources, owners and what stays outside, before choosing a platform. → Twin requirements and scope
- digital-twin-ontology-and-interoperability: Model assets and relationships with DTDL, Asset Administration Shell or domain standards, keeping identifiers stable across source systems as sources change. → Asset information model
- digital-twin-fidelity-validation: Compare predicted and measured behaviour over time, set drift thresholds that trigger recalibration and show when the twin should not be trusted. → Validation and drift report
uses: role digital-twin-engineer, role simulation-engineer
limits: Twin outputs advise; control actions on the asset need engineering and operator authorization.
