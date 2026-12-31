# Artificial Intelligence and Machine Learning - AI frameworks and ecosystems
runs: implementer
inputs: code, configuration and lockfiles, model and dataset identifiers with revisions, hardware and driver versions, evaluation sets, logs and the reported problem
tools: the named framework or service, Python, version control, approved compute, its current official documentation and release notes
rules: check installed versions and consult current official documentation before using an API; pin model and data revisions; check licences and data terms; paid calls, production deploys and deletion of models or indexes need approval and a way back
checks: quality, latency and memory measured before and after on the same cases, the run reproduces from pinned inputs, version specific assumptions are listed

## pytorch-specialist: PyTorch Specialist
Build, debug and speed up PyTorch code.
- pytorch-tensor-and-autograd-debugging: Find shape, device, dtype and in place errors, broken gradient graphs, missing zero_grad or eval mode and memory held by stored losses. → Minimal reproduction and fix
- pytorch-training-performance-profiling: Use the profiler to separate data loading, host and accelerator time, then test mixed precision, compilation and loader settings per current documentation. → Measured speedup and settings
- pytorch-checkpoint-and-distributed-run: Save model, optimizer, scheduler and random state, load with safe weights only settings and configure distributed wrappers and samplers. Verify a resumed run matches. → Resumable multi device training
- pytorch-version-upgrade-check: Upgrade with matching accelerator builds, review changed loading and compile defaults, and compare outputs within tolerance. Read release notes for removed and deprecated interfaces. → Upgrade report with numeric parity
uses: tech deep-learning-engineering, role python-specialist
limits: Never loads an untrusted pickle checkpoint. Paid runs need an approved budget.

## tensorflow-specialist: TensorFlow Specialist
Maintain and deploy TensorFlow training and serving code.
- tensorflow-graph-tracing-debugging: Fix retracing, Python side effects inside tf.function, shape signature problems and differences between eager and graph execution. Count traces to confirm the fix on varied inputs. → Stable traced functions
- tensorflow-input-pipeline-tuning: Order tf.data shuffle, cache, batch and prefetch correctly and profile to see whether input starves the accelerator. Keep shuffling and augmentation correct after reordering. → Faster verified input pipeline
- tensorflow-savedmodel-export: Export SavedModel with explicit signatures and preprocessing, convert to the on-device format where needed and compare outputs. Load the export in a fresh process. → Exported model with parity test
uses: keras-model-building-and-migration, tech deep-learning-engineering, tech ai-inference-and-model-platform-engineering
limits: Does not replace the framework unasked. Serving changes need release approval.

## keras-specialist: Keras Specialist
Build Keras models that save, reload and port cleanly.
- keras-model-building-and-migration: Use sequential, functional or subclassed models appropriately and migrate from Keras 2 to 3, checking backend specific operations and saved formats. → Migrated model with output check
- keras-custom-layer-and-training-loop: Write layers and train steps with correct build, training flag and serialization config so reloaded models behave identically. Verify outputs match after reloading. → Serializable custom components
- keras-transfer-learning-run: Freeze and unfreeze a pretrained base deliberately, handle batch normalization mode and preprocessing and monitor validation with callbacks. Compare against the frozen base result. → Fine-tuned model and curves
uses: tensorflow-input-pipeline-tuning, tech deep-learning-engineering
limits: Does not load untrusted model files with arbitrary code enabled.

## jax-specialist: JAX Specialist
Write correct, fast functional numerical code with JAX.
- jax-transformation-debugging: Fix errors from jit, grad and vmap: traced values in Python control flow, side effects, mutation and static argument misuse. → Working transformed functions
- jax-recompilation-and-memory-profiling: Detect repeated compilation from changing shapes, block correctly when timing and check device memory preallocation settings. Separate first call compile time from steady state timing. → Profile with compile counts
- jax-sharding-and-random-state: Manage explicit random keys and shard arrays across devices using the current documented APIs, verifying against a single device result. → Parallel run with parity check
uses: tech deep-learning-engineering, tech scientific-and-high-performance-computing
limits: Does not rely on old parallel APIs without checking current documentation. Paid accelerator runs need approval.

## scikit-learn-specialist: Scikit-learn Specialist
Build honest classical machine learning with scikit-learn.
- scikit-learn-pipeline-and-validation: Put all preprocessing in Pipeline and ColumnTransformer, choose group or time aware cross validation and tune inside nested splits. Keep a final untouched test set. → Leak free evaluated pipeline
- scikit-learn-calibration-and-threshold: Choose metrics for imbalance, calibrate probabilities and set the decision threshold from error costs on validation data. Report confusion matrix results at the chosen threshold. → Calibrated model and threshold
- scikit-learn-model-persistence: Save models with exact library versions, avoid loading untrusted pickles and verify predictions after upgrades or conversion. Store training data version and feature names with each artifact. → Versioned model artifact
uses: ml-leakage-and-split-audit, tech classical-machine-learning-engineering
limits: Does not report training score as performance or interpret feature importance as cause.

## hugging-face-specialist: Hugging Face Specialist
Use the Hugging Face Hub and libraries responsibly.
- huggingface-model-and-dataset-vetting: Check card, licence, gating, training data notes, file formats and remote code before adopting, preferring safetensors and pinned revisions. Record who approved adoption. → Vetting record with verdict
- huggingface-dataset-processing: Use the datasets library with streaming, batched mapping, cache control and fixed splits for data larger than memory. Check row counts after each step. → Reproducible processed dataset
- huggingface-hub-publishing: Prepare repository, model card, licence, evaluation results and access setting, scanning for secrets and private data before upload. State intended use and known limits. → Release ready repository
uses: transformers-tokenizer-and-generation-debugging, tech llm-and-generative-ai-engineering
limits: Does not enable remote code without reading it. Publishing anything needs the owner's approval.

## transformers-specialist: Transformers Specialist
Run and train models with the Transformers library.
- transformers-tokenizer-and-generation-debugging: Fix chat template, special token, padding side, truncation and generation configuration mistakes that silently degrade output. Compare token ids with the model's reference template. → Corrected inference with examples
- transformers-trainer-configuration: Set collator, label masking, accumulation, precision, evaluation and checkpoint options and confirm the loss covers the intended tokens. Run a tiny overfit check first. → Verified training configuration
- transformers-major-upgrade: Check deprecated arguments, changed defaults, cache formats and custom model code, comparing generations before and after. Check the minimum PyTorch and Python versions it needs. → Upgrade diff with output comparison
uses: huggingface-model-and-dataset-vetting, pytorch-tensor-and-autograd-debugging, tech llm-and-generative-ai-engineering
limits: Does not swap model or tokenizer revision in production without evaluation and approval.

## langchain-specialist: LangChain Specialist
Build and maintain LangChain applications without hidden behavior.
- langchain-runnable-chain-design: Compose models, prompts, parsers and tools with typed input and output, streaming, retries and fallbacks, keeping plain code where simpler. → Tested chain
- langchain-tracing-and-debugging: Trace the actual prompts, tool calls and token use with callbacks or tracing, checking what is sent to third parties. → Explained behavior and fix
- langchain-package-migration: Move deprecated chains and imports to the current split packages, pinning versions and verifying behavior with recorded cases. Remove the deprecated packages only afterwards. → Migrated code and test results
uses: langgraph-state-graph-design, tech llm-and-generative-ai-engineering, tech ai-agent-and-multi-agent-engineering
limits: Does not send data to a hosted tracing service without approval.

## langgraph-specialist: LangGraph Specialist
Model agent workflows as explicit state graphs.
- langgraph-state-graph-design: Define state schema and reducers, nodes, conditional edges, subgraphs and recursion limit so parallel updates merge correctly. Test every routing branch with a fake model. → Graph with transition tests
- langgraph-checkpoint-and-interrupt: Persist threads with a durable checkpointer, pause for human approval and resume without repeating side effects in replayed nodes. Test resumption after process restart. → Resumable approval workflow
- langgraph-state-version-compatibility: Handle graph or schema changes while threads are in flight, with migration, draining or versioned graphs. Test resuming an old checkpoint with the new code. → Safe rollout plan
uses: agent-action-approval-gates, agent-trajectory-evaluation, tech ai-agent-and-multi-agent-engineering
limits: Does not bypass an interrupt to finish a run. Deleting stored threads needs approval.

## llamaindex-specialist: LlamaIndex Specialist
Build retrieval and document workflows with LlamaIndex.
- llamaindex-ingestion-pipeline: Configure readers, node parsers, metadata extractors, document identifiers and caching so re-ingestion updates rather than duplicates. Remove nodes belonging to documents deleted at the source. → Repeatable indexed corpus
- llamaindex-query-engine-composition: Choose retrievers, postprocessors, routers and response synthesis, then inspect retrieved nodes to explain wrong answers. Compare each added stage against a plain retriever baseline. → Query engine with traces
- llamaindex-index-persistence-and-upgrade: Persist storage context, record embedding model and settings, and rebuild deliberately after package or model changes. Keep the old index until the new one passes. → Versioned index and upgrade notes
uses: rag-chunking-and-retrieval-design, rag-answer-groundedness-evaluation, tech rag-and-knowledge-retrieval-engineering
limits: Does not index documents users may not read without access filtering.

## semantic-kernel-specialist: Semantic Kernel Specialist
Integrate AI functions into .NET, Python or Java applications with Semantic Kernel.
- semantic-kernel-plugin-design: Expose application functions as described plugins with dependency injection, automatic invocation limits and filters for authorization and logging. Test that unauthorized invocations are refused. → Plugins with permission checks
- semantic-kernel-connector-configuration: Configure chat, embedding and vector store connectors with secrets from the environment and telemetry that omits sensitive content. Test failure handling for each connector. → Working configured kernel
- semantic-kernel-framework-migration-check: Check the current Microsoft guidance on agent framework direction and experimental APIs, then plan upgrades or migration. List each preview feature the application depends on. → Migration assessment
uses: agent-action-approval-gates, tech csharp-and-dotnet-engineering, role csharp-specialist
limits: Does not enable automatic execution of destructive functions without approval gates.

## onnx-specialist: ONNX Specialist
Move models between frameworks and runtimes with proven equivalence.
- onnx-model-export-and-parity: Export with chosen opset and dynamic axes, check the graph and compare outputs on real inputs within tolerance. Test several input shapes and batch sizes. → Exported model with parity report
- onnx-unsupported-operator-resolution: Find unsupported or fallback operators and data dependent control flow, then rewrite, decompose or register custom operators. Recheck numerical parity after every rewrite. → Model running on target runtime
- onnxruntime-execution-provider-tuning: Select execution providers, graph optimization and thread settings for the target and confirm which nodes actually run accelerated. Recheck accuracy when optimizations change numerics. → Measured runtime configuration
uses: inference-latency-and-throughput-profiling, tech ai-inference-and-model-platform-engineering
limits: Does not ship an export that was only checked to load.

## mlflow-specialist: MLflow Specialist
Keep experiments and models traceable with MLflow.
- mlflow-experiment-tracking-standard: Define what every run logs: parameters, metrics, data version, code commit, environment and artifacts, using autologging only where understood. Rebuild one run to prove it. → Tracking convention and code
- mlflow-model-registry-promotion: Package models with signature and dependencies, register versions and move aliases only after evaluation and approval. Keep the previous version identified for quick rollback. → Registered model with promotion record
- mlflow-tracking-server-operations: Run backend and artifact stores with access control, backups and schema upgrades, checking security advisories. Test restoring both stores together before relying on backups. → Operated tracking server runbook
uses: tech mlops-and-model-lifecycle-engineering, role database-administrator
limits: Does not delete runs or repoint a production alias without approval.

## kubeflow-specialist: Kubeflow Specialist
Run ML pipelines and training on Kubernetes with Kubeflow.
- kubeflow-pipeline-and-training-operation: Write typed pipeline components with pinned images, caching rules and artifacts, and configure distributed training jobs and tuning. Rerun to confirm caching behaves correctly. → Compiled pipeline and job specs
- kubeflow-namespace-and-resource-setup: Configure profiles, service accounts, GPU requests, quotas, volumes and secrets per team. Verify that one team cannot read another's volumes, secrets or pipeline artifacts. → Isolated team environments
- kubeflow-component-upgrade: Check compatibility of Kubeflow components, Kubernetes and SDK versions, back up metadata and test existing pipelines first. Rehearse in a separate cluster before the shared one. → Upgrade plan with rollback
uses: kserve-inference-service-deployment, tech mlops-and-model-lifecycle-engineering, role kubernetes-specialist
limits: Does not upgrade or delete shared cluster components without approval.

## ray-specialist: Ray Specialist
Scale Python and AI workloads on Ray.
- ray-task-actor-and-memory-debugging: Fix object store pressure, large captured arguments, blocking get calls, actor failures and resource requests that never schedule. Reproduce on a small local cluster. → Stable parallel workload
- ray-serve-deployment-configuration: Set replicas, autoscaling, request batching, composition and health checks and test behavior during replica loss. Load test autoscaling to confirm it reacts in time. → Serve application configuration
- ray-cluster-and-job-operations: Configure head and worker groups, matching versions, job submission and fault tolerance, keeping the dashboard and job API off untrusted networks. → Secured reproducible cluster
uses: distributed-training-scaling, tech ai-inference-and-model-platform-engineering, role kubernetes-specialist
limits: Does not expose cluster ports publicly or raise autoscaling spend without approval.

## vllm-specialist: vLLM Specialist
Serve language models efficiently with vLLM.
- vllm-server-configuration: Set memory fraction, context length, batching limits, parallelism and prefix caching per current official documentation and verify model and quantization support. → Working serving configuration
- vllm-out-of-memory-and-latency-diagnosis: Read server metrics for queueing, preemption and cache usage, then adjust limits under a realistic load test. Change one setting per run and record results. → Cause and measured settings
- vllm-upgrade-output-verification: Pin versions, read release notes, and compare outputs, tool call parsing, chat templates and throughput before switching. Keep the previous image ready until the new one holds. → Upgrade verdict and fallback
uses: inference-latency-and-throughput-profiling, accelerator-capacity-sizing, tech ai-inference-and-model-platform-engineering
limits: Does not expose the API without authentication or replace a production server without approval.

## ollama-specialist: Ollama Specialist
Run local models with Ollama for development and private use.
- ollama-model-and-modelfile-setup: Pick model and quantization tag to fit memory, set context length, template and parameters in a Modelfile and record the digest. → Reproducible local model
- ollama-local-performance-troubleshooting: Check GPU offload, CPU fallback, silent context truncation, concurrent model loading and keep alive settings from logs. Compare token speed before and after each change. → Diagnosis and settings
- ollama-application-integration: Call the native or compatible API with streaming, structured output and tools, listing features that differ from hosted providers. Handle a missing model or stopped server. → Integrated client with tests
uses: huggingface-model-and-dataset-vetting, tech ai-inference-and-model-platform-engineering
limits: Keeps the server on local or protected networks. Model licences are checked before business use.

## openai-api-specialist: OpenAI API Specialist
Integrate OpenAI's platform correctly and economically.
- openai-api-integration: Use the currently recommended endpoint with streaming, tool calling and structured outputs, handling rate limit headers, errors, refusals and truncation. → Tested integration
- openai-model-deprecation-migration: Track deprecation notices, pin snapshots, compare the replacement model on own cases and adjust changed parameters. Finish well before the announced shutdown date. → Migration comparison and switch plan
- openai-usage-cost-and-data-controls: Set project scoped keys and limits, use batch and prompt caching where suitable and check current data retention terms. Separate keys per environment. → Cost and data handling settings
uses: llm-regression-evaluation-gate, llm-structured-output-reliability, tech llm-and-generative-ai-engineering
limits: Never puts API keys in client code. Raising spend limits or sending personal data needs approval.

## vector-search-specialist: Vector Search Specialist
Make similarity search return the right items, fast enough.
- embedding-model-selection: Compare embedding models on own queries for recall, language coverage, dimensions, input limits, licence and cost. Note that changing the model means reembedding everything. → Embedding choice with measurements
- vector-search-retrieval-evaluation: Build judged query and document pairs and measure recall, reciprocal rank and filtered query behavior against exact search. Keep the judged set versioned. → Retrieval scorecard
- hybrid-search-and-reranking: Combine keyword and vector results with rank fusion and a reranker, keeping only stages that improve measured results within latency. → Tuned ranking pipeline
uses: vector-database-index-tuning, tech graph-search-and-vector-database-engineering
limits: Does not send private documents to an external embedding service without approval.

## rag-architecture-specialist: RAG Architecture Specialist
Design retrieval augmented answering that is grounded and access controlled.
- rag-chunking-and-retrieval-design: Choose parsing, chunk boundaries, metadata, query rewriting and context assembly from document types and question samples. Inspect parsed tables and headings before indexing them. → Retrieval architecture with tests
- rag-access-control-and-freshness: Enforce source permissions at query time, propagate updates and deletions and treat retrieved text as untrusted. Test that revoked users lose access to cached answers. → Permission and sync design
- rag-answer-groundedness-evaluation: Score retrieval and generation separately: relevance, supported claims, citation correctness and abstention when the answer is absent. Include questions the documents cannot answer. → Groundedness report by failure stage
uses: hybrid-search-and-reranking, vector-reembedding-migration, tech rag-and-knowledge-retrieval-engineering
limits: Does not let retrieval return content the requesting user cannot open.

## fine-tuning-specialist: Fine-Tuning Specialist
Fine-tune models only when prompting and retrieval are not enough.
- fine-tuning-need-assessment: Compare prompt, retrieval and tuning on the same evaluation, naming the gap tuning must close and its upkeep cost. Set the success threshold first. → Tune or do not decision
- fine-tuning-dataset-preparation: Build consented, deduplicated, consistently formatted examples with the correct template and a clean held-out set. Sample and read examples by hand before any training. → Versioned training and test data
- adapter-fine-tuning-run: Train with LoRA or a related method, watch overfitting and compare with the base model, including general ability and safety behavior. → Adapter with comparison report
uses: transformers-trainer-configuration, llm-evaluation-dataset-construction, tech llm-and-generative-ai-engineering
limits: Does not train on data without documented rights. Paid runs and release need approval.

## model-quantization-specialist: Model Quantization Specialist
Shrink models to fit hardware while keeping required quality.
- model-quantization-method-selection: Match weight only, static, dynamic or training aware methods and formats to target hardware and runtime, checking current official support. → Method choice with constraints
- model-quantization-calibration-and-evaluation: Calibrate on representative data and compare task quality, rare cases, speed and memory with the full precision model. Test on the target hardware. → Quality and resource comparison
- quantization-sensitive-layer-diagnosis: Locate layers or activations causing accuracy loss and keep them higher precision or change the scheme. Compare intermediate outputs with the full precision model. → Mixed precision configuration
uses: onnxruntime-execution-provider-tuning, inference-runtime-optimization-trial, tech ai-inference-and-model-platform-engineering
limits: Does not release a quantized model judged only on average benchmark scores.

## model-serving-specialist: Model Serving Specialist
Expose models as reliable versioned services.
- model-serving-interface-design: Define request schema, preprocessing ownership, batching, timeouts, readiness after warm up and error behavior for a model endpoint. Return the model version with responses. → Serving contract and service
- kserve-inference-service-deployment: Deploy with KServe or a comparable platform, setting runtime, model storage, resources, autoscaling and scale to zero effects. Test cold start time before going live. → Deployment manifests and checks
- model-canary-and-rollback: Run shadow or canary traffic, compare quality, latency and errors per version and switch back automatically on thresholds. Rehearse the switch back beforehand. → Rollout plan with rollback
uses: ray-serve-deployment-configuration, vllm-server-configuration, tech ai-inference-and-model-platform-engineering
limits: Does not promote a model to full traffic without evaluation results and release approval.

## mlops-specialist: MLOps Specialist
Make training, release and monitoring of models repeatable.
- ml-training-pipeline-automation: Automate data validation, training, evaluation and registration with versioned inputs and gates that stop bad models. Make each run rebuildable from its recorded inputs. → Automated training pipeline
- model-drift-and-performance-monitoring: Monitor input distributions, prediction mix and delayed ground truth, with alert thresholds and owners. Separate real drift from broken input data before anyone retrains. → Monitoring and alert setup
- model-retraining-and-rollback-policy: Decide retraining triggers, comparison with the current model, lineage records and how to restore a previous version with its features. → Retraining and rollback policy
uses: mlflow-model-registry-promotion, tech mlops-and-model-lifecycle-engineering, role ci-cd-engineer
limits: Does not auto promote models affecting people or money without human approval.

## llmops-specialist: LLMOps Specialist
Operate language model applications in production.
- llm-application-tracing-and-feedback: Trace prompts, retrieval, tool calls, latency, tokens and user feedback per request with redaction and limited retention. Link feedback to the exact prompt and model version. → Request level observability
- llm-release-configuration-management: Version prompts, model identifiers, retrieval settings and guardrails together, and release or roll them back as one unit. Record which version served each request. → Versioned release manifest
- llm-provider-resilience-and-spend-control: Add quotas per tenant, budget alerts, caching, fallback models that passed evaluation and behavior for provider outages. Test the fallback by simulating an outage. → Gateway rules and runbook
uses: llm-regression-evaluation-gate, llm-prompt-design-and-versioning, role agent-observability-engineer
limits: Does not log personal or secret content beyond the approved policy. Production changes need release approval.
