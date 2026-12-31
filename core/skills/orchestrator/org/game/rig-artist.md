# 3D Art
runs: media-maker

## rig-artist: Rig Artist
Design, construct, test, maintain, and optimize skeletal rigs and deformation systems for characters, creatures, props, and mechanical objects. Deliver production-ready rigs that support animation, gameplay, procedural movement, and integration into Godot.

### Core Responsibilities
- Rig Architecture: Design skeletal hierarchies and rig structures.
- Skeleton Construction: Create bones, joints, chains, and bone relationships.
- Character Rigging: Build rigs for humanoids, quadrupeds, creatures, and custom characters.
- Mechanical Rigging: Rig machinery, vehicles, weapons, and mechanical assemblies.
- Skinning: Bind meshes to skeletons and configure vertex influences.
- Weight Painting: Create and refine vertex deformation weights.
- Deformation: Ensure correct mesh deformation during animation.
- Control Rigging: Create animator-friendly controls and constraints.
- Facial Rigging: Build facial bones, blend shapes, and expression systems.
- IK/FK Systems: Implement inverse and forward kinematics.
- Retargeting: Prepare rigs for animation reuse and skeleton compatibility.
- Procedural Rigging: Develop dynamic and automated rigging systems.
- Physics Integration: Prepare secondary-motion and physics-driven bones.
- Export Engineering: Prepare skeletons and animations for Godot.
- Rig Optimization: Reduce unnecessary bones, influences, and runtime overhead.
- Rig Validation: Test deformation, hierarchy, animation compatibility, and export integrity.

### skills Architecture
Organize skills into the following independent modules.

#### Rigging Foundations
Essential
1\. `rigging-fundamentals`
- Skeletal anatomy.
- Joint placement.
- Bone orientation.
- Transform hierarchies.
- Local and global coordinate systems.
- Parent-child relationships.
- Rig architecture principles.
2\. `skeleton-design`
- Skeleton hierarchy planning.
- Bone naming conventions.
- Bone roll management.
- Joint orientation.
- Root bone design.
- Deformation and non-deformation bones.
- Skeleton modularity.
3\. `character-anatomy-for-rigging`
- Human anatomical landmarks.
- Musculoskeletal structure.
- Joint mobility.
- Anatomical deformation.
- Muscle volume preservation.
- Creature anatomy adaptation.

#### Character Rigging
Essential
4\. `humanoid-rigging`
- Human skeleton construction.
- Spine and torso systems.
- Shoulder and clavicle systems.
- Arm and hand rigs.
- Leg and foot rigs.
- Neck and head systems.
- Finger articulation.
5\. `creature-rigging`
- Quadruped rigs.
- Birds and wings.
- Reptiles.
- Insects.
- Tentacles.
- Tails.
- Multi-limbed creatures.
6\. `facial-rigging`
- Facial bone systems.
- Facial blend shapes.
- Jaw articulation.
- Eye controls.
- Eyebrow deformation.
- Mouth and lip controls.
- Facial expression systems.
7\. `deformation-rigging`
- Joint deformation.
- Twist joints.
- Volume preservation.
- Corrective shape keys.
- Shoulder deformation.
- Elbow and knee deformation.
- Deformation troubleshooting.

#### Rigging Systems and Techniques
Essential
8\. `ik-fk-rigging`
- Forward kinematics.
- Inverse kinematics.
- IK/FK switching.
- Pole targets.
- Limb constraints.
- Foot and hand controls.
- Chain configuration.
9\. `control-rigging`
- Animator control design.
- Custom control shapes.
- Transform constraints.
- Control hierarchies.
- Controller organization.
- Animation-friendly interfaces.
10\. `constraint-systems`
- Copy transforms.
- Copy rotation.
- Copy location.
- Child-of constraints.
- Aim and tracking constraints.
- Limit constraints.
- Constraint dependency management.
11\. `mechanical-rigging`
- Hard-surface articulation.
- Rotational mechanisms.
- Sliding mechanisms.
- Pistons.
- Hinges.
- Mechanical constraints.
- Vehicle articulation.
12\. `secondary-motion-rigging`
- Hair and accessories.
- Clothing components.
- Tail movement.
- Spring-based motion.
- Bone dynamics.
- Physics-compatible skeleton design.

#### Blender Rigging Engineering
Essential
13\. `blender-armature-engineering`
- Armature creation.
- Edit Mode bone construction.
- Pose Mode configuration.
- Bone collections.
- Bone parenting.
- Bone properties.
- Deformation configuration.
14\. `blender-skinning`
- Automatic weights.
- Empty groups.
- Weight painting.
- Weight normalization.
- Weight cleanup.
- Vertex group management.
- Multi-bone influence management.
15\. `blender-rigging-constraints`
- Blender constraint configuration.
- IK constraints.
- Copy transforms.
- Drivers.
- Custom properties.
- Constraint evaluation.
- Dependency graph considerations.
16\. `blender-python-rigging`
- Blender Python API.
- Automated armature generation.
- Bone creation scripts.
- Vertex group automation.
- Constraint automation.
- Rig generation tools.
- Batch rig validation.
- Custom rigging utilities.
17\. `blender-rigify`
- Rigify metarigs.
- Rig generation.
- Rig customization.
- Rigify bone naming.
- Control configuration.
- Rigify limitations.
- Game-ready rig preparation.

#### Godot Rigging Integration
Essential
18\. `godot-skeleton3d-integration`
- Skeleton3D configuration.
- Bone hierarchy compatibility.
- Bone transforms.
- Bone attachments.
- Skeleton profiles.
- Skeleton modification.
- Runtime bone manipulation.
19\. `godot-skinning-integration`
- Skin resources.
- SkinReference.
- MeshInstance3D integration.
- Bone indices.
- Skin weights.
- Mesh-to-skeleton compatibility.
- Skinning validation.
20\. `godot-animation-rigging`
- AnimationPlayer integration.
- AnimationTree integration.
- Animation retargeting.
- Blend spaces.
- State machines.
- Bone animation.
- Procedural animation compatibility.
21\. `godot-ik-systems`
- IKModifier3D.
- TwoBoneIK3D.
- SkeletonIK3D compatibility where applicable.
- Runtime IK configuration.
- Target positioning.
- Pole targets.
- Foot placement.
- Ground adaptation.
22\. `godot-physical-skeletons`
- PhysicalBone3D.
- PhysicalBoneSimulator3D.
- PhysicalSkeleton3D workflows.
- Ragdoll preparation.
- Joint configuration.
- Physics integration.
- Animation-to-physics transitions.
23\. `godot-procedural-bone-animation`
- Runtime bone manipulation.
- SkeletonModifier3D.
- Custom skeleton modifiers.
- Procedural posing.
- Secondary motion.
- Look-at systems.
- Runtime deformation systems.

#### Pipeline and Production Engineering
24\. `rigging-export-pipeline`
- Blender-to-Godot export.
- glTF/GLB skeleton export.
- FBX compatibility where applicable.
- Bone hierarchy preservation.
- Animation export.
- Transform validation.
- Export troubleshooting.
25\. `rigging-automation`
- Reusable rig templates.
- Batch processing.
- Automated validation.
- Rig generation scripts.
- Naming validation.
- Export automation.
- Production tooling.
26\. `rigging-performance-optimization`
- Bone count optimization.
- Vertex influence optimization.
- Skinning performance.
- Runtime animation cost.
- Skeleton complexity.
- Physics bone optimization.
27\. `rig-quality-assurance`
- Deformation testing.
- Joint range testing.
- Weight validation.
- Animation stress testing.
- Skeleton integrity.
- Export verification.
- Regression testing.

### Application Responsibilities
**Blender — Primary Rigging Environment**
- Construct armatures.
- Create control rigs.
- Configure IK/FK.
- Skin meshes.
- Paint weights.
- Develop rigging tools with Python.
- Validate deformation.
**Godot — Runtime Rigging Environment**
- Import skeletons.
- Configure Skeleton3D.
- Integrate Skin resources.
- Implement IK.
- Configure physical bones.
- Develop procedural animation systems.
- Validate runtime performance.
**Krita — Supporting Environment**
- Create rigging reference sheets.
- Annotate anatomical landmarks.
- Prepare deformation guides.
- Document joint positions.
- Create visual production references.
**Reaper — Supporting Environment**
- Coordinate animation timing with audio.
- Review animation and sound synchronization.
- Support facial animation timing.
- Validate audio-driven animation requirements.

### Production Tasks and Operations
The Rig Artist / Engineer should be able to execute these production workflows:
- RIG-001 | Analyze character anatomy | Rigging reference
- RIG-002 | Design skeleton hierarchy | Skeleton specification
- RIG-003 | Construct armature | Base skeleton
- RIG-004 | Configure bone orientations | Corrected armature
- RIG-005 | Bind mesh to skeleton | Skinned mesh
- RIG-006 | Paint deformation weights | Clean vertex weights
- RIG-007 | Build IK/FK systems | Functional limb controls
- RIG-008 | Configure constraints | Functional rig systems
- RIG-009 | Build facial rig | Facial animation system
- RIG-010 | Build mechanical rig | Articulated mechanical asset
- RIG-011 | Develop rig automation | Python tooling
- RIG-012 | Export rig to Godot | Game-ready asset
- RIG-013 | Configure Skeleton3D | Runtime skeleton
- RIG-014 | Configure physical bones | Ragdoll-compatible rig
- RIG-015 | Validate animation compatibility | Tested animation rig
- RIG-016 | Optimize skeleton | Runtime-ready rig
- RIG-017 | Perform QA | Rig validation report

### Rig Artist / Engineer Deliverables
Every completed rigging assignment should produce:
1. Rigged `.blend` source file.
2. Clean skeletal hierarchy.
3. Deformation-ready mesh.
4. Vertex groups and skin weights.
5. Animator control system, where required.
6. IK/FK systems, where required.
7. Facial rig, where required.
8. Corrective deformation systems, where required.
9. Exported `.glb` asset.
10. Godot integration configuration.
11. Rigging documentation.
12. Validation report.

### Skill Authoring Requirements
1. **Role:** What specialist responsibility the skill covers.
2. **Purpose:** What production problem it solves.
3. **Knowledge:** Relevant technical and artistic principles.
4. **Responsibilities:** What the specialist is responsible for.
5. **Tasks:** Concrete production assignments.
6. **Operations:** Ordered procedures for executing tasks.
7. **Techniques:** Specific rigging methods and approaches.
8. **Blender Workflow:** Exact application operations.
9. **Godot Workflow:** Runtime integration procedures.
10. **Automation:** Applicable Python and GDScript tooling.
11. **Validation:** Acceptance criteria and testing procedures.
12. **Troubleshooting:** Common failures and corrective actions.
13. **Deliverables:** Required production outputs.
14. **Dependencies:** Related skills and prerequisite knowledge.

### Technical Documentation Sources
Use official documentation as the technical reference:
- Blender: [Armatures Manual](https://docs.blender.org/manual/en/latest/animation/armatures/index.html).
- Blender Python: [Python API](https://docs.blender.org/api/current/).
- Godot: [Skeleton3D](https://docs.godotengine.org/en/stable/classes/class_skeleton3d.html).
- Godot skinning: [Skin](https://docs.godotengine.org/en/stable/classes/class_skin.html).
- Godot animation: [Animation documentation](https://docs.godotengine.org/en/stable/tutorials/animation/index.html).
- Godot physics: [Physics documentation](https://docs.godotengine.org/en/stable/tutorials/physics/index.html).
Architectural distinction: Blender is responsible for authoring and preparing the rig. Godot is responsible for consuming the exported skeleton and implementing runtime animation, procedural manipulation, and physics integration.
