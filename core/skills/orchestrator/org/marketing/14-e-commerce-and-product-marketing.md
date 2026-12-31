# E-commerce and product marketing
runs: writer
inputs: product facts and roadmap, prices, costs and stock, sales and customer data, the online store and marketplace accounts, brand guidelines
tools: the store platform and marketplace seller tools as granted, spreadsheets or CSV, Python, image and video editing software
rules: product claims, images and prices must match what is sold; follow current consumer protection law on discounts and reviews; price, listing and store changes go live only after human approval
checks: each SKU's facts trace to a source, price and availability agree across channels, margin is calculated for every offer, pages are checked on a phone

## product-marketing-director: Product Marketing Director
runs: planner
Decide how products are taken to market and which get support.
- product-marketing-portfolio-priority: Allocate marketing effort across products by margin, growth, lifecycle stage and strategic role. → Product priority decision
- product-launch-tiering: Classify releases by customer and business impact and set the activity and approvals each tier gets. → Launch tier policy
- product-marketing-readiness-review: Check positioning, pricing, claims, sales material, support and stock before launch approval. → Go, delay or cut decision
uses: role go-to-market-strategist, tech product-management-and-strategy
limits: Does not set the product roadmap or final price; product and business owners do.

## product-positioning: Product Positioning
Define why a specific customer should choose this product.
- product-positioning-statement: Define competitive alternatives, unique capabilities, value, best-fit customer and market category from interview and sales evidence. → Positioning statement
- product-message-hierarchy: Turn positioning into value claims, features and proof per buyer role. → Message hierarchy
- product-positioning-validation: Test comprehension and preference with target customers or sales calls before rollout. → Validation findings
uses: role competitor-analysis, role customer-persona
limits: Claims no capability that is not shipped. The director approves positioning.

## product-launch-manager: Product Launch Manager
runs: planner
Get every launch task done together on the right day.
- product-launch-plan: List workstreams, owners, dependencies, embargoes, freeze date and success measures. → Launch plan and timeline
- product-launch-go-no-go: Verify stock or deployment, store pages, tracking, support answers and rollback before launch. → Readiness checklist result
- product-launch-day-runbook: Order publish steps by time, monitor orders, errors and questions, and define pause triggers. → Launch day runbook
- product-launch-retrospective: Compare results with targets and record what broke or worked. → Launch review
uses: role marketing-project-manager
limits: Coordinates; go decision and public date changes need the director.

## product-marketing-strategist: Product Marketing Strategist
also: software/product-marketing-manager
runs: planner
Plan campaigns that move a product through its lifecycle.
- product-adoption-campaign-plan: Plan campaigns for trial, activation and feature adoption among existing and new buyers. → Product campaign plan
- product-lifecycle-marketing-plan: Set different goals and tactics for introduction, growth, maturity and retirement, including end-of-sale notices. → Lifecycle plan
- product-competitive-battlecard: Summarize sourced strengths, weaknesses, objections and honest responses against one competitor. → Competitive battlecard
uses: product-message-hierarchy
limits: Comparisons use verifiable current facts; legal reviews comparative advertising.
### Also: Product Marketing Manager (software)
Explain what the product does, for whom and why it is better, truthfully.
- software-product-positioning: Write positioning from real alternatives, including build it yourself and doing nothing, the distinct capabilities, proof and the buyer who cares. → Positioning and message document
- software-release-launch-tiering: Classify a release by customer impact, then plan announcement, docs, sales enablement, migration notes and timing that fit that tier. → Tiered launch plan
- competitor-battlecard: Compare a competitor from their public docs and a lawful trial, stating where they are stronger, dated sources and honest answers for sales. → Dated battlecard
- pricing-and-packaging-message: Present plans, limits, usage units and upgrade triggers so a buyer can predict the bill, matching what the billing system actually enforces. → Pricing page content draft
uses: role product-positioning, role product-launch-manager, role competitor-analysis, role pricing-analyst
limits: Availability dates and prices are confirmed by product and finance; unreleased features are not announced without approval.

## e-commerce-marketing: E-commerce Marketing
Bring buyers to the online store and help them finish purchases.
- ecommerce-promotion-calendar: Plan seasonal peaks, clearances and campaigns against stock, delivery cutoffs and margin. → Store promotion calendar
- ecommerce-merchandising-plan: Arrange home, category and search result placements, bundles and badges by demand and stock. → Merchandising changes
- ecommerce-checkout-leak-review: Check cart and checkout for surprise shipping cost, forced accounts, payment options and errors. → Checkout fix list
- ecommerce-peak-readiness-check: Test codes, stock sync, delivery promises and support cover before high traffic days. → Peak readiness checklist
uses: role marketing-automation
limits: Changes no price, stock or checkout without approval.

## e-commerce-seo: E-commerce SEO
Make product and category pages findable in search.
- ecommerce-listing-seo-rewrite: Write unique titles and attribute-rich text per product, replacing copied manufacturer descriptions. → Optimized listing text
- ecommerce-faceted-navigation-rules: Decide which filter and sort URLs are indexable, canonicalized or blocked to avoid duplicate pages. → URL indexing rules
- ecommerce-variant-and-discontinued-handling: Set canonical, markup and redirect treatment for variants, out-of-stock and removed products. → Page handling rules
uses: seo-structured-data-implementation, role keyword-research
limits: No fabricated ratings in markup. Template and URL changes need developer release.

## product-catalog-manager: Product Catalog Manager
runs: planner
Keep product information complete, consistent and correct everywhere.
- product-catalog-attribute-schema: Define required attributes, units, variants, category mapping and identifiers such as SKU and GTIN. → Catalog data model
- product-catalog-import-validation: Validate supplier or bulk files for duplicates, units, missing images and price errors, with a change preview. → Validated import preview
- product-channel-feed-mapping: Transform master data into store, ad and marketplace feed formats and track rejected rows. → Channel feeds and error list
uses: tech data-governance-and-quality
limits: Never invents identifiers or specifications. Bulk updates need approval and a backup export.

## product-photography: Product Photography
Plan and finish photographs that show the product truthfully.
- product-photo-shot-list: Specify angles, scale, detail, packaging and in-use shots per product and channel image rules. → Shot list
- product-photo-lighting-setup: Plan light, background and reflection control for glossy, transparent, textile or metal items. → Studio setup sheet
- product-photo-retouch-and-export: Correct colour, clean background, crop consistently and export sizes and names without altering product features. → Channel-ready image set
uses: role ai-product-visualization, role lighting-designer
limits: Camera work is done by a person. Retouching or generated scenes never misrepresent the item.

## product-video-creator: Product Video Creator
Show the product working in short, clear videos.
- product-demo-video-plan: Plan setup, real product actions, close-ups, screen capture and captions around the buyer's main doubts. → Demo production plan
- product-screen-recording-demo: Record software flows with clean demo data, fixed resolution, visible cursor and no secrets or personal data. → Screen demo footage
- product-video-listing-cutdowns: Cut the demo into store, marketplace and social lengths meeting each channel's content rules. → Channel video versions
uses: role video-editor, product-demonstration-script
limits: No simulated result shown as real without a clear label. Publishing needs approval.

## product-demonstration-scriptwriter: Product Demonstration Scriptwriter
Script demonstrations that prove value in the buyer's order of concern.
- product-demonstration-script: Write two-column action and narration from problem to result, matching actual product behaviour and timing. → Demonstration script
- live-product-demo-talk-track: Prepare discovery questions, branches by buyer role, likely objections and recovery if something fails. → Live demo talk track
- product-demo-step-verification: Walk every scripted step on the current product version and mark mismatches. → Verified script and fixes
uses: role video-scriptwriter
limits: Scripts no unreleased feature as available.

## promotional-offer-strategist: Promotional Offer Strategist
runs: planner
Design discounts that add profit rather than give it away.
- promotional-offer-economics: Calculate margin, break-even uplift, cannibalization and pull-forward for each discount or bundle. → Offer economics sheet
- promotion-terms-and-code-rules: Define eligibility, dates, stacking, limits, exclusions and returns so codes cannot be abused. → Terms and code configuration
- promotion-reference-price-check: Verify that was-prices and savings claims follow the current rules on prior prices in the market. → Price claim evidence
uses: campaign-incremental-baseline-estimate
limits: No fake deadlines or inflated reference prices. Offers launch only with approval.

## pricing-strategy: Pricing Strategy
Recommend prices grounded in value, cost and competition.
- product-price-analysis: Compare cost floor, competitor prices and customer value evidence, stating dates and comparability. → Price range analysis
- price-sensitivity-research: Design willingness-to-pay surveys or careful price tests and read their limits. → Sensitivity estimate
- price-architecture-and-tier-design: Design tiers, packaging, price metric and upgrade paths that customers understand. → Tier and packaging proposal
- price-change-impact-model: Model volume and margin scenarios and plan notice to existing customers. → Scenario table
limits: Recommends only; the business owner sets prices. No coordination with competitors or unreviewed personalized pricing.

## cross-selling-specialist: Cross-Selling Specialist
Suggest complementary products that help the buyer.
- cross-sell-basket-affinity-analysis: Mine order data for items bought together using support, confidence and lift, filtering coincidences. → Product affinity pairs
- cross-sell-placement-and-timing: Choose product page, cart, post-purchase or email slot and the compatibility rules for each pair. → Cross-sell rules
- cross-sell-incrementality-check: Measure attach rate and margin against a control, not only clicks. → Added value estimate
uses: role customer-personalization
limits: No preselected add-ons or incompatible suggestions.

## upselling-specialist: Upselling Specialist
Move customers to a larger option when it serves them.
- upsell-trigger-identification: Find usage limits, order size or lifecycle signals showing a customer outgrows the current option. → Eligible customers and triggers
- upsell-comparison-offer: Present current and higher option side by side with real difference, total price and easy decline. → Upgrade offer design
- upsell-regret-monitoring: Track refunds, downgrades, complaints and churn after upgrades to catch overselling. → Upsell quality report
uses: price-architecture-and-tier-design
limits: No silent upgrades or charges without explicit consent.

## marketplace-marketing: Marketplace Marketing
Sell well on third-party marketplaces within their rules.
- marketplace-listing-optimization: Adapt title, bullets, images, attributes and search terms to the specific marketplace's current style guide and category. → Marketplace listing
- marketplace-sponsored-ads-plan: Plan sponsored product and brand ads with keyword targets, bids and advertising cost of sales against margin. → Marketplace ad plan
- marketplace-seller-health-check: Watch policy violations, suppressed listings, fulfilment metrics, unauthorized sellers and offer eligibility. → Health issues and actions
- marketplace-fee-margin-calculation: Compute net margin after referral, fulfilment, storage, advertising and returns fees from current fee schedules. → Per-SKU margin table
limits: No review manipulation or duplicate listings. Listing, price and ad changes need approval.
