# Game Programmer/Engineer
runs: implementer

## audio-programmer: Audio Programmer
Design, implement, integrate, optimize, debug, and maintain the game's audio systems, including sound effects, music, spatial audio, audio processing, interactive sound, and audio pipelines.

### Audio Architecture and Systems
- audio-architecture: Design scalable game audio architecture and system boundaries.
- audio-manager: Implement centralized audio management and lifecycle control.
- audio-bus-management: Configure buses, routing, grouping, and signal flow.
- audio-mixer-programming: Implement runtime mixing, volume control, and audio balance.
- audio-event-system: Build event-driven audio playback systems.
- audio-resource-management: Manage audio resources, references, loading, and unloading.
- audio-state-management: Synchronize audio with gameplay and game states.
- audio-configuration: Manage audio settings, configuration, and persistence.

### Godot Audio Programming
- godot-audio-engine: Work with Godot's audio architecture and playback APIs.
- godot-audio-streams: Implement AudioStream, AudioStreamPlayer, and AudioStreamPlayer2D/3D workflows.
- godot-audio-buses: Configure Audio Bus Layouts and runtime bus controls.
- godot-audio-effects: Implement built-in audio effects and effect chains.
- godot-spatial-audio: Implement positional audio, attenuation, panning, and spatial playback.
- godot-audio-listeners: Manage audio listeners and listener positioning.
- godot-audio-players: Manage playback, looping, pausing, stopping, and voice lifecycle.
- godot-audio-stream-generation: Generate or manipulate audio streams programmatically.
- godot-audio-import-pipeline: Configure audio import settings and resource formats.
- godot-audio-debugging: Diagnose playback, routing, resource, and runtime problems.

### Sound Effects Programming
- sfx-system-design: Design reusable sound-effect systems.
- sfx-event-integration: Connect gameplay events to sound effects.
- sfx-variation-system: Implement randomized variations and pitch variation.
- sfx-layering: Combine multiple sound layers into coherent effects.
- sfx-prioritization: Manage sound importance and playback priority.
- sfx-voice-management: Control simultaneous sound instances and voice limits.
- sfx-occlusion: Implement obstruction-aware sound behavior.
- sfx-surface-interactions: Integrate footsteps and collision sounds with physical materials.
- sfx-procedural-generation: Generate dynamic sound effects through synthesis and processing.
- sfx-gameplay-feedback: Implement audio feedback for player actions and game events.

### Music Programming and Interactive Music
- interactive-music-systems: Build music systems that respond to gameplay.
- adaptive-music: Adapt music according to game conditions.
- music-state-transitions: Implement transitions between musical states.
- music-layering: Control musical layers dynamically.
- music-intensity-control: Synchronize musical intensity with gameplay intensity.
- music-loop-management: Manage seamless looping and playback transitions.
- music-synchronization: Synchronize music events with gameplay timing.
- music-crossfading: Implement smooth transitions between tracks.
- music-stem-management: Manage separate musical stems and their playback.
- music-playback-optimization: Optimize music playback and resource usage.

### Spatial Audio and 3D Sound
- 3d-audio-programming: Implement 3D sound environments.
- distance-attenuation: Configure distance-based volume and attenuation.
- directional-audio: Implement directional sound behavior.
- stereo-and-panning: Control stereo positioning and panning.
- audio-occlusion: Calculate sound obstruction and filtering.
- audio-reverb-zones: Implement environmental reverb areas.
- environmental-audio: Build location-dependent acoustic behavior.
- audio-propagation: Model sound transmission through game environments.
- listener-relative-audio: Implement camera and listener-relative audio.
- 3d-audio-performance: Optimize spatial audio calculations and playback.

### Reaper Audio Production Pipeline
- reaper-project-management: Organize and maintain Reaper projects.
- reaper-audio-editing: Edit, trim, arrange, and prepare audio assets.
- reaper-sound-design: Create and process game sound effects.
- reaper-audio-processing: Apply EQ, compression, filtering, and other processing.
- reaper-batch-rendering: Export multiple audio assets efficiently.
- reaper-render-configuration: Configure sample rates, bit depths, formats, and render settings.
- reaper-loudness-management: Manage loudness, peak levels, and dynamic range.
- reaper-region-management: Organize and export audio using regions and markers.
- reaper-automation: Automate audio parameters and production workflows.
- reaper-asset-validation: Validate exported audio assets before integration.

### Blender Audio Asset Integration
- blender-audio-visualization: Use visual references and animation to coordinate audio production.
- blender-animation-audio-sync: Synchronize sound effects with animation timing.
- blender-fbx-animation-audio: Coordinate exported animation assets with audio events.
- blender-material-audio-mapping: Establish material-to-sound mappings for game interactions.
- blender-physics-audio-events: Define sound-event requirements for simulated interactions.
- blender-asset-metadata: Organize and maintain metadata for audio-related assets.
- blender-pipeline-integration: Coordinate Blender exports with Godot audio implementation.

### Krita Audio Production Support
Krita is not an audio editor. Its role in this pipeline is supporting visual references and production documentation.
- audio-visual-reference-design: Create visual references for sound-design requirements.
- audio-event-visual-mapping: Document sound triggers and their associated visual events.
- audio-implementation-documentation: Create audio-system diagrams and production documentation.
- audio-asset-storyboarding: Plan audio sequences and sound-event relationships.

### Audio Programming Techniques
- audio-signal-processing: Understand and implement digital audio signal processing.
- digital-audio-fundamentals: Work with sampling, bit depth, frequency, amplitude, and phase.
- audio-filtering: Implement low-pass, high-pass, band-pass, and other filters.
- audio-dsp: Apply digital signal processing techniques.
- audio-dynamic-processing: Implement compression, limiting, and dynamic control.
- audio-envelope-control: Manage attack, decay, sustain, and release behavior.
- audio-pitch-processing: Implement pitch shifting and pitch modulation.
- audio-time-processing: Implement delay, timing, and time-based processing.
- audio-reverb-processing: Implement reverberation and acoustic simulation.
- audio-synthesis: Understand and implement procedural sound synthesis.
- audio-randomization: Create controlled variation in audio playback and generation.
- audio-mathematics: Apply mathematical concepts to audio programming.

### Audio Gameplay Integration
- player-audio-integration: Connect player actions to audio feedback.
- character-audio-systems: Implement character-specific audio behavior.
- combat-audio-programming: Implement weapon, attack, impact, and combat sounds.
- movement-audio-programming: Implement movement, footsteps, jumping, and landing sounds.
- interaction-audio: Integrate audio into object and environmental interactions.
- ui-audio-programming: Implement menu, notification, and interface sounds.
- ambient-audio-systems: Implement environmental ambience.
- weather-audio-systems: Integrate weather-dependent sound behavior.
- cutscene-audio-integration: Synchronize dialogue, music, and sound effects with cutscenes.
- audio-animation-synchronization: Synchronize sound playback with animation events.

### Audio Performance and Optimization
- audio-performance-profiling: Profile audio processing and playback performance.
- audio-cpu-optimization: Reduce audio processing overhead.
- audio-memory-optimization: Manage audio memory consumption.
- audio-voice-optimization: Optimize simultaneous playback instances.
- audio-streaming-optimization: Optimize streamed audio resources.
- audio-resource-loading: Manage loading and unloading strategies.
- audio-latency-management: Diagnose and minimize playback latency.
- audio-platform-optimization: Adapt audio systems to target platforms.
- audio-quality-optimization: Balance audio quality, resource consumption, and performance.

### Audio Testing and Debugging
- audio-unit-testing: Test isolated audio-system functionality.
- audio-integration-testing: Test audio integration with gameplay systems.
- audio-regression-testing: Detect regressions in existing audio behavior.
- audio-playback-debugging: Diagnose incorrect or missing playback.
- audio-mixer-debugging: Diagnose bus routing and mixing problems.
- audio-synchronization-debugging: Diagnose timing and synchronization problems.
- audio-artifact-detection: Identify clipping, clicks, pops, and unwanted noise.
- audio-asset-validation: Validate audio file properties and integrity.
- audio-runtime-monitoring: Monitor audio behavior during gameplay.
- audio-automated-testing: Automate repeatable audio validation procedures.

### Audio Production Pipeline and Asset Management
- audio-asset-organization: Establish audio folder structures and naming conventions.
- audio-asset-cataloging: Maintain searchable audio asset inventories.
- audio-metadata-management: Maintain asset properties and descriptive metadata.
- audio-format-conversion: Convert audio between supported formats.
- audio-batch-processing: Automate repetitive audio processing tasks.
- audio-import-automation: Automate audio asset integration into Godot.
- audio-version-control: Manage audio asset revisions and source files.
- audio-dependency-management: Track dependencies between audio assets and game systems.
- audio-build-pipeline: Integrate audio validation and processing into builds.
- audio-delivery-validation: Validate final audio deliverables.

### Audio Engineering Documentation
- audio-technical-documentation: Document audio architecture and implementation.
- audio-system-specification: Define technical requirements for audio systems.
- audio-event-documentation: Document gameplay audio events and triggers.
- audio-bus-documentation: Document mixer and bus configurations.
- audio-integration-guidelines: Establish integration standards for programmers and designers.
- audio-debugging-reports: Record audio defects and troubleshooting procedures.
- audio-production-guidelines: Establish audio production standards.
- audio-code-review: Review audio code for correctness and maintainability.

### Advanced Audio Engineering
- audio-acoustics: Understand acoustic principles and sound behavior.
- psychoacoustics: Apply human auditory perception principles to sound design.
- audio-spatialization: Implement spatial positioning and directional perception.
- audio-dynamic-range: Control perceived dynamics and loudness.
- audio-frequency-analysis: Analyze frequency content and spectral characteristics.
- audio-phase-analysis: Diagnose phase relationships and cancellation.
- audio-spectral-analysis: Analyze spectral characteristics of audio signals.
- audio-transient-processing: Control attacks and transient characteristics.
- audio-noise-reduction: Identify and reduce unwanted noise.
- audio-acoustic-environments: Model different acoustic environments.

### Recommended skills Organization
Organize skills into folders by responsibility rather than creating one enormous Audio Programmer skill.
```
audio-programmer/
|
+-- core/
|   +-- audio-architecture/
|   +-- audio-manager/
|   +-- audio-event-system/
|   +-- audio-resource-management/
|
+-- godot/
|   +-- godot-audio-engine/
|   +-- godot-audio-streams/
|   +-- godot-audio-buses/
|   +-- godot-audio-effects/
|   +-- godot-spatial-audio/
|   +-- godot-audio-debugging/
|
+-- sound-design/
|   +-- sfx-system-design/
|   +-- sfx-layering/
|   +-- sfx-variation-system/
|   +-- sfx-procedural-generation/
|
+-- music/
|   +-- interactive-music-systems/
|   +-- adaptive-music/
|   +-- music-state-transitions/
|   +-- music-synchronization/
|
+-- production/
|   +-- reaper-project-management/
|   +-- reaper-sound-design/
|   +-- reaper-batch-rendering/
|   +-- audio-asset-validation/
|
+-- integration/
|   +-- player-audio-integration/
|   +-- combat-audio-programming/
|   +-- ui-audio-programming/
|   +-- audio-animation-synchronization/
|
+-- engineering/
|   +-- audio-dsp/
|   +-- audio-synthesis/
|   +-- audio-signal-processing/
|   +-- audio-performance-profiling/
|
+-- quality/
    +-- audio-unit-testing/
    +-- audio-regression-testing/
    +-- audio-playback-debugging/
    +-- audio-automated-testing/
```

### Individual Skill File Structure
```
---
name: godot-audio-buses
description: >
  Configure, implement, debug and maintain Godot
  audio bus layouts, routing, effects and runtime
  audio mixing. Use when working on audio routing,
  volume control or mixer architecture.
---

# Godot Audio Buses

## 1. Role
Define the skill's technical responsibility.

## 2. Responsibilities
Describe ownership and expected outcomes.

## 3. Knowledge
- Godot audio architecture
- Audio bus layouts
- Audio routing
- Audio effects
- Runtime audio controls

## 4. Tasks
- Create audio bus layouts.
- Configure bus routing.
- Implement runtime volume controls.
- Configure audio effects.
- Debug audio routing.

## 5. Operations
Document step-by-step procedures for
performing each task.

## 6. Techniques
Document implementation patterns,
technical approaches and alternatives.

## 7. Godot Integration
Document relevant Godot APIs,
nodes, resources and project settings.

## 8. Reaper Integration
Document relevant production and
audio export workflows.

## 9. Validation
Define correctness and quality checks.

## 10. Performance
Document CPU, memory, latency
and playback optimization.

## 11. Troubleshooting
Document common problems,
diagnostic procedures and solutions.

## 12. Deliverables
Specify expected files, code,
configurations and documentation.
```

### Implementation Priority
Recommended implementation order:
- 1: Godot Audio Programming
- 2: Audio Architecture and Systems
- 3: Sound Effects Programming
- 4: Reaper Audio Production Pipeline
- 5: Audio Gameplay Integration
- 6: Music Programming
- 7: Spatial Audio
- 8: Audio Performance
- 9: Testing and Debugging
- 10: Advanced Audio Engineering
Important: Godot should be the authoritative runtime audio implementation environment. Reaper should handle audio creation, editing, processing, mixing, and exporting. Blender and Krita should support asset-production and synchronization workflows.
The skills should distinguish between production responsibilities, runtime programming responsibilities, and audio engineering responsibilities.
