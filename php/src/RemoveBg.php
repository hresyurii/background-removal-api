<?php

namespace Hres;

/**
 * Drop-in replacement for the mtownsend/remove-bg package, pointed at the HRES API.
 *
 *   use Mtownsend\RemoveBg\RemoveBg;   ->   use Hres\RemoveBg;
 *
 * and use your HRES key. The calls are the same: url() / file() / base64(), body(), header(),
 * get(), getBase64(), save() and account().
 */
class RemoveBg
{
    public $apiKey;
    public $body = [];
    public $endpoint = 'https://api.hresyurii.com/v1.0/removebg';
    public $headers = [];
    public $imageFormat;
    public $payload;
    public $fileName;
    public $returnFormat = 'raw';
    public $requestOptions = ['timeout' => 120];
    /** @var array{status:int, body:string}|null */
    public $response;

    public function __construct($apiKey = '', $headers = [])
    {
        if (empty($apiKey)) {
            throw new HresException('You must supply a valid HRES API key');
        }
        $this->apiKey = $apiKey;
        $this->headers($headers);
        $this->header('X-Api-Key', $apiKey);
    }

    public function url(string $url)
    {
        $this->imageFormat = 'image_url';
        $this->payload = $url;

        return $this;
    }

    public function file(string $file, $name = '')
    {
        $this->imageFormat = 'image_file';
        $this->payload = $file;
        $this->fileName = $name === '' ? basename($file) : $name;

        return $this;
    }

    public function base64(string $base64)
    {
        $this->imageFormat = 'image_file_b64';
        $this->payload = $base64;

        return $this;
    }

    public function body(array $body)
    {
        $this->body = array_merge($this->body, $body);

        return $this;
    }

    public function header(string $key, string $value)
    {
        return $this->headers([$key => $value]);
    }

    public function headers(array $headers = [])
    {
        $this->headers = array_merge($this->headers, $headers);

        return $this;
    }

    public function requestOptions(array $options)
    {
        $this->requestOptions = array_merge($this->requestOptions, $options);

        return $this;
    }

    /** Send the request and return the image bytes (or base64 after getBase64()). */
    public function get()
    {
        if ($this->returnFormat === 'base64') {
            $this->header('Accept', 'application/json');
        }
        $this->send('POST', $this->endpoint, $this->fields());
        if ($this->returnFormat === 'base64') {
            $data = json_decode($this->response['body'], true);

            return $data['data']['result_b64'];
        }

        return $this->response['body'];
    }

    public function getBase64()
    {
        $this->returnFormat = 'base64';

        return $this->get();
    }

    public function save($path, $lock = false)
    {
        return file_put_contents($path, $this->get(), $lock ? LOCK_EX : 0);
    }

    /** The credit balance, in remove.bg's shape. */
    public function account($getResponseAsObject = true)
    {
        $this->send('GET', str_replace('/removebg', '/account', $this->endpoint), null);

        return json_decode($this->response['body'], $getResponseAsObject ? false : true);
    }

    private function fields(): array
    {
        if ($this->imageFormat === null) {
            throw new HresException('no image: call url(), file() or base64() first', 'missing_source');
        }
        $fields = [];
        foreach ($this->body as $key => $value) {
            $fields[$key] = is_bool($value) ? ($value ? 'true' : 'false') : $value;
        }
        if ($this->imageFormat === 'image_file') {
            if (!is_file($this->payload)) {
                throw new HresException("file not found: {$this->payload}", 'missing_source');
            }
            $fields['image_file'] = new \CURLFile($this->payload, 'application/octet-stream', $this->fileName);
        } else {
            $fields[$this->imageFormat] = $this->payload;
        }

        return $fields;
    }

    private function send(string $method, string $url, ?array $fields): void
    {
        $headers = ['Expect:'];
        foreach ($this->headers as $name => $value) {
            $headers[] = $name . ': ' . $value;
        }
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_USERAGENT => 'hres-php/' . Client::VERSION . ' (+https://github.com/hresyurii/background-removal-api)',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT => $this->requestOptions['timeout'] ?? 120,
        ]);
        if ($fields !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, $fields);
        }
        $body = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $problem = curl_error($curl);
        if (PHP_VERSION_ID < 80000) {
            curl_close($curl);
        }
        if ($body === false) {
            throw new HresException('Could not reach the HRES API: ' . $problem, 'connection_error');
        }
        $this->response = ['status' => $status, 'body' => (string) $body];
        if ($status >= 400) {
            throw HresException::fromResponse($status, (string) $body);
        }
    }
}
