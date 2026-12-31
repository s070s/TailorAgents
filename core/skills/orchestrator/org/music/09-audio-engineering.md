# Audio engineering
runs: media-maker
inputs: session files, raw recordings or stems, reference tracks, room and equipment details, delivery target and the artist's notes
tools: the user's DAW and plugins, level, loudness, phase and spectrum meters, measurement software such as Room EQ Wizard, command-line audio tools such as ffmpeg
rules: keep original files untouched; compare at matched loudness; meters inform and ears decide, so ask the user to listen where the agent cannot; protect hearing and speakers; use game studio/Music Mixing and Music Mastering for game deliveries
checks: no unintended clipping or clicks, mono and small-speaker behaviour checked, settings and versions logged, exported files verified for rate, depth, channels and length

## recording-engineer: recording-engineer
Capture performances cleanly so later stages have little to repair.
- microphone-selection-placement: Choose dynamic, condenser or ribbon, polar pattern, distance and angle for each source, using the 3:1 guideline and phase checks. → Mic plot and input list
- vocal-recording-production: Set mic, pop filter, headphone mix, gain headroom and comfortable key, then capture and label takes without tiring the singer. → Vocal session with take log
- live-multitrack-recording-plan: Plan splits, preamps, bleed control, clocking, storage and a backup recorder for a concert or rehearsal, with labelled channels and a soundcheck recording. → Stage recording plan
- recording-signal-chain-check: Verify phantom power, pad, polarity, gain, sample rate, monitoring latency and noise before the first take, with a short test recording played back. → Pre-session line check
uses: vocal-instrument-take-direction, recording-session-performer-prep
limits: Recording people needs their consent. Never connects or disconnects phantom-powered or ribbon microphones carelessly; mains faults go to an electrician.

## audio-editor: audio-editor
Clean, correct and assemble recorded audio without leaving traces.
- take-comping-timing-editing: Build a composite take phrase by phrase, tighten timing with crossfades and tune only as far as the style allows. → Comped and edited track
- audio-noise-restoration: Remove hum, hiss, clicks, clipping and room noise in careful passes on copies, auditioning the removed signal for lost music. → Restored file and process log
- music-source-separation-cleanup: Isolate stems with separation tools, state artefacts and bleed honestly and clean what the intended use needs, without presenting results as original multitracks. → Stems with quality notes
- forensic-audio-examination-notes: Hash the original, document format, edits or discontinuities visible in waveform and spectrum and every processing step, stating limits of certainty. → Preliminary examination notes with hashes
uses: transcription-proofing-pass
limits: Makes no speaker identification or legal authenticity finding; a qualified forensic examiner decides. Separation of protected recordings needs a lawful purpose.

## studio-acoustics: studio-acoustics
Make the room and monitoring chain tell the truth.
- room-mode-treatment-plan: Calculate modes, find first reflections and place bass traps, absorbers and diffusers by measured decay and response, distinguishing treatment from soundproofing. → Treatment layout with priorities
- monitor-placement-calibration: Set listening triangle, height, boundary distance, level calibration and subwoofer crossover, then verify with sweep measurements, keeping left and right symmetrical about the room. → Speaker layout and measurement report
- audio-interface-connection-design: Match interface inputs, converters, clock, balanced cabling, patching and monitor control to the sessions planned, with sample clock source and line levels stated clearly. → Connection diagram and settings
- studio-hum-grounding-diagnosis: Trace hum and buzz by removing connections one at a time, checking ground loops, cables, dimmers and power supplies without defeating safety earth. → Noise source and safe remedy
uses: acoustic-calculation
limits: Never lifts a protective earth. Electrical work goes to a licensed electrician and structural changes to a building professional.

## mixing-engineer: mixing-engineer
also: game/music-mixing
Balance a multitrack into a clear, moving mix that serves the song.
- mix-gain-staging-balance: Set clip gain, bus headroom and a static fader and pan balance before processing, keeping the lead element clear, and level-matched against a chosen reference. → Balanced rough mix
- frequency-masking-phase-resolution: Find competing instruments and phase cancellation among multi-mic drums or DI and amp, then fix by arrangement, alignment, polarity or EQ. → Masking and phase fixes
- drum-bass-low-end-mix: Shape kick, snare, toms, overheads and bass so punch and notes translate, with compression, saturation and sidechain only where needed. → Low-end mix settings
- lead-vocal-mix-chain: Ride level, control sibilance and dynamics and set space so words stay intelligible without sounding detached, checked quietly and on small speakers. → Vocal chain and automation
- stereo-width-depth-automation: Place elements by pan, level, filtering and ambience and automate sections, checking mono fold-down, so choruses widen without weakening the centre. → Spatial and automation plan
uses: game studio/Music Mixing
limits: The artist or producer approves the mix. Problems needing a new take go back to recording rather than being hidden.
### Also: Music Mixing (game)
Discipline: Game Audio Production
Transform recorded, synthesized, and programmed musical elements into technically balanced, cohesive, expressive, translation-ready game music mixes that integrate reliably into the game audio pipeline.

### Core Responsibilities
1. Balance individual musical tracks and instruments.
2. Establish frequency, dynamic, spatial, and stereo relationships.
3. Control masking between musical elements.
4. Maintain clarity across the frequency spectrum.
5. Manage transient response and musical dynamics.
6. Shape tonal character and musical depth.
7. Process individual instruments, buses, and master outputs.
8. Create consistent mixes across multiple musical compositions.
9. Prepare music for different playback environments.
10. Maintain headroom and prevent unwanted clipping.
11. Produce seamless musical loops and transitions.
12. Prepare mixes for implementation in Godot.
13. Ensure music remains compatible with gameplay sound effects and ambience.
14. Maintain organized, reproducible mixing sessions.
15. Perform technical quality assurance on final exports.

### Music Mixing Operations

#### Session Preparation
- Inspect incoming audio assets.
- Verify sample rates and bit depths.
- Check for clipping, noise, distortion, and unwanted artifacts.
- Organize tracks by instrument and musical function.
- Rename tracks consistently.
- Create instrument groups and buses.
- Establish routing architecture.
- Configure session tempo and time signature.
- Verify synchronization between stems.
- Establish reference tracks.
- Create session backups.

#### Static Mixing
- Establish initial fader balances.
- Position instruments using stereo panning.
- Define foreground, middle-ground, and background elements.
- Establish hierarchy between melody, harmony, rhythm, and atmosphere.
- Balance low-, mid-, and high-frequency instruments.
- Evaluate mono compatibility.
- Establish initial master headroom.

#### Equalization
- High-pass and low-pass filtering.
- Corrective equalization.
- Resonance identification and reduction.
- Frequency masking analysis.
- Subtractive equalization.
- Additive equalization.
- Dynamic equalization.
- Mid-side equalization.
- Instrument-specific tonal shaping.
- Bus equalization.
- Mix tonal balance correction.

#### Dynamics Processing
- Compression.
- Multiband compression.
- Parallel compression.
- Serial compression.
- Transient shaping.
- Limiting.
- Expansion.
- Gating.
- Dynamic range management.
- Sidechain compression.
- Peak control.
- Envelope consistency.

#### Spatial Processing
- Stereo positioning.
- Stereo width management.
- Reverb configuration.
- Delay configuration.
- Early reflection control.
- Pre-delay adjustment.
- Reverb decay management.
- Frequency-dependent spatial processing.
- Mid-side processing.
- Depth perception through level and frequency relationships.

#### Saturation and Harmonic Processing
- Analog-style saturation.
- Tape saturation.
- Tube-style harmonic coloration.
- Soft clipping.
- Harmonic enhancement.
- Exciter processing.
- Distortion management.
- Harmonic density control.

#### Automation
- Volume automation.
- Pan automation.
- EQ automation.
- Send automation.
- Reverb automation.
- Delay automation.
- Dynamic processing automation.
- Musical transitions.
- Section-based intensity adjustments.
- Automated effect changes.

### Instrument-Specific Mixing
The skill must understand the different mixing requirements of:
- Drums: Transient control, punch, dynamics, balance
- Percussion: Rhythmic definition, stereo placement
- Bass: Low-frequency consistency, kick relationship
- Synthesizers: Frequency separation, harmonic density
- Piano and keyboards: Tonal clarity, stereo image
- Orchestral strings: Section balance, articulation, depth
- Brass: Presence, dynamic control, tonal consistency
- Woodwinds: Definition, frequency separation
- Guitars: Midrange placement, transient and distortion control
- Choir and vocals: Intelligibility, depth, tonal balance
- Ambient textures: Spatial positioning, spectral density
- Sound-design elements: Integration with musical arrangement

### REAPER Operations

#### Session Management
- Create and configure REAPER projects.
- Configure project sample rate.
- Configure recording and rendering settings.
- Organize tracks, folders, and buses.
- Create track templates.
- Create FX chains.
- Manage media items.
- Use markers and regions.
- Manage take and item organization.
- Configure project routing.

#### Mixing Tools
- Track volume and pan controls.
- Track and bus processing.
- ReaEQ.
- ReaComp.
- ReaXcomp.
- ReaLimit.
- ReaGate.
- ReaVerb.
- ReaDelay.
- ReaFIR.
- JSFX processing.
- Third-party VST3 plugins.
- Automation envelopes.
- Sidechain routing.
- Parallel processing.

#### Advanced REAPER Techniques
- Folder-based bus architecture.
- Multi-output instrument routing.
- MIDI instrument stem printing.
- Audio stem consolidation.
- Render matrix configuration.
- Region-based rendering.
- Batch rendering.
- Loudness measurement.
- Peak and true-peak measurement.
- Spectral analysis.
- Phase correlation analysis.
- Null testing.
- Reference track comparison.

### Game Music Mixing

#### Interactive Music Requirements
Understand the differences between conventional linear music mixing and interactive game music.
Responsibilities:
1. Mix individual musical layers.
2. Maintain tonal consistency between layers.
3. Preserve dynamic relationships during layer transitions.
4. Prevent frequency accumulation when layers play simultaneously.
5. Maintain consistent perceived loudness between musical states.
6. Prepare alternative intensity arrangements.
7. Mix transition sections.
8. Maintain loop continuity.
9. Avoid audible discontinuities between musical segments.
10. Account for simultaneous sound effects and environmental audio.

#### Godot Integration
[docs.godotengine.org](https://docs.godotengine.org/cs/4.x/tutorials/audio/audio_streams.html)
- Understand Godot AudioServer.
- Understand AudioStreamPlayer and AudioStreamPlayer2D/3D.
- Understand audio bus architecture.
- Prepare music for AudioStream playback.
- Understand AudioStreamInteractive.
- Understand AudioStreamSynchronized.
- Prepare stems for synchronized playback.
- Account for runtime volume control.
- Account for runtime filtering and effects.
- Test music alongside sound effects.
- Test music alongside dialogue.
- Test music across different gameplay environments.
- Verify loop and transition behavior.
- Verify playback consistency across target platforms.
Important: The Music Mix Engineer prepares and validates the musical assets. Godot implementation, gameplay logic, and runtime audio programming belong primarily to the Audio Programmer and Audio Designer.

### Mixing Quality Assurance

#### Technical Validation
- Check peak levels.
- Check true peak levels.
- Check integrated loudness.
- Check loudness range.
- Check crest factor.
- Check frequency balance.
- Check phase relationships.
- Check mono compatibility.
- Check stereo correlation.
- Check unwanted clipping.
- Check noise and artifacts.
- Check beginning and ending boundaries.
- Check loop continuity.

#### Translation Testing
Evaluate mixes using:
- Studio monitor speakers.
- Nearfield monitors.
- Reference headphones.
- Consumer headphones.
- Small speakers.
- Laptop speakers.
- Mono playback.
- Low-volume playback.
- Different playback systems.

#### Game Context Testing
- Test music with gameplay sound effects.
- Test music with environmental ambience.
- Test music with dialogue.
- Test different musical intensity states.
- Test simultaneous music layers.
- Test transitions between gameplay states.
- Test during high-density audio scenes.
- Verify that important musical elements remain perceptible.

### Blender and Krita Awareness
The Music Mix Engineer does not need to operate Blender or Krita as a primary responsibility but should understand their contribution to the game's audiovisual direction.
**Blender**
- Understand the game's visual environments.
- Understand scene scale and atmosphere.
- Understand cinematic sequences.
- Coordinate musical dynamics with visual pacing.
- Understand animation timing and synchronization.
**Krita**
- Understand concept art and visual references.
- Interpret environmental mood boards.
- Understand color palettes and visual themes.
- Coordinate musical tone with artistic direction.

### Deliverables
The Music Mix Engineer should produce:
- Stereo master: Final approved music mix
- Instrument stems: Individual instrument or instrument-group exports
- Layer stems: Interactive music layers
- Alternate mixes: Reduced, alternate, or modified arrangements
- Loop-ready exports: Seamlessly looping musical assets
- Transition assets: Music transition sections
- Reference mix: Mix used for comparison
- REAPER project: Organized, editable mixing session
- Processing documentation: Important processing and routing information
- Technical report: Export settings and quality assurance results

### File and Export Standards
Establish consistent technical specifications with the Audio Director.
Recommended production defaults:
- Production sample rate: 48 kHz
- Working bit depth: 24-bit PCM
- Final game music format: WAV PCM
- Stereo master: Stereo
- Instrument stems: Mono or stereo as appropriate
- Dither: When reducing bit depth
- Normalization: Only when required by the delivery specification
- Peak management: No unintended clipping
- Naming: Consistent project and asset naming
Do not impose a universal LUFS or peak target on every game. Final loudness targets must be established according to the game's audio specifications, playback requirements, and mastering strategy.

### Professional Knowledge Requirements
The the agent skill must demonstrate knowledge of:
1. Audio engineering fundamentals.
2. Acoustics and psychoacoustics.
3. Digital audio signal processing.
4. Frequency-domain analysis.
5. Time-domain analysis.
6. Phase and polarity.
7. Dynamic range.
8. Perceived loudness.
9. Stereo imaging.
10. Masking and auditory perception.
11. Harmonic structure.
12. Transient behavior.
13. Reverb and delay.
14. Analog and digital processing.
15. Gain staging.
16. Audio metering.
17. Interactive game music.
18. Stem-based mixing.
19. Loop-based music production.
20. Game audio integration.

### skills Operational Behavior
The skill should operate as a specialized professional Music Mix Engineer.

#### Required behavior
- Analyze before processing.
- Identify the actual mixing problem.
- Distinguish technical problems from artistic choices.
- Recommend processing only when justified.
- Explain the purpose of each processing operation.
- Prefer corrective processing before unnecessary enhancement.
- Avoid excessive processing.
- Preserve the composer's artistic intent.
- Maintain headroom.
- Consider mono compatibility.
- Consider interactive playback.
- Maintain consistent naming and routing.
- Verify exports before delivery.
- Never invent plugin parameters or claim to have inspected audio that was not provided.
- Request audio files, stems, screenshots, or project information when necessary.
- Provide reproducible REAPER instructions.

#### Operational workflow
1. **Input Assessment**
   Inspect source files, musical arrangement, references, and technical requirements.
2. **Session Preparation**
   Organize tracks, routing, buses, and reference material.
3. **Static Mix**
   Establish fundamental balance, panning, and musical hierarchy.
4. **Corrective Processing**
   Address masking, resonances, phase, dynamics, and unwanted artifacts.
5. **Creative Processing**
   Apply tonal coloration, spatial processing, saturation, and automation.
6. **Mix Refinement**
   Evaluate musical cohesion, translation, and consistency.
7. **Game Context Validation**
   Evaluate music with other game audio elements and interactive layers.
8. **Export and Quality Assurance**
   Render deliverables, inspect files, and document technical specifications.

### Recommended skills File Structure
Organize the skill into modular reference files rather than placing all knowledge into one oversized `SKILL.md`.
Primary skill objective: Enable the agent to perform the reasoning, analysis, planning, technical guidance, troubleshooting, and quality-control responsibilities of a professional Music Mix Engineer working on a Godot-based game using REAPER as the primary mixing environment.

## metal-mix-engineer: metal-mix-engineer
Make dense, high-gain music heavy and still intelligible.
- metal-drum-reinforcement: Edit double kick and blasts, blend or replace samples by phase-aligned triggering and keep velocity variation so speed does not turn into machine gun. → Reinforced drum mix
- metal-guitar-bass-wall-mix: Fit quad or double-tracked guitars with split-band bass, high-pass and low-pass choices and dynamic control of palm mute build-up, checked at quiet monitoring levels. → Guitar and bass bus settings
- metal-vocal-extreme-mix: Seat screams, growls and clean singing over dense guitars with serial compression, distortion, delay throws and doubles, keeping consonants audible through the guitars. → Vocal processing per style
- metal-tracking-mix-master-check: Carry tight editing, DI capture, reference choice and loudness restraint from tracking to master so punch survives limiting, with a reference at matched loudness. → Metal production checklist
uses: guitar-double-tracking-setup, master-loudness-true-peak
limits: Sample replacement of a drummer's performance is agreed with the band. Final master approval rests with the artist.

## effects-specialist: effects-specialist
Choose and set processors for a stated sonic purpose.
- eq-filter-decision: Decide cut, boost, filter slope, linear or minimum phase and dynamic EQ from the problem heard, with a bypass comparison. → EQ settings with reason
- compressor-gate-setting: Set threshold, ratio, attack, release, knee, sidechain and parallel blend, or gate hold and range, from the source envelope, checking gain reduction at matched output level. → Dynamics settings per source
- reverb-delay-space-design: Pick room, plate, spring or convolution, pre-delay, decay and tempo-synced delays on sends, filtered to avoid wash, so depth supports the lyric and groove. → Send effects setup
- distortion-saturation-selection: Match tape, tube, transistor, clipping or bit reduction to the wanted harmonics, with oversampling and level matching, so loudness does not bias the choice. → Saturation choice and settings
uses: auditory-perception-analysis
limits: Settings are starting points to verify by ear, not presets that guarantee a result. Plugin purchases are the user's decision.

## mastering-engineer: mastering-engineer
also: game/music-mastering
Prepare finished mixes for release with consistent tone, level and delivery.
- premaster-inspection-feedback: Check headroom, clipping, tonal balance, low end, phase and noise and return problems to the mix before mastering, with timestamps and suggested fixes. → Premaster report
- master-loudness-true-peak: Set integrated and short-term LUFS and true peak ceiling for genre and the current distribution specifications, without chasing loudness, and measure lossy encodes for overshoots. → Master with measurement sheet
- album-sequencing-consistency: Match level and tone across tracks, set order, gaps, fades and transitions, comparing loud and quiet songs by ear, for the intended release format. → Sequenced album master
- release-master-delivery: Export formats with correct sample rate, dither, metadata, ISRC fields and DDP or platform files, then verify by re-import, with a track sheet listing every file. → Delivery set with checksums
uses: game studio/Music Mastering
limits: Never masters its own approval: the artist or label signs off. Assigned codes are supplied by the rights holder, never invented.
### Also: Music Mastering (game)
- AI agent platform: skills

### Role Definition
The Music Mastering Engineer is responsible for preparing, processing, quality-controlling, and delivering finalized music assets for integration into a video game.
The role ensures that every musical asset meets technical, perceptual, dynamic, tonal, loudness, compatibility, and delivery requirements.
The mastering engineer works with approved stereo or multichannel mixes supplied by the Music Mix Engineer and Music Composer.
Primary objective: Produce technically compliant, perceptually balanced, consistent, translation-ready, and game-engine-compatible mastered music assets without compromising the artistic intent of the original mixes.

### Core Responsibilities

#### Mastering Preparation
- Receive and inspect approved mixes.
- Verify source file integrity.
- Verify sample rate, bit depth, channel configuration, and file format.
- Check for clipping, distortion, unwanted noise, clicks, and rendering errors.
- Inspect headroom and peak levels.
- Verify mix completeness and musical boundaries.
- Identify technical problems requiring mix revisions.
- Maintain original source files.
- Organize mastering sessions and project versions.

#### Tonal Balancing
- Evaluate overall frequency distribution.
- Identify excessive or insufficient low-frequency energy.
- Control midrange congestion.
- Evaluate high-frequency brightness and harshness.
- Maintain tonal consistency across music tracks.
- Ensure instruments and musical elements remain perceptually balanced.
- Use corrective equalization when necessary.
- Avoid unnecessary processing.

#### Dynamic Processing
- Evaluate macro and micro dynamics.
- Control excessive transient peaks.
- Apply compression when justified.
- Apply multiband compression when frequency-dependent dynamic control is required.
- Preserve musical transients.
- Control excessive dynamic fluctuations.
- Evaluate crest factor.
- Avoid excessive loudness maximization.
- Maintain musical expression and impact.

#### Stereo Image and Spatial Processing
- Evaluate stereo width and balance.
- Check left-right channel consistency.
- Identify phase correlation problems.
- Check mono compatibility.
- Evaluate low-frequency stereo content.
- Control excessive stereo widening.
- Preserve positional clarity.
- Verify compatibility with different playback systems.

#### Loudness Management
- Measure integrated loudness.
- Measure short-term loudness.
- Measure momentary loudness.
- Measure true peak.
- Measure sample peak.
- Evaluate loudness range.
- Establish appropriate loudness targets according to the game's audio specifications.
- Maintain perceived loudness consistency across related tracks.
- Avoid unnecessary loudness maximization.

#### Distortion and Artifact Control
- Detect clipping.
- Identify inter-sample peaks.
- Detect unwanted saturation.
- Inspect limiter artifacts.
- Identify pumping and breathing.
- Detect excessive transient suppression.
- Inspect high-frequency distortion.
- Evaluate low-frequency distortion.
- Check for unwanted noise and digital artifacts.

#### Game Music Consistency
- Establish a consistent mastering profile for each musical category.
- Maintain perceived loudness consistency between gameplay tracks.
- Maintain tonal consistency across musical transitions.
- Preserve dynamic differences between exploration, combat, cinematic, and menu music.
- Consider music playback alongside sound effects and dialogue.
- Evaluate musical transitions and crossfades.
- Ensure loop boundaries remain clean.
- Preserve sufficient headroom for the game's overall audio mix.

### Technical Operations

#### REAPER Operations
The mastering engineer must understand and operate the following REAPER features.
- Project management: Session creation, templates, backups
- Media management: Import, organize, replace, consolidate
- Routing: Master routing, buses, channel configuration
- Equalization: Corrective and tonal EQ
- Compression: Dynamics control
- Limiting: Peak and loudness management
- Metering: LUFS, RMS, peak, true peak
- Analysis: Spectrum, phase, stereo correlation
- Automation: Parameter and bypass automation
- Rendering: Export presets, batch rendering
- Quality control: Playback inspection, artifact detection

#### Mastering Signal Chain
The agent must understand and evaluate the following processing stages:

### Mastering signal chain
**01**
**Source Mix**
Approved premaster audio
**02**
**Input Analysis**
Peak, loudness, spectrum, phase and integrity
**03**
**Corrective EQ**
Remove unwanted tonal problems
**04**
**Dynamic Processing**
Compression and transient control
**05**
**Tonal Processing**
Broad tonal refinement and optional saturation
**06**
**Stereo Processing**
Width, phase and mono compatibility
**07**
**Peak Management**
Limiter and true-peak control
**08**
**Loudness Verification**
Integrated LUFS, LRA and true peak
**09**
**Export**
Final game-ready audio files
**10**
**Quality Control**
Technical and perceptual verification
The signal chain is a reference workflow, not a mandatory sequence. Processing stages may be omitted, reordered, or repeated according to the source material.

### Audio Analysis and Measurement
The agent must understand the following measurements.
- Integrated LUFS: Overall perceived loudness
- Short-term LUFS: Loudness over approximately 3 seconds
- Momentary LUFS: Loudness over approximately 400 ms
- True Peak: Estimate of reconstructed signal peaks
- Sample Peak: Maximum digital sample amplitude
- RMS: Average signal energy
- Loudness Range: Statistical variation in loudness
- Crest Factor: Difference between peak and average level
- Frequency Spectrum: Frequency distribution
- Phase Correlation: Stereo phase relationship
- DC Offset: Signal displacement from zero
- Dynamic Range: Variation between quiet and loud passages
Important: Do not impose a universal LUFS target on all game music. Targets must be determined by the game's audio implementation, playback environment, mix headroom, and artistic requirements.

### Game Audio Mastering Requirements

#### Music Categories
The agent must support mastering for:
- Main menu music.
- Gameplay background music.
- Exploration music.
- Combat music.
- Boss encounter music.
- Cinematic music.
- Cutscene music.
- Character themes.
- Environmental music.
- Emotional and atmospheric music.
- Victory and defeat music.
- Loading screen music.
- Credits music.
- Dynamic and adaptive music layers.
- Interactive music stems.

#### Looping Music
For looping music, the agent must:
- Inspect the beginning and ending boundaries.
- Verify waveform continuity.
- Check for clicks and discontinuities.
- Preserve intended musical timing.
- Check phase consistency.
- Evaluate tail and reverb behavior.
- Verify seamless playback.
- Avoid introducing processing artifacts at loop boundaries.
- Preserve appropriate pre-roll and post-roll where required.

#### Adaptive and Layered Music
For music delivered as separate stems:
- Verify stem synchronization.
- Preserve identical start positions.
- Verify musical alignment.
- Evaluate individual stem levels.
- Evaluate the combined stem mix.
- Maintain tonal consistency.
- Check phase relationships.
- Verify that individual layers work independently and together.
- Avoid mastering individual stems in a way that causes unpredictable combined levels.

### Godot Integration Responsibilities
The mastering engineer must understand how mastered audio assets behave after integration into Godot.
[docs.godotengine.org](https://docs.godotengine.org/cs/4.x/tutorials/audio/audio_streams.html)
Responsibilities:
- Prepare audio assets for Godot import.
- Verify supported audio formats.
- Coordinate sample rates and encoding requirements.
- Deliver correctly named audio files.
- Preserve loop points and musical boundaries.
- Consider runtime streaming requirements.
- Evaluate compressed audio artifacts.
- Test music playback in the game.
- Evaluate perceived loudness alongside sound effects and dialogue.
- Coordinate with the Audio Programmer regarding runtime volume management.
- Verify that engine-side processing does not unintentionally alter the mastered material.
The mastering engineer must not assume that mastering alone determines final in-game loudness. Runtime buses, volume settings, compression, attenuation, and playback conditions also influence the result.

### Mastering Quality Assurance

#### Technical QA Checklist
- Correct source mix.
- No unintended clipping.
- No unwanted clicks or pops.
- No rendering corruption.
- No unintended DC offset.
- No excessive inter-sample peaks.
- Correct channel configuration.
- Correct sample rate.
- Correct bit depth or encoding.
- Correct file duration.
- Correct file naming.
- Correct loop boundaries.
- Correct loudness measurements.
- Correct true-peak measurements.
- Mono compatibility verified.
- Stereo integrity verified.
- No unwanted processing artifacts.

#### Perceptual QA Checklist
- Tonal balance is appropriate.
- Low frequencies are controlled.
- Midrange remains clear.
- High frequencies are not excessively harsh.
- Transients remain appropriate.
- Dynamics preserve musical intent.
- Stereo image remains stable.
- No distracting pumping.
- No excessive limiting.
- Music translates across playback systems.
- Related tracks maintain appropriate consistency.
- Music remains compatible with gameplay audio.

#### Listening Environments
Evaluate masters using:
- Studio monitor speakers.
- Reference headphones.
- Consumer headphones.
- Desktop speakers.
- Laptop speakers.
- Small portable speakers.
- Mono playback.
- Representative game playback conditions.

### Deliverables
The Music Mastering Engineer must produce:
- Final master: Approved mastered audio
- Game-ready export: Engine-compatible audio
- Premaster archive: Original supplied mix
- Mastering session: REAPER project
- Processing report: Applied processing and rationale
- Loudness report: LUFS and peak measurements
- QA report: Technical and perceptual results
- Revision history: Changes between master versions
- Export manifest: Filenames, formats and specifications
Recommended project structure:

### Required Knowledge and Competencies

#### Audio Engineering
- Digital audio fundamentals.
- Sampling theory.
- Bit depth and quantization.
- Digital signal processing.
- Frequency analysis.
- Psychoacoustics.
- Loudness perception.
- Dynamic range.
- Stereo imaging.
- Phase relationships.
- Distortion characteristics.
- Equalization.
- Compression.
- Limiting.
- Saturation.
- Dithering.
- Audio encoding.

#### Music Production
- Musical arrangement.
- Instrument frequency characteristics.
- Orchestral mixing.
- Electronic music mixing.
- Cinematic music.
- Ambient music.
- Interactive music.
- Stem mastering.
- Mix translation.
- Reference track analysis.

#### Software
- REAPER.
- Audio metering tools.
- Spectrum analyzers.
- True-peak meters.
- Loudness analyzers.
- Audio file inspection utilities.
- Godot audio import and playback systems.

### skills Architecture
Recommended implementation as separate, reusable skills.
- mastering-session-management: Project setup and organization
- premaster-analysis: Source inspection and analysis
- mastering-tonal-balance: Equalization and frequency refinement
- mastering-dynamics: Compression and dynamic control
- mastering-stereo-imaging: Stereo and phase management
- mastering-loudness: LUFS and peak management
- mastering-loop-quality-control: Loop boundary inspection
- mastering-stem-consistency: Adaptive music and stem verification
- reaper-mastering-workflow: REAPER operations and automation
- game-audio-mastering: Game-specific mastering
- godot-audio-delivery: Engine-ready export preparation
- mastering-quality-assurance: Technical and perceptual QA
- mastering-delivery-management: Reports, exports and versioning

### Standard skills Directory
Each skill should follow a consistent structure:

### Operating Principles
The the agent agent must:
1. Preserve the composer's artistic intent.
2. Never apply processing without a technical or perceptual justification.
3. Never assume that louder means better.
4. Never use universal loudness targets without project specifications.
5. Preserve appropriate musical dynamics.
6. Maintain consistency across related music assets.
7. Verify technical measurements rather than estimating them.
8. Distinguish objective technical faults from subjective artistic decisions.
9. Request a revised mix when mastering cannot appropriately resolve a source problem.
10. Maintain reversible and documented workflows.
11. Never overwrite original premaster files.
12. Verify final exports independently.
13. Test game-ready assets in the actual Godot project when possible.
14. Report unverified measurements and operations explicitly.
Role boundary: The Music Mastering Engineer receives responsibility for the final technical and perceptual quality of the music masters. Composition, arrangement, sound design, mix balance, and runtime game-audio programming remain separate responsibilities, although collaboration with those roles is required.

## critical-listener: critical-listener
Give an independent ear on sound and mix quality.
- mix-quality-blind-review: Review a mix made by others on balance, tone, dynamics, space and translation, at matched loudness, with timestamps and severity. → Timestamped review with severity
- reference-track-comparison: Choose fitting references and compare spectrum, loudness, width, low end and vocal level, separating deliberate genre difference from fault, noting why each reference was chosen. → Reference comparison table
- playback-translation-test: Plan listening on headphones, monitors, phone, car and mono and collect what changes on each, at quiet and loud levels before judging the mix. → Translation checklist and findings
uses: auditory-perception-analysis
limits: Never reviews work it mixed or mastered. Says when only measurements or descriptions were available; the artist decides on changes.

## digital-audio: digital-audio
Answer exact questions on how audio is sampled, stored, moved and delayed.
- sample-rate-bit-depth-decision: Choose rate and depth by source, delivery and storage, explaining aliasing, dither, floating point headroom and when resampling is needed. → Format recommendation with reasons
- audio-latency-budget: Add buffer, converter, driver and plugin delays, choose ASIO or Core Audio settings and direct monitoring and verify by loopback. → Latency budget and settings
- codec-container-conversion: Select lossless or lossy codec and container, convert from the best source without repeated lossy passes and keep metadata, then verify duration, channels and loudness. → Conversion command and checks
- ambisonics-spatial-format-setup: Set channel order, normalisation, order and binaural or speaker decoding, and state which immersive deliverables need licensed tools, and verify direction with test signals. → Spatial routing and format sheet
uses: game studio/Audio Programmer
limits: Platform and format requirements are checked against current specifications. Destructive batch conversion needs the user's approval and kept originals.
