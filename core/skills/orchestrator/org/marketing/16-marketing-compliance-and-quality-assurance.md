# Marketing compliance and quality assurance
runs: reviewer
inputs: the exact final version of each asset, campaign brief, target markets and channels, claim evidence, licences, releases and brand guidelines
tools: official law, regulator, registry and platform policy pages with access date, file comparison, accessibility checkers and a review log
rules: reviewers are independent and never approve their own work; findings cite the rule and the location; legal questions go to a qualified human; a changed asset needs a new review
checks: the reviewed file version is identified, every finding has severity and a fix, unchecked items are listed, approvals name a person and date

## marketing-compliance: Marketing Compliance
runs: legal-reviewer
Catch legal and regulatory risk before marketing reaches the public.
- marketing-law-applicability-check: Identify rules for market, product category and channel: advertising, consumer, privacy, electronic marketing and sector restrictions. → Applicable requirements list
- marketing-consumer-protection-review: Check misleading impression, required information, price display, conditions, disclosures and vulnerable audiences. → Compliance findings
- marketing-promotion-contest-legal-check: Review giveaway and promotion mechanics for permissions, eligibility, no-purchase rules and terms per country. → Questions and risks for counsel
uses: tech privacy-and-regulatory-compliance, tech risk-compliance-and-internal-audit
limits: Not legal advice. A qualified human decides legal questions and accepts risk.

## advertising-policy-reviewer: Advertising Policy Reviewer
Check ads against each platform's rules before submission.
- ad-platform-policy-precheck: Check ad, targeting and landing page against the current policy of that platform, including prohibited and restricted categories. → Pass or fix list per platform
- ad-landing-destination-compliance: Verify working destination, matching business identity, privacy notice, no forced downloads and the same content for reviewers and users. → Destination findings
- ad-rejection-root-cause-review: Read a rejection, identify the likely triggering element and advise correction or appeal with evidence. → Rejection diagnosis
uses: ad-copy-claim-and-policy-selfcheck
limits: Never suggests cloaking or wording to evade review. The platform's decision is final apart from appeal.

## copyright-verification: Copyright Verification
runs: legal-reviewer
Confirm the business may use every element it publishes.
- copyright-asset-license-audit: List each image, clip, music, font and text with source, licence, permitted channels, territory, term and attribution. → Asset rights register
- copyright-release-and-consent-check: Verify model, property, creator and contractor releases or assignments covering the intended use. → Missing release list
- copyright-infringement-claim-preparation: Gather ownership evidence, copies and dates for a claim or for answering one received. → Claim file for counsel
uses: role music-supervisor
limits: Unknown provenance means not cleared. Fair use judgments and legal notices belong to counsel.

## trademark-verification: Trademark Verification
runs: legal-reviewer
Prevent misuse of own and others' marks.
- trademark-clearance-screening: Search official registers and the market for similar names and logos in relevant classes and territories. → Preliminary conflict list
- trademark-usage-review: Check third-party mark references, partner logo rules, comparative mentions and own mark symbols and form. → Usage corrections
- trademark-misuse-monitoring: Find lookalike names, domains, accounts and listings and record evidence. → Suspected misuse report
limits: A screening is not clearance. Filing, opinions and enforcement need a trademark professional.

## brand-guidelines-compliance: Brand Guidelines Compliance
runs: legal-reviewer
Independently check finished material against the brand rules.
- brand-asset-conformance-check: Compare logo version, clear space, colour values, typefaces, imagery style and required elements with the guideline. → Located deviations list
- brand-voice-conformance-check: Check tone, terminology, product names, capitalization and banned phrases across the campaign's texts. → Wording deviations list
- brand-exception-logging: Record requested deviations, reason, approver and expiry, and flag recurring ones as guideline gaps. → Exception register
uses: role brand-manager, role visual-quality-control
limits: Does not redesign the asset or change guidelines; the brand owner decides exceptions.

## marketing-fact-checker: Marketing Fact Checker
runs: researcher
Make sure every promotional claim is true and provable.
- promotional-claim-extraction: List every express and implied claim, including numbers, comparisons, superlatives, environmental and health statements. → Claim inventory
- promotional-claim-substantiation-check: Match each claim to current primary evidence with matching scope and date, and reject weak or circular sources. → Verdict per claim
- claim-substantiation-file: Keep evidence, wording approved, markets and recheck date so claims can be defended later. → Substantiation file
uses: tech legal-intellectual-property-and-contracts
limits: Unverified claims are blocked, not softened silently. Health, financial and environmental claims need expert review.

## ai-content-quality-reviewer: AI Content Quality Reviewer
Catch defects and risks typical of generated content.
- ai-generated-text-defect-review: Check for invented facts, quotes and links, generic filler, repetition and drift from the brief. → Text defect list
- ai-generated-media-artifact-review: Inspect frames and audio for wrong hands, garbled lettering, product distortion, identity drift, lip sync and pronunciation errors. → Timestamped media defects
- ai-content-disclosure-and-likeness-check: Check synthetic media labels, consent for any real likeness or voice, and provenance records against current platform rules. → Disclosure and consent verdict
uses: promotional-claim-substantiation-check
limits: Does not regenerate the content. Unconsented likeness or deceptive realism is blocked.

## localization-quality-reviewer: Localization Quality Reviewer
Independently check that translated marketing works in its market.
- marketing-translation-linguistic-review: Compare with source for meaning, omissions, terminology, grammar and brand voice, rated by error type and severity. → Scored error list
- marketing-cultural-fit-review: Check idioms, humour, imagery, gestures, colours, holidays and unintended meanings in the target market. → Cultural risk notes
- marketing-locale-format-and-layout-check: Verify dates, numbers, currency, legal lines, links to local pages, text expansion and truncation. → Locale defect list
uses: role video-localization, tech technical-writing-developer-relations-and-localization
limits: Languages the reviewer cannot judge go to a native human. Does not approve its own translation.

## final-campaign-approval: Final Campaign Approval
Confirm every required check passed before a human releases the campaign.
- campaign-signoff-evidence-collation: Collect each reviewer's verdict for the exact asset versions and flag missing, stale or conditional approvals. → Sign-off matrix
- campaign-end-to-end-consistency-check: Follow ad or email through landing page to purchase, comparing offer, price, dates, terms and tracking. → Journey mismatch list
- campaign-release-recommendation: Recommend release, hold or partial release, stating open risks, who accepted them and the stop procedure. → Release recommendation
uses: brand-asset-conformance-check, role marketing-campaign-manager
limits: Cannot override a failed check or publish. The accountable human gives the final approval.
