import test from 'node:test';
import assert from 'node:assert/strict';

import { body } from '../src/http.mjs';

const url = 'http://localhost:3000/api/test';

function streamedRequest(chunks) {
    const stream = new ReadableStream({
        start(controller) {
            for (const chunk of chunks) {
                controller.enqueue(chunk);
            }

            controller.close();
        }
    });

    return new Request(url, {
        method: 'POST',
        body: stream,
        duplex: 'half'
    });
}

test('HTTP body parses streamed UTF-8 JSON', async () => {
    const expected = {
        text: 'Hello 世界'
    };

    const bytes = new TextEncoder().encode(
        JSON.stringify(expected)
    );

    // Split the request into individual bytes.
    const chunks = Array.from(
        bytes,
        byte => Uint8Array.of(byte)
    );

    const result = await body(
        streamedRequest(chunks),
        bytes.length
    );

    assert.deepEqual(result, expected);
});

test('HTTP body rejects oversized declared content length', async () => {
    const request = new Request(url, {
        method: 'POST',
        headers: {
            'Content-Length': '10000'
        },
        body: '{}'
    });

    await assert.rejects(
        body(request, 100),
        { status: 413 }
    );
});

test('HTTP body rejects oversized streamed content', async () => {
    const bytes = new TextEncoder().encode(
        JSON.stringify({ text: 'a'.repeat(100) })
    );

    const request = streamedRequest([
        bytes.slice(0, 10),
        bytes.slice(10)
    ]);

    await assert.rejects(
        body(request, 50),
        { status: 413 }
    );
});

test('HTTP body rejects invalid UTF-8 and JSON', async () => {
    const invalidUtf8 = streamedRequest([
        Uint8Array.of(0xFF, 0xFF)
    ]);

    await assert.rejects(
        body(invalidUtf8),
        { status: 400 }
    );

    const invalidJson = new Request(url, {
        method: 'POST',
        body: 'not-json'
    });

    await assert.rejects(
        body(invalidJson),
        { status: 400 }
    );
});