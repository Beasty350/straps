# 📚 STRAPS Documentation

Documentation for **STRAPS (Strength Training and Rehabilitation Assessment Programs)**. Find session guides, product details, technical references, and contribution resources below.

## 🎯 Quick Navigation

### 👨‍💻 Technical Documentation
*For developers, ML engineers, and technical stakeholders*

| Document | Description | Level |
|----------|-------------|-------|
| [Architecture](docs/technical/architecture.md) | Browser pose processing, server routes, and data flow | Intermediate |
| [Setup Guide](docs/technical/setup-guide.md) | Node.js, Next.js, and local Docker database setup | Beginner |
| [API Reference](docs/technical/api-reference.md) | Route Handlers, request fields, responses, and error formats | Intermediate |
| [Database](docs/technical/database.md) | Prisma models and MongoDB session summaries and telemetry | Intermediate |
| [Pose & RepFSM](docs/technical/pose-repfsm.md) | MediaPipe, repetition counting, form feedback, ROM, and gait | Advanced |
| [IMU & Sequence ML](docs/technical/imu-sequence-ml.md) | BLE heart rate support and status of IMU fusion and sequence models | Advanced |
| [LLM Reporting](docs/technical/llm-reporting.md) | Bifrost configuration and exercise recap summaries | Intermediate |
| [Security](docs/technical/security.md) | Session and OTP controls, data handling, and remediation priorities | Intermediate |
| [Testing](docs/technical/testing.md) | Functional test cases, synthetic engine results, and pending validation | Intermediate |
| [Deployment](docs/technical/deployment.md) | Docker Compose, reverse proxy, ARM64 workflow, and rollback | Intermediate |
| [Codebase Guide](docs/technical/codebase-guide.md) | Repository structure and key modules | Beginner |
| [Troubleshooting](docs/technical/troubleshooting.md) | Build, database, camera, and session troubleshooting | All Levels |

### 🏥 Clinical & Product Documentation
*For clinicians, researchers, and product stakeholders*

| Document | Description | Audience |
|----------|-------------|----------|
| [Product Overview](docs/product/product-overview.md) | Strength training and rehabilitation observation workflows | Clinicians, Stakeholders |
| [Features](docs/product/features.md) | Implemented features and pending capabilities | Product & Clinical Leads |
| [User Journeys](docs/product/user-journeys.md) | Client, operator, Coach, and Admin workflows | UX & Clinical Teams |
| [Business Logic](docs/product/business-logic.md) | ROM reset behavior, heart rate zones, and form and gait scoring | Researchers, Analysts |
| [Roadmap](docs/product/roadmap.md) | Current baseline and proposed validation and release work | Stakeholders |
| [Analytics](docs/product/analytics.md) | Session metrics, ROM and gait telemetry, and benchmark status | Data & Research Analysts |

### 📖 User Guides
*For therapists, operators, and support teams*

| Document | Description | Audience |
|----------|-------------|----------|
| [Getting Started](docs/guides/getting-started.md) | Sign in and save a first ROM session | New Operators |
| [User Guide](docs/guides/user-guide.md) | Dashboards and session workflows by role | All Users |
| [Sensor & Camera Setup](docs/guides/sensor-camera-setup.md) | Camera framing, BLE heart rate setup, and device compatibility status | Session Operators |
| [Assessment Guide](docs/guides/assessment-guide.md) | Record and save ROM and gait observations | Clinicians & Therapists |
| [FAQ](docs/guides/faq.md) | Common questions about cameras, OTPs, sensors, and sessions | Support & Users |

### 🤝 Contributing
*For contributors and research collaborators*

| Document | Description | Audience |
|----------|-------------|----------|
| [Contributing Guidelines](docs/contributing/contributing-guidelines.md) | Contribution workflow and verification expectations | Contributors |
| [Code of Conduct](docs/contributing/code-of-conduct.md) | Contributor conduct and research data handling | All Contributors |
| [Code Style](docs/contributing/code-style.md) | TypeScript and React conventions, linting, and build checks | Developers |
| [PR Template](docs/contributing/pr-template.md) | Pull request summary, impact, and verification checklist | Contributors |
| [Issue Template](docs/contributing/issue-template.md) | Bug report environment, steps, and results | Reporters |

### 📋 Project Meta
*Project information and references*

| Document | Description |
|----------|-------------|
| [Changelog](docs/meta/changelog.md) | Repository baseline and release history status |
| [License](docs/meta/license.md) | Project licensing and asset rights status |
| [Dependencies](docs/meta/dependencies.md) | Libraries, services, model artifacts, and metadata sources |
| [Glossary](docs/meta/glossary.md) | Rehabilitation, sensor, and machine learning terms |

---

## 🩺 About STRAPS

STRAPS is a web application for guided strength training, movement observation, and session review. It uses camera-based pose estimation in the browser and supports optional Bluetooth heart rate monitoring during training.

### Key Features

- **Training and Free Style.** Count repetitions and provide form feedback for 16 supported exercises.
- **Rehabilitation.** Record joint angles and range of motion (ROM), or estimate gait metrics from side and rear views.
- **Live Monitor.** Classify standing, sitting, and falls, with a visual alarm when the configured safe-zone conditions are met.
- **Session review.** Save recaps and telemetry, and generate Bifrost summaries for eligible exercise sessions.

### Platforms & Hardware

- **Runtime.** Node.js 20.9 or later, Next.js App Router, and TypeScript.
- **Browser and devices.** A camera and browser with WebGL. Heart rate monitoring also requires Web Bluetooth and a compatible device.
- **Deployment.** Docker Compose with PostgreSQL and MongoDB. See [Deployment](docs/technical/deployment.md) for production prerequisites.

See [IMU & Sequence ML](docs/technical/imu-sequence-ml.md) for the status of wearable IMU fusion and sequence modeling.

---

## 🚀 Getting Started

### For Developers
1. Start with the [Setup Guide](docs/technical/setup-guide.md)
2. Read the [Architecture Overview](docs/technical/architecture.md)
3. Explore the [Codebase Guide](docs/technical/codebase-guide.md)

### For Clinicians & Researchers
1. Review the [Product Overview](docs/product/product-overview.md)
2. Check the [Features List](docs/product/features.md)
3. Understand [User Journeys](docs/product/user-journeys.md)

### For Session Operators
1. Read the [Getting Started Guide](docs/guides/getting-started.md)
2. Follow the [User Guide](docs/guides/user-guide.md)
3. Check the [FAQ](docs/guides/faq.md) for common questions

---

## 🏗️ Architecture Overview

MediaPipe estimates pose in the browser. The application uses those landmarks to count repetitions, measure ROM and gait, and classify activity with XGBoost. When a session is saved, the Next.js API stores the recap in PostgreSQL and writes session summaries and telemetry to MongoDB. The API can also request an exercise summary from Bifrost.

See [Architecture](docs/technical/architecture.md) for the data flow and [Database](docs/technical/database.md) for the storage schema.
