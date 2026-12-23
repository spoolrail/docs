---
title: Events
---

Spoolrail dispatches synchronous Laravel events while publishing messages and handing received messages to Laravel queue.

## Spoolrail Events

Register the events you need in a service provider's `boot` method:

```php
<?php

namespace App\Providers;

use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Spoolrail\Spoolrail\Events\MessagePublicationFailed;
use Spoolrail\Spoolrail\Events\MessagePublished;
use Spoolrail\Spoolrail\Events\MessagePublishing;
use Spoolrail\Spoolrail\Events\MessageQueued;
use Spoolrail\Spoolrail\Events\MessageQueueing;
use Spoolrail\Spoolrail\Events\MessageQueueingFailed;
use Spoolrail\Spoolrail\Events\MessageStaged;
use Spoolrail\Spoolrail\Events\MessageStaging;
use Spoolrail\Spoolrail\Events\MessageStagingFailed;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        /*
        |--------------------------------------------------------------------------
        | Staging a message for publication when the transactional outbox is enabled
        |--------------------------------------------------------------------------
        */

        Event::listen(function (MessageStaging $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
        });

        Event::listen(function (MessageStaged $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
            // $event->outboxId
        });

        Event::listen(function (MessageStagingFailed $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
            // $event->exception
        });

        /*
        |--------------------------------------------------------------------------
        | Publishing a message to a transport
        |--------------------------------------------------------------------------
        */

        Event::listen(function (MessagePublishing $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
        });

        Event::listen(function (MessagePublished $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
        });

        Event::listen(function (MessagePublicationFailed $event): void {
            // $event->connectionName
            // $event->topic
            // $event->message
            // $event->headers
            // $event->orderingKey
            // $event->exception
        });

        /*
        |--------------------------------------------------------------------------
        | Handing a received message to Laravel queue
        |--------------------------------------------------------------------------
        */

        Event::listen(function (MessageQueueing $event): void {
            // $event->message
            // $event->message->transport?->connectionName
            // $event->message->transport?->topic
            // $event->message->transport?->subscription
            // $event->message->transport?->headers
            // $event->message->transport?->orderingKey
            // $event->message->transport?->...
        });

        Event::listen(function (MessageQueued $event): void {
            // $event->message
            // $event->message->transport?->connectionName
            // $event->message->transport?->topic
            // $event->message->transport?->subscription
            // $event->message->transport?->headers
            // $event->message->transport?->orderingKey
            // $event->message->transport?->...
        });

        Event::listen(function (MessageQueueingFailed $event): void {
            // $event->message
            // $event->message->transport?->connectionName
            // $event->message->transport?->topic
            // $event->message->transport?->subscription
            // $event->message->transport?->headers
            // $event->message->transport?->orderingKey
            // $event->message->transport?->...
            // $event->exception
        });
    }
}
```

If a listener throws, Spoolrail reports the exception through Laravel's exception handler and continues.

## Laravel Queue Events

Spoolrail's queueing lifecycle ends when a job is pushed to Laravel queue. Use [Laravel's queue job events](https://laravel.com/framework/docs/queues#job-events) to observe the later handler-processing lifecycle, including execution, retries, and terminal failure.
