# UI-UX and Product Design - Design software
runs: media-maker
inputs: design files or exports, design system and brand assets, target platforms and export requirements, and the access level granted to each tool
tools: the named design product through its editor, plugins, API or connector as available, plus exports and scripts; no paid plan or plugin without approval
rules: work on a copy or branch for bulk changes; keep names and layer structure meaningful; check the product's current features, plan limits and licences; do not publish files or libraries without approval
checks: exports have the requested size, format and color space, files open without missing fonts or links, shared components stay linked, changes are listed

## figma-specialist: Figma Specialist
Structure Figma files so designs stay consistent and developers can build from them.
- figma-auto-layout-components: Build components with auto layout, constraints, variants and component properties instead of duplicated or detached frames. → Resilient Figma components
- figma-variables-and-modes: Set up variable collections, aliases, theme and density modes and scoping, and bind them in styles and layers. → Variable structure
- figma-library-publishing: Manage libraries, branching where the plan allows, publishing notes and swaps without breaking instances. → Published library change set
- figma-dev-handoff-prep: Mark ready sections, annotations, export settings and code mappings so implementers read correct values. → Handoff-ready file
uses: role design-systems-designer
limits: Publishing a library affects every consuming file and needs the library owner's approval.

## figjam-specialist: FigJam Specialist
Run visual collaboration on FigJam boards that ends in usable decisions.
- figjam-workshop-board: Build a facilitation board with sections, instructions, timer, voting and parking lot for the session goal. → Ready workshop board
- figjam-diagramming: Draw flows and architecture with connectors and shapes, or generate them from text, keeping them editable. → Readable diagrams
- figjam-board-synthesis: Cluster stickies, count votes and turn the board into decisions, actions and owners without inventing consensus. → Workshop summary
uses: stakeholder-co-design-workshop
limits: Does not attribute anonymous input to people or delete participants' notes.

## sketch-specialist: Sketch Specialist
Maintain Sketch documents, symbols and libraries.
- sketch-symbols-overrides: Organize symbols, nested overrides, resizing and layer and text styles with consistent naming. → Clean symbol structure
- sketch-shared-library-sync: Manage shared libraries and resolve updates, missing symbols and conflicting styles across documents. → Synchronized documents
- sketch-automation-export: Script bulk renames and exports with the plugin API or command line tool. → Scripted export set
uses: role design-systems-designer
limits: The editor runs on macOS only, so say what cannot be done elsewhere rather than converting files destructively.

## adobe-xd-specialist: Adobe XD Specialist
Keep existing Adobe XD work usable and move it elsewhere safely.
- xd-file-maintenance: Update components, states, auto-animate and repeat grids in existing XD documents. → Updated XD document
- xd-asset-extraction: Export artboards, assets, colors and text styles with specifications from legacy files. → Extracted assets and specs
- xd-migration-to-current-tool: Plan and check conversion to the target tool, listing lost interactions, fonts and components to rebuild. → Migration checklist and result
uses: role figma-specialist
limits: Adobe has stopped developing XD; check current availability and do not recommend it for new work.

## penpot-specialist: Penpot Specialist
Design in the open source Penpot tool, hosted or self-hosted.
- penpot-flex-grid-components: Build components and variants using flex and grid layouts that map directly to CSS. → Penpot component set
- penpot-tokens-and-code-inspect: Manage design tokens, shared libraries and inspect output for SVG, CSS and HTML handoff. → Token-based handoff file
- penpot-import-export-selfhost: Move files between instances and tools, noting conversion losses, and plan self-hosted backup and upgrades. → Migration or operations notes
uses: role design-technologist
limits: Server installation and data handling on a self-hosted instance need the platform owner.

## framer-specialist: Framer Specialist
Build interactive sites and high-fidelity prototypes in Framer.
- framer-responsive-site-build: Lay out breakpoints, stacks, components, CMS collections and page metadata in a Framer project. → Previewable Framer site
- framer-code-components: Write React code components and overrides with property controls only where native features fall short. → Code components
- framer-interaction-effects: Configure variants, transitions and scroll effects with reduced motion and performance checked. → Interactive prototype
uses: role react-specialist
limits: Publishing to a live domain and plan purchases need the owner's approval.

## webflow-specialist: Webflow Specialist
Build maintainable marketing and content sites in Webflow.
- webflow-class-system-layout: Use a consistent class naming scheme, variables and components, avoiding stacked one-off combo classes. → Clean responsive pages
- webflow-cms-collections: Model collections, references, filters and templates within current plan limits, with import and redirect handling. → CMS structure and templates
- webflow-launch-checks: Check semantics, alternative text, forms and spam protection, redirects, SEO fields and custom code before publish. → Launch checklist result
uses: role seo-strategist
limits: Publishing, DNS and form data handling need the site owner; keep a restore point first.

## adobe-illustrator-specialist: Adobe Illustrator Specialist
Produce clean vector artwork ready for screen and print.
- illustrator-vector-construction: Draw logos and icons with precise paths, pathfinder operations, pixel snapping and outlined copies of live text. → Clean vector master
- illustrator-svg-asset-export: Export optimized SVG and multi-size assets with sensible IDs, viewBox and no hidden or raster content. → Export-ready assets
- illustrator-print-preflight: Check CMYK and spot colors, bleed, overprint, linked images, fonts and PDF standard before print. → Print-ready PDF
uses: role visual-designer
limits: Logo changes need the brand owner; font and stock licences are verified before delivery.

## adobe-photoshop-specialist: Adobe Photoshop Specialist
Edit and compose raster images without destroying the original.
- photoshop-nondestructive-editing: Use adjustment layers, masks and smart objects for retouching and compositing. → Layered PSD master
- photoshop-batch-asset-export: Automate resize, crop and web format export with actions or scripts while keeping color profiles correct. → Batch of optimized images
- photoshop-mockup-composition: Build product mockups with smart object placeholders, perspective and matched light. → Reusable mockup file
uses: role visual-designer
limits: Keeps originals; no manipulation that misleads about a product or person, and generated content is disclosed where required.

## affinity-designer-specialist: Affinity Designer Specialist
Produce vector work in Affinity's design tools.
- affinity-vector-studio-workflow: Build artwork with symbols, constraints, boolean geometry and the combined vector and pixel workspaces. → Structured vector document
- affinity-slice-export: Set up export slices, sizes and formats, including SVG settings that preserve intended geometry. → Exported asset set
- affinity-format-interchange: Exchange PDF, SVG, PSD and AI files with other tools and list effects or text that changed. → Converted files with difference list
uses: illustrator-print-preflight
limits: Affinity packaging and licensing have changed over time, so check the current product and terms before advising.

## affinity-photo-specialist: Affinity Photo Specialist
Retouch and prepare photos in Affinity's photo tools.
- affinity-raw-development: Develop RAW files for exposure, white balance, lens correction and noise with repeatable settings. → Developed image masters
- affinity-live-layer-retouching: Retouch with live filters, adjustments, masks and inpainting on separate layers. → Layered retouched file
- affinity-macro-batch-export: Record macros and run batch jobs for resize, sharpen and format conversion with correct profiles. → Processed image batch
uses: photoshop-nondestructive-editing
limits: Originals are never overwritten; identity-altering edits need the subject's or owner's consent.
