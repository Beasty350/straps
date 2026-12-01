# LLM Reporting

`POST /api/recap/llm` accepts a `recapId`. The handler loads the associated recap and exercise summary, builds a prompt from available movement and heart rate metrics, and calls the Bifrost chat completions endpoint. It saves the generated summary to `UserRecap.sessionSummary`.

| Configuration | Purpose |
| --- | --- |
| `BIFROST_API_URL` | Full chat completions URL |
| `BIFROST_API_KEY` | Service key supplied through server configuration |
| `BIFROST_MODEL` | Requested model |
| `MODEL_API_URL` | Separate target for `scripts/test-llm.js` |

The fetch timeout is 120 seconds. The summary requires exercise biomechanics data. A supported local LLM deployment has yet to be documented. For self-hosting, verify URL, authentication, and response compatibility before pointing the application to the service. See [Deployment](deployment.md).
