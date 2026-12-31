# Game Programmer/Engineer
runs: implementer

## gameplay-programmer: Gameplay Programmer
also: software/gameplay-engineer
- Scripting: GDScript, C#
The Gameplay Programmer implements, integrates, maintains, and optimizes the interactive systems that make the game function. This includes player controls, character mechanics, interactions, gameplay logic, AI behavior, physics, abilities, and communication between game systems.

### Core Gameplay Programming Skills
- Gameplay Architecture: Structure gameplay code and systems
- Player Controller Programming: Implement player movement and controls
- Character Programming: Implement character behavior and state
- Combat Programming: Implement attacks, damage, hit detection
- Interaction Programming: Implement environmental and object interactions
- Ability Programming: Implement skills, abilities and cooldowns
- Gameplay State Programming: Manage gameplay states and transitions
- Physics Programming: Implement physics-based gameplay
- AI Programming: Implement gameplay-related AI behavior
- Animation Programming: Connect animations with gameplay logic
- Camera Programming: Implement gameplay camera behavior
- Input Programming: Manage input actions and control schemes
- Game Rules Programming: Implement gameplay rules and conditions
- Gameplay UI Integration: Connect gameplay systems to UI
- Audio Integration: Connect gameplay events to sound
- Save System Programming: Persist gameplay progress and state
- Multiplayer Programming: Implement networked gameplay when required

### Godot Engine Skills

#### Godot Architecture
- Scene and node architecture
- Scene composition
- Node lifecycle
- Scene instantiation
- Scene inheritance
- Resource management
- Autoloads and global systems
- Signals and event-driven architecture
- Groups and node communication
- Dependency management

#### GDScript Programming
- Object-oriented programming
- Classes and inheritance
- Static typing
- Interfaces through design patterns
- Callable and signals
- Coroutines with await
- Asynchronous operations
- Data structures
- Resource-based data management
- Error handling
- Code modularity

#### Godot Gameplay Systems
- CharacterBody2D / CharacterBody3D
- RigidBody2D / RigidBody3D
- Area2D / Area3D
- CollisionShape2D / CollisionShape3D
- RayCast2D / RayCast3D
- NavigationAgent2D / NavigationAgent3D
- AnimationPlayer
- AnimationTree
- Tween
- Timer
- InputMap
- Camera2D / Camera3D
- TileMapLayer
- Skeleton3D
- MultiplayerSynchronizer

### Gameplay System Implementation

#### Player Controller
- Movement systems
- Acceleration and deceleration
- Ground detection
- Jumping systems
- Double jumping
- Dash and dodge
- Sprinting
- Crouching
- Climbing
- Swimming
- Flying
- Air control
- Movement restrictions
- Input buffering
- Coyote time
- Movement state machines

#### Character Systems
- Character attributes
- Health and stamina
- Damage reception
- Character states
- Status effects
- Character progression
- Equipment integration
- Character abilities
- Character configuration
- Character initialization
- Character lifecycle

#### Combat Systems
- Attack execution
- Hitbox and hurtbox implementation
- Collision-based hit detection
- Damage calculation
- Damage types
- Blocking and parrying
- Dodging and invulnerability frames
- Attack combos
- Attack cancellation
- Stagger and knockback
- Combat state machines
- Target acquisition
- Lock-on systems
- Combat feedback events

#### Interaction Systems
- Object detection
- Interaction interfaces
- Context-sensitive interactions
- Pickup and drop systems
- Doors and switches
- Environmental mechanisms
- Dialogue triggers
- Interactable object states
- Interaction prioritization

#### AI Gameplay Programming
- Finite State Machines
- Behavior Trees
- Navigation and pathfinding
- Perception systems
- Detection and awareness
- Target selection
- Enemy combat behavior
- Decision-making logic
- AI state transitions
- Tactical positioning

### Gameplay Architecture and Engineering

#### Software Architecture
- Component-based architecture
- Entity-based architecture
- State pattern
- Strategy pattern
- Observer pattern
- Command pattern
- Factory pattern
- Object pooling
- Event-driven architecture
- Data-driven architecture
- Dependency injection
- Separation of concerns

#### Gameplay Data Management
- Custom Resources
- Resource serialization
- Configuration files
- JSON data
- Dictionaries and arrays
- Gameplay databases
- Item definitions
- Ability definitions
- Character definitions
- Enemy configurations
- Runtime data management

#### State Management
- Character state machines
- Combat state machines
- Game state machines
- Animation state synchronization
- State transitions
- State validation
- State persistence
- State restoration

### Animation and Gameplay Integration
- Animation state integration
- AnimationTree programming
- Blend spaces
- Animation state machines
- Animation transitions
- Root motion integration
- Inverse kinematics integration
- Animation events
- Animation callbacks
- Procedural animation
- Physics-based animation
- Hit reactions
- Combat animation synchronization
- Animation blending
- Animation interruption
**Blender responsibilities**
- Import character rigs
- Validate skeleton compatibility
- Configure animation exports
- Validate bone hierarchies
- Prepare animation clips
- Verify root motion
- Troubleshoot animation imports

### Physics and Collision Programming
- Collision layers and masks
- Collision detection
- Collision resolution
- Raycasting
- Shape casting
- Physics queries
- Character movement physics
- Rigid body interactions
- Gravity systems
- Forces and impulses
- Projectile physics
- Trigger volumes
- Physics interpolation
- Physics tick management
- Collision debugging

### Camera and Controls
- Third-person camera
- First-person camera
- Top-down camera
- Camera following
- Camera smoothing
- Camera collision
- Camera transitions
- Camera shake
- Camera recoil
- Camera targeting
- Lock-on camera
- Camera constraints
- Mouse and controller input
- Input remapping
- Controller dead zones
- Input buffering

### Gameplay Feedback and Audio Integration
**REAPER**
- Prepare sound effects
- Edit gameplay audio assets
- Export audio files
- Organize sound libraries
- Normalize and process sound assets
**Godot**
- AudioStreamPlayer
- AudioStreamPlayer2D
- AudioStreamPlayer3D
- Audio buses
- Audio effects
- Spatial audio
- Footstep systems
- Combat sound events
- Dynamic audio triggers
- Audio state synchronization
**Gameplay feedback**
- Hit-stop
- Screen shake
- Damage indicators
- Visual feedback events
- Controller vibration
- Particle effect triggers
- Camera feedback
- Audio feedback synchronization

### Performance and Optimization
- CPU profiling
- GPU profiling
- Memory profiling
- Frame-time analysis
- Physics optimization
- Rendering optimization
- Object pooling
- Resource loading optimization
- Scene loading optimization
- Signal management
- Garbage collection awareness
- Allocation reduction
- Algorithm complexity
- Performance benchmarking
- Bottleneck identification

### Testing and Debugging
- Unit testing
- Integration testing
- Gameplay testing
- Regression testing
- Edge-case testing
- State transition testing
- Collision debugging
- Physics debugging
- AI behavior debugging
- Animation debugging
- Input debugging
- Error logging
- Runtime assertions
- Reproduction of bugs
- Debug visualization
- Automated gameplay tests

### Cross-Discipline Integration
- Gameplay Designer: Implement mechanics and gameplay rules
- Combat Designer: Implement combat mechanics and damage systems
- Systems Designer: Implement interconnected gameplay systems
- Level Designer: Implement traversal, triggers and level interactions
- AI Designer: Implement AI behavior and navigation
- UX/UI Designer: Connect gameplay data to interface
- Narrative Designer: Implement dialogue and narrative triggers
- Audio Designer: Integrate sound events and audio systems
- 3D Artist: Integrate models, rigs and animations
- Technical Artist: Integrate shaders, VFX and technical assets
- QA Tester: Investigate and resolve gameplay defects

### skills Directory Structure
Recommended modular organization for Claude Code:

### Standard Gameplay Programmer Workflow
1. **Analyze gameplay requirements**
   Interpret design documents, mechanics, specifications and acceptance criteria.
2. **Design technical implementation**
   Define architecture, data structures, dependencies and system interfaces.
3. **Implement gameplay systems**
   Write GDScript or C# and construct Godot scenes and nodes.
4. **Integrate assets**
   Connect Blender models, Krita textures, animations and REAPER audio.
5. **Validate functionality**
   Test gameplay behavior, edge cases, state transitions and system interactions.
6. **Debug and optimize**
   Investigate defects, profile performance and improve implementation.
7. **Document and maintain**
   Document architecture, APIs, dependencies and implementation decisions.

### Recommended Core skills
- 1: Godot Gameplay Architecture
- 2: GDScript and C# Programming
- 3: Player Controller Implementation
- 4: Character State Machine Development
- 5: Combat System Implementation
- 6: Interaction System Implementation
- 7: Gameplay Ability System
- 8: AI Behavior Implementation
- 9: Physics and Collision Implementation
- 10: Animation Integration
- 11: Gameplay Camera Development
- 12: Gameplay Data Architecture
- 13: Save and Load Systems
- 14: Gameplay Debugging and Testing
- 15: Performance Profiling and Optimization
- 16: Cross-Discipline Asset Integration
- 17: Technical Documentation
### Also: Gameplay Engineer (software)
Turn design rules into responsive, testable game behaviour.
- gameplay-mechanic-implementation-with-tuning: Implement a mechanic with data driven values, explicit states, input buffering and debug visualization so designers can tune feel without code changes. → Playable tunable mechanic
- gameplay-determinism-and-replay-debugging: Record inputs, random seeds and state hashes to reproduce intermittent gameplay bugs and catch order or frame rate dependence in recorded sessions. → Reproducible replay and fix
- gameplay-save-state-and-pause-correctness: Check that pause, checkpoint, reload and scene transitions restore timers, cooldowns, quest flags and spawned objects without duplication, soft locks or lost progress. → State restore test cases
uses: game studio/Gameplay Programmer, game studio/Combat Designer, game studio/Gameplay Testing
limits: Design intent and balance are decided by the designers; changes to save formats need a migration.
