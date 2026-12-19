<<<<<<< HEAD
# Forge Hello World

This project contains a Forge app written in Javascript that displays `Hello World!` in a Jira admin page.

See [developer.atlassian.com/platform/forge/](https://developer.atlassian.com/platform/forge) for documentation and tutorials explaining Forge.

## Requirements

See [Set up Forge](https://developer.atlassian.com/platform/forge/set-up-forge/) for instructions to get set up.

## Quick start
- Install top-level dependencies:
```
npm install
```

- Install dependencies (inside of the `static/hello-world` directory):
```
npm install
```

- Modify your app by editing the files in `static/hello-world/src/`.

- Build your app (inside of the `static/hello-world` directory):
```
npm run build
```

- Deploy your app by running:
```
forge deploy
```

- Install your app in an Atlassian site by running:
```
forge install
```

### Notes
- Use the `forge deploy` command when you want to persist code changes.
- Use the `forge install` command when you want to install the app on a new site.
- Once the app is installed on a site, the site picks up the new app changes you deploy without needing to rerun the install command.

## Support

See [Get help](https://developer.atlassian.com/platform/forge/get-help/) for how to get help and provide feedback.
=======
Pink in Tech is an AI-powered opportunity discovery and career intelligence platform designed to help women discover, evaluate, organize, and pursue meaningful opportunities across the technology ecosystem.

The project is currently being developed for the Atlassian Codegeist 2026 competition, with a broader long-term vision of becoming an independent, self-built multi-agent opportunity intelligence system.

🎯 Our Vision

Opportunities are scattered across multiple websites, communities, organizations, and platforms. Finding relevant opportunities is only the first challenge. Understanding eligibility, checking authenticity, identifying deadlines, and tracking applications create additional friction.

Pink in Tech aims to solve this through an integrated opportunity intelligence ecosystem.

Our long-term objective is to build our own AI agents that can collaboratively discover, understand, verify, evaluate, and organize opportunities.

Our philosophy: From opportunity aggregation to opportunity intelligence.

🚀 Development Strategy

We follow two development horizons.

Phase 1: Atlassian Codegeist 2026 — Immediate Priority

The first priority is to deliver a functional, installable, secure, and demonstrable Atlassian Forge application.

The Codegeist implementation focuses on:

Opportunity discovery and aggregation.

Structured opportunity information.

External opportunity discovery using search integrations.

Opportunity tracking and task management.

Persistent application data using Forge KVS.

Integration with the Atlassian ecosystem.

Rovo-powered assistance and relevant Atlassian capabilities.

A unified, authenticated user experience.

The goal is to demonstrate meaningful integration with Atlassian products rather than simply presenting an independent website.

Phase 2: Independent Multi-Agent Intelligence System — Long-Term Vision

After establishing the Codegeist foundation, Pink in Tech will evolve towards a self-developed multi-agent architecture.

We intend to build and orchestrate our own specialized agents using Python and FastAPI.

The proposed agents include:

**Agent**

Responsibility

Orchestrator Agent

Coordinates agents and manages workflows.

Discovery Agent

Discovers opportunities from multiple sources.

Extraction Agent

Extracts structured opportunity information.

Verification Agent

Evaluates source credibility and supporting evidence.

Eligibility Agent

Evaluates opportunity requirements against user profiles.

Duplicate & Freshness Agent

Detects duplicate and outdated opportunities.

Risk & Decision Agent

Evaluates suspicious listings and recommends publication decisions.

A deterministic publication gate will enforce mandatory validation requirements before opportunities are published.

High-risk, conflicting, or incomplete cases will be routed for administrative review.

Important: These agents represent the planned architecture, not a claim that every agent is already implemented.

Architecture

Current Codegeist foundation

Frontend: React with Atlassian Forge Custom UI.

Platform: Atlassian Forge.

Persistence: Forge KVS.

Opportunity discovery: Exa and Tavily integrations.

Atlassian ecosystem: Jira and Rovo integrations.

Planned long-term intelligence layer

Language: Python.

Backend: FastAPI.

Architecture: Custom multi-agent orchestration.

Intelligence: Specialized agents for discovery, extraction, verification, eligibility, freshness, and risk assessment.

Integration: Connected to the existing Pink in Tech application.

The multi-agent architecture will extend the existing application rather than introduce a disconnected product or duplicate dashboard.

**Opportunity Intelligence Workflow**

The intended end-to-end workflow is:

Discover opportunities from relevant external sources.

Extract and normalize opportunity information.

Identify duplicates and outdated listings.

Evaluate source credibility and supporting evidence.

Assess eligibility and opportunity requirements.

Apply mandatory validation and risk checks.

Automatically publish eligible, sufficiently verified opportunities.

Route uncertain or suspicious cases for administrative review.

Make validated opportunities available through the existing dashboard.

Allow users to track their opportunities and application-related tasks.

**Trust, Safety and Responsible Automation**

Pink in Tech is designed around evidence-based opportunity intelligence.

Our principles include:

Preserve original opportunity URLs and source attribution.

Maintain supporting evidence for verification decisions.

Avoid presenting unverified claims as confirmed facts.

Use administrative review for uncertain or suspicious opportunities.

Protect user information and respect authorization boundaries.

Never automatically submit applications on behalf of users.

Keep publication decisions auditable.

AI recommendations must not replace explicit user consent for consequential actions.

**Atlassian Integration**

Atlassian is a foundational part of our initial product implementation.

The project aims to demonstrate meaningful use of:

Atlassian Forge: Application hosting and platform capabilities.

Jira: Opportunity-related workflow and tracking.

Forge KVS: Persistent application data.

Rovo: Atlassian-native AI capabilities and assistance.

The exact capabilities and integration status will be documented against the working implementation.

**Project Structure**

The application currently uses a Forge-based React Custom UI structure.

Key areas include:

src/ — Forge application logic and entry points.

static/hello-world/ — React Custom UI application.

static/hello-world/src/pages/ — Application pages.

static/hello-world/src/components/ — Reusable UI components.

Opportunity aggregation, adapters, synchronization, and persistence modules — Opportunity processing and application data management.

The repository structure will evolve as the independent agent backend is introduced.

**Development Principles**

We follow these engineering principles:

Preserve working application functionality.

Build incrementally and test every integration.

Maintain clear separation between the Forge platform layer and intelligence processing.

Avoid unnecessary architectural complexity during the Codegeist milestone.

Keep the long-term multi-agent architecture extensible.

Never claim an integration or feature is complete without testing it.

Maintain documentation for setup, configuration, and deployment.

**Roadmap**

Codegeist milestone

Complete the existing Forge application.

Validate opportunity discovery and processing.

Finalize persistent opportunity and task tracking.

Validate Jira integration.

Validate Rovo integration.

Complete authentication and permission checks.

Prepare installation and demonstration documentation.

Validate the application against Codegeist requirements.

Multi-agent evolution

Design the custom agent architecture.

Develop the central orchestrator.

Implement the Discovery Agent.

Implement the Extraction Agent.

Implement the Verification Agent.

Implement the Eligibility Agent.

Implement Duplicate and Freshness detection.

Implement Risk and Decision evaluation.

Introduce evidence-based publication gates.

Integrate the intelligence layer with the existing dashboard.

**Contribution and Development**

Pink in Tech is being developed incrementally.

Contributions should preserve the established architecture, security boundaries, and existing functionality.

Before introducing major changes, review the existing implementation and document the architectural implications.

**The Bigger Picture**

Pink in Tech is not intended to remain a conventional job or internship aggregator.

Our ambition is to create an intelligent ecosystem where independently developed AI agents collaborate to make opportunity discovery more relevant, transparent, reliable, and accessible.

First, build a strong Atlassian application. Then, evolve it into our own multi-agent intelligence platform.

Project: Pink in Tech
Competition: Atlassian Codegeist 2026
Immediate Priority: Functional Atlassian Forge Application
Long-Term Vision: Independent Multi-Agent Opportunity Intelligence System
>>>>>>> origin/main
