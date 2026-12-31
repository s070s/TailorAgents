# Audit coverage areas (owner list, 2026-12-21)

Source for task OAP-SK-AUDIT: the area catalog the new `audit` skill must offer. "Audit" here means a quality review of a digital product (app, website, game or software system), not a financial, legal or ISO audit.

## 1. Software Development
1. Code quality: readability, naming, structure, duplication
2. Architecture: layers, modules, coupling, design patterns
3. Security: authentication, authorization, input validation, secrets, encryption
4. Dependencies: outdated, vulnerable, or unlicensed packages
5. Performance: speed, memory, CPU, database queries
6. Scalability: behavior under more users or data
7. Reliability: error handling, retries, failover, uptime
8. Testing: unit, integration, end-to-end, coverage, flaky tests
9. API design: consistency, versioning, documentation, error codes
10. Database: schema, indexes, migrations, backups
11. Logging and monitoring: logs, alerts, tracing, metrics
12. DevOps: build, CI/CD, deployment, rollback, environments
13. Infrastructure and cloud: configuration, cost, access rights
14. Technical debt: known shortcuts and their risk
15. Documentation: README, code comments, runbooks, onboarding
16. Version control: branching, commit history, review process
17. Configuration management: settings, feature flags, environment differences
18. Data handling: storage, retention, deletion, backups
19. Concurrency: race conditions, deadlocks, thread safety
20. Compatibility: operating systems, browsers, devices, versions
21. Maintainability: ease of change and handover
22. Open-source license compliance

## 2. Game Development
1. Gameplay: core loop, mechanics, fun factor
2. Game balance: difficulty, economy, progression, rewards
3. Level design: layout, pacing, flow, dead ends
4. Controls: input response, mappings, gamepad, touch, keyboard
5. Camera: angles, clipping, motion comfort
6. Performance: frame rate, load times, memory, battery, heat
7. Physics and collision: bugs, clipping, falling through the world
8. AI behavior: enemies, NPCs, pathfinding
9. Save and load system: data loss, corruption, cloud sync
10. Multiplayer and network: lag, desync, matchmaking, server load
11. Anti-cheat and exploits: hacks, duping, sequence breaks
12. Progression blockers: soft locks and hard locks
13. Tutorial and onboarding: how well players learn the game
14. Narrative: story, dialogue, consistency, pacing
15. Art: style consistency, asset quality, animation
16. Audio: music, sound effects, voice, mixing, volume balance
17. Visual effects: clarity, readability, performance cost
18. Game UI and HUD: clarity, clutter, information priority
19. Monetization: in-app purchases, ads, fairness, pay-to-win risk
20. Live operations: updates, events, patches, server stability
21. Platform requirements: console, store, and certification rules
22. Age rating and content compliance
23. Localization: language, culture, text fit, voice
24. Accessibility in games: colorblind modes, subtitles, remapping, difficulty options
25. Player retention and churn: where players quit
26. Build size and install size
27. Mod and user-generated content safety (if supported)

## 3. UX (User Experience)
1. User goals and tasks: can users do what they came to do
2. Information architecture: structure, labels, categories
3. Navigation: findability, menus, back behavior, breadcrumbs
4. User flows: steps, drop-off points, dead ends
5. Onboarding and first-time use
6. Task efficiency: clicks, time, effort
7. Error prevention and recovery: warnings, undo, clear messages
8. Feedback and system status: loading, success, failure signals
9. Consistency across screens and platforms
10. Cognitive load: too many choices or too much information
11. Search and filtering: quality of results
12. Forms and data entry: fields, validation, autofill
13. Checkout and payment flow (if applicable)
14. Sign-up, login, and password recovery
15. Content clarity: wording, tone, microcopy
16. Personalization and recommendations
17. Notifications: timing, volume, usefulness
18. Empty, loading, and error states
19. Help and support access: FAQ, chat, contact
20. Mobile and responsive experience
21. Cross-device continuity
22. Trust and credibility signals
23. Heuristic evaluation (expert review against known usability rules)
24. Usability testing results
25. User research gaps: personas, interviews, surveys
26. Analytics review: funnels, heatmaps, session recordings
27. Emotional response and satisfaction

## 4. UI (User Interface)
1. Layout: grid, spacing, alignment, hierarchy
2. Typography: font choice, sizes, line length, readability
3. Color: palette, contrast, meaning, consistency
4. Icons: clarity, style, consistent meaning
5. Buttons and controls: size, state, placement
6. Component consistency and reuse
7. Visual hierarchy: what draws attention first
8. Responsive behavior: screen sizes and orientation
9. Touch targets and tap areas
10. Interaction states: hover, focus, pressed, disabled
11. Animations and transitions: purpose, speed, smoothness
12. Imagery and illustration quality
13. Dark mode and theme support
14. Data display: tables, charts, lists
15. Modal, popup, and overlay use
16. Text overflow, truncation, and wrapping
17. Visual bugs: misalignment, clipping, overlap
18. Design-to-implementation match (design file vs real build)
19. Brand consistency
20. Platform guidelines compliance (iOS, Android, Windows, Web)

## 5. Design System and Visual Design
1. Design system completeness: tokens, components, rules
2. Style guide and brand guidelines
3. Component library versus real usage
4. Naming and file organization in design tools
5. Design handoff quality
6. Visual identity: logo, color, tone
7. Iconography and illustration set consistency
8. Motion design guidelines
9. Print and marketing material consistency
10. Design debt: old or duplicate patterns

## 6. Accessibility
1. Screen reader support
2. Keyboard navigation
3. Color contrast
4. Text size and zoom
5. Alternative text for images
6. Captions and transcripts
7. Focus order and focus visibility
8. Motion and flashing content safety
9. Form labels and error announcements
10. Standards compliance (WCAG, ADA, EN 301 549)
11. Cognitive accessibility: simple language, clear steps
12. Motor accessibility: alternative inputs, timing limits

## 7. End User Complaints and Feedback
1. Complaint volume and trends over time
2. Complaint categories: bugs, billing, usability, performance, content
3. Top recurring issues
4. Severity and impact of each issue
5. Resolution time and first-response time
6. Resolution rate and reopen rate
7. Support channel review: email, chat, phone, social media
8. Support agent quality and scripts
9. App store and website review analysis
10. Social media sentiment
11. Net Promoter Score (NPS) and satisfaction scores
12. Refund and cancellation reasons
13. Churn reasons
14. Feature requests versus delivered features
15. Complaint-to-fix traceability: did complaints lead to changes
16. Escalation process
17. Communication quality: tone, clarity, honesty
18. Repeat complainers and high-value customer issues
19. Regulatory complaints (consumer protection, data privacy)
20. Feedback collection methods: surveys, in-app forms, community forums

## 8. Quality Assurance and Testing Process
1. Test strategy and test plans
2. Manual versus automated testing balance
3. Bug tracking: severity, priority, aging bugs
4. Regression testing
5. Release criteria and sign-off
6. Beta and playtest programs
7. Device and platform test matrix
8. Load, stress, and soak testing
9. Security testing (penetration tests)
10. Localization testing
11. Escaped defects: bugs found by users instead of testers

## 9. Legal, Privacy, and Compliance
1. Data privacy: GDPR, CCPA, and local laws
2. Consent and cookie handling
3. Terms of service and privacy policy accuracy
4. Children's data and age protection (COPPA)
5. Intellectual property and asset licenses
6. Third-party SDK and tracking review
7. Payment compliance (PCI DSS)
8. Industry rules (health, finance, gambling, loot boxes)
9. Accessibility law compliance
10. Data breach readiness and reporting process
11. Export and regional restrictions

## 10. Content and Localization
1. Text accuracy and spelling
2. Tone of voice consistency
3. Translation quality
4. Cultural suitability
5. Date, time, currency, and number formats
6. Right-to-left language support
7. Legal and age-appropriate content
8. Content freshness (outdated information)

## 11. Business and Product
1. Product goals versus actual results
2. Key metrics: users, retention, conversion, revenue
3. Pricing and plans
4. Competitor comparison
5. Roadmap quality and priorities
6. Feature usage: used versus unused features
7. Market fit and target audience match
8. Cost review: development, hosting, support
9. Risk register
10. Vendor and third-party dependency risk

## 12. Team and Process
1. Development workflow and release cadence
2. Code review practice
3. Communication between design, development, QA, and support
4. Requirements quality: clear, testable, complete
5. Estimation and delivery accuracy
6. Knowledge sharing and bus factor (risk if one person leaves)
7. Incident response and post-mortems
8. Tooling and automation
9. Security training and awareness

## 13. Operations and Support Readiness
1. Monitoring and alerting coverage
2. Backup and disaster recovery tests
3. Service level targets (SLA/SLO) and actual results
4. Capacity planning
5. Maintenance windows and update process
6. Support documentation and internal knowledge base
7. Customer-facing status page and outage communication

## 14. Environmental and Ethical
1. Energy and resource use (device battery, server load)
2. Dark patterns: tricks that push users into actions
3. Addictive design and player wellbeing
4. Fairness and bias in algorithms
5. Transparency of data use and AI features
6. Inclusive representation in content and characters
