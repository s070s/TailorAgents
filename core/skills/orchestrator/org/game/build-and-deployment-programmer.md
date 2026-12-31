# Game Programmer/Engineer
runs: implementer

## build-and-deployment-programmer: Build and Deployment Programmer
also: software/game-build-engineer
- Scripting: GDScript, C#, Python, Shell scripting
- Version Control: Git
- CI/CD: GitHub Actions
The following skills define the responsibilities, tasks, workflows, technical operations, and production techniques of a Build and Deployment Programmer.

### Build System Architecture
- Build Pipeline Architecture: Design automated build workflows for the complete game.
- Build Configuration Management: Maintain Debug, Development, Testing, and Release configurations.
- Build Automation: Automate repetitive compilation and packaging operations.
- Build Dependency Management: Manage external libraries, addons, plugins, and dependencies.
- Build Orchestration: Coordinate sequential and parallel build operations.
- Build Reproducibility: Ensure identical source revisions produce consistent builds.
- Build Optimization: Reduce build duration, resource consumption, and unnecessary operations.
- Build Validation: Verify that generated builds are complete and functional.

### Godot Export and Packaging
- Godot Export Configuration: Configure export presets and platform-specific settings.
- Export Templates Management: Install, maintain, and validate Godot export templates.
- Export Automation: Automate Godot command-line exports.
- Resource Packaging: Package scenes, scripts, textures, models, and audio.
- PCK and ZIP Packaging: Generate and manage Godot resource packages.
- Resource Import Validation: Verify imported assets and generated resource files.
- Export Preset Management: Maintain platform-specific export configurations.
- Headless Export Operations: Perform automated exports without the editor interface.
- Build Artifact Generation: Generate executable builds and distributable packages.

### Platform Deployment
- Windows Deployment: Package and validate Windows game builds.
- Linux Deployment: Configure Linux exports and distribution packages.
- macOS Deployment: Configure macOS exports, signing, and packaging.
- Android Deployment: Configure APK/AAB exports and Android-specific requirements.
- iOS Deployment: Manage iOS export requirements and Xcode integration.
- Web Deployment: Configure HTML5 exports and web hosting requirements.
- Platform Compatibility: Validate platform-specific functionality and dependencies.
- Cross-Platform Builds: Maintain consistent builds across supported platforms.
- Distribution Packaging: Prepare platform-appropriate release packages.

### Asset Pipeline Integration
- Blender Asset Integration: Automate the integration of 3D assets into Godot.
- Blender Export Automation: Manage automated FBX, glTF, and GLB export workflows.
- Krita Asset Integration: Organize and validate raster graphics used by the game.
- Texture Pipeline Validation: Validate texture dimensions, formats, compression, and import settings.
- REAPER Audio Integration: Manage exported sound effects, music, and audio assets.
- Audio Asset Validation: Validate audio formats, sample rates, bit depths, and file integrity.
- Asset Conversion Automation: Automate supported asset conversion operations.
- Asset Dependency Validation: Detect missing or incorrectly referenced assets.
- Asset Manifest Generation: Generate inventories of packaged game resources.
- Asset Pipeline Consistency: Maintain predictable asset-processing conventions.

### Continuous Integration and Delivery
- CI Pipeline Design: Design automated integration and build pipelines.
- GitHub Actions: Create and maintain workflow definitions.
- Automated Builds: Trigger builds following commits, pushes, and releases.
- Automated Testing: Execute automated tests during build processes.
- Build Matrix Configuration: Build multiple platforms and configurations.
- Artifact Uploading: Upload generated builds to artifact storage.
- Release Automation: Automate release preparation and publication.
- Deployment Automation: Automate deployment to distribution environments.
- Pipeline Monitoring: Monitor pipeline execution and failures.
- Pipeline Maintenance: Maintain and improve CI/CD workflows.

### Version Control and Release Management
- Git Integration: Integrate source control with build pipelines.
- Branch-Based Builds: Generate builds from designated branches.
- Git Tagging: Associate releases with source-control tags.
- Semantic Versioning: Maintain consistent version identifiers.
- Build Number Management: Generate unique build identifiers.
- Changelog Generation: Generate release notes from repository history.
- Release Branch Management: Maintain stable release branches.
- Build Provenance: Record source revisions and build environments.
- Release Archiving: Preserve historical release artifacts.
- Rollback Preparation: Maintain previous stable releases.

### Build Security and Signing
- Code Signing: Sign executables and platform-specific packages.
- macOS Notarization: Prepare and notarize macOS distributions.
- Android Signing: Manage Android application signing configurations.
- Secret Management: Securely manage signing credentials and API tokens.
- CI/CD Permissions: Apply least-privilege permissions to pipelines.
- Dependency Security: Identify vulnerable external dependencies.
- Artifact Integrity: Generate and verify SHA-256 checksums.
- Supply Chain Security: Maintain trusted build dependencies and environments.
- Credential Protection: Prevent secrets from entering repositories and build logs.

### Build Testing and Quality Assurance
- Build Smoke Testing: Verify that generated builds launch successfully.
- Export Validation: Detect missing resources and export configuration problems.
- Runtime Validation: Check basic runtime functionality after packaging.
- Platform Testing: Validate builds on their intended operating systems.
- Automated Regression Testing: Detect build-related regressions.
- Resource Integrity Testing: Detect corrupted or missing packaged resources.
- Dependency Validation: Verify required runtime dependencies.
- Installation Testing: Validate installation and startup procedures.
- Clean Environment Testing: Test builds without relying on development-machine dependencies.
- Release Acceptance Testing: Verify release readiness before publication.

### Deployment Infrastructure
- Build Agents: Configure and maintain CI runners.
- Docker Build Environments: Create reproducible containerized build environments where supported.
- Build Environment Configuration: Maintain required SDKs, tools, and dependencies.
- Build Caching: Cache reusable dependencies and intermediate outputs.
- Artifact Storage: Organize and retain generated build artifacts.
- Remote Deployment: Transfer builds to distribution infrastructure.
- Distribution Automation: Automate delivery to release destinations.
- Infrastructure Monitoring: Monitor build infrastructure availability.

### Diagnostics and Troubleshooting
- Build Failure Analysis: Identify the causes of failed builds.
- Export Error Diagnosis: Investigate Godot export failures.
- Dependency Conflict Resolution: Resolve incompatible dependencies and versions.
- CI Failure Diagnosis: Analyze failed automated workflows.
- Import Pipeline Debugging: Investigate asset import failures.
- Platform-Specific Debugging: Diagnose operating-system-specific deployment problems.
- Build Log Analysis: Interpret compiler, exporter, and CI logs.
- Performance Profiling: Identify build pipeline bottlenecks.
- Failure Recovery: Restore failed or interrupted build operations.

### Build Documentation
- Build Documentation: Document build procedures and requirements.
- Deployment Documentation: Document platform-specific distribution procedures.
- Environment Setup Guides: Document development and CI environment setup.
- Release Checklists: Maintain standardized release verification procedures.
- Pipeline Documentation: Document automated workflows and dependencies.
- Troubleshooting Guides: Maintain solutions for common build failures.
- Version Documentation: Record supported toolchain versions.

### Core Technical Tools
- Game engine: Godot CLI, Godot Export Templates
- Source control: Git
- CI/CD: GitHub Actions
- Scripting: GDScript, Python, PowerShell, Bash
- 3D pipeline: Blender CLI, glTF, FBX
- Raster pipeline: Krita, PNG, WebP
- Audio pipeline: REAPER, WAV, OGG, FLAC
- Windows packaging: ZIP, PowerShell
- Linux packaging: ZIP, tar, AppImage
- macOS packaging: DMG, codesign, notarization
- Android packaging: APK, AAB, Gradle
- Integrity: SHA-256
- Containers: Docker

### Responsibility Boundaries
The Build and Deployment Programmer owns:
1. Transforming source code and assets into distributable builds.
2. Automating the build and export processes.
3. Maintaining platform-specific build configurations.
4. Integrating Blender, Krita, and REAPER asset pipelines.
5. Maintaining CI/CD infrastructure.
6. Validating build integrity and reproducibility.
7. Managing release versions and artifacts.
8. Securing build and deployment credentials.
9. Automating distribution and release procedures.
10. Diagnosing build, export, and deployment failures.
Primary objective: Ensure that every approved game revision can be transformed into a reproducible, validated, secure, and distributable game build for every supported platform.
### Also: Game Build Engineer (software)
Produce reproducible, signed game builds for every platform.
- game-build-farm-and-cache: Automate engine builds on dedicated agents with incremental and shared derived caches, clean rebuild checks, symbol upload and build time tracking. → Build pipeline with timings
- game-large-asset-version-control: Set up Perforce or Git LFS with file locking, ignore rules, branch layout and storage hygiene so binary conflicts and bloat are avoided. → Version control setup and rules
- game-patch-and-store-delivery: Produce small patches with stable chunk layout, upload to store branches through official tools and verify install, update and rollback. → Verified patch and release branch
uses: role build-and-deployment-programmer, role game-distribution-platforms, role build-engineer
limits: Promoting a build to players needs release approval; signing keys and store accounts are held by authorized staff.

### Traps and checks from practice
- godot-ci-test-gate: A GDScript runtime error aborts only its function and the run can still exit 0; fail the gate on a logged SCRIPT ERROR line or debug> prompt as well as the exit code → trustworthy gate
- engine-version-pinning: Keep the engine version pinned in CI equal to the local one and change both together, or CI verifies an engine nobody runs → version check
- project-settings-hygiene: Strip autoload and editor-plugin entries in project.godot that point to a gitignored, machine-local addon before committing → clean settings diff
