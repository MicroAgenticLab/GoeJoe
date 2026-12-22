import type { ZodType } from "zod";

const limit = 12_000;

export function apiError(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function readInput<T>(
  request: Request,
  schema: ZodType<T>,
  invalid: string,
): Promise<{ data: T; response?: never } | { response: Response; data?: never }> {
  const tooLarge = () => ({ response: apiError(413, "Request body exceeds 12,000 bytes.") });
  if (Number(request.headers.get("content-length")) > limit) return tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return { response: apiError(400, "Expected a JSON request body.") };
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let body = "";
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    const checked = schema.safeParse(JSON.parse(body + decoder.decode()));
    return checked.success ? { data: checked.data } : { response: apiError(400, invalid) };
  } catch {
    return { response: apiError(400, "Malformed JSON request body.") };
  } finally {
    reader.releaseLock();
  }
}
