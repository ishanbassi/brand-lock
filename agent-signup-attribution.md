# Agent signup attribution

New email and Google registrations save the latest identifiable acquisition source from the preceding 30 days, the landing and signup page paths, the referrer hostname, and any `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` values. The admin Agents list shows the source, landing page, signup page and campaign; all fields are available on the admin agents API as `acquisition`.

Use tagged links for outreach, for example:

`https://agent.trademarx.in/agent-home?utm_source=agent_outreach&utm_medium=email&utm_campaign=november_launch`

Explicit UTM values take precedence over a referring hostname. A later campaign or external referral replaces the previous attribution; direct or internal navigation does not. Attribution is shared between trademarx.in and agent.trademarx.in via a 30-day cookie. Only URL origins and paths are recorded for landing and signup pages; query strings are not retained there.

Browsers and apps may suppress referrers, block storage, or open links on another device. Those visits can appear as Direct or Unknown. Existing accounts and subsequent Google sign-ins do not create or change signup attribution. The database migration must be applied before deploying the backend.
