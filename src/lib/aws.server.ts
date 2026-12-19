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
