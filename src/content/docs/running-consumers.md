---
title: Running Consumers
---

## Starting Consumers

Start your Laravel queue workers so handlers can run, then start consuming from the default Spoolrail connection:

```bash
php artisan spoolrail
```

Select another configured Spoolrail connection with `--connection`:

```bash
php artisan spoolrail --connection=events
```

To run a single subscription, pass its name as an argument:

```bash
php artisan spoolrail warehouse-orders
```

## Consumer Processes

When `spoolrail` starts, it divides the selected connection's subscriptions evenly among `consumer.processes` child processes. The setting defaults to `1`, so one child runs every subscription on that connection:

```php
'consumer' => [
    'processes' => env('SPOOLRAIL_CONSUMER_PROCESSES', 1),
],
```

A single child can wait for broker activity across many subscriptions at the same time. When several subscriptions have messages ready, it hands one message at a time to Laravel queue and rotates between them, giving each ready subscription a turn. Increase `consumer.processes` when several busy subscriptions compete for one child.

## Delivery Guarantees

By default, Spoolrail delivers every published message <strong class="text-highlight">once</strong> and <strong class="text-highlight">in order</strong> to each subscription's Laravel queue. This guarantee covers ordinary publication and broker redeliveries.

AWS SNS/SQS and Google Pub/Sub let you trade ordering for higher throughput. See [AWS standard mode](/aws-sns-sqs/#standard-mode) and [Pub/Sub message ordering](/google-pub-sub/#message-ordering) for those settings.

A message stays on the broker until Laravel queue accepts it. If that fails or the consumer stops first, the broker delivers the message again.

Spoolrail remembers each successful queue handoff for the duration of the `spoolrail.handoff_idempotency.expiry` window. If the same message arrives again on that subscription during that window, Spoolrail acknowledges it without adding a duplicate Laravel job. The default value works well for most applications.

Handoff idempotency uses locks from the Laravel cache store configured by `spoolrail.handoff_idempotency.cache_store`. Use a `database` or `redis` store in production because they provide atomic lock release and automatically clean up expired locks.

### What the Guarantee Covers

The guarantee ends when the selected Laravel queue accepts the message. From that point, Laravel queue owns handler execution, retries, timeouts, and terminal failure.

Spoolrail preserves handoff order from the broker to Laravel queue within an ordering group. Whether handlers execute and complete in that order depends on Laravel queue concurrency and retries.

### When a Handler Can Repeat

While unlikely, a duplicate handoff is still possible. For example, the broker might accept an outbox publication without returning confirmation because of a network issue or crash. If the dispatcher stays down until the handoff idempotency window expires, its next attempt can hand off the message again.

Separately, and independent of Spoolrail, Laravel queue may re-run a handler when it fails partway and is retried. Where repeating a handler's effect would cause harm, consider making the handler's work idempotent.

## Invalid Messages

Spoolrail discards messages it cannot read, such as broken JSON, and logs an error.

Messages with missing or invalid fields may still carry important data, so Spoolrail never discards them without your consent. They stay on the broker and are retried, holding up later messages in the same subscription. This can happen when a [publisher that does not use Spoolrail](/interoperability/) builds the message incorrectly, such as sending `published_at` as a Unix timestamp instead of a string. Fixing the publisher does not repair messages already on the broker, so they keep failing.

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

If one subscription stops, the others continue. Spoolrail restarts it automatically, waiting longer after each failure, up to 60 seconds.

Spoolrail reports subscription failures through Laravel's exception handler, including the original cause. By default, it reports repeated failures with the same cause at most once a minute. Change the top-level `exception_cooldown` setting in `config/spoolrail.php` when another interval is needed, or set it to `0` to disable exception throttling.

## Deployment

Deploy each release in this order:

1. Run database migrations.
2. [Synchronize topology](/subscriptions/#synchronizing-topology) with `php artisan spoolrail:ensure-topology`.
3. **Make the new release live.**
4. Restart Laravel queue workers with `php artisan queue:restart` or `php artisan horizon:terminate`.
5. [Restart consumers](#restarting-consumers) with `php artisan spoolrail:terminate`.

Queue workers restart first so they are ready for jobs from new or renamed subscriptions.

In containerized environments such as Laravel Cloud or Kubernetes, run the first two steps before the rollout and skip the restart commands. Roll out queue workers before consumers.

### Restarting Consumers

Consumers are long-lived and keep running the old code until they restart. When running them under a process monitor such as Supervisor, restart them with:

```bash
php artisan spoolrail:terminate
```

The command signals every Spoolrail consumer on that host to stop and returns immediately. The process monitor then starts them from the live release.

`spoolrail:terminate` works by writing a file to `storage/framework`, so the user running your deployment script must be able to write to that directory. If it cannot, restart the consumer directly through Supervisor.

During shutdown, each child finishes active batches and releases later receives. The parent waits up to ten seconds before stopping unresponsive children, leaving any remaining messages safely in the broker.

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

The Artisan path must point to the live release.

### Starting Supervisor

After creating the configuration file, update Supervisor and start the process:

```bash
sudo supervisorctl reread

sudo supervisorctl update

sudo supervisorctl start spoolrail
```

You only need these commands for the initial setup. After that, follow the [deployment order](#deployment) for each release.
