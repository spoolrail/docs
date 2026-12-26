---
title: Running Consumers
---

## Starting Consumers

Run every active subscription on the default Spoolrail connection with one command:

```bash
php artisan spoolrail
```

Select another configured Spoolrail connection with `--connection`:

```bash
php artisan spoolrail --connection=events
```

Use a separate root command for each connection that the application consumes. To run one declared subscription through the same production runtime, pass its name:

```bash
php artisan spoolrail warehouse-orders
```

Spoolrail hands each delivery to the subscription's configured Laravel queue, where the message handler runs.

## Consumer Processes

When `spoolrail` starts, it divides the selected connection's subscriptions evenly among `consumer.processes` child processes. The setting defaults to `1`, so one child runs every subscription on that connection:

```php
'consumer' => [
    'processes' => env('SPOOLRAIL_CONSUMER_PROCESSES', 1),
    'idle_wait_milliseconds' => 100,
],
```

A single child can wait for broker activity across many subscriptions at the same time. When several subscriptions have messages ready, it hands one message at a time to Laravel queue and rotates between them, giving each ready subscription a turn. Each additional child is another full Laravel process. Increase `consumer.processes` when several busy subscriptions compete for one child.

`idle_wait_milliseconds` controls how long an idle consumer may wait before checking again. Broker activity may wake it sooner. It is not a broker-request timeout and normally should remain `100`.

## Delivery Guarantees

By default, Spoolrail delivers every published message <strong class="text-highlight">once</strong> and <strong class="text-highlight">in order</strong> to each subscription's Laravel queue. This guarantee covers ordinary publication and broker redeliveries.

AWS SNS/SQS and Google Pub/Sub let you trade ordering for higher throughput. See [AWS standard mode](/aws-sns-sqs/#standard-mode) and [Pub/Sub message ordering](/google-pub-sub/#message-ordering) for those settings.

Spoolrail acknowledges a message after the selected Laravel queue accepts it. If the queue handoff fails while the transport remains usable, Spoolrail promptly releases the delivery for redelivery. If settlement is uncertain or the process stops first, broker recovery makes the delivery available again.

Spoolrail remembers each successful queue handoff for 10 minutes by default (`spoolrail.handoff_idempotency.expiry`). If the same message arrives again on that subscription during that window, Spoolrail acknowledges it without adding another Laravel job.

Handoff idempotency uses locks from the Laravel cache store configured by `spoolrail.handoff_idempotency.cache_store`. Use a `database` or `redis` store in production because they provide atomic lock release and automatically clean up expired locks.

### What the Guarantee Covers

The guarantee ends when the selected Laravel queue accepts the message. From that point, Laravel queue owns handler execution, retries, timeouts, and terminal failure.

Spoolrail preserves handoff order from the broker to Laravel queue within an ordering group. Whether handlers execute and complete in that order depends on Laravel queue concurrency and retries.

### When a Handler Can Repeat

While unlikely, a duplicate handoff is still possible. For example, the broker might accept an outbox publication without returning confirmation because of a network issue or crash. If the dispatcher stays down until the handoff idempotency window expires, its next attempt can hand off the message again.

Separately, and independent of Spoolrail, Laravel queue may re-run a handler when it fails partway and is retried. Where repeating a handler's effect would cause harm, consider making the handler's work idempotent.

## Invalid Messages

Spoolrail validates the envelope before handing a message to Laravel queue. It discards deliveries that cannot represent a message, such as broken JSON or a plain JSON string, and logs an error.

Envelopes with missing or invalid fields remain in the broker for retry by default, holding up later messages in the same subscription. For example, a producer might send messages with `published_at` as an integer Unix timestamp instead of a timestamp string. Fixing the producer prevents new invalid messages, but those already in the broker still contain invalid timestamps and keep failing validation on retry.

If you decide to discard those messages, register a callback in a service provider's `boot` method:

```php
use Spoolrail\Spoolrail\Facades\Spoolrail;
use Spoolrail\Spoolrail\TransportContext;

Spoolrail::discardInvalidMessagesWhen(
    fn (array $envelope, TransportContext $transport): bool =>
        $transport->subscription === 'warehouse-orders'
        && is_int($envelope['published_at'] ?? null),
);
```

You may register multiple callbacks. Only an explicit `true` from any of them discards the delivery. Returning `false` or nothing, or throwing, leaves it retryable. The callback only handles envelope validation failures. Queue handoff and handler errors follow their normal recovery paths.

## Subscription Recovery

If one subscription stops, the others continue. Spoolrail restarts the affected subscription after 1, 5, 15, 30, then 60 seconds, and uses 60-second delays for further restarts. After the subscription has remained active for 60 seconds, the delay sequence resets and Spoolrail writes a recovery message at `notice` level, even if no messages arrived during that time.

Spoolrail reports subscription failures through Laravel's exception handler, including the original cause. By default, it reports repeated failures with the same cause at most once a minute. Change the top-level `exception_cooldown` setting in `config/spoolrail.php` when another interval is needed, or set it to `0` to disable throttling.

## Deploying Consumers

Spoolrail consumers are long-lived and must restart after application code, declarations, or configuration change. When running consumers under a process monitor such as Supervisor, run this command after activating a new release:

```bash
php artisan spoolrail:terminate
```

The command signals every Spoolrail consumer on that host to stop and returns immediately. The configured process monitor then starts them from the active release.

`spoolrail:terminate` works by writing a file to `storage/framework`, so the user running your deployment script must be able to write to that directory. If it cannot, restart the consumer directly through Supervisor.

:::note
You can skip `spoolrail:terminate` in containerized environments such as Laravel Cloud or Kubernetes, where deployments replace containers and stop running consumers with `SIGTERM`.
:::

During shutdown, each child finishes active batches and releases later receives. The parent waits up to ten seconds before stopping unresponsive children, leaving any remaining messages safely in the broker.

Restart Laravel queue workers (`php artisan queue:restart` or `php artisan horizon:terminate`) before `php artisan spoolrail:terminate` so workers are on the new release before consumers queue jobs for added or renamed subscriptions. In containerized environments, finish rolling out queue workers before consumers when a release adds or renames subscriptions.

### Installing Supervisor

Supervisor monitors the long-lived root command and starts it again whenever it exits. On Ubuntu, install it with:

```bash
sudo apt-get install supervisor
```

Other operating systems may provide Supervisor through their own package manager.

### Supervisor Configuration

Create `/etc/supervisor/conf.d/spoolrail.conf` to start and monitor the default Spoolrail connection:

```ini
[program:spoolrail]
process_name=%(program_name)s
command=php /home/forge/example.com/artisan spoolrail
autostart=true
autorestart=true
user=forge
redirect_stderr=true
stdout_logfile=/home/forge/example.com/spoolrail.log
stopwaitsecs=30
killasgroup=true
```

The Artisan path must point to the active release.

### Starting Supervisor

After creating the configuration file, update Supervisor and start the process:

```bash
sudo supervisorctl reread

sudo supervisorctl update

sudo supervisorctl start spoolrail
```

These are initial provisioning commands. Ordinary deployments use only `php artisan spoolrail:terminate` after the active release changes.
