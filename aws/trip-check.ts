// AWS Lambda `raahi-trip-check`, run every 5 minutes by EventBridge. Reads the saved trips in
// DynamoDB, works out each one's status and emails new alerts through the SNS topic.
// Built with `bun run build:lambda`; the AWS SDK comes with the Lambda runtime.
/* eslint-disable @typescript-eslint/ban-ts-comment -- the AWS SDK is provided by the Lambda runtime, not installed here */
// @ts-nocheck
import { DynamoDBClient, ScanCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";

import { planEmailAlert } from "../src/lib/trip-check";

const TABLE = process.env.TABLE_NAME ?? "raahi-trips";
const TOPIC = process.env.TOPIC_ARN;
const db = new DynamoDBClient({});
const sns = new SNSClient({});

export async function handler() {
  let checked = 0;
  let emailed = 0;
  let startKey;
  do {
    const page = await db.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: "sk = :sk",
        ExpressionAttributeValues: { ":sk": { S: "TRIP" } },
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of page.Items ?? []) {
      checked += 1;
      const alert = planEmailAlert({
        tripId: item.tripId?.S,
        delayMinutes: item.delayMinutes?.N === undefined ? undefined : Number(item.delayMinutes.N),
        cancelled: item.cancelled?.BOOL,
        changeMinutes:
          item.changeMinutes?.N === undefined ? undefined : Number(item.changeMinutes.N),
        lastEmailedState: item.lastEmailedState?.S,
      });
      if (!alert) continue;
      try {
        // Claim the state first, so two overlapping runs cannot email it twice.
        await db.send(
          new UpdateItemCommand({
            TableName: TABLE,
            Key: { pk: item.pk, sk: item.sk },
            UpdateExpression: "SET lastEmailedState = :a, lastEmailedAt = :t",
            ConditionExpression: "attribute_not_exists(lastEmailedState) OR lastEmailedState <> :a",
            ExpressionAttributeValues: {
              ":a": { S: alert.key },
              ":t": { S: new Date().toISOString() },
            },
          }),
        );
      } catch (error) {
        if (error?.name === "ConditionalCheckFailedException") continue;
        throw error;
      }
      await sns.send(
        new PublishCommand({ TopicArn: TOPIC, Subject: alert.subject, Message: alert.message }),
      );
      emailed += 1;
    }
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  console.log(JSON.stringify({ checked, emailed }));
  return { checked, emailed };
}
