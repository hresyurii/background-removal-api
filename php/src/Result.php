<?php

namespace Hres;

/** A finished image. */
class Result
{
    public $content;
    public $contentType;
    public $width;
    public $height;
    public $creditsCharged;
    public $free;
    public $job;

    public function __construct(string $content, string $contentType, ?int $width = null, ?int $height = null,
        float $creditsCharged = 0, bool $free = false, ?array $job = null)
    {
        $this->content = $content;
        $this->contentType = $contentType;
        $this->width = $width;
        $this->height = $height;
        $this->creditsCharged = $creditsCharged;
        $this->free = $free;
        $this->job = $job;
    }

    /** Write the image to a file and return the number of bytes written. */
    public function save(string $path): int
    {
        $written = file_put_contents($path, $this->content);
        if ($written === false) {
            throw new HresException("could not write {$path}", 'write_failed');
        }

        return $written;
    }
}
