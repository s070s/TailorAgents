# Game Programmer/Engineer
runs: implementer

## multiplayer-programmer: Multiplayer Programmer
also: software/multiplayer-engineer
- Game engine: Godot 4.x
- Scripting: GDScript, C#

### Multiplayer Architecture and Networking
- multiplayer-architecture: Client-server architecture, peer-to-peer architecture, authoritative server design, network topology
- godot-multiplayer-api: Godot MultiplayerAPI, MultiplayerPeer, MultiplayerSpawner, MultiplayerSynchronizer
- network-architecture: Network layers, communication protocols, network abstraction, modular networking
- server-authority: Server authority, client authority, ownership, authoritative game state
- network-protocols: UDP, TCP, ENet, WebSocket, WebRTC, packet communication
- network-session-management: Session creation, joining, leaving, reconnection, session lifecycle

### Multiplayer Gameplay Systems
- player-network-replication: Player synchronization, movement replication, state synchronization
- networked-gameplay: Multiplayer interactions, shared gameplay state, networked mechanics
- networked-physics: Physics synchronization, collision replication, rigid-body authority
- networked-entities: Networked spawning, despawning, entity ownership, entity lifecycle
- multiplayer-interactions: Interactions between players, objects, NPCs and environmental elements
- multiplayer-inventory: Shared inventories, item ownership, pickups, drops and transfers
- multiplayer-combat: Networked attacks, hit validation, damage authority, combat synchronization
- multiplayer-animation: Animation synchronization, animation states, remote player presentation

### Synchronization and Replication
- state-synchronization: Synchronizing game state between network peers
- transform-replication: Position, rotation, scale and transform replication
- network-interpolation: Smooth remote entity movement and state interpolation
- network-extrapolation: Predicting entity movement between received updates
- client-side-prediction: Predicting local player movement and interactions
- server-reconciliation: Correcting client predictions against authoritative server states
- lag-compensation: Handling network latency during competitive interactions
- snapshot-interpolation: Snapshot buffering, interpolation and remote entity updates
- network-delta-compression: Transmitting state differences instead of complete states
- network-tick-management: Network tick rates, simulation updates and synchronization intervals

### Multiplayer Communication
- rpc-communication: Remote Procedure Calls, RPC modes, authority checks
- network-messaging: Message structures, serialization, deserialization
- network-events: Networked events, event dispatching, event ordering
- network-channels: Reliable and unreliable channels, channel separation
- network-packet-management: Packet construction, transmission, reception and processing
- network-serialization: Serializing game objects, states and gameplay data
- network-bandwidth-optimization: Bandwidth allocation, packet reduction, update frequency
- network-reliability: Packet loss, retransmission, message ordering and delivery guarantees

### Multiplayer Sessions and Lobby Systems
- multiplayer-lobby: Lobby creation, discovery, joining and leaving
- matchmaking: Player matching, matchmaking rules and queues
- multiplayer-rooms: Room management, player limits, room states
- player-session-management: Player connections, disconnections and session persistence
- multiplayer-ready-check: Ready states, match preparation and player confirmation
- game-session-lifecycle: Starting, pausing, ending and restarting multiplayer sessions
- multiplayer-party-system: Party creation, invitations, membership and party management
- multiplayer-relay-services: Relay networking and NAT traversal integration

### Dedicated Servers and Backend Integration
- dedicated-server-development: Headless Godot servers, server builds, server execution
- server-management: Server lifecycle, configuration and resource management
- game-server-deployment: Server deployment, hosting and environment configuration
- backend-integration: HTTP APIs, backend services and game-server communication
- player-authentication: Authentication, identity verification and session tokens
- player-persistence: Persistent player data, progression and saved multiplayer state
- database-integration: Database communication, player records and session information
- server-orchestration: Server allocation, scaling and instance management

### Network Security and Anti-Cheat
- network-security: Secure communication, trust boundaries and attack-surface reduction
- server-side-validation: Validating player actions and gameplay requests
- rpc-security: RPC permissions, authority validation and input restrictions
- anti-cheat-architecture: Server-side anti-cheat principles and suspicious behavior detection
- input-validation: Validating network inputs and rejecting malformed data
- rate-limiting: Request limits, RPC frequency restrictions and abuse prevention
- session-security: Session validation, authentication and authorization
- data-integrity: State consistency, integrity checks and tampering prevention

### Multiplayer Performance and Optimization
- network-performance-profiling: Network profiling, latency measurements and packet analysis
- bandwidth-profiling: Measuring bandwidth consumption and network traffic
- network-optimization: Reducing network overhead and improving communication efficiency
- interest-management: Replicating relevant entities based on player visibility and proximity
- network-culling: Controlling which objects receive network updates
- multiplayer-scalability: Supporting increasing numbers of players and network entities
- server-performance: CPU, memory, physics and networking optimization
- network-latency-analysis: Measuring round-trip time, jitter and packet loss

### Multiplayer Testing and Debugging
- multiplayer-testing: Testing multiple clients and multiplayer scenarios
- network-simulation: Simulating latency, jitter, packet loss and disconnections
- network-debugging: Diagnosing synchronization and communication failures
- replication-debugging: Diagnosing incorrect replicated states and ownership
- connection-debugging: Diagnosing connection failures and reconnection problems
- multiplayer-automated-testing: Automated multiplayer integration and regression tests
- server-client-testing: Testing dedicated servers and client-server interactions
- network-telemetry: Logging, monitoring and collecting network metrics

### Godot Multiplayer Editor and Project Integration
- godot-multiplayer-editor: Configuring Godot multiplayer project settings
- godot-enet-integration: Configuring and using ENetMultiplayerPeer
- godot-webrtc-integration: WebRTC multiplayer communication
- godot-websocket-integration: WebSocket-based multiplayer communication
- godot-multiplayer-spawner: Configuring MultiplayerSpawner and spawning authority
- godot-multiplayer-synchronizer: Configuring MultiplayerSynchronizer and replicated properties
- godot-multiplayer-debugger: Using Godot debugging and profiling tools
- godot-dedicated-server: Creating and configuring headless server exports
- godot-network-scene-management: Managing networked scenes, scene transitions and multiplayer spawning

### Cross-Discipline Integration
These skills connect multiplayer programming with the other production disciplines.
- blender-networked-character-integration: Preparing characters, rigs, collision models and multiplayer-ready assets
- blender-networked-physics-integration: Preparing physics objects and collision configurations
- krita-multiplayer-ui-assets: Preparing lobby, matchmaking, player status and connection UI graphics
- godot-multiplayer-ui-integration: Implementing lobby interfaces, player lists, connection indicators and HUD synchronization
- reaper-networked-audio-integration: Designing multiplayer audio event integration and synchronized audio triggers
- multiplayer-audio-synchronization: Coordinating audio events, timing and playback across networked clients
- multiplayer-animation-integration: Connecting Blender animation assets with replicated gameplay states

### Recommended skills Directory

### Required SKILL.md Structure
```
---
name: multiplayer-architecture
description: >
  Designs and implements multiplayer game architecture
  for Godot projects. Use when developing networked
  gameplay, client-server systems, or multiplayer infrastructure.
---

# Multiplayer Architecture

## 1. Role
Define the skill's technical responsibility.

## 2. Responsibilities
List the systems and components owned by this skill.

## 3. Tasks
List implementation and maintenance tasks.

## 4. Technical Knowledge
Document relevant networking concepts and Godot APIs.

## 5. Operations
Describe concrete implementation procedures.

## 6. Techniques
Document applicable networking techniques and patterns.

## 7. Godot Integration
Describe relevant Godot nodes, classes, signals and APIs.

## 8. Implementation Workflow
Define the development sequence.

## 9. Testing and Validation
Define functional, integration and performance tests.

## 10. Debugging
Document diagnostic procedures and common failures.

## 11. Performance
Define performance considerations and optimization methods.

## 12. Security
Define authority, validation and security requirements.

## 13. Deliverables
Specify expected code, scenes, configurations and documentation.

## 14. References
Include official Godot documentation and relevant technical references.
```

### Official Technical References
- [Godot - High-level multiplayer](https://docs.godotengine.org/en/stable/tutorials/networking/high_level_multiplayer.html).
- [Godot - MultiplayerAPI](https://docs.godotengine.org/en/stable/classes/class_multiplayerapi.html).
- [Godot - MultiplayerSynchronizer](https://docs.godotengine.org/en/stable/classes/class_multiplayersynchronizer.html).
- [Godot - MultiplayerSpawner](https://docs.godotengine.org/en/stable/classes/class_multiplayerspawner.html).
- [Godot - Dedicated server export](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_dedicated_servers.html).
- [Godot - WebRTC](https://docs.godotengine.org/en/stable/tutorials/networking/webrtc.html).
- [Anthropic - Agent Skills documentation](https://docs.anthropic.com/en/docs/claude-code/skills).
Architecture recommendation: Prioritize server authority, Godot MultiplayerAPI, network replication, client-side prediction, server reconciliation, session management and multiplayer testing. These form the technical foundation for the remaining multiplayer systems.
### Also: Multiplayer Engineer (software)
Keep networked players in a consistent and fair world.
- netcode-model-selection-and-replication: Choose server authoritative, lockstep or rollback by genre and player count, then define replicated state, tick rate, snapshots, interest management and bandwidth budget. → Netcode design and replication
- client-prediction-and-lag-compensation: Implement prediction, reconciliation, interpolation and bounded server rewind, tested under latency, jitter and packet loss with visible correction metrics under bad networks. → Responsive networked movement
- network-cheat-surface-review: Check what clients can forge, see or replay, move authority and validation server side and rate limit messages that can crash or grief. → Cheat surface findings
uses: game studio/Multiplayer Programmer, role game-backend-engineer
limits: Anti-cheat data collection needs privacy approval; player sanctions are decided by operations.
