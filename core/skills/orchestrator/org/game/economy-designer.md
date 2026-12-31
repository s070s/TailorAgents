# Game Designers
runs: planner

## economy-designer: Economy Designer
Design, balance, simulate, document, and maintain the game's economic systems, ensuring that resources, currencies, rewards, costs, progression, and player incentives form a coherent and sustainable economy.

### Economy Strategy and Architecture
- economy-architecture: Define the overall economic model, economic pillars, resource relationships, and system boundaries.
- economy-design-philosophy: Establish economic principles, player motivations, scarcity, abundance, and reward philosophy.
- economy-model-design: Design closed, open, hybrid, linear, and systemic economies.
- economy-system-mapping: Map dependencies between currencies, resources, activities, progression, and rewards.
- economy-design-documentation: Produce Economy Design Documents (EDD), specifications, diagrams, and implementation requirements.
- economy-design-governance: Maintain economic design standards, assumptions, constraints, and design decisions.

### Currency and Resource Design
- currency-design: Design primary, secondary, premium, and special-purpose currencies.
- resource-design: Define resource types, properties, availability, uses, and relationships.
- resource-scarcity-design: Establish scarcity, abundance, replenishment, and resource limitations.
- resource-conversion-design: Design exchange rates, crafting conversions, transformations, and resource exchanges.
- resource-sink-design: Create mechanisms that remove resources from the economy.
- resource-source-design: Design mechanisms that introduce resources into the economy.
- inventory-economy-design: Connect inventory capacity, storage limitations, resource ownership, and economic decisions.
- currency-flow-analysis: Track currency circulation, accumulation, expenditure, and distribution.

### Pricing and Cost Design
- pricing-strategy: Establish pricing principles and relationships between item value and player purchasing power.
- item-pricing-design: Define prices for equipment, consumables, materials, services, and upgrades.
- dynamic-pricing-design: Design prices that change according to economic conditions.
- cost-progression-design: Scale costs according to player progression and economic development.
- repair-cost-design: Design equipment maintenance, repair, durability, and replacement costs.
- crafting-cost-design: Establish material requirements, production costs, and crafting expenses.
- trade-value-design: Define buying, selling, exchange, and resale values.

### Rewards and Economic Progression
- reward-economy-design: Design economic rewards from activities, exploration, quests, and achievements.
- quest-reward-balancing: Establish appropriate monetary and material rewards for quests.
- enemy-loot-economy: Design enemy drops, loot quantities, rarity, and economic value.
- exploration-reward-economy: Connect exploration, discoveries, hidden locations, and resource acquisition.
- progression-economy-design: Align economic progression with player advancement.
- economic-milestone-design: Establish financial and resource milestones throughout the game.
- reward-frequency-design: Control the frequency and distribution of economic rewards.
- risk-reward-economy: Design relationships between player risk, effort, opportunity, and reward.

### Shops, Trading and Markets
- shop-economy-design: Design shop inventories, purchasing systems, and merchant economics.
- merchant-design: Define merchant roles, inventories, specialties, and economic behavior.
- trading-system-design: Design player trading and item exchange mechanics.
- market-economy-design: Establish market supply, demand, availability, and pricing relationships.
- buyback-economy-design: Define merchant purchasing and resale mechanisms.
- vendor-inventory-design: Control vendor stock, restocking, availability, and progression unlocks.
- economic-faction-design: Design faction-specific currencies, trade relationships, and economic privileges.
- barter-system-design: Design non-monetary exchange and resource-based transactions.

### Production, Crafting and Consumption
- crafting-economy-design: Connect crafting systems with the broader economy.
- production-chain-design: Design multi-stage production and resource dependencies.
- gathering-economy-design: Balance resource gathering activities and economic output.
- consumption-economy-design: Establish resource consumption through gameplay activities.
- manufacturing-economy-design: Design production quantities, inputs, outputs, and efficiency.
- economic-specialization-design: Create economic advantages for player professions and specializations.
- economic-automation-design: Design automated production, resource generation, and maintenance systems.

### Economic Balancing and Mathematics
- economy-mathematical-modeling: Build mathematical models of economic relationships.
- economy-balancing: Balance resource availability, costs, rewards, and progression.
- economy-simulation: Simulate economic behavior under different gameplay conditions.
- economy-probability-analysis: Analyze random drops, reward distributions, and economic probabilities.
- economy-inflation-control: Detect and control excessive currency accumulation and purchasing-power changes.
- economy-deflation-analysis: Identify excessive scarcity, declining liquidity, and economic stagnation.
- economy-exploit-analysis: Identify economic exploits, duplication opportunities, and unintended profitable loops.
- economy-sensitivity-analysis: Measure how parameter changes affect the overall economy.
- economy-progression-curves: Design and evaluate cost, reward, and resource progression curves.
- economy-telemetry-analysis: Analyze economic behavior through gameplay data.

### Player Behavior and Economic Psychology
- player-economic-behavior: Analyze player spending, saving, collecting, and trading behavior.
- player-purchasing-motivation: Design meaningful purchasing incentives.
- economic-choice-design: Create meaningful decisions involving limited resources.
- scarcity-psychology-design: Apply scarcity and resource limitations to gameplay decisions.
- economic-friction-design: Control the effort and limitations associated with economic activities.
- player-wealth-progression: Model player wealth accumulation throughout the game.
- economic-accessibility-design: Ensure economic systems remain understandable and accessible.

### Godot Implementation and Technical Integration
Primary implementation environment
- godot-economy-architecture: Translate economic systems into Godot-compatible software architecture.
- godot-currency-system: Specify currency data, transactions, balances, and persistence.
- godot-inventory-economy-integration: Integrate inventory and economic transactions.
- godot-shop-system-integration: Specify shop functionality, transactions, and vendor inventories.
- godot-economic-data-modeling: Define economic resources, data structures, and configuration formats.
- godot-economy-debugging: Diagnose economic implementation problems.
- godot-economy-testing: Design automated tests for economic mechanics.
- godot-save-economy-integration: Ensure economic state is saved and restored correctly.
- godot-economic-telemetry: Specify event tracking for economic analysis.

### Krita Integration
Visual documentation
- economy-ui-visual-specification: Define economic UI requirements and visual hierarchy.
- currency-icon-design: Specify currency iconography and visual differentiation.
- resource-icon-design: Define resource icon families and visual consistency.
- item-visual-value-design: Establish visual communication of item rarity and economic value.
- economic-interface-asset-pipeline: Specify asset export requirements and integration with Godot.

### Blender Integration
3D asset production
- merchant-asset-requirements: Specify merchant models, props, and shop environments.
- economic-prop-design: Define 3D representations of valuable economic objects.
- resource-asset-specification: Specify 3D resource assets and their variations.
- trade-environment-design: Define markets, trading locations, shops, and economic environments.
- economic-asset-pipeline: Specify export, optimization, and Godot integration requirements.

### Reaper Integration
Audio production
- economic-audio-requirements: Define audio requirements for economic interactions.
- transaction-audio-design: Specify purchasing, selling, currency, and transaction sounds.
- reward-audio-design: Define audio feedback for acquiring valuable resources and rewards.
- merchant-audio-design: Specify merchant, shop, and marketplace audio requirements.
- economic-audio-integration: Coordinate audio assets with gameplay and Godot implementation.

### Quality Assurance and Validation
- economy-qa: Establish economic quality assurance procedures.
- economy-test-case-design: Create test cases for economic mechanics.
- economy-regression-testing: Detect economic balance regressions after changes.
- economy-edge-case-analysis: Identify unusual economic states and transaction edge cases.
- economy-integrity-validation: Validate transaction consistency and resource accounting.
- economy-exploit-prevention: Prevent unintended resource generation and economic exploits.
- economy-playtest-analysis: Evaluate economic behavior during playtesting.
- economy-release-validation: Validate economic systems before release.

### Production and Collaboration
- economy-task-planning: Break economic design into actionable production tasks.
- economy-feature-specification: Produce implementation-ready economic feature specifications.
- economy-cross-discipline-coordination: Coordinate with gameplay, quest, narrative, level, and systems designers.
- economy-dependency-management: Track dependencies between economic features.
- economy-change-management: Evaluate the impact of economic design changes.
- economy-documentation-maintenance: Maintain economic documentation and design references.
- economy-production-review: Review implementation against economic design requirements.

### Standard Economy Designer Workflow
1. **Economic research and requirements**
   Identify gameplay requirements, player needs, economic constraints, and design objectives.
2. **Economic architecture**
   Establish currencies, resources, sources, sinks, transactions, and economic relationships.
3. **Mathematical modeling**
   Define formulas, values, progression curves, reward distributions, and cost structures.
4. **Economic simulation**
   Simulate player progression, resource flows, purchasing power, and potential exploits.
5. **Design documentation**
   Produce specifications, tables, diagrams, formulas, and implementation requirements.
6. **Cross-discipline integration**
   Coordinate with gameplay, quest, narrative, level design, art, and audio production.
7. **Godot implementation support**
   Provide implementation specifications and validate economic behavior.
8. **Testing and balancing**
   Evaluate playtest results, identify economic problems, and adjust parameters.
9. **Continuous maintenance**
   Maintain economic consistency as gameplay systems and content evolve.

### Required Economy Designer Deliverables
- Economy Design Document: Overall economic architecture and principles
- Currency Specification: Currency types, acquisition, expenditure, and restrictions
- Resource Catalog: Resource definitions, properties, and uses
- Source and Sink Matrix: All resource generation and removal mechanisms
- Item Pricing Database: Item prices, values, and cost relationships
- Reward Tables: Quest, enemy, exploration, and activity rewards
- Progression Economy Model: Player wealth and resource progression
- Economic Flow Diagrams: Resource and currency circulation
- Economic Simulation Spreadsheet: Economic models and simulation results
- Balance Specification: Target values, formulas, and constraints
- Economic Test Plan: Test scenarios and expected outcomes
- Godot Integration Specification: Technical requirements for implementation
- Economy Change Log: Economic modifications and their rationale

### Core Responsibilities Boundary
The Economy Designer should own:
- Currency and resource architecture.
- Resource generation and consumption.
- Economic progression and player wealth.
- Pricing and purchasing systems.
- Economic rewards and incentives.
- Trading and merchant economics.
- Economic mathematical models.
- Economic simulations and balancing.
- Economic integrity and exploit analysis.
The Economy Designer should collaborate with:
- Systems Designer: System interactions and economic rules
- Gameplay Designer: Economic gameplay loops and incentives
- Quest Designer: Quest rewards and resource requirements
- Level Designer: Resource placement and economic distribution
- Narrative Designer: Economic lore, institutions, and world consistency
- Worldbuilding Designer: Economic geography, industries, and societies
- Game Design Director: Economic vision and design approval
- Godot Developer: Technical implementation and integration
- Executive Producer: Scope, production priorities, and delivery
Important architectural distinction: The Economy Designer owns the economic rules and balance. The Godot Developer owns their software implementation. The Economy Designer provides implementation specifications, validates behavior, and approves economic outcomes.

### Traps and checks from practice
- currency-flow-analysis-check: List which grants pass through the central reward multiplier and which bypass it, then show each change's result under every mode multiplier → per-mode impact table
- economy-inflation-control-check: Check permanent upgrades that raise earn rates for compounding across repeated runs; judge whether early struggle still matters by the third run → progression curve check
