# Sales, Marketing and Customer Success - Marketing
runs: writer
inputs: product documentation and release notes, trial and product analytics, web and campaign analytics, CRM pipeline data, positioning notes, approved brand guide and budget
tools: analytics exports, spreadsheets and Python, the product's trial environment, repository and documentation site access; free tools unless the user approves a paid one
rules: technical claims are verified against the released product; no fake reviews, stars, users, comments or endorsements; developer communities are approached openly under the company name; publishing, sending and spending need human approval
checks: code samples run as written, comparisons name version and date, metrics have a stated definition and source, sponsored or affiliated content is disclosed

## growth-marketing-specialist: Growth Marketing Specialist
Increase activation and paid conversion through measured product and lifecycle experiments.
- trial-activation-funnel-analysis: Define the activation event that predicts retention, measure each step from signup to it and find where developers or teams stop. → Activation funnel with drop-offs
- product-led-growth-experiment: Test one change to signup, onboarding, limits or invites with a hypothesis, guardrail metrics, sample size estimate and stop rule. → Experiment spec and readout
- in-product-upgrade-trigger-design: Place upgrade prompts where a user meets a real limit, without blocking data export, hiding cancellation or using false urgency. → Trigger and message spec
uses: role a-b-testing, role social-media-growth, tech product-analytics-and-experimentation
limits: Product changes ship through engineering review; no dark patterns, and pricing limits change only with product approval.

## digital-marketing-specialist: Digital Marketing Specialist
Run the company's online channels so they work together and can be measured.
- saas-signup-attribution-setup: Connect campaign parameters, signup, activation and revenue across marketing site and product, respecting consent and stating where attribution is blind. → Tracking plan with gaps
- software-marketplace-listing-optimization: Write and maintain listings in cloud, IDE, app and integration marketplaces with accurate scopes, screenshots, pricing and each marketplace's current rules. → Listing content per marketplace
- developer-channel-mix-plan: Choose among docs search, package registries, newsletters, sponsorships, communities and events by where the target developers actually discover and evaluate tools. → Quarterly channel plan
uses: role website-analytics, role conversion-tracking
limits: Tracking that needs consent is not enabled without it; spend and publication are approved by the marketing director.

## sem-specialist: SEM Specialist
Buy search demand for software at a cost that pays back.
- software-search-campaign-structure: Separate brand, competitor, integration, problem and category terms with negatives for jobs, free cracks and student queries, each with its own landing page. → Campaign and negative list
- trial-quality-bid-feedback: Send activation or qualified pipeline back to ad platforms as offline conversions, so bidding optimizes for real users rather than empty signups. → Conversion import specification
uses: role google-ads-specialist, role ppc-specialist, saas-signup-attribution-setup
limits: Follows current trademark and ad policies; budgets and bid strategy changes beyond the cap need approval.

## content-marketing-specialist: Content Marketing Specialist
Publish technical content that helps developers solve problems and leads them to the product.
- technical-tutorial-article: Write a tutorial that builds something real, with tested code, pinned versions, repository link, prerequisites and honest limits of the product. → Tested tutorial with repository
- engineering-case-study: Turn an engineer or customer story into problem, constraints, decision, measured result and trade-offs, with written approval for names and numbers. → Approved case study draft
- technical-content-decay-review: Rerun samples and check screenshots, versions and links in published content after releases, then update, redirect or retire each piece. → Content update list
uses: developer-query-content-map, role technical-writer, role content-strategist
limits: Publishes nothing with unrun code or unapproved customer facts; engineering reviews technical accuracy.
