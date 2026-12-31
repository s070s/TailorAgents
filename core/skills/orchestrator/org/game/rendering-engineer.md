# Game Programmer/Engineer
runs: implementer

## rendering-engineer: Rendering Engineer
also: software/rendering-engineer
Design, implement, optimize, debug, and maintain the game's rendering technology and visual presentation. Ensure that 2D and 3D graphics render correctly, efficiently, consistently, and reliably across target hardware.

### Core skills

#### Rendering Architecture
- `rendering-architecture`
- `rendering-pipeline-design`
- `rendering-backend-management`
- `forward-plus-rendering`
- `mobile-rendering`
- `renderer-configuration`
- `rendering-resource-management`
- `frame-rendering-lifecycle`

#### Shader Development
- `shader-programming`
- `godot-shader-language`
- `spatial-shaders`
- `canvas-item-shaders`
- `particle-shaders`
- `vertex-shaders`
- `fragment-shaders`
- `compute-shaders`
- `shader-material-design`
- `shader-debugging`
- `shader-optimization`

#### Lighting and Shadows
- `real-time-lighting`
- `global-illumination`
- `dynamic-lighting`
- `baked-lighting`
- `light-probe-configuration`
- `shadow-mapping`
- `shadow-optimization`
- `ambient-lighting`
- `reflection-probes`
- `lightmap-baking`

#### Rendering Optimization
- `gpu-performance-profiling`
- `cpu-rendering-profiling`
- `draw-call-optimization`
- `overdraw-reduction`
- `occlusion-culling`
- `frustum-culling`
- `level-of-detail`
- `texture-memory-optimization`
- `shader-performance`
- `rendering-bottleneck-analysis`
- `frame-time-optimization`

#### Materials and Textures
- `pbr-material-pipeline`
- `material-authoring`
- `texture-import-pipeline`
- `texture-compression`
- `mipmap-management`
- `normal-mapping`
- `roughness-metallic-workflows`
- `uv-rendering-validation`
- `texture-atlas-optimization`
- `material-instance-management`

#### Post-Processing and Visual Effects
- `post-processing-pipeline`
- `screen-space-effects`
- `bloom`
- `tonemapping`
- `color-grading`
- `depth-of-field`
- `screen-space-reflections`
- `volumetric-effects`
- `fog-rendering`
- `distortion-effects`
- `anti-aliasing`
- `temporal-rendering-effects`

#### 2D Rendering
- `2d-rendering-pipeline`
- `sprite-rendering`
- `tilemap-rendering`
- `2d-lighting`
- `2d-shadows`
- `canvas-rendering`
- `parallax-rendering`
- `pixel-art-rendering`
- `sprite-atlas-management`
- `2d-shader-effects`

#### 3D Rendering
- `3d-rendering-pipeline`
- `mesh-rendering`
- `skeletal-rendering`
- `instanced-rendering`
- `multimesh-rendering`
- `terrain-rendering`
- `sky-rendering`
- `water-rendering`
- `transparency-rendering`
- `reflection-rendering`
- `environment-rendering`

#### Blender-to-Godot Rendering Pipeline
- `blender-godot-asset-pipeline`
- `mesh-export-validation`
- `glb-gltf-rendering-compatibility`
- `fbx-import-validation`
- `material-conversion`
- `texture-export-management`
- `normal-map-validation`
- `tangent-space-validation`
- `vertex-color-rendering`
- `mesh-optimization`
- `lod-asset-generation`
- `rendering-scale-consistency`

#### Krita Graphics Pipeline
- `krita-texture-production`
- `sprite-rendering-compatibility`
- `texture-painting-workflows`
- `seamless-texture-production`
- `normal-map-authoring`
- `roughness-map-authoring`
- `emission-map-authoring`
- `alpha-channel-management`
- `color-profile-management`
- `sprite-sheet-validation`
- `texture-resolution-standards`

#### Rendering Debugging and Validation
- `rendering-debugging`
- `shader-error-diagnosis`
- `visual-artifact-investigation`
- `z-fighting-diagnosis`
- `shadow-artifact-diagnosis`
- `texture-artifact-diagnosis`
- `color-space-debugging`
- `transparency-debugging`
- `gpu-crash-investigation`
- `rendering-regression-testing`
- `cross-platform-rendering-validation`

#### Color Science and Image Quality
- `linear-color-workflow`
- `gamma-correction`
- `hdr-rendering`
- `sdr-rendering`
- `tone-mapping-configuration`
- `color-space-conversion`
- `display-calibration`
- `exposure-management`
- `white-balance`
- `color-consistency-validation`

#### GPU and Graphics Programming
- `gpu-resource-management`
- `gpu-memory-management`
- `render-target-management`
- `framebuffer-management`
- `texture-buffer-management`
- `rendering-synchronization`
- `graphics-api-fundamentals`
- `vulkan-rendering`
- `opengl-rendering`
- `gpu-compute-workflows`
- `rendering-data-structures`

#### Rendering Quality Assurance
- `visual-quality-assurance`
- `rendering-test-scenes`
- `graphics-benchmarking`
- `performance-budget-management`
- `resolution-scaling-testing`
- `hardware-compatibility-testing`
- `visual-regression-testing`
- `rendering-acceptance-criteria`
- `graphics-settings-validation`
- `rendering-documentation`

#### Cinematic and Presentation Rendering
- `cinematic-rendering`
- `camera-rendering`
- `depth-and-perspective`
- `cinematic-lighting`
- `environment-atmospherics`
- `screen-space-composition`
- `render-resolution-management`
- `cutscene-visual-consistency`
- `real-time-cinematic-effects`

#### Rendering and Audio Synchronization
- `audio-visual-synchronization`
- `audio-reactive-shaders`
- `spectrum-driven-effects`
- `music-synchronized-particles`
- `beat-synchronized-visual-effects`
- `audio-reactive-lighting`
- `visual-feedback-timing`
REAPER is relevant here as the source of audio assets and timing references. Audio processing itself remains an audio programmer or sound designer responsibility.

### Operational Responsibilities
- Rendering architecture: Configure renderer, rendering paths and resources
- Shader engineering: Write, test and optimize shaders
- Lighting: Configure real-time and baked lighting
- Materials: Maintain material and texture workflows
- 2D graphics: Optimize sprites, CanvasItems and 2D effects
- 3D graphics: Optimize meshes, materials, environments and cameras
- Post-processing: Implement screen and camera effects
- Performance: Profile CPU/GPU, memory and frame times
- Debugging: Investigate visual defects and rendering errors
- Asset integration: Validate Blender and Krita exports
- Quality assurance: Test visual consistency across hardware
- Documentation: Maintain rendering standards and technical documentation

### Practical Rendering Operations
**Godot**
- Configure Forward+, Mobile and Compatibility renderers.
- Configure WorldEnvironment and Environment resources.
- Implement ShaderMaterial and ShaderIncludes.
- Configure DirectionalLight3D, OmniLight3D and SpotLight3D.
- Configure shadow settings and light baking.
- Use MultiMeshInstance3D for repeated geometry.
- Configure visibility ranges and LOD.
- Profile rendering with Godot's debugging and performance tools.
- Investigate RenderingDevice and lower-level GPU operations where necessary.
**Blender**
- Prepare meshes for real-time rendering.
- Configure UVs, normals, tangents and vertex colors.
- Create PBR texture sets.
- Validate material compatibility with Godot.
- Configure export settings and mesh LODs.
- Inspect asset appearance under different lighting conditions.
**Krita**
- Produce texture maps and sprite assets.
- Maintain texture dimensions and formats.
- Prepare seamless and tileable textures.
- Manage alpha transparency.
- Validate color profiles and exported image appearance.
- Prepare texture atlases and sprite sheets.
**REAPER**
- Prepare audio assets for integration.
- Export synchronized sound and music assets.
- Produce timing references for audio-reactive visual effects.
- Validate synchronization between audio playback and visual events.

### Standard Rendering Engineering Workflow
The the agent Rendering Engineer should follow this operational sequence:
1. **Analyze rendering requirements**
   Identify visual requirements, target hardware, target resolution, renderer compatibility and performance budgets.
2. **Design rendering architecture**
   Establish rendering configuration, material standards, shader architecture and lighting strategy.
3. **Prepare assets**
   Validate Blender meshes, Krita textures, UV maps, material properties and export formats.
4. **Implement rendering**
   Develop shaders, materials, lighting, shadows, post-processing and rendering effects.
5. **Profile performance**
   Measure CPU/GPU frame time, memory usage, draw calls, overdraw and shader compilation.
6. **Optimize**
   Apply culling, LOD, instancing, texture optimization, shader simplification and lighting adjustments.
7. **Validate visual quality**
   Test rendering accuracy, color consistency, transparency, shadows and platform compatibility.
8. **Document and maintain**
   Record rendering standards, performance budgets, technical decisions and known limitations.

### Specialized the agent Agent Responsibilities
- Rendering Architect: Rendering architecture and technical decisions
- Shader Engineer: Shader development and optimization
- Lighting Engineer: Lighting, shadows and global illumination
- Materials Engineer: PBR materials and texture pipelines
- 2D Rendering Engineer: Sprite and CanvasItem rendering
- 3D Rendering Engineer: Mesh and 3D scene rendering
- Graphics Optimization Engineer: GPU/CPU profiling and optimization
- Rendering QA Engineer: Visual testing and compatibility
- Graphics Pipeline Engineer: Blender/Krita-to-Godot integration
- Post-Processing Engineer: Screen-space effects and visual processing
These are specialization boundaries within the Rendering Engineer role, not necessarily separate employees or agents.

### Required skills Instructions
Recommended structure:
1. Role and objective.
2. Responsibilities.
3. Required technical knowledge.
4. Supported software and tools.
5. Tasks and operations.
6. Step-by-step workflows.
7. Engineering techniques.
8. Implementation guidelines.
9. Debugging procedures.
10. Performance optimization techniques.
11. Validation and testing criteria.
12. Expected deliverables.

### Official Technical References
- [Godot – Rendering Methods and Architecture](https://docs.godotengine.org/en/latest/tutorials/rendering/renderers.html)
- [Godot – Environment and Post-Processing](https://docs.godotengine.org/en/stable/tutorials/3d/environment_and_post_processing.html)
- [Godot – 3D Lights and Shadows](https://docs.godotengine.org/en/latest/tutorials/3d/lights_and_shadows.html)
- [Godot – GPU Optimization](https://docs.godotengine.org/en/latest/tutorials/performance/gpu_optimization.html)
- [Godot – 3D Performance Optimization](https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html)
- [Godot – Visual Profiler](https://docs.godotengine.org/en/stable/tutorials/scripting/debug/debugger_panel.html)
- [Krita – Color-Managed Workflow](https://docs.krita.org/en/general_concepts/colors/color_managed_workflow.html)
Recommended role definition: The Rendering Engineer owns the technical rendering pipeline, GPU-facing visual systems, rendering performance, graphics integration and visual correctness. Gameplay logic, artistic direction, asset creation and audio production remain separate responsibilities.
### Also: Rendering Engineer (software)
Design how frames are built from scene data.
- render-graph-and-pass-design: Define passes, resource lifetimes, synchronization, culling and transient memory so features compose without hidden ordering or redundant copies between render passes. → Render graph design
- physically-based-lighting-model: Implement consistent material, light, exposure and tone mapping behaviour, checked against reference renders and energy conservation cases across the material set. → Lighting model with references
- large-scene-culling-and-lod: Combine frustum, occlusion, level of detail, instancing and streaming for large models, measuring popping, memory and frame time on large test scenes. → Scalable scene rendering
uses: game studio/Rendering Engineer, role gpu-engineer
limits: Image quality trade-offs are approved by product or art owners; hardware requirement changes are not decided alone.
