---
title: AWS SNS/SQS
---

Spoolrail topics map to Amazon SNS topics, and subscriptions map to Amazon SQS queues.

## Driver Prerequisites

Install `aws/aws-sdk-php` 3.392.0 or later using Composer:

```bash
composer require aws/aws-sdk-php:^3.392.0
```

Configure the AWS account, credentials, and Region in `.env`:

```dotenv
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_DEFAULT_REGION=us-east-1
AWS_ACCOUNT_ID=123456789012
```

`AWS_ACCOUNT_ID` is the 12-digit ID of the account that owns your SNS topics and SQS queues. Set `AWS_SESSION_TOKEN` when using temporary AWS credentials.

## Configuration

Edit the AWS connection in `config/spoolrail.php`:

```php
'snssqs' => [
    'driver' => 'snssqs',
    'key' => env('AWS_ACCESS_KEY_ID'),
    'secret' => env('AWS_SECRET_ACCESS_KEY'),
    'token' => env('AWS_SESSION_TOKEN'),
    'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'account_id' => env('AWS_ACCOUNT_ID'),
    'endpoint' => env('SPOOLRAIL_AWS_ENDPOINT'),
    'fifo' => true,
    'receive_batch_size' => 10,
    'visibility_timeout' => 30,
    'connection_timeout' => 3,
    'request_timeout' => 60,
    'publish_timeout' => 10,
],
```

Set `SPOOLRAIL_AWS_ENDPOINT` when using a compatible local service such as MiniStack. Leave it undefined when connecting to AWS.

SQS receives long-poll for 20 seconds, so any custom `request_timeout` value must be greater than 20.

### Credentials

To authenticate with an IAM role or another source supported by the AWS SDK's [default credential provider chain](https://docs.aws.amazon.com/sdk-for-php/v3/developer-guide/guide_credentials_default_chain.html), leave `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN` undefined.

If your application already uses these variables for an S3-compatible store such as Cloudflare R2 or MinIO, rename the storage variables so they do not conflict with Spoolrail.

## FIFO Mode and Ordering

FIFO mode is enabled by default. It preserves message order and deduplicates repeated publications.

Without ordering keys, AWS limits each topic to [300 messages per second](https://docs.aws.amazon.com/sns/latest/dg/fifo-message-grouping.html). The limit applies to each ordering key separately, so you can increase throughput by assigning different [ordering keys](/publishing-messages/#ordering-keys) to unrelated messages.

## Standard Mode

Set `'fifo' => false` to use standard topics and queues. Standard mode allows higher throughput, but messages can arrive out of order or more than once.

:::note
In standard mode, ordering keys enable [fair-queue grouping](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html), not ordering or deduplication.
:::

### Moving from FIFO to Standard

AWS cannot convert FIFO topics and queues to standard, so don't change `fifo` on a connection that is already in use. Add a second connection with `'fifo' => false` and [move your subscriptions](/subscriptions/#moving-a-subscription) to it. If you use the transactional outbox, keep the FIFO connection until its pending messages are published.

## Managed Topology

When you [synchronize topology](/subscriptions/#synchronizing-topology), Spoolrail creates the following for each subscription, unless they already exist:

- An SNS topic named `{topic}.fifo`, or `{topic}` in standard mode.
- An SQS queue named `{ownership-prefix}--{subscription}.fifo`, or `{ownership-prefix}--{subscription}` in standard mode.
- A subscription connecting the topic to the queue.

The AWS credentials you use for this must belong to the account in `AWS_ACCOUNT_ID`.

## IAM Permissions

The simplest option is to attach the AWS-managed [**AmazonSNSFullAccess**](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AmazonSNSFullAccess.html) and [**AmazonSQSFullAccess**](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AmazonSQSFullAccess.html) policies. To grant only what Spoolrail needs, use the permissions below.

To publish messages:

```text
sns:Publish
```

To consume messages:

```text
sqs:GetQueueUrl
sqs:ReceiveMessage
sqs:DeleteMessage
sqs:ChangeMessageVisibility
```

To synchronize topology, prune subscriptions, and delete topics:

```text
sns:CreateTopic
sns:GetTopicAttributes
sns:ListSubscriptionsByTopic
sns:GetSubscriptionAttributes
sns:Subscribe
sns:Unsubscribe
sns:DeleteTopic

sqs:ListQueues
sqs:CreateQueue
sqs:GetQueueUrl
sqs:GetQueueAttributes
sqs:SetQueueAttributes
sqs:DeleteQueue
```
