---
title: Subscriptions
---

## Declaring Subscriptions

Declare subscriptions in `routes/subscriptions.php`:

```php
use App\Messages\ReserveInventoryHandler;
use Spoolrail\Spoolrail\Facades\Spoolrail;

Spoolrail::subscribe(
    topic: 'orders',
    name: 'warehouse-orders',
    handler: ReserveInventoryHandler::class,
);
```

Each subscription receives its own copy of every message published to its topic:

```php
Spoolrail::subscribe('orders', 'warehouse-orders', ReserveInventoryHandler::class);
Spoolrail::subscribe('orders', 'analytics-orders', RecordOrderAnalyticsHandler::class);
```

A new subscription receives only messages published after it is [created on the broker](#synchronizing-topology).

Subscription names follow the same character rules as [topic names](/publishing-messages/#topic-names), contain at most 50 characters, and must be unique within a single Laravel application, even across different connections. Other applications can use the same names.

:::note
The 50-character limit leaves room for the [ownership prefix](/installation/#ownership-prefix) and `.fifo` suffix in SQS queue names.
:::

## Choosing the transport and queue

A subscription can use a custom Spoolrail connection, Laravel queue connection, or Laravel queue:

```php
Spoolrail::subscribe('orders', 'priority-orders', ProcessPriorityOrderHandler::class)
    ->onConnection('rabbitmq-secondary')
    ->onQueueConnection('redis')
    ->onQueue('broker-priority');
```

### Using the sync queue connection

With Laravel's `sync` queue connection, the handler runs directly in the consumer process, and the message stays on the broker until the handler finishes. If the handler fails or the consumer stops, the broker delivers the message again.

**Always use an asynchronous queue connection in production.** Messages then leave the broker as soon as Laravel queue accepts them, and Laravel queue takes care of running and retrying handlers.

## Synchronizing Topology

Run the synchronization command during deployment to create your declared topics and subscriptions on the broker, after database migrations and before the new release goes live:

```bash
php artisan spoolrail:ensure-topology
```

See [Deployment](/running-consumers/#deployment) for the full order, including queue worker and consumer restarts.

The command creates missing topics and subscriptions and updates existing ones when the broker allows it. It never deletes or recreates them. If a change would require that, or a connection cannot be checked, the command fails before making any changes.

Resource creation is not transactional. Spoolrail retries short-lived service and rate-limit failures. After a partially applied attempt, both recovery and a later `spoolrail:ensure-topology` read current broker state and apply only what remains.

A publisher-only application cannot establish a new topic by publishing. Synchronize at least one receiving application before you start publishing to that topic.

The [RabbitMQ](/rabbitmq/#managed-topology), [AWS SNS/SQS](/aws-sns-sqs/#managed-topology), and [Google Pub/Sub](/google-pub-sub/#managed-topology) guides describe how subscription declarations map to native resources and which management credentials they require.

## Removing Resources

When you remove a subscription from `routes/subscriptions.php`, it still exists on the broker and keeps collecting messages from the topic. After draining or deciding to discard those messages, delete the application-owned subscriptions that no longer have declarations:

```bash
php artisan spoolrail:prune-subscriptions
```

:::caution
Do not add this command to your deployment script. It deletes removed subscriptions without checking whether they still have messages waiting.
:::

Before deleting anything, the command lists the subscriptions it will delete and asks for confirmation. Use `--force` to skip the prompt in deliberate non-interactive runs.

The command targets the default Spoolrail connection unless you pass a configured name such as `--connection=events`.

After changing the application's ownership prefix, delete all subscriptions associated with the former prefix:

```bash
php artisan spoolrail:prune-subscriptions --retired-prefix=warehouse-legacy
```

Pruning never deletes topics, because other applications may still use them. When a topic is no longer needed, delete it separately:

```bash
php artisan spoolrail:delete-topic orders
```

Pass `--connection` when the topic is not on the default connection. Spoolrail refuses the deletion while any subscription is still attached to the topic.

## Moving a Subscription

Changing a subscription's topic or connection in code does not move the existing subscription on the broker. To move it without losing messages, replace it in stages:

1. Declare a new subscription with a different name on the topic and connection you want. Keep the original declaration, then [deploy](/running-consumers/#deployment). If the connection is new to your application, [start a consumer](/running-consumers/#starting-consumers) for it.
2. Switch publishers to the new topic and connection. First complete step 1 for every other subscription on the original topic, including those in other applications.
3. Wait until the original subscription has no messages left on the broker.
4. Remove the original declaration and deploy again. If Laravel queue may still hold jobs for it, [map its name](#renaming-a-subscription) to the new subscription in the same release. Stop the original connection's consumer if it has no subscriptions left.
5. [Delete the original subscription](#removing-resources) from its connection.

## Renaming a Subscription

Renaming a subscription in code creates a new one on the broker and leaves the old one in place. Jobs already in Laravel queue still use the old name, so map it to the new subscription:

```php
Spoolrail::subscribe(
    'orders',
    'warehouse-orders-v2',
    ReserveInventoryV2Handler::class,
)->drainMessagesQueuedFor('warehouse-orders');
```

The mapping covers only jobs already in Laravel queue. It does not move messages still waiting on the broker. Let the old consumer process them before you [delete the old subscription](#removing-resources), unless you no longer need them.

Keep the mapping until no jobs with the old name remain, including delayed and failed ones. Until then, you cannot declare another subscription with that name.
