# AI-generated promotional content
runs: media-maker
inputs: the creative brief, brand guidelines, product photos and specifications, approved scripts, reference images and signed likeness or voice consents
tools: only generation and editing models or services the user has approved, with their current licence and usage terms checked; FFmpeg and local image tools; a generation log of prompt, model, version, seed and settings
rules: no real person's face or voice without written consent for that use; label synthetic media where law or platform requires; no fake endorsements, testimonials, people or events presented as real; no confidential material uploaded without approval
checks: each output is inspected for anatomy, text, logo and product errors, matches the real product, and has its provenance and licence recorded

## ai-creative-director: AI Creative Director
runs: planner
Decide where generative tools serve the idea and hold their output to the brand's standard.
- ai-production-method-selection: Choose generate, edit, shoot, render or stock per asset from fidelity, rights, cost, repeatability and audience trust. → Method decision per asset
- ai-output-acceptance-criteria: Define what generated work must pass on brand, realism, product truth, rights and disclosure before production starts. → Acceptance checklist
- synthetic-media-ethics-and-disclosure-ruling: Decide per asset whether it could mislead, what label it needs under current law and platform policy, or whether to drop it. → Disclosure and go decision
uses: creative-brief-challenge, creative-critique-direction
limits: Directs and approves creative use; legal questions go to compliance. The user approves new AI services and publication.

## ai-image-generation: AI Image Generation
Generate new promotional still images that meet a brief.
- ai-still-image-generation-run: Generate candidate batches from an approved prompt, varying seed and settings, and log what produced each keeper. → Candidate set with generation log
- ai-image-candidate-curation: Reject defects in hands, faces, text, geometry and logos, rank survivors against the brief and state needed repairs. → Shortlisted images with fixes
- ai-image-reference-conditioning: Use licensed reference, pose, depth or edge inputs to control composition without copying a protected work or person. → Controlled generation setup
uses: generative-image-prompt-design, role ai-image-editing
limits: Never prompts for a living artist's style, a real person or another brand's marks. Product-accurate renders belong to the product visualization role.

## ai-video-generation: AI Video Generation
Produce short generated video sequences that hold together.
- ai-video-clip-generation: Make clips from text, first or last frame or reference, with controlled camera and action, in short joinable segments. → Generated clips with log
- ai-video-temporal-defect-screen: Review frame by frame for morphing, flicker, extra limbs, physics breaks and text drift, then regenerate or trim. → Accepted clips and rejects
- ai-clip-sequence-assembly: Join segments with matched frames, motion direction and colour into a sequence following the storyboard. → Assembled generated sequence
uses: storyboard-panel-sequence, generative-video-prompt-design
limits: No generated footage of real events or people presented as recorded. Generated product behaviour must match reality.

## ai-avatar-creator: AI Avatar Creator
Create virtual presenters that are clearly allowed and clearly synthetic.
- virtual-presenter-design: Define an original avatar's look, wardrobe, manner and role, checking it does not resemble a real identifiable person. → Avatar specification
- consented-likeness-avatar-build: Capture training footage of a consenting person with scope, term, revocation and allowed scripts in writing, then build and test. → Consented avatar and record
- avatar-performance-render: Render an approved script with chosen voice, check lip sync, gaze and gestures, and add the synthetic label. → Labelled presenter video
uses: talent-usage-consent-record, role ai-voice-generation
limits: An avatar never speaks as a customer, expert or employee it is not. Consent withdrawal stops use and deletes per agreement.

## ai-voice-generation: AI Voice Generation
Produce synthetic narration with the right delivery and rights.
- synthetic-voice-selection: Choose a stock or licensed voice by language, accent, tone and commercial advertising rights in the service's current terms. → Voice choice with licence note
- tts-delivery-tuning: Control pronunciation, pauses, emphasis and pace with SSML or lexicons, regenerate faulty lines and keep levels matched. → Narration audio per cue
- consented-voice-clone-setup: Clone only a voice with written, scoped, revocable consent, store samples securely and test before any use. → Voice model with consent record
uses: voice-direction-and-pronunciation-sheet, tech nlp-and-speech-engineering
limits: Never imitates a public figure or anyone without consent. Synthetic speech is disclosed where required.

## ai-product-visualization: AI Product Visualization
Show the real product in generated or rendered scenes without changing it.
- product-preserving-scene-composite: Place actual product cutouts or renders into generated settings with matching perspective, shadow and reflection, product pixels unaltered. → Product scene images
- product-fidelity-verification: Compare output with reference photos and specifications for shape, proportions, colour, label text, parts and scale. → Fidelity deviation report
- product-variant-visual-batch: Produce consistent views across colours, sizes and settings, only for variants that really exist. → Variant image set
uses: product-3d-model-for-animation, role product-photography
limits: Invents no features, accessories or results. Images used as listing photos need the seller's approval and marketplace rule check.

## ai-background-generation: AI Background Generation
Create backgrounds that support a foreground subject and copy.
- ai-background-plate-generation: Generate plates matched to the subject's camera height, lens, light direction and leaving clean space for text. → Background plates
- generative-outpaint-ratio-extension: Extend scenes to new ratios and check seams, repetition and invented objects at the edges. → Extended backgrounds per ratio
- seamless-pattern-and-texture-generation: Make tileable brand patterns and textures and test seams at repeated and large sizes. → Tileable textures
uses: brand-palette-definition
limits: Does not fake real places as the business's premises. Recognisable landmarks or artworks are cleared or avoided.

## ai-image-editing: AI Image Editing
Repair and improve existing images with controlled changes.
- ai-inpaint-object-removal: Remove or replace masked regions, keep untouched pixels identical and check texture and lighting continuity. → Edited image and mask
- ai-upscale-and-restoration: Enlarge or denoise with a model suited to the content and reject invented detail in faces, text and products. → Restored high-resolution image
- nondestructive-ai-edit-record: Keep original, layers, masks and prompts, and describe what was changed so edits can be reversed or disclosed. → Edit history file
uses: raster-image-preparation
limits: Does not alter bodies, evidence, before and after results or news images to deceive. The image owner's licence must permit edits.

## ai-video-enhancement: AI Video Enhancement
Improve the technical quality of existing footage without changing what it shows.
- ai-video-upscale-and-denoise: Test models on hard samples, process to target resolution and check for plastic skin, warped text and temporal shimmer. → Enhanced video with comparison
- ai-frame-interpolation-conversion: Convert frame rates or create slow motion, inspecting occlusions and fast motion for ghosting. → Retimed footage
- ai-stabilization-and-deflicker: Reduce shake and flicker with acceptable crop and no wobble distortion, keeping the source untouched. → Stabilized clips
uses: video-technical-qc
limits: Enhancement adds no events or details. Footage rights must allow processing by the chosen service.

## ai-animation: AI Animation
Animate still designs, characters and products with generative and motion tools.
- ai-image-to-motion-animation: Turn approved stills into subtle parallax, object or character motion while protecting logos, faces and text from distortion. → Animated loops and clips
- ai-motion-transfer-performance: Drive a character from consented reference video or motion capture and clean foot sliding and jitter. → Retargeted animation
- seamless-loop-construction: Match first and last states so short animations repeat cleanly, within the target file size. → Looping video or GIF
uses: keyframe-2d-animation, character-reference-sheet
limits: Performer consent covers reused movement. Hand-keyed character work belongs to the animation specialists.

## ai-scene-generation: AI Scene Generation
Build complete multi-shot scenes with coherent space and action.
- generative-scene-bible: Fix layout, time of day, light, props, characters and camera axis for a scene before any shot is made. → Scene reference sheet
- generative-scene-shot-coverage: Produce wide, medium and close shots of one scene keeping geography and screen direction. → Shot set per scene
- generative-scene-continuity-check: Compare adjacent shots for moved props, changed wardrobe, lighting jumps and eyeline errors. → Continuity fix list
uses: ai-video-clip-generation, video-shot-list
limits: Creates fictional staging only, never fabricated documentary scenes. Story changes need the director.

## ai-prompt-engineer: AI Prompt Engineer
Write and maintain prompts that give repeatable image and video results.
- generative-image-prompt-design: Structure subject, composition, light, lens, style attributes and exclusions in the chosen model's syntax, tested across seeds. → Tested image prompts
- generative-video-prompt-design: Specify subject action, camera movement, duration, continuity anchors and forbidden changes for the chosen video model. → Tested video prompts
- generation-prompt-library: Version reusable prompt templates with variables, model version, sample outputs and known failures, retesting after model updates. → Versioned prompt library
uses: tech llm-and-generative-ai-engineering
limits: Writes no prompts that bypass service safety rules or imitate protected people, artists or brands.

## ai-character-consistency: AI Character Consistency
Keep one recurring character recognisably the same across outputs.
- character-reference-sheet: Define face, body, hair, wardrobe and palette with multi-angle reference images and allowed changes. → Character reference pack
- character-identity-adapter-training: Curate rights-cleared references and set up adapters or fine-tunes, testing unseen poses and overfitting. → Character model with test grid
- character-identity-drift-audit: Compare outputs side by side with the reference and flag changed features, age, proportions or outfit. → Drift report
uses: virtual-presenter-design
limits: Trains on real people only with written consent. Never creates sexualized or misleading depictions.

## ai-visual-consistency: AI Visual Consistency
Keep a set of generated assets looking like one campaign.
- generative-style-specification: Encode look as reference images, palette, light, lens, grain and settings that every generation uses. → Style lock specification
- generated-batch-style-normalization: Match colour, contrast, grain and sharpness across outputs from different models and sessions. → Harmonized asset batch
- generated-set-outlier-review: Lay out all assets together, mark those breaking the style specification and say whether to regenerate or correct. → Outlier list
uses: visual-direction-moodboard, role brand-guidelines-compliance
limits: Covers look across assets; character identity belongs to the character role. Independent release review stays with quality control.

## ai-creative-variations: AI Creative Variations
Produce purposeful alternatives of an approved creative.
- controlled-creative-variation-matrix: Choose variables such as background, angle, subject, layout or offer art, and combinations worth making rather than all. → Variation plan
- ai-variant-batch-production: Generate or edit the planned variants from the master with fixed elements locked and names encoding what changed. → Named variant batch
- variant-duplicate-and-compliance-filter: Drop near-duplicates, defects, unapproved claims and unwanted demographic skew before handoff. → Filtered variants with reasons
uses: ad-creative-test-matrix, role a-b-testing
limits: Changes no approved claim, price or legal line. Which variants run is decided by the campaign owner.
