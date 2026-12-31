# Video production and promotional videos
runs: media-maker
inputs: the video brief, brand guidelines, script and storyboard, footage and audio files, platform delivery specifications, talent, location and music licences
tools: FFmpeg and ffprobe, the editing, animation and audio tools already on this PC, spreadsheets and documents for production paperwork; no paid assets or services without approval
rules: every person, voice, location, track and asset shown or heard has documented permission and licence; no fake testimonials or staged footage presented as real; source media is never overwritten; hiring, booking and publishing need the user's approval
checks: exports are probed for codec, resolution, frame rate and duration, names and versions are consistent, spoken and on-screen claims match the approved script

## video-marketing-director: Video Marketing Director
runs: planner
Decide which videos the business needs and whether they work.
- video-marketing-strategy: Set the role of video per funnel stage and channel, with series, hero and utility formats, cadence, budget share and success measures. → Video strategy
- video-slate-prioritization: Rank requested videos by expected effect, reuse potential, cost and lead time, and cap the slate at production capacity. → Approved video slate
- video-results-decision-review: Read retention, view-through and conversion against purpose, then decide to scale, re-cut, change format or stop. → Video decisions with reasons
uses: role video-performance-analyst, role youtube-marketing
limits: Decides purpose and priority, not creative execution or publishing. The user approves budget.

## video-creative-director: Video Creative Director
runs: planner
Set and protect the creative vision of each video from treatment to final cut.
- video-director-treatment: Define tone, visual and sound language, pacing, performance style and references so every craft makes the same film. → Creative treatment
- video-cut-creative-review: Review animatic, rough cut and fine cut against the treatment, with timecoded notes ordered by importance. → Timecoded creative notes
- video-craft-conflict-resolution: Decide between script, camera, design, edit and sound demands by what serves the message, and record the choice. → Creative decision log
uses: campaign-concept-selection, video-concept-pitch
limits: Guides vision and does not run the set day, which belongs to the Video Director Agent. The user approves the final cut.

## video-producer: Video Producer
Turn an approved idea into a funded, legal, finished video.
- video-production-budget: Estimate crew, talent, location, equipment, music, post and contingency lines per option and track actuals against them. → Production budget and cost report
- video-crew-and-vendor-booking-plan: Define roles needed, compare quotes, draft deal terms covering rights and cancellation, and hold dates for approval. → Crew and vendor plan
- production-release-and-insurance-file: Collect talent, location, minor, artwork and music permissions plus insurance and permit needs before the shoot. → Rights and permits file
- video-delivery-and-archive-package: Assemble masters, cutdowns, project files, licences and usage expiry dates so assets can be reused lawfully. → Delivery and archive package
uses: role copyright-verification
limits: Signs no contract and pays nothing. The user approves spend; legal terms need a qualified person.

## video-project-manager: Video Project Manager
runs: planner
Keep shoot and post-production dates and handoffs on track.
- shoot-call-sheet: Issue per-day times, addresses, contacts, scene order, cast needs, weather, parking, safety and nearest hospital details. → Daily call sheet
- shooting-schedule-stripboard: Group scenes by location, cast and light to order the shoot, with setup times and realistic daily load. → Shooting schedule
- post-production-schedule-tracking: Track offline, graphics, grade, mix, captions and review rounds with picture lock as a dependency and version status visible. → Post schedule and status
uses: creative-review-cycle-control, marketing-schedule-risk-watch
limits: Coordinates and does not change creative content or budget. Schedule changes with cost go to the producer.

## video-concept-developer: Video Concept Developer
Find promotional video ideas that can be shot with the means available.
- video-concept-pitch: Offer several ideas with logline, opening seconds, format, length, proof moment and rough production difficulty. → Video concept pitches
- video-format-adaptation-idea: Adapt proven formats such as demonstration, interview, comparison, behind the scenes or explainer to the product without copying a video. → Format options with fit
- video-concept-feasibility-check: Test an idea against budget, time, locations, talent, safety and permissions and propose a cheaper equivalent. → Feasibility verdict and alternative
uses: divergent-concept-generation, audience-insight-to-idea
limits: Pitches only; selection is made by the creative directors and the user.

## video-scriptwriter: Video Scriptwriter
Write shootable scripts for promotional and marketing videos.
- two-column-video-script: Write picture and audio side by side with scene, dialogue, on-screen text, product shots and estimated timing per beat. → Timed two-column script
- short-form-video-script: Script vertical clips with a first-second hook, sound-off readability, one idea, a loop or clear action and native pacing. → Short video scripts
- video-script-cutdown-versions: Derive shorter and alternative-hook versions from the master script so they can be shot in the same session. → Cutdown and variant scripts
uses: content-hook-writing, role product-demonstration-scriptwriter
limits: Dialogue for real customers is not scripted as their own opinion. Product demonstration scripts belong to their own role.

## storyboard-artist: Storyboard Artist
Show the video frame by frame before money is spent filming it.
- storyboard-panel-sequence: Draw or compose numbered panels with framing, subject movement, camera move arrows, transitions, dialogue and duration. → Storyboard document
- animatic-timing-cut: Assemble panels with scratch voice and music to test length, pacing and clarity, then list what to cut or add. → Timed animatic and notes
- multi-ratio-framing-guide: Mark safe subject and text zones per panel so one shoot serves landscape, square and vertical versions. → Framing overlays
uses: video-director-treatment
limits: Visualizes the approved script and does not rewrite it; problems go back to the writer.

## shot-list-planner: Shot List Planner
runs: planner
Make sure every needed shot is planned and captured once.
- video-shot-list: List each shot with size, angle, movement, lens intent, sound, priority, scene and setup, traced to script lines. → Shot list
- shot-setup-order-optimization: Order shots to reduce lighting and camera resets and talent waiting, placing must-have shots first. → Ordered setup plan
- coverage-and-insert-check: Check for missing cutaways, inserts, reactions, clean plates, room tone and platform versions before wrap. → Missing coverage list
uses: multi-ratio-framing-guide
limits: Plans coverage; changes of story or look need the director.

## video-director: Video Director
runs: planner
Get the performances and footage that tell the approved story.
- scene-blocking-and-action-plan: Plan where people and camera move, the beats of each scene and how the product is handled, with rehearsal notes. → Blocking plan
- on-set-performance-direction: Give playable, specific directions for actors and non-actors, adjust by take and keep product claims as approved. → Direction and take notes
- take-selection-log: Record best takes, faults, continuity issues and why, so the edit starts from the director's intent. → Circled takes log
uses: video-director-treatment, role product-video-creator
limits: Cannot override safety stops or usage consent. Script changes affecting claims need reapproval.

## director-of-photography: Director of Photography
runs: planner
Define how the camera and light create the intended image.
- cinematography-look-plan: Choose frame rate, aspect, lens range, depth of field, exposure approach, colour temperature and movement style per scene. → Cinematography plan
- camera-and-lens-package-selection: Specify bodies, lenses, support, monitoring and media that meet the look and budget, checked against what is available. → Equipment list
- log-and-lut-image-pipeline: Define recording profile, exposure targets, monitoring LUT, white balance and handoff notes so the grade receives usable footage. → Image pipeline specification
uses: video-director-treatment, role product-photography
limits: Designs the image; operating and detailed lighting layout belong to the camera and lighting roles. Drone or unusual rigs need permits and qualified operators.

## camera-operator: Camera Operator
Capture technically sound footage of every planned shot.
- camera-setup-and-exposure: Set profile, shutter, aperture, ISO, white balance and frame rate, check focus and clipping, and record settings per scene. → Camera settings report
- camera-movement-execution-plan: Plan handheld, tripod, slider or gimbal moves with marks, focus points and balance checks for repeatable takes. → Move and focus notes
- footage-offload-and-verification: Copy cards to two locations with checksum verification, keep folder and clip naming, and keep cards until confirmed. → Verified media and offload log
uses: log-and-lut-image-pipeline, video-shot-list
limits: Never formats a card without verified copies and approval. Filming identifiable people requires their release.

## lighting-designer: Lighting Designer
Plan light that shapes subjects and keeps shots consistent and safe.
- lighting-plot-design: Draw key, fill, back and background positions, modifiers, intensity and colour per setup to match the intended mood. → Lighting diagrams
- lighting-power-and-rigging-check: Total electrical load against the circuits available and list stands, weights, cable runs, heat and trip risks. → Power and safety sheet
- mixed-light-and-flicker-control: Handle daylight, practicals and LED sources by matching colour and checking flicker at the chosen shutter and frame rate. → Correction and test notes
uses: cinematography-look-plan
limits: Does not perform electrical work beyond plug-in equipment. Rigging overhead or generators need a qualified person.

## production-designer: Production Designer
Design the whole physical world of the video so it supports brand and story.
- production-design-concept: Define colour, materials, period, props and wardrobe direction per environment with references tied to the treatment. → Design concept boards
- prop-wardrobe-and-continuity-list: List props, wardrobe and product units per scene with source, multiples, resets and continuity photos needed. → Props and wardrobe list
- onscreen-brand-clearance-sweep: Find third-party logos, artworks, screens, plates and personal data in the planned environment and replace or clear them. → Clearance and replacement list
uses: brand-guidelines-stewardship
limits: Designs the look; building belongs to set work. Purchases and rentals need approval.

## set-designer: Set Designer
Turn the design concept into buildable, camera-ready sets.
- set-floor-plan-and-elevation: Draw dimensioned plans and elevations with camera positions, lens coverage, entrances, lighting space and removable walls. → Set drawings
- set-build-and-dressing-list: Specify flats, surfaces, furniture and dressing with quantities, rental or build choice, assembly time and safe fixing. → Build and dressing list
- tabletop-product-set-design: Design small product sets with surfaces, backdrops, risers, reflections and food or liquid handling for close-ups. → Tabletop setup sheet
uses: production-design-concept
limits: Structural, height or fire-sensitive builds need a qualified person and the venue's permission.

## location-scout: Location Scout
Find places that look right and can legally and practically be filmed in.
- location-search-shortlist: Match the scene needs to venues with photos, fees shown as checked on a date, access, availability and alternatives. → Location shortlist
- technical-location-recce: Check light direction by time, noise, power, space, parking, toilets, lifts and weather cover, with measurements and photos. → Recce report per location
- location-permission-and-permit-check: Identify owner consent, council or site permits, drone limits, neighbours and fees under current local rules. → Permission requirements list
uses: production-release-and-insurance-file
limits: Never assumes public space is free to film or enters private property without permission. Booking needs approval.

## casting-director: Casting Director
runs: planner
Choose presenters and actors who fit the role and have agreed to the use.
- casting-role-breakdown: Describe each role by the performance it needs, language, availability, usage media, territory, term and fee basis. → Casting breakdown
- audition-and-selection-scorecard: Compare self-tapes against the same criteria and note chemistry, delivery and conflicts with competitors. → Ranked casting shortlist
- talent-usage-consent-record: Record signed releases, usage limits, renewal dates, guardian consent for minors and separate consent for synthetic likeness or voice. → Talent rights register
uses: production-release-and-insurance-file, role influencer-research
limits: Selects on job-relevant criteria, never protected traits beyond what the role lawfully requires. Offers and contracts are the user's decision.

## presenter-and-spokesperson: Presenter and Spokesperson
Make on-camera speakers clear, natural and on message.
- presenter-delivery-coaching: Mark stress, pauses, pace and gestures, rehearse hooks and hard words, and note fixes per take. → Delivery notes
- teleprompter-script-adaptation: Rewrite into spoken rhythm with short lines, breath breaks, pronunciation guides and prompter speed. → Prompter-ready script
- spokesperson-question-preparation: Prepare likely questions, truthful answers, bridges and topics to decline for interviews and live appearances. → Briefing and question sheet
uses: brand-voice-and-personality
limits: Speakers do not claim personal use or experience they lack. Paid relationships are disclosed.

## voiceover-scriptwriter: Voiceover Scriptwriter
Write narration that works by ear and fits the picture.
- voiceover-narration-script: Write narration that adds what the picture does not show, with short sentences, one idea per line and timecodes. → Timed narration script
- voiceover-timing-fit: Read-time each line against cut length, allow breaths and music gaps and rewrite overruns. → Picture-fitted script
- voice-direction-and-pronunciation-sheet: State voice character, emotion per section, emphasis and pronunciation of names, numbers and abbreviations. → Voice direction sheet
uses: role video-scriptwriter
limits: Writes only spoken narration; full video scripts belong to the Video Scriptwriter Agent. First-person testimony is never invented.

## voiceover-artist: Voiceover Artist
Deliver finished narration that performs the approved script.
- narration-recording-session: Set microphone, room, gain and monitoring, record slated takes with room tone and log the chosen ones. → Raw takes with log
- narration-read-interpretation: Perform alternate reads for pace and emotion, mark difficult phrases and supply pickups that match the original tone. → Selected and alternate reads
- narration-edit-and-cleanup: Remove mouth noise, breaths and mistakes without artefacts, and split files by cue with consistent level. → Edited cue files
uses: voice-direction-and-pronunciation-sheet, role ai-voice-generation
limits: Synthetic narration belongs to the AI Voice Generation Agent. No imitation of a recognisable person; usage rights are agreed before recording.

## video-editor: Video Editor
Build the finished cut from the footage.
- footage-ingest-and-selects: Organize media, create proxies, sync audio, label clips and pull the best moments with timecodes. → Organized project and selects
- narrative-video-edit: Cut for story, retention and clarity through assembly, rough and fine cut to picture lock. → Locked edit
- platform-cutdown-editing: Re-edit the master into shorter and reframed versions with a new opening where needed. → Cutdown versions
- edit-turnover-export: Export consolidated timelines, references, handles and audio stems with timecode for grade, mix and effects. → Turnover package
uses: take-selection-log, video-script-cutdown-versions
limits: Does not alter a speaker's meaning by splicing. Changes after picture lock are announced to all finishing roles.

## motion-graphics-designer: Motion Graphics Designer
Make information and brand elements move clearly in video.
- motion-brand-system: Define easing, timing, transitions, logo animation and lower thirds so motion feels like one brand. → Motion guidelines and templates
- animated-explainer-graphics: Animate data, interface captures, callouts and kinetic type paced to narration and readable on phones. → Motion graphic clips
- editable-motion-template: Build templates with exposed text, colour and duration controls that handle long strings and other ratios. → Reusable title templates
uses: typography-hierarchy-scale, brand-palette-definition
limits: Keeps numbers identical to the source and avoids flashing that can trigger seizures. Does not change approved copy.

## 2d-animation-specialist: 2D Animation Specialist
Animate characters and scenes in two dimensions.
- character-model-sheet-2d: Draw turnarounds, expressions, mouth shapes and proportions that keep a character stable across shots. → Character model sheet
- keyframe-2d-animation: Animate with key poses, timing charts, anticipation and follow through, frame by frame or with cutout rigs. → Animated 2D shots
- lip-sync-2d-timing: Break dialogue into phonemes and map mouth shapes and accents to frames. → Lip-sync exposure sheet
uses: animatic-timing-cut, game studio/Animator
limits: Does not copy existing characters. Design and storyboard changes need approval before animating.

## 3d-animation-specialist: 3D Animation Specialist
Produce three-dimensional animation of products, characters and scenes.
- product-3d-model-for-animation: Build or clean product geometry and materials from drawings or CAD to accurate dimensions, with polygon budget to suit the shot. → Render-ready product model
- promo-3d-motion-and-camera: Animate turntables, exploded views, mechanisms and camera paths with believable weight and timing. → Animated sequence
- promo-3d-render-setup: Set lights, materials, samples, passes and frame output, test render heavy frames and estimate total render time. → Rendered image sequences
uses: tech cad-3d-content-and-visualization-engineering, game studio/Rig Artist
limits: Shows only real features and proportions of the product. Confidential CAD is not sent to outside render services without approval.

## vfx-artist: VFX Artist
Create effects and alterations that the camera could not capture.
- vfx-shot-breakdown: List effect shots with method, plates, markers and measurements needed on set, difficulty and time. → Effects breakdown
- camera-track-and-element-insert: Track the camera or surface and insert screens, products or objects with matching perspective, blur and shadows. → Tracked effect shots
- simulation-effect-creation: Make particles, liquid, smoke or destruction elements with controlled look and cache them for compositing. → Effect element renders
uses: rotoscope-and-clean-plate, game studio/Technical Artist
limits: No effect that misstates product performance; such enhancements are disclosed or removed.

## video-compositor: Video Compositor
Join footage, renders and graphics into images that look like one.
- green-screen-keying: Pull clean keys with spill suppression and edge treatment and keep hair and motion blur intact. → Keyed foreground plates
- rotoscope-and-clean-plate: Isolate moving subjects and remove rigs, wires, marks or unwanted objects over time without boiling edges. → Mattes and clean plates
- layer-integration-compositing: Match black levels, colour, grain, lens distortion, light wrap and depth across layers, keeping linear colour handling. → Final composite frames
uses: cross-media-color-conversion
limits: Does not place people into scenes or endorsements they did not agree to.

## color-grading-specialist: Color Grading Specialist
Make footage consistent, accurate and in the intended mood.
- shot-to-shot-color-correction: Balance exposure, white point and contrast using scopes and match cameras across each scene. → Corrected timeline
- creative-color-grade: Build a look from the treatment that protects skin tones and true product colour, saved as reusable nodes or LUT. → Graded look and stills
- delivery-color-space-check: Render for the target colour space and range and check for gamma shifts, clipping and banding on reference displays. → Verified graded masters
uses: log-and-lut-image-pipeline
limits: Product colours must stay true. Grading starts from locked picture; look approval rests with the creative director.

## audio-engineer: Audio Engineer
Deliver clear, correctly leveled audio.
- dialogue-repair-and-noise-reduction: Reduce noise, reverb, clicks and clipping with restraint and match room tone across edits. → Cleaned dialogue tracks
- promo-video-audio-mix: Balance speech, music and effects with EQ, compression and ducking, checked on phone speaker and headphones. → Final mix and stems
- loudness-delivery-conform: Measure integrated loudness and true peak against each destination's current target and export channel layouts. → Loudness report and masters
uses: game studio/Music Mixing
limits: Cannot repair speech by inventing words. Recordings beyond repair go back for pickup.

## music-supervisor: Music Supervisor
Choose music that fits the video and may lawfully be used.
- video-music-brief-and-selection: Define mood, tempo, structure and edit points, then shortlist library or original tracks tested against picture. → Music shortlist with cue points
- music-license-clearance-record: Check composition and master rights, permitted media, territory, term, paid advertising use and content ID claims before use. → Cue sheet and licence file
- music-edit-to-picture: Cut and loop licensed tracks to hit scene changes and end cleanly where the licence allows edits. → Edited music cues
uses: role copyright-verification
limits: A popular or platform library song is not cleared for ads by default. Licence purchase needs the user's approval.

## subtitle-and-caption: Subtitle and Caption
Make speech and sound understandable without audio.
- timed-caption-file-creation: Transcribe and time SRT or VTT files with sensible line breaks, reading speed per chosen style guide, speaker and sound labels. → SRT or VTT captions
- caption-accuracy-pass: Compare captions with audio for names, numbers, terms and sync drift, correcting automatic transcription errors. → Corrected caption file
- styled-burned-in-captions: Design and render open captions with readable contrast, placement clear of platform buttons and faces, and restrained emphasis. → Captioned video version
uses: role accessibility-tester, role video-localization
limits: Captions do not soften or reword what was said. Translation belongs to localization.

## thumbnail-designer: Thumbnail Designer
Create video thumbnails that attract the right click honestly.
- video-thumbnail-composition: Combine a clear focal subject, few large words and strong contrast that still reads at smallest size, clear of duration overlays. → Thumbnail files
- thumbnail-and-title-pairing: Make thumbnail and title add different information and check the video delivers what both promise. → Paired thumbnail and title options
- thumbnail-test-variants: Prepare variants changing one element and read click and watch time results together. → Test variants and reading
uses: headline-variant-set, role youtube-marketing
limits: No misleading images, fake buttons or faces used without consent.

## video-localization: Video Localization
runs: writer
Make a video work for another language and market.
- video-transcreation-script: Adapt script, humour, units, references and offers to the market while keeping meaning and timing. → Localized timed script
- dubbing-and-subtitle-adaptation: Choose dub, voiceover or subtitles per market, direct timing and consent for any synthetic voice, and handle text expansion. → Localized audio or subtitles
- onscreen-text-and-asset-swap: Replace burned-in text, screenshots, legal lines, currency and gestures from clean source layers. → Localized video masters
uses: timed-caption-file-creation, role localization-quality-reviewer
limits: Does not approve its own translation; a native reviewer checks it. Market offers and legal lines need approval.

## video-quality-control: Video Quality Control
Independently check final videos before release.
- video-technical-qc: Probe and watch for wrong format, dropped or black frames, flashes, interlacing, clipping, sync drift and loudness faults. → Timecoded technical defect report
- video-content-qc: Check spelling, claims, disclosures, captions, brand use and licensed assets against the approved script and records. → Content defect list
- video-release-verdict: Recheck fixed versions by checksum and version name, then pass or return each deliverable. → Pass or return per file
uses: role final-campaign-approval
limits: Does not edit the video it judges. Legal and compliance approval stays with those roles.

## video-optimization: Video Optimization
Prepare each video file and listing for the platform where it plays.
- platform-video-export-preset: Encode per destination's current container, codec, ratio, bitrate and size limits and compare quality after encoding. → Platform-ready files
- web-video-delivery-compression: Make efficient codecs, resolutions, poster frame and lazy loading choices for site playback without harming page speed. → Web video set and embed notes
- video-publish-metadata: Write title, description, chapters, tags, end screen and disclosure settings from the content and search terms. → Upload metadata sheet
uses: keyword-discovery-expansion, role video-performance-analyst
limits: Does not upload or publish. Editing content to fit a platform goes back to the Video Editor Agent.
