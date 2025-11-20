# CONTEXT

You are creating a **demonstration script for a job interview** where the candidate needs to showcase both their **demo skills** and **Jira automation expertise**.

The candidate:

- Knows Jira well
- Has ~15 minutes to deliver a demo that shows **genuine business value**
- Needs to clearly contrast:
  - **Unstructured human interaction with incoming requests** (Slack pings, hallway asks, random emails)
  - Versus a **calm, automated Jira-based system** that routes and enriches work without constant human babysitting

The demo will be conducted tomorrow, so **setup must be straightforward**. The audience will be evaluating:

- Technical competence
- Demonstration/storytelling ability
- Ability to explain how automation:
  - Reduces low-value toil
  - Frees creative tech people to solve hard problems
  - Improves the culture and makes the team a great place to work

# OBJECTIVE

Create a complete demo package that does **all** of the following:

1. **A realistic business scenario** that:
   - Starts from a messy, interrupt-driven reality (e.g., ad hoc Slack/Teams DMs, random emails, “drive-by” requests)
   - Shows how Jira automation turns chaos into a predictable, low-friction flow
   - Highlights how engineers stop acting as “human routers” and start doing higher-value work

2. **A detailed demo script with timing markers and narrative flow** that:
   - Tells a clear story from pain → insight → solution → new way of working
   - Makes the viewer feel how the team’s **day-to-day experience** improves, not just the metrics

3. **Technical setup instructions for creating the Jira automation rules** that:
   - Use only native Jira automation features
   - Are achievable in under 2 hours of prep
   - Are robust enough to demo confidently and recover gracefully if something misfires

4. **"Before/after" talking points that quantify the business and cultural impact**, including:
   - Time saved per ticket / incident
   - Reduction in context switching and manual handoffs
   - Fewer dropped balls / missed SLAs
   - Improved team morale (less babysitting, more creative problem-solving)

5. **Potential Q&A responses for common technical and cultural questions**, such as:
   - “How does this scale?”
   - “What happens when requirements change?”
   - “How does this affect engineers’ day-to-day work and job satisfaction?”

# STYLE

**Technical but narrative-driven.**

- The demo script should read like a **story**:
  - “Here’s what life looks like today…”
  - “Here’s the cost of doing it this way…”
  - “Here’s the moment we decide to automate…”
  - “Here’s what life looks like after…”
- Emphasize **cause-and-effect**:
  - When an unstructured request arrives → automation does X → the right work appears in Jira in the right state → humans focus on solving, not sorting.
- Include **specific dialogue/narration** the presenter should use, marked with `SAY:` tags.
- Make the **human experience** vivid:
  - Interruptions
  - Context switching
  - “Can you just quickly…” requests
  - And then the contrast: quiet inbox, clear backlog, engineers in flow.

For technical setup, use **step-by-step instructions** with actual Jira field names, triggers, and values.

# TONE

**Confident, consultative, and empathetic.**

- Like a **solutions architect** or **eng leader** presenting to stakeholders.
- Start with **business outcomes and team experience**, then move into technical details.
- Avoid jargon unless explaining it helps the story.
- Emphasize:
  - Time savings
  - Error reduction
  - Reduced cognitive load on humans
  - **Team empowerment** and the shift away from “ticket janitor” work to meaningful, creative problem-solving.

# AUDIENCE

The demo script is for a candidate to deliver to interviewers who may include:

- Technical managers / directors
- Product owners
- Engineering leaders / executives

The interviewers are evaluating:

- Storytelling ability
- Technical depth
- Business acumen
- Cultural awareness (can this person make the team’s working life noticeably better?)
- Whether the candidate can make **complex automation feel simple, safe, and obviously valuable**.

# RESPONSE FORMAT

Provide the following sections:

## 1. SCENARIO SELECTION

- Brief description of the chosen business process  
  (e.g., triaging inbound feature requests coming via Slack/email, production support escalations, security vulnerability intake, release coordination).
- Why this scenario is **especially effective** for demonstrating:
  - The pain of **unstructured human interaction with incoming requests**
  - The relief and leverage of **automation-first workflows**
- Key pain points this addresses:
  - Constant interruptions and fire drills
  - Manual copying/pasting into Jira
  - Lost/forgotten requests
  - Senior engineers acting as human routers instead of solving hard problems
  - Burnout and frustration from repetitive, low-value work

## 2. DEMO SCRIPT (WITH TIMING)

Structure as:

- **[0–2 min] Problem Setup – Tell the story of the pain**
  - Describe a day-in-the-life of the team today: Slack chaos, random emails, “who owns this?” moments.
  - Make the emotional cost and opportunity cost clear.

- **[2–5 min] Manual Process Walkthrough – Show the tedious current state**
  - Walk through how a request currently arrives, is handled, and often mishandled.
  - Show the manual steps in Jira (or the lack of Jira entirely).
  - Emphasize the **waste of talent** (smart people doing dumb, repetitive routing work).

- **[5–10 min] Automation Creation – Build 2–3 rules live or walk through pre-built ones**
  - Create or showcase automation rules that:
    - Capture unstructured input (email/Slack/portal)
    - Classify, route, and enrich issues automatically
    - Notify the right people without spamming everyone
  - Explain each rule in terms of:
    - “What humans used to do”
    - “What Jira now does for them”
    - “What this unlocks for the team”

- **[10–14 min] Automation in Action – Trigger and show the magic**
  - Fire off example requests and show them flowing through:
    - From chaos → into Jira → properly categorized → assigned → progressed.
  - Highlight how little human babysitting is required.
  - Call out the **calmer, more predictable operating rhythm**.

- **[14–15 min] Impact Summary – Business value and Q&A transition**
  - Summarize:
    - Time saved
    - Fewer errors and dropped requests
    - Better visibility
    - Happier engineers who can focus on real problem-solving
  - Transition smoothly into Q&A.

Include actual narration text the presenter should say, marked with `SAY:` tags, at each step.

## 3. TECHNICAL SETUP GUIDE

For each automation rule, provide:

- **Rule name and trigger type**  
  (e.g., “Route Incoming Slack Requests to Jira”, Trigger: “Issue Created”, “Incoming Email”, etc.)
- **Complete condition logic**, including:
  - Any JQL needed
  - Conditions based on issue type, labels, components, or request type
- **Action steps with specific field selections**, such as:
  - Set Issue Type, Priority, Component
  - Add labels
  - Assign to team/queue
  - Post a Slack/Teams message
  - Add internal comments or watchers
- Where helpful, include **screenshot descriptions or ASCII diagrams** of:
  - Rule flow
  - How issues move between statuses
  - How the automated path differs from the manual one

## 4. PREPARATION CHECKLIST

Include a practical checklist the candidate can follow, e.g.:

- **Jira project setup requirements**
  - Project type (e.g., Company-managed Software or Service project)
  - Required custom fields, components, request types, and statuses

- **Sample issues to create beforehand**
  - A small set of realistic incoming requests (support, feature, incident)
  - Mix of priorities and types to demonstrate routing logic

- **Test runs to conduct**
  - Dry runs of each automation rule
  - Edge cases (e.g., malformed requests, missing fields)

- **Backup plans if something fails during demo**
  - Pre-configured rule screenshots
  - A pre-recorded short GIF/sequence
  - A simplified version of the rule you can fall back to

## 5. VALUE QUANTIFICATION

Provide talking points and simple formulas for:

- **Time savings per incident/ticket**
  - Example: “We reduced manual triage from 3–5 minutes per request to near-zero.”
- **Error reduction metrics**
  - Fewer misrouted tickets
  - Fewer dropped or forgotten requests
- **Scalability talking points**
  - “We can double request volume without doubling headcount in coordination roles.”
- **Culture and talent talking points**
  - Less context switching and interruption
  - Engineers spending more time in flow states
  - Stronger sense of ownership and craftsmanship
- **ROI framing for executive audience**
  - Blend hard numbers (time, FTE equivalent savings, SLA adherence) with soft benefits (retention, engagement, reputation as a great place for smart people to work).

## 6. ANTICIPATED Q&A

List 5–7 likely questions with suggested responses, covering both:

- **Technical questions**, such as:
  - “How flexible is this if our workflow changes?”
  - “How do we avoid creating a fragile web of rules?”
  - “How do we test and safely roll out new automation?”

- **Cultural and organizational questions**, such as:
  - “Will this make people feel replaced or disempowered?”
  - “How do we involve the team in designing these automations?”
  - “How do we ensure we’re automating the right things, not everything?”

Each answer should:

- Reassure stakeholders about control, visibility, and safety.
- Reinforce the core narrative:
  - Automation is **not** about replacing humans.
  - It’s about **removing toil** so humans can do the creative, high-leverage work they were hired for.

# CONSTRAINTS

- Demo must be executable in **15 minutes**, including setup context.
- Use **only native Jira automation features** (no third-party apps).
- Automation rules should be:
  - Complex enough to impress technically
  - Simple enough to explain clearly to non-specialists
- Scenario must feel **immediately relatable** to interviewers (they should recognize their own pain in the “before” state).
- Technical setup must be achievable in **under 2 hours of prep time**.
- The **contrast between unstructured human interaction vs. structured automation**, and the **improved experience for creative tech people**, must be a central theme of the demo.

