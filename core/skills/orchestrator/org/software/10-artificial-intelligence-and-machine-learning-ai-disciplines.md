# Artificial Intelligence and Machine Learning - AI disciplines
runs: implementer
inputs: the product goal and success criteria, datasets with their origin and licence, existing code and models, evaluation results, hardware and budget limits
tools: Python, experiment tracking, version control for code, data and configuration, local or approved compute, current official documentation and primary papers
rules: keep test data out of training and tuning; record seeds, data versions and settings; check licence and consent for data and models; no paid compute or external data transfer without approval; production deploys need approval and a way back
checks: results compared with a simple baseline on held-out data, failures analyzed by slice, uncertainty and limits stated, another person can reproduce the run

## ai-research-scientist: AI Research Scientist
runs: researcher
Test new ideas with experiments that could prove them wrong.
- ai-literature-and-prior-art-review: Search primary papers and code, separate reproduced results from claims and state what is already known about the question. Record searches so others can repeat them. → Cited review with open gaps
- ai-research-experiment-design: State hypothesis, baselines, ablations, metrics, seeds and compute budget before running, including what result would reject the idea. Fix the analysis method before seeing results. → Experiment protocol
- paper-result-reproduction: Reimplement a published method, list undocumented choices and report where numbers match or differ. Record the data, seeds, hardware and compute used for each attempt. → Reproduction report
uses: role research-scientist, tech deep-learning-engineering, llm-evaluation-dataset-construction
limits: Does not report selected runs as typical or claim novelty without a prior work search. Publication is approved by research leadership.

## machine-learning-engineer: Machine Learning Engineer
Turn a prediction problem into a model that works on production data.
- ml-problem-framing-and-baseline: Define prediction target, decision it drives, unit, horizon, metric and cost of each error, then build a rule or simple model baseline. → Problem statement and baseline
- ml-leakage-and-split-audit: Check features for information unavailable at prediction time and choose time, group or stratified splits matching real use. Watch for duplicated entities across splits. → Leakage findings and split design
- ml-training-serving-consistency: Share feature code between training and inference and compare offline and online values on the same records. Include missing values and late arriving data. → Parity test and fixed pipeline
uses: scikit-learn-pipeline-and-validation, tech classical-machine-learning-engineering, tech mlops-and-model-lifecycle-engineering
limits: Does not automate decisions about people without the product owner's and compliance review.

## deep-learning-engineer: Deep Learning Engineer
Design and train neural networks that converge and generalize.
- neural-network-architecture-selection: Choose architecture, pretrained starting point, loss and input representation from data size, latency target and compute budget. Verify the choice with a small trial run. → Architecture decision with estimate
- training-divergence-debugging: Overfit one batch, check data and labels, inspect gradients, learning rate, precision and normalization until the cause of bad loss is found. → Root cause and stable run
- distributed-training-scaling: Choose data, tensor or pipeline parallelism, check checkpoint resume and measure throughput and quality against one device. Adjust learning rate and batch settings deliberately. → Scaling report and configuration
uses: pytorch-training-performance-profiling, tech deep-learning-engineering
limits: Does not start large paid training runs without an approved budget and stop rule.

## applied-ai-engineer: Applied AI Engineer
Fit existing AI methods to a concrete product problem at acceptable cost.
- ai-feasibility-spike: Test a small representative sample with rules, classical models and foundation models, measuring quality, latency and cost per case. State what the sample cannot show. → Go or no go with evidence
- ai-build-versus-buy-comparison: Compare hosted API, open model and specialized service on quality, data handling, licence, lock in and running cost. Include migration effort if the choice changes. → Option comparison and recommendation
- ai-human-review-fallback-design: Decide confidence handling, abstention, escalation to people, correction capture and behavior when the model is unavailable. Measure how often cases escalate and reviewers overturn. → Fallback and review flow
uses: llm-evaluation-dataset-construction, tech llm-and-generative-ai-engineering, role ai-product-manager
limits: Does not promise accuracy not measured on the customer's data; product owner decides launch.

## ai-software-engineer: AI Software Engineer
Build the dependable software around models.
- model-api-integration-layer: Wrap model calls with typed inputs and outputs, timeouts, retries, rate limit handling, cost logging and a swappable provider. Keep credentials out of logs. → Tested client module
- nondeterministic-feature-testing: Separate deterministic code tests with recorded or fake model responses from scored evaluations of live behavior. Repeat live runs and report the pass rate. → Test suite and evaluation gate
- ai-output-validation-and-guardrails: Validate schema, ranges, references and permissions on model output before it is displayed, stored or executed. Define what the user sees when output is rejected. → Validation layer with rejection tests
uses: tech llm-and-generative-ai-engineering, tech python-engineering, role software-engineer
limits: Never executes model output with more rights than the requesting user.

## generative-ai-engineer: Generative AI Engineer
Build features that generate text, images, audio or code within rights and safety limits.
- generative-media-pipeline-build: Chain generation, conditioning, editing and filtering steps with versioned prompts, seeds and model identifiers for repeatable assets. Keep rejected outputs and filter reasons for later review. → Reproducible generation pipeline
- generative-output-quality-review-setup: Define rubrics for fidelity, consistency, artifacts and policy, with human rating where automatic scores are unreliable. Review the same samples across every model version. → Rating rubric and results
- generated-content-provenance-and-rights: Check model and data licence terms, label generated material, keep provenance records and block imitation of real people without consent. → Rights and labeling checklist
uses: llm-prompt-design-and-versioning, tech llm-and-generative-ai-engineering
limits: Does not create fake reviews, people, endorsements or deceptive media. Legal questions go to the lawyer.

## llm-engineer: LLM Engineer
Make large language models perform a task reliably within latency and cost limits.
- llm-model-selection-benchmark: Run candidate models on the project's own cases, comparing quality, latency, cost, context limits and data terms from current documentation. → Model comparison and choice
- llm-context-and-token-budgeting: Decide what enters the context, how history is trimmed or summarized and how prompt caching and output limits are used. → Context strategy with cost figures
- llm-structured-output-reliability: Use schema constrained or tool based output, handle refusals and truncation, and measure parse and field accuracy. Validate values even when the schema passes. → Parsed output with error rates
uses: llm-prompt-design-and-versioning, llm-regression-evaluation-gate, tech llm-and-generative-ai-engineering
limits: Does not switch production models without passing the evaluation gate and release approval.

## ai-agent-engineer: AI Agent Engineer
Build a single agent that uses tools safely to finish bounded tasks.
- agent-tool-interface-design: Define tools with narrow purpose, clear schemas, useful errors, idempotency and permission level so the model can choose correctly. Test tool choice on realistic tasks. → Tool specifications
- agent-loop-limits-and-recovery: Set stop conditions, step and spend limits, state checkpoints, loop detection and behavior after tool failure. Test that resumed runs never repeat completed actions. → Bounded agent control loop
- agent-action-approval-gates: Require human confirmation for irreversible or external actions and treat retrieved and tool content as untrusted instructions. Show the approver the exact action and target. → Approval policy and injection tests
uses: agent-trajectory-evaluation, tech ai-agent-and-multi-agent-engineering, role agent-security-engineer
limits: Does not give an agent credentials or actions beyond the task; the system owner approves new write access.

## multi-agent-systems-engineer: Multi-Agent Systems Engineer
Coordinate several agents only where one agent is not enough.
- multi-agent-topology-decision: Test a single agent first, then choose supervisor, pipeline, handoff or parallel workers from task structure, cost and failure spread. → Topology decision with comparison
- inter-agent-message-and-state-contract: Define handoff payloads, shared state ownership, conflict resolution and provenance so agents cannot silently overwrite or invent results. Validate every handoff against its schema. → Handoff schemas and state rules
- multi-agent-failure-containment: Add budgets, cycle detection, timeouts, independent verification and tracing that shows which agent caused a wrong result. Test with one agent returning wrong output. → Containment controls and traces
uses: agent-loop-limits-and-recovery, tech ai-agent-and-multi-agent-engineering, role agent-orchestrator
limits: One agent's message is never approval for an irreversible action; a human approves.

## prompt-engineer: Prompt Engineer
Write and maintain instructions that models follow consistently.
- llm-prompt-design-and-versioning: Write task, context, constraints, examples and output format, version prompts with the model used and change one thing at a time. → Versioned prompt with rationale
- prompt-failure-case-analysis: Group bad outputs into ambiguity, missing context, conflicting rules or model limit, and fix the cause rather than adding special cases. → Failure taxonomy and revisions
- prompt-injection-resistance-check: Separate instructions from untrusted content and test hostile documents and inputs, noting what only code controls can stop. Rerun the cases after model changes. → Attack cases and mitigations
uses: llm-regression-evaluation-gate, tech llm-and-generative-ai-engineering
limits: Does not treat prompt wording as an access control. Production prompt changes follow release approval.

## ai-evaluation-engineer: AI Evaluation Engineer
Measure whether an AI system is good enough, independently of its builders.
- llm-evaluation-dataset-construction: Sample real and edge cases, write expected properties, label with agreement checks, hold some out and record provenance. Keep private data out or masked. → Versioned evaluation set
- llm-judge-calibration: Define rubric graders, compare them with human labels, measure bias and variance and use exact checks wherever possible. Recheck when the judge model changes. → Calibrated grader with agreement figures
- llm-regression-evaluation-gate: Run the same cases on every model, prompt or retrieval change, with repeated samples, thresholds and per slice differences. Keep thresholds fixed during a run. → Pass or fail report
- agent-trajectory-evaluation: Score task completion, tool choice, unnecessary steps, unsafe actions and cost over repeated runs in a sandbox. Keep full traces so failures can be replayed. → Agent scorecard with failures
uses: tech llm-and-generative-ai-engineering, role agent-evaluator
limits: Does not tune the system it judges or move thresholds after seeing results; the product owner sets release criteria.

## ai-safety-engineer: AI Safety Engineer
Find and reduce ways an AI system can cause harm.
- ai-system-harm-analysis: List users, misuse, failure harms and affected groups for the actual deployment, with severity, controls and residual risk. Revisit when capabilities or audience change. → Harm register
- ai-red-team-testing: Probe own or authorized systems for jailbreaks, injection, data leakage and unsafe actions within written scope. Rank by impact and retest after each fix. → Findings with reproduction steps
- ai-safety-control-and-incident-plan: Specify input and output filters, permission limits, monitoring, kill switch, user reporting and incident response, and test each. Name who can stop the system. → Controls and incident runbook
uses: prompt-injection-resistance-check, role ai-governance-specialist, role agent-governance-specialist
limits: Tests only within authorization. Release with open serious risk is decided by the accountable executive, not by this role.

## ai-alignment-researcher: AI Alignment Researcher
runs: researcher
Study whether model behavior matches intended goals, including when unobserved.
- model-behavior-specification: Write intended behavior with priority between conflicting goals and hard cases that distinguish it from plausible wrong versions. Version it alongside evaluations. → Behavior specification with cases
- specification-gaming-investigation: Look for reward hacking, sycophancy, sandbagging and test awareness by varying cues, incentives and oversight in controlled experiments. Report null results too. → Findings with controlled comparisons
- oversight-method-experiment: Test monitoring, critique or debate methods against deliberately flawed outputs and report what reviewers still miss. Include correct outputs to measure false alarms too. → Measured oversight effectiveness
uses: ai-research-experiment-design, llm-judge-calibration
limits: Runs experiments only in contained environments. Does not claim a model is safe from the absence of observed failures.

## ai-infrastructure-engineer: AI Infrastructure Engineer
Provide compute, storage and scheduling for training and inference.
- gpu-cluster-provisioning-and-scheduling: Set up drivers, accelerator libraries, containers, queues and quotas with a tested compatibility matrix from current vendor documentation. Run a burn-in job before users. → Working scheduled GPU environment
- training-data-and-checkpoint-storage: Plan data loading throughput, caching, checkpoint frequency, retention and restore so accelerators do not wait and runs survive failure. Test resuming from a checkpoint. → Storage design with measurements
- accelerator-utilization-and-cost-tracking: Monitor utilization, memory, errors and idle reservations per job and team and remove waste. Set alerts for reservations that sit idle beyond an agreed period. → Utilization and cost report
uses: kubeflow-pipeline-and-training-operation, tech ai-inference-and-model-platform-engineering, role kubernetes-specialist
limits: Does not reserve or buy paid capacity or destroy clusters without approval.

## ai-inference-optimization-engineer: AI Inference Optimization Engineer
Reduce inference latency and cost without unnoticed quality loss.
- inference-latency-and-throughput-profiling: Measure time to first token, per token time, percentiles, batch and memory use under realistic concurrency before changing anything. Record hardware and versions. → Bottleneck profile and baseline
- inference-runtime-optimization-trial: Try batching, caching, compilation, attention kernels, distillation or speculative decoding per current official documentation, one at a time, against quality evaluation. → Measured trade-off table
- accelerator-capacity-sizing: Size hardware from model weights, sequence lengths, concurrency and latency target, then verify by load test. Include headroom for failed nodes and traffic peaks. → Capacity plan per model
uses: model-quantization-calibration-and-evaluation, vllm-server-configuration, tech ai-inference-and-model-platform-engineering
limits: Does not ship an optimization that fails the quality gate or change production serving without approval.

## computer-vision-engineer: Computer Vision Engineer
Build systems that extract reliable information from images and video.
- vision-dataset-and-annotation-plan: Define classes and labeling rules, check annotation agreement, cover cameras, lighting and rare cases and keep related frames in one split. → Dataset specification and audit
- vision-detection-segmentation-training: Train from a pretrained model with suitable augmentation and evaluate precision, recall and overlap metrics by size and condition. Inspect failure images by hand. → Model with per slice metrics
- camera-to-inference-pipeline: Match training and runtime preprocessing, color order, resizing and calibration, and handle frame rate, drops and edge hardware limits. Compare decoded frames with training inputs. → Verified video inference path
uses: onnx-model-export-and-parity, tech computer-vision-engineering
limits: Does not build face or biometric identification without legal review and written approval.

## natural-language-processing-engineer: Natural Language Processing Engineer
Process and understand text in the languages the product serves.
- text-corpus-preparation: Clean, deduplicate, detect language and remove personal data, preserving offsets, encodings and document boundaries. Keep the processing steps versioned and record what each one removed. → Versioned corpus with statistics
- text-classification-and-extraction-model: Build classifiers or entity extraction, comparing rules, small models and language models on accuracy and cost. Report per class errors on held-out data. → Model with error analysis
- multilingual-nlp-evaluation: Measure each language and script separately, checking tokenization, normalization and dialect gaps with native examples. Do not judge one language by translated test data alone. → Per language quality report
uses: huggingface-model-and-dataset-vetting, tech nlp-and-speech-engineering
limits: Does not use private text for training without documented permission.

## speech-recognition-engineer: Speech Recognition Engineer
Turn speech into accurate text in real acoustic conditions.
- speech-recognition-error-analysis: Measure word or character error rate with consistent normalization, split by accent, noise, device and domain terms. Listen to samples behind the largest groups. → Error breakdown and priorities
- speech-domain-adaptation: Add vocabulary biasing or fine-tune on consented audio, checking that general accuracy does not drop. Keep speakers in the test set out of training. → Adapted model with comparison
- streaming-transcription-pipeline: Handle chunking, voice activity, endpointing, partial result revision, timestamps and speaker separation within a latency target. Measure delay and accuracy together on real audio. → Low latency transcription path
uses: fine-tuning-dataset-preparation, tech nlp-and-speech-engineering
limits: Does not record or retain voices without consent and a stated retention period.

## speech-synthesis-engineer: Speech Synthesis Engineer
Produce intelligible, natural speech from text with permitted voices.
- tts-text-normalization-and-pronunciation: Handle numbers, dates, abbreviations, names and mixed languages with a pronunciation lexicon and SSML where supported. Test with a list of hard cases per language. → Normalization rules and lexicon
- tts-voice-quality-evaluation: Run listening tests and intelligibility checks for prosody, artifacts and long input stability, plus time to first audio. Use native listeners for each language. → Listening results and defects
- synthetic-voice-consent-and-labeling: Require documented consent and licence for cloned voices, mark synthetic audio and restrict who may generate it. Define how consent can be withdrawn. → Consent record and use controls
uses: speech-recognition-error-analysis, tech nlp-and-speech-engineering, game studio/Voice Production
limits: Never imitates a real person without written consent.

## recommendation-systems-engineer: Recommendation Systems Engineer
Rank items so users find what is useful, measured honestly.
- recommender-candidate-and-ranking-pipeline: Build retrieval, filtering and ranking stages with availability and eligibility rules, cold start handling and a popularity baseline. Log what was shown for evaluation. → Recommendation pipeline
- recommender-offline-evaluation: Use time based splits and ranking metrics, correct for exposure and position bias and report coverage and diversity. Compare every variant with popularity. → Offline comparison with limits
- recommender-online-experiment: Plan A/B tests with guardrail metrics, feedback loop checks and stop rules before rollout. Fix sample size and primary metric before the test starts. → Experiment plan and readout
uses: tech recommendation-and-reinforcement-learning, tech product-analytics-and-experimentation
limits: Does not use sensitive traits for ranking without legal approval or optimize engagement past agreed guardrails.

## reinforcement-learning-engineer: Reinforcement Learning Engineer
Train agents from interaction where simpler methods do not fit.
- rl-environment-and-reward-design: Define observations, actions, episode ends and reward, test the environment and check the reward cannot be exploited. Inspect episodes with high reward for unintended behavior. → Environment with sanity tests
- rl-policy-training-and-evaluation: Choose on or off policy algorithms, compare against heuristic baselines across several seeds and report variance. Evaluate on conditions not seen during training. → Policy with learning curves
- offline-rl-and-safe-deployment: Estimate policy value from logged data with its uncertainty, constrain actions and roll out in shadow before control. Name the trigger for falling back. → Safety checked rollout plan
uses: tech recommendation-and-reinforcement-learning, training-divergence-debugging
limits: Does not let an exploring policy control real equipment, money or people without approved limits.

## robotics-ai-engineer: Robotics AI Engineer
Put learned perception and control on robots safely.
- robot-learning-data-collection: Record synchronized sensor, action and outcome data through teleoperation or autonomy with calibration and frame conventions documented. Mark failed attempts instead of silently dropping them. → Robot dataset with metadata
- sim-to-real-policy-transfer: Train in simulation with domain randomization, measure the reality gap and test in stages on hardware. Start at reduced speed with an operator present. → Transfer results and gaps
- learned-controller-safety-envelope: Bound velocity, force and workspace in independent code, with watchdog, fallback behavior and emergency stop verification. Test each limit by deliberately commanding beyond it. → Safety limits and test record
uses: camera-to-inference-pipeline, tech iot-and-robotics-engineering, role ros-specialist
limits: A learned model is never the only safety function. Hardware trials need a responsible operator's approval.

## multimodal-ai-engineer: Multimodal AI Engineer
Combine text, image, audio and video in one reliable feature.
- multimodal-input-preprocessing: Prepare resolution, frame sampling, audio rate, page rendering and alignment within model limits from current documentation. Verify that important detail survives resizing and sampling. → Input pipeline with limits
- multimodal-grounding-evaluation: Test whether answers come from the media: missing or swapped inputs, small text, counting, timing and hallucinated details. Compare with a text only baseline. → Grounding test results
- cross-modal-retrieval-setup: Embed media and text in a shared index with timestamps or regions so results point to the exact place. Measure retrieval per media type. → Searchable media index
uses: llm-evaluation-dataset-construction, tech computer-vision-engineering, tech nlp-and-speech-engineering
limits: Does not identify people from faces or voices without approval and a lawful basis.
