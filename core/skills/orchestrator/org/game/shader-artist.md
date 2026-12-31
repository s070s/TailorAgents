# 3D Art
runs: media-maker

## shader-artist: Shader Artist

### Core Skill Architecture
**01. Material Development**
- Material creation and configuration
- Physically Based Rendering (PBR)
- Surface properties and material layering
- Material libraries and reuse
- Material optimization
**02. Shader Programming**
- Godot Shader Language (GDScript-like shader syntax)
- Spatial shaders
- CanvasItem shaders
- Particle shaders
- Sky shaders
- Shader functions and reusable code
**03. Texture and Surface Development**
- Texture authoring
- Texture maps
- UV-based material workflows
- Procedural textures
- Texture atlases
- Texture packing and compression
**04. Procedural Shading**
- Mathematical shader operations
- Noise functions
- Procedural patterns
- Vertex manipulation
- Fragment manipulation
- Triplanar mapping
- World-space and object-space techniques
**05. Rendering and Lighting**
- Rendering pipeline understanding
- Lighting response
- Shadow behavior
- Reflection and refraction
- Transparency
- Global illumination compatibility
- Color management
**06. Technical Shader Programming**
- Shader mathematics
- Coordinate transformations
- Vector and matrix operations
- GPU programming fundamentals
- Shader debugging
- Performance profiling
- Cross-platform compatibility
**07. Blender Material Pipeline**
- Principled BSDF materials
- Shader Editor
- Procedural node materials
- Material baking
- Texture baking
- Exporting materials and textures
- Blender-to-Godot compatibility
**08. Krita Texture Pipeline**
- Hand-painted textures
- Seamless textures
- Tileable materials
- Texture map authoring
- Masks and grayscale maps
- Texture variation
- Export preparation
**09. Godot Material Integration**
- StandardMaterial3D
- ShaderMaterial
- BaseMaterial3D
- Shader resource management
- Material overrides
- Surface material assignment
- Rendering compatibility
**10. Optimization and Quality Assurance**
- Shader complexity optimization
- GPU performance
- Draw-call considerations
- Texture memory optimization
- Shader variant management
- Visual debugging
- Rendering artifact investigation

### Individual skills
- MAT-01 | PBR Material Artist | Physically based material creation
- MAT-02 | Surface Material Designer | Surface appearance and material properties
- MAT-03 | Material Library Manager | Reusable material systems
- MAT-04 | Texture Map Artist | PBR texture map production
- MAT-05 | Procedural Texture Artist | Procedural surface generation
- MAT-06 | Hand-Painted Material Artist | Stylized hand-painted surfaces
- MAT-07 | Tileable Texture Artist | Seamless and repeating textures
- MAT-08 | Material Baking Specialist | Baking materials and texture maps
- SHD-01 | Godot Shader Programmer | Godot Shader Language programming
- SHD-02 | Spatial Shader Developer | 3D rendering shaders
- SHD-03 | CanvasItem Shader Developer | 2D rendering shaders
- SHD-04 | Particle Shader Developer | GPU particle shaders
- SHD-05 | Sky Shader Developer | Procedural skies and atmospheric effects
- SHD-06 | Procedural Shader Artist | Mathematical procedural effects
- SHD-07 | Vertex Shader Programmer | Vertex transformations and deformation
- SHD-08 | Fragment Shader Programmer | Pixel-level shading and surface calculations
- SHD-09 | Water Shader Developer | Water and liquid rendering
- SHD-10 | Foliage Shader Developer | Vegetation and environmental shading
- SHD-11 | Dissolve Shader Developer | Dissolve and destruction effects
- SHD-12 | Stylized Shader Artist | Non-photorealistic rendering
- SHD-13 | Shader Effects Developer | Visual effects and shader-based effects
- TEC-01 | Shader Mathematics Specialist | Vector, matrix and mathematical operations
- TEC-02 | GPU Rendering Specialist | GPU rendering fundamentals
- TEC-03 | Shader Optimization Specialist | Shader performance optimization
- TEC-04 | Shader Debugging Specialist | Shader errors and visual artifacts
- TEC-05 | Rendering Pipeline Specialist | Rendering architecture and compatibility
- TEC-06 | Color and Lighting Specialist | Color spaces and lighting response
- TEC-07 | Shader Architecture Designer | Reusable shader systems
- TEC-08 | Material Pipeline Technical Artist | Blender-to-Godot material pipeline

### Application-Specific Responsibilities

#### Godot
Primary responsibilities:
- Create and maintain Godot materials.
- Write spatial and CanvasItem shaders.
- Implement vertex and fragment processing.
- Develop procedural environmental effects.
- Implement water, foliage, terrain and atmospheric materials.
- Create shader parameters exposed to artists.
- Integrate shaders with scene nodes and resources.
- Handle transparency, depth and rendering modes.
- Optimize shaders for the target renderer.
- Debug rendering differences between Forward+, Mobile and Compatibility renderers.

#### Blender
Primary responsibilities:
- Develop procedural node-based materials.
- Create physically based material definitions.
- Generate texture maps.
- Bake procedural materials into texture maps.
- Prepare UV-dependent materials.
- Validate material appearance.
- Prepare assets for Godot import.
- Identify Blender-to-Godot material incompatibilities.

#### Krita
Primary responsibilities:
- Paint base color maps.
- Create roughness maps.
- Create metallic maps.
- Paint ambient occlusion maps when required.
- Create masks and grayscale textures.
- Develop stylized surface details.
- Produce tileable textures.
- Create texture variations.
- Export optimized texture assets.

#### Reaper
The material and shader role has limited direct responsibility for Reaper.
Relevant responsibilities:
- Coordinate shader-driven visual effects with audio events.
- Define visual parameters for audio-reactive effects.
- Collaborate with sound designers on synchronization.
- Support shader effects driven by gameplay audio parameters.

### Professional Workflow Skills
- Material creation: Design, author, validate and implement
- Texture production: Create, edit, bake, pack and export
- Shader development: Design, implement, test and debug
- Procedural development: Generate, parameterize and optimize
- Asset integration: Import, configure and validate
- Visual validation: Inspect, compare and correct
- Optimization: Profile, benchmark and improve
- Documentation: Document parameters, dependencies and usage

### Advanced Technical Knowledge
the agent should understand and apply:
**Rendering mathematics**
- Linear algebra
- Vector mathematics
- Matrix transformations
- Dot and cross products
- Normals and tangent spaces
- Coordinate systems
- Interpolation
- Trigonometry
**Rendering concepts**
- Physically Based Rendering
- BRDF and lighting models
- Diffuse and specular reflection
- Fresnel effect
- Normal mapping
- Parallax mapping
- Screen-space effects
- Depth buffers
- Shadow mapping
- Image-based lighting
**Shader programming**
- Uniforms
- Varyings
- Built-in shader variables
- Vertex processing
- Fragment processing
- Texture sampling
- UV manipulation
- Noise algorithms
- Branching and GPU execution
- Precision and numerical stability

### Official Technical References
Use these as the authoritative technical foundations for the skills.
- Godot: [Godot Shader Documentation](https://docs.godotengine.org/en/stable/tutorials/shaders/)
- Godot: [Godot 3D Documentation](https://docs.godotengine.org/en/stable/tutorials/3d/)
- Blender: [Blender Shader Nodes](https://docs.blender.org/manual/en/latest/render/shader_nodes/)
- Blender: [Blender Baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html)
- Krita: [Krita Texture Brush Engine](https://docs.krita.org/en/reference_manual/brushes/brush_engines/texture_brush_engine.html)
- Reaper: [REAPER User Guide](https://www.reaper.fm/userguide.php)

### Expected Professional Outcome
- Designing complete material systems.
- Creating production-ready PBR materials.
- Writing and debugging Godot shaders.
- Developing procedural and stylized rendering techniques.
- Producing and preparing texture assets.
- Converting Blender materials into Godot-compatible assets.
- Diagnosing rendering problems.
- Optimizing GPU workloads.
- Establishing consistent material production pipelines.
- Maintaining reusable shader and material libraries.
- Documenting technical implementations.

### Traps and checks from practice
- godot-compatibility-renderer: On the Compatibility renderer assume no compute, SDFGI, SSAO, SSR or CompositorEffect; do screen effects with a ColorRect shader reading hint_screen_texture → feasible effect plan
- shader-performance-budgeting: At 60 fps budget the 16.6 ms frame roughly as geometry 4-6, lighting 2-3, shadows 2-3, particles 1-2, post 1-2, UI under 1, and profile on the target renderer → GPU budget check
- godot-particles: A CPUParticles3D with no mesh draws nothing; create particles through one shared helper that sets mesh, color ramp and scale curve → visible, consistent effects
