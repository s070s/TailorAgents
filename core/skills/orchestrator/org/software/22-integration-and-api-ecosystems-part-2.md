# Integration and API Ecosystems (part 2)
runs: implementer
inputs: the application repository, the integration requirement with data fields, direction and volume, the vendor's current API documentation, sandbox or test organization and sample payloads
tools: the official or project SDK, HTTP client, approved webhook test tools and local emulators, the project's tests and logs; credentials come from the secret store or workload identity
rules: check the current API version, scopes, quotas and deprecation notices before coding; least privilege; destructive calls, production writes and paid usage need human approval
checks: auth expiry, pagination, throttling, retries, duplicate events and partial failure are tested, mappings are documented, secrets and personal data stay out of logs

## confluence-integration: Confluence Integration
Publish and read Confluence content without destroying edits.
- confluence-page-publish-and-versioning: Create or update pages by space and parent with the next version number, resolve conflicts and keep manually edited sections intact. → Publishing job with conflict handling
- confluence-content-format-conversion: Convert Markdown or HTML to storage format or ADF, preserving tables, code blocks, links, attachments and macros, and report unsupported elements. → Converter with fidelity tests
- confluence-cql-search-and-permission-aware-read: Search with CQL, page through results and respect space and page restrictions so indexed content is never shown to unauthorized users. → Permission aware content retrieval
uses: role knowledge-base-manager, role atlassian-administrator
limits: Does not delete pages or widen space permissions; publishing outside the team needs the content owner.

## notion-integration: Notion Integration
Read and write Notion pages and databases shared with an integration.
- notion-integration-access-and-versioning: Use internal token or OAuth with minimal capabilities, confirm pages are shared with the integration and pin the Notion-Version header. → Connected and pinned client
- notion-database-property-mapping: Map databases or data sources and typed properties such as relations, rollups, people and dates, detecting schema changes users make. → Property mapping with validation
- notion-block-tree-sync: Read and append nested blocks within page size and rate limits, resume interrupted runs and verify webhook signatures where events are used. → Resumable content sync
uses: role knowledge-management-specialist, confluence-content-format-conversion
limits: Does not archive or overwrite user content without approval; access is only what the owner shared.

## linear-integration: Linear Integration
Connect Linear issues and projects to engineering tools.
- linear-graphql-client-and-limits: Query with cursor pagination and field selection, stay within request and complexity limits and handle GraphQL errors returned with partial data. → Linear API client
- linear-webhook-signature-and-state-mapping: Verify the signature and timestamp, then map each team's workflow states, labels and priorities rather than assuming common names across the workspace. → Event handler and state mapping
- linear-git-and-support-linking: Link commits, pull requests and support tickets to issues with stable identifiers, avoiding duplicate issues and repeated comments on redelivery. → Linking automation
uses: role product-operations-manager, github-webhook-delivery-processing
limits: Workspace keys and OAuth apps are approved by an admin; closing or deleting issues in bulk needs approval.

## hubspot-integration: HubSpot Integration
Synchronize CRM records with HubSpot cleanly.
- hubspot-crm-object-and-association-upsert: Upsert contacts, companies, deals and custom objects by unique properties in batches, set associations and handle partial batch errors without retrying successful rows. → Idempotent CRM sync
- hubspot-webhook-v3-signature-processing: Validate the v3 signature and timestamp, handle batched unordered events and fetch current record state before acting on any of them. → Verified webhook consumer
- hubspot-property-and-consent-mapping: Map internal property names, pipelines, stages, owners and subscription status, keeping consent from being overwritten by another system with stale values. → Property mapping document
uses: product-event-to-crm-sync, role crm-manager
limits: Use a test account first; marketing sends, merges and mass updates are approved by the CRM owner.

## zendesk-integration: Zendesk Integration
Exchange tickets, users and help content with Zendesk.
- zendesk-ticket-sync-and-collision-control: Map custom field IDs, statuses and public or private comments, use safe update timestamps and avoid echoing changes back through triggers. → Ticket synchronization
- zendesk-incremental-export-consumer: Pull changes with cursor based incremental exports, persist the cursor, honour plan rate limits and handle deleted or merged records. → Incremental data feed
- zendesk-webhook-and-trigger-security: Verify the webhook signature with timestamp, design trigger conditions that cannot loop and keep attachment and requester data protected in every payload. → Secure event integration
uses: support-ticket-triage, role support-operations-specialist
limits: Replies visible to customers, ticket deletion and trigger changes in production need approval.

## twilio-integration: Twilio Integration
Send messages and handle calls through Twilio safely.
- twilio-messaging-status-and-opt-out: Send through messaging services, track status callbacks and error codes, respect STOP replies and check sender registration rules per destination country. → Messaging flow with status tracking
- twilio-voice-twiml-call-flow: Build TwiML call flows with timeouts, fallbacks, voicemail, recording consent notices and validated request signatures on every callback from the provider. → Call flow with tests
- twilio-fraud-and-spend-guard: Limit destinations, verification attempts and send rates against SMS pumping, scope API keys and alert on unusual spend or sudden traffic. → Abuse controls and alerts
uses: role backend-engineer, role security-operations-analyst
limits: Uses test credentials first; number purchases, campaigns and recording need approval and legal basis.

## sendgrid-integration: SendGrid Integration
Send application email through SendGrid and know what happened.
- sendgrid-domain-authentication-setup: Plan SPF, DKIM and DMARC records, subusers or IP strategy and scoped API keys, then confirm alignment with test messages. → DNS records and verification results
- sendgrid-mail-send-and-templates: Send with dynamic templates and personalizations, treat accepted as not delivered, retry safely without duplicates and use sandbox mode in tests. → Sending service with tests
- sendgrid-event-webhook-and-suppressions: Verify signed event webhooks, record bounces, blocks and spam reports and stop sending to suppressed addresses until a person confirms it is safe. → Delivery event processor
uses: developer-email-deliverability-check, product-change-email-notice
limits: DNS changes are made by the domain owner; bulk sends and removing suppressions need approval.
