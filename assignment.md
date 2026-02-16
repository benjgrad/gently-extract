## **Gently Take-Home**

Thanks for interviewing with Gently\! Below are a few take-home challenge options. Please choose the one that best showcases your backend and product engineering skills. We will provide you with an OpenAI API key if needed.

**Expectations:**

* Write clean, well-structured code following best practices.  
* Focus on solving the core problem as best you can within a reasonable amount of time. If you deliberately skip or simplify a part of the implementation, briefly explain why — especially if it impacts correctness, performance, or completeness.  
* We will schedule a 30-minute follow-up to review your work. Be prepared to walk through key decisions and tradeoffs.  
* If a simple frontend helps showcase your solution, go ahead and include one. This will most likely help your submission. We won’t be evaluating visual design, so keep it as bare-bones as you’d like.  
* You may ignore authentication and user management unless you choose to incorporate them.  
* **The prompts are intentionally open-ended. We want to see:**  
  * How you structure systems.  
  * How you make and justify tradeoffs.  
  * How you handle ambiguity.  
  * How you think about correctness, failure modes, and scale.  
  * How you design something that could realistically evolve into a production system.  
* If anything is unclear, feel free to reach out to Angel via email or text``.

**Requirements:**

* We use technologies like TypeScript, Node.js, Express, Postgres, and Pinecone. Using these is encouraged, but not required. Let us know what technologies you choose and your comfort level with them so we can take that into account during evaluation.  
* Include tests for key parts of your implementation. If you're short on time, feel free to skip this — just note what you would have tested.  
* Include a short README explaining how to run the service and any key design choices.  
* Push your code to a repo and make sure we have access (either make it public or add aybmab on Github).

---

### **Option 1: Schema-Driven Document Extraction Service**

Build a service that ingests documents and turns them into structured, queryable knowledge.

The system should support multiple kinds of documents and allow types and structured outputs to be defined ahead of time rather than hard-coded into the application.

#### **Requirements**

* **Document Ingestion Pipeline:** Implement a document submission flow that would hold up in production.  
  * Consider things like: asynchronous processing vs synchronous, idempotency, retries, status tracking, re-processing, duplicate submissions, and handling large / messy inputs.  
* **Classification & Extraction:** Decide how documents should be routed to the right “type” / schema (if applicable) and how structured outputs should be produced.  
  * The set of document types and extraction schemas should be definable by the user/system (not hard-coded).  
* **Storage:** Decide what to store and how. Your decisions here are a core part of the challenge.  
* **APIs:** Design and implement a small set of APIs that make the system usable.

---

### 

### 

### 

### 

### 

### 

### 

### 

---

### **Option 2: Workflow Automation**

Build a service that allows users to define and trigger simple **workflow automations** — for example, "When a new purchase order is created, send an email and notify a Slack channel." These workflows should be saved, executed automatically based on triggers, and observable via an API.

**Requirements**

* **Workflow Creation Functionality:** Accepts a JSON payload defining the workflow in natural language. Should output:  
  * A trigger type and value (inferred from the input).  
  * A list of steps.  
  * Any other metadata you consider important.  
* **Execution Engine:** Runs the steps sequentially when a workflow is triggered. Steps should be able to pass outputs to one another if needed.  
* **Storage**: Save workflows and their execution history in a database.  
* **APIs for Visibility:**  
  * List saved workflows.  
  * Fetch workflow runs and their statuses.  
  * \[Optional\] Retry or re-run failed workflows.  
    * If you skip this, please provide a description of how you’d handle this.

**Notes**

* No need to build actual integrations — mock them (e.g. log the payload you would send to Slack or email).  
* The focus is on clean structure and reasonable flexibility. Think about how you’d scale this to support more step types or triggers. Feel free to only include a small number of step types and use prompts tailored to those. Your solution should have some way of handling non-defined steps, but you can mock the implementation.  
* Focus only on sequential workflows. Ignore conditional logic or parallel execution.  
* **Workflow creation** and **execution engine** are the most important parts. Feel free to skip others (e.g. persistent storage, API), but if you do, include a comment or description of how you’d implement it (e.g. schema for storage, outline of the API, etc.).  
* A simple frontend or CLI script is fine for demonstration, but not required. You can use test cases or logs to demonstrate your implementation.

---

---

### **Option 3: Build Something Cool with LLMs**

This is your chance to get creative\! Build a backend service that leverages LLMs to solve an interesting problem. You can experiment with text generation, summarization, data processing, workflow automation, or anything else you find compelling.

**Important Note:**

While creativity is encouraged, we still need to see strong product/backend engineering fundamentals. Your project should demonstrate database design and API design—LLM usage alone won’t be enough. **Before choosing this option, check in with us to make sure your idea is scoped appropriately.**

**Requirements**

1. Leverage an LLM.  
2. Incorporate API and database design in a meaningful way.  
3. In the README, explain the system, provide a clear use case and describe how the system works.

**Other Notes**

* Impress us\! Show us something we didn’t know was possible with an LLM.  
* Avoid simple wrappers like a ChatGPT clone or “ask a question, get an answer” app (e.g. a fortune teller app) — those won’t score well.

---

