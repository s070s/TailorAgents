# Artificial Intelligence, Machine Learning, and Agent Systems

## Steps for every technology here
- AI Use-Case Framing: translate a proposed use case into a measurable objective, user impact, risk classification, and criteria for using AI instead of deterministic software. Deliverable: an AI use-case brief. Acceptance: clear value, feasibility, and acceptable risk.
- Model and Provider Selection: compare candidate models, providers, licenses, modalities, context limits, latency, cost, and data-handling conditions. Deliverable: a documented model selection decision. Acceptance: fit to requirements and provider constraints.
- Dataset Preparation: collect, clean, normalize, deduplicate, split, and version data while documenting provenance and permitted use. Deliverable: versioned training or evaluation datasets. Acceptance: data quality, representativeness, and rights.
- Data Labeling and Annotation: define annotation guidelines, label taxonomies, reviewer workflows, disagreement resolution, and quality sampling. Deliverable: an annotation specification and quality report. Acceptance: consistent labels and documented ambiguity.
- Feature Engineering: create features that are available at prediction time, encode domain knowledge, and prevent target leakage. Deliverable: reusable feature transformations. Acceptance: valid temporal behavior and reproducibility.
- Training Pipeline Design: configure training data, model code, hyperparameters, hardware, seeds, checkpoints, and experiment tracking. Deliverable: repeatable training pipelines. Acceptance: reproducibility and resource control.
- Fine-Tuning Strategy: select fine-tuning methods and data formats, prepare examples, set training constraints, and compare against a baseline. Deliverable: a fine-tuning plan and model artifact. Acceptance: measured gains without unwanted regressions.
- Evaluation Dataset Design: build representative test sets with edge cases, adversarial examples, disjoint splits, and documented limitations. Deliverable: a versioned evaluation suite. Acceptance: coverage and contamination controls.
- Model Metrics and Statistical Evaluation: choose metrics aligned with the task, evaluate slices, quantify uncertainty, and compare against operational baselines. Deliverable: an evaluation report. Acceptance: statistically meaningful and decision-relevant results.
- Prompt and Instruction Design: write unambiguous instructions, define context boundaries, specify output schemas, and test prompt variants systematically. Deliverable: versioned prompts and test cases. Acceptance: consistent behavior across representative inputs.
- Retrieval-Augmented Generation Design: build document ingestion, chunking, metadata filtering, retrieval, reranking, and answer-grounding flows. Deliverable: a tested RAG architecture. Acceptance: relevant evidence and traceable answer support.
- Embedding and Vector Search Tuning: select embedding models, dimensions, similarity metrics, filters, and index settings for the retrieval objective. Deliverable: an embedding and index configuration. Acceptance: measured retrieval quality and manageable index cost.
- Agent Workflow Design: decompose tasks into bounded steps, assign tools, define state transitions, and add termination and escalation conditions. Deliverable: an agent workflow specification. Acceptance: predictable execution and recoverable failure.
- Tool Calling and Function Contracts: define typed tool inputs, outputs, validation, permissions, timeouts, and error behavior for model-invoked actions. Deliverable: versioned tool contracts. Acceptance: safe execution and unambiguous results.
- Agent Memory and State Management: separate session state, durable knowledge, task checkpoints, and sensitive information under explicit retention rules. Deliverable: a memory and state policy. Acceptance: relevance, privacy, and recoverability.
- Multi-Agent Delegation and Coordination: define agent roles, task boundaries, handoff formats, dependency ordering, and conflict resolution. Deliverable: a multi-agent collaboration protocol. Acceptance: no duplicated authority or lost context.
- AI Guardrail Engineering: implement input and output checks, policy constraints, refusal handling, content boundaries, and safe fallbacks. Deliverable: guardrail rules and test cases. Acceptance: reliable enforcement and low false-positive burden.
- AI Privacy and Data Protection: control personal data exposure, provider retention, training opt-outs, access, redaction, and data minimization. Deliverable: an AI data-handling design. Acceptance: documented lawful and approved data use.
- Inference Serving and API Design: expose models through authenticated endpoints with schemas, batching, streaming, timeouts, and version controls. Deliverable: a production model-serving interface. Acceptance: stable contracts and controlled resource usage.
- Inference Latency and Throughput Optimization: measure token generation, queue time, batching, hardware utilization, context size, and concurrency before tuning. Deliverable: an inference performance profile. Acceptance: measurable service targets and no unacceptable quality loss.
- Model Compression and Quantization: evaluate quantization, pruning, distillation, and runtime formats against model quality and hardware constraints. Deliverable: a validated optimized model. Acceptance: quality retained within an explicit tolerance.
- Model and Data Drift Monitoring: track input distributions, output quality, embedding shifts, business metrics, and changes in upstream data. Deliverable: drift monitors and response thresholds. Acceptance: timely signals with actionable response ownership.
- MLOps Reproducibility: version code, data, parameters, environments, artifacts, and approvals across the model lifecycle. Deliverable: a reproducible experiment record. Acceptance: complete lineage and repeatable results.
- AI Deployment and Rollout: deploy models with staged traffic, canaries, shadow evaluation, rollback criteria, and model-version routing. Deliverable: a controlled deployment plan. Acceptance: safe rollout and reversible release.
- AI Observability and Tracing: capture model versions, prompts or templates where permitted, retrieval sources, tool calls, latency, and outcome signals. Deliverable: AI traces and operational dashboards. Acceptance: diagnosability without collecting unnecessary sensitive content.
- Human Review and Escalation Design: identify decisions requiring review, present supporting evidence, capture overrides, and define escalation ownership. Deliverable: human-in-the-loop workflows. Acceptance: meaningful oversight and clear accountability.
- AI Red-Team and Adversarial Evaluation: test prompt injection, data extraction, tool misuse, harmful outputs, hallucination, and boundary failures in controlled environments. Deliverable: an adversarial test report. Acceptance: documented risks and verified mitigations.
- AI Governance and Model Cards: document intended use, limitations, training provenance, evaluation, monitoring, human oversight, and change history. Deliverable: model cards and governance records. Acceptance: transparent limitations and accountable ownership.
- AI Cost and Capacity Management: estimate tokens, accelerator time, provider charges, storage, and orchestration overhead by workload. Deliverable: cost and capacity models. Acceptance: predictable budgets and efficient utilization.
- AI Application Documentation: document model behavior, prompts, retrieval sources, tools, evaluation criteria, deployment, and operational limitations. Deliverable: maintained AI system documentation. Acceptance: documentation matches current model and workflow versions.

## ai-agent-and-multi-agent-engineering: AI Agent and Multi-Agent Engineering
scope: agent planning, tool use, state, memory, delegation, orchestration, and human approval workflows
evidence: agent definitions, tool contracts, state flows, and traces
keep: bounded autonomy and verifiable task completion

## ai-inference-and-model-platform-engineering: AI Inference and Model Platform Engineering
scope: model serving, GPU scheduling, batching, caching, quantization, inference runtimes, and model gateways
evidence: serving endpoints, runtime configurations, and capacity profiles
keep: latency, throughput, and cost targets

## classical-machine-learning-engineering: Classical Machine Learning Engineering
scope: supervised and unsupervised learning, feature pipelines, training workflows, and model evaluation
evidence: training code, feature definitions, evaluation reports, and model artifacts
keep: valid evaluation and reproducible model behavior

## computer-vision-engineering: Computer Vision Engineering
scope: image and video processing, detection, segmentation, classification, tracking, and visual model deployment
evidence: vision pipelines, datasets, model artifacts, and evaluation reports
keep: robustness across realistic image conditions

## deep-learning-engineering: Deep Learning Engineering
scope: neural network architectures, training loops, accelerators, optimization, and deep learning frameworks
evidence: model implementations, training configurations, and experiment records
keep: stable training and measured generalization

## llm-and-generative-ai-engineering: LLM and Generative AI Engineering
scope: large language models, prompts, tokenization, context management, generation settings, and provider APIs
evidence: LLM application components and evaluation cases
keep: grounded outputs and controlled inference behavior

## mlops-and-model-lifecycle-engineering: MLOps and Model Lifecycle Engineering
scope: experiment tracking, data and model versioning, registries, automated training, deployment, and monitoring
evidence: reproducible ML pipelines and lifecycle controls
keep: traceability from data to deployed model

## nlp-and-speech-engineering: NLP and Speech Engineering
scope: text processing, language models, speech recognition, synthesis, diarization, and language evaluation
evidence: language pipelines, speech services, and evaluation assets
keep: language quality and transparent uncertainty

## rag-and-knowledge-retrieval-engineering: RAG and Knowledge Retrieval Engineering
scope: document processing, chunking, embeddings, vector search, reranking, and grounded generation
evidence: retrieval pipelines, indexes, citations, and evaluation sets
keep: retrieval relevance and source traceability

## recommendation-and-reinforcement-learning: Recommendation and Reinforcement Learning
scope: ranking, retrieval, personalization, feedback loops, contextual bandits, and reinforcement learning
evidence: ranking models, reward definitions, and offline evaluations
keep: measurable utility and controlled feedback effects
