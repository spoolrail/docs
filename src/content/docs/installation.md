---
title: Installation
---

## Requirements

Spoolrail requires PHP 8.4 or later with the PCNTL extension, Laravel 12.10 or later, and a configured Laravel queue connection.

Only the two most recent major Laravel versions are actively supported, generally following [Laravel's support policy](https://laravel.com/php/docs/13.x/releases#support-policy). Laravel 12 support will end in February 2027, and Laravel 14 will be added. PHP version increases will typically be driven by Laravel's requirements and are expected to be less frequent.

## Installation

Install Spoolrail using Composer:

```bash
composer require spoolrail/spoolrail
```

Laravel discovers the package's service provider automatically.

If your application uses [Laravel Boost](https://laravel.com/ai/boost), run `php artisan boost:update` and select `spoolrail/spoolrail` to install Spoolrail's bundled agent skills.

## Publish Spoolrail Files

```bash
php artisan spoolrail:install
```

The install command publishes `config/spoolrail.php` and creates `routes/subscriptions.php`. Existing files remain unchanged unless you pass `--force`, which replaces every requested file with the package version.

:::note
See [Transactional Outbox](/transactional-outbox/) when publications must commit atomically with database changes.
:::

## Ownership Prefix

Give your app a unique prefix so Spoolrail can tell its resources apart from other apps on the same broker:

```dotenv
SPOOLRAIL_PREFIX=warehouse
```

Set it before consuming messages or syncing subscriptions. Publisher-only apps do not need it.

Use a <strong class="text-highlight">short, stable identifier</strong> for the application. Keep it independent of `APP_NAME` because changing the prefix requires migrating subscriptions. The prefix size is limited to 23 characters.

Everything under this prefix is managed by Spoolrail, so do not reuse it for other tools.

The prefix does not separate environments, because topics are shared by every app on the broker. Give staging and production their own RabbitMQ virtual host, AWS account, or Google Cloud project.

Changing the prefix creates new subscriptions, leaving old ones active until you [remove the retired prefix](/subscriptions/#removing-resources).

## Driver Setup

Select the default broker connection from `config/spoolrail.php`:

```dotenv
SPOOLRAIL_CONNECTION=rabbitmq
```

Each broker driver has its own client dependency and environment prerequisites. Follow the guide for every driver the application uses:

- 🐇 [RabbitMQ](/rabbitmq/#driver-prerequisites) (`rabbitmq`)
- 📦 [AWS SNS/SQS](/aws-sns-sqs/#driver-prerequisites) (`snssqs`)
- ☁️ [Google Pub/Sub](/google-pub-sub/#driver-prerequisites) (`pubsub`)

## Multiple Connections

Define additional connections in `config/spoolrail.php`:

```php
'connections' => [
    'primary' => [
        'driver' => 'rabbitmq',
        // ...
    ],

    'partner' => [
        'driver' => 'rabbitmq',
        // ...
    ],
],
```

Select a connection when publishing:

```php
Spoolrail::connection('partner')->publish('orders', $message);
```

Select a connection when subscribing:

```php
Spoolrail::subscribe('orders', 'partner-orders', ProcessPartnerOrderHandler::class)
    ->onConnection('partner');
```

Both examples use the `partner` connection without changing the default.
