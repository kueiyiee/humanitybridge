import assert from 'node:assert/strict';
import test from 'node:test';
import { getYouTubeEmbedUrl, getYouTubeVideoId } from '../frontend/src/app/utils/youtube';

const videoId = 'dQw4w9WgXcQ';

test('accepts supported HTTPS YouTube URL formats and returns a privacy-enhanced embed URL', () => {
  const urls = [
    `https://www.youtube.com/watch?v=${videoId}`,
    `https://m.youtube.com/shorts/${videoId}`,
    `https://youtu.be/${videoId}?feature=share`,
    `https://youtube.com/embed/${videoId}`,
  ];

  for (const url of urls) {
    assert.equal(getYouTubeVideoId(url), videoId);
    assert.equal(getYouTubeEmbedUrl(url), `https://www.youtube-nocookie.com/embed/${videoId}`);
  }
});

test('rejects insecure, malformed and lookalike-host YouTube URLs', () => {
  const urls = [
    `http://youtube.com/watch?v=${videoId}`,
    `https://youtube.com.evil.example/watch?v=${videoId}`,
    `https://youtube.com@evil.example/watch?v=${videoId}`,
    `https://youtu.be/${videoId.slice(1)}`,
    'not a URL',
  ];

  for (const url of urls) {
    assert.equal(getYouTubeVideoId(url), null);
    assert.equal(getYouTubeEmbedUrl(url), null);
  }
});
