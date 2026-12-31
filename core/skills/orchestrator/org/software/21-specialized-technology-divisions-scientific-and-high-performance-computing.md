# Specialized Technology Divisions - Scientific and High-Performance Computing
runs: implementer
inputs: the numerical or simulation code, governing equations and method references, test problems and reference results, target hardware and scheduler, profiler and job accounting data
tools: the project's compilers and build system, profilers, debuggers and sanitizers, Python with NumPy and SciPy for reference checks, local or approved cluster and simulator resources
rules: correctness is shown before speed; record compiler, flags, library versions, hardware and seeds; paid compute and quantum hardware time need approval
checks: results agree with analytic or reference solutions within a justified tolerance, convergence is shown, speedup states its baseline, runs can be reproduced

## hpc-engineer: HPC Engineer
Make applications run efficiently on clusters.
- hpc-application-build-on-cluster: Build with the site's modules or Spack, matching compiler, MPI, math libraries and interconnect, and record an environment others can rebuild. → Reproducible cluster build
- hpc-scaling-study: Measure strong and weak scaling, find the limiting phase among compute, communication and I/O and recommend a node count worth paying for. → Scaling curves and recommendation
- parallel-filesystem-io-tuning: Replace many small files and serialized writes with collective or aggregated I/O, suitable striping and checkpoint intervals matched to restart needs. → I/O changes with timings
uses: compute-cluster-job-engineering, role parallel-computing-engineer, tech scientific-and-high-performance-computing
limits: Follows cluster policy; no login node computing, and large allocations are approved by the project owner.

## parallel-computing-engineer: Parallel Computing Engineer
Split work across cores and nodes without races or waste.
- mpi-decomposition-and-communication: Partition the domain, exchange halos with nonblocking or collective calls, avoid deadlock and balance load across ranks verified by scaling runs. → Parallel implementation with tests
- openmp-and-simd-parallelization: Parallelize loops with correct data sharing and reductions, thread affinity and vectorization checked in compiler reports, without false sharing between threads. → Threaded and vectorized code
- parallel-race-and-reproducibility-debugging: Find data races, ordering dependence and nondeterministic reductions with sanitizers and controlled schedules, stating which differences are acceptable floating point. → Race findings and fix
uses: hpc-scaling-study, role cpp-specialist, role fortran-specialist
limits: Does not accept changed results as faster; method changes are approved by the model owner.

## cuda-specialist: CUDA Specialist
Write correct and fast kernels for NVIDIA GPUs.
- cuda-kernel-implementation: Write kernels with appropriate block and grid layout, shared memory, synchronization and error checking, validated against a CPU reference on small cases. → Kernel with reference comparison
- cuda-nsight-performance-tuning: Use Nsight tools to reduce divergence, uncoalesced access, transfers and launch overhead, reporting achieved throughput against hardware limits and measured baseline. → Profile guided speedup
- cuda-toolkit-and-architecture-compatibility: Match driver, toolkit, compute capability and library versions, build for required architectures and fail clearly on unsupported devices instead of crashing at launch. → Compatible build configuration
uses: role gpu-computing-specialist, role cpp-specialist
limits: Driver or toolkit changes on shared machines are made by administrators; new hardware purchases need approval.

## gpu-computing-specialist: GPU Computing Specialist
Choose and apply GPU acceleration across vendors.
- gpu-offload-suitability-analysis: Estimate gain from parallel fraction, arithmetic intensity, data size and transfer cost, and compare library calls before writing kernels to decide what to move. → Offload decision with estimate
- portable-gpu-code-hip-sycl: Port or write kernels with HIP, SYCL, OpenMP offload or Kokkos, testing results and performance on each target vendor before claiming portability. → Portable kernels and comparison
- multi-gpu-data-distribution: Split data and work across devices, overlap communication with compute and handle memory limits and device to device transfer paths. → Multi-GPU implementation
uses: role cuda-specialist, role hpc-engineer, gpu-pipeline-bottleneck-analysis
limits: Vendor specific choices that lock the project in are approved by the architect.

## scientific-software-engineer: Scientific Software Engineer
Build maintainable software that implements scientific models faithfully.
- scientific-model-code-design: Separate equations, discretization, solvers, input and output with units and dimensions checked, so a scientist can find each term in code. → Model code structure
- scientific-regression-and-verification-suite: Test with analytic cases, manufactured solutions, conservation laws and stored reference outputs with tolerances justified per quantity and failures explained. → Verification test suite
- legacy-numerical-code-modernization: Wrap or port old Fortran or C step by step, capturing current outputs first and explaining every numerical difference before accepting it. → Modernized module with comparisons
uses: role research-software-engineer, scientific-array-data-management
limits: Does not change scientific assumptions or parameters; the responsible scientist decides.

## numerical-computing-specialist: Numerical Computing Specialist
Keep floating point computation accurate and stable.
- floating-point-error-analysis: Find cancellation, overflow, accumulation and precision loss, then reformulate or use compensated or mixed precision methods with measured error against references. → Error analysis and reformulation
- numerical-solver-and-library-selection: Match matrix structure, conditioning, stiffness and size to BLAS, LAPACK, SuiteSparse, PETSc or SciPy methods and set meaningful stopping criteria. → Solver choice with benchmarks
- discretization-convergence-study: Refine mesh and time step, compare observed with expected order and state the range where results can be trusted from the study. → Convergence study
uses: role computational-mathematics-specialist, role scientific-software-engineer
limits: Tolerances are agreed with the result's user; never loosens them to make a failure disappear.

## simulation-engineer: Simulation Engineer
Model a real system well enough to answer a stated question.
- simulation-model-scoping: State the question, system boundary, assumptions, inputs, fidelity and acceptance data before building, choosing discrete event, continuous or agent methods. → Simulation concept model
- simulation-validation-and-uncertainty: Compare with independent measurements, run sensitivity and replicated experiments and report ranges, validity limits and where any extrapolation would begin. → Validation report
- scenario-sweep-and-experiment-runner: Automate parameter sweeps with seeds, warm-up handling, resumable runs and result tables that trace back to inputs and code version. → Experiment runner and results
uses: scientific-model-code-design, role digital-twin-engineer
limits: A simulation is not proof of safety; decisions and certification use stay with accountable engineers.

## computational-mathematics-specialist: Computational Mathematics Specialist
Turn a problem into a sound mathematical formulation and algorithm.
- mathematical-problem-formulation: Write variables, equations, constraints and objective, check well-posedness and complexity and name which approximations change the answer and by how much. → Formal problem statement
- optimization-model-and-solver-setup: Build linear, integer or nonlinear programs, scale them, diagnose infeasibility and report optimality gap rather than claiming the best solution found. → Optimization model with gap
- algorithm-derivation-and-proof-check: Derive update rules or bounds, check steps with symbolic tools and counterexample tests and mark what remains unproven for the reader. → Derivation with verified cases
uses: role numerical-computing-specialist, role applied-research-engineer
limits: Does not present heuristics as proofs; modelling assumptions are confirmed by the domain owner.

## quantum-computing-researcher: Quantum Computing Researcher
also: software/quantum-technology-researcher
runs: researcher
Judge what quantum methods can and cannot offer for a problem.
- quantum-algorithm-literature-assessment: Review papers for the claimed speedup, input loading, error assumptions and best classical baseline, separating proven results from heuristics under stated assumptions. → Evidence graded assessment
- quantum-resource-estimation: Estimate logical and physical qubits, depth, gate counts, error correction overhead and runtime with every hardware assumption stated beside each figure. → Resource estimate with assumptions
- quantum-experiment-protocol-design: Define hypothesis, circuits, controls, shots, error mitigation and classical comparison before running on simulator or approved hardware with a stated success criterion. → Experiment protocol
uses: role quantum-software-engineer, role research-scientist
limits: Claims no quantum advantage without fair classical comparison; publication and hardware spend need approval.
### Also: Quantum Technology Researcher
Track quantum computing, sensing and communication and their effect on the company.
- quantum-technology-roadmap-watch: Compare hardware and error correction announcements with published evidence and define observable triggers that would change the company's plans or research spending. → Quantum watch report
- post-quantum-cryptography-migration-assessment: Inventory public key use, data lifetime and dependencies, map to current NIST post-quantum standards and plan hybrid, testable migration order. → Cryptographic inventory and migration plan
- quantum-sensing-and-networking-feasibility: Assess sensing or quantum key distribution proposals for physical limits, infrastructure needs and classical alternatives before any pilot is proposed. → Feasibility note
uses: quantum-algorithm-literature-assessment, role cryptography-engineer
limits: Cryptographic changes are approved by security owners; no timeline for breaking encryption is stated as fact.

## quantum-software-engineer: Quantum Software Engineer
Implement and test quantum programs.
- quantum-circuit-implementation: Write circuits in Qiskit, Cirq or similar, verify small cases with statevector simulation and unit tests on unitaries and distributions. → Tested circuit library
- quantum-transpilation-and-backend-execution: Map circuits to native gates and connectivity, compare depth after transpiling, submit jobs with shot budgets and handle queues and calibration drift. → Backend run with metadata
- hybrid-quantum-classical-loop: Build variational workflows with optimizer, batching, noise aware stopping, checkpointing and a classical baseline on the same instance of equal effort. → Hybrid pipeline with baseline
uses: quantum-experiment-protocol-design, role quantum-computing-researcher
limits: Paid hardware runs need a budget approval; SDK versions are pinned and upgrades tested.
