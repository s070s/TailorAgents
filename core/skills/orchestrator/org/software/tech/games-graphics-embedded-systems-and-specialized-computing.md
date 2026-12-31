# Games, Graphics, Embedded Systems, and Specialized Computing

## Steps for every technology here
- Domain Requirements and Constraints: translate the target system's real-time, physical, visual, distributed, or numerical requirements into explicit constraints. Deliverable: a domain requirements and constraints specification. Acceptance: measurable limits and testable assumptions.
- Engine and Runtime Architecture: select engine subsystems, runtime boundaries, update loops, plugin strategy, and platform abstractions. Deliverable: an engine or runtime architecture map. Acceptance: clear ownership and controlled coupling.
- Project and Toolchain Setup: configure engine versions, compilers, SDKs, asset tools, build targets, and reproducible developer environments. Deliverable: a versioned project and toolchain setup. Acceptance: repeatable builds across team machines.
- Scene, Entity, and Component Modeling: structure scenes, entities, components, nodes, actors, or simulation objects around lifecycle and responsibility. Deliverable: a reusable object and scene model. Acceptance: clear lifecycle and low coupling.
- Gameplay, Simulation, or Control Logic: implement domain behavior, state transitions, input handling, simulation steps, and control rules. Deliverable: tested behavior systems. Acceptance: correct state transitions and predictable operation.
- Rendering and Visualization Pipeline: design rendering stages, materials, geometry processing, visibility, lighting, and output quality for the target platform. Deliverable: a rendering or visualization pipeline. Acceptance: visual accuracy and target performance.
- Shader and GPU Programming: develop and validate shaders or compute kernels with appropriate precision, resource access, and platform fallbacks. Deliverable: versioned shader or GPU code. Acceptance: correct output and bounded GPU cost.
- Physics and Numerical Simulation: configure physical models, integration steps, collision behavior, numerical stability, and validation cases. Deliverable: simulation rules and validation scenarios. Acceptance: stable behavior within documented tolerances.
- Audio and Signal Processing: integrate audio playback, spatialization, signal processing, timing, mixing, or device-specific audio paths. Deliverable: audio systems and signal-processing configuration. Acceptance: synchronized output and bounded latency.
- Input, Sensors, and Device Interaction: map user input, sensor readings, controllers, peripherals, and device states into normalized application events. Deliverable: device input abstractions. Acceptance: consistent behavior and safe input bounds.
- Asset and Content Pipeline: define asset naming, import settings, formats, metadata, validation, conversion, and build-time processing. Deliverable: an automated asset pipeline. Acceptance: reproducible imports and valid content.
- Animation and Motion Systems: build animation state machines, rigs, timelines, procedural movement, interpolation, and transitions. Deliverable: animation graphs and motion assets. Acceptance: coherent transitions and runtime efficiency.
- Native and Hardware Integration: connect platform APIs, drivers, peripheral interfaces, native libraries, and hardware-specific capabilities. Deliverable: tested hardware or native adapters. Acceptance: safe access and explicit platform dependencies.
- Embedded Resource Budgeting: measure and budget memory, CPU time, flash, storage, power, bandwidth, and stack usage. Deliverable: a resource budget and measurements. Acceptance: operation within hardware limits.
- Device Communication and Protocols: implement transport, framing, serialization, retry, discovery, security, and versioning for device communication. Deliverable: protocol adapters and interoperability tests. Acceptance: robust communication under loss or interruption.
- Blockchain State and Transaction Design: model contract state, transaction lifecycle, event emission, access control, and upgrade constraints. Deliverable: contract state and transaction specifications. Acceptance: explicit invariants and safe state transitions.
- Smart Contract Testing and Verification: test authorization, arithmetic, state changes, reentrancy assumptions, failure paths, and invariants in controlled environments. Deliverable: contract test suites and review evidence. Acceptance: reproducible tests and minimized attack surface.
- Distributed Consensus and Network Assumptions: document trust assumptions, finality, fault tolerance, synchronization, and network partitions for distributed systems. Deliverable: a distributed-systems assumptions record. Acceptance: explicit guarantees and known limitations.
- Parallelism and Compute Scheduling: partition workloads, coordinate workers, manage synchronization, and optimize data movement across compute resources. Deliverable: parallel execution plans and benchmark results. Acceptance: scaling efficiency and deterministic correctness where required.
- Numerical Accuracy and Reproducibility: choose numerical methods, precision, stable algorithms, seeds, and reference datasets for scientific workloads. Deliverable: numerical validation cases. Acceptance: accuracy within stated tolerance and repeatable results.
- AR/VR Interaction and Comfort: design spatial input, locomotion, object manipulation, feedback, and user comfort constraints for immersive interfaces. Deliverable: spatial interaction specifications. Acceptance: comfortable and accessible interaction.
- Spatial Tracking and Calibration: validate coordinate systems, tracking confidence, calibration, occlusion handling, and device alignment. Deliverable: calibration procedures and tracking tests. Acceptance: stable spatial alignment and graceful tracking loss.
- Cross-Platform and Device Compatibility: test platform APIs, device capabilities, graphics features, input methods, and supported hardware variants. Deliverable: a platform and device compatibility matrix. Acceptance: documented support and graceful fallbacks.
- Profiling and Resource Optimization: profile frame time, CPU, GPU, memory, power, allocation, network traffic, and thermal behavior. Deliverable: performance profiles and optimization records. Acceptance: measured gains within visual or functional requirements.
- Debugging and Instrumentation: build logs, runtime inspectors, hardware traces, simulation diagnostics, and reproducible fault captures. Deliverable: diagnostic tools and defect reproductions. Acceptance: evidence-based diagnosis.
- Simulation and Hardware-in-the-Loop Testing: validate behavior using mocks, emulators, simulators, rigs, and hardware-in-the-loop test setups. Deliverable: automated simulation and hardware test scenarios. Acceptance: repeatable and safe test execution.
- Build Automation and Artifact Packaging: automate asset processing, compilation, signing, packaging, symbol generation, and platform-specific output. Deliverable: versioned build artifacts. Acceptance: reproducible packaging and artifact integrity.
- Deployment, Provisioning, and Updates: prepare installation, device provisioning, staged rollout, firmware or app updates, and recovery mechanisms. Deliverable: deployment and update procedures. Acceptance: recoverable updates and controlled rollout.
- Safety and Security Boundaries: identify hazards, privileged actions, trust boundaries, fail-safe modes, and security controls relevant to the system. Deliverable: safety and security requirements. Acceptance: bounded failure impact and reviewed mitigations.
- Specialized System Maintenance: plan engine, hardware, firmware, SDK, protocol, and runtime upgrades while preserving supported behavior. Deliverable: a lifecycle and migration plan. Acceptance: compatibility evidence and manageable technical debt.

## 3d-graphics-and-rendering-engineering: 3D Graphics and Rendering Engineering
scope: rendering pipelines, shaders, GPU APIs, geometry, lighting, materials, and frame-time optimization
evidence: rendering systems, shaders, graphics tests, and performance profiles
keep: visual correctness and predictable GPU resource use

## ar-vr-and-spatial-computing: AR, VR, and Spatial Computing
scope: XR interaction, spatial tracking, scene understanding, input devices, rendering constraints, and immersive UX
evidence: spatial experiences, interaction models, and device validation
keep: comfort, safety, and stable frame delivery

## blockchain-and-smart-contract-engineering: Blockchain and Smart Contract Engineering
scope: distributed ledgers, smart contracts, consensus assumptions, wallet integration, and chain tooling
evidence: contract code, deployment scripts, tests, and audit documentation
keep: correct state transitions and security under adversarial input

## cad-3d-content-and-visualization-engineering: CAD, 3D Content, and Visualization Engineering
scope: geometry kernels, modeling workflows, asset formats, scene graphs, CAD data, and visualization pipelines
evidence: geometry tools, import/export paths, and visualization features
keep: precision, interoperability, and stable asset handling

## embedded-and-firmware-engineering: Embedded and Firmware Engineering
scope: microcontrollers, C or C++, memory-mapped I/O, bootloaders, RTOS, peripherals, and device constraints
evidence: firmware, hardware interfaces, test fixtures, and update packages
keep: timing correctness, safety, and resource bounds

## godot-game-engineering: Godot Game Engineering
scope: Godot scenes, nodes, GDScript, resources, signals, physics, rendering, editor tools, and export pipelines
evidence: Godot projects, reusable systems, tests, and export presets
keep: deterministic gameplay behavior and maintainable scene structure

## iot-and-robotics-engineering: IoT and Robotics Engineering
scope: sensors, actuators, edge devices, ROS, device protocols, control loops, and distributed robotics systems
evidence: device integrations, robot services, telemetry, and simulation tests
keep: safe operation and reliable device communication

## scientific-and-high-performance-computing: Scientific and High-Performance Computing
scope: parallel computing, CUDA, MPI, numerical methods, simulation, and specialized compute environments
evidence: scientific code, compute kernels, benchmark suites, and reproducibility records
keep: numerical validity and efficient resource scaling

## unity-game-engineering: Unity Game Engineering
scope: Unity scenes, GameObjects, components, C#, ScriptableObjects, rendering pipelines, and platform builds
evidence: Unity systems, assets, editor tooling, tests, and player builds
keep: performance, modularity, and platform correctness

## unreal-engine-engineering: Unreal Engine Engineering
scope: Unreal Engine, C++, Blueprints, gameplay framework, materials, animation, networking, and packaging
evidence: Unreal modules, gameplay systems, assets, and packaged builds
keep: runtime stability and scalable project architecture
