# Integration and API Ecosystems (part 1)
runs: implementer
inputs: the application repository, the integration requirement with data fields, direction and volume, the vendor's current API documentation, sandbox accounts and sample payloads
tools: the official or project SDK, HTTP client, webhook replay and tunnel tools approved by the project, the project's tests and logs; secrets come from the secret store and are never printed
rules: check the current API version, scopes, limits and terms before coding; least privilege scopes; writes to live tenants, money movement and bulk messaging need human approval
checks: authentication, pagination, rate limiting, retries, duplicate delivery and partial failure have tests, field mapping is documented, no token or personal data in logs

## microsoft-graph-integration: Microsoft Graph Integration
Integrate applications with Microsoft 365 data through Microsoft Graph.
- msgraph-entra-permission-and-consent-setup: Register the app in Entra ID, choose delegated or application permissions, obtain admin consent and restrict mailbox or site access where Graph supports it. → App registration and permission list
- msgraph-change-notification-subscriptions: Answer the validation token handshake, check clientState, renew expiring subscriptions, handle lifecycle notifications and backfill missed changes with delta queries. → Resilient subscription handler
- msgraph-throttling-and-paging-client: Follow nextLink and deltaLink, honour Retry-After on 429 responses, use JSON batching within its limits and request only selected properties. → Graph client with limit handling
uses: role microsoft-entra-id-specialist, role microsoft-365-administrator
limits: Tenant wide consent is granted by a tenant administrator; sending mail or deleting content for users needs approval.

## google-workspace-apis-integration: Google Workspace APIs Integration
Integrate with Gmail, Drive, Calendar and other Workspace APIs.
- google-workspace-oauth-and-delegation: Choose user consent or service account with domain wide delegation, minimize sensitive and restricted scopes and plan the app verification Google requires for them. → Auth design and scope justification
- google-workspace-watch-and-incremental-sync: Set up Gmail Pub/Sub or Drive and Calendar watch channels, renew them, sync by history ID or sync token and rebuild when it expires. → Incremental sync with recovery
- google-drive-and-calendar-data-mapping: Handle shared drives, shortcuts, exports of native documents, permissions, recurring event exceptions and time zones without flattening their meaning between systems. → Field and behaviour mapping
uses: role google-cloud-specialist, tech api-protocol-and-contract-engineering
limits: Delegation is authorized by a Workspace administrator; access to other users' mail or files needs a stated lawful purpose.

## microsoft-dynamics-365-integration: Microsoft Dynamics 365 Integration
Integrate with Dynamics 365 and Dataverse records and processes.
- dataverse-web-api-record-mapping: Map tables, lookups with OData bind, choice values and business units, upsert by alternate keys and use ETags to avoid overwriting newer changes. → Dataverse mapping and client
- dataverse-webhook-and-change-tracking: Register webhooks or service endpoints for row events, secure them, avoid plugin loops and recover gaps through change tracking delta queries. → Event handling with reconciliation
- dynamics-application-user-and-api-limits: Create an Entra app with a Dataverse application user and narrow security role, then handle service protection limits and Retry-After. → Service identity and throttling handling
uses: role dynamics-365-specialist, role power-platform-specialist
limits: Finance and Operations apps use different data entities, so confirm the product; production solution imports need administrator approval.

## stripe-integration: Stripe Integration
Take payments and subscriptions through Stripe correctly.
- stripe-payment-intent-and-sca-flow: Create PaymentIntents with idempotency keys, complete required authentication on the client and fulfil only from server side confirmed status or webhook events. → Checkout and payment implementation
- stripe-webhook-signature-and-event-processing: Verify the Stripe-Signature header on the raw body, deduplicate event IDs, tolerate retries and reordering and fetch current object state. → Verified webhook handler
- stripe-subscription-billing-lifecycle: Model trials, proration, failed payment retries, cancellations and entitlements, simulating time with test clocks in a sandbox before going live. → Billing state mapping and tests
uses: payment-state-machine-design, role payments-engineer
limits: Uses test mode and restricted keys; refunds, payouts, price changes and live keys need authorized staff.

## paypal-integration: PayPal Integration
Accept and manage PayPal payments through its REST APIs.
- paypal-orders-v2-checkout-flow: Create and capture orders on the server with OAuth client tokens and PayPal-Request-Id, handling payer approval, pending captures and declined instruments. → Checkout integration
- paypal-webhook-verification-handling: Verify each notification through PayPal's signature verification, deduplicate by event ID and reconcile captures, reversals and refunds with orders after every delivery. → Verified notification handler
- paypal-dispute-and-refund-operations: Retrieve dispute details and deadlines, assemble shipping or service evidence and issue approved full or partial refunds idempotently after human approval. → Dispute evidence and refund log
uses: checkout-webhook-order-reconciliation, role payment-integration-engineer
limits: Sandbox accounts for testing; dispute responses, refunds and payouts are approved by a person.

## adyen-integration: Adyen Integration
Integrate Adyen checkout and payment lifecycle.
- adyen-checkout-sessions-integration: Use the sessions or payments flow with Drop-in or Components, handle redirect and additional action details and send amounts in minor units. → Working Adyen checkout
- adyen-hmac-webhook-processing: Validate HMAC signatures, acknowledge as the current documentation requires, deduplicate by reference and event code and treat the success field as decisive. → Webhook processor with tests
- adyen-modification-and-settlement-matching: Send captures, cancels and refunds as asynchronous requests, track each by PSP reference and match settlement reports to orders and their ledger entries. → Modification tracking and reconciliation
uses: payment-settlement-reconciliation, pci-scope-reduction-design
limits: API keys stay server side; merchant account settings, live endpoint and refunds are controlled by authorized staff.

## shopify-integration: Shopify Integration
Build apps and syncs on Shopify's Admin APIs.
- shopify-app-auth-and-scopes: Implement the current OAuth or token exchange flow and session tokens, request minimal access scopes and handle uninstall and protected customer data approval. → App authentication setup
- shopify-graphql-cost-and-bulk-operations: Query the GraphQL Admin API within cost based throttling, use bulk operations for large exports and migrate before the pinned version retires. → Throttled and bulk data client
- shopify-webhook-and-compliance-topics: Verify the HMAC header on raw payloads, respond quickly, deduplicate, implement mandatory privacy topics and reconcile because delivery is not guaranteed. → Webhook handlers with reconciliation
uses: product-information-model, role commerce-architect
limits: Use development stores; publishing an app and writing to a merchant's live catalogue or orders need approval.

## woocommerce-integration: WooCommerce Integration
Connect WooCommerce stores, which run on varied WordPress hosting.
- woocommerce-rest-key-and-pagination-client: Use consumer keys with least permission over HTTPS, page through results by headers and tolerate host specific timeouts, caching and security plugins. → Store API client
- woocommerce-webhook-and-cron-reliability: Check the signature header, handle delayed WP-Cron delivery and webhooks disabled after repeated failures, and reconcile orders by modified date. → Reliable order sync
- woocommerce-order-storage-compatible-extension: Extend through hooks and CRUD classes compatible with High-Performance Order Storage and block checkout, never querying order data as posts. → Compatible plugin code
uses: role php-specialist, tech php-and-ruby-backend-engineering
limits: Test on a staging copy; plugin installs, updates and live order changes need the store owner's approval.

## slack-integration: Slack Integration
Build Slack apps that respond quickly and ask for little.
- slack-app-install-scopes-and-tokens: Configure OAuth installation, separate bot and user tokens, request minimal scopes and store tokens per workspace with uninstall and revocation handling. → App manifest and token handling
- slack-event-and-signature-handling: Verify the signing secret with timestamp, answer the URL challenge, acknowledge within three seconds, process later and ignore retried duplicates. → Verified event receiver
- slack-block-kit-interaction-flow: Build messages and modals with Block Kit, use trigger IDs before they expire and post within per method rate limits honouring Retry-After. → Interactive workflow with tests
uses: role api-engineer, tech api-protocol-and-contract-engineering
limits: Workspace administrators approve installation; broadcasts and message history access need explicit approval.

## discord-integration: Discord Integration
Build Discord bots and interactions within intent and rate rules.
- discord-interaction-endpoint-and-commands: Register slash commands, verify Ed25519 signatures, answer pings and respond or defer within three seconds, using ephemeral replies for private results. → Command handlers with verification
- discord-gateway-session-and-intents: Manage heartbeat, resume, sharding and only the needed intents, noting which privileged intents require approval and review before the bot reaches many servers. → Stable gateway client
- discord-permission-and-rate-bucket-handling: Compute guild and channel permissions, follow rate limit headers per bucket and global limits and fail clearly when a channel denies access. → Permission checks and limiter
uses: role websocket-specialist, product-forum-moderation-rules
limits: No self-bots or unsolicited direct messages; bans and mass deletions are approved by server moderators.

## telegram-integration: Telegram Integration
Build Telegram Bot API integrations that do not lose or repeat updates.
- telegram-webhook-or-polling-setup: Choose webhook or long polling, check the secret token header, deduplicate by update ID and keep the bot token out of URLs in logs. → Update receiver
- telegram-conversation-and-keyboard-flow: Handle commands, inline keyboards and callback queries with per chat state, group privacy mode and users who have never started the bot. → Conversation flow with tests
- telegram-send-limit-and-chat-migration: Queue messages, honour retry_after on 429, handle blocked users, group to supergroup ID changes and current file size limits without dropping messages. → Delivery queue with error rules
uses: role background-processing-specialist, tech serverless-and-background-processing
limits: Messages only users or chats that opted in; broadcasts need approval.

## whatsapp-business-integration: WhatsApp Business Integration
Send and receive business messages under WhatsApp Business Platform rules.
- whatsapp-cloud-api-onboarding-and-tokens: Set up the business account, phone number and system user token with minimal permissions, using test numbers before registering the real one. → Configured Cloud API access
- whatsapp-template-and-service-window-logic: Choose approved template categories outside the customer service window, record opt-in and opt-out and check current pricing and policy before sending. → Message eligibility rules
- whatsapp-webhook-and-delivery-status: Answer the verification challenge, check the X-Hub-Signature-256 header, deduplicate messages, fetch media promptly and track sent, delivered, read and failed states. → Webhook handler with status tracking
uses: developer-social-question-routing, role twilio-integration
limits: No messaging without opt-in; bulk sends, templates and business verification are approved by the account owner.
