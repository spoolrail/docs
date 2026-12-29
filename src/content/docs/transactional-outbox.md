---
title: Transactional Outbox
---

By default, Spoolrail publishes messages directly to the broker. If your database transaction then rolls back, the message has already been sent. The transactional outbox prevents this by saving messages to your database in the same transaction and publishing them after it commits.

Once enabled, it applies to every message your application publishes, with no changes to your publishing code. If you only need to handle temporary broker failures, consider [publication retries](/publishing-messages/#retries-and-failures) first instead of the outbox.

## Enabling the Outbox

Publish the package files with the outbox migration:

```bash
php artisan spoolrail:install --migrations
```

Existing files stay unchanged.

To keep the outbox on a database connection other than your default, set its Laravel connection name before running the migration:

```dotenv
SPOOLRAIL_OUTBOX_DATABASE_CONNECTION=orders
```

Run the migration, then enable the outbox:

```bash
php artisan migrate
```

```dotenv
SPOOLRAIL_OUTBOX=true
```

## Publishing Atomically

Write application state and publish from the same database transaction:

```php
use Illuminate\Support\Facades\DB;
use Spoolrail\Spoolrail\Facades\Spoolrail;
use Spoolrail\Spoolrail\Message;

DB::transaction(function () use ($order): void {
    $order->markAsSubmitted();
    $order->save();

    Spoolrail::publish(
        'orders',
        Message::make('order.submitted', [
            'order_id' => $order->id,
        ]),
    );
});
```

The message is saved or rolled back together with your changes. If the outbox uses a different database connection, start the transaction on that connection.

## Scheduling Publication

Run pending publications with:

```bash
php artisan spoolrail:publish
```

The dispatcher publishes serially in a single process by default. Increase the outbox concurrency setting to publish several topics at once while **preserving publication order within each topic**:

```dotenv
SPOOLRAIL_OUTBOX_CONCURRENCY=4
```

Schedule the command often enough to meet the application's latency requirement. A low-latency definition in `routes/console.php` can run every second:

```php
use Illuminate\Support\Facades\Schedule;

Schedule::command('spoolrail:publish')
    ->everySecond()
    ->runInBackground();
```

:::caution
Do not add `withoutOverlapping()`. Spoolrail already prevents overlapping runs, even across servers. If a container stops mid-run, `withoutOverlapping()` can block publishing long after Spoolrail's own lock has expired.
:::

:::note
When using sub-minute scheduled tasks, run `php artisan schedule:interrupt` after each deployment so the scheduler loads the new code on its next invocation. You can skip this on platforms like Laravel Cloud or Docker that start fresh containers for each deploy.
:::

## Failure and Recovery

If a message still can't be published after its [retries](/publishing-messages/#retries-and-failures), it stays in the outbox and Spoolrail tries again on the next run. Until it succeeds, later messages for the same topic and connection wait behind it. Other topics continue as normal.

Spoolrail never discards a failed message. It reports the error through Laravel's exception handler and saves it in the `last_error` column of the `outbox_publications` table.

## Changing Broker Connections

Each message in the outbox is published through the connection it was created with. When you move to another broker, add a connection with a new name instead of changing the existing one, and keep the old connection until its pending messages are published.
