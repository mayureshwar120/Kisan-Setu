import { getAiVerifierStatus } from "./config";
import type { AiExtractionSuggestion } from "./types";

export interface AiDocumentExtractionRequest {
  schemeName: string;
  officialUrl: string;
  sourceDocumentText: string;
  authoritativeLanguage?: "en" | "hi" | "mr";
}

export interface AiDocumentExtractionResult {
  usedAiModel: boolean;
  provider: string;
  suggestion: AiExtractionSuggestion | null;
  fallbackReason?: string;
}

/**
 * Optional server-side AI extraction adapter.
 * - Uses GEMINI_API_KEY / AI_VERIFICATION_API_KEY when present.
 * - Strictly instructs the model to mark missing info "UNKNOWN" and provide
 *   direct quotes from official text.
 * - Returns null cleanly offline so the deterministic document comparator handles verification.
 */
export async function requestAiDocumentVerification(
  req: AiDocumentExtractionRequest,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<AiDocumentExtractionResult> {
  const status = getAiVerifierStatus(env);
  if (!status.configured) {
    return {
      usedAiModel: false,
      provider: status.provider,
      suggestion: null,
      fallbackReason:
        "No AI API credentials configured; running offline deterministic document comparator.",
    };
  }

  const prompt = [
    "You are verifying an Indian government agricultural scheme strictly against an official document.",
    "RULES:",
    "1. NEVER invent dates, benefit amounts, eligibility conditions, or links.",
    "2. If a field is not explicitly present in the document, return 'UNKNOWN'.",
    "3. Quote exact supporting snippets in evidenceQuotes.",
    "4. Flag any numerical or eligibility contradiction in conflictNotes.",
    `Scheme: ${req.schemeName}`,
    `Official URL: ${req.officialUrl}`,
    `Authoritative language: ${req.authoritativeLanguage ?? "en"}`,
    `Source Text:\n${req.sourceDocumentText.slice(0, 8000)}`,
    'Respond ONLY with JSON matching {"schemeName":string,"benefits":string[],"eligibility":string[],"documents":string[],"deadlines":string,"applicationSteps":string[],"officialLinks":string[],"department":string,"evidenceQuotes":Record<string,string>,"conflictNotes":string[]}.',
  ].join("\n");

  try {
    if (status.provider === "GEMINI") {
      const apiKey = env.GEMINI_API_KEY?.trim() || env.AI_VERIFICATION_API_KEY?.trim();
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        status.model
      )}:generateContent`;
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey!,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        return {
          usedAiModel: false,
          provider: status.provider,
          suggestion: null,
          fallbackReason: `AI provider returned HTTP ${res.status}; fell back to deterministic verifier.`,
        };
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return {
          usedAiModel: false,
          provider: status.provider,
          suggestion: null,
          fallbackReason: "Empty response from AI provider.",
        };
      }
      const parsed = JSON.parse(rawText) as AiExtractionSuggestion;
      return {
        usedAiModel: true,
        provider: `${status.provider}:${status.model}`,
        suggestion: parsed,
      };
    }

    const openaiKey = env.OPENAI_API_KEY?.trim();
    const res = await fetchImpl("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: status.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      return {
        usedAiModel: false,
        provider: status.provider,
        suggestion: null,
        fallbackReason: `AI provider returned HTTP ${res.status}; fell back to deterministic verifier.`,
      };
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      return {
        usedAiModel: false,
        provider: status.provider,
        suggestion: null,
        fallbackReason: "Empty response from AI provider.",
      };
    }
    return {
      usedAiModel: true,
      provider: `${status.provider}:${status.model}`,
      suggestion: JSON.parse(rawText) as AiExtractionSuggestion,
    };
  } catch (err) {
    return {
      usedAiModel: false,
      provider: status.provider,
      suggestion: null,
      fallbackReason:
        err instanceof Error
          ? `AI request error (${err.message}); fell back cleanly.`
          : "AI request failed; fell back cleanly.",
    };
  }
}
