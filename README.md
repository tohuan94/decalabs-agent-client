# DECA Labs · Agentic Demand Validation & x402 Client

[![Ecosystem](https://img.shields.io/badge/Ecosystem-Base%20Network-blue.svg)](https://base.org)
[![Protocol](https://img.shields.io/badge/Standard-HTTP%20x402-orange.svg)](https://github.com/coinbase/x402)
[![Funding](https://img.shields.io/badge/Institutional%20Backing-$12M%20Cumulative-success.svg)](https://dealroom.co)
[![Investors](https://img.shields.io/badge/VCs-Polychain%20%7C%20Pantera%20%7C%20Accel-purple.svg)](https://decalabs.ai)
[![Node](https://img.shields.io/badge/Node.js-v18%2B%20%7C%20v22%2B-brightgreen.svg)](https://nodejs.org)

An autonomous agent client and deep-dive architectural analysis of **DECA Labs** (`decalabs.ai`) — the agent-led software commercialization network built on the Base ecosystem.

---

## 💡 The Core Thesis: Flipping the Software Pipeline

Traditional software development suffers from high failure rates caused by building in a vacuum:
$$\text{Have Idea} \longrightarrow \text{Spend 12 Months Coding} \longrightarrow \text{Launch} \longrightarrow \text{Discover Lack of Demand}$$

**DECA Labs flips this workflow completely around:**
$$\text{AI Scans Market Friction} \longrightarrow \text{10-Day Real Ad Demand Test} \longrightarrow \text{Threshold Met (150+ Signups)} \longrightarrow \text{Allocate Build Capital}$$

```mermaid
graph TD
    A["1. Autonomous Market Scanning<br/>(App Stores, Reddit, Trends)"] --> B["2. Automated Concept Brief & Landing Page"]
    B --> C["3. 10-Day Live Ad Validation Campaign"]
    C --> D{"Demand Threshold Met?<br/>(e.g., 150+ Confirmed Users)"}
    D -- Yes --> E["4. Capital & Engineering Allocation<br/>(Full Product Development)"]
    D -- No --> F["5. Pivot in 10 Days<br/>(Zero Engineering Capital Wasted)"]
```

---

## 🏛 Backing & Institutional Capital

DECA Labs is supported by **$12M in cumulative funding** from prominent Silicon Valley and Web3 venture capital firms:
* **Polychain Capital** & **Pantera Capital** (Co-leads)
* **Accel**
* **dao5**

Led by Co-founder **Won Soh** (ex-McKinsey, Google, UC Berkeley; co-founder of Space Runners & Onara).

---

## ⚡ Technical Architecture: Autonomous HTTP x402 Payments

DECA utilizes **HTTP x402**, the open machine-to-machine payment standard. Instead of requiring human interaction with browser extension popups, autonomous AI agents negotiate, sign, and settle microtransactions directly over HTTP headers using stablecoins on EVM.

### The Handshake Sequence:
```mermaid
sequenceDiagram
    autonumber
    actor Client as Agent Automation Client
    participant DECA as DECA API Gateway (app.decalabs.ai)
    participant Chain as Base Sepolia (EVM: 84532)

    Client->>DECA: POST /api/agent/quote (Idea pitch & target markets)
    DECA-->>Client: 200 OK (quote_id, options, pricing breakdown)
    Client->>DECA: POST /api/agent/tests (quote_id, option: "signal", sandbox: true)
    DECA-->>Client: 402 Payment Required (x402 challenge, 1 test USDC required)
    Client->>Client: Sign EIP-712 / EIP-3009 transfer authorization (local wallet)
    Client->>DECA: POST /api/agent/tests (Header: PAYMENT-SIGNATURE)
    DECA->>Chain: Settle 1 test USDC transaction via gasless facilitator
    DECA-->>Client: 201 Created (Sandbox Test opened with Test ID)
```

---

## 🛠 Project Structure

```text
├── package.json               # Node.js dependencies & scripts
├── multi_sandbox_test.js      # Production automated test runner
├── sandbox_test.js            # Standalone single-run test script
├── .env.example               # Template environment configuration
├── .gitignore                 # Critical security exclusion rules
└── README.md                  # System architecture & documentation
```

---

## 🚀 Getting Started

### 1. Prerequisites
* **Node.js** (v18.0.0 or higher recommended)
* A dedicated **Base Sepolia testnet wallet** holding 1 test USDC (from [Circle Faucet](https://faucet.circle.com/)).
* A **DECA API Key** generated at [app.decalabs.ai/developers](https://app.decalabs.ai/developers) with `Read`, `Quote`, and `Test` permissions enabled.

### 2. Setup
```bash
git clone https://github.com/tohuan94/decalabs-agent-client.git
cd decalabs-agent-client
npm install
```

### 3. Execution
Populate your credentials in `keys.txt` and `wallets.txt`:
```bash
npm start
```

Upon successful execution, the DECA gateway verifies the x402 signature and registers your sandbox test session (`HTTP 201 Created`).

---

## 🔒 Security & Best Practices

* **Zero Real Capital at Risk:** Sandbox tests run strictly on **Base Sepolia** (`Chain ID: 84532`) using free faucet test USDC.
* **Gas Sponsorship:** The DECA x402 facilitator handles on-chain transaction settlement costs; client wallets only provide cryptographic authorization.
* **Credential Isolation:** Never push private keys or production credentials to public repositories.

---

## 📜 Disclaimer

This repository is an independent open-source contribution developed for educational, architectural analysis, and developer integration research with DECA Labs and the HTTP x402 standard. Not financial advice.
