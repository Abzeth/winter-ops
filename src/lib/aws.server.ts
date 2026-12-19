// AWS, reached through the connector gateway, which signs each request with the connected IAM user.
const GATEWAY_URL = "https://connector-gateway.lovable.dev/aws";

export class AwsError extends Error {
  constructor(
    readonly status: number,
    // AWS error code, e.g. ConditionalCheckFailedException.
    readonly code: string,
    detail: string,
  ) {
    super(`AWS request failed [${status}] ${code}: ${detail}`);
  }
}

export async function dynamo<T>(operation: string, body: Record<string, unknown>): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const awsKey = process.env["AWS_API_KEY"];
  if (!lovableKey || !awsKey) throw new AwsError(500, "NotConnected", "AWS is not connected");

  const response = await fetch(`${GATEWAY_URL}/dynamodb/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": awsKey,
      "X-Amz-Target": `DynamoDB_20120810.${operation}`,
      "Content-Type": "application/x-amz-json-1.0",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    let code = "Unknown";
    try {
      code = ((JSON.parse(text) as { __type?: string }).__type ?? code).split("#").pop() ?? code;
    } catch {
      // Not JSON; the status says enough.
    }
    if (code !== "ConditionalCheckFailedException") {
      console.error(`DynamoDB ${operation} failed [${response.status}]: ${text.slice(0, 500)}`);
    }
    throw new AwsError(response.status, code, text.slice(0, 300));
  }
  return (text ? JSON.parse(text) : {}) as T;
}

// Amazon Polly speaks only these of Raahi's languages; one voice covers both.
const POLLY_LOCALES: Record<string, string> = { en: "en-IN", hi: "hi-IN" };

export function pollySpeaks(language: string): boolean {
  return language in POLLY_LOCALES;
}

// MP3 bytes from Amazon Polly. Throws AwsError when Polly refuses or cannot be reached.
export async function pollySpeak(text: string, language: string): Promise<Uint8Array> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const awsKey = process.env["AWS_API_KEY"];
  const locale = POLLY_LOCALES[language];
  if (!lovableKey || !awsKey || !locale) throw new AwsError(500, "NotConnected", "Polly is not available");

  const response = await fetch(`${GATEWAY_URL}/polly/v1/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": awsKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Engine: "neural",
      VoiceId: "Kajal",
      LanguageCode: locale,
      OutputFormat: "mp3",
      // Polly bills per character and caps a request at 3000.
      Text: text.slice(0, 2500),
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    console.error(`Polly SynthesizeSpeech failed [${response.status}]: ${detail}`);
    throw new AwsError(response.status, "PollyFailed", detail);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 200) throw new AwsError(502, "PollyEmpty", "Polly returned no audio");
  return bytes;
}
