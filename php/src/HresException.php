<?php

namespace Hres;

/** An error answer of the HRES API. Nothing is charged for it. */
class HresException extends \Exception
{
    private $apiCode;
    private $status;
    private $job;

    public function __construct(string $message, string $apiCode = 'error', int $status = 0, ?array $job = null)
    {
        parent::__construct($message, $status);
        $this->apiCode = $apiCode;
        $this->status = $status;
        $this->job = $job;
    }

    public static function fromResponse(int $status, string $body): self
    {
        $data = json_decode($body, true);
        $error = $data['errors'][0] ?? [];
        $code = $error['code'] ?? "http_{$status}";
        $message = "HTTP {$status} {$code}: " . ($error['title'] ?? 'Request failed');
        if (!empty($error['detail'])) {
            $message .= " ({$error['detail']})";
        }

        return new self($message, $code, $status);
    }

    public function getApiCode(): string
    {
        return $this->apiCode;
    }

    public function getStatus(): int
    {
        return $this->status;
    }

    public function getJob(): ?array
    {
        return $this->job;
    }
}
