export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: { code: "METHOD_NOT_ALLOWED", message: "Use POST to send a chat message." }
    });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const history = Array.isArray(body.history) ? body.history : [];
  const images = Array.isArray(body.images) ? body.images : [];

  if (!prompt && images.length === 0) {
    return res.status(400).json({
      error: { code: "EMPTY_PROMPT", message: "Write a message or attach an image first." }
    });
  }

  if (prompt.length > 100000) {
    return res.status(413).json({
      error: { code: "PROMPT_TOO_LONG", message: "That message is too long. Please split it into smaller messages." }
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not configured in the deployment environment.");
    return res.status(500).json({
      error: {
        code: "SERVER_CONFIGURATION",
        message: "Vexel's AI service is not configured yet. The site owner needs to check the GEMINI_API_KEY environment variable in Vercel."
      }
    });
  }

  // Prefer the current general-purpose Flash model, then try independent model
  // pools so a temporary capacity or model-specific quota issue is recoverable.
  const configuredModels = [
    process.env.GEMINI_MODEL || "gemini-3.8-flash",
    process.env.GEMINI_FALLBACK_MODEL || "gemini-3.6-flash",
    process.env.GEMINI_LOW_COST_MODEL || "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite"
  ];
  const models = [...new Set(configuredModels
    .map((model) => typeof model === "string" ? model.trim() : "")
    .filter((model) => /^[a-z0-9][a-z0-9.-]{0,99}$/i.test(model)))];

  // Send only earlier turns as history. This endpoint adds the current user turn once below.
  const contents = history.slice(-32).flatMap((turn) => {
    if (!turn || !["user", "model"].includes(turn.role) || !Array.isArray(turn.parts)) return [];
    const parts = turn.parts.flatMap((part) => {
      if (part && typeof part.text === "string" && part.text.length) {
        return [{ text: part.text.slice(0, 50000) }];
      }
      const image = part?.inline_data || part?.inlineData;
      if (image && typeof image.data === "string" && typeof image.mime_type === "string" &&
          /^image\/(png|jpeg|webp|gif)$/i.test(image.mime_type)) {
        return [{ inline_data: { mime_type: image.mime_type, data: image.data } }];
      }
      return [];
    });
    return parts.length ? [{ role: turn.role, parts }] : [];
  });

  const currentParts = [];
  if (prompt) currentParts.push({ text: prompt });
  for (const image of images.slice(0, 6)) {
    const mimeType = typeof image?.mimeType === "string" ? image.mimeType : "";
    const data = typeof image?.data === "string" ? image.data : "";
    if (/^image\/(png|jpeg|webp|gif)$/i.test(mimeType) && data.length && data.length <= 12000000) {
      currentParts.push({ inline_data: { mime_type: mimeType, data } });
    }
  }

  if (!currentParts.length) {
    return res.status(400).json({
      error: { code: "INVALID_ATTACHMENT", message: "Vexel could not read that attachment. Please use a PNG, JPG, WebP, or GIF image." }
    });
  }

  // Crucially, the frontend sends only prior turns; append the current turn exactly once.
  contents.push({ role: "user", parts: currentParts });

  const startedAt = Date.now();
  console.info("[Vexel AI] chat request received.", {
    historyTurns: contents.length - 1,
    imageCount: currentParts.filter((part) => part.inline_data).length
  });
  const deadline = startedAt + 50000; // Leave a safety margin inside Vercel's 60-second function limit.
  const requestTimeoutMs = 7500;
  const attemptsPerModel = 2;
  let lastStatus = 503;
  let lastModel = null;
  let lastProviderStatus = "UNAVAILABLE";
  let sawRateLimit = false;
  let sawTimeout = false;
  let sawNetworkFailure = false;
  const failureSummary = [];

  for (const model of models) {
    let moveToNextModel = false;

    for (let attempt = 0; attempt < attemptsPerModel; attempt++) {
      const remainingMs = deadline - Date.now();
      if (remainingMs < 1500) break;

      let response;
      let data = {};
      const controller = new AbortController();
      const timeoutMs = Math.max(1000, Math.min(requestTimeoutMs, remainingMs - 500));
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            signal: controller.signal,
            body: JSON.stringify({ contents })
          }
        );
        data = await response.json().catch(() => ({}));
      } catch (error) {
        sawTimeout ||= error?.name === "AbortError";
        sawNetworkFailure ||= error?.name !== "AbortError";
        lastStatus = error?.name === "AbortError" ? 504 : 503;
        lastModel = model;
        lastProviderStatus = error?.name === "AbortError" ? "DEADLINE_EXCEEDED" : "NETWORK_ERROR";
        failureSummary.push({ model, status: lastStatus, kind: lastProviderStatus });

        // A brief exponential backoff with jitter helps recover from transient overload.
        if (attempt < attemptsPerModel - 1 && Date.now() < deadline - 2000) {
          const delayMs = 650 * (2 ** attempt) + Math.floor(Math.random() * 250);
          await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, deadline - Date.now() - 1000)));
          continue;
        }
        moveToNextModel = true;
        break;
      } finally {
        clearTimeout(timeoutId);
      }

      if (response.ok) {
        const candidate = data?.candidates?.[0];
        const hasContent = Array.isArray(candidate?.content?.parts) &&
          candidate.content.parts.some((part) => typeof part?.text === "string" || part?.inline_data || part?.inlineData);
        if (!candidate || !hasContent) {
          console.error("Gemini returned an empty or blocked response.", {
            model,
            finishReason: candidate?.finishReason || "NO_CANDIDATE"
          });
          return res.status(502).json({
            error: {
              code: "AI_EMPTY_RESPONSE",
              message: "Vexel received an empty response from the AI provider. Please try again.",
              retryable: true
            }
          });
        }
        return res.status(200).json(data);
      }

      const details = data?.error || {};
      const detailText = String(details.message || "").toLowerCase();
      const providerStatus = String(details.status || details.code || "").toUpperCase();
      const isModelSpecificQuota =
        /model\s*[:=]|per[_ ]model|model[- ]specific|model.{0,80}(?:quota|limit)|(?:quota|limit).{0,80}model|generate_content_free_tier_requests/.test(detailText);
      const isProjectWideQuota =
        /billing|daily quota|per day|monthly quota|exceeded your current quota|project.{0,40}quota|account.{0,40}quota/.test(detailText) &&
        !isModelSpecificQuota;
      const isTransient =
        response.status === 408 || response.status === 425 ||
        response.status === 500 || response.status === 502 ||
        response.status === 503 || response.status === 504 ||
        /temporarily unavailable|overloaded|high demand|try again later|spike/.test(detailText);

      lastStatus = response.status;
      lastModel = model;
      lastProviderStatus = providerStatus || "HTTP_" + response.status;
      failureSummary.push({ model, status: response.status, providerStatus: lastProviderStatus });

      if (isProjectWideQuota) {
        console.error("Gemini project-wide quota or billing limit reached.", {
          model,
          status: response.status,
          providerStatus: lastProviderStatus
        });
        return res.status(429).json({
          error: {
            code: "AI_QUOTA_EXHAUSTED",
            message: "Vexel cannot generate a response because the Gemini API project quota or billing limit has been reached. The site owner needs to review the API project's usage and limits in Google AI Studio.",
            retryable: false
          }
        });
      }

      // A per-model quota/rate limit may not affect the other configured model.
      if (isModelSpecificQuota || response.status === 429) {
        sawRateLimit = true;
        moveToNextModel = true;
        break;
      }

      const looksLikeModelProblem =
        response.status === 400 &&
        /model|not found|not supported|does not exist/.test(detailText);
      if (looksLikeModelProblem) {
        moveToNextModel = true;
        break;
      }

      if (isTransient) {
        if (attempt < attemptsPerModel - 1 && Date.now() < deadline - 2000) {
          const retryAfterHeader = response.headers?.get("retry-after");
          const retryAfterSeconds = Number(retryAfterHeader);
          const retryDelay = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? Math.min(retryAfterSeconds * 1000, 1200)
            : 650 * (2 ** attempt) + Math.floor(Math.random() * 250);
          await new Promise((resolve) => setTimeout(resolve, Math.min(retryDelay, deadline - Date.now() - 1000)));
          continue;
        }
        moveToNextModel = true;
        break;
      }

      console.error("Gemini request failed.", {
        model,
        status: response.status,
        providerStatus: lastProviderStatus
      });
      return res.status(response.status >= 400 && response.status < 500 ? response.status : 502).json({
        error: {
          code: response.status === 401 || response.status === 403 ? "AI_AUTH_ERROR" : "AI_REQUEST_FAILED",
          message: response.status === 401 || response.status === 403
            ? "Vexel could not authenticate with the AI provider. The site owner needs to check the Gemini API key and project permissions."
            : "Vexel could not process that request. Please try again.",
          retryable: false
        }
      });
    }

    if (moveToNextModel) continue;
    if (Date.now() >= deadline - 1500) break;
  }

  console.error("All configured Gemini models failed.", {
    status: lastStatus,
    providerStatus: lastProviderStatus,
    lastModel,
    attemptedModels: models,
    failures: failureSummary,
    elapsedMs: Date.now() - startedAt
  });

  if (sawRateLimit && !sawTimeout && !sawNetworkFailure && lastStatus === 429) {
    res.setHeader("Retry-After", "10");
    return res.status(429).json({
      error: {
        code: "AI_RATE_LIMITED",
        message: "Vexel has reached a temporary Gemini request limit across its available models. Your message is still available in the chat; please retry in a short while.",
        retryable: true,
        retryAfterSeconds: 10
      }
    });
  }

  const status = sawTimeout && !sawNetworkFailure && lastStatus === 504 ? 504 : 503;
  res.setHeader("Retry-After", "5");
  return res.status(status).json({
    error: {
      code: status === 504 ? "AI_TIMEOUT" : "AI_TEMPORARILY_UNAVAILABLE",
      message: status === 504
        ? "Vexel's AI provider took too long to respond after trying its backup models. Your message is still available; please retry."
        : "Gemini is temporarily overloaded or unreachable. Vexel has retried and checked its backup models, but none responded. Your message is still available—please retry shortly.",
      retryable: true,
      retryAfterSeconds: 5
    }
  });
}
