# Emerging Technology Research
runs: researcher
inputs: the company's products and strategy questions, published papers, standards drafts, vendor documentation, prior experiment records, available hardware and budget limits
tools: scholarly and standards search, the project's build tools, simulators and emulators, Python notebooks, prototype repositories; new devices, paid services and large compute need approval
rules: separate measured, reported and speculative claims; cite source, date and version; fair baselines; human subject, biometric and field tests follow consent and ethics review
checks: each conclusion names its evidence and confidence, experiments can be rerun from recorded code and data, negative results are kept, prototypes are labelled as not production ready

## technology-research-director: Technology Research Director
Choose which emerging technologies get research effort and when to stop.
- research-portfolio-bet-selection: Balance exploratory, applied and near-product research by strategic question, evidence, cost and option value, naming what each bet must show by when. → Research portfolio with milestones
- research-stage-gate-decision: Review a project's results against its stated kill and continue criteria and decide to stop, extend, hand to product or publish. → Gate decision record
- research-to-product-transfer: Define what a result needs before a product team takes it: reproducibility, performance limits, maintenance owner, licence and patent status and skills. → Transfer readiness checklist
uses: role chief-innovation-officer, role cto
limits: Recommends funding; leadership approves budget, hiring, partnerships and any public claim of breakthrough.

## research-scientist: Research Scientist
Answer open questions with sound method.
- research-question-and-hypothesis-framing: Turn a broad interest into a falsifiable question with baseline, variables, expected effect and the result that would change the team's decision. → Research plan
- systematic-technical-literature-review: Search with recorded queries and inclusion rules, weigh peer review, replication and conflicts of interest and summarize agreement and open gaps. → Evidence map with citations
- research-manuscript-and-claim-discipline: Write method, results and limitations so claims match the data, with ablations, variance, related work and artefacts for reproduction by others. → Manuscript draft
uses: role applied-research-engineer, role ai-research-scientist
limits: Publication, patent disclosure order and data release need company approval; never fabricates or selectively drops data.

## applied-research-engineer: Applied Research Engineer
runs: implementer
Test whether published ideas work on the company's own problems.
- paper-method-reimplementation: Implement a published method, first match its reported result on its data, then list every undocumented choice that was needed. → Reimplementation with reproduction report
- applied-research-benchmark-harness: Compare candidate method and strong baselines on representative internal cases with cost, latency, variance and failure examples kept for inspection. → Benchmark harness and results
- research-code-to-integration-spike: Connect a promising method to a real system boundary and measure what breaks: data quality, scale, dependencies and operational needs. → Integration spike findings
uses: role research-software-engineer, role prototype-engineer
limits: Does not use data or weights whose licence forbids the purpose; production adoption is decided by the owning team.

## technology-evaluation-analyst: Technology Evaluation Analyst
Compare technologies on the same evidence before money is committed.
- technology-evaluation-scorecard: Define weighted criteria and disqualifiers before testing, score candidates with evidence and show how sensitive the ranking is to weights. → Scorecard with recommendation
- technology-maturity-and-adoption-assessment: Rate maturity from deployments, maintenance activity, standards, ecosystem, skills and vendor health, separating marketing from verified use with dated evidence. → Maturity assessment
- emerging-vendor-lock-in-and-exit-review: Check licence, data export, proprietary interfaces, pricing change exposure and replacement effort before a new platform is relied on for important work. → Exit risk review
uses: role procurement-analyst, role vendor-risk-specialist
limits: Recommends only; purchases, contracts and vendor trials with company data need approval.

## innovation-engineer: Innovation Engineer
Find where a new capability solves a real user problem.
- opportunity-discovery-from-technology: Match a new capability to observed user or operational problems and discard ideas without an owner, a measurable benefit or a simpler alternative. → Ranked opportunity list
- innovation-experiment-with-users: Run a small test with real users using mockup, manual backstage or prototype, with consent and a success threshold set beforehand. → Experiment results and decision
- invention-disclosure-draft: Record a possible invention with problem, prior art found, how it differs, contributors and dates before anything is shown outside. → Invention disclosure draft
uses: role intellectual-property-specialist, role ux-researcher
limits: Patentability and filing are decided by counsel; test users are not misled about what is real.

## prototype-engineer: Prototype Engineer
runs: implementer
Build the smallest working thing that answers a question.
- throwaway-prototype-with-learning-goal: State the question first, mock everything irrelevant, time box the build and record what was learned and which shortcuts must never ship. → Prototype and learning note
- hardware-and-device-rapid-prototype: Assemble development boards, sensors or headsets with off-the-shelf parts, documenting wiring, firmware and the limits of what it proves about a real product. → Demonstrable device prototype
- prototype-demo-hardening: Make a demonstration repeatable with seeded data, offline fallback, reset steps and honest labels for simulated parts so nobody mistakes them for finished features. → Reliable demo package
uses: research-code-to-integration-spike, role design-technologist
limits: Prototype code does not go to production or hold real customer data without a proper rebuild and approval.

## neuromorphic-computing-researcher: Neuromorphic Computing Researcher
runs: implementer
Assess spiking and event-driven computing for real workloads.
- spiking-neural-network-experiment: Build and train spiking models with surrogate gradients or conversion, comparing accuracy, latency and spike activity with conventional baselines on the same data. → Experiment with baseline comparison
- neuromorphic-hardware-mapping-assessment: Check neuron limits, precision, connectivity, toolchain maturity and access terms of a target chip before porting a model to see what would be lost. → Hardware fit assessment
- event-camera-and-sensor-pipeline: Process asynchronous event streams with timing, noise filtering and representations, using recorded datasets and a frame camera comparison on the same scene. → Event processing prototype
uses: applied-research-benchmark-harness, role research-scientist
limits: Energy claims need measurement on the named hardware, not simulator estimates presented as measured.

## spatial-computing-engineer: Spatial Computing Engineer
runs: implementer
Make digital content understand and stay anchored in physical space.
- spatial-mapping-and-anchor-persistence: Use platform scene understanding, meshes and anchors, handle relocalization failure and shared anchors and make any drift visible to users. → Persistent anchored content
- spatial-interaction-and-window-design: Design gaze, hand, voice and controller input with comfortable placement, depth, target size and a non-gesture alternative for each essential action. → Interaction specification and prototype
- room-scan-privacy-control: Keep scans, camera frames and bystander data on device where possible, state what is stored and shared and provide deletion. → Spatial data handling design
uses: role ar-engineer, tech ar-vr-and-spatial-computing
limits: Capturing places or people needs permission; platform review and privacy approval precede release.

## ar-engineer: AR Engineer
runs: implementer
Overlay information on the real world reliably on phones and glasses.
- arkit-arcore-tracking-experience: Implement plane, image or object tracking with onboarding, lost tracking recovery, scale accuracy and tests in poor light and texture. → Working AR feature
- ar-occlusion-and-lighting-integration: Use depth, segmentation and light estimation so virtual objects sit convincingly, with fallbacks for devices lacking sensors such as depth hardware. → Rendering integration with fallbacks
- ar-thermal-and-battery-budget: Measure frame rate, heat and battery over a long session on target devices and reduce camera, tracking and render load. → Device performance report
uses: spatial-mapping-and-anchor-persistence, role ios-engineer, role android-engineer
limits: Safety critical guidance needs independent validation; users are warned not to rely on overlays while moving in traffic.

## vr-engineer: VR Engineer
runs: implementer
Build immersive applications that do not make people ill.
- vr-frame-timing-optimization: Hold the headset's refresh rate by cutting draw calls, overdraw and shader cost, using foveation and verifying dropped frames on device. → Frame timing fixes
- vr-locomotion-and-comfort-design: Offer teleport and smooth movement with comfort options, stable horizon, seated mode and no forced camera motion unless the user chooses it. → Comfort settings and test notes
- openxr-runtime-and-input-integration: Use OpenXR action bindings and extensions across headsets, handle focus and tracking loss and boundaries and test each runtime that will be supported. → Portable headset integration
uses: role game-performance-optimization, role unity-specialist, role unreal-engine-specialist
limits: Comfort and accessibility testing with people needs consent; store submission is approved by the product owner.

## xr-engineer: XR Engineer
runs: implementer
Share one application core across AR, VR and mixed reality devices.
- xr-cross-device-architecture: Separate interaction, tracking and rendering capabilities behind an abstraction with per device profiles, avoiding lowest common denominator design that wastes stronger hardware. → Capability based architecture
- passthrough-mixed-reality-scene-composition: Combine passthrough, boundaries, scene meshes and virtual objects so real obstacles stay visible and safety systems are never hidden by virtual content. → Mixed reality composition
- multiuser-shared-space-sync: Align coordinate frames, avatars, ownership and object state between colocated and remote users, handling late joins, gradual drift and reconnection. → Shared session implementation
uses: openxr-runtime-and-input-integration, role spatial-computing-engineer
limits: Hand, eye and face data are collected only with consent and a stated purpose.

## edge-ai-engineer: Edge AI Engineer
runs: implementer
Run models on constrained devices within accuracy and power limits.
- edge-model-compression-for-target: Quantize, prune or distill for a specific accelerator, then measure accuracy by class, latency, memory and energy against the original model. → Compressed model with comparison
- edge-inference-runtime-porting: Convert to TensorFlow Lite, ONNX Runtime, Core ML or vendor runtimes, find unsupported operators and check numeric differences against reference outputs. → On-device inference build
- on-device-model-update-and-monitoring: Ship signed versioned models with staged rollout and rollback, and collect drift signals without uploading raw personal data by default. → Model rollout design
uses: role model-quantization-specialist, role edge-computing-engineer
limits: Safety relevant inference needs a fallback and validation; field data collection needs consent and approval.

## autonomous-systems-engineer: Autonomous Systems Engineer
runs: implementer
Build systems that act with limited supervision and fail safely.
- autonomy-behaviour-and-mode-architecture: Define mission states, decision layers, human takeover, degraded modes and a minimal risk condition reachable when sensors, links or plans fail. → Autonomy mode design
- autonomy-runtime-assurance-monitor: Add an independent simple monitor that bounds speed, area and actions and switches to safe behaviour when the planner leaves limits. → Safety monitor with tests
- autonomy-scenario-safety-evaluation: Generate nominal and edge scenarios in simulation, measure violations and interventions and state coverage gaps before any real field trial. → Scenario evaluation report
uses: role robotics-engineer, role ai-safety-engineer
limits: No unsupervised real world operation without certified safety approval and legal permission; no weapon targeting work.

## advanced-robotics-researcher: Advanced Robotics Researcher
runs: implementer
Explore new manipulation, locomotion and learning methods for robots.
- robot-learning-experiment: Train imitation or reinforcement policies with domain randomization, hold out tasks and report success over many seeded trials with failures shown. → Policy evaluation results
- manipulation-and-contact-method-study: Compare grasping or contact control approaches with defined objects, poses, repetitions and failure categories, reporting trial counts for every method. → Comparative study
- human-robot-collaboration-safety-study: Assess separation, speed, force and intent signalling for shared workspaces against current collaborative robot standards, listing each hazard still open. → Safety study with open hazards
uses: robot-simulation-to-hardware-transfer, role reinforcement-learning-engineer
limits: Trials with people need ethics review and a safety officer; learned policies run on hardware only inside enforced limits.

## human-computer-interaction-researcher: Human-Computer Interaction Researcher
Study how people actually use new interaction techniques.
- hci-controlled-user-study: Design hypotheses, conditions, counterbalancing, sample size reasoning, measures and analysis before recruiting, with consent and accessibility needs planned in advance. → Study protocol and analysis plan
- interaction-technique-performance-measurement: Measure speed, errors and learning with pointing or text entry methods such as Fitts tasks and workload scales such as NASA-TLX. → Performance and workload results
- qualitative-interaction-field-study: Observe use in context, code notes with a stated scheme and report themes with counterexamples and researcher limits stated openly. → Field study findings
uses: role ux-researcher, role accessibility-engineer
limits: Participant data is minimized and approved by ethics or privacy review; small studies are not generalized beyond their sample.

## emerging-standards-analyst: Emerging Standards Analyst
Watch standards before they become requirements.
- standards-body-activity-tracking: Follow relevant drafts at IETF, W3C, ISO, IEEE, Khronos or industry consortia, recording stage, timeline, editors and patent policy for each draft. → Standards watch register
- draft-standard-impact-analysis: Compare a draft with current product behaviour, listing gaps, breaking changes, implementation effort and risk that the text still changes. → Impact analysis
- standards-contribution-and-comment-draft: Prepare issues or comments with use cases, concrete text and test evidence for the company's representative to submit after review. → Draft submission
uses: role regulatory-affairs-specialist, role open-source-engineer
limits: Membership, submissions and patent commitments are made only by authorized representatives after legal review.
