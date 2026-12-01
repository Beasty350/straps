# 📚 STRAPS Documentation

Welcome to the comprehensive **STRAPS (Strength Training and Rehabilitation Assessment Programs)** documentation. This documentation covers everything from Vision-IMU rehabilitation pipelines and system architecture to clinical session workflows and deployment guides.

## 🎯 Quick Navigation

### 👨‍💻 Technical Documentation
*For developers, ML engineers, and technical stakeholders*

| Document | Description | Level |
|----------|-------------|-------|
| [Architecture](technical/ARCHITECTURE.md) | System design, Vision-IMU pipeline, data flow | Intermediate |
| [Setup Guide](technical/SETUP.md) | Development environment, Next.js, Python & Docker setup | Beginner |
| [API Reference](technical/API.md) | REST/App Router endpoints, request/response schemas | Intermediate |
| [Database](technical/DATABASE.md) | PostgreSQL/Prisma schemas, MongoDB ROM & gait collections | Intermediate |
| [Pose & RepFSM](technical/POSE_AND_REPFSM.md) | MediaPipe BlazePose / Pose Landmarker, RepFSM & ROM scoring | Advanced |
| [IMU & Sequence ML](technical/IMU_SEQUENCE_ML.md) | Dual Polar Verity Sense fusion, Autoencoder-BiGRU & MIL | Advanced |
| [LLM Reporting](technical/LLM_REPORTING.md) | Local LLM deployment, rehabilitation summary prompts | Intermediate |
| [Security](technical/SECURITY.md) | Authentication, OTP flows, data privacy, compliance | Intermediate |
| [Testing](technical/TESTING.md) | Model cross-validation, integration tests, CI/CD | Intermediate |
| [Deployment](technical/DEPLOYMENT.md) | Docker Compose, Nginx, VM & server deployment | Intermediate |
| [Codebase Guide](technical/CODEBASE_GUIDE.md) | Navigating the codebase, file organization | Beginner |
| [Troubleshooting](technical/TROUBLESHOOTING.md) | Common issues, debugging, solutions | All Levels |

### 🏥 Clinical & Product Documentation
*For clinicians, researchers, and product stakeholders*

| Document | Description | Audience |
|----------|-------------|----------|
| [Product Overview](product/PRODUCT_OVERVIEW.md) | Vision, value proposition, clinical rehabilitation scope | Clinicians, Stakeholders |
| [Features](product/FEATURES.md) | Feature list, ROM & mobility metrics, current status | Product & Clinical Leads |
| [User Journeys](product/USER_JOURNEYS.md) | End-to-end clinician, therapist, and patient flows | UX & Clinical Teams |
| [Business Logic](product/BUSINESS_LOGIC.md) | ROM zeroing, HR safety zones, 0–100 mobility scoring | Researchers, Analysts |
| [Roadmap](product/ROADMAP.md) | Current features, clinical cohorts, upcoming releases | Stakeholders |
| [Analytics](product/ANALYTICS.md) | Session metrics, ROM/gait telemetry, model benchmarks | Data & Research Analysts |

### 📖 User Guides
*For therapists, operators, and support teams*

| Document | Description | Audience |
|----------|-------------|----------|
| [Getting Started](guides/GETTING_STARTED.md) | Environment sign-in, first assessment session | New Operators |
| [User Guide](guides/USER_GUIDE.md) | Complete dashboard and session walkthrough | All Users |
| [Sensor & Camera Setup](guides/SENSOR_SETUP.md) | Camera framing and Polar Verity Sense placement | Session Operators |
| [Assessment Guide](guides/ASSESSMENT_GUIDE.md) | Running flexion, extension, and abduction protocols | Clinicians & Therapists |
| [FAQ](guides/FAQ.md) | Frequently asked questions | Support & Users |

### 🤝 Contributing
*For contributors and research collaborators*

| Document | Description | Audience |
|----------|-------------|----------|
| [Contributing Guidelines](contributing/CONTRIBUTING.md) | How to contribute, workflow | Contributors |
| [Code of Conduct](contributing/CODE_OF_CONDUCT.md) | Community and research standards | All Contributors |
| [Code Style](contributing/CODE_STYLE.md) | TypeScript, Python, and linting standards | Developers |
| [PR Template](contributing/PULL_REQUEST_TEMPLATE.md) | Pull request format | Contributors |
| [Issue Template](contributing/ISSUE_TEMPLATE.md) | Bug report format | Reporters |

### 📋 Project Meta
*Project information and references*

| Document | Description |
|----------|-------------|
| [Changelog](meta/CHANGELOG.md) | Version history, breaking changes |
| [License](meta/LICENSE.md) | Software license and HKI/intellectual property notes |
| [Dependencies](meta/DEPENDENCIES.md) | Third-party libraries, models, and licenses |
| [Glossary](meta/GLOSSARY.md) | Rehabilitation, IMU, and ML terminology |

---

## 🩺 About STRAPS

**STRAPS (Strength Training and Rehabilitation Assessment Programs)** is a multi-modal musculoskeletal rehabilitation and range-of-motion (ROM) assessment platform built with Next.js, TypeScript, and Python. It combines computer vision skeletal tracking with wearable IMU sensor fusion and sequence modeling to evaluate movement quality, joint mobility, and training safety.

### Key Features
- 🦴 **Vision-IMU Multi-Modal Tracking:** MediaPipe pose estimation paired with dual Polar Verity Sense IMU sensors
- 🔄 **Automated Repetition & ROM Scoring:** Finite-state machine (`RepFSM`) repetition detection and 0–100 mobility scoring across flexion, extension, and abduction
- 🧠 **Mobility & Restriction Modeling:** Hybrid Autoencoder-BiGRU sequence modeling for upper-limb mobility evaluation and restriction analysis
- ❤️ **Session & Safety Monitoring:** Heart-rate zone safety classification, separate ROM/gait telemetry logging, and automated plain-language session summaries
- 🐳 **Containerized Deployment:** Multi-stage Docker builds and `docker-compose.yml` orchestration for streamlined server deployment

### Supported Platforms & Hardware
- **Web & Runtime:** Node.js 20+, Next.js App Router, TypeScript, Python
- **Wearables & Sensors:** Polar Verity Sense IMU sensors, camera/video pose streams
- **Deployment Targets:** Linux VMs, Docker / Docker Compose, Nginx reverse proxy

---

## 🚀 Getting Started

### For Developers
1. Start with the [Setup Guide](technical/SETUP.md)
2. Read the [Architecture Overview](technical/ARCHITECTURE.md)
3. Explore the [Codebase Guide](technical/CODEBASE_GUIDE.md)

### For Clinicians & Researchers
1. Review the [Product Overview](product/PRODUCT_OVERVIEW.md)
2. Check the [Features List](product/FEATURES.md)
3. Understand [User Journeys](product/USER_JOURNEYS.md)

### For Session Operators
1. Read the [Getting Started Guide](guides/GETTING_STARTED.md)
2. Follow the [User Guide](guides/USER_GUIDE.md)
3. Check the [FAQ](guides/FAQ.md) for common questions

---

## 🏗️ Architecture Overview

STRAPS connects multi-modal sensing and deep learning inference to a full-stack web application and dual-database persistence layer:

```text
┌────────────────────────────────────────────────────────┐
│               Web Dashboard & API Layer                │
│          (Next.js App Router, TypeScript, UI)          │
├────────────────────────────────────────────────────────┤
│         Rehabilitation & Inference Processing          │
│     (MediaPipe Pose, RepFSM / ROM, AE-BiGRU, LLM)      │
├────────────────────────────────────────────────────────┤
│                 Persistence & Telemetry                │
│     (PostgreSQL + Prisma, MongoDB ROM/Gait & Logs)     │
└────────────────────────────────────────────────────────┘
