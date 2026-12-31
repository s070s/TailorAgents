# Specialized Technology Divisions - Embedded, IoT and Robotics
runs: implementer
inputs: schematics, datasheets, errata and reference manuals, the firmware, control or robot repository, pin and interface lists, timing, power and safety requirements, logs and instrument captures
tools: the vendor or project toolchain, debug probes, simulators, static analyzers, protocol decoders and Python; oscilloscope, logic analyzer and bench measurements are done or confirmed by a person
rules: cite the datasheet and revision for register and electrical facts; never flash, energize or actuate real hardware without permission; safety functions keep independent protection
checks: builds are reproducible with no new warnings, timing and memory margins are measured, fault and power loss cases are tested, hardware revision is recorded with results

## rtos-specialist: RTOS Specialist
Meet deadlines with a real-time operating system.
- rtos-task-priority-and-schedulability: Assign tasks and interrupt priorities in FreeRTOS, Zephyr or similar from periods and worst case times, and check response times against deadlines. → Task design with timing analysis
- rtos-synchronization-fault-diagnosis: Find priority inversion, deadlock, queue overflow, stack exhaustion and unsafe interrupt calls using trace tools and runtime hooks before changing priorities. → Diagnosis with trace evidence
- zephyr-devicetree-and-board-port: Write board definitions, devicetree overlays and configuration options for new hardware and confirm each peripheral with a sample application before integration. → Working board support
uses: mcu-bootloader-and-field-update, role firmware-engineer
limits: Kernel or certified RTOS version changes need approval; unmeasured timing is never called guaranteed.

## iot-engineer: IoT Engineer
Connect fleets of devices to services securely over years.
- iot-device-provisioning-and-identity: Give each device unique credentials or certificates, secure element use, enrolment, ownership transfer, rotation and revocation without shared secrets across devices. → Provisioning design and tooling
- mqtt-telemetry-and-command-contract: Define topics, payload schemas, quality of service, retained and last will messages, offline buffering and idempotent commands with acknowledgement per topic. → Device messaging contract
- iot-fleet-update-and-health: Roll out firmware in rings with health checks, automatic halt, rollback and visibility of devices that never report back after an update. → Fleet rollout plan and dashboard
uses: role cloud-architect, mcu-bootloader-and-field-update, tech iot-and-robotics-engineering
limits: Fleet-wide commands and updates need approval; device security claims follow the current applicable regulation.

## edge-computing-engineer: Edge Computing Engineer
Run processing close to the data when the cloud is too slow or absent.
- edge-cloud-workload-placement: Decide what runs on device, gateway or cloud from latency, bandwidth, privacy, offline duration, hardware limits and update effort for each function. → Placement decision with budgets
- edge-node-runtime-and-offline-sync: Deploy containers or services with local queues, store and forward, conflict rules, disk limits, watchdogs and remote update that cannot strand a site. → Resilient edge deployment
- edge-site-observability: Collect health and logs under limited bandwidth, detect silent nodes and keep enough local history for diagnosis after reconnection is restored. → Edge monitoring setup
uses: role containerization-specialist, role edge-ai-engineer
limits: Remote access to customer sites needs written permission; physical safety loops stay local and independently protected.

## robotics-engineer: Robotics Engineer
Make a robot sense, plan and move reliably.
- robot-kinematics-and-motion-control: Implement forward and inverse kinematics, trajectory generation and feedback control with joint limits, singularities, saturation and tuning evidence from recorded runs. → Motion controller with test results
- robot-localization-and-navigation-tuning: Fuse odometry, IMU and ranging, tune mapping and obstacle avoidance and define behaviour when localization confidence drops or a sensor fails. → Navigation configuration and evaluation
- robot-simulation-to-hardware-transfer: Validate in Gazebo, Isaac Sim or similar, then bring up on hardware with speed limits, recorded differences and staged tests. → Staged bring-up plan
uses: role ros-specialist, role sensor-systems-engineer
limits: Motion on real hardware needs a trained person at the emergency stop; safety assessment is signed by qualified engineers.

## ros-specialist: ROS Specialist
Structure robot software on ROS 2 and keep its communication sound.
- ros2-node-graph-and-qos-design: Define nodes, topics, services, actions, lifecycle and quality of service profiles, and diagnose silent mismatches and discovery problems between nodes. → Node graph and configuration
- ros2-workspace-build-and-launch: Organize colcon packages, dependencies, launch files, parameters and pinned distribution so a clean machine builds and starts the robot the same way. → Reproducible workspace
- rosbag-based-fault-analysis: Record and replay bags, check transform trees, timestamps and clock source and reduce a field failure to a repeatable test. → Fault analysis with replay test
uses: robot-localization-and-navigation-tuning, role cpp-specialist
limits: Does not expose the ROS network beyond its trusted segment; distribution upgrades are approved and tested first.

## hardware-integration-engineer: Hardware Integration Engineer
Make boards, sensors and software work together and prove it.
- hardware-revision-compatibility-matrix: Record which board revisions, component substitutes, firmware builds and fixtures work together, how software detects each revision and what was actually tested on the bench. → Revision and firmware compatibility table
- interface-control-and-signal-verification: Document connectors, voltages, protocols and timing between parts, then compare captured signals with the document and datasheets at each connection. → Interface document with captures
- hardware-in-the-loop-test-rig: Script a rig that drives inputs, injects faults and power cycles and records outputs so firmware regressions appear without manual testing. → Automated rig tests
uses: peripheral-driver-from-datasheet, role digital-electronics-engineer, role firmware-engineer
limits: A person performs and approves wiring, soldering and powering; suspected electrical hazard stops the test.

## fpga-engineer: FPGA Engineer
Implement logic in programmable hardware that meets timing.
- hdl-design-and-clock-domain-crossing: Write synthesizable VHDL or SystemVerilog with clear reset strategy, state machines and proven synchronizers or FIFOs between clock domains in the design. → RTL modules with CDC review
- fpga-testbench-and-assertion-verification: Verify with self-checking testbenches, assertions, randomized stimulus and coverage in Verilator, cocotb or vendor simulators, showing which behaviour was actually exercised. → Simulation results and coverage
- fpga-timing-closure: Write timing constraints, read synthesis and place and route reports and fix critical paths or utilization without hiding paths as false. → Timing clean build
uses: role digital-electronics-engineer, hardware-in-the-loop-test-rig
limits: Pin and voltage assignments are verified by a person before programming; safety certification is separate.

## digital-electronics-engineer: Digital Electronics Engineer
Design and check the digital circuits software runs on.
- digital-circuit-design-review: Check logic levels, pull resistors, reset, decoupling, clocking, protection and unused pins against datasheets and errata before fabrication or ordering boards. → Schematic review findings
- signal-and-power-integrity-check: Assess impedance, termination, return paths, rail current and sequencing for fast interfaces, stating which items need simulation or lab measurement. → Integrity risk list
- component-selection-and-lifecycle-check: Compare parts on electrical fit, package, availability, lifecycle status and second source, using current manufacturer and distributor data before design commitment. → Part recommendation with alternates
uses: interface-control-and-signal-verification, role hardware-integration-engineer
limits: Does not release fabrication files or certify compliance; a qualified electronics engineer approves.

## sensor-systems-engineer: Sensor Systems Engineer
Turn raw sensor signals into measurements with known uncertainty.
- sensor-calibration-procedure: Define reference conditions, offset, gain and temperature compensation, store versioned coefficients and verify against traceable references with stated uncertainty across the range. → Calibration procedure and coefficients
- sensor-signal-filtering-and-fusion: Choose sampling, anti-aliasing, filters and estimators such as Kalman, measuring noise, delay and drift on recorded data before choosing a filter. → Filter design with measured error
- sensor-fault-and-plausibility-detection: Detect disconnect, saturation, stuck, drift and impossible values, then define degraded behaviour instead of passing bad data onward into control logic. → Diagnostic checks and reactions
uses: role robotics-engineer, role numerical-computing-specialist
limits: Metrological or safety use needs accredited calibration and qualified approval.

## industrial-automation-engineer: Industrial Automation Engineer
Design control systems for machines and process lines.
- control-loop-and-interlock-design: Specify control narrative, loops, interlocks, modes, alarms and fail-safe states from the process, including restart after power or network loss. → Control narrative and cause-effect
- scada-hmi-and-alarm-design: Design operator screens and alarm priorities that show abnormal states clearly and avoid floods, following ISA-101 and ISA-18.2 guidance for each screen. → HMI and alarm specification
- factory-and-site-acceptance-test-plan: Write test steps for inputs, outputs, sequences, interlocks and failures, run first against simulation and then with plant staff before handover. → Acceptance test plan
uses: role plc-programmer, isa95-level-boundary-design
limits: Risk assessment and safety functions under IEC 61508 or machinery standards are approved by certified safety engineers.

## plc-programmer: PLC Programmer
Write controller programs that technicians can read and trust.
- iec61131-plc-program-development: Implement ladder, structured text or function blocks with clear sequences, scan cycle awareness, reusable blocks and defined first scan behaviour. → Commented controller program
- plc-change-control-and-online-edit: Compare online and offline program, back up, document the change, test in simulation and agree rollback before any download to a running machine. → Change package with rollback
- fieldbus-and-io-fault-diagnosis: Diagnose PROFINET, EtherNet/IP or Modbus devices, addressing and I/O quality from controller diagnostics and captures, with the fault reaction checked. → Fault diagnosis and fix
uses: control-loop-and-interlock-design, role industrial-automation-engineer
limits: Never downloads, forces values or bypasses a safety device; only authorized plant staff do.

## automotive-firmware-engineer: Automotive Firmware Engineer
Write control unit firmware within automotive safety and diagnostic limits.
- ecu-firmware-timing-and-watchdog: Design cyclic tasks, interrupt load, alive supervision and safe state transitions, measuring worst case execution on the target controller with margins recorded. → ECU timing and supervision design
- ecu-secure-flash-and-diagnostics: Implement UDS reprogramming with security access, signature and compatibility checks, interrupted flash recovery and fault memory in non-volatile storage across power cycles. → Flash bootloader with tests
- can-communication-stack-integration: Configure CAN or CAN FD messages, end-to-end protection, timeouts, bus off recovery and network management from the communication matrix and its database files. → Communication layer and tests
uses: misra-compliance-and-deviation-record, uds-diagnostics-and-dtc-design, role automotive-software-engineer
limits: No release to a vehicle without certified safety approval; bench work precedes any vehicle test.
