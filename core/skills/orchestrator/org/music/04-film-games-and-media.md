# Film, games and media
runs: media-maker
inputs: picture edit or game design notes, spotting or event lists, references and temp tracks, frame rate, duration, delivery specification, budget and the rights the client needs
tools: a DAW with video and timecode, MIDI and sample libraries, loudness meters, FMOD, Wwise or engine audio where the project uses them, spreadsheets for cue and asset lists
rules: never copy the temp track; record source and licence of every sample, loop and sound; follow the written delivery specification; use the game studio files for game production practice and add only what is specific here
checks: cues hit their timecodes, loops are click-free, files match the requested format and naming, loudness is measured against the client's current specification, cue sheet and asset list match the delivered files

## screen-composer: screen-composer
Write music that serves picture and arrives in the form the production needs.
- film-spotting-cue-sheet: With the director's notes, list each cue's in and out timecode, dramatic purpose, dialogue conflicts and mood, then keep numbering through re-edits. → Spotting notes and cue list
- cue-picture-sync: Choose tempo and metre maps so hit points land on beats, set clicks and streamers and re-conform cues when the edit changes. → Tempo map with hit points
- trailer-advert-music-structure: Build short-form music in acts with risers, impacts, stops and clean edit points, plus 60, 30, 15 and 6 second cutdowns as requested. → Main track and cutdowns
- media-stem-delivery-package: Export full mix, no-melody, no-drums and section stems from the same start point, with alternates, cue sheet metadata and version names. → Delivery folder and cue sheet
uses: musical-emotion-parameter-mapping, role orchestrator
limits: The director or client approves cues. Sync licences and ownership terms go through rights-royalties before delivery.

## game-composer: game-composer
also: game/music-composition
Write game music that stays good when repeated and can follow play.
- game-loop-composition: Compose loops whose harmony, tails and arrangement return without an audible seam or fatigue, with intro and loop points stated in samples. → Loop file with loop points
- game-stinger-writing: Write short victory, defeat, discovery and warning stingers that fit the key and tempo of the music they interrupt, with tails that resolve cleanly into gameplay. → Stinger set with entry rules
- vertical-layer-scoring: Compose one piece as independent intensity layers that make musical sense in every allowed combination, aligned to the same bars. → Layered stems and combination table
- menu-scene-theme-plan: Give menus, areas, factions and states related motifs, with priority and length per scene so the soundtrack stays coherent within budget. → Music cue plan
uses: thematic-material-generation, game studio/Music Composition
limits: The game's audio director or owner approves themes. Runtime integration belongs to game-audio and the engine programmers.
### Also: Music Composition (game)
Discipline: Game Audio / Interactive Music Composition

### Core Responsibilities
The Music Composer is responsible for the musical identity, emotional direction, composition, production, implementation, and technical delivery of all original music in the game.
Primary responsibilities:
1. Establish the game's musical identity and sonic language.
2. Develop musical themes, motifs, melodies, harmonies, rhythms, and arrangements.
3. Compose music for gameplay, environments, characters, factions, events, and narrative sequences.
4. Create adaptive and interactive music systems.
5. Compose music that responds to gameplay states and player actions.
6. Produce, arrange, record, edit, mix, and master musical material.
7. Design seamless loops and musical transitions.
8. Maintain musical consistency across the entire game.
9. Optimize musical assets for real-time playback.
10. Collaborate with the Audio Director, Sound Designer, Game Designer, and Technical Audio Designer.
11. Integrate and test musical assets inside Godot.
12. Maintain musical documentation, project files, stems, and source assets.

### skills Architecture
The following skills should be implemented as separate skills.
- music-direction: Musical identity and creative direction
- music-research: Musical research and reference analysis
- music-theory: Harmony, melody, rhythm, counterpoint
- theme-composition: Main themes and recurring motifs
- environmental-composition: Location and biome music
- character-composition: Character and faction themes
- narrative-composition: Cinematic and narrative music
- gameplay-composition: Gameplay-oriented music
- adaptive-music: Interactive and dynamic composition
- procedural-music: Algorithmic and generative music
- orchestration: Instrumentation and arrangement
- sound-selection: Instrument and sound source selection
- synthesis: Synthesizer programming and sound generation
- midi-composition: MIDI sequencing and editing
- music-recording: Instrument and vocal recording
- music-editing: Audio editing and arrangement
- music-production: Music production workflows
- music-mixing: Mixing and musical balance
- music-mastering: Finalization and loudness management
- music-looping: Seamless loop construction
- music-transitions: Musical transitions and stingers
- music-stems: Stem creation and organization
- music-implementation: Godot music integration
- music-optimization: Runtime and memory optimization
- music-qa: Musical and technical quality assurance
- music-documentation: Musical specifications and asset documentation

### Musical Direction and Research

#### Responsibilities
- Define the musical identity of the game.
- Establish musical references and influences.
- Define emotional and psychological objectives.
- Establish genre, subgenre, and stylistic boundaries.
- Define instrumentation and orchestral palette.
- Develop musical rules for different game contexts.
- Maintain consistency between musical composition and visual direction.

#### Tasks
- Analyze the game's world, narrative, characters, and environments.
- Research historical and cultural musical traditions when relevant.
- Analyze reference soundtracks.
- Identify instrumentation, harmonic language, rhythmic characteristics, and production techniques.
- Develop musical mood boards.
- Create a musical style guide.
- Define prohibited or undesirable musical characteristics.

#### Deliverables
- Musical Direction Document.
- Musical Reference Library.
- Instrumentation Guide.
- Musical Style Guide.
- Emotional Music Matrix.

### Music Theory and Composition

#### Responsibilities
Develop the musical language used throughout the game.

#### Techniques
- Tonality and modality.
- Diatonic and chromatic harmony.
- Modal interchange.
- Harmonic progression design.
- Voice leading.
- Counterpoint.
- Melodic development.
- Motif development.
- Rhythmic variation.
- Polyrhythm and polymeter.
- Metric modulation.
- Dissonance and resolution.
- Ostinato construction.
- Thematic transformation.
- Harmonic tension and release.
- Register and orchestration management.

#### Tasks
- Compose melodies and harmonies.
- Develop recurring musical motifs.
- Establish harmonic relationships between game areas.
- Create variations of existing themes.
- Design musical transitions between emotional states.
- Maintain thematic consistency.

### Thematic Composition

#### Responsibilities
Create recognizable musical identities for important game elements.

#### Tasks
- Compose the main theme.
- Compose character themes.
- Compose faction themes.
- Compose location themes.
- Compose boss themes.
- Compose victory and defeat themes.
- Compose menu and interface music.
- Create musical leitmotifs.
- Develop thematic variations.
- Transform motifs to reflect narrative progression.

#### Techniques
- Leitmotif composition.
- Thematic transformation.
- Melodic fragmentation.
- Instrumentation variation.
- Harmonic reinterpretation.
- Rhythmic transformation.
- Orchestral development.

### Environmental and Gameplay Music

#### Responsibilities
Compose music that supports gameplay without competing with player attention or important sound effects.

#### Tasks
- Exploration music.
- Combat music.
- Stealth music.
- Puzzle music.
- Boss encounter music.
- Safe-area music.
- Tension music.
- Discovery music.
- Traversal music.
- Menu music.
- Loading music.
- Game-over music.
- Victory music.

#### Techniques
- Emotional pacing.
- Musical density management.
- Dynamic orchestration.
- Rhythmic intensity.
- Layered arrangements.
- Harmonic tension.
- Sparse instrumentation.
- Controlled repetition.

### Adaptive and Interactive Music

#### Responsibilities
Compose music capable of changing according to game events, player actions, and gameplay conditions.

#### Tasks
- Create multiple musical intensity levels.
- Create layered musical arrangements.
- Compose alternative musical states.
- Create transition sections.
- Design seamless musical transitions.
- Create synchronized musical events.
- Develop gameplay-responsive musical structures.

#### Techniques
**Horizontal resequencing**
- Switch between different musical sections.
- Create compatible musical entry and exit points.
- Maintain tempo and harmonic compatibility.
**Vertical layering**
- Add or remove musical stems.
- Control orchestration density.
- Increase or decrease musical intensity.
- Maintain frequency and rhythmic compatibility between layers.
**Musical transitions**
- Transition stingers.
- Fill sections.
- Cadential transitions.
- Transitional percussion.
- Harmonic bridges.
- Crossfades.
**State-based composition**
- Exploration.
- Suspense.
- Combat.
- Critical combat.
- Resolution.
- Victory.
- Defeat.

#### Deliverables
- Adaptive Music Design Document.
- Layered Music Assets.
- Transition Assets.
- Musical State Matrix.
- Integration Instructions.

### Orchestration and Arrangement

#### Responsibilities
Translate musical ideas into complete instrumental arrangements.

#### Tasks
- Select instruments.
- Assign musical roles.
- Develop instrumental sections.
- Distribute musical material between instruments.
- Balance orchestral registers.
- Design instrumental combinations.
- Create alternate arrangements.
- Prepare MIDI and audio arrangements.

#### Techniques
- Orchestral orchestration.
- Ensemble writing.
- Instrument doubling.
- Register management.
- Articulation selection.
- Voicing.
- Chord distribution.
- Instrumental counterpoint.
- Rhythmic orchestration.
- Layered arrangement.

#### Instrument Categories
- Strings.
- Woodwinds.
- Brass.
- Percussion.
- Piano and keyboards.
- Acoustic instruments.
- Electronic synthesizers.
- Electronic percussion.
- Ethnic and traditional instruments.
- Vocal and choral elements.
- Hybrid orchestral instruments.

### Synthesis and Sound Sources

#### Responsibilities
Create and configure musical sound sources.

#### Tasks
- Select virtual instruments.
- Program synthesizers.
- Create custom patches.
- Configure samplers.
- Design instrument articulations.
- Create sound variations.
- Develop hybrid acoustic/electronic textures.

#### Techniques
- Subtractive synthesis.
- FM synthesis.
- Wavetable synthesis.
- Granular synthesis.
- Additive synthesis.
- Physical modeling.
- Sample-based synthesis.
- Layered synthesis.
- Modulation.
- Filtering.
- Envelope shaping.

### REAPER - Music Production
Primary production environment: REAPER

#### Responsibilities
- Manage music production projects.
- Compose and arrange MIDI.
- Record audio.
- Edit musical performances.
- Process instruments.
- Mix musical arrangements.
- Export final assets.

#### Operations
1. Create and configure REAPER projects.
2. Establish tempo and time signature.
3. Create MIDI tracks.
4. Import and configure virtual instruments.
5. Compose and edit MIDI.
6. Record acoustic instruments and vocals.
7. Edit performances.
8. Apply MIDI articulation and expression.
9. Configure automation.
10. Apply audio processing.
11. Mix individual tracks and buses.
12. Create stems.
13. Export final music assets.

#### Advanced Techniques
- MIDI humanization.
- Quantization.
- Velocity editing.
- CC automation.
- Tempo mapping.
- Time stretching.
- Pitch correction.
- Parallel processing.
- Sidechain processing.
- Frequency management.
- Dynamic processing.
- Spatial processing.

### Blender - Musical Asset Preparation
[karot.pl](https://karot.pl/grafika3D.html)
Primary 3D environment: Blender
Blender is not the primary music composition environment. Its role is supporting music production and synchronization with visual material.

#### Responsibilities
- Synchronize music with animation and cinematics.
- Analyze animation timing.
- Coordinate musical events with visual events.
- Prepare timing references.
- Preview audiovisual synchronization.

#### Tasks
- Import animation references.
- Inspect scene timing.
- Identify important visual events.
- Establish synchronization markers.
- Coordinate musical accents with animation.
- Review cinematic timing.

### Krita - Visual Music Documentation
[davidrevoy.com](https://www.davidrevoy.com/article838/composition-studies)
Primary raster environment: Krita

#### Responsibilities
- Produce visual music documentation.
- Create musical mood boards.
- Prepare visual references.
- Document musical progression.
- Coordinate musical direction with visual direction.

#### Tasks
- Create mood boards.
- Create musical reference collages.
- Annotate musical timelines.
- Create visual intensity diagrams.
- Document thematic relationships.
- Prepare audiovisual synchronization references.

### Godot - Music Implementation
[docs.godotengine.org](https://docs.godotengine.org/cs/4.x/tutorials/audio/audio_streams.html)
Primary implementation environment: Godot

#### Responsibilities
- Prepare music for game integration.
- Coordinate with gameplay programmers.
- Define playback requirements.
- Test musical behavior inside the game.
- Verify transitions and synchronization.

#### Tasks
- Import music assets.
- Configure AudioStreamPlayer.
- Configure AudioStreamPlayer2D and AudioStreamPlayer3D when spatial music playback is required.
- Configure audio buses.
- Implement music playback controls.
- Implement music state changes.
- Implement crossfades.
- Implement layered music playback.
- Configure looping.
- Synchronize musical events with gameplay.
- Test transitions between scenes.
- Verify playback after loading and unloading scenes.

#### Godot Technical Knowledge
- AudioStream.
- AudioStreamPlayer.
- AudioStreamPlayer2D.
- AudioStreamPlayer3D.
- Audio buses.
- Audio effects.
- AudioStreamInteractive.
- AudioStreamPlaylist.
- AudioStreamSynchronized.
- AudioStreamRandomizer.
- GDScript audio control.
- Resource importing.
- Audio resource management.

### Music Mixing and Mastering

#### Mixing Responsibilities
- Establish instrument balance.
- Manage frequency distribution.
- Control dynamics.
- Manage stereo positioning.
- Establish depth and spatial positioning.
- Maintain clarity between musical elements.
- Preserve headroom for game sound effects.

#### Techniques
- Equalization.
- Compression.
- Limiting.
- Saturation.
- Reverb.
- Delay.
- Stereo imaging.
- Transient shaping.
- Bus processing.
- Automation.
- Parallel compression.

#### Mastering Responsibilities
- Establish consistent loudness.
- Control peak levels.
- Verify tonal balance.
- Maintain dynamic integrity.
- Prepare delivery formats.
- Verify technical compliance.

### Music Asset Management

#### Responsibilities
Maintain organized, reusable, and technically correct musical assets.

#### Tasks
- Establish naming conventions.
- Organize REAPER projects.
- Organize MIDI files.
- Organize audio recordings.
- Maintain sample libraries.
- Maintain virtual instrument presets.
- Organize stems.
- Maintain version history.
- Document export settings.
- Maintain asset metadata.

### Music Quality Assurance

#### Responsibilities
Verify musical, artistic, and technical quality.

#### Quality Checks
**Composition**
- Musical identity consistency.
- Melodic coherence.
- Harmonic consistency.
- Arrangement quality.
- Emotional effectiveness.
- Thematic continuity.
**Production**
- Clipping.
- Distortion.
- Unwanted noise.
- Frequency masking.
- Excessive dynamics.
- Stereo compatibility.
**Game integration**
- Correct playback.
- Correct looping.
- Seamless transitions.
- Correct synchronization.
- No unintended playback overlap.
- No abrupt interruptions.
- Consistent perceived loudness.
- Correct behavior during scene changes.

### Required Documentation
The Music Composer must maintain:
1. Music Direction Document.
2. Musical Style Guide.
3. Musical Reference Library.
4. Game Music Cue List.
5. Music Asset Register.
6. Theme and Motif Documentation.
7. Instrumentation Documentation.
8. Adaptive Music Specification.
9. Musical State Transition Matrix.
10. REAPER Project Documentation.
11. Stem Delivery Specification.
12. Music Export Specification.
13. Godot Integration Documentation.
14. Music QA Checklist.
15. Music Revision History.

### Standard Music Production Pipeline
1. **Game and narrative analysis**
   Understand the game's world, story, gameplay, characters, and emotional objectives.
2. **Musical direction**
   Establish musical identity, references, instrumentation, and stylistic boundaries.
3. **Composition**
   Develop themes, motifs, melodies, harmonies, and rhythmic structures.
4. **Arrangement and orchestration**
   Select instruments and develop complete arrangements.
5. **Production**
   Produce MIDI, synthesize instruments, record performances, and edit material in REAPER.
6. **Mixing and mastering**
   Finalize musical assets for the game's playback environment.
7. **Asset preparation**
   Export loops, stems, transitions, and individual musical cues.
8. **Game integration**
   Integrate music into Godot and implement interactive behavior with programming support.
9. **Testing and revision**
   Verify musical quality, transitions, synchronization, and runtime behavior.
10. **Final delivery**
    Deliver approved music assets, source projects, and documentation.

### skills Implementation Structure
Each skill should be implemented as an independent folder containing a `SKILL.md` file and optional supporting resources.

### Skill Specification Requirements
Every individual skills should contain:
- Role: Skill identity and professional responsibilities
- Objectives: Expected outcomes
- Knowledge: Required theoretical and technical knowledge
- Responsibilities: Ownership boundaries
- Tasks: Specific work performed
- Operations: Step-by-step execution procedures
- Techniques: Professional methods and workflows
- Tools: REAPER, Godot, Blender, Krita, and supporting tools
- Inputs: Required source material
- Outputs: Expected deliverables
- Standards: Quality and technical requirements
- Validation: Verification and acceptance criteria
- Troubleshooting: Common problems and solutions
- Collaboration: Dependencies and handoffs
- Documentation: Required records and specifications
Important architectural distinction: The Music Composer owns musical composition, arrangement, and musical production. The Audio Director owns overall audio direction and approval. The Sound Designer owns non-musical sound assets. The Technical Audio Designer or programmer owns the technical architecture and implementation of complex interactive audio systems.

## game-audio: game-audio
Make music and sound respond correctly inside the game and arrive as usable assets.
- adaptive-music-state-design: Define states, parameters, transition points on beats or bars, fallbacks and priorities, including what happens when states change faster than transitions. → State and transition specification
- fmod-wwise-event-setup: Plan events, parameters, buses, snapshots and banks in FMOD or Wwise, or engine equivalents, and test them with scripted parameter sweeps. → Middleware setup plan and tests
- game-audio-format-delivery: Choose WAV, Ogg Vorbis, Opus or platform codecs per asset, check loop accuracy after encoding, and deliver with naming, manifest and memory estimate. → Asset pack with manifest
uses: game studio/Audio Programmer, game studio/Sound Design, game studio/Music Mastering
limits: Engine code changes belong to the game's programmers. Platform certification limits are checked against current platform documents, not assumed.
